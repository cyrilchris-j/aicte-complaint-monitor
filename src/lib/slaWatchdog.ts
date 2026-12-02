/**
 * Automated SLA Watchdog Engine for AICTE CaseSync
 * Evaluates pending complaints against configured SlaRule rows, detects approaching
 * and breached Citizen's Charter deadlines, identifies auto-escalation candidates,
 * and dispatches browser/PWA notifications when granted.
 */

import { differenceInCalendarDays, parseISO } from 'date-fns'
import type { Bureau, ComplaintCase, Institution, Profile, SlaRule } from '../types'
import { isPendingStatus, matchSlaRule } from './utils'

export type WatchdogStatus = 'OVERDUE' | 'APPROACHING' | 'WITHIN'

export interface WatchdogCaseItem {
  complaint: ComplaintCase
  institution: Institution | undefined
  bureau: Bureau | undefined
  assignedOfficer: Profile | undefined
  status: WatchdogStatus
  daysLeft: number
  daysOverdue: number
  warningWindowDays: number
  allowedDays: number
  autoEscalateCandidate: boolean
}

export interface WatchdogEvaluation {
  scannedCount: number
  overdue: WatchdogCaseItem[]
  approaching: WatchdogCaseItem[]
  withinCount: number
  autoEscalateCandidates: WatchdogCaseItem[]
  evaluatedAt: string
}

export function evaluateSlaWatchdog(args: {
  cases: ComplaintCase[]
  institutions: Institution[]
  bureaus: Bureau[]
  profiles: Profile[]
  slaRules: SlaRule[]
  now?: Date
}): WatchdogEvaluation {
  const now = args.now ?? new Date()
  const instMap = new Map(args.institutions.map((i) => [i.id, i]))
  const bureauMap = new Map(args.bureaus.map((b) => [b.id, b]))
  const profMap = new Map(args.profiles.map((p) => [p.id, p]))

  const overdue: WatchdogCaseItem[] = []
  const approaching: WatchdogCaseItem[] = []
  const autoEscalateCandidates: WatchdogCaseItem[] = []
  let withinCount = 0
  let scannedCount = 0

  for (const c of args.cases) {
    if (!isPendingStatus(c.status)) continue
    scannedCount += 1

    const rule = matchSlaRule(args.slaRules, c.complaint_category, c.priority)
    const warningWindowDays = rule?.warning_days ?? 5
    const allowedDays = rule?.allowed_days ?? 30
    const daysLeft = differenceInCalendarDays(parseISO(c.expected_disposal_date), now)
    const daysOverdue = daysLeft < 0 ? Math.abs(daysLeft) : 0

    let status: WatchdogStatus = 'WITHIN'
    if (daysLeft < 0) status = 'OVERDUE'
    else if (daysLeft <= warningWindowDays) status = 'APPROACHING'

    const autoEscalateCandidate =
      status === 'OVERDUE' &&
      c.status !== 'ESCALATED' &&
      (c.priority === 'CRITICAL' || daysOverdue >= 14)

    const item: WatchdogCaseItem = {
      complaint: c,
      institution: instMap.get(c.institution_id),
      bureau: bureauMap.get(c.bureau_id),
      assignedOfficer: c.assigned_officer_id ? profMap.get(c.assigned_officer_id) : undefined,
      status,
      daysLeft,
      daysOverdue,
      warningWindowDays,
      allowedDays,
      autoEscalateCandidate,
    }

    if (status === 'OVERDUE') {
      overdue.push(item)
      if (autoEscalateCandidate) autoEscalateCandidates.push(item)
    } else if (status === 'APPROACHING') {
      approaching.push(item)
    } else {
      withinCount += 1
    }
  }

  overdue.sort((a, b) => b.daysOverdue - a.daysOverdue)
  approaching.sort((a, b) => a.daysLeft - b.daysLeft)

  return {
    scannedCount,
    overdue,
    approaching,
    withinCount,
    autoEscalateCandidates,
    evaluatedAt: now.toISOString(),
  }
}

export async function requestBrowserAlertPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  return Notification.requestPermission()
}

export async function dispatchPwaNotification(
  title: string,
  body: string,
  targetUrl = '/geo',
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission !== 'granted') return false

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/')
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: 'aicte-sla-watchdog',
          data: { url: targetUrl },
        })
        return true
      }
    }
    new Notification(title, {
      body,
      icon: '/icons/icon-192.png',
      tag: 'aicte-sla-watchdog',
    })
    return true
  } catch {
    return false
  }
}
