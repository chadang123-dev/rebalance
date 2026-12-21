import { useEffect, useMemo, useState } from 'react'
import { usePortfolio } from '../store/portfolio'
import { execute, levels, planDeposit, planInner, tradeSummary, type ClassLevel, type ExecRow } from '../lib/rebalance'
import { ActionBadge, Section, Segmented } from '../components/ui'
import { NumberInput } from '../components/NumberInput'
import { Modal } from '../components/Modal'
import { Icon } from '../components/Icon'
import { formatCompact, formatKRW, formatPct, formatPp } from '../lib/money'
import { dDayLabel, describeRule, todayISO } from '../lib/schedule'
import { copyText } from '../lib/clipboard'
import { useDerived } from '../useDerived'

type Mode = 'standard' | 'deposit'
const CHECK_KEY = 'rebalance-order-checks'

/** 주문 완료 체크: 오늘 날짜 기준으로 기억 (앱을 닫았다 열어도 유지) */
function useChecks() {
  const today = todayISO()
  const [ids, setIds] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CHECK_KEY) ?? 'null') as { date: string; ids: string[] } | null
      return v && v.date === today ? v.ids : []
    } catch {
      return []
    }
  })
  useEffect(() => localStorage.setItem(CHECK_KEY, JSON.stringify({ date: today, ids })), [ids, today])
  return {
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => setIds((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id])),
    clear: () => setIds([]),
    count: ids.length,
  }
}

