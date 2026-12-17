// Notifiche desktop della scansione della coda: una per categoria, solo quando l'insieme degli item
// cambia (impronta stabile). Adattata (MIT) da rengaryang/orca-review-board v0.2.6 (src/osaNotify.ts).
import { createHash } from 'node:crypto'
import type { ScanItem, ScanSummary } from './osa'

export type NotificationCategory = 'blocked' | 'unanswered' | 'overduePending' | 'failed' | 'noRouter'

const CATEGORIES: readonly NotificationCategory[] = ['blocked', 'unanswered', 'overduePending', 'failed', 'noRouter']

const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  blocked: 'blocked tasks need a decision',
  unanswered: 'messages are waiting for your reply',
  overduePending: 'pending tasks passed their review date',
  failed: 'failed tasks need attention',
  noRouter: 'runs have no Router bound'
}

const CATEGORY_KIND: Record<NotificationCategory, ScanItem['kind']> = {
  blocked: 'blocked',
  unanswered: 'unanswered',
  overduePending: 'overdue-pending',
  failed: 'failed',
  noRouter: 'no-router'
}

export interface ScanNotificationSettings {
  notifyOnBlocked: boolean
  notifyOnOverdue: boolean
  notifyOnFailed: boolean
}

function categoryEnabled(category: NotificationCategory, settings: ScanNotificationSettings): boolean {
  if (category === 'blocked' || category === 'unanswered') return settings.notifyOnBlocked
  if (category === 'overduePending' || category === 'noRouter') return settings.notifyOnOverdue
  return settings.notifyOnFailed
}

/** Impronta stabile per categoria: finché la coda non cambia non si ripete la notifica. */
export function fingerprintItems(items: readonly ScanItem[]): string {
  if (!items.length) return ''
  const keys = items.map((item) => item.key).sort()
  return createHash('sha256').update(keys.join('\n')).digest('hex').slice(0, 32)
}

export function notificationBody(items: readonly ScanItem[]): string {
  const lines = items.slice(0, 10).map((item) => {
    const detail = item.detail.replace(/\s+/g, ' ').trim()
    return `- ${item.title}${detail ? `: ${detail.slice(0, 120)}` : ''}`
  })
  if (items.length > lines.length) lines.push(`...and ${items.length - lines.length} more.`)
  return lines.join('\n').slice(0, 1000)
}

export interface ScanNotificationInput {
  summary: ScanSummary
  items: readonly ScanItem[]
  /** `null` al primo giro: si registra l'impronta senza avvisare. */
  previousNotified: Record<string, string> | null
  settings: ScanNotificationSettings
  notify: (title: string, body: string) => Promise<boolean>
}

export interface ScanNotificationResult {
  notified: Record<string, string>
  notificationCount: number
  warnings: string[]
}

export async function dispatchScanNotifications(input: ScanNotificationInput): Promise<ScanNotificationResult> {
  const notified: Record<string, string> = { ...(input.previousNotified || {}) }
  const warnings: string[] = []
  let notificationCount = 0
  const silentBaseline = input.previousNotified === null
  for (const category of CATEGORIES) {
    const kind = CATEGORY_KIND[category]
    const items = input.items.filter((item) => item.kind === kind)
    const fingerprint = fingerprintItems(items)
    if (!fingerprint) {
      notified[category] = ''
      continue
    }
    if (silentBaseline) {
      notified[category] = fingerprint
      continue
    }
    if (!categoryEnabled(category, input.settings)) continue
    if (notified[category] === fingerprint) continue
    let delivered = false
    try {
      delivered = await input.notify(`Regia · queue scan · ${CATEGORY_LABEL[category]}`, notificationBody(items))
    } catch {
      delivered = false
    }
    if (delivered) {
      notified[category] = fingerprint
      notificationCount += 1
    } else {
      warnings.push(`Desktop notification not delivered: ${CATEGORY_LABEL[category]}`)
    }
  }
  return { notified, notificationCount, warnings }
}
