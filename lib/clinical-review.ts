/** Reviewer fields snapshotted on assessment_submissions by confirm_submission_review() / complete_vwelfare_review(). */
export interface SubmissionReview {
  reviewer_name: string | null
  reviewer_title: string | null
  reviewed_at: string | null
  /** 'vwelfare_team' when the user requested a review by the Vwelfare team; null for their own clinician. */
  review_source?: string | null
  review_note?: string | null
}

const TEAM_EN = 'the Vwelfare Mental Health Center team'
const TEAM_AR = 'فريق مركز الرفاه لخدمات الصحة النفسية'

export function isTeamReview(review: SubmissionReview | null | undefined): boolean {
  return review?.review_source === 'vwelfare_team'
}

/** "<name>, <title>" of the clinician who reviewed, or null. */
export function reviewerSignature(lang: string, review: SubmissionReview | null | undefined): string | null {
  if (!review?.reviewer_name) return null
  const isAr = lang === 'ar'
  return review.reviewer_title
    ? `${review.reviewer_name}${isAr ? '، ' : ', '}${review.reviewer_title}`
    : review.reviewer_name
}

/**
 * One-line review status for result pages, PDFs and clinician lists, or null
 * while the result has not been reviewed.
 * Own clinician: "Clinically reviewed by <name>, <title>".
 * Vwelfare team: "Reviewed by the Vwelfare Mental Health Center team · signed <name>, <title>".
 */
export function reviewedByLine(lang: string, review: SubmissionReview | null | undefined): string | null {
  if (!review?.reviewed_at) return null
  const isAr = lang === 'ar'
  const who = reviewerSignature(lang, review)
  if (isTeamReview(review)) {
    const base = isAr ? `تمت المراجعة بواسطة ${TEAM_AR}` : `Reviewed by ${TEAM_EN}`
    return who ? `${base} · ${isAr ? 'التوقيع:' : 'signed'} ${who}` : base
  }
  if (!who) return null
  return isAr ? `تمت مراجعة النتيجة بواسطة ${who}` : `Clinically reviewed by ${who}`
}

export const VWELFARE_TEAM_NAME = { en: TEAM_EN, ar: TEAM_AR }
