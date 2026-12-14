import {
  SITE_URL,
  PUBLIC_MEDICAL_CONTENT_REVIEWED,
  PUBLIC_MEDICAL_CONTENT_REVIEWER,
  OWNER_ORGANIZATION,
  ORGANIZATION_SAME_AS,
} from '@/lib/site-url'
import type { FaqItem } from '@/lib/faq-content'

/** Page that states who runs V Welfare and how its health content is written and reviewed. */
export const EDITORIAL_POLICY_URL = `${SITE_URL}/about#editorial-policy`

/** The owner organisation, as a schema.org node. */
export function ownerOrganizationNode() {
  return {
    '@type': 'MedicalOrganization',
    '@id': `${SITE_URL}/#owner`,
    name: OWNER_ORGANIZATION.nameEn,
    alternateName: OWNER_ORGANIZATION.nameAr,
  }
}

export function organizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: 'V Welfare',
    url: SITE_URL,
    parentOrganization: ownerOrganizationNode(),
    publishingPrinciples: EDITORIAL_POLICY_URL,
    ...(ORGANIZATION_SAME_AS.length > 0 ? { sameAs: ORGANIZATION_SAME_AS } : {}),
    logo: `${SITE_URL}/logo.png`,
    description:
      'Bilingual mental health assessment and wellbeing platform offering validated psychometric screening in Arabic and English.',
    email: 'info@vwelfare.com',
    areaServed: ['SA', 'AE', 'Global'],
    availableLanguage: ['en', 'ar'],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: 'info@vwelfare.com',
      availableLanguage: ['English', 'Arabic'],
    },
  }
}

export function webSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'V Welfare',
    url: SITE_URL,
    inLanguage: ['en', 'ar'],
    description: 'Free validated mental health screening tools in Arabic and English.',
    publisher: { '@type': 'Organization', name: 'V Welfare', url: SITE_URL },
  }
}

export function webApplicationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'V Welfare',
    url: SITE_URL,
    description:
      'Compassionate, science-backed mental health assessments and wellbeing tools in Arabic and English.',
    applicationCategory: 'HealthApplication',
    operatingSystem: 'Web',
    inLanguage: ['ar', 'en'],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'SAR',
      description: 'Free mental health screening assessments',
    },
  }
}

export function faqPageSchema(items: FaqItem[], lang: 'en' | 'ar' = 'en') {
  const isAr = lang === 'ar'
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: isAr ? 'ar' : 'en',
    mainEntity: items.map(item => ({
      '@type': 'Question',
      name: isAr ? item.questionAr : item.questionEn,
      acceptedAnswer: {
        '@type': 'Answer',
        text: isAr ? item.answerAr : item.answerEn,
      },
    })),
  }
}

export function medicalWebPageSchema(opts: {
  name: string
  description: string
  path: string
  citation?: string
  lang?: 'en' | 'ar'
}) {
  const lang = opts.lang ?? 'en'
  return {
    '@context': 'https://schema.org',
    '@type': 'MedicalWebPage',
    name: opts.name,
    description: opts.description,
    url: `${SITE_URL}${opts.path}${lang === 'ar' ? '?lang=ar' : ''}`,
    inLanguage: lang,
    lastReviewed: PUBLIC_MEDICAL_CONTENT_REVIEWED,
    dateModified: PUBLIC_MEDICAL_CONTENT_REVIEWED,
    medicalAudience: {
      '@type': 'MedicalAudience',
      audienceType: 'Patient',
    },
    isPartOf: { '@type': 'WebSite', name: 'V Welfare', url: SITE_URL },
    publisher: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: 'V Welfare', url: SITE_URL },
    publishingPrinciples: EDITORIAL_POLICY_URL,
    ...(PUBLIC_MEDICAL_CONTENT_REVIEWER
      ? {
          reviewedBy: PUBLIC_MEDICAL_CONTENT_REVIEWER.kind === 'Organization'
            ? ownerOrganizationNode()
            : {
                '@type': 'Person',
                name: lang === 'ar' ? PUBLIC_MEDICAL_CONTENT_REVIEWER.nameAr : PUBLIC_MEDICAL_CONTENT_REVIEWER.nameEn,
                ...(PUBLIC_MEDICAL_CONTENT_REVIEWER.titleEn
                  ? { jobTitle: lang === 'ar' ? PUBLIC_MEDICAL_CONTENT_REVIEWER.titleAr : PUBLIC_MEDICAL_CONTENT_REVIEWER.titleEn }
                  : {}),
                ...(PUBLIC_MEDICAL_CONTENT_REVIEWER.url ? { url: PUBLIC_MEDICAL_CONTENT_REVIEWER.url } : {}),
              },
        }
      : {}),
    ...(opts.citation
      ? {
          citation: {
            '@type': 'CreativeWork',
            name: opts.citation,
          },
        }
      : {}),
  }
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  }
}

export function itemListSchema(items: { name: string; url: string; description: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      url: item.url,
      description: item.description,
    })),
  }
}

export function aboutPageSchema(opts: { name: string; description: string; lang: 'en' | 'ar' }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: opts.name,
    description: opts.description,
    url: `${SITE_URL}/about${opts.lang === 'ar' ? '?lang=ar' : ''}`,
    inLanguage: opts.lang,
    isPartOf: { '@type': 'WebSite', name: 'V Welfare', url: SITE_URL },
    mainEntity: { '@id': `${SITE_URL}/#organization` },
  }
}
