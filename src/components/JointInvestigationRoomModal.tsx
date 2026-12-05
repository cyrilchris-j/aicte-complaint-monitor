import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderLock,
  Gavel,
  Layers,
  MessageSquare,
  Printer,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import {
  Button,
  ConfirmationDialog,
  DocumentViewerModal,
  Field,
  PriorityBadge,
  StatusBadge,
  VerifyBadge,
  inputClass,
} from './ui'
import { attachJointEvidence, executeJointDisposal } from '../demo/store'
import { formatDate, formatDateTime } from '../lib/utils'
import type {
  Bureau,
  CaseAction,
  CaseDocument,
  CaseLink,
  ComplaintCase,
  Institution,
  Profile,
  ShcHearing,
} from '../types'

export interface CoordNote {
  sender: string
  time: string
  text: string
}

interface JointInvestigationRoomModalProps {
  link: CaseLink
  caseA: ComplaintCase
  caseB: ComplaintCase
  institution?: Institution
  bureauA?: Bureau
  bureauB?: Bureau
  bureaus: Bureau[]
  actions: CaseAction[]
  documents: CaseDocument[]
  hearings: ShcHearing[]
  profiles: Profile[]
  actor: Profile
  notes: CoordNote[]
  onAddNote: (linkId: string, note: CoordNote) => void
  onEvidenceUploaded: (message: string) => void
  onJointDisposed: (orderRef: string, outcome: string) => void
  onClose: () => void
}

type RoomTab = 'timeline' | 'evidence' | 'disposal'
type JointOutcome = 'DISPOSED' | 'RESOLVED' | 'CLOSED' | 'ESCALATED'

interface UnifiedTimelineEntry {
  id: string
  caseId: string
  caseRef: string
  bureauCode: string
  bureauName: string
  side: 'A' | 'B'
  actionType: string
  description: string
  actorName: string
  actorDesignation: string
  timestamp: string
  isJointOrShc: boolean
}

const OUTCOME_OPTIONS: Array<{
  value: JointOutcome
  label: string
  subtitle: string
}> = [
  {
    value: 'DISPOSED',
    label: 'Joint Final Disposal',
    subtitle: 'Closes both cases under one speaking order',
  },
  {
    value: 'RESOLVED',
    label: 'Joint Redressal / Resolved',
    subtitle: 'Complainant relief verified across bureaus',
  },
  {
    value: 'CLOSED',
    label: 'Merged & Closed',
    subtitle: 'Duplicate or consolidated without further action',
  },
  {
    value: 'ESCALATED',
    label: 'Joint Senior Escalation',
    subtitle: 'Elevates both cases to Senior Management / Apex',
  },
]

