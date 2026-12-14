'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ShieldCheck, Loader2, Clock } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Lang } from '@/lib/i18n'
import { VWELFARE_TEAM_NAME } from '@/lib/clinical-review'

export interface TeamReviewPanelProps {
  lang: Lang
  submissionId: string
  /** Set once the Vwelfare team has reviewed this result. */
  teamReview: { note: string; signature: string | null; reviewedAt: string } | null
  /** Reviewed by the user's own clinician: no team request is offered. */
  reviewedByOwnClinician: boolean
  /** This result's open request, if any. */
  openRequestId: string | null
  /** The user has an open request for another result. */
  otherOpenRequest: boolean
}

const COPY = {
  en: {
    title: 'Free review by the Vwelfare team',
    pitch: 'A clinician from the Vwelfare Mental Health Center team can read this result and your answers and write you a short review. It is free, and you can have one request open at a time.',
    consent: 'I agree to share this result and my answers with the Vwelfare Mental Health Center clinical team for this review.',
    request: 'Request a review',
    sending: 'Sending…',
    pending: 'Your review request is with the Vwelfare team. We will notify you when it is ready.',
    cancel: 'Cancel request',
    other: 'You already have a review request open for another result. You can request another one once it is done.',
    reviewed: `Reviewed by ${VWELFARE_TEAM_NAME.en}`,
    signed: 'Signed',
    notDiagnosis: 'A review is not a diagnosis. If you are in danger, call your local emergency number now.',
    errors: {
      open_request_exists: 'You already have a review request open.',
      already_reviewed: 'This result has already been reviewed.',
      already_requested: 'A review has already been requested for this result.',
      generic: 'Something went wrong. Please try again.',
    },
  },
  ar: {
    title: 'مراجعة مجانية من فريق الرفاه',
    pitch: 'يمكن لأحد المختصين في فريق مركز الرفاه لخدمات الصحة النفسية قراءة هذه النتيجة وإجاباتك وكتابة مراجعة قصيرة لك. الخدمة مجانية، ويمكنك أن يكون لديك طلب واحد مفتوح في كل مرة.',
    consent: 'أوافق على مشاركة هذه النتيجة وإجاباتي مع الفريق السريري في مركز الرفاه لخدمات الصحة النفسية لإجراء هذه المراجعة.',
    request: 'اطلب مراجعة',
    sending: 'جارٍ الإرسال…',
    pending: 'طلب المراجعة لدى فريق الرفاه. سنُعلمك عندما تكون جاهزة.',
    cancel: 'إلغاء الطلب',
    other: 'لديك طلب مراجعة مفتوح لنتيجة أخرى. يمكنك طلب مراجعة جديدة بعد اكتماله.',
    reviewed: `تمت المراجعة بواسطة ${VWELFARE_TEAM_NAME.ar}`,
    signed: 'التوقيع',
    notDiagnosis: 'المراجعة ليست تشخيصًا. إن كنت في خطر، اتصل برقم الطوارئ المحلي الآن.',
    errors: {
      open_request_exists: 'لديك طلب مراجعة مفتوح بالفعل.',
      already_reviewed: 'تمت مراجعة هذه النتيجة بالفعل.',
      already_requested: 'تم طلب مراجعة لهذه النتيجة بالفعل.',
      generic: 'حدث خطأ. حاول مرة أخرى.',
    },
  },
}

export default function TeamReviewPanel({
  lang,
  submissionId,
  teamReview,
  reviewedByOwnClinician,
  openRequestId,
  otherOpenRequest,
}: TeamReviewPanelProps) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const c = lang === 'ar' ? COPY.ar : COPY.en
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (teamReview) {
    const date = new Date(teamReview.reviewedAt).toLocaleDateString(lang === 'ar' ? 'ar' : 'en', {
      year: 'numeric', month: 'long', day: 'numeric',
    })
    return (
      <section className="card p-6 mt-6 text-start" aria-labelledby="team-review-title">
        <h3 id="team-review-title" className="flex items-center gap-2 text-[15px] font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
          <ShieldCheck className="w-5 h-5 text-green-600 flex-shrink-0" aria-hidden="true" />
          {c.reviewed}
        </h3>
        <p className="text-[14px] leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>
          {teamReview.note}
        </p>
        <p className="mt-4 text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          {c.signed}: {teamReview.signature ?? VWELFARE_TEAM_NAME[lang === 'ar' ? 'ar' : 'en']} · {date}
        </p>
        <p className="mt-3 text-[12px]" style={{ color: 'var(--text-muted)' }}>{c.notDiagnosis}</p>
      </section>
    )
  }

  if (reviewedByOwnClinician) return null

  async function request() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('request_vwelfare_review', { p_submission_id: submissionId })
    if (err) {
      const key = (['open_request_exists', 'already_reviewed', 'already_requested'] as const)
        .find(k => err.message?.includes(k))
      setError(c.errors[key ?? 'generic'])
      setBusy(false)
      return
    }
    router.refresh()
  }

  async function cancel() {
    if (!openRequestId) return
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('cancel_vwelfare_review', { p_request_id: openRequestId })
    if (err) {
      setError(c.errors.generic)
      setBusy(false)
      return
    }
    router.refresh()
  }

  return (
    <section className="card p-6 mt-6 text-start" aria-labelledby="team-review-title">
      <h3 id="team-review-title" className="flex items-center gap-2 text-[15px] font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
        <ShieldCheck className="w-5 h-5 text-brand-500 flex-shrink-0" aria-hidden="true" />
        {c.title}
      </h3>

      {openRequestId ? (
        <>
          <p className="flex items-start gap-2 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
            <Clock className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
            {c.pending}
          </p>
          <button type="button" onClick={cancel} disabled={busy} className="mt-3 text-[13px] font-semibold underline" style={{ color: 'var(--text-muted)' }}>
            {c.cancel}
          </button>
        </>
      ) : otherOpenRequest ? (
        <p className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>{c.other}</p>
      ) : (
        <>
          <p className="text-[14px] leading-relaxed mb-4" style={{ color: 'var(--text-secondary)' }}>{c.pitch}</p>
          <label className="flex items-start gap-2 text-[13px] mb-4 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
            <input type="checkbox" className="mt-0.5" checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>{c.consent}</span>
          </label>
          <button type="button" onClick={request} disabled={!consent || busy} className="btn-primary disabled:opacity-50">
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {c.sending}</> : c.request}
          </button>
        </>
      )}

      {error && <p role="alert" className="mt-3 text-[13px] text-red-600">{error}</p>}
    </section>
  )
}
