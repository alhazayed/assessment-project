/** Canonical production site URL — single source of truth for SEO / GEO metadata. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://app.vwelfare.com').replace(/\/$/, '')

export function absoluteUrl(path: string): string {
  if (path.startsWith('http')) return path
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/** Last content review date for public medical/educational pages (ISO date). */
export const PUBLIC_MEDICAL_CONTENT_REVIEWED = '2026-07-27'

/**
 * Clinician who reviewed the public medical/educational content. While null,
 * the "reviewed by" line and the schema.org `reviewedBy` field are omitted:
 * never fill this with a placeholder, it must name a real reviewer.
 */
export const PUBLIC_MEDICAL_CONTENT_REVIEWER: {
  nameEn: string
  nameAr: string
  /** Credentials, e.g. "Consultant Psychiatrist". */
  titleEn: string
  titleAr: string
  /** Optional public profile URL. */
  url?: string
} | null = null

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
