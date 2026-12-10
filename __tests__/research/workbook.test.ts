/**
 * Research Excel workbook: anonymisation and the research-consent rule.
 *
 * Run: npx tsx --test __tests__/research/workbook.test.ts
 */

import assert from 'node:assert/strict'
import { test, describe } from 'node:test'
import { inflateRawSync } from 'node:zlib'
import { buildResearchWorkbook, matchesDemographics, type WorkbookInput } from '../../lib/admin/research-workbook'
import { buildXlsx, safeSheetNames } from '../../lib/admin/xlsx'
import type { Demographics } from '../../lib/assessment-demographics'

// Reads a STORE (or deflate) zip into name → text.
function unzip(buf: Uint8Array): Map<string, string> {
  const out = new Map<string, string>()
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let p = 0
  while (dv.getUint32(p, true) === 0x04034b50) {
    const method = dv.getUint16(p + 8, true)
    const size = dv.getUint32(p + 18, true)
    const nameLen = dv.getUint16(p + 26, true)
    const extraLen = dv.getUint16(p + 28, true)
    const name = new TextDecoder().decode(buf.subarray(p + 30, p + 30 + nameLen))
    const start = p + 30 + nameLen + extraLen
    const data = buf.subarray(start, start + size)
    out.set(name, new TextDecoder().decode(method === 0 ? data : inflateRawSync(data)))
    p = start + size
  }
  return out
}

const demo = (over: Partial<Demographics> = {}): Demographics => ({
  gender: 'Female', ageGroup: '25–34', marital: 'Single', education: 'bachelor',
  country: 'JO', employment: 'employed', medication: 'No', ...over,
})

