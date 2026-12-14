import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { getLanguage } from '@/lib/get-language'
import AssessmentResultView from '@/components/assessment-result-view'
import type { AssessmentDefinition } from '@/lib/types'
import { reviewedByLine, reviewerSignature, isTeamReview } from '@/lib/clinical-review'
import TeamReviewPanel from '@/components/team-review-panel'

interface Props {
  params: Promise<{ id: string; submissionId: string }>
}

export const metadata = {
  robots: { index: false, follow: false },
}

export default async function SubmissionResultPage(props: Props) {
  const { id, submissionId } = await props.params
  const supabase = await createClient()
  const lang = await getLanguage()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/assessments/${id}/results/${submissionId}`)}`)
  }

  const [{ data: submission }, { data: profile }, { data: openRequests }] = await Promise.all([
    supabase
      .from('assessment_submissions')
      .select('*, assessment_definitions(*)')
      .eq('id', submissionId)
      .eq('patient_id', user.id)
      .eq('definition_id', id)
      .single(),
    supabase
      .from('profiles')
      .select('full_name_en, full_name_ar')
      .eq('id', user.id)
      .single(),
    // At most one open review request per user (unique index), so this is 0 or 1 rows.
    supabase
      .from('review_requests')
      .select('id, submission_id')
      .eq('patient_id', user.id)
      .eq('status', 'pending'),
  ])

  if (!submission) notFound()

  const definition = submission.assessment_definitions as AssessmentDefinition | null
  if (!definition) notFound()

  // severity_band stores English band label from scoring
  const bandEn = submission.severity_band ?? ''
  const bandContent = definition.scoring_logic as Array<{ severity_en: string; severity_ar: string }> | null
  const matchedBand = bandContent?.find(b => b.severity_en === bandEn)
  const bandAr = matchedBand?.severity_ar ?? bandEn

  const openRequest = openRequests?.[0] ?? null
  const teamReview = submission.reviewed_at && isTeamReview(submission)
    ? { note: submission.review_note ?? '', signature: reviewerSignature(lang, submission), reviewedAt: submission.reviewed_at }
    : null

  return (
    <>
    <AssessmentResultView
      lang={lang}
      definition={definition}
      score={submission.total_score}
      bandEn={bandEn}
      bandAr={bandAr}
      highRisk={submission.high_risk_flag}
      submittedAt={submission.submitted_at}
      patientNames={{ en: profile?.full_name_en ?? '', ar: profile?.full_name_ar ?? null }}
      submissionId={submission.id}
      reviewedBy={reviewedByLine(lang, submission)}
    />
    <div className="max-w-3xl mx-auto px-4 pb-10">
      <TeamReviewPanel
        lang={lang}
        submissionId={submission.id}
        teamReview={teamReview}
        reviewedByOwnClinician={Boolean(submission.reviewed_at) && !teamReview}
        openRequestId={openRequest && openRequest.submission_id === submission.id ? openRequest.id : null}
        otherOpenRequest={openRequest !== null && openRequest.submission_id !== submission.id}
      />
    </div>
    </>
  )
}
