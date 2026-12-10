-- Opt-in research consent.
--
-- Registered users: patient_profiles.research_consent_at / _version. Set when
-- the user opts in from their profile, cleared (NULL) when they withdraw.
-- Only the user themselves (or the server, which has no auth.uid()) may change
-- it; an admin editing a profile cannot opt someone in or out.
--
-- Guests: assessment_submissions.research_consent_at, set only by the guest
-- submit endpoint (service role) when the guest ticks the opt-in box.
--
-- The admin Excel export includes per-question answers only for submissions
-- covered by one of these consents.

ALTER TABLE public.patient_profiles
  ADD COLUMN IF NOT EXISTS research_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS research_consent_version text;

ALTER TABLE public.assessment_submissions
  ADD COLUMN IF NOT EXISTS research_consent_at timestamptz;

-- Guards who may change the profile consent (BEFORE) and writes one audit row
-- for every real change (AFTER, so an upsert that fires both the INSERT and the
-- UPDATE path still logs once). The trail does not depend on the browser.
CREATE OR REPLACE FUNCTION public.guard_research_consent()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.research_consent_at IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND (NEW.research_consent_at IS DISTINCT FROM OLD.research_consent_at
         OR NEW.research_consent_version IS DISTINCT FROM OLD.research_consent_version)) THEN
    IF auth.uid() IS NOT NULL AND auth.uid() <> NEW.id THEN
      RAISE EXCEPTION 'Only the user can change their research consent'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_research_consent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.research_consent_at IS NULL)
     OR (TG_OP = 'UPDATE' AND NEW.research_consent_at IS NOT DISTINCT FROM OLD.research_consent_at
         AND NEW.research_consent_version IS NOT DISTINCT FROM OLD.research_consent_version) THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (
    COALESCE(auth.uid(), NEW.id),
    CASE WHEN NEW.research_consent_at IS NULL THEN 'research_consent_withdrawn' ELSE 'research_consent_given' END,
    'patient_profile',
    NEW.id,
    jsonb_build_object('version', NEW.research_consent_version, 'by', CASE WHEN auth.uid() IS NULL THEN 'server' ELSE 'user' END)
  );
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_research_consent() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_research_consent() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guard_research_consent ON public.patient_profiles;
CREATE TRIGGER guard_research_consent
  BEFORE INSERT OR UPDATE OF research_consent_at, research_consent_version ON public.patient_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_research_consent();

DROP TRIGGER IF EXISTS audit_research_consent ON public.patient_profiles;
CREATE TRIGGER audit_research_consent
  AFTER INSERT OR UPDATE OF research_consent_at, research_consent_version ON public.patient_profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_research_consent();

-- The submission column is guest-only and written by the service role, so a
-- signed-in client can never set or change it.
CREATE OR REPLACE FUNCTION public.guard_submission_research_consent()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.research_consent_at IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.research_consent_at IS DISTINCT FROM OLD.research_consent_at) THEN
    RAISE EXCEPTION 'research_consent_at is set by the server only'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_submission_research_consent ON public.assessment_submissions;
CREATE TRIGGER guard_submission_research_consent
  BEFORE INSERT OR UPDATE OF research_consent_at ON public.assessment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_submission_research_consent();
