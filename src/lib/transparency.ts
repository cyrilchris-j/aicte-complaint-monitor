import {
  ageingBucket,
  caseAgeDays,
  csvEscape,
  daysBetween,
  downloadText,
  slaState,
} from './utils'
import {
  CATEGORIES,
  type Bureau,
  type CaseLink,
  type CaseStatus,
  type Category,
  type ComplaintCase,
  type FieldInspection,
  type Institution,
  type Priority,
  type ShcHearing,
  type SlaRule,
} from '../types'

export interface BureauScorecardRow {
  code: string
  name: string
  mandate: string
  total: number
  disposed: number
  pending: number
  disposalRate: number
  avgDisposalDays: number | null
  slaOnTimePct: number
}

export interface CategoryScorecardRow {
  category: Category
  total: number
  disposed: number
  pending: number
  disposalRate: number
  sharePct: number
}

export interface RegionScorecardRow {
  region: string
  institutionsCount: number
  total: number
  disposed: number
  pending: number
  disposalRate: number
  inspectionsCount: number
}

export interface StateScorecardRow {
  state: string
  region: string
  total: number
  disposed: number
  pending: number
  disposalRate: number
}

export interface AgeingScorecardRow {
  bucket: string
  count: number
  pct: number
}

export interface PublicCharterRow {
  category: Category | 'Any'
  priority: Priority | 'Any'
  allowedDays: number
  warningDays: number
}

export interface PublicTransparencyScorecard {
  generatedDate: string
  totalCases: number
  disposedCount: number
  pendingCount: number
  disposalRate: number
  avgDisposalDays: number | null
  slaCompliancePct: number
  activeWithinSla: number
  activeWatchSla: number
  shcHearingsCount: number
  shcConcludedCount: number
  inspectionsCount: number
  nonCompliantInspectionsCount: number
  crossBureauCoordinatedCount: number
  verifiedIntakePct: number
  byBureau: BureauScorecardRow[]
  byCategory: CategoryScorecardRow[]
  byRegion: RegionScorecardRow[]
  byState: StateScorecardRow[]
  byAgeing: AgeingScorecardRow[]
  slaCharter: PublicCharterRow[]
  institutionTiers: {
    cleanInstitutions: number
    activeWatchInstitutions: number
    elevatedInstitutions: number
    totalInstitutions: number
  }
}

export function isRedressedStatus(status: CaseStatus): boolean {
  return status === 'DISPOSED' || status === 'CLOSED' || status === 'RESOLVED'
}