export function RebalancePage() {
  const { assets, plan: standard, threshold, due, daysLeft } = useDerived()
  const settings = usePortfolio((s) => s.settings)
  const updateSettings = usePortfolio((s) => s.updateSettings)
  const log = usePortfolio((s) => s.log)
  const complete = usePortfolio((s) => s.completeRebalance)
  const applyExecution = usePortfolio((s) => s.applyExecution)
  const saveSnapshot = usePortfolio((s) => s.saveSnapshot)
  const lastRebalancedAt = usePortfolio((s) => s.lastRebalancedAt)
  const [mode, setMode] = useState<Mode>('standard')
  const [deposit, setDeposit] = useState(0)
  const [done, setDone] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const checks = useChecks()
  const scale = settings.inputUnit === 'man' ? 10_000 : 1
  const inner = settings.scope === 'inner'
  const dep = !inner && mode === 'deposit' ? deposit : 0

  const plan = useMemo(
    () => (inner ? planInner(assets) : mode === 'standard' ? standard : planDeposit(assets, deposit)),
    [inner, mode, standard, assets, deposit],
  )
  const lv = useMemo(() => levels(plan), [plan])
  // ①은 항상 실제 목표(주식:현금 설정값) 기준으로 보여준다. 주식 내부만 모드에선 매매만 '유지'
  const lvClass = useMemo(() => (inner ? levels(standard) : lv), [inner, standard, lv])
  const ex = useMemo(() => execute(plan, lv, settings.orderUnit, threshold, dep), [plan, lv, settings.orderUnit, threshold, dep])
  const tol = settings.tolerance
  const hasShares = ex.rows.some((r) => r.execShares !== undefined)
  const trades = ex.rows.filter((r) => r.side !== 'hold')

  if (plan.total <= 0 && dep <= 0) {
    return <div className="card text-center text-sm text-ink-3">입력 탭에서 현금과 종목 금액을 먼저 입력해 주세요.</div>
  }

  const finish = (apply: boolean) => {
    const cashRowCurrent = plan.rows.find((r) => r.isCash)?.current ?? 0
    if (apply) {
      applyExecution(
        trades.map((r) => ({ id: r.id, dShares: r.execShares, dKRW: r.execAmount })),
        ex.cashAfter - cashRowCurrent,
      )
    }
    complete({
      mode: dep > 0 ? 'deposit' : 'standard',
      deposit: dep > 0 ? dep : undefined,
      total: ex.totalAfter,
      actions: trades.map((r) => ({ name: r.name, amount: Math.round(r.execAmount), shares: r.execShares })),
    })
    if (apply) saveSnapshot()
    checks.clear()
    setConfirmOpen(false)
    setDone(apply ? '보유 수량과 현금에 반영하고 스냅샷을 저장했어요.' : '기록만 저장했어요. 입력 탭에서 잔고를 직접 고쳐 주세요.')
  }

  return (
    <div className="space-y-4">
      {/* 범위 · 방식 · 주문 단위 */}
      <div className="card space-y-3 p-4">
        <Row label="범위">
          <Segmented
            size="sm"
            value={settings.scope}
            onChange={(v) => updateSettings({ scope: v })}
            options={[
              { value: 'combined', label: '통합 (①+②)' },
              { value: 'inner', label: '주식 내부만 (현금 유지)' },
            ]}
          />
        </Row>
        {!inner && (
          <Row label="방식">
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'standard', label: '표준 (매도+매수)' },
                  { value: 'deposit', label: '추가 입금 (매수만)' },
                ]}
              />
              {mode === 'deposit' && (
                <div className="w-48">
                  <NumberInput ariaLabel="추가 입금액" value={deposit} scale={scale} suffix={scale > 1 ? '만원 입금' : '원 입금'} onChange={setDeposit} />
                </div>
              )}
            </div>
          </Row>
        )}
        <Row label="주문 단위">
          <Segmented
            size="sm"
            value={settings.orderUnit}
            onChange={(v) => updateSettings({ orderUnit: v })}
            options={[
              { value: 'whole', label: '정수 주수 (1주)' },
              { value: 'fractional', label: '소수점 허용' },
            ]}
          />
        </Row>
      </div>

      {/* ① 주식 vs 현금 */}
      <Section
        title="주식 vs 현금"
        desc={`전체 자산 기준 · ${dep > 0 ? '입금 후 ' : ''}총자산 ${formatCompact(plan.newTotal)} · 허용 ±${tol}%p`}
      >
        <div className="grid grid-cols-2 gap-3">
          <ClassCard name="주식" lv={lvClass.stock} tol={tol} threshold={threshold} afterPct={ex.stockAfterPct} hold={inner} />
          <ClassCard name="현금" lv={lvClass.cash} tol={tol} threshold={threshold} afterPct={ex.cashAfterPct} isCash hold={inner} />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-3">
          {inner
            ? `주식 내부만 모드: 현금 ${formatKRW(lv.cash.current)}은 그대로 두고, 주식 ${formatKRW(lv.stock.current)} 안에서만 종목 비중을 맞춰요. (주식:현금 괴리 ${formatPp(lvClass.stock.driftPp)}는 이번엔 손대지 않음)`
            : Math.abs(lv.stock.amount) < threshold
              ? '주식과 현금 비율은 목표대로예요.'
              : lv.stock.amount > 0
                ? `주식 쪽에 ${formatKRW(lv.stock.amount)}을 더 넣어야 해요.`
                : `주식에서 ${formatKRW(-lv.stock.amount)}만큼 현금으로 빼야 해요.`}
        </p>
      </Section>

      {/* ② 주문표 */}
      <Section
        title="주문표"
        desc="주식 안 종목 비중 · 주식 = 100% · 매도 → 매수 순"
        right={
          <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-2 tabular-nums">
            완료 {checks.count}/{trades.length}
          </span>
        }
      >
        {ex.rows.length === 0 ? (
          <p className="text-sm text-ink-3">종목을 추가하면 표시돼요.</p>
        ) : (
          <ul className="space-y-2">
            {ex.rows.map((r) => (
              <OrderRow key={r.id} r={r} tol={tol} checked={checks.has(r.id)} onToggle={() => checks.toggle(r.id)} />
            ))}
          </ul>
        )}

        {/* 실행 후 미리보기 */}
        <div className="mt-4 rounded-2xl bg-surface-2 p-4 text-xs text-ink-2">
          <div className="mb-2 font-bold text-ink">
            실행 후 예상 {settings.orderUnit === 'whole' ? '(정수 주수 기준)' : '(소수점 기준)'}
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums sm:grid-cols-4">
            <span>
              주식 <b>{formatPct(ex.stockAfterPct)}</b>
            </span>
            <span>
              현금 <b>{formatPct(ex.cashAfterPct)}</b>
            </span>
            <span>
              잔여 현금 <b className="whitespace-nowrap">{formatKRW(ex.cashAfter)}</b>
            </span>
            <span>
              목표 현금 대비 <b className={`whitespace-nowrap ${Math.abs(ex.cashGap) >= threshold ? 'text-warn' : ''}`}>{ex.cashGap >= 0 ? '+' : '−'}{formatKRW(Math.abs(ex.cashGap))}</b>
            </span>
          </div>
          {!hasShares && <p className="mt-2 text-ink-3">현재가가 없는 종목은 금액 기준으로만 계산해요. 입력 탭에서 수량·현재가를 넣으면 주수가 나와요.</p>}
          {ex.cashAfter < 0 && <p className="mt-2 font-semibold text-danger">현금이 모자라요. 매도부터 체결한 뒤 매수하세요.</p>}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            className="btn-ghost"
            disabled={trades.length === 0}
            onClick={async () => {
              const ok = await copyText(`리밸런싱 ${todayISO()}\n${tradeSummary(ex, formatKRW)}`)
              setCopied(ok)
              setTimeout(() => setCopied(false), 2000)
            }}
          >
            <Icon name={copied ? 'check' : 'copy'} size={16} />
            {copied ? '복사했어요' : '매매 요약 복사'}
          </button>
          {checks.count > 0 && (
            <button className="btn-ghost" onClick={checks.clear}>
              체크 초기화
            </button>
          )}
        </div>
      </Section>

      <Section title="완료 처리" desc={`${describeRule(settings.schedule)} · 다음 예정 ${todayISO(due)} (${dDayLabel(daysLeft)})`}>
        <p className="mb-4 text-sm text-ink-2">매매를 마쳤다면 완료 처리하세요. 다음 예정일이 갱신되고 기록이 남아요.</p>
        <button className="btn-primary w-full py-3.5 text-[15px] sm:w-auto sm:px-6" onClick={() => setConfirmOpen(true)}>
          <Icon name="check" size={18} strokeWidth={2.4} />
          리밸런싱 완료
        </button>
        {done && <p className="mt-3 text-sm font-semibold text-ok">{done} 다음 예정일: {todayISO(due)}</p>}
        {lastRebalancedAt && !done && <p className="mt-2 text-xs text-ink-3">마지막 완료 {lastRebalancedAt}</p>}
      </Section>

      {log.length > 0 && (
        <Section title="리밸런싱 기록">
          <ul className="divide-y divide-line text-sm">
            {log.slice(0, 20).map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex justify-between">
                  <b>{l.date}</b>
                  <span className="text-xs text-ink-3">
                    {l.mode === 'deposit' ? `추가 입금 ${formatCompact(l.deposit ?? 0)}` : '표준'} · 총 {formatCompact(l.total)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  {l.actions.length === 0 && <span className="text-ink-3">매매 없음</span>}
                  {l.actions.map((a, i) => (
                    <span key={i} className={`rounded-lg px-2 py-0.5 font-medium tabular-nums ${a.amount > 0 ? 'bg-buy-soft text-buy' : 'bg-sell-soft text-sell'}`}>
                      {a.name} {a.amount > 0 ? '+' : '−'}
                      {a.shares !== undefined && a.shares !== 0 ? `${Math.abs(a.shares)}주 ` : ''}
                      {formatCompact(Math.abs(a.amount))}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {confirmOpen && (
        <Modal title="리밸런싱 완료" onClose={() => setConfirmOpen(false)}>
          <p className="text-sm text-ink-2">매매된 주수와 현금 변동을 현재 보유 현황에 자동 반영할까요?</p>
          <ul className="my-4 max-h-48 space-y-1.5 overflow-y-auto rounded-2xl bg-surface-2 p-4 text-xs tabular-nums">
            {trades.length === 0 && <li className="text-ink-3">매매 없음</li>}
            {trades.map((r) => (
              <li key={r.id} className="flex justify-between">
                <span>{r.name}</span>
                <span className={`font-semibold ${r.side === 'sell' ? 'text-sell' : 'text-buy'}`}>
                  {r.execShares !== undefined ? `${r.execShares > 0 ? '+' : ''}${r.execShares}주 · ` : ''}
                  {r.execAmount > 0 ? '+' : '−'}
                  {formatKRW(Math.abs(r.execAmount))}
                </span>
              </li>
            ))}
            <li className="flex justify-between border-t border-line pt-1.5 font-semibold">
              <span>현금</span>
              <span>→ {formatKRW(ex.cashAfter)}</span>
            </li>
          </ul>
          <p className="mb-4 text-[11px] text-ink-3">실제 체결가가 다르면 반영 후 입력 탭에서 고칠 수 있어요. 달러 종목도 원화 현금에서 정산한 것으로 계산해요.</p>
          <div className="flex flex-col gap-2">
            <button className="btn-primary py-3" onClick={() => finish(true)}>
              보유 현황에 반영하고 완료
            </button>
            <button className="btn-ghost py-3" onClick={() => finish(false)}>
              기록만 저장 (잔고는 직접 수정)
            </button>
            <button className="btn py-2 text-ink-3" onClick={() => setConfirmOpen(false)}>
              취소
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-16 shrink-0 text-xs font-semibold text-ink-3">{label}</span>
      {children}
    </div>
  )
}

function OrderRow({ r, tol, checked, onToggle }: { r: ExecRow; tol: number; checked: boolean; onToggle: () => void }) {
  const hold = r.side === 'hold'
  return (
    <li className={`rounded-2xl bg-surface-2 p-3.5 transition ${checked ? 'opacity-45' : ''}`}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
          checked={checked}
          disabled={hold}
          onChange={onToggle}
          aria-label={`${r.name} 주문 완료`}
        />
        <div className={`min-w-0 flex-1 break-keep text-[15px] font-semibold leading-snug ${checked ? 'line-through' : ''}`}>{r.name}</div>
        <div className={`shrink-0 ${checked ? 'line-through' : ''}`}>
          <ActionBadge amount={r.execAmount} shares={r.execShares} threshold={1} />
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 pl-8 text-xs text-ink-3 tabular-nums">
        <span>
          {formatPct(r.inCurrentPct)} → <b className="text-ink">{formatPct(r.inAfterPct)}</b>
        </span>
        <span>목표 {formatPct(r.inTargetPct)}</span>
        <Drift pp={r.inDriftPp} tol={tol} />
      </div>
    </li>
  )
}

function ClassCard({
  name,
  lv,
  tol,
  threshold,
  isCash,
  afterPct,
  hold,
}: {
  name: string
  lv: ClassLevel
  tol: number
  threshold: number
  isCash?: boolean
  afterPct: number
  hold?: boolean
}) {
  const over = Math.abs(lv.driftPp) >= tol
  const act = hold || Math.abs(lv.amount) < threshold ? null : lv.amount > 0
  return (
    <div className={`rounded-2xl p-4 ${over ? 'bg-warn-soft' : 'bg-surface-2'}`}>
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-bold">{name}</span>
        <span className="text-xs text-ink-3 tabular-nums">{formatCompact(lv.current)}</span>
      </div>
      <div className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">{formatPct(lv.currentPct)}</div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-3 tabular-nums">
        <span>목표 {formatPct(lv.targetPct, 0)}</span>
        <Drift pp={lv.driftPp} tol={tol} />
      </div>
      <div className="text-xs text-ink-3 tabular-nums">실행 후 {formatPct(afterPct)}</div>
      <div className={`mt-2 text-sm font-bold tabular-nums ${act === null ? 'text-ink-3' : isCash ? 'text-ink' : act ? 'text-buy' : 'text-sell'}`}>
        {hold ? '이번엔 유지' : act === null ? '유지' : `${act ? '+' : '−'}${formatKRW(Math.abs(lv.amount))}`}
      </div>
    </div>
  )
}

function Drift({ pp, tol }: { pp: number; tol: number }) {
  const over = Math.abs(pp) >= tol
  return (
    <span className={`inline-flex items-center gap-0.5 ${over ? 'font-bold text-warn' : 'text-ink-3'}`}>
      {over && <Icon name="alert" size={12} strokeWidth={2.2} />}
      {formatPp(pp)}
    </span>
  )
}
