import { useMemo, useState } from 'react'
import { usePortfolio } from '../store/portfolio'
import { planDeposit, type ActionRow } from '../lib/rebalance'
import { ActionBadge, Section, Segmented } from '../components/ui'
import { NumberInput } from '../components/NumberInput'
import { formatCompact, formatKRW, formatPct, formatPp } from '../lib/money'
import { dDayLabel, describeRule, todayISO } from '../lib/schedule'
import { useDerived } from '../useDerived'

type Mode = 'standard' | 'deposit'

export function RebalancePage() {
  const { assets, plan: standard, threshold, due, daysLeft } = useDerived()
  const settings = usePortfolio((s) => s.settings)
  const log = usePortfolio((s) => s.log)
  const complete = usePortfolio((s) => s.completeRebalance)
  const lastRebalancedAt = usePortfolio((s) => s.lastRebalancedAt)
  const [mode, setMode] = useState<Mode>('standard')
  const [deposit, setDeposit] = useState(0)
  const [done, setDone] = useState(false)
  const scale = settings.inputUnit === 'man' ? 10_000 : 1

  const plan = useMemo(() => (mode === 'standard' ? standard : planDeposit(assets, deposit)), [mode, standard, assets, deposit])
  const tol = settings.tolerance
  const shares = settings.inputMode === 'shares'
  const trades = plan.rows.filter((r) => !r.isCash && Math.abs(r.amount) >= threshold)
  const sells = trades.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0)
  const buys = trades.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0)

  if (plan.total <= 0 && deposit <= 0) {
    return <div className="card text-center text-sm text-slate-500">입력 탭에서 현금과 종목 금액을 먼저 입력해 주세요.</div>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'standard', label: '표준 (매도+매수)' },
            { value: 'deposit', label: '추가 입금 (매수만)' },
          ]}
        />
        {mode === 'deposit' && (
          <div className="w-52">
            <NumberInput ariaLabel="추가 입금액" value={deposit} scale={scale} suffix={scale > 1 ? '만원 입금' : '원 입금'} onChange={setDeposit} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Mini label={mode === 'deposit' ? '입금 후 총자산' : '총자산'} value={formatCompact(plan.newTotal)} />
        <Mini label="매도 합계" value={sells ? formatCompact(sells) : '없음'} tone="sell" />
        <Mini label="매수 합계" value={buys ? `+${formatCompact(buys)}` : '없음'} tone="buy" />
        <Mini label="최대 괴리" value={plan.maxDrift ? `${plan.maxDrift.name} ${formatPp(plan.maxDrift.driftPp)}` : '-'} />
      </div>

      <Section
        title="리밸런싱 실행표"
        right={<span className="text-xs text-slate-500">허용 오차 ±{tol}%p · 유지 기준 {formatCompact(threshold)} 미만</span>}
      >
        {/* PC: 표 */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 font-medium">자산</th>
                <th className="py-2 text-right font-medium">현재 금액</th>
                <th className="py-2 text-right font-medium">현재 → 목표</th>
                <th className="py-2 text-right font-medium">괴리</th>
                <th className="py-2 text-right font-medium">목표 금액</th>
                <th className="py-2 text-right font-medium">해야 할 일</th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 font-semibold">{r.name}</td>
                  <td className="py-2.5 text-right">{formatKRW(r.current)}</td>
                  <td className="py-2.5 text-right">
                    {formatPct(r.currentPct)} → <b>{formatPct(r.targetPct)}</b>
                  </td>
                  <td className="py-2.5 text-right">
                    <Drift pp={r.driftPp} tol={tol} />
                  </td>
                  <td className="py-2.5 text-right text-slate-500">{formatKRW(r.target)}</td>
                  <td className="py-2.5 text-right">
                    <RowAction r={r} threshold={threshold} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* 모바일: 카드 */}
        <ul className="space-y-2 md:hidden">
          {plan.rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{r.name}</div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {formatPct(r.currentPct)} → {formatPct(r.targetPct)} · <Drift pp={r.driftPp} tol={tol} />
                </div>
              </div>
              <RowAction r={r} threshold={threshold} />
            </li>
          ))}
        </ul>
        {shares && (
          <p className="mt-3 text-xs text-slate-500">
            주수는 1주 단위로 내림했어요. 남는 금액은 현금으로 남습니다. 현재가가 없는 종목은 금액만 표시돼요.
          </p>
        )}
        {mode === 'deposit' && deposit > 0 && (
          <p className="mt-3 text-xs text-slate-500">기존 종목은 팔지 않고, 목표보다 가장 모자란 자산부터 채우도록 입금액을 나눴어요. 현금 몫은 그대로 예수금으로 두면 됩니다.</p>
        )}
      </Section>

      <Section title="완료 처리" right={<span className="text-xs text-slate-500">{describeRule(settings.schedule)} · 다음 예정 {todayISO(due)} ({dDayLabel(daysLeft)})</span>}>
        <p className="mb-3 text-sm text-slate-600">
          매매를 마쳤다면 완료 처리하세요. 다음 예정일이 갱신되고 히스토리에 남습니다. 체결 후 잔고를 입력 탭에서 다시 저장하면 비중 기록도 정확해져요.
        </p>
        <button
          className="btn-primary"
          onClick={() => {
            complete({
              mode,
              deposit: mode === 'deposit' ? deposit : undefined,
              total: plan.newTotal,
              actions: plan.rows
                .filter((r) => Math.abs(r.amount) >= threshold)
                .map((r) => ({ name: r.name, amount: Math.round(r.amount), shares: r.shares })),
            })
            setDone(true)
          }}
        >
          ✓ 리밸런싱 완료
        </button>
        {done && <span className="ml-3 text-sm font-semibold text-emerald-700">기록했어요. 다음 예정일: {todayISO(due)}</span>}
        {lastRebalancedAt && !done && <span className="ml-3 text-xs text-slate-500">마지막 완료 {lastRebalancedAt}</span>}
      </Section>

      {log.length > 0 && (
        <Section title="리밸런싱 기록">
          <ul className="divide-y divide-slate-100 text-sm">
            {log.slice(0, 20).map((l) => (
              <li key={l.id} className="py-2">
                <div className="flex justify-between">
                  <b>{l.date}</b>
                  <span className="text-xs text-slate-500">
                    {l.mode === 'deposit' ? `추가 입금 ${formatCompact(l.deposit ?? 0)}` : '표준'} · 총 {formatCompact(l.total)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  {l.actions.length === 0 && <span className="text-slate-400">매매 없음</span>}
                  {l.actions.map((a, i) => (
                    <span key={i} className={`rounded-md px-1.5 py-0.5 tabular-nums ${a.amount > 0 ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}`}>
                      {a.name} {a.amount > 0 ? '+' : '−'}
                      {formatCompact(Math.abs(a.amount))}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

function RowAction({ r, threshold }: { r: ActionRow; threshold: number }) {
  if (r.isCash && Math.abs(r.amount) >= threshold) {
    return (
      <span className="inline-flex rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 tabular-nums ring-1 ring-slate-200">
        {r.amount > 0 ? '현금 남김 +' : '현금 사용 −'}
        {formatKRW(Math.abs(r.amount))}
      </span>
    )
  }
  return<ActionBadge amount={r.amount} shares={r.isCash ? undefined : r.shares} threshold={threshold} />
}

function Drift({ pp, tol }: { pp: number; tol: number }) {
  const over = Math.abs(pp) >= tol
  return <span className={over ? 'font-bold text-amber-700' : 'text-slate-500'}>{over && '⚠ '}{formatPp(pp)}</span>
}

function Mini({ label, value, tone }: { label: string; value: string; tone?: 'buy' | 'sell' }) {
  const c = tone === 'buy' ? 'text-red-700' : tone === 'sell' ? 'text-blue-700' : ''
  return (
    <div className="card p-3">
      <div className="label">{label}</div>
      <div className={`mt-0.5 truncate text-base font-bold tabular-nums ${c}`}>{value}</div>
    </div>
  )
}