const BUREAU_MANDATES: Record<string, string> = {
  RB: 'Regulatory Compliance, Fee Regulation & Approval Norms',
  PGRC: 'Student, Faculty & Parent Public Grievance Redressal Cell',
  AB: 'Institutional Approval, Extension of Approval (EoA) & Intake',
  RO: 'Regional Inspection, Physical Verification & Field Coordination',
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0
  return Math.round((part / whole) * 100)
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function computePublicTransparencyScorecard(input: {
  cases: ComplaintCase[]
  bureaus: Bureau[]
  institutions: Institution[]
  slaRules: SlaRule[]
  hearings: ShcHearing[]
  inspections: FieldInspection[]
  links?: CaseLink[]
}): PublicTransparencyScorecard {
  const { cases, bureaus, institutions, slaRules, hearings, inspections, links = [] } = input
  const totalCases = cases.length
  const disposedCases = cases.filter((c) => isRedressedStatus(c.status))
  const pendingCases = cases.filter((c) => !isRedressedStatus(c.status))

  let totalDays = 0
  let countedDays = 0
  let onTimeDisposals = 0
  for (const c of disposedCases) {
    const endIso = c.actual_disposal_date ?? c.updated_at
    if (endIso && c.received_date) {
      totalDays += daysBetween(c.received_date, endIso)
      countedDays += 1
      if (new Date(endIso).getTime() <= new Date(c.expected_disposal_date).getTime()) {
        onTimeDisposals += 1
      }
    }
  }

  let activeWithinSla = 0
  let activeWatchSla = 0
  for (const c of pendingCases) {
    if (slaState(c) === 'WITHIN') activeWithinSla += 1
    else activeWatchSla += 1
  }

  const verifiedIntakeCount = cases.filter((c) => c.mobile_verified || c.email_verified).length

  const byBureau: BureauScorecardRow[] = bureaus.map((b) => {
    const list = cases.filter((c) => c.bureau_id === b.id)
    const disp = list.filter((c) => isRedressedStatus(c.status))
    const pend = list.length - disp.length
    let bDays = 0
    let bCount = 0
    let bOnTime = 0
    for (const c of disp) {
      const endIso = c.actual_disposal_date ?? c.updated_at
      if (endIso && c.received_date) {
        bDays += daysBetween(c.received_date, endIso)
        bCount += 1
        if (new Date(endIso).getTime() <= new Date(c.expected_disposal_date).getTime()) {
          bOnTime += 1
        }
      }
    }
    const activeOk = list.filter((c) => !isRedressedStatus(c.status) && slaState(c) === 'WITHIN').length
    const onTimeCombined = bOnTime + activeOk
    return {
      code: b.code,
      name: b.name,
      mandate: BUREAU_MANDATES[b.code] ?? 'AICTE Statutory Wing',
      total: list.length,
      disposed: disp.length,
      pending: pend,
      disposalRate: pct(disp.length, list.length),
      avgDisposalDays: bCount > 0 ? Math.round((bDays / bCount) * 10) / 10 : null,
      slaOnTimePct: pct(onTimeCombined, list.length),
    }
  })

  const byCategory: CategoryScorecardRow[] = CATEGORIES.map((cat) => {
    const list = cases.filter((c) => c.complaint_category === cat)
    const disp = list.filter((c) => isRedressedStatus(c.status)).length
    return {
      category: cat,
      total: list.length,
      disposed: disp,
      pending: list.length - disp,
      disposalRate: pct(disp, list.length),
      sharePct: pct(list.length, totalCases),
    }
  })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total)

  const instMap = new Map<string, Institution>()
  for (const inst of institutions) instMap.set(inst.id, inst)

  const regionNames = [...new Set(institutions.map((i) => i.region))].sort()
  const byRegion: RegionScorecardRow[] = regionNames.map((reg) => {
    const regInstIds = new Set(institutions.filter((i) => i.region === reg).map((i) => i.id))
    const list = cases.filter((c) => regInstIds.has(c.institution_id))
    const disp = list.filter((c) => isRedressedStatus(c.status)).length
    const inspCount = inspections.filter((ins) => ins.region === reg).length
    return {
      region: reg,
      institutionsCount: regInstIds.size,
      total: list.length,
      disposed: disp,
      pending: list.length - disp,
      disposalRate: pct(disp, list.length),
      inspectionsCount: inspCount,
    }
  })

  const stateMap = new Map<string, { state: string; region: string; total: number; disposed: number }>()
  for (const c of cases) {
    const inst = instMap.get(c.institution_id)
    const stateName = inst?.state ?? 'Other / Central'
    const regionName = inst?.region ?? 'National'
    const cur = stateMap.get(stateName) ?? { state: stateName, region: regionName, total: 0, disposed: 0 }
    cur.total += 1
    if (isRedressedStatus(c.status)) cur.disposed += 1
    stateMap.set(stateName, cur)
  }
  const byState: StateScorecardRow[] = [...stateMap.values()]
    .map((s) => ({
      state: s.state,
      region: s.region,
      total: s.total,
      disposed: s.disposed,
      pending: s.total - s.disposed,
      disposalRate: pct(s.disposed, s.total),
    }))
    .sort((a, b) => b.total - a.total)

  const bucketOrder = ['0–7 days', '8–15 days', '16–30 days', '31–60 days', '60+ days']
  const bucketCounts = new Map<string, number>()
  for (const b of bucketOrder) bucketCounts.set(b, 0)
  for (const c of pendingCases) {
    const bucket = ageingBucket(caseAgeDays(c))
    bucketCounts.set(bucket, (bucketCounts.get(bucket) ?? 0) + 1)
  }
  const byAgeing: AgeingScorecardRow[] = bucketOrder.map((bucket) => {
    const count = bucketCounts.get(bucket) ?? 0
    return {
      bucket,
      count,
      pct: pct(count, pendingCases.length),
    }
  })

  const slaCharter: PublicCharterRow[] = slaRules
    .filter((r) => r.active)
    .map((r) => ({
      category: r.category,
      priority: r.priority,
      allowedDays: r.allowed_days,
      warningDays: r.warning_days,
    }))
    .sort((a, b) => a.allowedDays - b.allowedDays)

  let cleanInstitutions = 0
  let activeWatchInstitutions = 0
  let elevatedInstitutions = 0
  for (const inst of institutions) {
    const openCount = pendingCases.filter((c) => c.institution_id === inst.id).length
    if (openCount === 0) cleanInstitutions += 1
    else if (openCount === 1) activeWatchInstitutions += 1
    else elevatedInstitutions += 1
  }

  return {
    generatedDate: new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    totalCases,
    disposedCount: disposedCases.length,
    pendingCount: pendingCases.length,
    disposalRate: pct(disposedCases.length, totalCases),
    avgDisposalDays: countedDays > 0 ? Math.round((totalDays / countedDays) * 10) / 10 : null,
    slaCompliancePct: pct(onTimeDisposals + activeWithinSla, totalCases),
    activeWithinSla,
    activeWatchSla,
    shcHearingsCount: hearings.length,
    shcConcludedCount: hearings.filter((h) => h.status === 'CONCLUDED').length,
    inspectionsCount: inspections.length,
    nonCompliantInspectionsCount: inspections.filter(
      (ins) => ins.overall_rating === 'NON_COMPLIANT_ACTION_REQUIRED',
    ).length,
    crossBureauCoordinatedCount: links.filter(
      (l) => !l.dismissed && (l.relationship_type === 'CROSS_BUREAU_OVERLAP' || l.confirmed),
    ).length,
    verifiedIntakePct: pct(verifiedIntakeCount, totalCases),
    byBureau,
    byCategory,
    byRegion,
    byState,
    byAgeing,
    slaCharter,
    institutionTiers: {
      cleanInstitutions,
      activeWatchInstitutions,
      elevatedInstitutions,
      totalInstitutions: institutions.length,
    },
  }
}

