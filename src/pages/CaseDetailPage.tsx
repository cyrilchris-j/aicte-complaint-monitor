import { useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  acceptTransfer,
  addCaseRemark,
  assignOfficer,
  caseInsights,
  escalateCase,
  getSnapshot,
  linkCases,
  markUnrelated,
  recordInstitutionResponse,
  requestCoordination,
  requestInformation,
  requestInstitutionResponse,
  issueOfficialNotice,
  requestTransfer,
  roleCan,
  subscribe,
  updateCaseStatus,
  updateVerification,
  uploadDocument,
} from '../demo/store'
import { CASE_STATUSES, type CaseDocument, type CaseStatus, type ShcHearing } from '../types'
import { OfficialNoticeModal, type NoticeAiDraft } from '../components/OfficialNoticeModal'
import { ShcHearingStudioModal } from '../components/ShcHearingStudioModal'
import { AiCasePanel } from '../components/AiCasePanel'
import { SHC_ORDER_LABELS } from '../lib/constants'
import { ActionNotice, Breadcrumbs, Button, Card, ConfirmationDialog, DocumentViewerModal, EmptyState, Field, PriorityBadge, SlaBadge, StatusBadge, inputClass } from '../components/ui'
import { formatDate, formatDateTime, slaState } from '../lib/utils'
import { Calendar, Gavel, Video } from 'lucide-react'

