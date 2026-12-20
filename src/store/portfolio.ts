import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Cash, Holding, PortfolioData, RebalanceRecord, Settings, Snapshot } from '../lib/types'
import { DEFAULT_SETTINGS, emptyData, newId, sampleHoldings } from '../lib/defaults'
import { normalizeTicker, type PriceFile } from '../lib/prices'
import { toKRW } from '../lib/money'
import { todayISO } from '../lib/schedule'

interface Actions {
  updateSettings: (patch: Partial<Settings>) => void
  setStockPct: (pct: number) => void
  addHolding: (h: Omit<Holding, 'id'>) => void
  updateHolding: (id: string, patch: Partial<Holding>) => void
  removeHolding: (id: string) => void
  moveHolding: (id: string, dir: -1 | 1) => void
  equalizeWeights: () => void
  setCash: (patch: Partial<Cash>) => void
  saveSnapshot: () => Snapshot
  deleteSnapshot: (id: string) => void
  completeRebalance: (rec: Omit<RebalanceRecord, 'id' | 'date'>) => void
  replaceAll: (data: PortfolioData) => void
  /**
   * 리밸런싱 결과를 보유 현황에 반영한다.
   * changes: 종목별 주수 변화(수량 모드) 또는 원화 금액 변화(금액 모드), cashDelta: 원화 현금 변화
   */
  applyExecution: (changes: { id: string; dShares?: number; dKRW: number }[], cashDelta: number) => void
  /** 자동 시세 반영: 종목코드가 있는 종목의 현재가·통화, 그리고 환율 */
  applyPrices: (file: PriceFile) => void
  prices: PriceFile | null
  loadSample: () => void
  resetAll: () => void
}

export type Store = PortfolioData & Actions

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const round2 = (n: number) => Math.round(n * 100) / 100
const round4 = (n: number) => Math.round(n * 10000) / 10000

export function snapshotOf(s: PortfolioData, date = todayISO()): Snapshot {
  const fx = s.settings.fxRate
  const items = s.holdings.map((h) => ({
    id: h.id,
    name: h.name,
    currency: h.currency,
    native: h.value,
    value: toKRW(h.value, h.currency, fx),
  }))
  const stockValue = items.reduce((a, i) => a + i.value, 0)
  const cashValue = s.cash.krw + (s.settings.useUsd ? s.cash.usd * fx : 0)
  return { id: newId(), date, items, stockValue, cashValue, total: stockValue + cashValue }
}

/** 저장된 데이터와 합치기: 새로 생긴 설정 항목은 기본값으로 채운다 (하위 호환) */
export function mergePersisted(persisted: unknown, current: Store): Store {
  const p = (persisted ?? {}) as Partial<PortfolioData>
  return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) } }
}