function bureauPillClasses(code: string): string {
  switch (code) {
    case 'RB':
      return 'bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]'
    case 'PGRC':
      return 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]'
    case 'RO':
      return 'bg-[#ecfeff] text-[#0e7490] border-[#a5f3fc]'
    default:
      return 'bg-[#f0fdf4] text-[#15803d] border-[#bbf7d0]'
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function JointInvestigationRoomModal({
  link,
  caseA,
  caseB,
  institution,
  bureauA,
  bureauB,
  bureaus,
  actions,
  documents,
  hearings,
  profiles,
  actor,
  notes,
  onAddNote,
  onEvidenceUploaded,
  onJointDisposed,
  onClose,
}: JointInvestigationRoomModalProps) {
  const [activeTab, setActiveTab] = useState<RoomTab>('timeline')
  const [timelineFilter, setTimelineFilter] = useState<'ALL' | 'A' | 'B' | 'HIGHLIGHTS'>('ALL')
  const [sortOrder, setSortOrder] = useState<'DESC' | 'ASC'>('DESC')

  const [viewingDoc, setViewingDoc] = useState<CaseDocument | null>(null)
  const [uploadingEvidence, setUploadingEvidence] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [roomFeedback, setRoomFeedback] = useState<string | null>(null)

  const [noteInput, setNoteInput] = useState('')
  const [outcomeStatus, setOutcomeStatus] = useState<JointOutcome>(
    link.joint_disposal_outcome === 'RESOLVED' ||
      link.joint_disposal_outcome === 'CLOSED' ||
      link.joint_disposal_outcome === 'ESCALATED'
      ? link.joint_disposal_outcome
      : 'DISPOSED',
  )
  const [leadBureauId, setLeadBureauId] = useState<string>(
    link.joint_lead_bureau_id ?? bureauA?.id ?? bureauB?.id ?? actor.bureau_id ?? bureaus[0]?.id ?? '',
  )
  const [orderSummary, setOrderSummary] = useState<string>(
    link.joint_disposal_summary ?? '',
  )
  const [confirmOpen, setConfirmOpen] = useState(false)

  const profileMap = useMemo(() => {
    const map = new Map<string, Profile>()
    for (const p of profiles) map.set(p.id, p)
    return map
  }, [profiles])

  const bureauCodeA = bureauA?.code ?? 'BUREAU A'
  const bureauCodeB = bureauB?.code ?? 'BUREAU B'
  const officerA = caseA.assigned_officer_id ? profileMap.get(caseA.assigned_officer_id) : undefined
  const officerB = caseB.assigned_officer_id ? profileMap.get(caseB.assigned_officer_id) : undefined

  const unifiedTimeline = useMemo<UnifiedTimelineEntry[]>(() => {
    const actionEntries: UnifiedTimelineEntry[] = []

    for (const act of actions) {
      if (act.case_id !== caseA.id && act.case_id !== caseB.id) continue
      const isA = act.case_id === caseA.id
      const performer = profileMap.get(act.performed_by)
      const bCode = isA ? bureauCodeA : bureauCodeB
      const bName = isA ? (bureauA?.name ?? bCode) : (bureauB?.name ?? bCode)
      const upperType = act.action_type.toUpperCase()
      const isHighlight =
        upperType.includes('JOINT') ||
        upperType.includes('NOTICE') ||
        upperType.includes('DISPOS') ||
        upperType.includes('ESCALAT') ||
        upperType.includes('SHC')

      actionEntries.push({
        id: act.id,
        caseId: act.case_id,
        caseRef: isA ? caseA.case_id : caseB.case_id,
        bureauCode: bCode,
        bureauName: bName,
        side: isA ? 'A' : 'B',
        actionType: act.action_type,
        description: act.action_description,
        actorName: performer?.full_name ?? 'AICTE Official',
        actorDesignation: performer?.designation ?? bCode,
        timestamp: act.created_at,
        isJointOrShc: isHighlight,
      })
    }

    for (const h of hearings) {
      if (h.case_id !== caseA.id && h.case_id !== caseB.id) continue
      const isA = h.case_id === caseA.id
      const convener = profileMap.get(h.created_by)
      const bCode = isA ? bureauCodeA : bureauCodeB
      const bName = isA ? (bureauA?.name ?? bCode) : (bureauB?.name ?? bCode)

      actionEntries.push({
        id: `hearing-${h.id}`,
        caseId: h.case_id,
        caseRef: isA ? caseA.case_id : caseB.case_id,
        bureauCode: bCode,
        bureauName: bName,
        side: isA ? 'A' : 'B',
        actionType: `SHC_HEARING (${h.status})`,
        description: `${h.hearing_ref} scheduled on ${h.hearing_date} at ${h.hearing_time} IST (${h.mode.replaceAll('_', ' ')}) · Order: ${h.recommended_order}`,
        actorName: convener?.full_name ?? 'Standing Hearing Committee',
        actorDesignation: convener?.designation ?? 'SHC Panel',
        timestamp: h.updated_at || h.created_at,
        isJointOrShc: true,
      })
    }

    const filtered = actionEntries.filter((entry) => {
      if (timelineFilter === 'A') return entry.side === 'A'
      if (timelineFilter === 'B') return entry.side === 'B'
      if (timelineFilter === 'HIGHLIGHTS') return entry.isJointOrShc
      return true
    })

    return filtered.sort((x, y) => {
      const diff = new Date(x.timestamp).getTime() - new Date(y.timestamp).getTime()
      return sortOrder === 'ASC' ? diff : -diff
    })
  }, [actions, hearings, caseA.id, caseA.case_id, caseB.id, caseB.case_id, bureauA?.name, bureauB?.name, bureauCodeA, bureauCodeB, profileMap, timelineFilter, sortOrder])

  const combinedDocuments = useMemo(() => {
    return documents
      .filter((d) => d.case_id === caseA.id || d.case_id === caseB.id)
      .map((d) => {
        const isA = d.case_id === caseA.id
        return {
          doc: d,
          side: (isA ? 'A' : 'B') as 'A' | 'B',
          caseRef: isA ? caseA.case_id : caseB.case_id,
          bureauCode: isA ? bureauCodeA : bureauCodeB,
          uploader: profileMap.get(d.uploaded_by)?.full_name ?? 'AICTE Official',
          isJointEvidence: d.storage_path.startsWith('joint-evidence/'),
        }
      })
      .sort((x, y) => new Date(y.doc.uploaded_at).getTime() - new Date(x.doc.uploaded_at).getTime())
  }, [documents, caseA.id, caseA.case_id, caseB.id, caseB.case_id, bureauCodeA, bureauCodeB, profileMap])

  const leadBureauOptions = useMemo(() => {
    const preferred = [bureauA, bureauB].filter((b): b is Bureau => Boolean(b))
    const remaining = bureaus.filter((b) => b.id !== bureauA?.id && b.id !== bureauB?.id)
    return [...preferred, ...remaining]
  }, [bureauA, bureauB, bureaus])

  const evidenceCounts = useMemo(() => {
    let caseACount = 0
    let caseBCount = 0
    let verifiedCount = 0
    let jointCount = 0
    for (const item of combinedDocuments) {
      if (item.side === 'A') caseACount += 1
      else caseBCount += 1
      if (item.doc.verification_status === 'VERIFIED') verifiedCount += 1
      if (item.isJointEvidence) jointCount += 1
    }
    return {
      total: combinedDocuments.length,
      caseACount,
      caseBCount,
      verifiedCount,
      jointCount,
    }
  }, [combinedDocuments])

  async function handleJointEvidenceUpload(file: File | undefined) {
    if (!file) return
    setUploadError(null)
    setUploadingEvidence(true)
    try {
      await attachJointEvidence(link.id, file, actor)
      const msg = `✓ Shared evidence "${file.name}" attached to both ${caseA.case_id} and ${caseB.case_id}.`
      setRoomFeedback(msg)
      onEvidenceUploaded(msg)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to attach joint evidence.')
    } finally {
      setUploadingEvidence(false)
    }
  }

  function handleSendRoomNote() {
    const trimmed = noteInput.trim()
    if (!trimmed) return
    const nowLabel = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
    onAddNote(link.id, {
      sender: `${actor.full_name} (${actor.designation})`,
      time: nowLabel,
      text: trimmed,
    })
    setNoteInput('')
  }

  function fillJointOrderTemplate() {
    const instLabel = institution
      ? `${institution.institution_name} (Permanent ID: ${institution.aicte_permanent_id})`
      : caseA.institution_id
    const leadLabel =
      bureaus.find((b) => b.id === leadBureauId)?.name ?? bureauA?.name ?? 'Coordinating Bureau'

    const templateByOutcome: Record<JointOutcome, string> = {
      DISPOSED: `Having examined linked grievances ${caseA.case_id} (${bureauCodeA}) and ${caseB.case_id} (${bureauCodeB}) concerning ${instLabel}, alongside shared documentary evidence and bilateral bureau deliberations coordinated by ${leadLabel}, the Joint Committee holds that both matters arise from the same transactional cause. Institutional remedial compliance has been recorded on file. Both linked cases are hereby jointly DISPOSED in consolidated proceedings without further duplication of enforcement action.`,
      RESOLVED: `Upon joint scrutiny by ${bureauCodeA} and ${bureauCodeB} for ${instLabel}, grievance relief/fee rectification verified across ${caseA.case_id} and ${caseB.case_id}. Both complainants' core claims stand addressed. Cases are jointly marked RESOLVED with compliance monitoring entry logged to Institutional Risk Index.`,
      CLOSED: `Consequent to de-duplication review across ${bureauCodeA} (${caseA.case_id}) and ${bureauCodeB} (${caseB.case_id}) involving ${instLabel}, both files are consolidated into one verified regulatory dossier and jointly CLOSED to avoid parallel adjudication.`,
      ESCALATED: `Given recurring cross-bureau severity concerning ${instLabel} across ${caseA.case_id} (${bureauCodeA}) and ${caseB.case_id} (${bureauCodeB}), the Joint Investigation Room recommends immediate statutory escalation to Senior Management & Approval/Regulation Apex Panel for consolidated Standing Hearing / coercive action.`,
    }
    setOrderSummary(templateByOutcome[outcomeStatus])
  }

  function handlePrintJointOrder() {
    const printWin = window.open('', '_blank', 'width=900,height=780')
    if (!printWin) return

    const leadName = bureaus.find((b) => b.id === leadBureauId)?.name ?? bureauA?.name ?? 'AICTE Headquarters'
    const orderRefDisplay = link.joint_order_ref ?? `DRAFT/AICTE/JOINT/${new Date().getFullYear()}`
    const issuedDate = link.joint_disposed_at
      ? formatDateTime(link.joint_disposed_at)
      : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
    const summaryText =
      orderSummary.trim() || link.joint_disposal_summary || 'Pending finalized speaking order text.'

    const docHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Joint Cross-Bureau Speaking Order — ${escapeHtml(caseA.case_id)} &amp; ${escapeHtml(caseB.case_id)}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; padding: 36px; line-height: 1.55; max-width: 820px; margin: 0 auto; }
    .hdr { text-align: center; border-bottom: 3px solid #003366; padding-bottom: 14px; margin-bottom: 18px; }
    .gov { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; }
    .title { font-size: 19px; font-weight: 800; color: #003366; margin: 4px 0; }
    .sub { font-size: 13px; font-weight: 600; color: #9a3412; }
    .meta { display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; margin-bottom: 16px; }
    .banner { background: #003366; color: #fff; text-align: center; padding: 8px; font-size: 13px; font-weight: 700; letter-spacing: 0.05em; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
    td, th { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; color: #003366; font-weight: 700; }
    .box { border: 1px solid #cbd5e1; background: #f8fafc; padding: 14px; font-size: 13px; white-space: pre-wrap; margin-bottom: 18px; }
    .sig { display: flex; justify-content: space-between; margin-top: 38px; font-size: 12px; }
    .ftr { margin-top: 28px; border-top: 1px solid #e2e8f0; padding-top: 8px; font-size: 10px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="hdr">
    <div class="gov">Government of India · Ministry of Education</div>
    <div class="title">ALL INDIA COUNCIL FOR TECHNICAL EDUCATION</div>
    <div class="sub">Joint Cross-Bureau Investigation Room — Synchronized Speaking Order</div>
  </div>
  <div class="meta">
    <span>Joint Order Ref: ${escapeHtml(orderRefDisplay)}</span>
    <span>Date: ${escapeHtml(issuedDate)}</span>
  </div>
  <div class="banner">SYNCHRONIZED JOINT ORDER · ${escapeHtml(outcomeStatus)}</div>
  <table>
    <tr><th width="28%">Respondent Institution</th><td>${escapeHtml(institution?.institution_name ?? caseA.institution_id)} (${escapeHtml(institution?.aicte_permanent_id ?? 'N/A')})</td></tr>
    <tr><th>Coordinating Lead Bureau</th><td>${escapeHtml(leadName)}</td></tr>
    <tr><th>Similarity / Link Reason</th><td>${link.similarity_score}% Match — ${escapeHtml(link.reason)}</td></tr>
    <tr><th>Joint Evidence Attached</th><td>${evidenceCounts.total} synchronized/linked documents across both case dockets</td></tr>
  </table>
  <table>
    <thead>
      <tr><th>Docket Side</th><th>Case Ref</th><th>Bureau</th><th>Subject</th><th>Current Outcome</th></tr>
    </thead>
    <tbody>
      <tr>
        <td>Primary / Source</td>
        <td><strong>${escapeHtml(caseA.case_id)}</strong></td>
        <td>${escapeHtml(bureauCodeA)} — ${escapeHtml(bureauA?.name ?? '')}</td>
        <td>${escapeHtml(caseA.subject)}</td>
        <td><strong>${escapeHtml(caseA.status)}</strong></td>
      </tr>
      <tr>
        <td>Counterpart / Target</td>
        <td><strong>${escapeHtml(caseB.case_id)}</strong></td>
        <td>${escapeHtml(bureauCodeB)} — ${escapeHtml(bureauB?.name ?? '')}</td>
        <td>${escapeHtml(caseB.subject)}</td>
        <td><strong>${escapeHtml(caseB.status)}</strong></td>
      </tr>
    </tbody>
  </table>
  <strong>OPERATIVE JOINT SPEAKING ORDER &amp; DIRECTIVES:</strong>
  <div class="box">${escapeHtml(summaryText)}</div>
  <div class="sig">
    <div>
      <strong>(${escapeHtml(actor.full_name)})</strong><br/>
      ${escapeHtml(actor.designation)}<br/>
      Joint Investigation Presiding Officer
    </div>
    <div style="text-align:right;">
      <strong>Counter-Endorsed Bureaus</strong><br/>
      ${escapeHtml(bureauCodeA)} &amp; ${escapeHtml(bureauCodeB)}<br/>
      AICTE CaseSync Integrated Command
    </div>
  </div>
  <div class="ftr">
    Immutable SHA-256 Audit Chained Record · Pair: ${escapeHtml(caseA.case_id)} ↔ ${escapeHtml(caseB.case_id)}
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`

    printWin.document.open()
    printWin.document.write(docHtml)
    printWin.document.close()
  }

  function handleConfirmJointDisposal() {
    setConfirmOpen(false)
    const ref = executeJointDisposal({
      linkId: link.id,
      outcomeStatus,
      orderSummary,
      leadBureauId,
      actor,
    })
    if (ref) {
      setRoomFeedback(
        `✓ Synchronized Joint Order ${ref} executed! Both ${caseA.case_id} and ${caseB.case_id} updated to ${outcomeStatus} and logged in SHA-256 audit chain.`,
      )
      onJointDisposed(ref, outcomeStatus)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3 sm:p-5">
        <div className="bg-white border border-[#cbd5e1] rounded-[3px] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-[#003366] text-white px-5 py-3.5 border-b-2 border-[#ff9933] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-[3px] bg-white/15 p-2 text-[#ff9933]">
                <Layers size={18} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-[#ff9933] text-[#002244] text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide">
                    Joint Cross-Bureau Investigation Room
                  </span>
                  <span className="bg-white/15 text-white text-[11px] font-bold px-2 py-0.5 rounded">
                    {link.similarity_score}% Match · {bureauCodeA} ↔ {bureauCodeB}
                  </span>
                  {link.joint_order_ref ? (
                    <span className="bg-[#15803d] text-white text-[11px] font-bold px-2 py-0.5 rounded inline-flex items-center gap-1">
                      <CheckCircle2 size={12} />
                      Joint Order {link.joint_order_ref} ({link.joint_disposal_outcome ?? caseA.status})
                    </span>
                  ) : null}
                </div>
                <h2 className="font-bold text-[15px] mt-1">
                  {institution?.institution_name ?? 'Linked Cross-Bureau Institution'}{' '}
                  <span className="text-white/75 font-mono text-[12px]">
                    ({institution?.aicte_permanent_id ?? caseA.institution_id})
                  </span>
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Joint Investigation Room"
              className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10 transition cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {/* Twin-Case Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 px-5 py-3 bg-[#f8fafc] border-b border-[#e2e8f0]">
            {[
              { c: caseA, bureau: bureauA, code: bureauCodeA, officer: officerA, sideLabel: 'Docket A' },
              { c: caseB, bureau: bureauB, code: bureauCodeB, officer: officerB, sideLabel: 'Docket B' },
            ].map(({ c, bureau, code, officer, sideLabel }) => (
              <div
                key={c.id}
                className="bg-white border border-[#cbd5e1] rounded-[3px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${bureauPillClasses(code)}`}
                    >
                      {code}
                    </span>
                    <span className="text-[10px] font-bold text-[#64748b] uppercase">{sideLabel}</span>
                    <Link
                      to={`/cases/${c.id}`}
                      onClick={onClose}
                      className="text-[#0066cc] hover:underline font-mono font-bold text-[12px] inline-flex items-center gap-1"
                    >
                      <span>{c.case_id}</span>
                      <ExternalLink size={11} />
                    </Link>
                    <StatusBadge status={c.status} />
                    <PriorityBadge priority={c.priority} />
                  </div>
                  <p className="text-[12px] font-semibold text-[#1e293b] truncate" title={c.subject}>
                    {c.subject}
                  </p>
                  <p className="text-[11px] text-[#64748b]">
                    {bureau?.name ?? code} · Officer: <strong>{officer?.full_name ?? 'Unassigned'}</strong>
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Room Navigation Tabs */}
          <div className="px-5 pt-2.5 bg-white border-b border-[#cbd5e1] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('timeline')}
                className={`px-3.5 py-2 text-[12px] font-bold border-b-2 transition cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === 'timeline'
                    ? 'border-[#003366] text-[#003366] bg-[#f8fafc]'
                    : 'border-transparent text-[#64748b] hover:text-[#003366]'
                }`}
              >
                <Clock size={14} />
                <span>Unified Timeline ({unifiedTimeline.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('evidence')}
                className={`px-3.5 py-2 text-[12px] font-bold border-b-2 transition cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === 'evidence'
                    ? 'border-[#003366] text-[#003366] bg-[#f8fafc]'
                    : 'border-transparent text-[#64748b] hover:text-[#003366]'
                }`}
              >
                <FolderLock size={14} />
                <span>Shared Evidence Locker ({evidenceCounts.total})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('disposal')}
                className={`px-3.5 py-2 text-[12px] font-bold border-b-2 transition cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === 'disposal'
                    ? 'border-[#ff9933] text-[#003366] bg-[#fff7ed]'
                    : 'border-transparent text-[#64748b] hover:text-[#003366]'
                }`}
              >
                <Gavel size={14} />
                <span>Joint Thread &amp; Synchronized Disposal ({notes.length})</span>
              </button>
            </div>
            <div className="text-[11px] text-[#64748b] pb-1.5">
              {link.reasons[0] ?? link.reason}
            </div>
          </div>

          {roomFeedback ? (
            <div className="mx-5 mt-3 rounded-[3px] border border-[#86efac] bg-[#f0fdf4] px-3.5 py-2 text-[12px] font-semibold text-[#166534] flex items-center justify-between gap-2">
              <span>{roomFeedback}</span>
              <button
                type="button"
                onClick={() => setRoomFeedback(null)}
                className="text-[#166534] font-bold text-[11px] hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-5 bg-[#f8fafc]">
            {activeTab === 'timeline' ? (
              <div className="space-y-4">
                <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'ALL' as const, label: 'All Combined Events' },
                      { id: 'A' as const, label: `${bureauCodeA} (${caseA.case_id})` },
                      { id: 'B' as const, label: `${bureauCodeB} (${caseB.case_id})` },
                      { id: 'HIGHLIGHTS' as const, label: 'Joint Orders, Notices & SHC' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTimelineFilter(f.id)}
                        className={`px-2.5 py-1 rounded-[3px] text-[11px] font-bold border cursor-pointer transition ${
                          timelineFilter === f.id
                            ? 'bg-[#003366] text-white border-[#003366]'
                            : 'bg-[#f8fafc] text-[#475569] border-[#cbd5e1] hover:bg-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSortOrder((prev) => (prev === 'DESC' ? 'ASC' : 'DESC'))}
                    className="text-[11px] font-bold text-[#003366] bg-[#f0f4f8] border border-[#cbd5e1] px-2.5 py-1 rounded-[3px] hover:bg-[#e2e8f0] cursor-pointer"
                  >
                    Order: {sortOrder === 'DESC' ? 'Newest First ↓' : 'Chronological ↑'}
                  </button>
                </div>

                {unifiedTimeline.length === 0 ? (
                  <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-8 text-center text-[13px] text-[#64748b]">
                    No case actions match the selected timeline filter yet.
                  </div>
                ) : (
                  <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#cbd5e1]">
                    {unifiedTimeline.map((entry) => (
                      <div key={entry.id} className="relative">
                        <span
                          className={`absolute -left-5 top-3.5 h-3.5 w-3.5 rounded-full border-2 border-white shadow-xs ${
                            entry.side === 'A' ? 'bg-[#003366]' : 'bg-[#d97706]'
                          }`}
                        />
                        <div
                          className={`bg-white border rounded-[3px] p-3.5 shadow-xs ${
                            entry.isJointOrShc
                              ? 'border-[#fdba74] ring-1 ring-[#ffedd5]'
                              : 'border-[#cbd5e1]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${bureauPillClasses(entry.bureauCode)}`}
                              >
                                {entry.bureauCode}
                              </span>
                              <span className="font-mono text-[11px] font-bold text-[#003366]">
                                {entry.caseRef}
                              </span>
                              <span className="bg-[#f1f5f9] text-[#334155] border border-[#cbd5e1] text-[10px] font-bold px-2 py-0.5 rounded">
                                {entry.actionType.replaceAll('_', ' ')}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#64748b] font-medium">
                              {formatDateTime(entry.timestamp)}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-[#1e293b] leading-relaxed">
                            {entry.description}
                          </p>
                          <p className="mt-1.5 text-[11px] text-[#64748b]">
                            Logged by <strong className="text-[#334155]">{entry.actorName}</strong> ({entry.actorDesignation})
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {activeTab === 'evidence' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-3">
                    <div className="text-[11px] font-bold text-[#64748b] uppercase">Total Exhibits</div>
                    <div className="text-[20px] font-bold text-[#003366]">{evidenceCounts.total}</div>
                  </div>
                  <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-3">
                    <div className="text-[11px] font-bold text-[#64748b] uppercase">{bureauCodeA} Docket</div>
                    <div className="text-[20px] font-bold text-[#1d4ed8]">{evidenceCounts.caseACount}</div>
                  </div>
                  <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-3">
                    <div className="text-[11px] font-bold text-[#64748b] uppercase">{bureauCodeB} Docket</div>
                    <div className="text-[20px] font-bold text-[#b45309]">{evidenceCounts.caseBCount}</div>
                  </div>
                  <div className="bg-white border border-[#cbd5e1] rounded-[3px] p-3">
                    <div className="text-[11px] font-bold text-[#64748b] uppercase">Joint Synchronized</div>
                    <div className="text-[20px] font-bold text-[#15803d]">{evidenceCounts.jointCount}</div>
                  </div>
                </div>

                {/* Upload Shared Evidence */}
                <div className="bg-white border border-dashed border-[#003366]/40 rounded-[3px] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-[13px] text-[#003366]">
                      Attach Synchronized Joint Evidence to Both Dockets
                    </h4>
                    <p className="text-[11.5px] text-[#64748b]">
                      Uploads a verified copy simultaneously to{' '}
                      <strong className="font-mono">{caseA.case_id}</strong> &amp;{' '}
                      <strong className="font-mono">{caseB.case_id}</strong>, writes timeline actions, and notifies both officers (Max 8 MB).
                    </p>
                    {uploadError ? (
                      <p className="mt-1 text-[11.5px] font-semibold text-[#b91c1c]">{uploadError}</p>
                    ) : null}
                  </div>
                  <label className="inline-flex items-center gap-2 bg-[#003366] hover:bg-[#002244] text-white text-[12px] font-bold px-3.5 py-2 rounded-[3px] cursor-pointer transition shadow-xs">
                    <Upload size={14} />
                    <span>{uploadingEvidence ? 'Attaching...' : 'Upload Joint Evidence'}</span>
                    <input
                      type="file"
                      className="sr-only"
                      disabled={uploadingEvidence}
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.csv,.xlsx,.txt"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        void handleJointEvidenceUpload(file)
                        e.currentTarget.value = ''
                      }}
                    />
                  </label>
                </div>

                {/* Document List */}
                <div className="bg-white border border-[#cbd5e1] rounded-[3px] overflow-hidden">
                  {combinedDocuments.length === 0 ? (
                    <div className="p-8 text-center text-[13px] text-[#64748b]">
                      No documents uploaded on either case docket yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#e2e8f0]">
                      {combinedDocuments.map(({ doc, caseRef, bureauCode, uploader, isJointEvidence }) => (
                        <div
                          key={doc.id}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#f8fafc] transition"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <FileText size={14} className="text-[#003366] shrink-0" />
                              <span className="font-bold text-[13px] text-[#003366] truncate">
                                {doc.document_name}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${bureauPillClasses(bureauCode)}`}
                              >
                                {bureauCode} · {caseRef}
                              </span>
                              {isJointEvidence ? (
                                <span className="bg-[#f0fdf4] text-[#15803d] border border-[#bbf7d0] text-[10px] font-bold px-2 py-0.5 rounded">
                                  Joint Room Exhibit
                                </span>
                              ) : null}
                              <VerifyBadge status={doc.verification_status} />
                            </div>
                            <p className="text-[11px] text-[#64748b]">
                              {doc.document_type} · Uploaded by <strong>{uploader}</strong> on {formatDate(doc.uploaded_at)} ·{' '}
                              <span className="font-mono">{doc.storage_path}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              variant="secondary"
                              onClick={() => setViewingDoc(doc)}
                              className="text-[11px] py-1 px-2.5"
                            >
                              Preview / Inspect
                            </Button>
                            {doc.data_url ? (
                              <a
                                href={doc.data_url}
                                download={doc.document_name}
                                className="text-[11px] font-bold text-[#003366] border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] px-2.5 py-1 rounded-[3px]"
                              >
                                Download
                              </a>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {activeTab === 'disposal' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Bilateral Thread */}
                <div className="lg:col-span-5 bg-white border border-[#cbd5e1] rounded-[3px] flex flex-col overflow-hidden">
                  <div className="bg-[#f1f5f9] px-4 py-2.5 border-b border-[#cbd5e1] flex items-center gap-2">
                    <MessageSquare size={14} className="text-[#003366]" />
                    <h4 className="font-bold text-[12.5px] text-[#003366] uppercase tracking-wide">
                      Bilateral Bureau Coordination Log
                    </h4>
                  </div>
                  <div className="flex-1 max-h-[320px] overflow-y-auto p-3.5 space-y-2.5 bg-[#f8fafc]">
                    {notes.length === 0 ? (
                      <p className="text-[12px] text-[#64748b] italic text-center py-6">
                        No bilateral remarks recorded yet. Post coordinating findings here before executing Joint Disposal.
                      </p>
                    ) : (
                      notes.map((n, idx) => (
                        <div
                          key={`${n.time}-${idx}`}
                          className="bg-white border border-[#cbd5e1] rounded-[3px] p-2.5 shadow-xs"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#64748b] mb-1">
                            <span className="font-bold text-[#003366]">{n.sender}</span>
                            <span>{n.time}</span>
                          </div>
                          <p className="text-[12px] text-[#1e293b] leading-relaxed">{n.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="p-3 border-t border-[#e2e8f0] bg-white flex gap-2">
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendRoomNote()
                      }}
                      placeholder={`Add note to ${bureauCodeA} ↔ ${bureauCodeB} room...`}
                      className="flex-1 border border-[#cbd5e1] rounded-[3px] px-2.5 py-1.5 text-[12px] outline-none focus:border-[#003366]"
                    />
                    <button
                      type="button"
                      onClick={handleSendRoomNote}
                      className="bg-[#003366] hover:bg-[#002244] text-white text-[12px] font-bold px-3 py-1.5 rounded-[3px] cursor-pointer inline-flex items-center gap-1"
                    >
                      <Send size={12} />
                      <span>Post</span>
                    </button>
                  </div>
                </div>

                {/* Synchronized Joint Disposal Action Panel */}
                <div className="lg:col-span-7 bg-white border border-[#cbd5e1] rounded-[3px] overflow-hidden flex flex-col">
                  <div className="bg-[#fff7ed] px-4 py-2.5 border-b border-[#fed7aa] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gavel size={15} className="text-[#c2410c]" />
                      <h4 className="font-bold text-[12.5px] text-[#9a3412] uppercase tracking-wide">
                        Synchronized Joint Disposal Action
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={fillJointOrderTemplate}
                      className="text-[11px] font-bold text-[#003366] bg-white border border-[#cbd5e1] hover:bg-[#f8fafc] px-2.5 py-1 rounded-[3px] cursor-pointer inline-flex items-center gap-1"
                    >
                      <Sparkles size={12} className="text-[#d97706]" />
                      <span>Auto-Draft Speaking Order</span>
                    </button>
                  </div>

                  <div className="p-4 space-y-3.5">
                    {link.joint_order_ref ? (
                      <div className="rounded-[3px] border border-[#bbf7d0] bg-[#f0fdf4] p-3 text-[12px] text-[#166534]">
                        <div className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 size={14} />
                          <span>
                            Joint Order Issued: {link.joint_order_ref} ({link.joint_disposal_outcome})
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px]">
                          Recorded {link.joint_disposed_at ? formatDateTime(link.joint_disposed_at) : ''}. You may print the speaking order below or issue an updated directive if status changes are warranted.
                        </p>
                      </div>
                    ) : null}

                    <div>
                      <div className="text-[11.5px] font-bold text-[#003366] uppercase tracking-wide mb-1.5">
                        1. Synchronized Final Outcome (Applies Simultaneously to Both Cases)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {OUTCOME_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setOutcomeStatus(opt.value)}
                            className={`text-left border rounded-[3px] p-2.5 cursor-pointer transition ${
                              outcomeStatus === opt.value
                                ? 'border-[#003366] bg-[#eff6ff] ring-1 ring-[#003366]'
                                : 'border-[#cbd5e1] bg-white hover:bg-[#f8fafc]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[12px] text-[#003366]">{opt.label}</span>
                              <span className="text-[10px] font-mono font-bold bg-white border border-[#cbd5e1] px-1.5 py-0.5 rounded text-[#334155]">
                                {opt.value}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#64748b] mt-0.5">{opt.subtitle}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <Field label="2. Coordinating Lead Bureau">
                      <select
                        value={leadBureauId}
                        onChange={(e) => setLeadBureauId(e.target.value)}
                        className={inputClass}
                      >
                        {leadBureauOptions.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.code} — {b.name}
                            {b.id === bureauA?.id || b.id === bureauB?.id ? ' (Involved Bureau)' : ''}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="3. Joint Speaking Order & Compliance Directives *">
                      <textarea
                        rows={4}
                        value={orderSummary}
                        onChange={(e) => setOrderSummary(e.target.value)}
                        placeholder="Record consolidated findings across both bureaus, fee refund / compliance directives, and formal closure rationale..."
                        className={`${inputClass} resize-y`}
                      />
                    </Field>

                    {/* Atomic Impact Summary */}
                    <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3 text-[11.5px] text-[#334155] space-y-1">
                      <div className="font-bold text-[#003366] flex items-center gap-1.5">
                        <ShieldAlert size={13} className="text-[#c2410c]" />
                        <span>Atomic Cross-Bureau Execution Guarantee:</span>
                      </div>
                      <div>
                        • Updates <strong className="font-mono">{caseA.case_id}</strong> ({bureauCodeA}):{' '}
                        <span className="font-semibold">{caseA.status}</span> →{' '}
                        <strong className="text-[#003366]">{outcomeStatus}</strong>
                      </div>
                      <div>
                        • Updates <strong className="font-mono">{caseB.case_id}</strong> ({bureauCodeB}):{' '}
                        <span className="font-semibold">{caseB.status}</span> →{' '}
                        <strong className="text-[#003366]">{outcomeStatus}</strong>
                      </div>
                      <div>
                        • Appends synchronized speaking order to both timelines, notifies officers &amp; Bureau Heads, and commits SHA-256 WORM audit hashes.
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handlePrintJointOrder}
                        className="border border-[#003366] text-[#003366] hover:bg-[#f0f4f8] text-[12px] font-bold px-3.5 py-2 rounded-[3px] cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Printer size={14} />
                        <span>Print Joint Speaking Order</span>
                      </button>
                      <button
                        type="button"
                        disabled={!orderSummary.trim()}
                        onClick={() => setConfirmOpen(true)}
                        className="bg-[#003366] hover:bg-[#002244] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[12px] font-bold px-4 py-2 rounded-[3px] cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                      >
                        <Gavel size={14} />
                        <span>Execute Synchronized Joint Disposal</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Modal Footer */}
          <div className="bg-white border-t border-[#cbd5e1] px-5 py-2.5 flex items-center justify-between text-[11px] text-[#64748b]">
            <span>
              Joint Cross-Bureau Room · Link ID: <code className="font-mono">{link.id}</code>
            </span>
            <Button variant="secondary" onClick={onClose} className="text-[12px] py-1">
              Close Investigation Room
            </Button>
          </div>
        </div>
      </div>

      <DocumentViewerModal
        open={Boolean(viewingDoc)}
        documentName={viewingDoc?.document_name ?? ''}
        dataUrl={viewingDoc?.data_url}
        storagePath={viewingDoc?.storage_path}
        onClose={() => setViewingDoc(null)}
      />

      <ConfirmationDialog
        open={confirmOpen}
        title="Confirm Synchronized Joint Disposal"
        body={`You are about to simultaneously update ${caseA.case_id} (${bureauCodeA}) and ${caseB.case_id} (${bureauCodeB}) to status "${outcomeStatus}" under one unified AICTE Speaking Order, notify Bureau Heads, and lock immutable entries in the SHA-256 audit chain. Proceed?`}
        confirmLabel={`Confirm Joint ${outcomeStatus}`}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmJointDisposal}
      />
    </>
  )
}
