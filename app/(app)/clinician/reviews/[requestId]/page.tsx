import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getLanguage } from '@/lib/get-language'
import { AlertTriangle } from 'lucide-react'
import ReviewForm from './review-form'

export const dynamic = 'force-dynamic'

interface Answer {
  n: number
  question_en: string
  question_ar: string
  answer_en: string
  answer_ar: string
  value: number
  is_safety_item: boolean
}

interface RequestDetail {
  request_id: string
  requested_at: string
  assessment_en: string
  assessment_ar: string
  code: string
  total_score: number
  severity_band: string
  high_risk_flag: boolean
  submitted_at: string
  answers: Answer[]
}

export default async function ReviewRequestPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) notFound()
  const supabase = await createClient()
  const lang = await getLanguage()
  const isAr = lang === 'ar'
  const { data, error } = await supabase.rpc('get_vwelfare_review_request', { p_request_id: requestId })
  if (error || !data) notFound()
  const d = data as RequestDetail

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <Link href="/clinician/reviews" className="text-[13px] font-semibold" style={{ color: '#1D6296' }}>
        {isAr ? '→ كل الطلبات' : '← All requests'}
      </Link>
      <h1 className="text-2xl font-bold mt-3 mb-1" style={{ color: 'var(--text-primary)' }}>
        {isAr ? d.assessment_ar : d.assessment_en}
      </h1>
      <p className="text-[14px] mb-6" style={{ color: 'var(--text-secondary)' }}>
        {isAr ? 'الدرجة' : 'Score'} <strong>{d.total_score}</strong> · {d.severity_band} ·{' '}
        {isAr ? 'أُجري في' : 'taken'} {new Date(d.submitted_at).toLocaleDateString(isAr ? 'ar' : 'en')}
      </p>

      {d.high_risk_flag && (
        <div className="alert-error mb-6 flex items-start gap-2">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
          <p className="text-sm">
            {isAr
              ? 'هذه النتيجة عالية الخطورة. اتبع بروتوكول السلامة في المركز إلى جانب المراجعة المكتوبة.'
              : 'This result is flagged high risk. Follow the center’s safety protocol as well as writing the review.'}
          </p>
        </div>
      )}

      <section className="card p-6 mb-6">
        <h2 className="text-[15px] font-bold mb-3" style={{ color: 'var(--text-primary)' }}>{isAr ? 'الإجابات' : 'Answers'}</h2>
        <ol className="space-y-3">
          {d.answers.map(a => (
            <li key={a.n} className="text-[13.5px]">
              <p style={{ color: 'var(--text-primary)' }}>
                {a.n}. {isAr ? a.question_ar : a.question_en}
                {a.is_safety_item && <span className="ms-2 text-[11px] font-semibold text-red-600">{isAr ? 'بند سلامة' : 'safety item'}</span>}
              </p>
              <p style={{ color: 'var(--text-secondary)' }}>
                → {isAr ? a.answer_ar : a.answer_en} ({a.value})
              </p>
            </li>
          ))}
        </ol>
      </section>

      <ReviewForm lang={lang} requestId={d.request_id} />
    </div>
  )
}
