import { useMemo } from 'react'
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileJson,
  Gavel,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import { usePreferences } from '../context/PreferencesContext'
import {
  computePublicTransparencyScorecard,
  exportPublicScorecardCsv,
  exportRtiSection4Json,
} from '../lib/transparency'
import type {
  Bureau,
  CaseLink,
  ComplaintCase,
  FieldInspection,
  Institution,
  ShcHearing,
  SlaRule,
} from '../types'

interface PublicTransparencyScorecardPanelProps {
  cases: ComplaintCase[]
  bureaus: Bureau[]
  institutions: Institution[]
  slaRules: SlaRule[]
  hearings: ShcHearing[]
  inspections: FieldInspection[]
  links: CaseLink[]
}

export function PublicTransparencyScorecardPanel({
  cases,
  bureaus,
  institutions,
  slaRules,
  hearings,
  inspections,
  links,
}: PublicTransparencyScorecardPanelProps) {
  const { t } = usePreferences()

  const scorecard = useMemo(
    () =>
      computePublicTransparencyScorecard({
        cases,
        bureaus,
        institutions,
        slaRules,
        hearings,
        inspections,
        links,
      }),
    [cases, bureaus, institutions, slaRules, hearings, inspections, links],
  )

  return (
    <div className="space-y-6">
      {/* Proactive Disclosure Header Banner */}
      <div className="bg-white rounded-[3px] border border-[#cbd5e1] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e2e8f0] pb-4">
          <div className="flex items-start gap-3">
            <div className="rounded-[3px] bg-[#003366] p-2.5 text-[#ff9933] shrink-0">
              <BarChart3 size={22} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[18px] font-bold text-[#003366]">
                  {t(
                    'AICTE Public Grievance Transparency Scorecard',
                    'AICTE सार्वजनिक शिकायत पारदर्शिता स्कोरकार्ड',
                  )}
                </h2>
                <span className="bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] text-[10.5px] font-bold px-2 py-0.5 rounded uppercase">
                  RTI Sec 4(1)(b) Proactive Disclosure
                </span>
              </div>
              <p className="text-[12.5px] text-[#475569] mt-1 max-w-3xl">
                {t(
                  'Real-time anonymized statistical overview of AICTE redressal turnaround, Citizen Charter SLA adherence, Standing Hearing Committee outcomes, and regional oversight. Privacy-certified under RTI Section 8(1)(j) — zero complainant PII is exposed.',
                  'AICTE शिकायत निवारण गति, सिटीजन चार्टर SLA अनुपालन और क्षेत्रीय निगरानी का अनाम सांख्यिकीय विवरण। RTI धारा 8(1)(j) के अंतर्गत पूर्णतः गोपनीय।',
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportPublicScorecardCsv(scorecard)}
              className="bg-[#003366] hover:bg-[#002244] text-white text-[12px] font-bold px-3.5 py-2 rounded-[3px] transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <Download size={14} />
              <span>Download Public CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportRtiSection4Json(scorecard, 'Public Portal Live Statistical Digest')
              }
              className="bg-white hover:bg-[#f8fafc] text-[#003366] border border-[#cbd5e1] text-[12px] font-bold px-3.5 py-2 rounded-[3px] transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <FileJson size={14} className="text-[#d97706]" />
              <span>Open Data JSON</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748b]">
          <span className="inline-flex items-center gap-1.5 text-[#047857] font-semibold">
            <ShieldCheck size={14} />
            <span>PII Scrubbed: Complainant names, mobile numbers, emails &amp; raw narratives redacted</span>
          </span>
          <span>Snapshot Refreshed: {scorecard.generatedDate}</span>
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-4 shadow-xs border-t-4 border-t-[#003366]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
            {t('Total Grievances Logged', 'कुल दर्ज शिकायतें')}
          </div>
          <div className="mt-1 text-[28px] font-bold text-[#003366] font-mono">
            {scorecard.totalCases}
          </div>
          <p className="mt-1 text-[11.5px] text-[#475569]">
            <strong className="text-[#15803d]">{scorecard.verifiedIntakePct}%</strong> Dual-OTP authenticated intake
          </p>
        </div>

        <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-4 shadow-xs border-t-4 border-t-[#15803d]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
            {t('Redressed & Disposed', 'निस्तारित शिकायतें')}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[28px] font-bold text-[#15803d] font-mono">
              {scorecard.disposedCount}
            </span>
            <span className="text-[13px] font-bold text-[#166534] bg-[#f0fdf4] border border-[#bbf7d0] px-1.5 py-0.5 rounded">
              {scorecard.disposalRate}% Rate
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-[#475569]">
            Active pending queue: <strong>{scorecard.pendingCount}</strong> dockets
          </p>
        </div>

        <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-4 shadow-xs border-t-4 border-t-[#ff9933]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
            {t('Citizen Charter SLA Compliance', 'सिटीजन चार्टर SLA अनुपालन')}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[28px] font-bold text-[#b45309] font-mono">
              {scorecard.slaCompliancePct}%
            </span>
            <span className="text-[12px] font-semibold text-[#64748b] inline-flex items-center gap-1">
              <Clock size={12} />
              <span>
                {scorecard.avgDisposalDays !== null
                  ? `Mean ${scorecard.avgDisposalDays}d`
                  : 'Tracking'}
              </span>
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-[#475569]">
            <strong>{scorecard.activeWithinSla}</strong> active files strictly within SLA window
          </p>
        </div>

        <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-4 shadow-xs border-t-4 border-t-[#0e7490]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
            {t('SHC Hearings & Inspections', 'SHC सुनवाई व निरीक्षण')}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[28px] font-bold text-[#0e7490] font-mono">
              {scorecard.shcHearingsCount + scorecard.inspectionsCount}
            </span>
            <span className="text-[11.5px] font-semibold text-[#475569] inline-flex items-center gap-1">
              <Gavel size={12} />
              <span>Statutory Actions</span>
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-[#475569]">
            {scorecard.shcHearingsCount} SHC Hearings · {scorecard.inspectionsCount} Field Audits
          </p>
        </div>
      </div>

      {/* Bureau Performance Scorecard Table */}
      <div className="bg-white border border-[#cbd5e1] rounded-[3px] shadow-xs overflow-hidden">
        <div className="bg-[#f8fafc] px-5 py-3 border-b border-[#cbd5e1] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-bold text-[#003366] uppercase tracking-wide">
              Bureau-Wise Redressal Efficiency Matrix
            </h3>
            <p className="text-[11.5px] text-[#64748b]">
              Aggregated throughput across AICTE statutory regulatory and grievance cells
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#003366] bg-[#eef4fa] border border-[#cbd5e1] px-2.5 py-1 rounded">
            {scorecard.crossBureauCoordinatedCount} Cross-Bureau Harmonized Pairs
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="bg-[#003366] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-2.5">Bureau / Cell</th>
                <th className="px-4 py-2.5">Functional Mandate</th>
                <th className="px-4 py-2.5 text-right">Received</th>
                <th className="px-4 py-2.5 text-right">Disposed</th>
                <th className="px-4 py-2.5 text-right">Pending</th>
                <th className="px-4 py-2.5 w-44">Disposal Progress</th>
                <th className="px-4 py-2.5 text-right">Avg Days</th>
                <th className="px-4 py-2.5 text-right">SLA On-Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {scorecard.byBureau.map((b) => (
                <tr key={b.code} className="hover:bg-[#f8fafc]">
                  <td className="px-4 py-3 font-bold text-[#003366] whitespace-nowrap">
                    <span className="bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe] text-[10.5px] px-1.5 py-0.5 rounded mr-1.5">
                      {b.code}
                    </span>
                    {b.name}
                  </td>
                  <td className="px-4 py-3 text-[#475569] text-[12px]">{b.mandate}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">{b.total}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-[#15803d]">
                    {b.disposed}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-[#b45309]">
                    {b.pending}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-[#e2e8f0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#15803d] rounded-full"
                          style={{ width: `${b.disposalRate}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#003366] w-9 text-right">
                        {b.disposalRate}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#334155]">
                    {b.avgDisposalDays !== null ? `${b.avgDisposalDays}d` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-[#003366]">
                    {b.slaOnTimePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category & Regional Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Category Breakdown */}
        <div className="lg:col-span-7 bg-white border border-[#cbd5e1] rounded-[3px] shadow-xs overflow-hidden">
          <div className="bg-[#f8fafc] px-5 py-3 border-b border-[#cbd5e1]">
            <h3 className="text-[14px] font-bold text-[#003366] uppercase tracking-wide">
              Grievance Category Redressal Breakdown
            </h3>
            <p className="text-[11.5px] text-[#64748b]">
              Volume and closure efficiency across statutory complaint domains
            </p>
          </div>
          <div className="p-4 space-y-3">
            {scorecard.byCategory.map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-bold text-[#1e293b]">{cat.category}</span>
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="text-[#475569]">{cat.total} total ({cat.sharePct}%)</span>
                    <span className="text-[#15803d] font-bold">{cat.disposed} closed</span>
                    <span className="text-[#b45309] font-bold">{cat.pending} open</span>
                  </div>
                </div>
                <div className="h-2 w-full bg-[#e2e8f0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#003366] rounded-full"
                    style={{ width: `${Math.max(4, cat.disposalRate)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Regional + Institutional Tier Overview */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-[#cbd5e1] rounded-[3px] shadow-xs overflow-hidden">
            <div className="bg-[#f8fafc] px-4 py-3 border-b border-[#cbd5e1] flex items-center gap-2">
              <MapPin size={15} className="text-[#003366]" />
              <h3 className="text-[13.5px] font-bold text-[#003366] uppercase tracking-wide">
                Regional Redressal &amp; Pending Ageing
              </h3>
            </div>
            <div className="p-4 space-y-3">
              <div className="divide-y divide-[#e2e8f0] text-[12px]">
                {scorecard.byRegion.map((r) => (
                  <div key={r.region} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#003366]">{r.region} Region</div>
                      <div className="text-[11px] text-[#64748b]">
                        {r.institutionsCount} mapped inst. · {r.inspectionsCount} field inspections
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-[#1e293b]">
                        {r.disposed}/{r.total} ({r.disposalRate}%)
                      </div>
                      <div className="text-[11px] text-[#b45309]">{r.pending} active</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[#e2e8f0]">
                <div className="text-[11px] font-bold text-[#64748b] uppercase mb-2">
                  Active Pending Backlog Ageing Profile
                </div>
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {scorecard.byAgeing.map((a) => (
                    <div
                      key={a.bucket}
                      className="bg-[#f8fafc] border border-[#cbd5e1] rounded-[3px] p-1.5"
                    >
                      <div className="text-[13px] font-bold font-mono text-[#003366]">{a.count}</div>
                      <div className="text-[9.5px] text-[#64748b] leading-tight">{a.bucket}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-4 shadow-xs">
            <h4 className="text-[12.5px] font-bold text-[#003366] uppercase tracking-wide mb-2">
              Aggregate Institutional Compliance Posture
            </h4>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-[3px] p-2.5">
                <div className="text-[18px] font-bold font-mono text-[#15803d]">
                  {scorecard.institutionTiers.cleanInstitutions}
                </div>
                <div className="text-[10.5px] font-semibold text-[#166534]">Zero Open Cases</div>
              </div>
              <div className="bg-[#fffbeb] border border-[#fde68a] rounded-[3px] p-2.5">
                <div className="text-[18px] font-bold font-mono text-[#b45309]">
                  {scorecard.institutionTiers.activeWatchInstitutions}
                </div>
                <div className="text-[10.5px] font-semibold text-[#92400e]">Single Case Watch</div>
              </div>
              <div className="bg-[#fef2f2] border border-[#fecaca] rounded-[3px] p-2.5">
                <div className="text-[18px] font-bold font-mono text-[#b91c1c]">
                  {scorecard.institutionTiers.elevatedInstitutions}
                </div>
                <div className="text-[10.5px] font-semibold text-[#991b1b]">Multi-Case Review</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* State-Wise Breakdown & Public Citizen Charter SLA Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#cbd5e1] rounded-[3px] shadow-xs overflow-hidden">
          <div className="bg-[#f8fafc] px-4 py-3 border-b border-[#cbd5e1]">
            <h3 className="text-[13.5px] font-bold text-[#003366] uppercase tracking-wide">
              State / UT-Wise Anonymized Grievance Summary
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#f1f5f9] text-[#003366] text-[10.5px] uppercase font-bold border-b border-[#cbd5e1]">
                <tr>
                  <th className="px-4 py-2">State / UT</th>
                  <th className="px-4 py-2">Region</th>
                  <th className="px-4 py-2 text-right">Received</th>
                  <th className="px-4 py-2 text-right">Disposed</th>
                  <th className="px-4 py-2 text-right">Disposal %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {scorecard.byState.slice(0, 10).map((s) => (
                  <tr key={s.state} className="hover:bg-[#f8fafc]">
                    <td className="px-4 py-2 font-semibold text-[#1e293b]">{s.state}</td>
                    <td className="px-4 py-2 text-[#64748b]">{s.region}</td>
                    <td className="px-4 py-2 text-right font-mono">{s.total}</td>
                    <td className="px-4 py-2 text-right font-mono text-[#15803d] font-bold">
                      {s.disposed}
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-bold text-[#003366]">
                      {s.disposalRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#cbd5e1] rounded-[3px] shadow-xs overflow-hidden">
          <div className="bg-[#f8fafc] px-4 py-3 border-b border-[#cbd5e1] flex items-center justify-between gap-2">
            <h3 className="text-[13.5px] font-bold text-[#003366] uppercase tracking-wide">
              Citizen Charter — Statutory SLA Commitments
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#15803d]">
              <CheckCircle2 size={13} />
              <span>Active Norms</span>
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#f1f5f9] text-[#003366] text-[10.5px] uppercase font-bold border-b border-[#cbd5e1]">
                <tr>
                  <th className="px-4 py-2">Category Scope</th>
                  <th className="px-4 py-2">Priority</th>
                  <th className="px-4 py-2 text-right">Max Turnaround</th>
                  <th className="px-4 py-2 text-right">Early Alert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {scorecard.slaCharter.map((rule, idx) => (
                  <tr key={`${rule.category}-${rule.priority}-${idx}`} className="hover:bg-[#f8fafc]">
                    <td className="px-4 py-2 font-semibold text-[#1e293b]">{rule.category}</td>
                    <td className="px-4 py-2">
                      <span className="bg-[#f8fafc] border border-[#cbd5e1] text-[10.5px] font-bold px-2 py-0.5 rounded text-[#334155]">
                        {rule.priority}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-bold text-[#003366]">
                      {rule.allowedDays} days
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-[#b45309]">
                      -{rule.warningDays} days
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