export function CaseDetailPage() {
  const { id } = useParams()
  const { profile } = useAuth()
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [remark, setRemark] = useState('')
  const [infoText, setInfoText] = useState('Additional evidence / clarification is requested.')
  const [transferTo, setTransferTo] = useState('')
  const [assignTo, setAssignTo] = useState('')
  const [confirm, setConfirm] = useState<null | { title: string; body: string; run: () => void }>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [viewingDoc, setViewingDoc] = useState<CaseDocument | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [noticeModalOpen, setNoticeModalOpen] = useState(false)
  const [aiNoticeDraft, setAiNoticeDraft] = useState<NoticeAiDraft | null>(null)
  const [shcModalOpen, setShcModalOpen] = useState(false)
  const [editingHearing, setEditingHearing] = useState<ShcHearing | null>(null)
  if (!profile) return null
  const c = snapshot.cases.find((x) => x.id === id)
  if (!c) return <EmptyState title="Case not found" body="This case is not in the current workspace or is outside your access." />
  const inst = snapshot.institutions.find((i) => i.id === c.institution_id)!
  const bureau = snapshot.bureaus.find((b) => b.id === c.bureau_id)!
  const officer = snapshot.profiles.find((p) => p.id === c.assigned_officer_id)
  const insights = caseInsights(c)
  const actions = snapshot.actions.filter((a) => a.case_id === c.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const docs = snapshot.documents.filter((d) => d.case_id === c.id)
  const last = actions[0]
  const canWrite = roleCan(profile.role, 'writeCase')
  const officers = snapshot.profiles.filter(
    (p) => p.active && (p.role === 'CASE_OFFICER' || p.role === 'REGIONAL_OFFICER' || p.role === 'BUREAU_HEAD'),
  )
  const suspicious = snapshot.suspiciousPatterns.find((s) => s.related_case_ids.includes(c.id))
  const caseHearings = (snapshot.hearings ?? []).filter((h) => h.case_id === c.id)

  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Complaints', to: '/complaints' },
          { label: `CASE #${c.case_id}` },
        ]}
      />
      <ActionNotice message={notice} onDismiss={() => setNotice(null)} />

      {c.pending_transfer_bureau_id ? (
        <div className="rounded-[3px] border-2 border-[#f59e0b] bg-[#fffbeb] p-3.5 text-[13px] flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="text-[#92400e]">
            <p className="font-bold text-[14px]">⚠️ Case Transfer Requested</p>
            <p className="text-[12px] mt-0.5">
              This case file has been requested for transfer to{' '}
              <strong>{snapshot.bureaus.find((b) => b.id === c.pending_transfer_bureau_id)?.name} ({snapshot.bureaus.find((b) => b.id === c.pending_transfer_bureau_id)?.code})</strong>.
            </p>
          </div>
          {profile.bureau_id === c.pending_transfer_bureau_id || profile.role === 'SUPER_ADMIN' ? (
            <Button
              onClick={() => {
                acceptTransfer(c.id, profile)
                setNotice('File transfer accepted! Case is now under your Bureau authority.')
              }}
            >
              Accept Bureau Transfer
            </Button>
          ) : (
            <span className="text-[12px] font-semibold text-[#b45309] bg-white px-2.5 py-1 rounded border border-[#fde68a]">
              Awaiting Target Bureau Acceptance
            </span>
          )}
        </div>
      ) : null}
      <div className="rounded-sm border border-line bg-white p-5 app-shadow">
        <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">Case file</p>
        <h1 className="font-display text-[30px] text-navy">CASE #{c.case_id}</h1>
        <Link to={`/institutions/${inst.id}`} className="text-[15px] font-medium text-brand">
          {inst.institution_name}
        </Link>
        <p className="text-[13px] text-muted">
          {inst.aicte_permanent_id} · {inst.state} · {inst.region}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <StatusBadge status={c.status} />
          <PriorityBadge priority={c.priority} />
          <SlaBadge state={slaState(c)} />
          {c.confidential_identity ? (
            <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#ddd6fe] bg-[#faf5ff] px-2 py-0.5 text-[11px] font-bold text-[#5b21b6] uppercase">
              🛡 Whistleblower Identity Shielded
            </span>
          ) : null}
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-4 text-[13px]">
          <div>
            <dt className="text-muted">Bureau</dt>
            <dd className="font-semibold">{bureau.code} — {bureau.name}</dd>
          </div>
          <div>
            <dt className="text-muted">Assigned officer</dt>
            <dd className="font-semibold">{officer?.full_name ?? 'Unassigned'}</dd>
          </div>
          <div>
            <dt className="text-muted">Last action</dt>
            <dd>{last ? last.action_description : '—'}</dd>
          </div>
          <div>
            <dt className="text-muted">Deadline</dt>
            <dd>{formatDate(c.expected_disposal_date)}</dd>
          </div>
        </dl>
        <p className="mt-3 rounded-sm bg-soft px-3 py-2 text-[13px]">
          <strong>Next action:</strong> {insights.recommended}{' '}
          <span className="text-muted">AI-assisted suggestion — officer decision required: {insights.next}</span>
        </p>
      </div>

      {insights.relatedCount > 0 ? (
        <div className="rounded-sm border border-warning/40 bg-[#fff7ed] p-4">
          <p className="font-display text-[18px] text-navy">Potential cross-bureau overlap</p>
          <p className="mt-1 text-[14px]">
            Related cases: {insights.relatedCount} · Highest similarity: {insights.highest}% · Potential overlap:{' '}
            {insights.highest >= 85 ? 'HIGH' : insights.highest >= 70 ? 'MEDIUM' : 'LOW'}
          </p>
          <ul className="mt-2 space-y-2 text-[13px]">
            {insights.relatedCases.slice(0, 4).map(({ link, other }) => (
              <li key={link.id} className="rounded-sm border border-line bg-white p-3">
                <p className="font-semibold">
                  {c.case_id} ({bureau.code}) ↔ {other.case_id} ({snapshot.bureaus.find((b) => b.id === other.bureau_id)?.code}) · {link.similarity_score}%
                </p>
                <p className="text-muted">Why this case was flagged</p>
                <ul className="mt-1 list-disc pl-5">
                  {link.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <p className="mt-1 text-[12px] text-muted">
                  Institution {Math.round(link.breakdown.institution * 40)}% · Semantic {Math.round(link.breakdown.semantic * 35)}% · Category{' '}
                  {Math.round(link.breakdown.category * 15)}% · Temporal {Math.round(link.breakdown.temporal * 10)}% · Total {link.similarity_score}% (configurable prototype weights)
                </p>
                <p className="mt-1">Final decision: AICTE Officer. Human verification required.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Link to={`/complaints/${other.id}`} className="text-brand font-semibold">View related case</Link>
                  {roleCan(profile.role, 'transfer') || profile.role === 'SUPER_ADMIN' ? (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          linkCases(c.id, other.id, profile)
                          setNotice(`Cases ${c.case_id} and ${other.case_id} have been officially linked.`)
                        }}
                      >
                        Link cases
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          markUnrelated(link.id, profile)
                          setNotice(`Link between ${c.case_id} and ${other.case_id} dismissed as unrelated.`)
                        }}
                      >
                        Mark as unrelated
                      </Button>
                      <Button
                        onClick={() => {
                          requestCoordination(link.id, profile)
                          setNotice(`Cross-Bureau coordination request dispatched for ${c.case_id} ↔ ${other.case_id}.`)
                        }}
                      >
                        Request coordination
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {suspicious ? (
        <div className="rounded-sm border border-danger/30 bg-[#fff1f2] p-4 text-[14px]">
          <p className="font-display text-[18px] text-navy">Suspicious submission pattern</p>
          <p>Institution: {inst.institution_name}</p>
          <p>Related submissions: {suspicious.related_case_ids.length}</p>
          <p>Average text similarity: {suspicious.average_similarity}%</p>
          <p>Submission window: {suspicious.submission_window_minutes} minutes</p>
          <p>Pattern: Multiple closely timed submissions</p>
          <p className="mt-2 font-semibold">Action: Human verification required. The system does not reject these complaints automatically.</p>
        </div>
      ) : null}

      {/* AI Case Intelligence Panel */}
      <AiCasePanel
        complaint={c}
        institution={inst}
        bureau={bureau}
        relatedCasesCount={insights.relatedCount}
        onApplyNoticeDraft={(draft) => {
          setAiNoticeDraft(draft)
          setNoticeModalOpen(true)
        }}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Complaint summary" className="xl:col-span-2">
          <dl className="grid gap-2 text-[14px] sm:grid-cols-2">
            <div><dt className="text-muted">Category</dt><dd>{c.complaint_category}</dd></div>
            <div><dt className="text-muted">Source</dt><dd>{c.source}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted">Subject</dt><dd>{c.subject}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted">Description</dt><dd>{c.description}</dd></div>
            <div><dt className="text-muted">Received</dt><dd>{formatDateTime(c.received_date)}</dd></div>
            <div><dt className="text-muted">Complainant type</dt><dd>{c.complainant_type}</dd></div>
          </dl>
        </Card>
        <Card title="Verification">
          <ul className="space-y-2 text-[14px]">
            <li>Complainant mobile: {c.mobile_verified ? 'Verified' : 'Pending'}</li>
            <li>Evidence: {c.documents_received ? 'Documents received' : 'Pending'}</li>
            <li>Institution response: {c.institution_response_received ? 'Received' : 'Pending'}</li>
            <li>Verification status: {c.verification_status.replaceAll('_', ' ')}</li>
          </ul>
          {canWrite ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  updateVerification(c.id, { mobile_verified: true, verification_status: 'UNDER_REVIEW' }, profile)
                  setNotice('Complainant mobile number verified. Status updated to UNDER REVIEW.')
                }}
              >
                Mark Mobile Verified
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  updateVerification(c.id, { verification_status: 'VERIFIED' }, profile)
                  setNotice('Case file marked as officially VERIFIED.')
                }}
              >
                Mark Verified
              </Button>
            </div>
          ) : null}
        </Card>
      </div>

      <Card title="AI-assisted case analysis">
        <p className="text-[14px]">{insights.summary}</p>
        <p className="mt-2 text-[13px] text-muted">
          Suggested category: {insights.suggestedCategory.category} ({Math.round(insights.suggestedCategory.confidence * 100)}% lexical confidence).
        </p>
        <p className="mt-2 text-[13px] font-medium">AI-assisted suggestion — officer decision required.</p>
      </Card>

      <Card title="Official Bureau Actions & Case Workflow">
        {canWrite ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold text-[#003366] uppercase tracking-wide">
                Case Disposition Status (Click to transition)
              </span>
              <div className="flex flex-wrap gap-2">
                {CASE_STATUSES.map((s) => {
                  const isCurrent = c.status === s
                  return (
                    <Button
                      key={s}
                      variant={isCurrent ? 'primary' : 'secondary'}
                      disabled={isCurrent}
                      onClick={() =>
                        setConfirm({
                          title: `Move to ${s.replaceAll('_', ' ')}`,
                          body: `Update ${c.case_id} from ${c.status.replaceAll('_', ' ')} to ${s.replaceAll('_', ' ')}? This status change will be logged in the permanent audit trail.`,
                          run: () => {
                            updateCaseStatus(c.id, s as CaseStatus, profile, `Status updated to ${s}`)
                            setNotice(`Case status successfully changed to ${s.replaceAll('_', ' ')}.`)
                          },
                        })
                      }
                      className={isCurrent ? 'bg-[#003366] text-white opacity-100 font-bold' : ''}
                    >
                      {isCurrent ? `✓ ${s.replaceAll('_', ' ')} (Current)` : s.replaceAll('_', ' ')}
                    </Button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3 space-y-2">
              <Field label="Record Official Case Diary Remark / Noting">
                <textarea
                  className={inputClass}
                  rows={2}
                  placeholder="Enter official officer noting or remarks regarding this grievance file..."
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                />
              </Field>
              <Button
                disabled={!remark.trim()}
                onClick={() => {
                  if (remark.trim()) {
                    addCaseRemark(c.id, remark.trim(), profile)
                    setRemark('')
                    setNotice('Official remark successfully appended to the case file timeline.')
                  }
                }}
              >
                Record Remark
              </Button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3">
                <Field label="Request Additional Evidence / Clarification">
                  <input className={inputClass} value={infoText} onChange={(e) => setInfoText(e.target.value)} />
                </Field>
                <Button
                  className="mt-2.5"
                  variant="secondary"
                  onClick={() => {
                    requestInformation(c.id, infoText, profile)
                    setNotice('Official request for additional evidence dispatched to complainant.')
                  }}
                >
                  Request Evidence
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-2 rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3">
                <span className="block text-[11px] font-bold text-[#003366] uppercase tracking-wide">
                  Institution Notice & Review
                </span>
                <div className="flex flex-col gap-2">
                  <Button
                    variant="primary"
                    className="bg-[#003366] text-white flex items-center justify-center gap-1.5 font-bold shadow-xs hover:bg-[#002244]"
                    onClick={() => setNoticeModalOpen(true)}
                  >
                    <span>📜 Draft Official Notice / Show Cause</span>
                  </Button>
                  <Button
                    variant="secondary"
                    className="border-[#003366] text-[#003366] flex items-center justify-center gap-1.5 font-bold"
                    onClick={() => {
                      setEditingHearing(null)
                      setShcModalOpen(true)
                    }}
                  >
                    <Gavel size={14} />
                    <span>Schedule SHC Hearing</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      requestInstitutionResponse(c.id, 'Institution is requested to furnish comments with supporting records within 7 days.', profile)
                      setNotice('Formal notice dispatched to institution. Status updated to Pending Institution Response.')
                    }}
                  >
                    Send Quick Clarification Demand
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      recordInstitutionResponse(c.id, 'Institution response placed on record (verification pending).', profile)
                      setNotice('Institution written response successfully placed on case record.')
                    }}
                  >
                    Record Institution Response
                  </Button>
                  <Button
                    variant="secondary"
                    className="border-[#b45309] text-[#b45309] hover:bg-[#fff7ed]"
                    onClick={() => {
                      escalateCase(c.id, 'Escalated for senior review.', profile)
                      setNotice('Case successfully escalated to Senior Management review queue.')
                    }}
                  >
                    Escalate to Senior Management
                  </Button>
                </div>
              </div>
            </div>

            {roleCan(profile.role, 'assign') || profile.role === 'SUPER_ADMIN' ? (
              <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3 flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[200px]">
                  <Field label="Assign Official Case Officer">
                    <select
                      className={inputClass}
                      value={assignTo || c.assigned_officer_id || ''}
                      onChange={(e) => setAssignTo(e.target.value)}
                    >
                      <option value="">-- Select Officer to Assign / Delegate --</option>
                      {snapshot.bureaus.map((b) => {
                        const bOfficers = officers.filter((o) => o.bureau_id === b.id)
                        if (bOfficers.length === 0) return null
                        return (
                          <optgroup key={b.id} label={`${b.name} (${b.code})`}>
                            {bOfficers.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.full_name} — {o.designation}
                              </option>
                            ))}
                          </optgroup>
                        )
                      })}
                    </select>
                  </Field>
                </div>
                <Button
                  disabled={!assignTo}
                  onClick={() => {
                    assignOfficer(c.id, assignTo, profile)
                    const assigned = officers.find((o) => o.id === assignTo)
                    setNotice(`Case file successfully assigned to ${assigned?.full_name ?? 'Officer'}.`)
                  }}
                >
                  Assign Officer
                </Button>
              </div>
            ) : null}

            {roleCan(profile.role, 'transfer') || profile.role === 'SUPER_ADMIN' ? (() => {
              const targetBureaus = snapshot.bureaus.filter((b) => b.id !== c.bureau_id)
              const effectiveTransferTo = targetBureaus.some((b) => b.id === transferTo)
                ? transferTo
                : (targetBureaus[0]?.id ?? '')
              return (
              <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3 flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[200px]">
                  <Field label="Cross-Bureau File Transfer">
                    <select className={inputClass} value={effectiveTransferTo} onChange={(e) => setTransferTo(e.target.value)}>
                      {targetBureaus.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.code} — {b.name}
                          </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Button
                  variant="secondary"
                  disabled={!effectiveTransferTo}
                  onClick={() => {
                    const targetBureau = snapshot.bureaus.find((b) => b.id === effectiveTransferTo)
                    requestTransfer(c.id, effectiveTransferTo, `Transfer requested to ${targetBureau?.code}`, profile)
                    setNotice(`Transfer request submitted to ${targetBureau?.code} Bureau.`)
                  }}
                >
                  Request Bureau Transfer
                </Button>
                {c.pending_transfer_bureau_id && (profile.bureau_id === c.pending_transfer_bureau_id || profile.role === 'SUPER_ADMIN') ? (
                  <Button
                    onClick={() => {
                      acceptTransfer(c.id, profile)
                      setNotice('File transfer accepted! Case is now under your Bureau authority.')
                    }}
                  >
                    Accept Transfer
                  </Button>
                ) : null}
              </div>
              )
            })() : null}

            <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3">
              <label className="block text-[11px] font-bold text-[#003366] uppercase tracking-wide mb-1">
                Upload Official Supporting Document (PDF / Image / Word, max 8 MB)
              </label>
              <input
                type="file"
                className="text-[13px] text-[#475569] file:mr-3 file:py-1 file:px-3 file:rounded-[3px] file:border file:border-[#003366] file:text-[12px] file:font-bold file:bg-[#003366] file:text-white file:cursor-pointer hover:file:bg-[#002244]"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setUploadError(null)
                  try {
                    await uploadDocument(c.id, file, profile)
                    setNotice(`Document "${file.name}" uploaded and appended to case record.`)
                  } catch (err) {
                    setUploadError(err instanceof Error ? err.message : 'Upload failed')
                  }
                }}
              />
              {uploadError ? <p className="mt-1 text-[13px] text-danger font-semibold">{uploadError}</p> : null}
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-muted">Your role has read access to this file.</p>
        )}
      </Card>

      {/* Standing Hearing Committee (SHC) Docket */}
      <Card
        title={`Standing Hearing Committee (SHC) Docket (${caseHearings.length})`}
        actions={
          canWrite ? (
            <Button
              variant="secondary"
              onClick={() => {
                setEditingHearing(null)
                setShcModalOpen(true)
              }}
              className="flex items-center gap-1.5 text-[12px]"
            >
              <Calendar size={13} />
              <span>Schedule SHC Sitting</span>
            </Button>
          ) : null
        }
      >
        {caseHearings.length === 0 ? (
          <EmptyState
            title="No SHC hearings scheduled yet"
            body="Schedule a Standing Hearing Committee (SHC) sitting to convene cross-bureau panel members, track attendance, and record statutory proceedings."
          />
        ) : (
          <div className="space-y-3">
            {caseHearings.map((h) => {
              const statusColors: Record<string, string> = {
                SCHEDULED: 'bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]',
                IN_SESSION: 'bg-[#fef3c7] text-[#b45309] border-[#fde68a]',
                CONCLUDED: 'bg-[#dcfce7] text-[#15803d] border-[#bbf7d0]',
                ADJOURNED: 'bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]',
              }
              return (
                <div
                  key={h.id}
                  className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[13px] text-[#003366]">
                        {h.hearing_ref}
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${statusColors[h.status] ?? ''}`}>
                        {h.status.replaceAll('_', ' ')}
                      </span>
                      <span className="text-[12px] font-semibold text-[#334155]">
                        {h.hearing_date} · {h.hearing_time} IST ({h.mode.replaceAll('_', ' ')})
                      </span>
                    </div>
                    {canWrite ? (
                      <Button
                        variant={h.status === 'CONCLUDED' ? 'secondary' : 'primary'}
                        onClick={() => {
                          setEditingHearing(h)
                          setShcModalOpen(true)
                        }}
                        className="text-[12px] flex items-center gap-1.5"
                      >
                        <Gavel size={13} />
                        <span>
                          {h.status === 'CONCLUDED' ? 'View / Print Proceedings Order' : 'Conduct Hearing & Record Minutes'}
                        </span>
                      </Button>
                    ) : null}
                  </div>

                  {h.vc_link ? (
                    <p className="text-[12px] text-[#1e40af] flex items-center gap-1.5 font-mono">
                      <Video size={13} />
                      <span>Room / Link: {h.vc_link}</span>
                    </p>
                  ) : null}

                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="font-bold text-[#64748b] self-center mr-1">SHC Panel:</span>
                    {h.panel_member_ids.map((pid) => {
                      const member = snapshot.profiles.find((p) => p.id === pid)
                      const bCode = snapshot.bureaus.find((b) => b.id === member?.bureau_id)?.code ?? 'HQ'
                      return (
                        <span
                          key={pid}
                          className="bg-white border border-[#cbd5e1] text-[#003366] font-semibold px-2 py-0.5 rounded"
                        >
                          {member?.full_name ?? pid} ({bCode})
                        </span>
                      )
                    })}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 text-[12px] bg-white border border-[#e2e8f0] rounded-[3px] p-2.5">
                    <div>
                      <span className="text-[#64748b]">Complainant Attendance:</span>{' '}
                      <strong className="text-[#003366]">{h.complainant_attendance}</strong>
                    </div>
                    <div>
                      <span className="text-[#64748b]">Institution Rep ({h.institution_rep_name}):</span>{' '}
                      <strong className="text-[#003366]">{h.institution_attendance}</strong>
                    </div>
                  </div>

                  {h.minutes_of_hearing ? (
                    <div className="rounded-[3px] border border-[#e2e8f0] bg-white p-3 text-[12px]">
                      <p className="font-bold text-[#003366] uppercase text-[10px] tracking-wider mb-1">
                        Minutes of Hearing
                      </p>
                      <p className="whitespace-pre-line text-[#334155]">{h.minutes_of_hearing}</p>
                    </div>
                  ) : null}

                  {h.recommended_order ? (
                    <div className="rounded-[3px] border border-[#fde68a] bg-[#fffbeb] p-3 text-[12px]">
                      <p className="font-bold text-[#92400e]">
                        Recommended Order: {SHC_ORDER_LABELS[h.recommended_order] ?? h.recommended_order}
                      </p>
                      {h.order_summary ? <p className="mt-1 text-[#78350f]">{h.order_summary}</p> : null}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Action timeline">
          <ol className="space-y-3">
            {actions.map((a) => (
              <li key={a.id} className="border-l-2 border-soft pl-3 text-[13px]">
                <p className="text-muted">{formatDateTime(a.created_at)}</p>
                <p className="font-medium text-navy">{a.action_description}</p>
                <p className="text-muted">
                  {snapshot.profiles.find((p) => p.id === a.performed_by)?.full_name ?? 'System'} · {snapshot.bureaus.find((b) => b.id === (a.from_bureau_id ?? c.bureau_id))?.code} · {a.action_type}
                </p>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Documents">
          {docs.length === 0 ? (
            <EmptyState title="No documents yet" body="Upload evidence, notices or replies to place them on the case file." />
          ) : (
            <ul className="space-y-2 text-[13px]">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between border-b border-line py-2">
                  <span>
                    {d.document_name}
                    <span className="block text-muted">{d.storage_path}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" onClick={() => setViewingDoc(d)}>
                      View
                    </Button>
                    {d.data_url ? (
                      <a className="text-brand font-semibold text-[13px]" href={d.data_url} download={d.document_name}>
                        Download
                      </a>
                    ) : (
                      <span className="text-muted text-[12px]">On record</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmationDialog
        open={!!confirm}
        title={confirm?.title ?? ''}
        body={confirm?.body ?? ''}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.run()
          setConfirm(null)
        }}
      />

      <DocumentViewerModal
        open={!!viewingDoc}
        documentName={viewingDoc?.document_name ?? ''}
        dataUrl={viewingDoc?.data_url}
        storagePath={viewingDoc?.storage_path}
        onClose={() => setViewingDoc(null)}
      />

      <OfficialNoticeModal
        key={aiNoticeDraft ? `ai-${aiNoticeDraft.subject}` : 'default'}
        isOpen={noticeModalOpen}
        onClose={() => setNoticeModalOpen(false)}
        caseData={c}
        institution={inst}
        bureau={bureau}
        officer={profile}
        initialDraft={aiNoticeDraft}
        onNoticeIssued={(noticeType, noticeNumber, subject, days) => {
          issueOfficialNotice(c.id, noticeType, noticeNumber, subject, days, profile)
          setNotice(`Official ${noticeType} [${noticeNumber}] successfully issued. Mandate set to ${days} days.`)
        }}
      />

      <ShcHearingStudioModal
        key={editingHearing?.id ?? `new-shc-${c.id}`}
        isOpen={shcModalOpen}
        onClose={() => {
          setShcModalOpen(false)
          setEditingHearing(null)
        }}
        caseData={c}
        institution={inst}
        bureau={bureau}
        officer={profile}
        profiles={snapshot.profiles}
        bureaus={snapshot.bureaus}
        editingHearing={editingHearing}
        onSaved={(msg) => setNotice(msg)}
      />
    </div>
  )
}
