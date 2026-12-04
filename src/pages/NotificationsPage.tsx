import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getSnapshot, markAllNotificationsRead, markNotificationRead, runSlaWatchdogSweep, subscribe } from '../demo/store'
import { dispatchPwaNotification, requestBrowserAlertPermission } from '../lib/slaWatchdog'
import { ActionNotice, Button, EmptyState, PageHeader } from '../components/ui'
import { formatDateTime } from '../lib/utils'
import { BellRing, Zap } from 'lucide-react'

export function NotificationsPage() {
  const { profile } = useAuth()
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [filter, setFilter] = useState('ALL')
  const [notice, setNotice] = useState<string | null>(null)
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  )
  if (!profile) return null
  const list = snapshot.notifications
    .filter((n) => n.user_id === profile.id)
    .filter((n) => (filter === 'ALL' ? true : filter === 'UNREAD' ? !n.read : n.notification_type === filter))
  const types = ['ALL', 'UNREAD', 'SLA', 'ESCALATION', 'HEARING', 'INSPECTION', 'OVERLAP', 'TRANSFER', 'ASSIGNMENT', 'RESPONSE', 'NEW_CASE']

  const handleSweep = async () => {
    const res = runSlaWatchdogSweep(profile, { autoEscalate: true })
    setNotice(
      `SLA Watchdog scanned ${res.scanned} active cases: ${res.overdueCount} overdue, ${res.approachingCount} approaching deadline, ${res.escalatedCases.length} escalated, ${res.alertsCreated} new alert(s) created.`,
    )
    if (res.alertsCreated > 0 || res.escalatedCases.length > 0) {
      await dispatchPwaNotification(
        'AICTE SLA Watchdog Alert',
        `${res.overdueCount} overdue · ${res.escalatedCases.length} escalated · ${res.alertsCreated} new alert(s).`,
        '/notifications',
      )
    }
  }

  const handleEnableBrowserAlerts = async () => {
    const perm = await requestBrowserAlertPermission()
    setNotifPerm(perm)
    if (perm === 'granted') {
      await dispatchPwaNotification('AICTE PWA Alerts Enabled', 'SLA Watchdog and escalation alerts will now appear on this device.', '/notifications')
      setNotice('Browser / PWA alerts enabled.')
    } else if (perm === 'denied') {
      setNotice('Browser notifications are blocked in site settings.')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Alerts & notifications"
        subtitle="Real-time SLA Watchdog warnings, Bureau transfers, escalation orders, and cross-bureau overlap alerts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {notifPerm !== 'granted' && notifPerm !== 'unsupported' ? (
              <Button variant="secondary" onClick={() => void handleEnableBrowserAlerts()} className="flex items-center gap-1.5">
                <BellRing size={14} />
                <span>Enable PWA Alerts</span>
              </Button>
            ) : null}
            <Button onClick={() => void handleSweep()} className="flex items-center gap-1.5">
              <Zap size={14} />
              <span>Run SLA Watchdog</span>
            </Button>
            <Button variant="secondary" onClick={() => markAllNotificationsRead(profile.id)}>
              Mark all read
            </Button>
          </div>
        }
      />
      <ActionNotice message={notice} onDismiss={() => setNotice(null)} />
      <div className="mb-3 flex flex-wrap gap-2">
        {types.map((t) => (
          <button
            key={t}
            className={`rounded-sm border px-3 py-1 text-[12px] font-semibold ${filter === t ? 'border-brand bg-soft text-brand' : 'border-line'}`}
            onClick={() => setFilter(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <EmptyState title="No notifications" body="SLA, overlap and transfer alerts for your role will appear here." />
      ) : (
        <ul className="space-y-2">
          {list.map((n) => (
            <li key={n.id} className={`rounded-sm border bg-white p-3 app-shadow ${n.read ? 'border-line' : 'border-brand'}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-navy">{n.title}</p>
                  <p className="text-[13px]">{n.message}</p>
                  <p className="text-[12px] text-muted">{formatDateTime(n.created_at)} · {n.notification_type}</p>
                  {n.case_id ? (
                    <Link className="text-[13px] font-semibold text-brand" to={`/complaints/${n.case_id}`} onClick={() => markNotificationRead(n.id)}>
                      Open case
                    </Link>
                  ) : null}
                </div>
                {!n.read ? (
                  <Button variant="ghost" onClick={() => markNotificationRead(n.id)}>
                    Mark read
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
