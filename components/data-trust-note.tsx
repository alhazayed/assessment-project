import Link from 'next/link'
import { Lock } from 'lucide-react'
import type { Lang } from '@/lib/i18n'

/**
 * Short "who runs this and where your answers go" note for tests and results.
 * Keep it true to the code: guest answers (app/api/submit-assessment-guest)
 * are stored without name or email and never sent to an AI service; for
 * signed-in users the AI summary (app/api/synthesis) and Wafi chat
 * (app/api/ai-chat) send scrubbed text to Google Gemini.
 */
export default function DataTrustNote({ lang, guest = false, className = '' }: { lang: Lang; guest?: boolean; className?: string }) {
  const isAr = lang === 'ar'
  const body = guest
    ? (isAr
        ? 'تدير V Welfare هذه المنصة المجانية للفحص النفسي. تُحفظ إجاباتك هنا بدون اسمك أو بريدك الإلكتروني، ولا تُرسل إلى أي خدمة ذكاء اصطناعي.'
        : 'V Welfare runs this free screening site. Your answers here are stored without your name or email, and they are not sent to any AI service.')
    : (isAr
        ? 'تدير V Welfare هذه المنصة المجانية للفحص النفسي. تُحفظ نتائجك في حسابك ولا تُباع أبداً. عند استخدام الملخص الذكي أو المساعد «وافي» تُرسل نتائجك إلى Google Gemini بعد حذف اسمك وبيانات التواصل.'
        : 'V Welfare runs this free screening site. Your results are kept in your account and never sold. If you use the AI summary or the Wafi assistant, your results go to Google Gemini with your name and contact details removed.')
  return (
    <div className={`flex items-start gap-2.5 p-3.5 rounded-xl text-[12.5px] leading-relaxed ${className}`} style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--text-secondary)' }}>
      <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--vw-blue)' }} aria-hidden="true" />
      <p>
        {body}{' '}
        <Link href="/privacy" className="font-semibold" style={{ color: 'var(--vw-blue)' }}>
          {isAr ? 'سياسة الخصوصية' : 'Privacy policy'}
        </Link>
        {' · '}
        <a href="mailto:info@vwelfare.com" className="font-semibold" style={{ color: 'var(--vw-blue)' }} dir="ltr">info@vwelfare.com</a>
      </p>
    </div>
  )
}