const PATIENT_A = '11111111-aaaa-4aaa-8aaa-111111111111'
const SUB_ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`

function input(over: Partial<WorkbookInput> = {}): WorkbookInput {
  return {
    definitions: [{ id: 'def-phq', code: 'PHQ9', nameEn: 'PHQ-9' }],
    items: [
      { id: 'i1', definitionId: 'def-phq', itemNumber: 1, subscale: null, questionEn: 'Little interest', questionAr: 'قلة الاهتمام' },
      { id: 'i2', definitionId: 'def-phq', itemNumber: 2, subscale: null, questionEn: 'Feeling down', questionAr: 'الشعور بالإحباط' },
    ],
    submissions: [
      // consented signed-in person, two results
      { id: SUB_ID(1), patientId: PATIENT_A, definitionId: 'def-phq', totalScore: 4, severityBand: 'Minimal', highRisk: false, submittedAt: '2026-11-03T10:15:00Z', researchConsent: true, demo: demo() },
      { id: SUB_ID(2), patientId: PATIENT_A, definitionId: 'def-phq', totalScore: 6, severityBand: 'Mild', highRisk: false, submittedAt: '2026-12-01T08:00:00Z', researchConsent: true, demo: demo() },
      // guest who did not opt in
      { id: SUB_ID(3), patientId: null, definitionId: 'def-phq', totalScore: 20, severityBand: 'Severe', highRisk: true, submittedAt: '2026-11-20T21:30:00Z', researchConsent: false, demo: demo({ gender: 'Male', country: 'SA' }) },
    ],
    responses: [
      { submissionId: SUB_ID(1), itemId: 'i1', value: 2 }, { submissionId: SUB_ID(1), itemId: 'i2', value: 2 },
      { submissionId: SUB_ID(2), itemId: 'i1', value: 3 }, { submissionId: SUB_ID(2), itemId: 'i2', value: 3 },
      { submissionId: SUB_ID(3), itemId: 'i1', value: 3 }, { submissionId: SUB_ID(3), itemId: 'i2', value: 3 },
    ],
    includeAnswers: true,
    filtersApplied: { Assessment: 'PHQ9' },
    generatedAt: new Date('2026-12-10T06:00:00Z'),
    ...over,
  }
}

function sheets(files: Map<string, string>): string[] {
  return [...files.get('xl/workbook.xml')!.matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1])
}
function allXml(files: Map<string, string>): string {
  return [...files.values()].join('\n')
}

describe('research workbook', () => {
  test('has About, Summary, All results, the answers sheet and Questions', () => {
    const files = unzip(buildResearchWorkbook(input()))
    assert.deepEqual(sheets(files), ['About', 'Summary', 'All results', 'PHQ9 answers', 'Questions'])
  })

  test('never contains account IDs, submission IDs or exact timestamps', () => {
    const xml = allXml(unzip(buildResearchWorkbook(input())))
    assert.ok(!xml.includes(PATIENT_A), 'patient id leaked')
    for (let n = 1; n <= 3; n++) assert.ok(!xml.includes(SUB_ID(n)), 'submission id leaked')
    assert.ok(!xml.includes('10:15'), 'exact time leaked')
    assert.ok(!xml.includes('2026-11-03'), 'exact date leaked')
    assert.ok(xml.includes('2026-11'), 'month missing')
  })

  test('answers sheet holds only consented results; the guest without consent is totals only', () => {
    const files = unzip(buildResearchWorkbook(input()))
    const answers = files.get('xl/worksheets/sheet4.xml')!
    assert.equal((answers.match(/<row /g) ?? []).length, 3, 'header + 2 consented rows')
    assert.ok(!answers.includes('Severe'), 'non-consented result appeared in answers')
    const all = files.get('xl/worksheets/sheet3.xml')!
    assert.equal((all.match(/<row /g) ?? []).length, 4, 'header + all 3 results')
  })

  test('one person keeps one person ID across results; a guest gets their own', () => {
    const all = unzip(buildResearchWorkbook(input())).get('xl/worksheets/sheet3.xml')!
    assert.equal((all.match(/P00001/g) ?? []).length, 2)
    assert.equal((all.match(/P00002/g) ?? []).length, 1)
  })

  test('without answer access there are no per-question sheets', () => {
    const files = unzip(buildResearchWorkbook(input({ includeAnswers: false })))
    assert.deepEqual(sheets(files), ['About', 'Summary', 'All results'])
    assert.ok(!allXml(files).includes('Little interest'))
  })

  test('summary uses the sample standard deviation and counts people', () => {
    const summary = unzip(buildResearchWorkbook(input())).get('xl/worksheets/sheet2.xml')!
    // scores 4, 6, 20 → mean 10, sample SD 8.72, 2 people, 1 high risk (33.3%)
    for (const v of ['<v>3</v>', '<v>2</v>', '<v>10</v>', '<v>8.72</v>', '<v>33.3</v>']) assert.ok(summary.includes(v), `missing ${v}`)
  })
})

describe('xlsx writer', () => {
  test('a cell that looks like a formula stays text', () => {
    const xml = unzip(buildXlsx([{ name: 'S', rows: [['h'], ['=HYPERLINK("http://x")']] }])).get('xl/worksheets/sheet1.xml')!
    assert.ok(!xml.includes('<f>'))
    assert.ok(xml.includes('t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;http://x&quot;)</t>'))
  })

  test('escapes XML and drops characters XML cannot hold', () => {
    const xml = unzip(buildXlsx([{ name: 'S', rows: [['a<b>&c\u0001']] }])).get('xl/worksheets/sheet1.xml')!
    assert.ok(xml.includes('a&lt;b&gt;&amp;c</t>'))
  })

  test('sheet names are cleaned, cut to 31 characters and made unique', () => {
    assert.deepEqual(
      safeSheetNames(['a/b', 'x'.repeat(40), 'x'.repeat(40), '']),
      ['a b', 'x'.repeat(31), 'x'.repeat(27) + ' (2)', 'Sheet'],
    )
  })
})

describe('demographic filters', () => {
  test('match case-insensitively and ignore unset filters', () => {
    assert.equal(matchesDemographics(demo(), { gender: 'female', country: 'jo' }), true)
    assert.equal(matchesDemographics(demo(), { gender: 'male' }), false)
    assert.equal(matchesDemographics(demo(), {}), true)
  })
})
