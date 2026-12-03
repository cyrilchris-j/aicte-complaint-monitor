import { useState } from 'react'
import { AicteLogo } from './AicteBrand'
import { Button, Field, inputClass } from './ui'
import { ROLE_LABEL, SHC_ORDER_LABELS } from '../lib/constants'
import { scheduleShcHearing, updateShcHearingMinutes } from '../demo/store'
import {
  SHC_ORDERS,
  type Bureau,
  type ComplaintCase,
  type Institution,
  type Profile,
  type ShcAttendanceStatus,
  type ShcHearing,
  type ShcRecommendedOrder,
} from '../types'
import {
  Calendar,
  CheckCircle2,
  Copy,
  Gavel,
  Printer,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react'

interface ShcHearingStudioModalProps {
  isOpen: boolean
  onClose: () => void
  caseData: ComplaintCase
  institution: Institution
  bureau: Bureau
  officer: Profile
  profiles: Profile[]
  bureaus: Bureau[]
  editingHearing?: ShcHearing | null
  onSaved: (message: string) => void
}

function defaultHearingDate(): string {
  const d = new Date()
  d.setDate(d.getDate() + 7)
  return d.toISOString().slice(0, 10)
}

function getTodayFormatted(): string {
  return new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

const ATTENDANCE_OPTIONS: ShcAttendanceStatus[] = ['PENDING', 'PRESENT', 'ABSENT', 'EXCUSED']

export function ShcHearingStudioModal({
  isOpen,
  onClose,
  caseData,
  institution,
  bureau,
  officer,
  profiles,
  bureaus,
  editingHearing,
  onSaved,
}: ShcHearingStudioModalProps) {
  const isEditing = Boolean(editingHearing)
  const [activeTab, setActiveTab] = useState<'schedule' | 'minutes'>(
    isEditing ? 'minutes' : 'schedule',
  )

  // Schedule state
  const [hearingDate, setHearingDate] = useState(
    editingHearing?.hearing_date ?? defaultHearingDate,
  )
  const [hearingTime, setHearingTime] = useState(editingHearing?.hearing_time ?? '11:00')
  const [mode, setMode] = useState<ShcHearing['mode']>(editingHearing?.mode ?? 'NIC_VC')
  const [vcLink, setVcLink] = useState(
    editingHearing?.vc_link ??
      `https://meet.vc.nic.in/aicte-shc-${bureau.code.toLowerCase()}-${caseData.case_id.toLowerCase()}`,
  )
  const [panelIds, setPanelIds] = useState<string[]>(() => {
    if (editingHearing?.panel_member_ids?.length) return editingHearing.panel_member_ids
    const rbHead = profiles.find((p) => p.active && p.role === 'BUREAU_HEAD' && p.bureau_id === '11111111-1111-1111-1111-111111110001')
    const pgrcHead = profiles.find((p) => p.active && p.role === 'BUREAU_HEAD' && p.bureau_id === '11111111-1111-1111-1111-111111110002')
    const defaults = [officer.id, rbHead?.id, pgrcHead?.id].filter((x): x is string => Boolean(x))
    return [...new Set(defaults)]
  })
  const [copiedVc, setCopiedVc] = useState(false)

  // Conduct / Minutes state
  const [complainantAttendance, setComplainantAttendance] = useState<ShcAttendanceStatus>(
    editingHearing?.complainant_attendance ?? 'PENDING',
  )
  const [instRepName, setInstRepName] = useState(
    editingHearing?.institution_rep_name ?? 'Principal / Authorized Representative',
  )
  const [instRepDesignation, setInstRepDesignation] = useState(
    editingHearing?.institution_rep_designation ?? `Principal, ${institution.institution_name}`,
  )
  const [institutionAttendance, setInstitutionAttendance] = useState<ShcAttendanceStatus>(
    editingHearing?.institution_attendance ?? 'PENDING',
  )
  const [minutesText, setMinutesText] = useState(editingHearing?.minutes_of_hearing ?? '')
  const [recommendedOrder, setRecommendedOrder] = useState<ShcRecommendedOrder>(
    editingHearing?.recommended_order ?? 'SHOW_CAUSE_COMPLIANCE',
  )
  const [orderSummary, setOrderSummary] = useState(editingHearing?.order_summary ?? '')
  const [applyCaseStatus, setApplyCaseStatus] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)
  const [todayStr] = useState(getTodayFormatted)

  if (!isOpen) return null

  const togglePanelMember = (id: string) => {
    setPanelIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const handleGenerateVcLink = () => {
    const suffix = caseData.case_id.toLowerCase().replace(/[^a-z0-9-]/g, '')
    setVcLink(`https://meet.vc.nic.in/aicte-shc-${bureau.code.toLowerCase()}-${suffix}`)
  }

  const handleCopyVc = async () => {
    try {
      await navigator.clipboard.writeText(vcLink)
      setCopiedVc(true)
      setTimeout(() => setCopiedVc(false), 2000)
    } catch {
      /* clipboard fallback */
    }
  }

  const handleInsertMinutesTemplate = () => {
    setMinutesText(
      `1. The Standing Hearing Committee (SHC) convened on ${hearingDate} at ${hearingTime} IST (${mode.replaceAll('_', ' ')}) to hear Case #${caseData.case_id} concerning ${institution.institution_name} (Permanent ID: ${institution.aicte_permanent_id}).\n2. Grievance under examination: "${caseData.subject}" (Category: ${caseData.complaint_category}).\n3. Complainant attendance recorded as ${complainantAttendance}; Institution represented by ${instRepName} (${instRepDesignation}) — Attendance: ${institutionAttendance}.\n4. Oral submissions, fee/academic registers, and supporting documentary proofs were examined by the cross-bureau committee.\n5. Committee Observations: Institution is directed to submit verified compliance evidence within the stipulated timeline.`,
    )
    if (!orderSummary.trim()) {
      setOrderSummary(
        `Submit certified compliance affidavit and documentary proof addressing Case #${caseData.case_id} within 7 working days, failing which regulatory action under APH Section 10.4 shall follow.`,
      )
    }
  }

  const handleScheduleSubmit = () => {
    if (!hearingDate || !hearingTime) {
      setFormError('Hearing date and time are required.')
      return
    }
    if (panelIds.length === 0) {
      setFormError('Select at least one SHC Panel Member.')
      return
    }
    const created = scheduleShcHearing(
      {
        case_id: caseData.id,
        hearing_date: hearingDate,
        hearing_time: hearingTime,
        mode,
        vc_link: mode === 'PHYSICAL_HQ' ? 'AICTE HQ Hearing Hall, Vasant Kunj, New Delhi' : vcLink,
        panel_member_ids: panelIds,
        institution_rep_name: instRepName,
        institution_rep_designation: instRepDesignation,
      },
      officer,
    )
    if (created) {
      onSaved(
        `SHC Hearing [${created.hearing_ref}] scheduled for ${created.hearing_date} at ${created.hearing_time}. Panel members notified & logged to SHA-256 Audit Trail.`,
      )
      onClose()
    }
  }

  const handleSaveMinutes = (action: 'draft' | 'adjourn' | 'conclude') => {
    if (!editingHearing) return
    if (action === 'conclude' && (!minutesText.trim() || !orderSummary.trim())) {
      setFormError('Please record both Minutes of Hearing and Operative Order Summary before concluding.')
      return
    }
    const updated = updateShcHearingMinutes(
      editingHearing.id,
      {
        complainant_attendance: complainantAttendance,
        institution_rep_name: instRepName,
        institution_rep_designation: instRepDesignation,
        institution_attendance: institutionAttendance,
        minutes_of_hearing: minutesText,
        recommended_order: recommendedOrder,
        order_summary: orderSummary,
        conclude: action === 'conclude',
        adjourn: action === 'adjourn',
        applyCaseStatus,
      },
      officer,
    )
    if (updated) {
      onSaved(
        action === 'conclude'
          ? `SHC Hearing [${updated.hearing_ref}] concluded with order "${SHC_ORDER_LABELS[recommendedOrder]}" and recorded in SHA-256 Audit Trail.`
          : action === 'adjourn'
            ? `SHC Hearing [${updated.hearing_ref}] adjourned and logged to Case Diary.`
            : `SHC Attendance & Draft Minutes saved for [${updated.hearing_ref}].`,
      )
      onClose()
    }
  }

  const handlePrintProceedings = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const hearingRef = editingHearing?.hearing_ref ?? `AICTE/SHC/${bureau.code}/2026/${caseData.case_id}-DRAFT`
    const panelNames = panelIds
      .map((pid) => {
        const p = profiles.find((x) => x.id === pid)
        if (!p) return null
        const bCode = bureaus.find((b) => b.id === p.bureau_id)?.code ?? 'HQ'
        return `${p.full_name} — ${p.designation} (${bCode})`
      })
      .filter(Boolean)

    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>SHC Proceedings Order - ${hearingRef}</title>
          <style>
            @page { size: A4; margin: 20mm; }
            body { font-family: 'Times New Roman', Georgia, serif; color: #111827; line-height: 1.6; font-size: 13px; margin: 0; padding: 18px; }
            .header { text-align: center; border-bottom: 3px double #003366; padding-bottom: 12px; margin-bottom: 16px; }
            .gov { font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.8px; color: #374151; }
            .title { font-size: 18px; font-weight: bold; color: #003366; margin: 4px 0; }
            .sub { font-size: 12px; color: #4b5563; }
            .meta { display: flex; justify-content: space-between; font-weight: bold; font-size: 12px; margin-bottom: 14px; border-bottom: 1px solid #d1d5db; padding-bottom: 6px; }
            .banner { text-align: center; font-weight: bold; text-transform: uppercase; letter-spacing: 0.8px; padding: 6px; background: #eff6ff; border: 1px solid #bfdbfe; color: #003366; margin: 12px 0; }
            table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 12px; }
            th { background: #003366; color: #fff; text-align: left; padding: 6px 8px; }
            td { border: 1px solid #d1d5db; padding: 6px 8px; vertical-align: top; }
            .box { background: #f9fafb; border-left: 4px solid #003366; padding: 10px 12px; margin: 10px 0; white-space: pre-line; }
            .order-box { background: #fff7ed; border: 2px solid #f59e0b; padding: 12px; margin: 14px 0; }
            .sig { margin-top: 38px; display: flex; justify-content: space-between; gap: 20px; font-size: 12px; }
            .footer { margin-top: 28px; border-top: 1px solid #d1d5db; padding-top: 8px; font-size: 10px; color: #6b7280; text-align: center; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="gov">भारत सरकार | Government of India — शिक्षा मंत्रालय | Ministry of Education</div>
            <div class="title">ALL INDIA COUNCIL FOR TECHNICAL EDUCATION</div>
            <div class="sub">Standing Hearing Committee (SHC) — Statutory Proceedings &amp; Minutes Order</div>
          </div>

          <div class="meta">
            <span>Proceedings Ref: ${hearingRef}</span>
            <span>Hearing Date: ${hearingDate} at ${hearingTime} IST</span>
            <span>Issued: ${todayStr}</span>
          </div>

          <div class="banner">RECORD OF PROCEEDINGS — CASE #${caseData.case_id}</div>

          <table>
            <tr><td width="28%"><strong>Institution Name</strong></td><td>${institution.institution_name}</td></tr>
            <tr><td><strong>AICTE Permanent ID</strong></td><td>${institution.aicte_permanent_id} (${institution.city}, ${institution.state})</td></tr>
            <tr><td><strong>Grievance Subject</strong></td><td>${caseData.subject} [${caseData.complaint_category}]</td></tr>
            <tr><td><strong>Hearing Mode / Venue</strong></td><td>${mode.replaceAll('_', ' ')} — ${vcLink}</td></tr>
            <tr><td><strong>SHC Panel Members</strong></td><td>${panelNames.map((n, i) => `${i + 1}. ${n}`).join('<br/>')}</td></tr>
          </table>

          <table>
            <thead>
              <tr><th>Party</th><th>Representative / Stakeholder</th><th>Attendance Status</th></tr>
            </thead>
            <tbody>
              <tr><td>Complainant</td><td>${caseData.complainant_name} (${caseData.complainant_type})</td><td><strong>${complainantAttendance}</strong></td></tr>
              <tr><td>Respondent Institution</td><td>${instRepName} — ${instRepDesignation}</td><td><strong>${institutionAttendance}</strong></td></tr>
            </tbody>
          </table>

          <strong>MINUTES OF HEARING:</strong>
          <div class="box">${minutesText || 'No written minutes recorded yet.'}</div>

          <div class="order-box">
            <strong>RECOMMENDED STATUTORY ORDER:</strong> ${SHC_ORDER_LABELS[recommendedOrder] ?? recommendedOrder}<br/><br/>
            <strong>Operative Directives:</strong><br/>
            ${orderSummary || 'Pending final operative directives.'}
          </div>

          <div class="sig">
            <div>
              <strong>(${officer.full_name})</strong><br/>
              ${officer.designation}<br/>
              Presiding Member / Convener, SHC
            </div>
            <div style="text-align:right;">
              <strong>Standing Hearing Committee Seal</strong><br/>
              ${bureau.name}, AICTE<br/>
              New Delhi — 110070
            </div>
          </div>

          <div class="footer">
            Digitally Recorded in AICTE CaseSync SHA-256 WORM Audit Trail · Proceedings Ref ${hearingRef}
          </div>
        </body>
      </html>
    `)
    w.document.close()
    w.print()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div className="bg-white rounded-[4px] border border-[#cbd5e1] shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col my-auto overflow-hidden">
        {/* Header */}
        <div className="bg-[#003366] text-white px-5 py-3.5 flex items-center justify-between border-b-3 border-[#ff9933]">
          <div className="flex items-center gap-2.5">
            <AicteLogo size={32} />
            <div>
              <h3 className="font-bold text-[15px] leading-tight text-[#ffd580] flex items-center gap-2">
                <Gavel size={16} />
                <span>Standing Hearing Committee (SHC) Scheduler &amp; Minutes Studio</span>
              </h3>
              <p className="text-[11px] text-white/80">
                Case #{caseData.case_id} · {institution.institution_name} ({institution.aicte_permanent_id})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10 transition cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="bg-[#f8fafc] border-b border-[#cbd5e1] px-5 pt-2 flex items-center justify-between gap-2">
          <div className="flex gap-1">
            {!isEditing ? (
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className={`px-4 py-2 text-[12px] font-bold rounded-t-[3px] border-t border-x cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'schedule'
                    ? 'bg-white text-[#003366] border-[#cbd5e1]'
                    : 'bg-transparent text-[#64748b] border-transparent'
                }`}
              >
                <Calendar size={14} />
                <span>Schedule Sitting &amp; Panel</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('minutes')}
                  className={`px-4 py-2 text-[12px] font-bold rounded-t-[3px] border-t border-x cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'minutes'
                      ? 'bg-white text-[#003366] border-[#cbd5e1]'
                      : 'bg-transparent text-[#64748b] border-transparent'
                  }`}
                >
                  <Gavel size={14} />
                  <span>Attendance, Minutes &amp; Order</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('schedule')}
                  className={`px-4 py-2 text-[12px] font-bold rounded-t-[3px] border-t border-x cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'schedule'
                      ? 'bg-white text-[#003366] border-[#cbd5e1]'
                      : 'bg-transparent text-[#64748b] border-transparent'
                  }`}
                >
                  <Users size={14} />
                  <span>Sitting Details &amp; Panel ({panelIds.length})</span>
                </button>
              </>
            )}
          </div>
          {editingHearing ? (
            <span className="font-mono text-[11px] font-bold text-[#003366] pb-1.5">
              {editingHearing.hearing_ref} · {editingHearing.status}
            </span>
          ) : null}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {formError ? (
            <div className="rounded-[3px] border border-[#fca5a5] bg-[#fef2f2] p-3 text-[12px] font-semibold text-[#b91c1c]">
              ⚠ {formError}
            </div>
          ) : null}

          {activeTab === 'schedule' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Hearing Date *">
                  <input
                    type="date"
                    className={inputClass}
                    value={hearingDate}
                    disabled={isEditing}
                    onChange={(e) => setHearingDate(e.target.value)}
                  />
                </Field>
                <Field label="Sitting Time (IST) *">
                  <input
                    type="time"
                    className={inputClass}
                    value={hearingTime}
                    disabled={isEditing}
                    onChange={(e) => setHearingTime(e.target.value)}
                  />
                </Field>
                <Field label="Hearing Mode">
                  <select
                    className={inputClass}
                    value={mode}
                    disabled={isEditing}
                    onChange={(e) => setMode(e.target.value as ShcHearing['mode'])}
                  >
                    <option value="NIC_VC">NIC Video Conference (Online)</option>
                    <option value="HYBRID">Hybrid (NIC VC + AICTE HQ)</option>
                    <option value="PHYSICAL_HQ">Physical Appearance (AICTE HQ)</option>
                  </select>
                </Field>
              </div>

              {mode !== 'PHYSICAL_HQ' ? (
                <div className="rounded-[3px] border border-[#bfdbfe] bg-[#eff6ff] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#1e40af] flex items-center gap-1.5">
                      <Video size={14} />
                      NIC VC / Virtual Hearing Room Link
                    </span>
                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={handleGenerateVcLink}
                        className="text-[11px] font-bold text-[#1d4ed8] hover:underline cursor-pointer"
                      >
                        Regenerate NIC VC Room
                      </button>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <input
                      className={`${inputClass} font-mono text-[12px]`}
                      value={vcLink}
                      readOnly={isEditing}
                      onChange={(e) => setVcLink(e.target.value)}
                    />
                    <Button variant="secondary" onClick={() => void handleCopyVc()}>
                      <Copy size={13} />
                      <span>{copiedVc ? 'Copied' : 'Copy'}</span>
                    </Button>
                  </div>
                </div>
              ) : null}

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#003366] mb-2">
                  Cross-Bureau SHC Panel Members ({panelIds.length} Selected)
                </p>
                <div className="grid gap-2 sm:grid-cols-2 max-h-60 overflow-y-auto pr-1">
                  {profiles
                    .filter((p) => p.active)
                    .map((p) => {
                      const bCode = bureaus.find((b) => b.id === p.bureau_id)?.code ?? 'HQ'
                      const selected = panelIds.includes(p.id)
                      return (
                        <label
                          key={p.id}
                          className={`flex items-start gap-2.5 p-2.5 rounded-[3px] border text-[12px] transition ${
                            selected
                              ? 'border-[#003366] bg-[#eef4fa]'
                              : 'border-[#cbd5e1] bg-white hover:bg-[#f8fafc]'
                          } ${isEditing ? 'opacity-85' : 'cursor-pointer'}`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={isEditing}
                            onChange={() => togglePanelMember(p.id)}
                            className="mt-0.5 rounded text-[#003366]"
                          />
                          <div>
                            <p className="font-bold text-[#003366]">{p.full_name}</p>
                            <p className="text-[11px] text-[#475569]">
                              {ROLE_LABEL[p.role]} · <span className="font-mono font-bold">{bCode}</span>
                            </p>
                          </div>
                        </label>
                      )
                    })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Attendance Register */}
              <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3.5 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#003366]">
                  1. Hearing Attendance Register
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[3px] border border-[#e2e8f0] bg-white p-3 space-y-2">
                    <p className="text-[12px] font-bold text-[#003366]">
                      Complainant: {caseData.complainant_name}
                    </p>
                    <p className="text-[11px] text-[#64748b]">{caseData.complainant_type}</p>
                    <Field label="Attendance Status">
                      <select
                        className={inputClass}
                        value={complainantAttendance}
                        onChange={(e) => setComplainantAttendance(e.target.value as ShcAttendanceStatus)}
                      >
                        {ATTENDANCE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <div className="rounded-[3px] border border-[#e2e8f0] bg-white p-3 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Institution Rep Name">
                        <input
                          className={inputClass}
                          value={instRepName}
                          onChange={(e) => setInstRepName(e.target.value)}
                        />
                      </Field>
                      <Field label="Attendance Status">
                        <select
                          className={inputClass}
                          value={institutionAttendance}
                          onChange={(e) => setInstitutionAttendance(e.target.value as ShcAttendanceStatus)}
                        >
                          {ATTENDANCE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <Field label="Representative Designation">
                      <input
                        className={inputClass}
                        value={instRepDesignation}
                        onChange={(e) => setInstRepDesignation(e.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              </div>

              {/* Minutes of Hearing */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#003366]">
                    2. Recorded Minutes of Hearing
                  </span>
                  <button
                    type="button"
                    onClick={handleInsertMinutesTemplate}
                    className="inline-flex items-center gap-1 rounded-[3px] bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-[11px] font-bold px-2.5 py-1 cursor-pointer"
                  >
                    <Sparkles size={12} />
                    <span>Insert Structured Minutes Template</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  className={`${inputClass} font-sans text-[13px]`}
                  placeholder="Record formal proceedings, oral arguments heard, documents verified during hearing, and committee observations..."
                  value={minutesText}
                  onChange={(e) => setMinutesText(e.target.value)}
                />
              </div>

              {/* Recommended Order */}
              <div className="rounded-[3px] border border-[#fde68a] bg-[#fffbeb] p-3.5 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#92400e]">
                  3. Recommended Statutory Order
                </p>
                <Field label="Committee Determination / Recommended Action">
                  <select
                    className={inputClass}
                    value={recommendedOrder}
                    onChange={(e) => setRecommendedOrder(e.target.value as ShcRecommendedOrder)}
                  >
                    {SHC_ORDERS.map((ord) => (
                      <option key={ord} value={ord}>
                        {SHC_ORDER_LABELS[ord]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Operative Order Summary & Compliance Directives">
                  <textarea
                    rows={3}
                    className={`${inputClass} text-[12px]`}
                    placeholder="Specify refund timelines, intake reduction recommendation, compliance verification conditions, or closure grounds..."
                    value={orderSummary}
                    onChange={(e) => setOrderSummary(e.target.value)}
                  />
                </Field>
                <label className="flex items-center gap-2 text-[12px] font-semibold text-[#78350f] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyCaseStatus}
                    onChange={(e) => setApplyCaseStatus(e.target.checked)}
                    className="rounded text-[#b45309]"
                  />
                  <span>
                    Apply concluded order to Case Status automatically (Closure → Disposed · Intake Reduction → Escalated)
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={handlePrintProceedings} className="flex items-center gap-1.5">
              <Printer size={14} />
              <span>Print SHC Proceedings Order</span>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEditing ? (
              <Button onClick={handleScheduleSubmit} className="flex items-center gap-1.5">
                <Calendar size={14} />
                <span>Schedule SHC Hearing &amp; Notify Panel</span>
              </Button>
            ) : (
              <>
                <Button variant="secondary" onClick={() => handleSaveMinutes('draft')}>
                  Save Draft Minutes
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleSaveMinutes('adjourn')}
                  className="border-[#b45309] text-[#b45309]"
                >
                  Adjourn Sitting
                </Button>
                <Button onClick={() => handleSaveMinutes('conclude')} className="flex items-center gap-1.5">
                  <CheckCircle2 size={14} />
                  <span>Conclude Hearing &amp; Record Order</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
