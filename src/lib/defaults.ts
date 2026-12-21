import type { Holding, PortfolioData, Settings } from './types'
import { todayISO } from './schedule'

export const DEFAULT_SETTINGS: Settings = {
  stockPct: 75,
  tolerance: 5,
  schedule: { kind: 'quarterly', day: 1 },
  fxRate: 1400,
  useUsd: false,
  inputMode: 'shares',
  inputUnit: 'won',
  notify: false,
  autoPrice: true,
  scope: 'combined',
  orderUnit: 'whole',
  theme: 'system',
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

export function emptyData(): PortfolioData {
  return {
    settings: { ...DEFAULT_SETTINGS },
    holdings: [],
    cash: { krw: 0, usd: 0 },
    snapshots: [],
    log: [],
    lastRebalancedAt: null,
    startedAt: todayISO(),
  }
}

export function sampleHoldings(): Holding[] {
  return [
    { id: newId(), name: 'KODEX 미국S&P500', ticker: '379800', currency: 'KRW', targetPct: 50, value: 30_000_000, price: 20_000, qty: 1500 },
    { id: newId(), name: 'QQQ', ticker: 'QQQ', currency: 'USD', targetPct: 30, value: 9_000, price: 500, qty: 18 },
    { id: newId(), name: '삼성전자', ticker: '005930', currency: 'KRW', targetPct: 20, value: 8_500_000, price: 85_000, qty: 100 },
  ]
}
