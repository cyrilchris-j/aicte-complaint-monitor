import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePwa } from '../context/PwaContext'
import { getSnapshot, submitFieldInspection, subscribe, syncQueuedInspections } from '../demo/store'
import { ActionNotice, Button, Card, DocumentViewerModal, EmptyState, Field, PageHeader, StatusBadge, inputClass } from '../components/ui'
import { formatDateTime, isPendingStatus } from '../lib/utils'
import type { FieldInspection, InspectionCheckStatus, InspectionChecklistItem, InspectionPhoto } from '../types'
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  Compass,
  MapPin,
  Printer,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wifi,
} from 'lucide-react'

const DRAFT_KEY = 'aicte-field-inspection-draft-v1'

const DEFAULT_CHECKLIST: InspectionChecklistItem[] = [
  {
    key: 'fee_registers',
    label: 'Fee Registers & Official FRC Sanctions',
    aphRef: 'APH 6.1',
    status: 'PASS',
    remarks: '',
  },
  {
    key: 'anti_ragging',
    label: 'Anti-Ragging Committee & Hostel Squad',
    aphRef: 'APH 11.2',
    status: 'PASS',
    remarks: '',
  },
  {
    key: 'faculty_muster',
    label: 'Faculty Muster Roll, Cadre Ratio & Pay Slips',
    aphRef: 'APH 12.1',
    status: 'PASS',
    remarks: '',
  },
  {
    key: 'lab_fire_safety',
    label: 'Laboratories, Equipment & Fire Safety NOC',
    aphRef: 'APH 9.1',
    status: 'PASS',
    remarks: '',
  },
  {
    key: 'hostel_hygiene',
    label: 'Hostel Safety, Water & Canteen Standards',
    aphRef: 'APH 15.1',
    status: 'PASS',
    remarks: '',
  },
  {
    key: 'grievance_cell',
    label: 'Student Grievance Redressal Committee (SGRC)',
    aphRef: 'APH 13.3',
    status: 'PASS',
    remarks: '',
  },
]

const STATUS_OPTS: { value: InspectionCheckStatus; label: string; activeCls: string }[] = [
  { value: 'PASS', label: 'Pass', activeCls: 'bg-[#15803d] text-white border-[#15803d]' },
  { value: 'DEFICIENCY', label: 'Deficiency', activeCls: 'bg-[#d97706] text-white border-[#d97706]' },
  { value: 'CRITICAL_VIOLATION', label: 'Critical', activeCls: 'bg-[#b91c1c] text-white border-[#b91c1c]' },
  { value: 'NOT_APPLICABLE', label: 'N/A', activeCls: 'bg-[#475569] text-white border-[#475569]' },
]

interface InspectionDraft {
  institutionId: string
  geoLat: number | null
  geoLng: number | null
  geoAccuracy: number | null
  geoLabel: string
  checklist: InspectionChecklistItem[]
  fieldNotes: string
}

function loadDraft(defaultInstId: string): InspectionDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<InspectionDraft>
      return {
        institutionId: parsed.institutionId || defaultInstId,
        geoLat: parsed.geoLat ?? null,
        geoLng: parsed.geoLng ?? null,
        geoAccuracy: parsed.geoAccuracy ?? null,
        geoLabel: parsed.geoLabel ?? '',
        checklist: parsed.checklist?.length ? parsed.checklist : DEFAULT_CHECKLIST,
        fieldNotes: parsed.fieldNotes ?? '',
      }
    }
  } catch {
    /* ignore */
  }
  return {
    institutionId: defaultInstId,
    geoLat: null,
    geoLng: null,
    geoAccuracy: null,
    geoLabel: '',
    checklist: DEFAULT_CHECKLIST,
    fieldNotes: '',
  }
}

function compressPhotoFile(file: File): Promise<InspectionPhoto> {
  return new Promise((resolve) => {
    const capturedAt = new Date().toISOString()
    const reader = new FileReader()
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : undefined
      if (!rawUrl || !file.type.startsWith('image/')) {
        resolve({
          id: crypto.randomUUID(),
          name: file.name,
          caption: 'On-site inspection attachment',
          captured_at: capturedAt,
          data_url: rawUrl,
        })
        return
      }
      const img = new Image()
      img.onload = () => {
        const maxW = 960
        const scale = img.width > maxW ? maxW / img.width : 1
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve({
            id: crypto.randomUUID(),
            name: file.name,
            caption: 'On-site campus photo',
            captured_at: capturedAt,
            data_url: rawUrl,
          })
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve({
          id: crypto.randomUUID(),
          name: file.name,
          caption: 'On-site campus photo',
          captured_at: capturedAt,
          data_url: canvas.toDataURL('image/jpeg', 0.72),
        })
      }
      img.onerror = () => {
        resolve({
          id: crypto.randomUUID(),
          name: file.name,
          caption: 'On-site campus photo',
          captured_at: capturedAt,
          data_url: rawUrl,
        })
      }
      img.src = rawUrl
    }
    reader.readAsDataURL(file)
  })
}

