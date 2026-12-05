import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, FileJson, FileSpreadsheet, Printer, ShieldCheck } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../context/AuthContext'
import { dashboardStats, getSnapshot, recordRtiExportAudit, subscribe, visibleCases } from '../demo/store'
import { ActionNotice, Button, Card, Field, PageHeader, inputClass } from '../components/ui'
import { IndiaGeoHeatmap } from '../components/IndiaGeoHeatmap'
import {
  computePublicTransparencyScorecard,
  exportRtiSection4Csv,
  exportRtiSection4Json,
  printRtiSection4Disclosure,
} from '../lib/transparency'
import { csvEscape, downloadText, isPendingStatus } from '../lib/utils'
import { CASE_STATUSES } from '../types'

export function ReportsPage() {
  const { profile } = useAuth()
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [bureau, setBureau] = useState('')
  const [region, setRegion] = useState('')
  const [status, setStatus] = useState('')
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const cases = useMemo(() => {
    if (!profile) return []
    return visibleCases(profile).filter((c) => {
      const inst = snapshot.institutions.find((i) => i.id === c.institution_id)
      if (bureau && c.bureau_id !== bureau) return false
      if (region && inst?.region !== region) return false
      if (status && c.status !== status) return false
      return true
    })
  }, [snapshot, profile, bureau, region, status])

  const filteredInstitutions = useMemo(
    () =>
      region
        ? snapshot.institutions.filter((i) => i.region === region)
        : snapshot.institutions,
    [snapshot.institutions, region],
  )

  const filteredBureaus = useMemo(
    () => (bureau ? snapshot.bureaus.filter((b) => b.id === bureau) : snapshot.bureaus),
    [snapshot.bureaus, bureau],
  )

  const filteredInspections = useMemo(
    () =>
      region
        ? snapshot.inspections.filter((ins) => ins.region === region)
        : snapshot.inspections,
    [snapshot.inspections, region],
  )

  const caseIdsSet = useMemo(() => new Set(cases.map((c) => c.id)), [cases])

  const filteredHearings = useMemo(
    () => snapshot.hearings.filter((h) => caseIdsSet.has(h.case_id)),
    [snapshot.hearings, caseIdsSet],
  )

  const rtiScorecard = useMemo(
    () =>
      computePublicTransparencyScorecard({
        cases,
        bureaus: filteredBureaus,
        institutions: filteredInstitutions,
        slaRules: snapshot.slaRules,
        hearings: filteredHearings,
        inspections: filteredInspections,
        links: snapshot.links.filter(
          (l) => caseIdsSet.has(l.source_case_id) || caseIdsSet.has(l.target_case_id),
        ),
      }),
    [
      cases,
      caseIdsSet,
      filteredBureaus,
      filteredInstitutions,
      snapshot.slaRules,
      filteredHearings,
      filteredInspections,
      snapshot.links,
    ],
  )

  if (!profile) return null
  const activeActor = profile
  const stats = dashboardStats(activeActor)

  const rtiScopeParts: string[] = []
  if (bureau) {
    const bCode = snapshot.bureaus.find((b) => b.id === bureau)?.code
    if (bCode) rtiScopeParts.push(`Bureau: ${bCode}`)
  }
  if (region) rtiScopeParts.push(`Region: ${region}`)
  if (status) rtiScopeParts.push(`Status: ${status}`)
  const rtiScopeLabel =
    rtiScopeParts.length > 0
      ? rtiScopeParts.join(' · ')
      : `All Authorized AICTE Records (${cases.length} cases)`

  function handleRtiExport(kind: 'PDF' | 'CSV' | 'JSON') {
    if (kind === 'PDF') {
      printRtiSection4Disclosure(rtiScorecard, activeActor, rtiScopeLabel)
    } else if (kind === 'CSV') {
      exportRtiSection4Csv(rtiScorecard, rtiScopeLabel)
    } else {
      exportRtiSection4Json(rtiScorecard, rtiScopeLabel)
    }
    recordRtiExportAudit(activeActor, kind, rtiScopeLabel)
    setExportNotice(
      `✓ 1-Click RTI Act Section 4(1)(b) Compliance Disclosure (${kind}) exported with Section 8(1)(j) PII redaction and logged to Audit Trail.`,
    )
  }

  const byInst = snapshot.institutions
    .map((i) => ({ name: i.institution_name, count: cases.filter((c) => c.institution_id === i.id).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)

  const byBureau = snapshot.bureaus.map((b) => {
    const list = cases.filter((c) => c.bureau_id === b.id)
    return {
      code: b.code,
      received: list.length,
      disposed: list.filter((c) => c.status === 'DISPOSED' || c.status === 'CLOSED').length,
      pending: list.filter((c) => isPendingStatus(c.status)).length,
    }
  })

  const byRegion = [...new Set(snapshot.institutions.map((i) => i.region))].map((r) => ({
    region: r,
    count: cases.filter((c) => snapshot.institutions.find((i) => i.id === c.institution_id)?.region === r).length,
  }))

  function exportCsv() {
    const header = ['Case ID', 'Institution', 'Bureau', 'Category', 'Status', 'Priority', 'Received']
    const lines = [
      header.join(','),
      ...cases.map((c) =>
        [
          c.case_id,
          snapshot.institutions.find((i) => i.id === c.institution_id)?.institution_name ?? '',
          snapshot.bureaus.find((b) => b.id === c.bureau_id)?.code ?? '',
          c.complaint_category,
          c.status,
          c.priority,
          c.received_date.slice(0, 10),
        ]
          .map(csvEscape)
          .join(','),
      ),
    ]
    downloadText('casesync-report.csv', lines.join('\n'), 'text/csv')
  }

  function exportPdf() {
    const w = window.open('', '_blank')
    if (!w) return
    const now = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>AICTE CaseSync - Grievance Monitoring Report</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 30px; color: #1e293b; font-size: 13px; }
            .header { text-align: center; border-bottom: 3px double #003366; padding-bottom: 12px; margin-bottom: 20px; }
            .gov { font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #475569; }
            .title { font-size: 18px; font-weight: bold; color: #003366; margin: 4px 0; }
            .sub { font-size: 12px; color: #64748b; }
            .meta { display: flex; justify-content: space-between; margin-bottom: 15px; font-size: 11px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
            th { background-color: #003366; color: white; text-align: left; padding: 6px 8px; font-size: 11px; text-transform: uppercase; }
            td { border-bottom: 1px solid #e2e8f0; padding: 6px 8px; }
            tr:nth-child(even) td { background-color: #f8fafc; }
            .badge { display: inline-block; padding: 2px 6px; font-size: 10px; font-weight: bold; border-radius: 2px; }
            .footer { margin-top: 30px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 8px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="gov">भारत सरकार | Government of India — शिक्षा मंत्रालय | Ministry of Education</div>
            <div class="title">ALL INDIA COUNCIL FOR TECHNICAL EDUCATION</div>
            <div class="sub">Integrated Institution Complaint Monitoring & Coordination Platform (CaseSync)</div>
          </div>
          <div class="meta">
            <span><strong>Official Dossier:</strong> Institutional Grievance Status Report</span>
            <span><strong>Generated:</strong> ${now}</span>
            <span><strong>Filtered Count:</strong> ${cases.length} Files</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Case Reference</th>
                <th>Institution</th>
                <th>Bureau</th>
                <th>Category</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Received</th>
              </tr>
            </thead>
            <tbody>
              ${cases.slice(0, 100).map((c) => {
                const instName = snapshot.institutions.find((i) => i.id === c.institution_id)?.institution_name ?? ''
                const bCode = snapshot.bureaus.find((b) => b.id === c.bureau_id)?.code ?? ''
                return `<tr>
                  <td style="font-family: monospace; font-weight: bold; color: #003366;">${c.case_id}</td>
                  <td>${instName}</td>
                  <td><strong>${bCode}</strong></td>
                  <td>${c.complaint_category}</td>
                  <td>${c.status}</td>
                  <td>${c.priority}</td>
                  <td>${c.received_date.slice(0, 10)}</td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
          <div class="footer">
            Generated by AICTE CaseSync · Regulation Bureau Official System · Confidential Record
          </div>
        </body>
      </html>
    `)
    w.document.close()
    w.print()
  }

  const disposalRate = cases.length ? Math.round((cases.filter((c) => c.status === 'DISPOSED' || c.status === 'CLOSED').length / cases.length) * 100) : 0

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports & Analytics Dossier"
        subtitle="Workload distribution, ageing, cross-bureau overlap analysis, and disposal metrics across AICTE Cells."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={exportCsv}>Export CSV</Button>
            <Button variant="secondary" onClick={exportPdf}>Print / Export PDF</Button>
            <Button onClick={() => handleRtiExport('PDF')}>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} />
                <span>1-Click RTI Sec 4(1) Disclosure</span>
              </span>
            </Button>
          </div>
        }
      />
      <ActionNotice message={exportNotice} onDismiss={() => setExportNotice(null)} />

      {/* 1-Click RTI Section 4(1) Statutory Compliance Export Studio */}
      <div className="rounded-[3px] border border-[#bbf7d0] bg-gradient-to-r from-[#f0fdf4] via-white to-[#eff6ff] p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-[#047857] text-white text-[10.5px] font-bold px-2 py-0.5 rounded uppercase tracking-wide">
                RTI Act, 2005 · Section 4(1)(b)
              </span>
              <h2 className="text-[15px] font-bold text-[#003366]">
                Proactive Statutory Compliance Disclosure Export (PII-Scrubbed)
              </h2>
            </div>
            <p className="text-[12px] text-[#475569]">
              Generates an audit-logged, Section 8(1)(j)-compliant statistical disclosure bundle covering Bureau mandates, Citizen Charter SLA norms, category &amp; regional pendency, ageing buckets, and SHC/Inspection counts ({rtiScopeLabel}).
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-[11.5px] font-semibold text-[#003366]">
              <span>Scope Records: <strong>{rtiScorecard.totalCases}</strong></span>
              <span>• Disposed: <strong className="text-[#15803d]">{rtiScorecard.disposedCount} ({rtiScorecard.disposalRate}%)</strong></span>
              <span>• SLA On-Time: <strong className="text-[#b45309]">{rtiScorecard.slaCompliancePct}%</strong></span>
              <span>• SHC Orders: <strong>{rtiScorecard.shcHearingsCount}</strong></span>
              <span>• Field Audits: <strong>{rtiScorecard.inspectionsCount}</strong></span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleRtiExport('PDF')}
              className="bg-[#047857] hover:bg-[#065f46] text-white text-[12px] font-bold px-3.5 py-2 rounded-[3px] transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <Printer size={14} />
              <span>Export RTI PDF Dossier</span>
            </button>
            <button
              type="button"
              onClick={() => handleRtiExport('CSV')}
              className="bg-white hover:bg-[#f8fafc] text-[#003366] border border-[#cbd5e1] text-[12px] font-bold px-3 py-2 rounded-[3px] transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet size={14} className="text-[#047857]" />
              <span>RTI Open CSV</span>
            </button>
            <button
              type="button"
              onClick={() => handleRtiExport('JSON')}
              className="bg-white hover:bg-[#f8fafc] text-[#003366] border border-[#cbd5e1] text-[12px] font-bold px-3 py-2 rounded-[3px] transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <FileJson size={14} className="text-[#d97706]" />
              <span>RTI Open JSON</span>
            </button>
            <Link
              to="/scorecard"
              className="text-[12px] font-bold text-[#003366] hover:underline px-2 py-2 inline-flex items-center gap-1"
            >
              <span>Public Scorecard</span>
              <ExternalLink size={12} />
            </Link>
          </div>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3 rounded-[3px] border border-[#cbd5e1] bg-white p-3.5 shadow-xs">
        <Field label="Filter by Bureau / Cell">
          <select className={inputClass} value={bureau} onChange={(e) => setBureau(e.target.value)}>
            <option value="">All Bureaus</option>
            {snapshot.bureaus.map((b) => (
              <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Filter by Regional Office">
          <select className={inputClass} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">All Regions</option>
            {[...new Set(snapshot.institutions.map((i) => i.region))].map((r) => (
              <option key={r} value={r}>{r} Regional Office</option>
            ))}
          </select>
        </Field>
        <Field label="Filter by Case Status">
          <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            {CASE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex items-center justify-between rounded-[3px] bg-[#eef4fa] border border-[#cbd5e1] px-4 py-2.5 text-[13px] text-[#003366] font-semibold">
        <span>Active Filtered Records: {cases.length} cases</span>
        <span>Overall Disposal Efficiency Rate: {disposalRate}%</span>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Institution-wise Distribution (Top 12)">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={byInst} layout="vertical">
                <CartesianGrid stroke="#e2e8f0" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#003366" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Bureau & Cell Caseload Workload">
          <div className="rounded-[3px] border border-[#cbd5e1] overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#003366] text-white text-[11px] uppercase font-bold tracking-wider">
                <tr>
                  <th className="px-3 py-2">Bureau</th>
                  <th className="px-3 py-2">Total Received</th>
                  <th className="px-3 py-2">Disposed</th>
                  <th className="px-3 py-2">Pending Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {byBureau.map((b) => (
                  <tr key={b.code} className="hover:bg-[#f8fafc]">
                    <td className="px-3 py-2.5 font-bold text-[#003366]">{b.code}</td>
                    <td className="px-3 py-2.5 font-mono">{b.received}</td>
                    <td className="px-3 py-2.5 font-mono text-[#15803d] font-bold">{b.disposed}</td>
                    <td className="px-3 py-2.5 font-mono text-[#b45309] font-bold">{b.pending}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Region-wise Inflow Distribution">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={byRegion}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="region" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#ff9933" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Monthly Inflow vs Disposal Trend">
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={stats.monthlyTrend}>
                <CartesianGrid stroke="#e2e8f0" />
                <XAxis dataKey="month" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="received" name="Received" stroke="#003366" strokeWidth={2} />
                <Line type="monotone" dataKey="disposed" name="Disposed" stroke="#15803d" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Ageing analysis">
          <ul className="text-[14px]">
            {stats.ageing.map((a) => (
              <li key={a.bucket} className="flex justify-between border-b border-line py-2">
                <span>{a.bucket}</span>
                <span className="font-semibold">{a.count}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Overlap analysis">
          <p className="text-[14px]">Active overlap pairs: {snapshot.links.filter((l) => !l.dismissed).length}</p>
          <p className="text-[14px]">Cross-bureau: {snapshot.links.filter((l) => l.relationship_type === 'CROSS_BUREAU_OVERLAP').length}</p>
          <p className="text-[14px]">Confirmed links: {snapshot.links.filter((l) => l.confirmed).length}</p>
        </Card>
      </div>

      <section className="space-y-3 pt-2">
        <h2 className="text-[16px] font-bold text-[#003366] uppercase tracking-wide">
          Geographic State &amp; Regional Hotspot Intelligence
        </h2>
        <IndiaGeoHeatmap
          institutions={snapshot.institutions}
          cases={cases}
          links={snapshot.links}
          profile={profile}
        />
      </section>
    </div>
  )
}
