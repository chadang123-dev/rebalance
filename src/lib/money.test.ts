import { describe, expect, it } from 'vitest'
import { formatCompact, formatPp, parseAmount } from './money'

describe('parseAmount', () => {
  it('콤마/원/공백 제거', () => {
    expect(parseAmount('12,500,000')).toBe(12_500_000)
    expect(parseAmount('12 500 000원')).toBe(12_500_000)
    expect(parseAmount('')).toBe(0)
  })
  it('만/억 단위', () => {
    expect(parseAmount('2340만')).toBe(23_400_000)
    expect(parseAmount('2.34억')).toBe(234_000_000)
    expect(parseAmount('1억 2340만')).toBe(123_400_000)
    expect(parseAmount('1억2340만5000')).toBe(123_405_000)
  })
  it('달러 소수', () => {
    expect(parseAmount('$3,200.55')).toBeCloseTo(3200.55)
  })
  it('잘못된 입력은 null', () => {
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('12a')).toBeNull()
  })
})

describe('format', () => {
  it('compact', () => {
    expect(formatCompact(123_400_000)).toBe('1.23억')
    expect(formatCompact(23_400_000)).toBe('2,340만')
  })
  it('pp', () => {
    expect(formatPp(5.04)).toBe('+5.0%p')
    expect(formatPp(-0.01)).toBe('0.0%p')
  })
})