export const usePortfolio = create<Store>()(
  persist(
    (set, get) => ({
      ...emptyData(),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      setStockPct: (pct) => set((s) => ({ settings: { ...s.settings, stockPct: clamp(Math.round(pct), 0, 100) } })),

      addHolding: (h) => set((s) => ({ holdings: [...s.holdings, { ...h, id: newId() }] })),

      updateHolding: (id, patch) =>
        set((s) => ({
          holdings: s.holdings.map((h) => {
            if (h.id !== id) return h
            const next = { ...h, ...patch }
            // 주수 모드 입력이면 평가금액 자동 계산
            if (('price' in patch || 'qty' in patch) && next.price !== undefined && next.qty !== undefined) {
              next.value = round2(next.price * next.qty)
            }
            return next
          }),
        })),

      removeHolding: (id) => set((s) => ({ holdings: s.holdings.filter((h) => h.id !== id) })),

      moveHolding: (id, dir) =>
        set((s) => {
          const i = s.holdings.findIndex((h) => h.id === id)
          const j = i + dir
          if (i < 0 || j < 0 || j >= s.holdings.length) return {}
          const next = [...s.holdings]
          ;[next[i], next[j]] = [next[j], next[i]]
          return { holdings: next }
        }),

      equalizeWeights: () =>
        set((s) => {
          const n = s.holdings.length
          if (n === 0) return {}
          const base = Math.floor((100 / n) * 100) / 100
          const rest = round2(100 - base * n)
          return { holdings: s.holdings.map((h, i) => ({ ...h, targetPct: i === 0 ? round2(base + rest) : base })) }
        }),

      setCash: (patch) => set((s) => ({ cash: { ...s.cash, ...patch } })),

      saveSnapshot: () => {
        const snap = snapshotOf(get())
        // 같은 날짜는 하나만 남긴다 (마지막 입력으로 덮어쓰기)
        set((s) => ({ snapshots: [...s.snapshots.filter((x) => x.date !== snap.date), snap].sort((a, b) => a.date.localeCompare(b.date)) }))
        return snap
      },

      deleteSnapshot: (id) => set((s) => ({ snapshots: s.snapshots.filter((x) => x.id !== id) })),

      completeRebalance: (rec) => {
        const date = todayISO()
        set((s) => ({ log: [{ ...rec, id: newId(), date }, ...s.log], lastRebalancedAt: date }))
      },

      replaceAll: (data) => set(() => ({ ...data })),

      prices: null,

      applyExecution: (changes, cashDelta) =>
        set((s) => {
          const fx = s.settings.fxRate || 0
          const holdings = s.holdings.map((h) => {
            const c = changes.find((x) => x.id === h.id)
            if (!c) return h
            if (c.dShares !== undefined && h.price && h.price > 0) {
              const qty = round4((h.qty ?? 0) + c.dShares)
              return { ...h, qty, value: round2(h.price * qty) }
            }
            const dNative = h.currency === 'USD' ? (fx > 0 ? c.dKRW / fx : 0) : c.dKRW
            return { ...h, value: Math.max(0, round2(h.value + dNative)) }
          })
          return { holdings, cash: { ...s.cash, krw: Math.max(0, Math.round(s.cash.krw + cashDelta)) } }
        }),

      applyPrices: (file) =>
        set((s) => {
          const fx = file.fx && file.fx.rate > 0 ? file.fx : null
          const holdings = s.holdings.map((h) => {
            // 코드 칸이 비어 있어도 종목명이 코드(예: QLD)면 그걸로 찾는다
            const key = normalizeTicker(h.ticker) || normalizeTicker(h.name)
            const q = file.quotes[key]
            if (!q) return h
            const next: Holding = { ...h, ticker: key, price: q.price, currency: q.currency, priceAt: q.at, priceManual: undefined }
            if (h.qty !== undefined && h.qty > 0) next.value = round2(q.price * h.qty)
            return next
          })
          return {
            prices: file,
            holdings,
            settings: fx ? { ...s.settings, fxRate: Math.round(fx.rate * 100) / 100, fxAt: fx.at } : s.settings,
          }
        }),

      loadSample: () =>
        set((s) => ({
          holdings: sampleHoldings(),
          cash: { krw: 12_000_000, usd: 0 },
          settings: { ...s.settings, useUsd: true, fxRate: s.settings.fxRate || 1400 },
        })),

      resetAll: () => set(() => ({ ...emptyData() })),
    }),
    {
      name: 'rebalance-v1',
      version: 3,
      // 새로 생긴 설정 항목이 저장된 데이터에 없어도 기본값으로 채운다 (하위 호환)
      merge: mergePersisted,
      migrate: (persisted, version) => {
        const p = persisted as PortfolioData
        if (version < 2 && p?.settings) {
          // v2: 수량 입력이 기본, 자동 시세 켜기
          p.settings = { ...DEFAULT_SETTINGS, ...p.settings, inputMode: 'shares', autoPrice: true }
          p.holdings = (p.holdings ?? []).map((h) =>
            h.qty === undefined && h.price && h.price > 0 ? { ...h, qty: Math.round((h.value / h.price) * 10000) / 10000 } : h,
          )
        }
        return p as unknown as Store
      },
      partialize: (s) => ({
        settings: s.settings,
        holdings: s.holdings,
        cash: s.cash,
        snapshots: s.snapshots,
        log: s.log,
        lastRebalancedAt: s.lastRebalancedAt,
        startedAt: s.startedAt,
      }),
    },
  ),
)

export function pickData(s: Store): PortfolioData {
  return {
    settings: s.settings,
    holdings: s.holdings,
    cash: s.cash,
    snapshots: s.snapshots,
    log: s.log,
    lastRebalancedAt: s.lastRebalancedAt,
    startedAt: s.startedAt,
  }
}
