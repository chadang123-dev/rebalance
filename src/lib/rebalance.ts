import type { Cash, Currency, Holding, Settings } from './types'
import { toKRW } from './money'

export const CASH_ID = '__cash__'

export interface Asset {
  id: string
  name: string
  currency: Currency
  /** 원화 환산 현재 금액 */
  current: number
  /** 전체 자산 대비 목표 비중 (0~1) */
  weight: number
  /** 원화 환산 1주 가격 (주수 계산용) */
  priceKRW?: number
  /** 종목 통화 기준 1주 가격 */
  priceNative?: number
}

export interface ActionRow {
  id: string
  name: string
  currency: Currency
  current: number
  target: number
  currentPct: number
  targetPct: number
  driftPp: number
  /** + 매수 / - 매도 (원화) */
  amount: number
  /** + 매수 / - 매도 주수 (주수 모드일 때) */
  shares?: number
  /** 주수로 실제 체결했을 때 금액 (원화) */
  executedAmount?: number
  isCash: boolean
}

export interface Plan {
  total: number
  newTotal: number
  rows: ActionRow[]
  maxDrift: ActionRow | null
}

export function stockWeightsSum(holdings: Holding[]): number {
  return holdings.reduce((s, h) => s + (h.targetPct || 0), 0)
}

/**
 * 보유 종목 + 현금을 리밸런싱 계산용 자산 목록으로 만든다.
 * 종목 비중 합계가 100이 아니면 합계로 정규화해 쓴다(입력 중에도 계산이 깨지지 않도록).
 */
export function buildAssets(holdings: Holding[], cash: Cash, settings: Settings): Asset[] {
  const fx = settings.fxRate || 0
  const sum = stockWeightsSum(holdings)
  const stockShare = settings.stockPct / 100
  const assets: Asset[] = holdings.map((h) => {
    const priceNative = settings.inputMode === 'shares' && h.price && h.price > 0 ? h.price : undefined
    return {
      id: h.id,
      name: h.name,
      currency: h.currency,
      current: toKRW(h.value || 0, h.currency, fx),
      weight: sum > 0 ? stockShare * ((h.targetPct || 0) / sum) : 0,
      priceNative,
      priceKRW: priceNative ? toKRW(priceNative, h.currency, fx) : undefined,
    }
  })
  const cashKRW = (cash.krw || 0) + (settings.useUsd ? (cash.usd || 0) * fx : 0)
  assets.push({
    id: CASH_ID,
    name: '현금',
    currency: 'KRW',
    current: cashKRW,
    // 종목이 하나도 없으면 전부 현금이 목표
    weight: sum > 0 ? 1 - stockShare : 1,
  })
  return assets
}

function sharesFor(amount: number, priceKRW?: number): number | undefined {
  if (!priceKRW) return undefined
  const n = Math.floor(Math.abs(amount) / priceKRW)
  return amount < 0 ? -n : n
}

function finish(assets: Asset[], total: number, newTotal: number, amounts: number[]): Plan {
  const rows: ActionRow[] = assets.map((a, i) => {
    const amount = amounts[i]
    const currentPct = total > 0 ? (a.current / total) * 100 : 0
    const targetPct = a.weight * 100
    const shares = a.id === CASH_ID ? undefined : sharesFor(amount, a.priceKRW)
    return {
      id: a.id,
      name: a.name,
      currency: a.currency,
      current: a.current,
      target: a.weight * newTotal,
      currentPct,
      targetPct,
      driftPp: currentPct - targetPct,
      amount,
      shares,
      executedAmount: shares !== undefined && a.priceKRW ? shares * a.priceKRW : undefined,
      isCash: a.id === CASH_ID,
    }
  })
  const maxDrift = rows.reduce<ActionRow | null>(
    (best, r) => (best === null || Math.abs(r.driftPp) > Math.abs(best.driftPp) ? r : best),
    null,
  )
  return { total, newTotal, rows, maxDrift: total > 0 ? maxDrift : null }
}

/** 표준 리밸런싱: 초과 자산 매도 + 부족 자산 매수로 정확히 목표 비중에 맞춘다. */
export function planStandard(assets: Asset[]): Plan {
  const total = assets.reduce((s, a) => s + a.current, 0)
  const amounts = assets.map((a) => a.weight * total - a.current)
  return finish(assets, total, total, amounts)
}

/**
 * 추가 입금 리밸런싱: 아무것도 팔지 않고 입금액만 나눠 넣는다.
 * 물 채우기(water-filling) 방식 — 목표 대비 가장 모자란 자산부터 채워,
 * 채워진 자산들의 (현재 / 목표비중) 수준이 같아지도록 배분한다.
 */
export function planDeposit(assets: Asset[], deposit: number): Plan {
  const total = assets.reduce((s, a) => s + a.current, 0)
  const dep = Math.max(0, deposit || 0)
  const newTotal = total + dep
  const live = assets.map((a) => a.weight > 0)
  const fill = (level: number) =>
    assets.map((a, i) => (live[i] ? Math.max(0, a.weight * level - a.current) : 0))
  let amounts = assets.map(() => 0)
  if (dep > 0 && live.some(Boolean)) {
    let lo = 0
    let hi = newTotal
    // 목표비중 합 < 1 인 경우까지 대비해 hi를 넉넉히 늘린다
    while (fill(hi).reduce((s, v) => s + v, 0) < dep) hi *= 2
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2
      if (fill(mid).reduce((s, v) => s + v, 0) < dep) lo = mid
      else hi = mid
    }
    amounts = fill(hi)
    // 부동소수 오차 보정: 합계를 정확히 입금액으로
    const sum = amounts.reduce((s, v) => s + v, 0)
    if (sum > 0) amounts = amounts.map((v) => (v / sum) * dep)
  }
  return finish(assets, total, newTotal, amounts)
}

export function needsRebalance(plan: Plan, tolerance: number): boolean {
  return plan.maxDrift !== null && Math.abs(plan.maxDrift.driftPp) >= tolerance
}
