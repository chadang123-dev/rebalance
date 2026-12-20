import { useMemo } from 'react'
import { usePortfolio } from './store/portfolio'
import { buildAssets, driftAlerts, levels, planStandard } from './lib/rebalance'
import { diffDays, nextDue, todayISO } from './lib/schedule'

/** 여러 화면에서 같이 쓰는 계산값 */
export function useDerived() {
  const settings = usePortfolio((s) => s.settings)
  const holdings = usePortfolio((s) => s.holdings)
  const cash = usePortfolio((s) => s.cash)
  const lastRebalancedAt = usePortfolio((s) => s.lastRebalancedAt)
  const startedAt = usePortfolio((s) => s.startedAt)

  return useMemo(() => {
    const assets = buildAssets(holdings, cash, settings)
    const plan = planStandard(assets)
    const due = nextDue(settings.schedule, lastRebalancedAt, startedAt)
    const today = todayISO()
    const daysLeft = diffDays(due, new Date())
    const stockValue = assets.filter((a) => a.id !== '__cash__').reduce((s, a) => s + a.current, 0)
    const total = plan.total
    const lv = levels(plan)
    const alerts = driftAlerts(lv, total, settings.tolerance)
    return {
      assets,
      plan,
      due,
      daysLeft,
      today,
      total,
      stockValue,
      cashValue: total - stockValue,
      stockPctNow: total > 0 ? (stockValue / total) * 100 : 0,
      levels: lv,
      /** 1단계(주식 vs 현금) 허용 오차 초과 */
      classOver: alerts.classOver,
      /** 2단계(주식 안 종목) 허용 오차 초과 */
      innerOver: alerts.innerOver,
      drift: alerts.classOver || alerts.innerOver,
      /** 이보다 작은 매매는 "유지"로 본다: 총자산의 0.1% 또는 1만원 중 큰 값 */
      threshold: Math.max(10_000, total * 0.001),
    }
  }, [settings, holdings, cash, lastRebalancedAt, startedAt])
}
