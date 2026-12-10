// Builds the admin "research workbook" (.xlsx) from already-fetched rows.
// Pure: no database access, so it can be unit tested.
//
// Privacy rules:
//  - No names, emails, user IDs, submission IDs or exact dates. Rows get IDs
//    that only mean something inside this one file (R000001, P0001), and
//    dates are coarsened to the month.
//  - Per-question answers appear only for submissions covered by research
//    consent (the person's profile opt-in, or a guest's opt-in on that
//    submission), and only when the caller is allowed to see answers.

import { COUNTRIES } from '@/lib/countries'
import { DEMOGRAPHIC_DIMENSIONS, type DemographicDimension, type Demographics } from '@/lib/assessment-demographics'
import { buildXlsx, type Cell, type Sheet } from '@/lib/admin/xlsx'

export interface WorkbookSubmission {
  id: string
  patientId: string | null
  definitionId: string
  totalScore: number
  severityBand: string | null
  highRisk: boolean
  submittedAt: string
  researchConsent: boolean
  demo: Demographics
}
export interface WorkbookDefinition { id: string; code: string; nameEn: string }
export interface WorkbookItem { id: string; definitionId: string; itemNumber: number; subscale: string | null; questionEn: string; questionAr: string }
export interface WorkbookResponse { submissionId: string; itemId: string; value: number }

export type DemographicFilters = Partial<Record<DemographicDimension, string>>

export interface WorkbookInput {
  submissions: WorkbookSubmission[]
  definitions: WorkbookDefinition[]
  items: WorkbookItem[]
  responses: WorkbookResponse[]
  includeAnswers: boolean
  filtersApplied: Record<string, string>
  generatedAt: Date
}

const COUNTRY_NAME = new Map(COUNTRIES.map(c => [c.value, c.en]))
const countryLabel = (code: string) => COUNTRY_NAME.get(code) ?? code

/** Case-insensitive match on every demographic filter that is set. */
export function matchesDemographics(demo: Demographics, filters: DemographicFilters): boolean {
  return DEMOGRAPHIC_DIMENSIONS.every(dim => {
    const want = filters[dim]
    return !want || demo[dim].toLowerCase() === want.toLowerCase()
  })
}

function stats(values: number[]) {
  const n = values.length
  if (!n) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mean = values.reduce((s, v) => s + v, 0) / n
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2
  // Sample standard deviation (n - 1), what SPSS/R/Excel STDEV report.
  const sd = n > 1 ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0
  const r2 = (x: number) => Math.round(x * 100) / 100
  return { n, mean: r2(mean), median: r2(median), sd: r2(sd), min: sorted[0], max: sorted[n - 1] }
}

const month = (iso: string) => iso.slice(0, 7)