export function buildRtiSection4Payload(scorecard: PublicTransparencyScorecard, scopeLabel: string) {
  return {
    statutory_authority: 'All India Council for Technical Education (AICTE), New Delhi',
    disclosure_act: 'Right to Information Act, 2005 — Section 4(1)(b) Proactive Disclosure',
    privacy_notice:
      'All complainant PII (names, emails, mobile numbers, free-text allegations) redacted under Section 8(1)(j) of RTI Act, 2005.',
    scope: scopeLabel,
    generated_on: scorecard.generatedDate,
    generated_iso: new Date().toISOString(),
    summary_kpis: {
      total_grievances: scorecard.totalCases,
      disposed_or_resolved: scorecard.disposedCount,
      pending_active: scorecard.pendingCount,
      disposal_rate_pct: scorecard.disposalRate,
      mean_disposal_days: scorecard.avgDisposalDays,
      sla_compliance_pct: scorecard.slaCompliancePct,
      dual_otp_verified_pct: scorecard.verifiedIntakePct,
    },
    sec_4_1_b_i_organization_bureaus: scorecard.byBureau,
    sec_4_1_b_iii_citizen_charter_sla: scorecard.slaCharter,
    sec_4_1_b_vi_category_statement: scorecard.byCategory,
    sec_4_1_b_vii_regional_distribution: scorecard.byRegion,
    sec_4_1_b_vii_state_distribution: scorecard.byState,
    sec_4_1_b_vii_pending_ageing_buckets: scorecard.byAgeing,
    sec_4_1_b_viii_committees_and_inspections: {
      shc_hearings_scheduled_or_held: scorecard.shcHearingsCount,
      shc_hearings_concluded: scorecard.shcConcludedCount,
      surprise_field_inspections: scorecard.inspectionsCount,
      non_compliant_inspection_findings: scorecard.nonCompliantInspectionsCount,
      cross_bureau_coordinated_dockets: scorecard.crossBureauCoordinatedCount,
      institutional_compliance_tiers: scorecard.institutionTiers,
    },
  }
}

