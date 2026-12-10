import { NextResponse } from 'next/server'
import { requireAdmin, adminRouteError } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkRateLimit } from '@/lib/rate-limit'
import { bandToSeverity } from '@/lib/severity'
import { buildContentDisposition, getMimeTypeForFormat } from '@/lib/security/file-export'
import { fetchAll, fetchAllByIds } from '@/lib/admin/fetch-all'
import { writeAdminAudit } from '@/lib/admin/audit'
import { DEMOGRAPHIC_DIMENSIONS, enrichDemographics, type RawDemographicSub } from '@/lib/assessment-demographics'
import {
  buildResearchWorkbook, matchesDemographics,
  type DemographicFilters, type WorkbookSubmission,
} from '@/lib/admin/research-workbook'

const ASSESSMENT_CODE_RE = /^[A-Za-z0-9_-]{1,64}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SEVERITY_RE = /^[A-Za-z0-9 _-]{1,64}$/
const DEMO_VALUE_RE = /^[\p{L}\p{N} _+–-]{1,64}$/u

type ConsentProfile = { patient_profiles?: { research_consent_at?: string | null } | { research_consent_at?: string | null }[] | null }
type RawSub = RawDemographicSub & {
  id: string
  patient_id: string | null
  definition_id: string
  total_score: number
  severity_band: string | null
  high_risk_flag: boolean
  submitted_at: string
  research_consent_at: string | null
}

const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

/**
 * GET /api/admin/export/workbook
 *   ?assessment=<code>&severity=<band|high_risk>&from=YYYY-MM-DD&to=YYYY-MM-DD
 *   &gender=&ageGroup=&marital=&education=&country=&employment=&medication=
 *
 * Anonymised Excel workbook: About, Summary, All results, and (superadmins
 * only) one sheet of per-question answers per assessment, limited to results
 * covered by research consent. Rate-limited together with the CSV exports and
 * written to the admin audit log.
 */
