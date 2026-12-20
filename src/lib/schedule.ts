import type { ScheduleRule } from './types'

const DAY = 86_400_000

export function todayISO(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function daysInMonth(y: number, m0: number): number {
  return new Date(y, m0 + 1, 0).getDate()
}

function dateAt(y: number, m0: number, day: number): Date {
  return new Date(y, m0, Math.min(day, daysInMonth(y, m0)))
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

export function diffDays(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((ua - ub) / DAY)
}

function months(rule: ScheduleRule): number[] | null {
  switch (rule.kind) {
    case 'monthly':
      return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    case 'quarterly':
      return [2, 5, 8, 11]
    case 'semiannual':
      return [5, 11]
    case 'yearly':
      return [rule.month - 1]
    default:
      return null
  }
}

function ruleDay(rule: ScheduleRule): number {
  return rule.kind === 'days' ? 1 : rule.day
}

/** 주기 길이(일) — 대략값. 완료 처리 시 "이번 회차를 끝낸 것"으로 볼 범위에 쓴다. */
export function periodDays(rule: ScheduleRule): number {
  switch (rule.kind) {
    case 'monthly':
      return 30
    case 'quarterly':
      return 91
    case 'semiannual':
      return 182
    case 'yearly':
      return 365
    case 'days':
      return Math.max(1, rule.days)
  }
}

/** from 이후(포함 여부 선택) 첫 예정일 */
export function nextOccurrence(rule: ScheduleRule, from: Date, inclusive: boolean): Date {
  if (rule.kind === 'days') return addDays(from, inclusive ? 0 : Math.max(1, rule.days))
  const ms = months(rule)!
  const day = ruleDay(rule)
  for (let k = 0; k < 30; k++) {
    const y = from.getFullYear() + Math.floor((from.getMonth() + k) / 12)
    const m0 = (from.getMonth() + k) % 12
    if (!ms.includes(m0)) continue
    const cand = dateAt(y, m0, day)
    const d = diffDays(cand, from)
    if (d > 0 || (inclusive && d === 0)) return cand
  }
  return addDays(from, periodDays(rule))
}

/**
 * 다음 리밸런싱 예정일.
 * - 완료 기록이 없으면: 시작일 이후(당일 포함) 첫 예정일
 * - 완료 기록이 있으면: 완료일 + 주기의 절반이 지난 뒤의 첫 예정일
 *   (예정일 며칠 전에 미리 끝내도 그 회차를 끝낸 것으로 본다)
 */
export function nextDue(rule: ScheduleRule, lastDone: string | null, startedAt: string): Date {
  if (!lastDone) return nextOccurrence(rule, parseISO(startedAt), true)
  const done = parseISO(lastDone)
  if (rule.kind === 'days') return addDays(done, Math.max(1, rule.days))
  return nextOccurrence(rule, addDays(done, Math.floor(periodDays(rule) / 2)), false)
}

export function dDayLabel(days: number): string {
  if (days === 0) return 'D-Day'
  return days > 0 ? `D-${days}` : `D+${-days}`
}

export function describeRule(rule: ScheduleRule): string {
  switch (rule.kind) {
    case 'monthly':
      return `매월 ${rule.day}일`
    case 'quarterly':
      return `분기별 (3·6·9·12월 ${rule.day}일)`
    case 'semiannual':
      return `반기별 (6·12월 ${rule.day}일)`
    case 'yearly':
      return `매년 ${rule.month}월 ${rule.day}일`
    case 'days':
      return `${rule.days}일마다`
  }
}
