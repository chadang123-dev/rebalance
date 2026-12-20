import type { Currency } from './types'

const UNIT: Record<string, number> = { 억: 1e8, 만: 1e4, 천: 1e3 }

/**
 * "12,500,000", "2340만", "2.34억", "1억 2340만", "$3,200.5" 같은 입력을 숫자로 바꾼다.
 * 해석할 수 없으면 null.
 */
export function parseAmount(raw: string): number | null {
  const s = raw.replace(/[,\s원$₩]/g, '').trim()
  if (s === '') return 0
  if (/[억만천]/.test(s)) {
    const re = /(\d+(?:\.\d+)?)([억만천]?)/g
    let total = 0
    let consumed = ''
    let m: RegExpExecArray | null
    while ((m = re.exec(s)) !== null) {
      total += parseFloat(m[1]) * (m[2] ? UNIT[m[2]] : 1)
      consumed += m[0]
    }
    if (consumed !== s) return null
    return Math.round(total)
  }
  if (!/^-?\d*\.?\d*$/.test(s) || s === '.' || s === '-') return null
  return parseFloat(s)
}

export function formatNumber(n: number, maxFraction = 0): string {
  if (!Number.isFinite(n)) return '0'
  return n.toLocaleString('ko-KR', { maximumFractionDigits: maxFraction })
}

export function formatKRW(n: number): string {
  return `${formatNumber(Math.round(n))}원`
}

export function formatUSD(n: number): string {
  return `$${formatNumber(n, 2)}`
}

export function formatMoney(n: number, currency: Currency): string {
  return currency === 'USD' ? formatUSD(n) : formatKRW(n)
}

/** 카드용 짧은 표기: 1.23억 / 2,340만 / 9,800원 */
export function formatCompact(n: number): string {
  const sign = n < 0 ? '-' : ''
  const a = Math.abs(n)
  if (a >= 1e8) return `${sign}${formatNumber(a / 1e8, 2)}억`
  if (a >= 1e4) return `${sign}${formatNumber(Math.round(a / 1e4))}만`
  return `${sign}${formatNumber(Math.round(a))}원`
}

export function formatPct(n: number, digits = 1): string {
  return `${n.toFixed(digits)}%`
}

export function formatPp(n: number): string {
  const v = Math.abs(n) < 0.05 ? 0 : n
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%p`
}

export function toKRW(value: number, currency: Currency, fx: number): number {
  return currency === 'USD' ? value * fx : value
}