export function exportPublicScorecardCsv(scorecard: PublicTransparencyScorecard) {
  const rows: string[] = [
    ['Dimension', 'Category / Unit', 'Total Received', 'Disposed / Resolved', 'Pending Active', 'Disposal Rate (%)', 'Extra Metric'].join(','),
    ...scorecard.byBureau.map((b) =>
      [
        'Bureau',
        `${b.code} — ${b.name}`,
        b.total,
        b.disposed,
        b.pending,
        `${b.disposalRate}%`,
        b.avgDisposalDays !== null ? `Avg ${b.avgDisposalDays} days | SLA ${b.slaOnTimePct}%` : `SLA ${b.slaOnTimePct}%`,
      ]
        .map(csvEscape)
        .join(','),
    ),
    ...scorecard.byCategory.map((c) =>
      ['Category', c.category, c.total, c.disposed, c.pending, `${c.disposalRate}%`, `${c.sharePct}% share`]
        .map(csvEscape)
        .join(','),
    ),
    ...scorecard.byRegion.map((r) =>
      [
        'Region',
        `${r.region} Regional Office`,
        r.total,
        r.disposed,
        r.pending,
        `${r.disposalRate}%`,
        `${r.institutionsCount} institutions | ${r.inspectionsCount} inspections`,
      ]
        .map(csvEscape)
        .join(','),
    ),
  ]

  downloadText('aicte-public-redressal-scorecard.csv', rows.join('\n'), 'text/csv;charset=utf-8')
}

export function exportRtiSection4Csv(scorecard: PublicTransparencyScorecard, scopeLabel: string) {
  const header = ['RTI Section', 'Classification', 'Item', 'Received / Window', 'Disposed / Compliant', 'Pending / Warning', 'Rate / Remarks']
  const lines: string[] = [
    header.join(','),
    [
      'Sec 4(1)(b)(Summary)',
      scopeLabel,
      'Aggregate Grievance Redressal',
      scorecard.totalCases,
      scorecard.disposedCount,
      scorecard.pendingCount,
      `${scorecard.disposalRate}% disposed | SLA ${scorecard.slaCompliancePct}%`,
    ]
      .map(csvEscape)
      .join(','),
    ...scorecard.byBureau.map((b) =>
      [
        'Sec 4(1)(b)(i)',
        'Bureau / Cell',
        `${b.code} — ${b.name}`,
        b.total,
        b.disposed,
        b.pending,
        `Disposal ${b.disposalRate}% | SLA ${b.slaOnTimePct}%`,
      ]
        .map(csvEscape)
        .join(','),
    ),
    ...scorecard.slaCharter.map((s) =>
      [
        'Sec 4(1)(b)(iii)-(iv)',
        'Citizen Charter SLA Norm',
        `${s.category} [${s.priority}]`,
        `${s.allowedDays} days`,
        '-',
        `${s.warningDays} days warning`,
        'Statutory Disposal Window',
      ]
        .map(csvEscape)
        .join(','),
    ),
    ...scorecard.byCategory.map((c) =>
      [
        'Sec 4(1)(b)(vi)',
        'Grievance Category',
        c.category,
        c.total,
        c.disposed,
        c.pending,
        `${c.disposalRate}% disposed (${c.sharePct}% of volume)`,
      ]
        .map(csvEscape)
        .join(','),
    ),
    ...scorecard.byRegion.map((r) =>
      [
        'Sec 4(1)(b)(vii)',
        'Regional Office Statement',
        `${r.region} Region`,
        r.total,
        r.disposed,
        r.pending,
        `${r.inspectionsCount} surprise inspections`,
      ]
        .map(csvEscape)
        .join(','),
    ),
    ...scorecard.byAgeing.map((a) =>
      ['Sec 4(1)(b)(vii)', 'Pending Ageing Bucket', a.bucket, a.count, '-', '-', `${a.pct}% of pending`].map(csvEscape).join(','),
    ),
    [
      'Sec 4(1)(b)(viii)',
      'Committees & Orders',
      'Standing Hearing Committee & Inspections',
      scorecard.shcHearingsCount,
      scorecard.shcConcludedCount,
      scorecard.nonCompliantInspectionsCount,
      `${scorecard.inspectionsCount} field inspections | ${scorecard.crossBureauCoordinatedCount} joint dockets`,
    ]
      .map(csvEscape)
      .join(','),
  ]

  downloadText('aicte-rti-section-4-1-disclosure.csv', lines.join('\n'), 'text/csv;charset=utf-8')
}

