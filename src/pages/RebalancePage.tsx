import { useMemo, useState } from 'react'
import { usePortfolio } from '../store/portfolio'
import { levels, planDeposit, type ClassLevel } from '../lib/rebalance'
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
  const lv = useMemo(() => levels(plan), [plan])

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

      {/* 1단계: 주식 전체 vs 현금 */}
      <Section
        title="① 주식 vs 현금 (전체 자산 기준)"
        right={<span className="text-xs text-slate-500">{mode === 'deposit' ? '입금 후 ' : ''}총자산 {formatCompact(plan.newTotal)} · 허용 ±{tol}%p</span>}
      >
        <div className="grid grid-cols-2 gap-3">
          <ClassCard name="주식" lv={lv.stock} tol={tol} threshold={threshold} />
          <ClassCard name="현금" lv={lv.cash} tol={tol} threshold={threshold} isCash />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {Math.abs(lv.stock.amount) < threshold
            ? '주식과 현금 비율은 목표대로예요.'
            : lv.stock.amount > 0
              ? `주식 쪽에 ${formatKRW(lv.stock.amount)}을 더 넣어야 해요. 아래 ②에서 어느 종목에 넣을지 보세요.`
              : `주식에서 ${formatKRW(-lv.stock.amount)}만큼 현금으로 빼야 해요. 아래 ②에서 어느 종목을 줄일지 보세요.`}
        </p>
      </Section>

      {/* 2단계: 주식 안 종목 비중 */}
      <Section
        title="② 주식 안 종목 비중 (주식 = 100%)"
        right={<span className="text-xs text-slate-500">주식 {formatCompact(lv.stock.current)} 기준 · 유지 {formatCompact(threshold)} 미만</span>}
      >
        {lv.items.length === 0 ? (
          <p className="text-sm text-slate-500">종목을 추가하면 표시돼요.</p>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="py-2 font-medium">종목</th>
                    <th className="py-2 text-right font-medium">현재 금액</th>
                    <th className="py-2 text-right font-medium">주식 내 현재 → 목표</th>
                    <th className="py-2 text-right font-medium">괴리</th>
                    <th className="py-2 text-right font-medium">해야 할 일</th>
                  </tr>
                </thead>
                <tbody>
                  {lv.items.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-2.5 font-semibold">{r.name}</td>
                      <td className="py-2.5 text-right">{formatKRW(r.current)}</td>
                      <td className="py-2.5 text-right">
                        {formatPct(r.inCurrentPct)} → <b>{formatPct(r.inTargetPct)}</b>
                      </td>
                      <td className="py-2.5 text-right">
                        <Drift pp={r.inDriftPp} tol={tol} />
                      </td>
                      <td className="py-2.5 text-right">
                        <ActionBadge amount={r.amount} shares={r.shares} threshold={threshold} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-2 md:hidden">
              {lv.items.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{r.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {formatPct(r.inCurrentPct)} → {formatPct(r.inTargetPct)} · <Drift pp={r.inDriftPp} tol={tol} />
                    </div>
                  </div>
                  <ActionBadge amount={r.amount} shares={r.shares} threshold={threshold} />
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              매수·매도 금액은 ①의 주식/현금 비율과 ②의 종목 비율을 한 번에 맞추는 금액이에요. 종목 금액을 모두 더하면 ①의 주식 금액과 같아요.
              {shares && ' 주수는 1주 단위로 내림했어요(남는 돈은 현금).'}
              {mode === 'deposit' && deposit > 0 && ' 추가 입금 모드: 아무것도 팔지 않고 가장 모자란 쪽부터 채웠어요.'}
            </p>
          </>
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

function ClassCard({ name, lv, tol, threshold, isCash }: { name: string; lv: ClassLevel; tol: number; threshold: number; isCash?: boolean }) {
  const over = Math.abs(lv.driftPp) >= tol
  const act = Math.abs(lv.amount) < threshold ? null : lv.amount > 0
  return (
    <div className={`rounded-xl border p-3 ${over ? 'border-amber-300 bg-amber-50' : 'border-slate-100'}`}>
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-bold">{name}</span>
        <span className="text-xs text-slate-500 tabular-nums">{formatCompact(lv.current)}</span>
      </div>
      <div className="mt-1 text-lg font-bold tabular-nums">
        {formatPct(lv.currentPct)} <span className="text-sm font-medium text-slate-400">→ {formatPct(lv.targetPct, 0)}</span>
      </div>
      <div className="text-xs">
        <Drift pp={lv.driftPp} tol={tol} />
      </div>
      <div className={`mt-1.5 text-xs font-bold tabular-nums ${act === null ? 'text-slate-500' : isCash ? 'text-slate-700' : act ? 'text-red-700' : 'text-blue-700'}`}>
        {act === null ? '유지' : `${act ? '+' : '−'}${formatKRW(Math.abs(lv.amount))}`}
      </div>
    </div>
  )
}

function Drift({ pp, tol }: { pp: number; tol: number }) {
  const over = Math.abs(pp) >= tol
  return <span className={over ? 'font-bold text-amber-700' : 'text-slate-500'}>{over && '⚠ '}{formatPp(pp)}</span>
}