function computeRecommendedRating(
  items: InspectionChecklistItem[],
): FieldInspection['overall_rating'] {
  if (items.some((i) => i.status === 'CRITICAL_VIOLATION')) return 'NON_COMPLIANT_ACTION_REQUIRED'
  if (items.some((i) => i.status === 'DEFICIENCY')) return 'MINOR_DEFICIENCIES'
  return 'COMPLIANT'
}

export function FieldInspectionPage() {
  const { profile } = useAuth()
  const { isOnline } = usePwa()
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [searchParams] = useSearchParams()
  const paramInstId = searchParams.get('institutionId')

  const defaultInstId = useMemo(() => {
    if (paramInstId && snapshot.institutions.some((i) => i.id === paramInstId)) return paramInstId
    if (profile?.role === 'REGIONAL_OFFICER' && profile.region) {
      const regMatch = snapshot.institutions.find((i) => i.region === profile.region)
      if (regMatch) return regMatch.id
    }
    return snapshot.institutions[0]?.id ?? ''
  }, [paramInstId, profile, snapshot.institutions])

  const [initialDraft] = useState(() => loadDraft(defaultInstId))
  const [institutionId, setInstitutionId] = useState(
    paramInstId || initialDraft.institutionId || defaultInstId,
  )
  const [geoLat, setGeoLat] = useState<number | null>(initialDraft.geoLat)
  const [geoLng, setGeoLng] = useState<number | null>(initialDraft.geoLng)
  const [geoAccuracy, setGeoAccuracy] = useState<number | null>(initialDraft.geoAccuracy)
  const [geoLabel, setGeoLabel] = useState(initialDraft.geoLabel)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsStatus, setGpsStatus] = useState<string | null>(null)
  const [checklist, setChecklist] = useState<InspectionChecklistItem[]>(initialDraft.checklist)
  const [ratingOverride, setRatingOverride] = useState<FieldInspection['overall_rating'] | null>(null)
  const [fieldNotes, setFieldNotes] = useState(initialDraft.fieldNotes)
  const [photos, setPhotos] = useState<InspectionPhoto[]>([])
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[] | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [viewingPhoto, setViewingPhoto] = useState<InspectionPhoto | null>(null)

  const selectedInst = snapshot.institutions.find((i) => i.id === institutionId) ?? snapshot.institutions[0]
  const pendingCampusCases = useMemo(() => {
    if (!selectedInst) return []
    return snapshot.cases.filter((c) => c.institution_id === selectedInst.id && isPendingStatus(c.status))
  }, [selectedInst, snapshot.cases])

  const effectiveSelectedCases = useMemo(() => {
    if (selectedCaseIds !== null) return selectedCaseIds.filter((id) => pendingCampusCases.some((c) => c.id === id))
    return pendingCampusCases.map((c) => c.id)
  }, [selectedCaseIds, pendingCampusCases])

  const overallRating = ratingOverride ?? computeRecommendedRating(checklist)

  // Auto-save offline draft
  useEffect(() => {
    try {
      const payload: InspectionDraft = {
        institutionId,
        geoLat,
        geoLng,
        geoAccuracy,
        geoLabel,
        checklist,
        fieldNotes,
      }
      localStorage.setItem(DRAFT_KEY, JSON.stringify(payload))
    } catch {
      /* quota */
    }
  }, [institutionId, geoLat, geoLng, geoAccuracy, geoLabel, checklist, fieldNotes])

  if (!profile) return null

  const sortedInstitutions = [...snapshot.institutions].sort((a, b) => {
    if (profile.role === 'REGIONAL_OFFICER' && profile.region) {
      if (a.region === profile.region && b.region !== profile.region) return -1
      if (b.region === profile.region && a.region !== profile.region) return 1
    }
    return a.institution_name.localeCompare(b.institution_name)
  })

  const inspections = snapshot.inspections ?? []
  const queuedCount = inspections.filter((i) => i.sync_state === 'OFFLINE_QUEUED').length

  const handleCaptureGps = () => {
    setGpsStatus(null)
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      const stamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      setGeoLabel(`${selectedInst?.city ?? 'Campus'}, ${selectedInst?.state ?? ''} — Verified On-Site at ${stamp}`)
      setGpsStatus('Geolocation API unavailable; applied manual campus verification tag.')
      return
    }
    setGpsLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5))
        const lng = Number(pos.coords.longitude.toFixed(5))
        const acc = Math.round(pos.coords.accuracy)
        setGeoLat(lat)
        setGeoLng(lng)
        setGeoAccuracy(acc)
        setGeoLabel(`${lat}° N, ${lng}° E (±${acc}m) — ${selectedInst?.city ?? 'Campus Gate'}`)
        setGpsLoading(false)
        setGpsStatus(`GPS fix captured (±${acc}m accuracy).`)
      },
      () => {
        const stamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        setGeoLabel(`${selectedInst?.city ?? 'Campus'}, ${selectedInst?.state ?? ''} — Offline Campus Gate Stamp (${stamp})`)
        setGpsLoading(false)
        setGpsStatus('GPS signal restricted/denied; recorded timestamped campus location label.')
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 },
    )
  }

  const updateItem = (key: InspectionChecklistItem['key'], patch: Partial<InspectionChecklistItem>) => {
    setChecklist((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)))
  }

  const toggleAffectedCase = (caseId: string) => {
    const base = effectiveSelectedCases
    setSelectedCaseIds(base.includes(caseId) ? base.filter((x) => x !== caseId) : [...base, caseId])
  }

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const compressed = await Promise.all(Array.from(files).map(compressPhotoFile))
    setPhotos((prev) => [...prev, ...compressed])
  }

  const handleResetDraft = () => {
    setChecklist(DEFAULT_CHECKLIST)
    setFieldNotes('')
    setPhotos([])
    setRatingOverride(null)
    setGeoLat(null)
    setGeoLng(null)
    setGeoAccuracy(null)
    setGeoLabel('')
    setSelectedCaseIds(null)
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {
      /* ignore */
    }
  }

  const handleSubmitInspection = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!selectedInst) {
      setError('Please select a target institution.')
      return
    }
    if (!fieldNotes.trim()) {
      setError('Please enter on-site inspection observations before submitting.')
      return
    }
    const created = submitFieldInspection(
      {
        institution_id: selectedInst.id,
        geo_lat: geoLat,
        geo_lng: geoLng,
        geo_accuracy_m: geoAccuracy,
        geo_label: geoLabel || `${selectedInst.city}, ${selectedInst.state} — On-Site Spot Check`,
        checklist,
        overall_rating: overallRating,
        field_notes: fieldNotes,
        photos,
        affected_case_ids: effectiveSelectedCases,
        is_offline: !isOnline,
      },
      profile,
    )
    if (created) {
      handleResetDraft()
      setNotice(
        !isOnline
          ? `Offline Inspection [${created.inspection_ref}] saved to Institution 360° & queued for sync (${created.affected_case_ids.length} pending case(s) updated locally).`
          : `Field Inspection [${created.inspection_ref}] submitted to Institution 360° & ${created.affected_case_ids.length} pending case(s) updated in SHA-256 Audit Trail.`,
      )
    }
  }

  const handlePrintReport = (insp: FieldInspection) => {
    const inst = snapshot.institutions.find((i) => i.id === insp.institution_id)
    const w = window.open('', '_blank')
    if (!w) return
    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>AICTE Surprise Field Inspection — ${insp.inspection_ref}</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 28px; color: #1e293b; font-size: 13px; }
            .header { text-align: center; border-bottom: 3px double #003366; padding-bottom: 12px; margin-bottom: 16px; }
            .title { font-size: 18px; font-weight: bold; color: #003366; }
            table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
            th { background: #003366; color: #fff; text-align: left; padding: 6px 8px; }
            td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
            .box { background: #f8fafc; border-left: 4px solid #003366; padding: 10px; margin: 12px 0; }
          </style>
        </head>
        <body>
          <div class="header">
            <div style="font-size:11px;font-weight:bold;color:#475569;">GOVERNMENT OF INDIA · ALL INDIA COUNCIL FOR TECHNICAL EDUCATION</div>
            <div class="title">SURPRISE FIELD INSPECTION REPORT</div>
            <div style="font-size:12px;color:#64748b;">Regional Office Spot Inspection &amp; Compliance Verification</div>
          </div>
          <table>
            <tr><td><strong>Inspection Ref</strong></td><td>${insp.inspection_ref}</td><td><strong>Timestamp</strong></td><td>${formatDateTime(insp.inspected_at)}</td></tr>
            <tr><td><strong>Institution</strong></td><td>${inst?.institution_name ?? insp.institution_id} (${inst?.aicte_permanent_id ?? ''})</td><td><strong>Region</strong></td><td>${insp.region}</td></tr>
            <tr><td><strong>Inspecting Officer</strong></td><td>${insp.inspector_name}</td><td><strong>Geo-Tag</strong></td><td>${insp.geo_label}</td></tr>
            <tr><td><strong>Overall Rating</strong></td><td colspan="3"><strong>${insp.overall_rating.replaceAll('_', ' ')}</strong></td></tr>
          </table>
          <table>
            <thead><tr><th>Clause</th><th>Verification Area</th><th>Status</th><th>Field Remarks</th></tr></thead>
            <tbody>
              ${insp.checklist
                .map(
                  (c) =>
                    `<tr><td style="font-family:monospace;">${c.aphRef}</td><td>${c.label}</td><td><strong>${c.status}</strong></td><td>${c.remarks || '—'}</td></tr>`,
                )
                .join('')}
            </tbody>
          </table>
          <div class="box"><strong>Inspecting Officer Observations:</strong><br/>${insp.field_notes}</div>
          <p style="font-size:11px;color:#64748b;">Affected Pending Cases Updated: ${insp.affected_case_ids.length} · Sync State: ${insp.sync_state} · Recorded in AICTE CaseSync Audit Trail</p>
        </body>
      </html>
    `)
    w.document.close()
    w.print()
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Surprise Field Inspection Mode (Offline PWA)"
        subtitle="Mobile-ready on-site spot verification checklist for Regional Officers & Inspection Squads. Works offline and updates Institution 360° + affected pending cases."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1.5 text-[11px] font-bold ${
                isOnline
                  ? 'border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]'
                  : 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]'
              }`}
            >
              {isOnline ? <Wifi size={13} /> : <CloudOff size={13} />}
              <span>{isOnline ? 'Online · Direct Sync' : 'Offline Mode · Local Queue Active'}</span>
            </span>
            {queuedCount > 0 && isOnline ? (
              <Button
                variant="secondary"
                onClick={() => {
                  const n = syncQueuedInspections(profile)
                  if (n > 0) setNotice(`Synced ${n} queued offline inspection report(s) to central workspace.`)
                }}
                className="flex items-center gap-1.5 text-[12px]"
              >
                <RefreshCw size={13} />
                <span>Sync {queuedCount} Queued</span>
              </Button>
            ) : null}
          </div>
        }
      />

      <ActionNotice message={notice} onDismiss={() => setNotice(null)} />
      {error ? (
        <div className="rounded-[3px] border border-[#fca5a5] bg-[#fef2f2] p-3 text-[13px] font-semibold text-[#b91c1c]">
          ⚠ {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmitInspection} className="space-y-4">
        {/* Step 1: Campus & Geo-Location */}
        <Card title="1. Target Campus & Geo-Timestamp Stamp">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Field label="Select Institution to Inspect *">
                <select
                  className={inputClass}
                  value={selectedInst?.id ?? ''}
                  onChange={(e) => {
                    setInstitutionId(e.target.value)
                    setSelectedCaseIds(null)
                  }}
                >
                  {sortedInstitutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.institution_name} ({inst.aicte_permanent_id}) — {inst.city}, {inst.state} [{inst.region}]
                    </option>
                  ))}
                </select>
              </Field>
              {selectedInst ? (
                <p className="mt-1.5 text-[12px] text-[#475569]">
                  Address: {selectedInst.address}, {selectedInst.district}, {selectedInst.pincode} ·{' '}
                  <Link to={`/institutions/${selectedInst.id}`} className="font-bold text-[#003366] hover:underline">
                    Open 360° Profile →
                  </Link>
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Field label="Geo-Coordinates / Campus Location Stamp">
                <div className="flex gap-2">
                  <input
                    className={`${inputClass} font-mono text-[12px]`}
                    placeholder="Tap Capture GPS or type campus block/gate..."
                    value={geoLabel}
                    onChange={(e) => setGeoLabel(e.target.value)}
                  />
                  <Button
                    variant="secondary"
                    onClick={handleCaptureGps}
                    disabled={gpsLoading}
                    className="shrink-0 flex items-center gap-1.5"
                  >
                    <Compass size={14} className={gpsLoading ? 'animate-spin' : 'text-[#003366]'} />
                    <span>{gpsLoading ? 'Locating…' : 'Capture GPS'}</span>
                  </Button>
                </div>
              </Field>
              {gpsStatus ? (
                <p className="text-[11px] font-semibold text-[#15803d] flex items-center gap-1">
                  <MapPin size={12} /> {gpsStatus}
                </p>
              ) : null}
            </div>
          </div>
        </Card>

        {/* Step 2: 6-Point On-Site Checklist */}
        <Card title="2. On-Site Statutory Verification Checklist (Touch-Friendly)">
          <div className="space-y-3">
            {checklist.map((item) => (
              <div
                key={item.key}
                className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-block bg-[#eef4fa] text-[#003366] font-mono font-bold text-[10px] px-2 py-0.5 rounded border border-[#cbd5e1] mr-2">
                      {item.aphRef}
                    </span>
                    <span className="font-bold text-[13px] text-[#003366]">{item.label}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_OPTS.map((opt) => {
                      const active = item.status === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateItem(item.key, { status: opt.value })}
                          className={`px-3 py-1.5 rounded-[3px] border text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? opt.activeCls
                              : 'bg-white text-[#475569] border-[#cbd5e1] hover:bg-[#f1f5f9]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <input
                  className={`${inputClass} bg-white text-[12px]`}
                  placeholder="Enter specific register numbers, deficiencies observed, or verification notes..."
                  value={item.remarks}
                  onChange={(e) => updateItem(item.key, { remarks: e.target.value })}
                />
              </div>
            ))}
          </div>
        </Card>

        {/* Step 3: Photos, Overall Rating & Affected Pending Cases */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="3. Observations, Rating & Site Photos">
            <div className="space-y-3.5">
              <Field label="Overall Spot Inspection Determination">
                <select
                  className={`${inputClass} font-bold`}
                  value={overallRating}
                  onChange={(e) => setRatingOverride(e.target.value as FieldInspection['overall_rating'])}
                >
                  <option value="COMPLIANT">COMPLIANT — Satisfactory Verification</option>
                  <option value="MINOR_DEFICIENCIES">MINOR DEFICIENCIES — Compliance Timeframe Given</option>
                  <option value="NON_COMPLIANT_ACTION_REQUIRED">
                    NON-COMPLIANT — Escalate Pending Cases &amp; Show Cause
                  </option>
                </select>
              </Field>

              <Field label="Inspecting Officer Field Notes *">
                <textarea
                  rows={4}
                  className={inputClass}
                  placeholder="Summarize physical verification findings, officials met on campus, registers seized/verified, and immediate directives..."
                  value={fieldNotes}
                  onChange={(e) => setFieldNotes(e.target.value)}
                  required
                />
              </Field>

              <div className="rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#003366]">
                  Capture / Attach Geo-Timestamped Campus Photos
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 bg-[#003366] hover:bg-[#002244] text-white font-bold text-[12px] px-3.5 py-2 rounded-[3px] cursor-pointer">
                    <Camera size={14} />
                    <span>Take / Select Photos</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      className="hidden"
                      onChange={(e) => void handlePhotoUpload(e.target.files)}
                    />
                  </label>
                  <span className="text-[11px] text-[#64748b]">
                    {photos.length} photo(s) attached (auto-compressed for offline PWA storage)
                  </span>
                </div>
                {photos.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                    {photos.map((p) => (
                      <div key={p.id} className="rounded border border-[#cbd5e1] bg-white p-1.5 space-y-1">
                        {p.data_url ? (
                          <img
                            src={p.data_url}
                            alt={p.name}
                            onClick={() => setViewingPhoto(p)}
                            className="h-20 w-full object-cover rounded cursor-pointer"
                          />
                        ) : null}
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="truncate font-semibold text-[#003366]">{p.name}</span>
                          <button
                            type="button"
                            onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                            className="text-[#b91c1c] cursor-pointer"
                            title="Remove photo"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </Card>

          <Card title={`4. Affected Pending Cases (${effectiveSelectedCases.length}/${pendingCampusCases.length})`}>
            <p className="text-[12px] text-[#64748b] mb-3">
              Selected pending complaints for <strong>{selectedInst?.institution_name}</strong> will automatically receive this field inspection report, photo evidence, and status update.
            </p>
            {pendingCampusCases.length === 0 ? (
              <EmptyState
                title="No active pending cases"
                body="The inspection will still be permanently recorded on the Institution 360° profile."
              />
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {pendingCampusCases.map((c) => {
                  const checked = effectiveSelectedCases.includes(c.id)
                  return (
                    <label
                      key={c.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-[3px] border text-[12px] cursor-pointer transition ${
                        checked ? 'border-[#003366] bg-[#eef4fa]' : 'border-[#cbd5e1] bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAffectedCase(c.id)}
                        className="mt-0.5 rounded text-[#003366]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-mono font-bold text-[#003366]">{c.case_id}</span>
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="text-[#334155] font-medium line-clamp-1 mt-0.5">{c.subject}</p>
                        <p className="text-[11px] text-[#64748b]">{c.complaint_category}</p>
                      </div>
                    </label>
                  )
                })}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#15803d] font-semibold flex items-center gap-1">
                <CheckCircle2 size={13} /> Draft auto-saved locally in PWA
              </span>
              <Button type="submit" className="flex items-center gap-1.5">
                <ClipboardCheck size={15} />
                <span>
                  {isOnline
                    ? 'Submit Inspection to 360° & Cases'
                    : 'Save Offline Inspection & Queue Sync'}
                </span>
              </Button>
            </div>
          </Card>
        </div>
      </form>

      {/* Submitted Field Inspections Ledger */}
      <Card title={`Recorded Surprise Field Inspections (${inspections.length})`}>
        {inspections.length === 0 ? (
          <EmptyState title="No inspections recorded yet" body="Completed field inspections will appear here." />
        ) : (
          <div className="space-y-3">
            {inspections.map((insp) => {
              const inst = snapshot.institutions.find((i) => i.id === insp.institution_id)
              const criticals = insp.checklist.filter((x) => x.status === 'CRITICAL_VIOLATION').length
              const defs = insp.checklist.filter((x) => x.status === 'DEFICIENCY').length
              return (
                <div
                  key={insp.id}
                  className={`rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-2 border-l-4 ${
                    insp.overall_rating === 'NON_COMPLIANT_ACTION_REQUIRED'
                      ? 'border-l-[#b91c1c]'
                      : insp.overall_rating === 'MINOR_DEFICIENCIES'
                        ? 'border-l-[#d97706]'
                        : 'border-l-[#15803d]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[13px] text-[#003366]">
                        {insp.inspection_ref}
                      </span>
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
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          insp.sync_state === 'SYNCED'
                            ? 'bg-[#eff6ff] text-[#1d4ed8]'
                            : 'bg-[#fffbeb] text-[#b45309] border border-[#fde68a]'
                        }`}
                      >
                        {insp.sync_state === 'SYNCED' ? '✓ Synced' : '⏳ Queued Offline'}
                      </span>
                    </div>
                    <Button variant="secondary" onClick={() => handlePrintReport(insp)} className="text-[11px] flex items-center gap-1">
                      <Printer size={12} />
                      <span>Print Report</span>
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <Link to={`/institutions/${insp.institution_id}`} className="font-bold text-[#003366] hover:underline">
                      {inst?.institution_name ?? insp.institution_id} ({inst?.aicte_permanent_id})
                    </Link>
                    <span className="text-[#64748b] font-mono text-[11px]">
                      {formatDateTime(insp.inspected_at)} · {insp.inspector_name}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#475569] font-mono flex items-center gap-1.5">
                    <MapPin size={12} className="text-[#ff9933]" />
                    <span>{insp.geo_label}</span>
                  </p>

                  <p className="text-[12px] text-[#334155]">{insp.field_notes}</p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                    <span className="text-[#b91c1c] flex items-center gap-1">
                      <ShieldAlert size={12} /> {criticals} Critical
                    </span>
                    <span className="text-[#b45309]">{defs} Deficiencies</span>
                    <span className="text-[#003366]">
                      Updated {insp.affected_case_ids.length} Case(s) · {insp.photos.length} Photo(s)
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <DocumentViewerModal
        open={Boolean(viewingPhoto)}
        documentName={viewingPhoto?.name ?? ''}
        dataUrl={viewingPhoto?.data_url}
        onClose={() => setViewingPhoto(null)}
      />
    </div>
  )
}
