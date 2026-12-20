import { lazy, Suspense, useEffect, useState } from 'react'
import { InputPage } from './pages/InputPage'
import { RebalancePage } from './pages/RebalancePage'
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
import { SettingsPage } from './pages/SettingsPage'
import { usePortfolio } from './store/portfolio'
import { useDerived } from './useDerived'
import { maybeNotify } from './lib/notify'
import { fetchPrices } from './lib/prices'
import { dDayLabel, todayISO } from './lib/schedule'
import { formatPp } from './lib/money'

const TABS = [
  { id: 'input', label: '입력', icon: '✎' },
  { id: 'rebalance', label: '리밸런싱', icon: '⇄' },
  { id: 'dashboard', label: '대시보드', icon: '▤' },
  { id: 'settings', label: '설정', icon: '⚙' },
] as const
type Tab = (typeof TABS)[number]['id']

const readHash = (): Tab => {
  const h = location.hash.replace('#', '') as Tab
  return TABS.some((t) => t.id === h) ? h : 'input'
}

export default function App() {
  const [tab, setTab] = useState<Tab>(readHash)
  const [toast, setToast] = useState<string | null>(null)
  const { drift, classOver, innerOver, levels: lv, daysLeft, due, plan, today } = useDerived()
  const notify = usePortfolio((s) => s.settings.notify)
  const tolerance = usePortfolio((s) => s.settings.tolerance)
  const hasData = plan.total > 0
  const autoPrice = usePortfolio((s) => s.settings.autoPrice)
  const tickersKey = usePortfolio((s) => s.holdings.map((h) => h.ticker ?? '').join(','))

  // 앱을 열 때, 다시 화면으로 돌아올 때, 종목코드가 바뀔 때 시세 반영
  useEffect(() => {
    if (!autoPrice) return
    let alive = true
    const load = () =>
      fetchPrices().then((file) => {
        if (alive && file) usePortfolio.getState().applyPrices(file)
      })
    load()
    const onVis = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [autoPrice, tickersKey])

  useEffect(() => {
    const on = () => setTab(readHash())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const go = (t: Tab) => {
    location.hash = t
    setTab(t)
    window.scrollTo({ top: 0 })
  }

  // 앱을 열 때, 그리고 열어 둔 동안 1시간마다 알림 확인
  useEffect(() => {
    if (!notify) return
    const check = () => maybeNotify(daysLeft, today, drift)
    check()
    const t = setInterval(check, 3_600_000)
    return () => clearInterval(t)
  }, [notify, daysLeft, today, drift])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(t)
  }, [toast])

  return (
    <div className="min-h-dvh md:pl-56">
      {/* PC 사이드바 */}
      <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <div className="mb-6 flex items-center gap-2 text-lg font-extrabold">
          <img src="./icon.svg" alt="" className="h-7 w-7" /> 리밸런싱 노트
        </div>
        <nav className="space-y-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${tab === t.id ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              <span className="w-4 text-center">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
        <p className="mt-auto text-[11px] leading-relaxed text-slate-400">데이터는 이 브라우저에만 저장됩니다. 설정 → JSON 내보내기로 백업하세요.</p>
      </aside>

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
          <h1 className="text-base font-extrabold md:text-lg">{TABS.find((t) => t.id === tab)?.label}</h1>
          <div className="flex flex-wrap gap-1.5">
            {hasData && drift && (
              <button onClick={() => go('rebalance')} className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-300">
                ⚠ 리밸런싱 필요 ·{' '}
                {classOver ? `주식 ${formatPp(lv.stock.driftPp)}` : `${lv.maxInner?.name} ${formatPp(lv.maxInner?.inDriftPp ?? 0)}`}
                {classOver && innerOver ? ' 외' : ''}
              </button>
            )}
            {hasData && !drift && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">✓ 허용 범위 (±{tolerance}%p)</span>
            )}
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${
                daysLeft <= 0 ? 'bg-rose-50 text-rose-700 ring-rose-200' : daysLeft <= 3 ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-slate-50 text-slate-600 ring-slate-200'
              }`}
              title={`다음 리밸런싱 ${todayISO(due)}`}
            >
              ⏰ {dDayLabel(daysLeft)}
            </span>
          </div>
        </div>
        {daysLeft <= 3 && (
          <div className="mx-auto mt-2 max-w-3xl rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {daysLeft < 0
              ? `리밸런싱 예정일(${todayISO(due)})이 ${-daysLeft}일 지났어요. 잔고를 입력하고 완료 처리해 주세요.`
              : daysLeft === 0
                ? '오늘이 리밸런싱 날이에요. 잔고 입력 → 실행표 확인 → 완료 처리!'
                : `${daysLeft}일 뒤(${todayISO(due)}) 리밸런싱 예정이에요.`}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl px-3 py-4 pb-24 md:pb-8">
        {tab === 'input' && (
          <InputPage
            onSaved={() => {
              setToast('저장했어요 · 스냅샷 기록 완료')
              go('rebalance')
            }}
          />
        )}
        {tab === 'rebalance' && <RebalancePage />}
        {tab === 'dashboard' && (<Suspense fallback={<div className="card text-sm text-slate-500">차트 불러오는 중…</div>}><DashboardPage /></Suspense>)}
        {tab === 'settings' && <SettingsPage />}
      </main>

      {/* 모바일 하단 탭 */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => go(t.id)} className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${tab === t.id ? 'text-blue-700' : 'text-slate-500'}`}>
            <span className="text-lg leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>

      {toast && (
        <div className="fixed bottom-24 left-1/2 z-30 md:bottom-8 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-lg">{toast}</div>
      )}
    </div>
  )
}
