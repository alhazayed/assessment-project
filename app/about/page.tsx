import Link from 'next/link'
import { localizedPublicMetadata } from '@/lib/public-metadata'
import PublicMarketingShell from '@/components/public-marketing-shell'
import { getLanguage } from '@/lib/get-language'
import { aboutPageSchema, breadcrumbSchema } from '@/lib/geo-schema'
import {
  OWNER_ORGANIZATION,
  PUBLIC_MEDICAL_CONTENT_REVIEWED,
  PUBLIC_MEDICAL_CONTENT_REVIEWER,
} from '@/lib/site-url'

const COPY = {
  en: {
    title: 'Who runs V Welfare, and how we check our content',
    description:
      'Who runs V Welfare, a free Arabic and English mental health screening platform, and how its health content is sourced, reviewed and corrected.',
  },
  ar: {
    title: 'من يدير V Welfare، وكيف نراجع محتواها',
    description:
      'من يدير V Welfare، منصة الفحص النفسي المجانية بالعربية والإنجليزية، وكيف نكتب محتواها الصحي ونراجعه ونصححه.',
  },
}

export async function generateMetadata() {
  return localizedPublicMetadata({ ...COPY, path: '/about' })
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card p-6 mb-6 scroll-mt-24">
      <h2 className="text-[18px] font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h2>
      <div className="space-y-3 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {children}
      </div>
    </section>
  )
}

