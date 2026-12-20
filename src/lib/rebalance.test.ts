import { describe, expect, it } from 'vitest'
import { buildAssets, CASH_ID, driftAlerts, execute, levels, needsRebalance, planDeposit, planInner, planStandard, tradeSummary } from './rebalance'
import { DEFAULT_SETTINGS } from './defaults'
import type { Holding } from './types'

const H = (id: string, targetPct: number, value: number, extra: Partial<Holding> = {}): Holding => ({
  id, name: id, currency: 'KRW', targetPct, value, ...extra,
})

describe('buildAssets', () => {
  it('주식 내부 비중을 전체 비중으로 환산', () => {
    const a = buildAssets([H('A', 40, 0), H('B', 60, 0)], { krw: 0, usd: 0 }, DEFAULT_SETTINGS)
    expect(a[0].weight).toBeCloseTo(0.3)
    expect(a[1].weight).toBeCloseTo(0.45)
    expect(a.find((x) => x.id === CASH_ID)!.weight).toBeCloseTo(0.25)
  })
  it('USD 종목과 USD 현금 환산', () => {
    const s = { ...DEFAULT_SETTINGS, useUsd: true, fxRate: 1000 }
    const a = buildAssets([H('Q', 100, 10, { currency: 'USD' })], { krw: 0, usd: 5 }, s)
    expect(a[0].current).toBe(10_000)
    expect(a[1].current).toBe(5_000)
  })
})

describe('planStandard', () => {
  const assets = buildAssets([H('A', 50, 600), H('B', 50, 300)], { krw: 100, usd: 0 }, DEFAULT_SETTINGS)
  const plan = planStandard(assets)
  it('매수/매도 합계 = 0, 목표 비중 달성', () => {
    const sum = plan.rows.reduce((s, r) => s + r.amount, 0)
    expect(sum).toBeCloseTo(0)
    plan.rows.forEach((r) => expect(r.current + r.amount).toBeCloseTo(r.target))
  })
  it('금액과 괴리', () => {
    const [a, b, cash] = plan.rows
    expect(a.amount).toBeCloseTo(-225) // 목표 375
    expect(b.amount).toBeCloseTo(75)
    expect(cash.amount).toBeCloseTo(150)
    expect(a.driftPp).toBeCloseTo(22.5)
    expect(plan.maxDrift!.id).toBe('A')
    expect(needsRebalance(plan, 5)).toBe(true)
  })
  it('주수 모드: 내림한 주수', () => {
    const s = { ...DEFAULT_SETTINGS, inputMode: 'shares' as const }
    const p = planStandard(buildAssets([H('A', 50, 600, { price: 100 }), H('B', 50, 300, { price: 70 })], { krw: 100, usd: 0 }, s))
    expect(p.rows[0].shares).toBe(-2) // -225 / 100
    expect(p.rows[1].shares).toBe(1) // 75 / 70
  })
})