export async function GET(request: Request) {
  try {
    const { user: adminUser, role } = await requireAdmin()
    const rl = await checkRateLimit(`admin-export:${adminUser.id}`, { limit: 10, windowMs: 60 * 60 * 1000 })
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Export rate limit reached. Please wait before exporting again.' }, { status: 429, headers: { 'Retry-After': '3600' } })
    }

    const { searchParams } = new URL(request.url)
    const assessment = searchParams.get('assessment') || ''
    const severity = searchParams.get('severity') || ''
    const from = searchParams.get('from') || ''
    const to = searchParams.get('to') || ''
    if (assessment && !ASSESSMENT_CODE_RE.test(assessment)) return NextResponse.json({ error: 'Invalid assessment' }, { status: 400 })
    if ((from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to))) return NextResponse.json({ error: 'Invalid date range' }, { status: 400 })
    if (severity && severity !== 'high_risk' && !SEVERITY_RE.test(severity)) return NextResponse.json({ error: 'Invalid severity' }, { status: 400 })

    const demoFilters: DemographicFilters = {}
    for (const dim of DEMOGRAPHIC_DIMENSIONS) {
      const v = searchParams.get(dim)
      if (!v) continue
      if (!DEMO_VALUE_RE.test(v)) return NextResponse.json({ error: `Invalid ${dim}` }, { status: 400 })
      demoFilters[dim] = v
    }

    const db = createAdminClient()

    const { data: defs, error: defsErr } = await db.from('assessment_definitions').select('id, code, name_en')
    if (defsErr) throw new Error(defsErr.message)
    const definitions = (defs ?? []).map(d => ({ id: d.id as string, code: d.code as string, nameEn: d.name_en as string }))
    let definitionId: string | null = null
    if (assessment) {
      definitionId = definitions.find(d => d.code === assessment)?.id ?? null
      if (!definitionId) return NextResponse.json({ error: 'Invalid assessment' }, { status: 400 })
    }

    const raw = await fetchAll<RawSub>(() => {
      let q = db.from('assessment_submissions')
        .select(`
          id, patient_id, definition_id, total_score, severity_band, high_risk_flag, submitted_at, research_consent_at,
          guest_gender, guest_dob, guest_marital, guest_education, guest_country,
          profiles(gender, date_of_birth, marital_status, country_of_residence, educational_status,
            patient_profiles(employment_status, has_psychiatric_medications, research_consent_at))
        `)
        .order('submitted_at', { ascending: true })
        .order('id', { ascending: true })
      if (from) q = q.gte('submitted_at', from)
      if (to) q = q.lte('submitted_at', to + 'T23:59:59')
      if (severity === 'high_risk') q = q.eq('high_risk_flag', true)
      if (definitionId) q = q.eq('definition_id', definitionId)
      return q as unknown as { range(a: number, b: number): PromiseLike<{ data: RawSub[] | null; error: { message: string } | null }> }
    })

    const submissions: WorkbookSubmission[] = raw
      // Same level mapping as the severity badges, so "severe" matches
      // "Severe depression" and "Moderately severe" like the badge colours do.
      .filter(s => !severity || severity === 'high_risk' || bandToSeverity(s.severity_band) === severity.toLowerCase())
      .map(s => {
        // A signed-in person's profile opt-in governs all their results; a
        // guest's opt-in is stored on the submission itself.
        const profileConsent = first(first(s.profiles as ConsentProfile | ConsentProfile[] | null | undefined)?.patient_profiles)?.research_consent_at
        return {
          id: s.id,
          patientId: s.patient_id,
          definitionId: s.definition_id,
          totalScore: s.total_score,
          severityBand: s.severity_band,
          highRisk: s.high_risk_flag,
          submittedAt: s.submitted_at,
          researchConsent: s.patient_id ? !!profileConsent : !!s.research_consent_at,
          demo: enrichDemographics(s),
        }
      })
      .filter(s => matchesDemographics(s.demo, demoFilters))

    const includeAnswers = role === 'superadmin'
    const consentedIds = includeAnswers ? submissions.filter(s => s.researchConsent).map(s => s.id) : []
    const defIds = [...new Set(submissions.map(s => s.definitionId))]

    const [items, responses] = await Promise.all([
      consentedIds.length
        ? fetchAllByIds<{ id: string; definition_id: string; item_number: number; subscale: string | null; question_en: string; question_ar: string }>(
            defIds,
            chunk => db.from('assessment_items')
              .select('id, definition_id, item_number, subscale, question_en, question_ar')
              .in('definition_id', chunk)
              .order('id', { ascending: true }),
          )
        : Promise.resolve([]),
      consentedIds.length
        ? fetchAllByIds<{ submission_id: string; item_id: string; response_value: number }>(
            consentedIds,
            chunk => db.from('assessment_responses')
              .select('submission_id, item_id, response_value')
              .in('submission_id', chunk)
              .order('submission_id', { ascending: true })
              .order('item_id', { ascending: true }),
          )
        : Promise.resolve([]),
    ])

    const filtersApplied: Record<string, string> = {}
    if (assessment) filtersApplied['Assessment'] = assessment
    if (severity) filtersApplied['Severity'] = severity === 'high_risk' ? 'High risk only' : severity
    if (from) filtersApplied['From'] = from
    if (to) filtersApplied['To'] = to
    for (const [k, v] of Object.entries(demoFilters)) filtersApplied[k] = v

    const xlsx = buildResearchWorkbook({
      submissions,
      definitions,
      items: items.map(i => ({ id: i.id, definitionId: i.definition_id, itemNumber: i.item_number, subscale: i.subscale, questionEn: i.question_en, questionAr: i.question_ar })),
      responses: responses.map(r => ({ submissionId: r.submission_id, itemId: r.item_id, value: r.response_value })),
      includeAnswers,
      filtersApplied,
      generatedAt: new Date(),
    })

    await writeAdminAudit({
      actorId: adminUser.id,
      action: 'data_export',
      targetType: 'assessment_submissions',
      targetId: adminUser.id,
      details: {
        format: 'xlsx',
        row_count: submissions.length,
        answer_rows: consentedIds.length,
        filters: { assessment, severity, from, to, ...demoFilters },
      },
    }, db)

    const dateStr = new Date().toISOString().slice(0, 10)
    return new NextResponse(Buffer.from(xlsx), {
      headers: {
        'Content-Type': getMimeTypeForFormat('xlsx'),
        'Content-Disposition': buildContentDisposition(`vwelfare-research-${dateStr}.xlsx`),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    return adminRouteError(error)
  }
}