export function buildResearchWorkbook(input: WorkbookInput): Uint8Array {
  const defById = new Map(input.definitions.map(d => [d.id, d]))
  // Oldest first, so R000001 is the earliest result in the file.
  const subs = [...input.submissions].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt) || a.id.localeCompare(b.id))

  const recordId = new Map<string, string>()
  const personId = new Map<string, string>()
  subs.forEach((s, i) => {
    recordId.set(s.id, `R${String(i + 1).padStart(6, '0')}`)
    // A signed-in person keeps one ID across their results in this file;
    // a guest result is its own person.
    const key = s.patientId ?? `guest:${s.id}`
    if (!personId.has(key)) personId.set(key, `P${String(personId.size + 1).padStart(5, '0')}`)
  })
  const pid = (s: WorkbookSubmission) => personId.get(s.patientId ?? `guest:${s.id}`)!
  const consented = subs.filter(s => s.researchConsent)

  const demoCells = (s: WorkbookSubmission): Cell[] => [
    s.demo.ageGroup, s.demo.gender, s.demo.marital, countryLabel(s.demo.country), s.demo.education, s.demo.employment, s.demo.medication,
  ]
  const DEMO_HEADERS = ['Age group', 'Gender', 'Marital status', 'Country', 'Education', 'Employment', 'On psychiatric medication']

  // ── About ──
  const about: Cell[][] = [
    ['Vwelfare research workbook'],
    ['Generated (UTC)', input.generatedAt.toISOString().slice(0, 16).replace('T', ' ')],
    [],
    ['Filters'],
    ...(Object.keys(input.filtersApplied).length
      ? Object.entries(input.filtersApplied).map(([k, v]) => [k, v] as Cell[])
      : [['(none)', 'all results']]),
    [],
    ['Results in this file', subs.length],
    ['People in this file', personId.size],
    ['Results with research consent', consented.length],
    [],
    ['Notes'],
    ['IDs', 'Record IDs (R…) and person IDs (P…) only link rows inside this file. A new export numbers them again.'],
    ['Dates', 'Shown as month only. Names, emails and account IDs are never included.'],
    ['Answers', input.includeAnswers
      ? 'Per-question sheets list only results whose owner opted in to research use. People who did not opt in appear in Summary and All results with their scores, but without per-question answers.'
      : 'Per-question answers are only included for superadmins.'],
    ['Small groups', 'Groups of fewer than 5 people can identify someone. Do not publish them.'],
    ['Sample', 'People chose to take these tests online. They are not a random sample of any population.'],
  ]

  // ── Summary ──
  const byDef = new Map<string, WorkbookSubmission[]>()
  for (const s of subs) byDef.set(s.definitionId, [...(byDef.get(s.definitionId) ?? []), s])
  const defOrder = [...byDef.keys()].sort((a, b) => (defById.get(a)?.code ?? '').localeCompare(defById.get(b)?.code ?? ''))
  const summary: Cell[][] = [[
    'Code', 'Assessment', 'Results', 'People', 'Mean score', 'Median', 'Std dev', 'Min', 'Max', 'High risk', 'High risk %', 'With research consent',
  ]]
  for (const defId of defOrder) {
    const group = byDef.get(defId)!
    const st = stats(group.map(s => s.totalScore))!
    const hr = group.filter(s => s.highRisk).length
    const people = new Set(group.map(pid)).size
    const def = defById.get(defId)
    summary.push([
      def?.code ?? '', def?.nameEn ?? '', st.n, people, st.mean, st.median, st.sd, st.min, st.max,
      hr, Math.round((hr / st.n) * 1000) / 10, group.filter(s => s.researchConsent).length,
    ])
  }

  // ── All results ──
  const all: Cell[][] = [[
    'Record ID', 'Person ID', 'Code', 'Assessment', 'Month', ...DEMO_HEADERS, 'Score', 'Severity', 'High risk', 'Research consent',
  ]]
  for (const s of subs) {
    const def = defById.get(s.definitionId)
    all.push([
      recordId.get(s.id), pid(s), def?.code ?? '', def?.nameEn ?? '', month(s.submittedAt), ...demoCells(s),
      s.totalScore, s.severityBand ?? '', s.highRisk ? 'Yes' : 'No', s.researchConsent ? 'Yes' : 'No',
    ])
  }

  const sheets: Sheet[] = [
    { name: 'About', rows: about, header: false },
    { name: 'Summary', rows: summary },
    { name: 'All results', rows: all },
  ]

  // ── Per-question sheets (consented results only) ──
  if (input.includeAnswers) {
    const itemsByDef = new Map<string, WorkbookItem[]>()
    for (const it of input.items) itemsByDef.set(it.definitionId, [...(itemsByDef.get(it.definitionId) ?? []), it])
    for (const list of itemsByDef.values()) list.sort((a, b) => a.itemNumber - b.itemNumber)

    const consentedIds = new Set(consented.map(s => s.id))
    const answers = new Map<string, Map<string, number>>()
    for (const r of input.responses) {
      if (!consentedIds.has(r.submissionId)) continue
      if (!answers.has(r.submissionId)) answers.set(r.submissionId, new Map())
      answers.get(r.submissionId)!.set(r.itemId, r.value)
    }

    const questions: Cell[][] = [['Code', 'Question', 'Subscale', 'Question (English)', 'Question (Arabic)']]
    for (const defId of defOrder) {
      const items = itemsByDef.get(defId) ?? []
      const def = defById.get(defId)
      const rows = (byDef.get(defId) ?? []).filter(s => consentedIds.has(s.id))
      if (!rows.length || !items.length) continue
      for (const it of items) questions.push([def?.code ?? '', `Q${it.itemNumber}`, it.subscale ?? '', it.questionEn, it.questionAr])
      const sheetRows: Cell[][] = [[
        'Record ID', 'Person ID', 'Month', ...DEMO_HEADERS, 'Score', 'Severity', 'High risk', ...items.map(it => `Q${it.itemNumber}`),
      ]]
      for (const s of rows) {
        const a = answers.get(s.id)
        sheetRows.push([
          recordId.get(s.id), pid(s), month(s.submittedAt), ...demoCells(s),
          s.totalScore, s.severityBand ?? '', s.highRisk ? 'Yes' : 'No',
          ...items.map(it => a?.get(it.id)),
        ])
      }
      sheets.push({ name: `${def?.code ?? 'Assessment'} answers`, rows: sheetRows })
    }
    if (questions.length > 1) sheets.push({ name: 'Questions', rows: questions })
  }

  return buildXlsx(sheets)
}
