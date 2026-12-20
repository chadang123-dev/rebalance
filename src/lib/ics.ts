import type { ScheduleRule } from './types'
import { describeRule } from './schedule'

function ymd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

export function rrule(rule: ScheduleRule): string {
  switch (rule.kind) {
    case 'monthly':
      return `FREQ=MONTHLY;BYMONTHDAY=${rule.day}`
    case 'quarterly':
      return `FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=${rule.day}`
    case 'semiannual':
      return `FREQ=MONTHLY;INTERVAL=6;BYMONTHDAY=${rule.day}`
    case 'yearly':
      return `FREQ=YEARLY;BYMONTH=${rule.month};BYMONTHDAY=${rule.day}`
    case 'days':
      return `FREQ=DAILY;INTERVAL=${Math.max(1, rule.days)}`
  }
}

/** 하루 종일 반복 일정 + 3일 전 09:00, 당일 09:00 알람 */
export function buildIcs(rule: ScheduleRule, firstDue: Date, now = new Date()): string {
  const end = new Date(firstDue.getFullYear(), firstDue.getMonth(), firstDue.getDate() + 1)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//rebalance//personal//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:rebalance-${ymd(firstDue)}-${now.getTime()}@rebalance.local`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${ymd(firstDue)}`,
    `DTEND;VALUE=DATE:${ymd(end)}`,
    `RRULE:${rrule(rule)}`,
    'SUMMARY:📈 포트폴리오 리밸런싱',
    `DESCRIPTION:${describeRule(rule)} 리밸런싱 날입니다. 앱에서 잔고를 입력하고 실행표를 확인하세요.`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:리밸런싱 3일 전',
    'TRIGGER:-P2DT15H',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:오늘 리밸런싱',
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.join('\r\n') + '\r\n'
}

export function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
