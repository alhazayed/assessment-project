-- ============================================================
-- OPTIONAL REVIEW BY THE VWELFARE MENTAL HEALTH CENTER TEAM
-- ============================================================
-- A user can ask the Vwelfare team to review one of their results, free,
-- with at most one open request at a time (user decision 2026-12-14).
-- A verified clinician on the team writes a short review. The result then
-- shows "Reviewed by the Vwelfare Mental Health Center team", the review,
-- and the reviewing clinician's name and title as a sign-off.
--
-- Reviews by a patient's own linked clinician (confirm_submission_review,
-- 20261022120000) are unchanged; they leave review_source NULL.
--
-- Every write goes through the SECURITY DEFINER functions below. The new
-- tables have read policies only.
-- ============================================================

-- ── Team membership (managed by admins via SQL / service role) ──
CREATE TABLE IF NOT EXISTS public.vwelfare_review_team (
  clinician_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  added_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vwelfare_review_team ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vrt_self_or_admin_read" ON public.vwelfare_review_team;
CREATE POLICY "vrt_self_or_admin_read"
  ON public.vwelfare_review_team FOR SELECT
  USING (clinician_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

-- A team member must also be an admin-verified clinician right now.
CREATE OR REPLACE FUNCTION public.is_vwelfare_reviewer(p_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.vwelfare_review_team t
      JOIN public.profiles p ON p.id = t.clinician_id AND p.role = 'clinician'
      JOIN public.clinician_verifications cv ON cv.clinician_id = t.clinician_id AND cv.status = 'verified'
     WHERE t.clinician_id = p_uid
       AND EXISTS (SELECT 1 FROM public.profiles a WHERE a.id = cv.reviewed_by AND a.role IN ('admin', 'superadmin'))
  );
$$;
REVOKE ALL ON FUNCTION public.is_vwelfare_reviewer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_vwelfare_reviewer(uuid) TO authenticated;

-- ── Review text and source on the submission ──────────────
ALTER TABLE public.assessment_submissions
  ADD COLUMN IF NOT EXISTS review_source text CHECK (review_source IN ('vwelfare_team')),
  ADD COLUMN IF NOT EXISTS review_note   text;

-- New submissions always start unreviewed (extends the 20261022120000 trigger).
CREATE OR REPLACE FUNCTION public.submissions_clear_review_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.reviewed_by    := NULL;
  NEW.reviewed_at    := NULL;
  NEW.reviewer_name  := NULL;
  NEW.reviewer_title := NULL;
  NEW.review_source  := NULL;
  NEW.review_note    := NULL;
  RETURN NEW;
END;
$$;

-- ── Requests ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.review_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.assessment_submissions(id) ON DELETE CASCADE,
  patient_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  consent_at    timestamptz NOT NULL DEFAULT now(),
  requested_at  timestamptz NOT NULL DEFAULT now(),
  closed_at     timestamptz,
  completed_by  uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
-- One open request per user, and one live request per result.
CREATE UNIQUE INDEX IF NOT EXISTS uq_review_requests_one_pending_per_patient
  ON public.review_requests(patient_id) WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS uq_review_requests_one_live_per_submission
  ON public.review_requests(submission_id) WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS idx_review_requests_pending
  ON public.review_requests(requested_at) WHERE status = 'pending';

ALTER TABLE public.review_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "rr_owner_read" ON public.review_requests;
CREATE POLICY "rr_owner_read"
  ON public.review_requests FOR SELECT
  USING (patient_id = auth.uid());

-- ── User: request a review ────────────────────────────────
CREATE OR REPLACE FUNCTION public.request_vwelfare_review(p_submission_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_patient  uuid;
  v_reviewed timestamptz;
  v_id       uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  SELECT s.patient_id, s.reviewed_at INTO v_patient, v_reviewed
    FROM public.assessment_submissions s
   WHERE s.id = p_submission_id;
  IF NOT FOUND OR v_patient IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Submission not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_reviewed IS NOT NULL THEN
    RAISE EXCEPTION 'already_reviewed' USING ERRCODE = '23505';
  END IF;
  IF EXISTS (SELECT 1 FROM public.review_requests WHERE patient_id = v_uid AND status = 'pending') THEN
    RAISE EXCEPTION 'open_request_exists' USING ERRCODE = '23505';
  END IF;
  IF EXISTS (SELECT 1 FROM public.review_requests WHERE submission_id = p_submission_id AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'already_requested' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.review_requests (submission_id, patient_id)
  VALUES (p_submission_id, v_uid)
  RETURNING id INTO v_id;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id)
  VALUES (v_uid, 'vwelfare_review_requested', 'assessment_submission', p_submission_id);

  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.request_vwelfare_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_vwelfare_review(uuid) TO authenticated;

-- ── User: cancel an open request ──────────────────────────
CREATE OR REPLACE FUNCTION public.cancel_vwelfare_review(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  UPDATE public.review_requests
     SET status = 'cancelled', closed_at = now()
   WHERE id = p_request_id AND patient_id = v_uid AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_vwelfare_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_vwelfare_review(uuid) TO authenticated;

-- ── Team: list open requests ──────────────────────────────
-- Returns only what a reviewer needs: no names, emails or other results.
CREATE OR REPLACE FUNCTION public.list_vwelfare_review_queue()
RETURNS TABLE (
  request_id      uuid,
  requested_at    timestamptz,
  assessment_en   text,
  assessment_ar   text,
  total_score     numeric,
  severity_band   text,
  high_risk_flag  boolean,
  submitted_at    timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_vwelfare_reviewer(auth.uid()) THEN
    RAISE EXCEPTION 'Not a Vwelfare team reviewer' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT r.id, r.requested_at, d.name_en, d.name_ar, s.total_score::numeric, s.severity_band,
           s.high_risk_flag, s.submitted_at
      FROM public.review_requests r
      JOIN public.assessment_submissions s ON s.id = r.submission_id
      JOIN public.assessment_definitions d ON d.id = s.definition_id
     WHERE r.status = 'pending' AND s.reviewed_at IS NULL
     ORDER BY s.high_risk_flag DESC, r.requested_at ASC;
END;
$$;
REVOKE ALL ON FUNCTION public.list_vwelfare_review_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_vwelfare_review_queue() TO authenticated;

-- ── Team: one open request with its answers ───────────────
CREATE OR REPLACE FUNCTION public.get_vwelfare_review_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT public.is_vwelfare_reviewer(auth.uid()) THEN
    RAISE EXCEPTION 'Not a Vwelfare team reviewer' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
           'request_id', r.id,
           'requested_at', r.requested_at,
           'assessment_en', d.name_en,
           'assessment_ar', d.name_ar,
           'code', d.code,
           'total_score', s.total_score,
           'severity_band', s.severity_band,
           'high_risk_flag', s.high_risk_flag,
           'submitted_at', s.submitted_at,
           'answers', COALESCE((
             SELECT jsonb_agg(jsonb_build_object(
                      'n', i.item_number,
                      'question_en', i.question_en,
                      'question_ar', i.question_ar,
                      'answer_en', a.response_label_en,
                      'answer_ar', a.response_label_ar,
                      'value', a.response_value,
                      'is_safety_item', i.is_safety_item
                    ) ORDER BY i.item_number)
               FROM public.assessment_responses a
               JOIN public.assessment_items i ON i.id = a.item_id
              WHERE a.submission_id = s.id
           ), '[]'::jsonb)
         )
    INTO v
    FROM public.review_requests r
    JOIN public.assessment_submissions s ON s.id = r.submission_id
    JOIN public.assessment_definitions d ON d.id = s.definition_id
   WHERE r.id = p_request_id AND r.status = 'pending' AND s.reviewed_at IS NULL;

  IF v IS NULL THEN
    RAISE EXCEPTION 'Request not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id)
  VALUES (auth.uid(), 'vwelfare_review_opened', 'review_request', p_request_id);

  RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION public.get_vwelfare_review_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_vwelfare_review_request(uuid) TO authenticated;

-- ── Team: write and sign the review ───────────────────────
CREATE OR REPLACE FUNCTION public.complete_vwelfare_review(p_request_id uuid, p_note text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_sub     uuid;
  v_patient uuid;
  v_name    text;
  v_title   text;
  v_note    text := btrim(coalesce(p_note, ''));
  v_at      timestamptz := now();
BEGIN
  IF NOT public.is_vwelfare_reviewer(v_uid) THEN
    RAISE EXCEPTION 'Not a Vwelfare team reviewer' USING ERRCODE = '42501';
  END IF;
  IF length(v_note) < 20 OR length(v_note) > 4000 THEN
    RAISE EXCEPTION 'Review must be 20 to 4000 characters' USING ERRCODE = '22023';
  END IF;

  SELECT cv.full_name, cv.professional_title INTO v_name, v_title
    FROM public.clinician_verifications cv
   WHERE cv.clinician_id = v_uid AND cv.status = 'verified';

  SELECT r.submission_id, r.patient_id INTO v_sub, v_patient
    FROM public.review_requests r
   WHERE r.id = p_request_id AND r.status = 'pending'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.assessment_submissions
     SET reviewed_by    = v_uid,
         reviewed_at    = v_at,
         reviewer_name  = v_name,
         reviewer_title = v_title,
         review_source  = 'vwelfare_team',
         review_note    = v_note
   WHERE id = v_sub AND reviewed_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_reviewed' USING ERRCODE = '23505';
  END IF;

  UPDATE public.review_requests
     SET status = 'completed', closed_at = v_at, completed_by = v_uid
   WHERE id = p_request_id;

  INSERT INTO public.notifications (user_id, type, title_en, title_ar, body_en, body_ar, link)
  SELECT v_patient, 'review_completed',
         'Your result has been reviewed',
         'تمت مراجعة نتيجتك',
         'The Vwelfare Mental Health Center team has reviewed your result.',
         'راجع فريق مركز الرفاه لخدمات الصحة النفسية نتيجتك.',
         '/assessments/' || s.definition_id || '/results/' || s.id
    FROM public.assessment_submissions s WHERE s.id = v_sub;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id)
  VALUES (v_uid, 'vwelfare_review_completed', 'assessment_submission', v_sub);

  RETURN jsonb_build_object('reviewed_at', v_at, 'reviewer_name', v_name, 'reviewer_title', v_title);
END;
$$;
REVOKE ALL ON FUNCTION public.complete_vwelfare_review(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_vwelfare_review(uuid, text) TO authenticated;
