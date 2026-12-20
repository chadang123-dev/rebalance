import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Cash, Holding, PortfolioData, RebalanceRecord, Settings, Snapshot } from '../lib/types'
import { emptyData, newId, sampleHoldings } from '../lib/defaults'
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
  loadSample: () => void
  resetAll: () => void
}

export type Store = PortfolioData & Actions

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const round2 = (n: number) => Math.round(n * 100) / 100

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
      version: 1,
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