describe('planDeposit', () => {
  it('매도 없이 입금액만 배분, 합계 = 입금액', () => {
    const assets = buildAssets([H('A', 50, 600), H('B', 50, 300)], { krw: 100, usd: 0 }, DEFAULT_SETTINGS)
    const p = planDeposit(assets, 200)
    expect(p.rows.every((r) => r.amount >= -1e-9)).toBe(true)
    expect(p.rows.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(200)
    expect(p.rows[0].amount).toBeCloseTo(0) // 과대 종목은 매수 없음
  })
  it('입금이 충분하면 정확히 목표 비중', () => {
    const assets = buildAssets([H('A', 50, 100), H('B', 50, 100)], { krw: 0, usd: 0 }, DEFAULT_SETTINGS)
    const p = planDeposit(assets, 200) // 새 총액 400 → A 150, B 150, 현금 100
    expect(p.rows[0].amount).toBeCloseTo(50)
    expect(p.rows[1].amount).toBeCloseTo(50)
    expect(p.rows[2].amount).toBeCloseTo(100)
  })
  it('부족할 때는 가장 모자란 것부터', () => {
    const assets = buildAssets([H('A', 50, 375), H('B', 50, 0)], { krw: 250, usd: 0 }, DEFAULT_SETTINGS)
    const p = planDeposit(assets, 100)
    expect(p.rows[1].amount).toBeCloseTo(100)
    expect(p.rows[0].amount).toBeCloseTo(0)
    expect(p.rows[2].amount).toBeCloseTo(0)
  })
})

describe('levels (두 단계 분리)', () => {
  // 주식 80 : 현금 20 목표, 주식 안 A 80 / B 20
  const s = { ...DEFAULT_SETTINGS, stockPct: 80 }
  const assets = buildAssets([H('A', 80, 600), H('B', 20, 200)], { krw: 200, usd: 0 }, s)
  const lv = levels(planStandard(assets))
  it('1단계: 주식 전체 vs 현금 (전체 자산 기준)', () => {
    expect(lv.stock.currentPct).toBeCloseTo(80)
    expect(lv.stock.targetPct).toBeCloseTo(80)
    expect(lv.stock.driftPp).toBeCloseTo(0)
    expect(lv.cash.currentPct).toBeCloseTo(20)
  })
  it('2단계: 주식 안에서 종목 비중 (주식 = 100%)', () => {
    expect(lv.items[0].inCurrentPct).toBeCloseTo(75)
    expect(lv.items[0].inTargetPct).toBeCloseTo(80)
    expect(lv.items[0].inDriftPp).toBeCloseTo(-5)
    expect(lv.items[1].inTargetPct).toBeCloseTo(20)
    expect(lv.maxInner!.id).toBe('A')
  })
  it('종목 매매 합계 = 1단계 주식 금액', () => {
    expect(lv.items.reduce((a, r) => a + r.amount, 0)).toBeCloseTo(lv.stock.amount)
    expect(lv.items[0].amount).toBeCloseTo(40) // 목표 640
  })
  it('경고는 단계별로 판단', () => {
    expect(driftAlerts(lv, 1000, 5)).toEqual({ classOver: false, innerOver: true })
  })
})

describe('주식 내부만 리밸런싱', () => {
  it('현금은 그대로, 매도 합계 = 매수 합계', () => {
    const assets = buildAssets([H('A', 50, 700), H('B', 50, 300)], { krw: 500, usd: 0 }, DEFAULT_SETTINGS)
    const p = planInner(assets)
    const cash = p.rows.find((r) => r.isCash)!
    expect(cash.amount).toBeCloseTo(0)
    expect(p.rows[0].amount).toBeCloseTo(-200)
    expect(p.rows[1].amount).toBeCloseTo(200)
  })
})

describe('execute (실제 주문 단위)', () => {
  const s = { ...DEFAULT_SETTINGS, inputMode: 'shares' as const }
  const mk = () => buildAssets([H('A', 50, 6000, { price: 100 }), H('B', 50, 3000, { price: 70 })], { krw: 1000, usd: 0 }, s)
  it('정수 주수: 매도 먼저 정렬, 잔여 현금과 실행 후 비중', () => {
    const plan = planStandard(mk()) // 총 10000, A 목표 3750, B 3750, 현금 2500
    const ex = execute(plan, levels(plan), 'whole', 1)
    expect(ex.rows[0].id).toBe('A')
    expect(ex.rows[0].execShares).toBe(-23) // -2250/100 = -22.5 → 반올림 -23
    expect(ex.rows[1].execShares).toBe(10) // 750/70 = 10.7 → 내림 10
    expect(ex.cashAfter).toBeCloseTo(1000 + 2300 - 700)
    expect(ex.totalAfter).toBeCloseTo(10000)
    expect(ex.rows[0].inAfterPct + ex.rows[1].inAfterPct).toBeCloseTo(100)
  })
  it('소수점 허용: 목표에 거의 정확히', () => {
    const plan = planStandard(mk())
    const ex = execute(plan, levels(plan), 'fractional', 1)
    expect(ex.rows.find((r) => r.id === 'B')!.execShares).toBeCloseTo(10.7143, 4)
    expect(ex.cashAfter).toBeCloseTo(2500, 0)
  })
  it('정수 주수에서 현금이 모자라면 매수를 줄임', () => {
    const assets = buildAssets([H('A', 100, 0, { price: 300 })], { krw: 1000, usd: 0 }, { ...s, stockPct: 100 })
    const plan = planStandard(assets) // A 1000원어치 매수 → 3주(900)
    const ex = execute(plan, levels(plan), 'whole', 1)
    expect(ex.rows[0].execShares).toBe(3)
    expect(ex.cashAfter).toBeCloseTo(100)
  })
  it('매매 요약', () => {
    const plan = planStandard(mk())
    const txt = tradeSummary(execute(plan, levels(plan), 'whole', 1), (n) => `${Math.round(n)}원`)
    expect(txt).toBe('[매도] A 23주 (−2300원)\n[매수] B 10주 (+700원)')
  })
})
