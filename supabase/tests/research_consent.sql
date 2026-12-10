-- Database checks for migration 20261210090000_research_consent.sql: only the
-- user can opt in or out of research use, and the guest-only submission column
-- can never be written by a signed-in client.
--
--   bash supabase/tests/run.sh research_consent.sql
--
-- Helpers and fixtures are the same as role_audit_followup.sql; everything is
-- rolled back at the end.

BEGIN;

-- ── helpers ───────────────────────────────────────────────
-- Drops the acting user's claims so fixture changes run as postgres again.
CREATE FUNCTION pg_temp.clear_claims() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', '', true),
         set_config('request.jwt.claim.role', '', true),
         set_config('request.jwt.claims', '', true);
$$;

-- Runs `stmt` as user `uid` with the given assurance level and reports
-- whether it took effect: an exception, or zero rows affected (RLS filtered
-- the row out), both count as "denied".
CREATE FUNCTION pg_temp.attempt(uid uuid, aal text, stmt text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  n bigint;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  BEGIN
    SET LOCAL ROLE authenticated;
    EXECUTE stmt;
    GET DIAGNOSTICS n = ROW_COUNT;
    RESET ROLE;
  EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    PERFORM pg_temp.clear_claims();
    RETURN 'denied: ' || SQLERRM;
  END;
  PERFORM pg_temp.clear_claims();
  RETURN CASE WHEN n > 0 THEN 'allowed' ELSE 'denied: 0 rows' END;
END;
$$;

CREATE FUNCTION pg_temp.expect(label text, uid uuid, aal text, stmt text, want text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  got text := pg_temp.attempt(uid, aal, stmt);
BEGIN
  IF split_part(got, ':', 1) <> want THEN
    RAISE EXCEPTION 'FAIL %: expected %, got %', label, want, got;
  END IF;
  RAISE NOTICE 'ok   %  (%)', label, got;
END;
$$;

-- Read check: does `uid` see exactly `want_rows` rows from `query`?
CREATE FUNCTION pg_temp.expect_rows(label text, uid uuid, aal text, query text, want_rows bigint)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  n bigint;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', uid::text, true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  SET LOCAL ROLE authenticated;
  EXECUTE 'SELECT count(*) FROM (' || query || ') q' INTO n;
  RESET ROLE;
  PERFORM pg_temp.clear_claims();
  IF n <> want_rows THEN
    RAISE EXCEPTION 'FAIL %: expected % rows, got %', label, want_rows, n;
  END IF;
  RAISE NOTICE 'ok   %  (% rows)', label, n;
END;
$$;

-- ── fixtures ──────────────────────────────────────────────
CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
INSERT INTO ids VALUES ('p', gen_random_uuid()), ('p2', gen_random_uuid()), ('a', gen_random_uuid());
GRANT SELECT ON ids TO authenticated;
INSERT INTO auth.users (id, email)
SELECT id, k || '-' || left(id::text, 8) || '@research-consent.test' FROM ids;
INSERT INTO public.profiles (id, role, full_name_en) SELECT id, 'patient', k FROM ids ON CONFLICT (id) DO NOTHING;
UPDATE public.profiles p SET role = CASE i.k WHEN 'a' THEN 'admin' ELSE 'patient' END FROM ids i WHERE p.id = i.id;
INSERT INTO public.patient_profiles (id) SELECT id FROM ids WHERE k IN ('p', 'p2') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.assessment_definitions (code, name_en, name_ar, total_questions)
SELECT 'RC_TEST', 'Research consent test', 'اختبار', 1
WHERE NOT EXISTS (SELECT 1 FROM public.assessment_definitions);
CREATE FUNCTION pg_temp.u(key text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM ids WHERE k = key $$;
INSERT INTO public.assessment_submissions (patient_id, definition_id, total_score, severity_band, high_risk_flag)
SELECT pg_temp.u('p'), (SELECT id FROM public.assessment_definitions LIMIT 1), 5, 'Mild', false;

-- ── checks ────────────────────────────────────────────────
SELECT pg_temp.expect('patient opts in on own profile', pg_temp.u('p'), 'aal1',
  format($q$UPDATE public.patient_profiles SET research_consent_at = now(), research_consent_version = '1.0' WHERE id = %L$q$, pg_temp.u('p')), 'allowed');
SELECT pg_temp.expect('patient re-opts in with an upsert (as the profile page does)', pg_temp.u('p'), 'aal1',
  format($q$INSERT INTO public.patient_profiles (id, research_consent_at, research_consent_version) VALUES (%L, now() + interval '1 second', '1.0')
            ON CONFLICT (id) DO UPDATE SET research_consent_at = EXCLUDED.research_consent_at, research_consent_version = EXCLUDED.research_consent_version$q$, pg_temp.u('p')), 'allowed');
SELECT pg_temp.expect('patient withdraws on own profile', pg_temp.u('p'), 'aal1',
  format($q$UPDATE public.patient_profiles SET research_consent_at = NULL WHERE id = %L$q$, pg_temp.u('p')), 'allowed');
SELECT pg_temp.expect('patient cannot opt in another patient', pg_temp.u('p'), 'aal1',
  format($q$UPDATE public.patient_profiles SET research_consent_at = now() WHERE id = %L$q$, pg_temp.u('p2')), 'denied');
SELECT pg_temp.expect('admin cannot opt a patient in', pg_temp.u('a'), 'aal2',
  format($q$UPDATE public.patient_profiles SET research_consent_at = now() WHERE id = %L$q$, pg_temp.u('p2')), 'denied');
SELECT pg_temp.expect('admin can still edit other profile fields', pg_temp.u('a'), 'aal2',
  format($q$UPDATE public.patient_profiles SET employment_status = 'employed' WHERE id = %L$q$, pg_temp.u('p2')), 'allowed');
SELECT pg_temp.expect('patient cannot set guest consent on own submission', pg_temp.u('p'), 'aal1',
  format($q$UPDATE public.assessment_submissions SET research_consent_at = now() WHERE patient_id = %L$q$, pg_temp.u('p')), 'denied');
SELECT pg_temp.expect('patient cannot insert a submission carrying guest consent', pg_temp.u('p'), 'aal1',
  format($q$INSERT INTO public.assessment_submissions (patient_id, definition_id, total_score, severity_band, research_consent_at)
            VALUES (%L, (SELECT id FROM public.assessment_definitions LIMIT 1), 1, 'Mild', now())$q$, pg_temp.u('p')), 'denied');

-- Server (no auth.uid()) may set both.
UPDATE public.patient_profiles SET research_consent_at = now() WHERE id = pg_temp.u('p2');
UPDATE public.assessment_submissions SET research_consent_at = now() WHERE patient_id = pg_temp.u('p');
DO $$ BEGIN RAISE NOTICE 'ok   server can set consent columns'; END $$;

-- Every change is audited exactly once: p opted in, re-opted in by upsert and withdrew; p2 opted in.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.audit_log
  WHERE target_id IN (pg_temp.u('p'), pg_temp.u('p2')) AND action LIKE 'research_consent_%';
  IF n <> 4 THEN RAISE EXCEPTION 'FAIL audit rows: expected 4, got %', n; END IF;
  RAISE NOTICE 'ok   consent changes audited (% rows)', n;
END $$;

ROLLBACK;
