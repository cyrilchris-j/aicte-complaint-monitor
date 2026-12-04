import { useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getSnapshot, institutionMetrics, subscribe, visibleCases } from '../demo/store'
import { Breadcrumbs, Button, DocumentViewerModal, EmptyState, KPICard, PageHeader, StatusBadge } from '../components/ui'
import { formatDateTime } from '../lib/utils'
import type { InspectionPhoto } from '../types'
import { ClipboardCheck, MapPin } from 'lucide-react'

const TABS = ['Overview', 'Complaints', 'Field Inspections', 'Bureau Activity', 'Timeline', 'Documents', 'Related Cases'] as const

export function Institution360Page() {
  const { id } = useParams()
  const { profile } = useAuth()
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview')
  const [viewingPhoto, setViewingPhoto] = useState<InspectionPhoto | null>(null)
  if (!profile) return null
  const inst = snapshot.institutions.find((i) => i.id === id)
  if (!inst) return <EmptyState title="Institution not found" body="The record is not available in this workspace." />
  const m = institutionMetrics(inst.id, profile)
  const cases = visibleCases(profile).filter((c) => c.institution_id === inst.id)
  const instInspections = (snapshot.inspections ?? []).filter((x) => x.institution_id === inst.id)
  const bureauCounts = snapshot.bureaus.map((b) => ({
    b,
    count: cases.filter((c) => c.bureau_id === b.id).length,
  }))
  const actions = snapshot.actions
    .filter((a) => cases.some((c) => c.id === a.case_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 40)
  const docs = snapshot.documents.filter((d) => cases.some((c) => c.id === d.case_id))
  const related = snapshot.links.filter(
    (l) => !l.dismissed && cases.some((c) => c.id === l.source_case_id || c.id === l.target_case_id),
  )

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Institutions', to: '/institutions' },
          { label: inst.institution_name },
        ]}
      />
      <PageHeader
        title={inst.institution_name}
        subtitle="Institution 360° · complete complaint picture across Bureaus and Cells"
        actions={
          <Link to={`/inspection?institutionId=${inst.id}`}>
            <Button className="flex items-center gap-1.5">
              <ClipboardCheck size={15} />
              <span>Start Field Inspection</span>
            </Button>
          </Link>
        }
      />
      <div className="rounded-sm border border-line bg-white p-4 app-shadow">
        <p className="text-[13px] text-muted">AICTE Permanent ID</p>
        <p className="font-semibold text-navy">{inst.aicte_permanent_id}</p>
        <p className="mt-2 text-[14px]">
          {inst.city}, {inst.state} · {inst.region} Region
        </p>
        <p className="text-[13px] text-muted">Status: {inst.status}</p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <KPICard label="Total cases" value={m.total} />
        <KPICard label="Pending" value={m.pending} />
        <KPICard label="Under process" value={m.underProcess} />
        <KPICard label="Disposed" value={m.disposed} />
        <KPICard label="Overdue" value={m.overdue} tone={m.overdue ? 'danger' : 'neutral'} />
        <KPICard label="Related cases" value={m.related} />
      </div>
      <div className="mt-4 flex flex-wrap gap-1 border-b-2 border-[#003366]">
        {TABS.map((t) => (
          <button
            key={t}
            className={`px-4 py-2.5 text-[13px] font-bold transition rounded-t-[3px] cursor-pointer ${
              tab === t
                ? 'bg-[#003366] text-[#ffd580] border-b-2 border-[#ff9933]'
                : 'text-[#475569] hover:text-[#003366] hover:bg-[#eef4fa]'
            }`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-[3px] border border-[#cbd5e1] bg-white p-5 shadow-xs">
        {tab === 'Overview' ? (
          <dl className="grid gap-3 sm:grid-cols-2 text-[14px]">
            <div className="p-3 bg-[#f8fafc] rounded border border-[#e2e8f0]">
              <dt className="text-[#64748b] text-[11px] font-bold uppercase tracking-wider">Institution Category / Type</dt>
              <dd className="font-bold text-[#003366] text-[15px] mt-0.5">{inst.institution_type}</dd>
            </div>
            <div className="p-3 bg-[#f8fafc] rounded border border-[#e2e8f0]">
              <dt className="text-[#64748b] text-[11px] font-bold uppercase tracking-wider">Campus Address</dt>
              <dd className="font-medium text-[#1e293b] mt-0.5">
                {inst.address}, {inst.district}, {inst.pincode}
              </dd>
            </div>
            <div className="p-3 bg-[#f8fafc] rounded border border-[#e2e8f0]">
              <dt className="text-[#64748b] text-[11px] font-bold uppercase tracking-wider">Official Contact</dt>
              <dd className="font-medium text-[#1e293b] mt-0.5">
                {inst.contact_email}
                <br />
                {inst.contact_phone}
              </dd>
            </div>
            <div className="p-3 bg-[#f8fafc] rounded border border-[#e2e8f0]">
              <dt className="text-[#64748b] text-[11px] font-bold uppercase tracking-wider">Risk / Attention Status</dt>
              <dd className="mt-0.5">
                {m.risk ? (
                  <span className="font-bold text-[#b91c1c] bg-[#fee2e2] px-2 py-0.5 rounded text-[12px] border border-[#fecdd3]">
                    High Attention · Elevated complaint volume or overdue inquiries
                  </span>
                ) : (
                  <span className="text-[#15803d] font-bold text-[13px]">
                    ✓ Normal Inquiry Volume
                  </span>
                )}
                <div className="mt-1.5">
                  <Link to="/iri" className="text-[11px] font-bold text-[#003366] hover:underline">
                    View in Institutional Risk Index (IRI) & Inspection Squad Dossier →
                  </Link>
                </div>
              </dd>
            </div>
            <div className="p-3 bg-[#f8fafc] rounded border border-[#e2e8f0] sm:col-span-2">
              <dt className="text-[#64748b] text-[11px] font-bold uppercase tracking-wider">
                Standing Hearing Committee (SHC) Sittings
              </dt>
              <dd className="mt-1.5 space-y-1.5">
                {(() => {
                  const instHearings = (snapshot.hearings ?? []).filter((h) => h.institution_id === inst.id)
                  if (instHearings.length === 0) {
                    return <span className="text-[12px] text-[#64748b]">No SHC sittings scheduled for this institution.</span>
                  }
                  return instHearings.map((h) => (
                    <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#cbd5e1] bg-white px-3 py-2 text-[12px]">
                      <span>
                        <Link to={`/complaints/${h.case_id}`} className="font-mono font-bold text-[#003366] hover:underline">
                          {h.hearing_ref}
                        </Link>
                        <span className="ml-2 text-[#475569]">
                          {h.hearing_date} · {h.hearing_time} IST ({h.mode.replaceAll('_', ' ')})
                        </span>
                      </span>
                      <span className="font-bold text-[11px] text-[#003366] bg-[#eef4fa] px-2 py-0.5 rounded">
                        {h.status}
                        {h.recommended_order ? ` · ${h.recommended_order.replaceAll('_', ' ')}` : ''}
                      </span>
                    </div>
                  ))
                })()}
              </dd>
            </div>
          </dl>
        ) : null}
        {tab === 'Complaints' ? (
          <div className="table-scroll overflow-hidden rounded-[3px] border border-[#cbd5e1]">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#003366] text-white text-[12px] font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-2.5">Case ID & Subject</th>
                  <th className="px-3 py-2.5">Complaint Category</th>
                  <th className="px-3 py-2.5">Handling Bureau</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {cases.map((c) => (
                  <tr key={c.id} className="hover:bg-[#f8fafc] transition">
                    <td className="px-3 py-2.5">
                      <Link className="text-[#003366] hover:underline font-bold font-mono text-[13px]" to={`/complaints/${c.id}`}>
                        {c.case_id}
                      </Link>
                      <div className="text-[#475569] text-[12px] mt-0.5">{c.subject}</div>
                    </td>
                    <td className="px-3 py-2.5 text-[#334155]">{c.complaint_category}</td>
                    <td className="px-3 py-2.5">
                      <span className="bg-[#eef4fa] text-[#003366] font-bold text-[11px] px-2 py-0.5 rounded border border-[#cbd5e1]">
                        {snapshot.bureaus.find((b) => b.id === c.bureau_id)?.code}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={c.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {tab === 'Field Inspections' ? (
          instInspections.length === 0 ? (
            <EmptyState
              title="No field inspections recorded yet"
              body="Regional Officers can conduct an offline-ready on-site spot inspection and attach it directly to this Institution 360° profile."
            />
          ) : (
            <div className="space-y-4">
              {instInspections.map((insp) => (
                <div key={insp.id} className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#003366] text-[14px]">{insp.inspection_ref}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          insp.overall_rating === 'NON_COMPLIANT_ACTION_REQUIRED'
                            ? 'bg-[#fee2e2] text-[#b91c1c]'
                            : insp.overall_rating === 'MINOR_DEFICIENCIES'
                              ? 'bg-[#fef3c7] text-[#b45309]'
                              : 'bg-[#dcfce7] text-[#15803d]'
                        }`}
                      >
                        {insp.overall_rating.replaceAll('_', ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#eff6ff] text-[#1d4ed8]">
                        {insp.sync_state}
                      </span>
                    </div>
                    <span className="text-[12px] text-[#64748b] font-mono">
                      {formatDateTime(insp.inspected_at)} · {insp.inspector_name}
                    </span>
                  </div>

                  <p className="text-[12px] text-[#475569] font-mono flex items-center gap-1.5">
                    <MapPin size={13} className="text-[#ff9933]" />
                    <span>{insp.geo_label}</span>
                  </p>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {insp.checklist.map((item) => (
                      <div key={item.key} className="rounded border border-[#e2e8f0] bg-white p-2.5 text-[12px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#003366]">
                            [{item.aphRef}] {item.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              item.status === 'PASS'
                                ? 'bg-[#dcfce7] text-[#15803d]'
                                : item.status === 'DEFICIENCY'
                                  ? 'bg-[#fef3c7] text-[#b45309]'
                                  : item.status === 'CRITICAL_VIOLATION'
                                    ? 'bg-[#fee2e2] text-[#b91c1c]'
                                    : 'bg-[#f1f5f9] text-[#475569]'
                            }`}
                          >
                            {item.status.replaceAll('_', ' ')}
                          </span>
                        </div>
                        {item.remarks ? <p className="mt-1 text-[#475569] text-[11px]">{item.remarks}</p> : null}
                      </div>
                    ))}
                  </div>

                  <div className="rounded border border-[#e2e8f0] bg-white p-3 text-[12px]">
                    <p className="font-bold text-[#003366] text-[11px] uppercase tracking-wider mb-1">Field Notes</p>
                    <p className="text-[#334155]">{insp.field_notes}</p>
                  </div>

                  {insp.photos.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {insp.photos.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setViewingPhoto(p)}
                          className="rounded border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#003366] hover:bg-[#eef4fa] cursor-pointer"
                        >
                          📷 {p.name}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {insp.affected_case_ids.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-bold text-[#64748b]">Updated Cases:</span>
                      {insp.affected_case_ids.map((cid) => {
                        const c = snapshot.cases.find((x) => x.id === cid)
                        return (
                          <Link
                            key={cid}
                            to={`/complaints/${cid}`}
                            className="font-mono font-bold text-[#003366] bg-white border border-[#cbd5e1] px-2 py-0.5 rounded hover:underline"
                          >
                            #{c?.case_id ?? cid}
                          </Link>
                        )
                      })}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )
        ) : null}
        {tab === 'Bureau Activity' ? (
          <ul className="space-y-2 text-[14px]">
            {bureauCounts.map(({ b, count }) => (
              <li key={b.id} className="flex justify-between border-b border-line py-2">
                <span>
                  {b.code} · {b.name}
                </span>
                <span className="font-semibold">{count} cases</span>
              </li>
            ))}
          </ul>
        ) : null}
        {tab === 'Timeline' ? (
          <ol className="space-y-3">
            {actions.map((a) => (
              <li key={a.id} className="border-l-2 border-soft pl-3 text-[13px]">
                <p className="text-muted">{formatDateTime(a.created_at)}</p>
                <p className="font-medium text-navy">{a.action_description}</p>
                <p className="text-muted">
                  {snapshot.profiles.find((p) => p.id === a.performed_by)?.full_name} · {a.action_type}
                </p>
              </li>
            ))}
          </ol>
        ) : null}
        {tab === 'Documents' ? (
          docs.length === 0 ? (
            <EmptyState title="No documents" body="Documents attached to this institution’s cases will appear here." />
          ) : (
            <ul className="text-[13px]">
              {docs.map((d) => (
                <li key={d.id} className="border-b border-line py-2">
                  {d.document_name} · {d.storage_path}
                </li>
              ))}
            </ul>
          )
        ) : null}
        {tab === 'Related Cases' ? (
          related.length === 0 ? (
            <EmptyState title="No related cases" body="Overlap detection has not flagged pairs for this institution." />
          ) : (
            <ul className="space-y-2 text-[13px]">
              {related.map((l) => {
                const a = snapshot.cases.find((c) => c.id === l.source_case_id)
                const b = snapshot.cases.find((c) => c.id === l.target_case_id)
                return (
                  <li key={l.id} className="rounded-sm border border-line p-3">
                    <p className="font-semibold text-navy">
                      {a?.case_id} ↔ {b?.case_id} · {l.similarity_score}%
                    </p>
                    <p className="text-muted">{l.reason}</p>
                    <Link className="text-brand" to="/overlap">
                      Open coordination centre
                    </Link>
                  </li>
                )
              })}
            </ul>
          )
        ) : null}
      </div>
      <DocumentViewerModal
        open={Boolean(viewingPhoto)}
        documentName={viewingPhoto?.name ?? ''}
        dataUrl={viewingPhoto?.data_url}
        onClose={() => setViewingPhoto(null)}
      />
    </div>
  )
}