export default async function AboutPage() {
  const lang = await getLanguage()
  const isRtl = lang === 'ar'
  const copy = COPY[lang]
  const owner = isRtl ? OWNER_ORGANIZATION.nameAr : OWNER_ORGANIZATION.nameEn
  const reviewer = PUBLIC_MEDICAL_CONTENT_REVIEWER

  const schemas = [
    aboutPageSchema({ name: copy.title, description: copy.description, lang }),
    breadcrumbSchema([
      { name: isRtl ? 'الرئيسية' : 'Home', path: '/' },
      { name: isRtl ? 'من نحن' : 'About', path: '/about' },
    ]),
  ]

  return (
    <PublicMarketingShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemas) }} />
      <div className="max-w-3xl mx-auto px-6 py-16">
        <h1
          className="text-[32px] sm:text-[36px] font-extrabold tracking-tight mb-4"
          style={{ color: 'var(--text-primary)', letterSpacing: '-0.025em' }}
        >
          {copy.title}
        </h1>
        <p className="text-lg mb-10" style={{ color: 'var(--text-secondary)' }}>
          {isRtl
            ? `V Welfare منصة مجانية للفحص النفسي باللغتين العربية والإنجليزية، يملكها ويديرها ${owner}.`
            : `V Welfare is a free mental health screening platform in Arabic and English, owned and run by ${owner}.`}
        </p>

        <Section title={isRtl ? 'ما هي V Welfare؟' : 'What is V Welfare?'}>
          {isRtl ? (
            <>
              <p>
                تتيح V Welfare لأي شخص إجراء استبيانات نفسية معتمدة علميًا، مثل PHQ-9 للاكتئاب وGAD-7 للقلق، بالعربية أو
                الإنجليزية، ومعرفة ما تعنيه درجته. الفحص مجاني.
              </p>
              <p>
                الفحص ليس تشخيصًا. النتيجة تساعدك على فهم أعراضك وعلى الحديث مع مختص، ولا تُغني عن تقييم سريري.
              </p>
              <p>
                يمكن للأخصائيين النفسيين والأطباء دعوة مراجعيهم ومتابعة نتائجهم، ومراجعة كل نتيجة وتأكيدها قبل أن تظهر
                باسمهم.
              </p>
            </>
          ) : (
            <>
              <p>
                V Welfare lets anyone take validated psychological questionnaires, such as the PHQ-9 for depression and the
                GAD-7 for anxiety, in Arabic or English, and see what their score means. Screening is free.
              </p>
              <p>
                Screening is not a diagnosis. A result helps you understand your symptoms and talk to a professional; it does
                not replace a clinical assessment.
              </p>
              <p>
                Psychologists and doctors can invite their clients, follow their results, and review and confirm each result
                before it carries their name.
              </p>
            </>
          )}
        </Section>

        <Section title={isRtl ? 'ما لا تفعله V Welfare' : 'What V Welfare does not do'}>
          <p>
            {isRtl
              ? 'لا تُشخّص V Welfare، ولا تُغني عن الأخصائي النفسي أو الطبيب. وليست خدمة طوارئ: إذا كنت في خطر فاتصل برقم الطوارئ في بلدك أو '
              : 'It does not diagnose. It does not replace a psychologist or doctor. It is not an emergency service: if you are in danger, call your local emergency number or '}
            <Link href="/emergency" className="font-semibold" style={{ color: '#1D6296' }}>
              {isRtl ? 'افتح صفحة الطوارئ' : 'open our emergency page'}
            </Link>
            {isRtl
              ? '. ولا تبيع بياناتك، ولا تُظهر نتائجك لأحد إلا إذا شاركتها.'
              : '. It does not sell your data, and it does not show your results to anyone unless you share them.'}
          </p>
        </Section>

        <Section title={isRtl ? 'من يقف وراء المنصة' : 'Who is behind it'}>
          <p>
            {isRtl
              ? `المنصة مملوكة لـ${OWNER_ORGANIZATION.nameAr} (${OWNER_ORGANIZATION.nameEn})، وهو المسؤول عن محتواها وعن حماية بيانات مستخدميها.`
              : `The platform is owned by ${OWNER_ORGANIZATION.nameEn} (${OWNER_ORGANIZATION.nameAr}), which is responsible for its content and for protecting its users' data.`}
          </p>
          <p>{isRtl ? 'مقرّ المركز عمّان، الأردن، ويعمل منذ عام 2022.' : 'The centre is based in Amman, Jordan, and has been open since 2022.'}</p>
          <p>
            {isRtl ? 'للتواصل: ' : 'Contact: '}
            <a href="mailto:info@vwelfare.com" className="font-semibold" style={{ color: '#1D6296' }} dir="ltr">
              info@vwelfare.com
            </a>
          </p>
        </Section>

        <Section id="editorial-policy" title={isRtl ? 'السياسة التحريرية' : 'Editorial policy'}>
          {isRtl ? (
            <>
              <p>
                <strong>ما ننشره.</strong> صفحات مكتبة التعلم والأسئلة الشائعة تشرح أدوات الفحص النفسي: ما تقيسه، وكيف
                تُحتسب، وما تعنيه الدرجات، ومتى تطلب المساعدة.
              </p>
              <p>
                <strong>المصادر.</strong> نعتمد على الدراسات الأصلية التي طوّرت كل أداة وأثبتت صلاحيتها، وعلى حدود الدرجات
                المنشورة فيها. تذكر كل صفحة مرجعها. حدود الدرجات في صفحات التعلم هي نفسها التي تستخدمها المنصة في احتساب
                النتائج.
              </p>
              <p>
                <strong>المراجعة.</strong> تحمل كل صفحة تاريخ آخر مراجعة (آخر مراجعة عامة: {PUBLIC_MEDICAL_CONTENT_REVIEWED}).
                {reviewer
                  ? ` راجع المحتوى سريريًا: ${reviewer.nameAr}، ${reviewer.titleAr}.`
                  : ' نعيد مراجعة المحتوى عند صدور أدلة جديدة أو عند تغيّر طريقة الاحتساب.'}
              </p>
              <p>
                <strong>السلامة.</strong> لا نقدّم تشخيصًا ولا نعد بنتائج علاجية. نتّبع إرشادات منظمة الصحة العالمية للحديث
                الآمن عن الانتحار، ونضع رابطًا لأرقام الطوارئ وخطوط الدعم في كل صفحة عامة.
              </p>
              <p>
                <strong>التصحيحات.</strong> إن وجدت خطأ، راسلنا على{' '}
                <a href="mailto:info@vwelfare.com" dir="ltr" style={{ color: '#1D6296' }}>
                  info@vwelfare.com
                </a>
                . نصحح الأخطاء ونحدّث تاريخ المراجعة.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>What we publish.</strong> Our Learn library and FAQ explain mental health screening tools: what each
                one measures, how it is scored, what the scores mean, and when to seek help.
              </p>
              <p>
                <strong>Sources.</strong> We rely on the original studies that developed and validated each tool, and on the
                score cutoffs they publish. Every page names its reference. The score ranges on our Learn pages are the same
                ones the platform uses to score results.
              </p>
              <p>
                <strong>Review.</strong> Every page shows when it was last reviewed (latest site-wide review:{' '}
                {PUBLIC_MEDICAL_CONTENT_REVIEWED}).
                {reviewer
                  ? ` Clinically reviewed by ${reviewer.nameEn}, ${reviewer.titleEn}.`
                  : ' We review content again when new evidence appears or a scoring method changes.'}
              </p>
              <p>
                <strong>Safety.</strong> We do not diagnose or promise treatment outcomes. We follow the World Health
                Organization&apos;s guidance on safe messaging about suicide, and link to emergency and support numbers from
                every public page.
              </p>
              <p>
                <strong>Corrections.</strong> If you spot an error, email{' '}
                <a href="mailto:info@vwelfare.com" style={{ color: '#1D6296' }}>
                  info@vwelfare.com
                </a>
                . We fix it and update the review date.
              </p>
            </>
          )}
        </Section>

        <Section title={isRtl ? 'بياناتك' : 'Your data'}>
          <p>
            {isRtl
              ? 'نتائجك خاصة بك ولا تُنشر. لا يراها مختص إلا إذا شاركتها معه. لا تُستخدم بياناتك في البحث إلا بموافقتك الصريحة، وبعد إزالة ما يدل على هويتك.'
              : 'Your results are yours and are never published. A clinician sees them only if you share them. Your data is used for research only with your explicit consent, and only after anything that identifies you is removed.'}{' '}
            <Link href="/privacy" className="font-semibold" style={{ color: '#1D6296' }}>
              {isRtl ? 'سياسة الخصوصية' : 'Privacy policy'}
            </Link>
          </p>
        </Section>

        <div className="mt-10 flex flex-wrap gap-3 justify-center">
          <Link href="/learn" className="btn-primary">
            {isRtl ? 'مكتبة التعلم' : 'Browse Learn'}
          </Link>
          <Link href="/faq" className="btn-accent">
            {isRtl ? 'الأسئلة الشائعة' : 'Read the FAQ'}
          </Link>
        </div>
      </div>
    </PublicMarketingShell>
  )
}