export function exportRtiSection4Json(scorecard: PublicTransparencyScorecard, scopeLabel: string) {
  const payload = buildRtiSection4Payload(scorecard, scopeLabel)
  downloadText('aicte-rti-section-4-1-disclosure.json', JSON.stringify(payload, null, 2), 'application/json')
}

export function printRtiSection4Disclosure(
  scorecard: PublicTransparencyScorecard,
  actor: { full_name: string; designation: string },
  scopeLabel: string,
) {
  const win = window.open('', '_blank', 'width=960,height=820')
  if (!win) return

  const refNo = `AICTE/RTI/SEC-4(1)/${new Date().getFullYear()}/${String(100 + (Date.now() % 899))}`

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>AICTE RTI Act Section 4(1)(b) Proactive Disclosure — ${escapeHtml(refNo)}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 32px; font-size: 12.5px; line-height: 1.5; }
    .hdr { text-align: center; border-bottom: 3px double #003366; padding-bottom: 12px; margin-bottom: 18px; }
    .gov { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; font-weight: 700; }
    .title { font-size: 18px; font-weight: 800; color: #003366; margin: 4px 0; }
    .sub { font-size: 12.5px; font-weight: 700; color: #9a3412; }
    .meta { display: flex; justify-content: space-between; font-size: 11.5px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 12px; margin-bottom: 16px; }
    .privacy { background: #ecfdf5; border: 1px solid #86efac; color: #166534; padding: 8px 12px; font-size: 11.5px; margin-bottom: 16px; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; color: #003366; border-left: 4px solid #ff9933; padding-left: 8px; margin: 18px 0 8px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi { border: 1px solid #cbd5e1; padding: 8px 10px; background: #f8fafc; }
    .kpi .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi .val { font-size: 18px; font-weight: 800; color: #003366; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 11.5px; }
    th { background: #003366; color: #fff; text-align: left; padding: 6px 8px; font-size: 10.5px; text-transform: uppercase; }
    td { border: 1px solid #cbd5e1; padding: 5px 8px; }
    tr:nth-child(even) td { background: #f8fafc; }
    .sig { display: flex; justify-content: space-between; margin-top: 34px; font-size: 12px; }
    .ftr { margin-top: 24px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: 10px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="hdr">
    <div class="gov">भारत सरकार | Government of India — शिक्षा मंत्रालय | Ministry of Education</div>
    <div class="title">ALL INDIA COUNCIL FOR TECHNICAL EDUCATION (AICTE)</div>
    <div class="sub">Suo Motu Disclosure Under Section 4(1)(b) of the Right to Information Act, 2005</div>
  </div>

  <div class="meta">
    <span><strong>Disclosure Ref:</strong> ${escapeHtml(refNo)}</span>
    <span><strong>Dataset Scope:</strong> ${escapeHtml(scopeLabel)}</span>
    <span><strong>Published Date:</strong> ${escapeHtml(scorecard.generatedDate)}</span>
  </div>

  <div class="privacy">
    <strong>Section 8(1)(j) Privacy &amp; Anonymization Certification:</strong> All complainant names, mobile numbers, email addresses, and sub-judice allegation narratives have been strictly scrubbed from this statutory statistical digest.
  </div>

  <div class="kpis">
    <div class="kpi"><div class="lbl">Total Grievances</div><div class="val">${scorecard.totalCases}</div></div>
    <div class="kpi"><div class="lbl">Disposed / Resolved</div><div class="val">${scorecard.disposedCount} (${scorecard.disposalRate}%)</div></div>
    <div class="kpi"><div class="lbl">Citizen Charter SLA</div><div class="val">${scorecard.slaCompliancePct}%</div></div>
    <div class="kpi"><div class="lbl">Mean Turnaround</div><div class="val">${scorecard.avgDisposalDays !== null ? `${scorecard.avgDisposalDays} Days` : 'N/A'}</div></div>
  </div>

  <h2>Section 4(1)(b)(i) — Functional Bureaus &amp; Grievance Redressal Statement</h2>
  <table>
    <thead>
      <tr><th>Bureau</th><th>Statutory Mandate</th><th>Received</th><th>Disposed</th><th>Pending</th><th>Disposal %</th><th>SLA On-Time %</th></tr>
    </thead>
    <tbody>
      ${scorecard.byBureau
        .map(
          (b) => `<tr>
            <td><strong>${escapeHtml(b.code)}</strong> — ${escapeHtml(b.name)}</td>
            <td>${escapeHtml(b.mandate)}</td>
            <td>${b.total}</td>
            <td>${b.disposed}</td>
            <td>${b.pending}</td>
            <td>${b.disposalRate}%</td>
            <td>${b.slaOnTimePct}%</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table>

  <h2>Section 4(1)(b)(iii)–(iv) — Published Citizen Charter &amp; Disposal SLA Norms</h2>
  <table>
    <thead>
      <tr><th>Grievance Category</th><th>Priority Tier</th><th>Max Disposal Window</th><th>Early Alert Window</th></tr>
    </thead>
    <tbody>
      ${scorecard.slaCharter
        .map(
          (s) => `<tr>
            <td>${escapeHtml(s.category)}</td>
            <td>${escapeHtml(s.priority)}</td>
            <td>${s.allowedDays} Calendar Days</td>
            <td>${s.warningDays} Calendar Days Prior</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table>

  <h2>Section 4(1)(b)(vi)–(vii) — Category, Regional &amp; Ageing Backlog Disclosure</h2>
  <table>
    <thead>
      <tr><th>Grievance Category</th><th>Received</th><th>Disposed</th><th>Pending</th><th>Share of Total</th><th>Disposal %</th></tr>
    </thead>
    <tbody>
      ${scorecard.byCategory
        .map(
          (c) => `<tr>
            <td>${escapeHtml(c.category)}</td>
            <td>${c.total}</td>
            <td>${c.disposed}</td>
            <td>${c.pending}</td>
            <td>${c.sharePct}%</td>
            <td>${c.disposalRate}%</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table>

  <table>
    <thead>
      <tr><th>Regional Office</th><th>Institutions Mapped</th><th>Grievances</th><th>Disposed</th><th>Pending</th><th>Spot Inspections</th></tr>
    </thead>
    <tbody>
      ${scorecard.byRegion
        .map(
          (r) => `<tr>
            <td>${escapeHtml(r.region)} Region</td>
            <td>${r.institutionsCount}</td>
            <td>${r.total}</td>
            <td>${r.disposed}</td>
            <td>${r.pending}</td>
            <td>${r.inspectionsCount}</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table>

  <h2>Section 4(1)(b)(viii) — Standing Hearing Committee (SHC) &amp; Institutional Oversight</h2>
  <table>
    <tbody>
      <tr><td><strong>Standing Hearing Committee Dockets</strong></td><td>${scorecard.shcHearingsCount} hearings recorded (${scorecard.shcConcludedCount} concluded with statutory minutes)</td></tr>
      <tr><td><strong>Surprise On-Site Spot Inspections</strong></td><td>${scorecard.inspectionsCount} physical inspections logged (${scorecard.nonCompliantInspectionsCount} flagged non-compliant)</td></tr>
      <tr><td><strong>Cross-Bureau Coordinated Cases</strong></td><td>${scorecard.crossBureauCoordinatedCount} inter-bureau overlapping pairs actively harmonized</td></tr>
      <tr><td><strong>Pending Backlog Ageing Breakdown</strong></td><td>${scorecard.byAgeing.map((a) => `${escapeHtml(a.bucket)}: ${a.count}`).join(' · ')}</td></tr>
    </tbody>
  </table>

  <div class="sig">
    <div>
      <strong>(${escapeHtml(actor.full_name)})</strong><br/>
      ${escapeHtml(actor.designation)}<br/>
      Central Public Information / Compliance Officer
    </div>
    <div style="text-align:right;">
      <strong>All India Council for Technical Education</strong><br/>
      Nelson Mandela Marg, Vasant Kunj, New Delhi — 110070<br/>
      RTI Cell · Proactive Disclosure Archive
    </div>
  </div>
  <div class="ftr">
    Generated via AICTE CaseSync Transparency Engine · Audited in SHA-256 WORM Ledger · Ref ${escapeHtml(refNo)}
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
}
