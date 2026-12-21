import { beforeEach, describe, expect, it } from 'vitest'
import { mergePersisted, usePortfolio } from './portfolio'
import type { PriceFile } from '../lib/prices'

const file: PriceFile = {
  updatedAt: '2026-12-18T07:00:00Z',
  fx: { rate: 1347.256, at: '2026-12-18T07:00:00Z', source: 'test' },
  quotes: {
    '005930': { symbol: '005930.KS', price: 178100, currency: 'KRW', name: 'Samsung', at: '2026-12-18T06:30:00Z' },
    QQQ: { symbol: 'QQQ', price: 677.9, currency: 'USD', name: 'QQQ', at: '2026-12-18T21:00:00Z' },
  },
  missing: [],
}

describe('applyPrices', () => {
  beforeEach(() => usePortfolio.getState().resetAll())

  it('종목코드로 현재가·통화를 넣고 수량 × 현재가로 평가금액 계산, 환율 반영', () => {
    const s = usePortfolio.getState()
    s.addHolding({ name: '삼성', ticker: '005930', currency: 'KRW', targetPct: 50, value: 0, qty: 10, price: 0 })
    s.addHolding({ name: '나스닥', ticker: 'qqq', currency: 'KRW', targetPct: 50, value: 0, qty: 2, price: 0 })
    s.addHolding({ name: '코드없음', currency: 'KRW', targetPct: 0, value: 5000, qty: 1, price: 5000 })
    usePortfolio.getState().applyPrices(file)
    const [a, b, c] = usePortfolio.getState().holdings
    expect(a.price).toBe(178100)
    expect(a.value).toBe(1_781_000)
    expect(b.currency).toBe('USD') // 시세 통화로 바로잡음
    expect(b.value).toBeCloseTo(1355.8)
    expect(c.value).toBe(5000) // 코드 없는 종목은 그대로
    expect(usePortfolio.getState().settings.fxRate).toBe(1347.26)
  })

  it('코드 칸이 비어 있어도 종목명이 코드면 시세를 찾고 코드를 채움', () => {
    usePortfolio.getState().addHolding({ name: 'qqq', currency: 'KRW', targetPct: 100, value: 0, qty: 3, price: 0 })
    usePortfolio.getState().applyPrices(file)
    const h = usePortfolio.getState().holdings[0]
    expect(h.ticker).toBe('QQQ')
    expect(h.currency).toBe('USD')
    expect(h.value).toBeCloseTo(2033.7)
  })

  it('수량을 바꾸면 평가금액이 다시 계산됨', () => {
    const s = usePortfolio.getState()
    s.addHolding({ name: '삼성', ticker: '005930', currency: 'KRW', targetPct: 100, value: 0, qty: 1, price: 0 })
    usePortfolio.getState().applyPrices(file)
    const id = usePortfolio.getState().holdings[0].id
    usePortfolio.getState().updateHolding(id, { qty: 3, price: 178100 })
    expect(usePortfolio.getState().holdings[0].value).toBe(534_300)
  })
})

describe('완료 시 보유 현황 반영', () => {
  beforeEach(() => usePortfolio.getState().resetAll())
  it('수량 모드는 주수, 금액 모드는 금액, 현금은 원화로 반영', () => {
    const s = usePortfolio.getState()
    s.updateSettings({ fxRate: 1000 })
    s.addHolding({ name: 'A', currency: 'USD', targetPct: 50, value: 1000, qty: 10, price: 100 })
    s.addHolding({ name: 'B', currency: 'KRW', targetPct: 50, value: 50000 })
    s.setCash({ krw: 100000 })
    const [a, b] = usePortfolio.getState().holdings
    usePortfolio.getState().applyExecution(
      [
        { id: a.id, dShares: -3, dKRW: -300000 },
        { id: b.id, dKRW: 20000 },
      ],
      280000,
    )
    const st = usePortfolio.getState()
    expect(st.holdings[0].qty).toBe(7)
    expect(st.holdings[0].value).toBe(700)
    expect(st.holdings[1].value).toBe(70000)
    expect(st.cash.krw).toBe(380000)
  })
})

describe('하위 호환: 예전 저장 데이터', () => {
  it('v2 데이터(새 설정 없음)를 불러와도 기본값이 채워지고 기존 값 유지', () => {
    const old = { settings: { stockPct: 80, tolerance: 3 }, holdings: [{ id: 'x', name: 'QLD', currency: 'USD', targetPct: 100, value: 1 }], snapshots: [{ id: 's' }] }
    const st = mergePersisted(old, usePortfolio.getState())
    expect(st.settings.stockPct).toBe(80)
    expect(st.settings.tolerance).toBe(3)
    expect(st.settings.scope).toBe('combined')
    expect(st.settings.orderUnit).toBe('whole')
    expect(st.settings.theme).toBe('system')
    expect(st.holdings[0].name).toBe('QLD')
    expect(st.snapshots).toHaveLength(1)
    expect(typeof st.applyExecution).toBe('function')
  })
})
