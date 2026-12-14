import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getLanguage } from '@/lib/get-language'
import { AlertTriangle } from 'lucide-react'

export const dynamic = 'force-dynamic'

interface QueueRow {
  request_id: string
  requested_at: string
  assessment_en: string
  assessment_ar: string
  total_score: number
  severity_band: string
  high_risk_flag: boolean
  submitted_at: string
}

export default async function ReviewQueuePage() {
  const supabase = await createClient()
  const lang = await getLanguage()
  const isAr = lang === 'ar'
  const { data, error } = await supabase.rpc('list_vwelfare_review_queue')
  const rows = (data ?? []) as QueueRow[]

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
        {isAr ? 'طلبات المراجعة' : 'Review requests'}
      </h1>
      <p className="text-[14px] mb-6" style={{ color: 'var(--text-secondary)' }}>
        {isAr
          ? 'نتائج طلب أصحابها مراجعة من فريق مركز الرفاه. النتائج عالية الخطورة أولًا، ثم الأقدم.'
          : 'Results whose owners asked for a review by the Vwelfare Mental Health Center team. High-risk results first, then oldest first.'}
      </p>

      {error ? (
        <p className="card p-6 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
          {isAr ? 'هذه الصفحة لأعضاء فريق المراجعة في مركز الرفاه فقط.' : 'This page is only for members of the Vwelfare review team.'}
        </p>
      ) : rows.length === 0 ? (
        <p className="card p-6 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
          {isAr ? 'لا توجد طلبات مفتوحة.' : 'No open requests.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map(r => (
            <li key={r.request_id}>
              <Link href={`/clinician/reviews/${r.request_id}`} className="card p-4 flex items-center justify-between gap-3 no-underline hover:opacity-90">
                <span>
                  <span className="block text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {isAr ? r.assessment_ar : r.assessment_en}
                  </span>
                  <span className="block text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'الدرجة' : 'Score'} {r.total_score} · {r.severity_band} ·{' '}
                    {isAr ? 'طُلبت في' : 'requested'} {new Date(r.requested_at).toLocaleDateString(isAr ? 'ar' : 'en')}
                  </span>
                </span>
                {r.high_risk_flag && (
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-red-600">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" /> {isAr ? 'خطورة عالية' : 'High risk'}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
