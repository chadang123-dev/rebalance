import { describe, expect, it } from 'vitest'
import { diffDays, nextDue, nextOccurrence, parseISO, todayISO } from './schedule'
import { buildIcs, rrule } from './ics'

const iso = (d: Date) => todayISO(d)

describe('nextOccurrence', () => {
  it('매월', () => {
    expect(iso(nextOccurrence({ kind: 'monthly', day: 10 }, parseISO('2026-12-05'), true))).toBe('2026-12-10')
    expect(iso(nextOccurrence({ kind: 'monthly', day: 10 }, parseISO('2026-12-10'), false))).toBe('2027-01-10')
    expect(iso(nextOccurrence({ kind: 'monthly', day: 10 }, parseISO('2026-12-10'), true))).toBe('2026-12-10')
  })
  it('분기/반기/연', () => {
    expect(iso(nextOccurrence({ kind: 'quarterly', day: 1 }, parseISO('2026-12-20'), true))).toBe('2027-03-01')
    expect(iso(nextOccurrence({ kind: 'semiannual', day: 15 }, parseISO('2026-07-01'), true))).toBe('2026-12-15')
    expect(iso(nextOccurrence({ kind: 'yearly', month: 1, day: 2 }, parseISO('2026-12-20'), true))).toBe('2027-01-02')
  })
})

describe('nextDue', () => {
  it('완료 기록 없음 → 시작일 이후 첫 예정일', () => {
    expect(iso(nextDue({ kind: 'quarterly', day: 1 }, null, '2026-12-20'))).toBe('2027-03-01')
  })
  it('예정일 며칠 전에 완료해도 그 회차는 끝난 것', () => {
    expect(iso(nextDue({ kind: 'monthly', day: 1 }, '2026-11-28', '2026-01-01'))).toBe('2027-01-01')
    expect(iso(nextDue({ kind: 'quarterly', day: 1 }, '2027-02-27', '2026-01-01'))).toBe('2027-06-01')
  })
  it('N일마다', () => {
    expect(iso(nextDue({ kind: 'days', days: 45 }, '2026-12-01', '2026-01-01'))).toBe('2027-01-15')
  })
  it('diffDays', () => {
    expect(diffDays(parseISO('2027-01-01'), parseISO('2026-12-20'))).toBe(12)
  })
})

describe('ics', () => {
  it('RRULE', () => {
    expect(rrule({ kind: 'quarterly', day: 1 })).toBe('FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=1')
    expect(rrule({ kind: 'days', days: 30 })).toBe('FREQ=DAILY;INTERVAL=30')
  })
  it('파일 형식', () => {
    const t = buildIcs({ kind: 'monthly', day: 5 }, parseISO('2027-01-05'), new Date('2026-12-20T00:00:00Z'))
    expect(t).toContain('DTSTART;VALUE=DATE:20270105')
    expect(t).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=5')
    expect(t).toContain('TRIGGER:-P2DT15H')
    expect(t.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
  })
})
