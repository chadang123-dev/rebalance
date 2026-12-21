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
import { Icon, type IconName } from './components/Icon'

const TABS = [
  { id: 'input', label: '입력', icon: 'pencil' },
  { id: 'rebalance', label: '리밸런싱', icon: 'swap' },
  { id: 'dashboard', label: '대시보드', icon: 'chart' },
  { id: 'settings', label: '설정', icon: 'settings' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[]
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
  const theme = usePortfolio((s) => s.settings.theme)

  // 테마: 시스템 설정을 따르거나 라이트/다크 고정
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101113' : '#f2f4f6')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])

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
    <div className="min-h-dvh md:pl-60">
      {/* PC 사이드바 */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-surface px-4 py-6 md:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2 text-lg font-extrabold tracking-tight">
          <img src="./icon.svg" alt="" className="h-8 w-8 rounded-xl" /> 리밸런싱 노트
        </div>
        <nav className="space-y-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-[15px] font-semibold transition ${tab === t.id ? 'bg-brand-soft text-brand' : 'text-ink-2 hover:bg-surface-2'}`}
            >
              <Icon name={t.icon} size={20} />
              {t.label}
            </button>
          ))}
        </nav>
        <p className="mt-auto px-2 text-[11px] leading-relaxed text-ink-3">데이터는 이 브라우저에만 저장됩니다. 설정 → JSON 내보내기로 백업하세요.</p>
      </aside>

      <header className="sticky top-0 z-20 bg-canvas/85 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.9rem)] backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
          <h1 className="text-[22px] font-extrabold tracking-tight">{TABS.find((t) => t.id === tab)?.label}</h1>
          <div className="flex flex-wrap gap-1.5">
            {hasData && drift && (
              <button onClick={() => go('rebalance')} className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-3 py-1.5 text-xs font-bold text-warn">
                <Icon name="alert" size={14} />
                리밸런싱 필요 ·{' '}
                {classOver ? `주식 ${formatPp(lv.stock.driftPp)}` : `${lv.maxInner?.name} ${formatPp(lv.maxInner?.inDriftPp ?? 0)}`}
                {classOver && innerOver ? ' 외' : ''}
              </button>
            )}
            {hasData && !drift && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-3 py-1.5 text-xs font-bold text-ok">
                <Icon name="check" size={14} strokeWidth={2.4} />
                허용 범위 (±{tolerance}%p)
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
                daysLeft <= 0 ? 'bg-danger-soft text-danger' : daysLeft <= 3 ? 'bg-warn-soft text-warn' : 'bg-surface text-ink-2'
              }`}
              title={`다음 리밸런싱 ${todayISO(due)}`}
            >
              <Icon name="clock" size={14} />
              {dDayLabel(daysLeft)}
            </span>
          </div>
        </div>
        {daysLeft <= 3 && (
          <div className="mx-auto mt-2.5 flex max-w-3xl items-center gap-2 rounded-2xl bg-warn-soft px-4 py-2.5 text-xs font-medium text-warn">
            <Icon name="calendar" size={15} />
            {daysLeft < 0
              ? `리밸런싱 예정일(${todayISO(due)})이 ${-daysLeft}일 지났어요. 잔고를 입력하고 완료 처리해 주세요.`
              : daysLeft === 0
                ? '오늘이 리밸런싱 날이에요. 잔고 입력 → 실행표 확인 → 완료 처리!'
                : `${daysLeft}일 뒤(${todayISO(due)}) 리밸런싱 예정이에요.`}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl px-4 py-3 pb-28 md:pb-10">
        {tab === 'input' && (
          <InputPage
            onSaved={() => {
              setToast('저장했어요 · 스냅샷 기록 완료')
              go('rebalance')
            }}
          />
        )}
        {tab === 'rebalance' && <RebalancePage />}
        {tab === 'dashboard' && (
          <Suspense fallback={<div className="card text-sm text-ink-3">차트 불러오는 중…</div>}>
            <DashboardPage />
          </Suspense>
        )}
        {tab === 'settings' && <SettingsPage />}
      </main>

      {/* 모바일 하단 탭 */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => go(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${tab === t.id ? 'text-brand' : 'text-ink-3'}`}
          >
            <Icon name={t.icon} size={22} strokeWidth={tab === t.id ? 2.2 : 1.9} />
            {t.label}
          </button>
        ))}
      </nav>

      {toast && (
        <div className="fixed bottom-24 left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-canvas shadow-lg md:bottom-8 md:ml-30">
          <Icon name="check" size={16} strokeWidth={2.4} />
          {toast}
        </div>
      )}
    </div>
  )
}
