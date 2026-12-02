import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getSnapshot, runSlaWatchdogSweep, subscribe, visibleCases, type SlaWatchdogSweepSummary } from '../demo/store'
import { evaluateSlaWatchdog, dispatchPwaNotification, requestBrowserAlertPermission } from '../lib/slaWatchdog'
import { IndiaGeoHeatmap } from '../components/IndiaGeoHeatmap'
import { ActionNotice, Button, PageHeader, PriorityBadge, SlaBadge, StatusBadge } from '../components/ui'
import { formatDate } from '../lib/utils'
import {
  Activity,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  Zap,
} from 'lucide-react'

export function GeoWatchdogPage() {
  const { profile } = useAuth()
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [watchdogTab, setWatchdogTab] = useState<'overdue' | 'approaching' | 'escalate'>('overdue')
  const [autoEscalate, setAutoEscalate] = useState(true)
  const [lastSweep, setLastSweep] = useState<SlaWatchdogSweepSummary | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  )

  const scopedCases = useMemo(
    () => (profile && snapshot.cases.length >= 0 ? visibleCases(profile) : []),
    [profile, snapshot.cases],
  )
  const scopedInstitutions = useMemo(() => {
    if (!profile) return []
    if (profile.role === 'REGIONAL_OFFICER' && profile.region) {
      return snapshot.institutions.filter((i) => i.region === profile.region)
    }
    return snapshot.institutions
  }, [profile, snapshot.institutions])

  const evaluation = useMemo(
    () =>
      evaluateSlaWatchdog({
        cases: scopedCases,
        institutions: snapshot.institutions,
        bureaus: snapshot.bureaus,
        profiles: snapshot.profiles,
        slaRules: snapshot.slaRules,
      }),
    [scopedCases, snapshot.institutions, snapshot.bureaus, snapshot.profiles, snapshot.slaRules],
  )

  if (!profile) return null

  const activeItems =
    watchdogTab === 'overdue'
      ? evaluation.overdue
      : watchdogTab === 'approaching'
        ? evaluation.approaching
        : evaluation.autoEscalateCandidates

  const handleEnablePush = async () => {
    const perm = await requestBrowserAlertPermission()
    setNotifPerm(perm)
    if (perm === 'granted') {
      await dispatchPwaNotification(
        'AICTE SLA Watchdog Active',
        `${evaluation.overdue.length} overdue and ${evaluation.approaching.length} approaching SLA case(s) monitored.`,
        '/geo',
      )
      setNotice('Browser / PWA SLA notifications enabled for this device.')
    } else if (perm === 'denied') {
      setNotice('Browser notifications were blocked in site settings.')
    } else {
      setNotice('Browser Notification API is unavailable in this environment.')
    }
  }

  const handleRunSweep = async () => {
    const summary = runSlaWatchdogSweep(profile, { autoEscalate })
    setLastSweep(summary)
    setNotice(
      `SLA Watchdog scanned ${summary.scanned} pending cases: ${summary.overdueCount} overdue, ${summary.approachingCount} approaching deadline, ${summary.escalatedCases.length} auto-escalated, and ${summary.alertsCreated} new alert(s) dispatched.`,
    )
    if (summary.escalatedCases.length > 0 || summary.alertsCreated > 0) {
      await dispatchPwaNotification(
        'AICTE SLA Watchdog Sweep Complete',
        `${summary.overdueCount} overdue · ${summary.escalatedCases.length} escalated · ${summary.alertsCreated} alert(s) dispatched.`,
        '/notifications',
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Geo-Heatmap & Automated SLA Watchdog"
        subtitle="National & Regional Office complaint hotspot intelligence paired with automated Citizen's Charter SLA enforcement and escalation."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {notifPerm !== 'granted' && notifPerm !== 'unsupported' ? (
              <Button variant="secondary" onClick={() => void handleEnablePush()} className="flex items-center gap-1.5">
                <BellRing size={14} />
                <span>Enable PWA Alerts</span>
              </Button>
            ) : notifPerm === 'granted' ? (
              <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-1.5 text-[11px] font-bold text-[#15803d]">
                <BellRing size={13} />
                <span>PWA Alerts Active</span>
              </span>
            ) : null}
            <Button onClick={() => void handleRunSweep()} className="flex items-center gap-1.5">
              <Zap size={14} />
              <span>Run SLA Watchdog Sweep</span>
            </Button>
          </div>
        }
      />

      <ActionNotice message={notice} onDismiss={() => setNotice(null)} />

      {/* SLA Watchdog Command Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[3px] border border-[#cbd5e1] border-l-4 border-l-[#003366] bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[#64748b]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Pending Cases Scanned</span>
            <Activity size={16} className="text-[#003366]" />
          </div>
          <p className="mt-1.5 text-[28px] font-black text-[#003366] font-mono leading-none">
            {evaluation.scannedCount}
          </p>
          <p className="mt-1 text-[11px] text-[#64748b]">
            {evaluation.withinCount} comfortably within SLA
          </p>
        </div>

        <div
          onClick={() => setWatchdogTab('overdue')}
          className="rounded-[3px] border border-[#fecaca] border-l-4 border-l-[#b91c1c] bg-[#fff5f5] p-3.5 shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#b91c1c]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Overdue SLA Breaches</span>
            <ShieldAlert size={16} />
          </div>
          <p className="mt-1.5 text-[28px] font-black text-[#b91c1c] font-mono leading-none">
            {evaluation.overdue.length}
          </p>
          <p className="mt-1 text-[11px] text-[#991b1b] font-semibold">
            Past Citizen&apos;s Charter disposal date
          </p>
        </div>

        <div
          onClick={() => setWatchdogTab('approaching')}
          className="rounded-[3px] border border-[#fde68a] border-l-4 border-l-[#f59e0b] bg-[#fffbeb] p-3.5 shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#b45309]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Approaching Warning Window</span>
            <Clock size={16} />
          </div>
          <p className="mt-1.5 text-[28px] font-black text-[#b45309] font-mono leading-none">
            {evaluation.approaching.length}
          </p>
          <p className="mt-1 text-[11px] text-[#92400e] font-semibold">
            Within configured rule warning window
          </p>
        </div>

        <div
          onClick={() => setWatchdogTab('escalate')}
          className="rounded-[3px] border border-[#ddd6fe] border-l-4 border-l-[#7c3aed] bg-[#faf5ff] p-3.5 shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#5b21b6]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Auto-Escalation Ready</span>
            <AlertTriangle size={16} />
          </div>
          <p className="mt-1.5 text-[28px] font-black text-[#5b21b6] font-mono leading-none">
            {evaluation.autoEscalateCandidates.length}
          </p>
          <p className="mt-1 text-[11px] text-[#6d28d9] font-semibold">
            Critical or 14+ days overdue unescalated
          </p>
        </div>
      </div>

      {/* Section 1: Interactive India Geo-Heatmap */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-bold text-[#003366] uppercase tracking-wide flex items-center gap-2">
            <MapPin size={18} className="text-[#ff9933]" />
            1. India Institutional Risk &amp; Grievance Geo-Heatmap
          </h2>
          <span className="text-[11px] font-semibold text-[#64748b]">
            {scopedInstitutions.length} institution(s) in current jurisdiction
          </span>
        </div>
        <IndiaGeoHeatmap
          institutions={snapshot.institutions}
          cases={scopedCases}
          links={snapshot.links}
          profile={profile}
        />
      </section>

      {/* Section 2: Automated SLA Watchdog Queue */}
      <section className="rounded-[3px] border border-[#cbd5e1] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3">
          <div>
            <h2 className="text-[16px] font-bold text-[#003366] uppercase tracking-wide flex items-center gap-2">
              <Zap size={18} className="text-[#b91c1c]" />
              2. Automated SLA Watchdog Queue
            </h2>
            <p className="text-[12px] text-[#64748b]">
              Evaluates active cases against Citizen&apos;s Charter SLA rules, dispatches deduplicated officer alerts, and escalates breached critical files.
            </p>
          </div>
          <label className="flex items-center gap-2 text-[12px] font-semibold text-[#334155] bg-[#f8fafc] px-3 py-1.5 rounded border border-[#cbd5e1] cursor-pointer">
            <input
              type="checkbox"
              checked={autoEscalate}
              onChange={(e) => setAutoEscalate(e.target.checked)}
              className="rounded text-[#003366]"
            />
            <span>Auto-escalate Critical / 14d+ Overdue on Sweep</span>
          </label>
        </div>

        {lastSweep ? (
          <div className="rounded-[3px] border border-[#bfdbfe] bg-[#eff6ff] p-3 text-[12px] text-[#1e40af] flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 size={15} className="text-[#2563eb]" />
              Last Watchdog Sweep: Scanned <strong>{lastSweep.scanned}</strong> cases · Escalated{' '}
              <strong>{lastSweep.escalatedCases.length}</strong> · Dispatched{' '}
              <strong>{lastSweep.alertsCreated}</strong> deduplicated alert(s)
            </span>
            <span className="font-mono text-[11px]">
              Logged to SHA-256 Audit Trail
            </span>
          </div>
        ) : null}

        {/* Queue Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setWatchdogTab('overdue')}
            className={`px-3.5 py-1.5 rounded-[3px] text-[12px] font-bold transition cursor-pointer ${
              watchdogTab === 'overdue'
                ? 'bg-[#b91c1c] text-white'
                : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
            }`}
          >
            Overdue Breaches ({evaluation.overdue.length})
          </button>
          <button
            type="button"
            onClick={() => setWatchdogTab('approaching')}
            className={`px-3.5 py-1.5 rounded-[3px] text-[12px] font-bold transition cursor-pointer ${
              watchdogTab === 'approaching'
                ? 'bg-[#d97706] text-white'
                : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
            }`}
          >
            Approaching Deadline ({evaluation.approaching.length})
          </button>
          <button
            type="button"
            onClick={() => setWatchdogTab('escalate')}
            className={`px-3.5 py-1.5 rounded-[3px] text-[12px] font-bold transition cursor-pointer ${
              watchdogTab === 'escalate'
                ? 'bg-[#5b21b6] text-white'
                : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
            }`}
          >
            Auto-Escalate Candidates ({evaluation.autoEscalateCandidates.length})
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-[3px] border border-[#cbd5e1]">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#003366] text-white text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="px-3.5 py-2.5">Case ID</th>
                <th className="px-3 py-2.5">Institution &amp; State</th>
                <th className="px-3 py-2.5">Bureau / Officer</th>
                <th className="px-3 py-2.5">Priority &amp; Status</th>
                <th className="px-3 py-2.5">SLA Deadline</th>
                <th className="px-3 py-2.5">Watchdog Diagnostic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {activeItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#64748b]">
                    No cases currently in this SLA Watchdog bucket.
                  </td>
                </tr>
              ) : (
                activeItems.map((item) => (
                  <tr key={item.complaint.id} className="hover:bg-[#f8fafc] transition">
                    <td className="px-3.5 py-3">
                      <Link
                        to={`/complaints/${item.complaint.id}`}
                        className="font-mono font-bold text-[#003366] hover:underline block"
                      >
                        {item.complaint.case_id}
                      </Link>
                      <span className="text-[11px] text-[#64748b] line-clamp-1">
                        {item.complaint.complaint_category}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-semibold text-[#1e293b] block">
                        {item.institution?.institution_name ?? '—'}
                      </span>
                      <span className="text-[11px] text-[#64748b]">
                        {item.institution?.state} · {item.institution?.region} Region
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-bold text-[#003366] block">{item.bureau?.code ?? '—'}</span>
                      <span className="text-[11px] text-[#64748b]">
                        {item.assignedOfficer?.full_name ?? 'Unassigned'}
                      </span>
                    </td>
                    <td className="px-3 py-3 space-y-1">
                      <div><PriorityBadge priority={item.complaint.priority} /></div>
                      <div><StatusBadge status={item.complaint.status} /></div>
                    </td>
                    <td className="px-3 py-3 font-mono text-[12px]">
                      <div>{formatDate(item.complaint.expected_disposal_date)}</div>
                      <div className="mt-1">
                        <SlaBadge state={item.status} />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-[12px]">
                      {item.status === 'OVERDUE' ? (
                        <span className="font-bold text-[#b91c1c] block">
                          Overdue by {item.daysOverdue} day(s)
                        </span>
                      ) : (
                        <span className="font-bold text-[#b45309] block">
                          {item.daysLeft} day(s) left (warn ≤ {item.warningWindowDays}d)
                        </span>
                      )}
                      {item.autoEscalateCandidate ? (
                        <span className="inline-block mt-1 bg-[#faf5ff] text-[#5b21b6] border border-[#ddd6fe] px-1.5 py-0.5 rounded text-[10px] font-bold">
                          Auto-Escalate Ready
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
