/** Canonical production site URL — single source of truth for SEO / GEO metadata. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://app.vwelfare.com').replace(/\/$/, '')

export function absoluteUrl(path: string): string {
  if (path.startsWith('http')) return path
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/** Last content review date for public medical/educational pages (ISO date). */
export const PUBLIC_MEDICAL_CONTENT_REVIEWED = '2026-07-27'

/**
 * Who reviews the public medical/educational content (Learn pages, FAQ).
 * The user decided on 2026-12-13 that this is the Vwelfare Mental Health
 * Center team rather than one named person. While null, the "reviewed by"
 * line and the schema.org `reviewedBy` field are omitted: never fill this
 * with a placeholder, it must name the real reviewer.
 */
export const PUBLIC_MEDICAL_CONTENT_REVIEWER: {
  kind: 'Organization' | 'Person'
  nameEn: string
  nameAr: string
  /** Credentials for a person, e.g. "Consultant Psychiatrist". */
  titleEn?: string
  titleAr?: string
  /** Optional public profile URL. */
  url?: string
} | null = {
  kind: 'Organization',
  nameEn: 'the Vwelfare Mental Health Center team',
  nameAr: 'فريق مركز الرفاه لخدمات الصحة النفسية',
}

/** "<name>, <title>" for a reviewer, or just the name when there is no title. */
export function reviewerLabel(
  r: { nameEn: string; nameAr: string; titleEn?: string; titleAr?: string },
  lang: 'en' | 'ar',
): string {
  const name = lang === 'ar' ? r.nameAr : r.nameEn
  const title = lang === 'ar' ? r.titleAr : r.titleEn
  return title ? `${name}${lang === 'ar' ? '، ' : ', '}${title}` : name
}

/** Date the non-medical public pages (home, about, clinicians, contact…) last changed (ISO date). */
export const PUBLIC_SITE_PAGES_UPDATED = '2026-12-11'

/** The organisation that owns and runs V Welfare. Use these exact names everywhere. */
export const OWNER_ORGANIZATION = {
  nameEn: 'Vwelfare Mental Health Center',
  nameAr: 'مركز الرفاه لخدمات الصحة النفسية',
} as const

/**
 * Official public profiles of V Welfare / its owner (social accounts, Google
 * Business Profile, directory listings). Emitted as schema.org `sameAs` so AI
 * and search engines can tie the site to the same entity. Only add profiles
 * the organisation actually controls; leave empty rather than guess.
 */
export const ORGANIZATION_SAME_AS: string[] = []
