import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePortfolio } from '../store/portfolio'
import { Section, Stat } from '../components/ui'
import { Icon } from '../components/Icon'
import { formatCompact, formatKRW, formatPct, formatPp } from '../lib/money'
import { dDayLabel, todayISO } from '../lib/schedule'
import { useDerived } from '../useDerived'

const C1 = 'var(--series-1)'
const MAX_SLICES = 6
type Slice = { name: string; value: number; pct: number; targetPct: number; color: string }
const C2 = 'var(--series-2)'
const NEUTRAL = 'var(--neutral-bar)'
const axis = { fontSize: 11, fill: 'var(--axis)' }
const tipStyle = { borderRadius: 14, border: 'none', fontSize: 12, background: 'var(--c-surface)', color: 'var(--c-ink)', boxShadow: '0 6px 24px rgb(0 0 0 / 0.12)' }
const tipLabel = { color: 'var(--c-ink)', fontWeight: 700 }
const cursor = { fill: 'var(--c-surface-2)' }
const legendText = (v: string) => <span style={{ color: 'var(--c-ink-2)' }}>{v}</span>

export function DashboardPage() {
  const d = useDerived()
  const settings = usePortfolio((s) => s.settings)
  const snapshots = usePortfolio((s) => s.snapshots)
  const removeSnap = usePortfolio((s) => s.deleteSnapshot)
  const { total, stockPctNow, daysLeft, due, levels: lv } = d

  // 현재 자산 구성 (전체 = 100%): 종목은 입력 순서대로 색 고정, 7번째부터는 '기타'로 묶음
  const parts: Slice[] = lv.items.slice(0, MAX_SLICES).map((r, i) => ({
    name: r.name,
    value: r.current,
    pct: r.currentPct,
    targetPct: r.targetPct,
    color: `var(--cat-${i + 1})`,
  }))
  const rest = lv.items.slice(MAX_SLICES)
  if (rest.length > 0) {
    parts.push({
      name: `기타 ${rest.length}종목`,
      value: rest.reduce((a, r) => a + r.current, 0),
      pct: rest.reduce((a, r) => a + r.currentPct, 0),
      targetPct: rest.reduce((a, r) => a + r.targetPct, 0),
      color: 'var(--cat-other)',
    })
  }
  const cashSlice: Slice = { name: '현금', value: lv.cash.current, pct: lv.cash.currentPct, targetPct: lv.cash.targetPct, color: C2 }
  const pieData = [...parts, cashSlice].filter((p) => p.value > 0)
  const holdData = lv.items.map((r) => ({ name: r.name, 목표: +r.inTargetPct.toFixed(1), 현재: +r.inCurrentPct.toFixed(1), drift: r.inDriftPp }))
  const hist = snapshots.map((s) => ({
    date: s.date.slice(2).replace(/-/g, '.'),
    총자산: Math.round(s.total),
    주식비중: s.total > 0 ? +((s.stockValue / s.total) * 100).toFixed(1) : 0,
  }))

  return (
    <div className="space-y-4">
      {/* 히어로: 총자산 + 주식 비중 막대 (목표 위치 표시) */}
      <section className="card p-6">
        <div className="text-[13px] font-medium text-ink-3">총자산</div>
        <div className="mt-1 text-[32px] font-extrabold leading-tight tracking-tight tabular-nums">{formatKRW(total)}</div>
        <div className="mt-0.5 text-sm text-ink-3 tabular-nums">
          주식 {formatCompact(lv.stock.current)} · 현금 {formatCompact(lv.cash.current)}
        </div>
        <div className="relative mt-5">
          <div className="flex h-3 overflow-hidden rounded-full bg-cash">
            <div className="h-full rounded-r-full bg-[var(--series-1)]" style={{ width: `${Math.min(100, Math.max(0, stockPctNow))}%` }} />
          </div>
          <div
            className="absolute -top-1 h-5 w-[3px] -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface"
            style={{ left: `${settings.stockPct}%` }}
            title={`목표 주식 ${settings.stockPct}%`}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs tabular-nums">
          <span className="font-semibold text-[var(--series-1)]">
            주식 {stockPctNow.toFixed(1)}%<span className="ml-1 font-medium text-ink-3">목표 {settings.stockPct}%</span>
          </span>
          <span className={`font-semibold ${d.classOver ? 'text-warn' : 'text-ink-3'}`}>괴리 {formatPp(lv.stock.driftPp)}</span>
          <span className="font-semibold text-cash">현금 {(100 - stockPctNow).toFixed(1)}%</span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat
          label="주식 : 현금"
          tone={d.classOver ? 'warn' : 'default'}
          value={`${stockPctNow.toFixed(0)} : ${(100 - stockPctNow).toFixed(0)}`}
          sub={`목표 ${settings.stockPct} : ${100 - settings.stockPct}`}
        />
        <Stat
          label="종목 최대 괴리"
          tone={d.innerOver ? 'warn' : 'default'}
          value={lv.maxInner ? formatPp(lv.maxInner.inDriftPp) : '-'}
          sub={lv.maxInner ? `${lv.maxInner.name} · 허용 ±${settings.tolerance}%p` : '데이터 없음'}
        />
        <div className="col-span-2 sm:col-span-1">
          <Stat label="다음 리밸런싱" tone={daysLeft <= 0 ? 'warn' : 'default'} value={dDayLabel(daysLeft)} sub={todayISO(due)} />
        </div>
      </div>

      <Section title="현재 자산 구성" desc="전체 자산 = 100% · 괄호는 목표 비중">
        {total <= 0 ? (
          <p className="text-sm text-ink-3">입력 탭에서 잔고를 넣으면 표시돼요.</p>
        ) : (
          <div className="grid items-center gap-5 sm:grid-cols-[220px_1fr]">
            <div className="relative mx-auto h-[220px] w-[220px]">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={70}
                    outerRadius={104}
                    startAngle={90}
                    endAngle={-270}
                    stroke="var(--c-surface)"
                    strokeWidth={2}
                    cornerRadius={4}
                    isAnimationActive={false}
                  >
                    {pieData.map((p) => (
                      <Cell key={p.name} fill={p.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tipStyle}
                    itemStyle={{ color: 'var(--c-ink)' }}
                    formatter={(v, n, item) => {
                      const sl = item?.payload as Slice | undefined
                      return [`${formatPct(sl?.pct ?? 0)} · ${formatCompact(Number(v))}`, n]
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              {/* 가운데: 주식 비중 */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xs font-medium text-ink-3">주식</span>
                <span className="text-2xl font-extrabold tracking-tight tabular-nums">{stockPctNow.toFixed(1)}%</span>
                <span className={`text-xs font-semibold tabular-nums ${d.classOver ? 'text-warn' : 'text-ink-3'}`}>목표 {settings.stockPct}%</span>
              </div>
            </div>

            <ul className="space-y-1 text-sm tabular-nums">
              {[...parts, cashSlice].map((p) => (
                <li key={p.name} className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${p === cashSlice ? 'mt-1 border-t border-line pt-2.5' : ''}`}>
                  <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: p.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-ink-2">{p.name}</span>
                  <span className="text-xs text-ink-3">{formatCompact(p.value)}</span>
                  <span className="w-14 text-right font-bold">{formatPct(p.pct)}</span>
                  <span className="w-14 text-right text-xs text-ink-3">({formatPct(p.targetPct)})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="종목 비중" desc="주식 안에서 목표 vs 현재 · 주식 = 100%">
        {holdData.length === 0 ? (
          <p className="text-sm text-ink-3">종목을 추가하면 표시돼요.</p>
        ) : (
          <div style={{ height: Math.max(140, holdData.length * 56 + 50) }}>
            <ResponsiveContainer>
              <BarChart data={holdData} layout="vertical" margin={{ left: 4, right: 40 }} barGap={2} barCategoryGap={14}>
                <CartesianGrid horizontal={false} stroke="var(--grid)" />
                <XAxis type="number" tick={axis} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={110} tick={axis} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tipStyle}
                  labelStyle={tipLabel}
                  cursor={cursor}
                  formatter={(v, n) => [`${v}%`, n]}
                  labelFormatter={(l, p) => {
                    const row = p?.[0]?.payload as { drift?: number } | undefined
                    return `${l}${row?.drift !== undefined ? ` · 괴리 ${formatPp(row.drift)}` : ''}`
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={legendText} />
                <Bar isAnimationActive={false} dataKey="목표" fill={NEUTRAL} radius={[0, 4, 4, 0]} barSize={12} />
                <Bar isAnimationActive={false} dataKey="현재" fill={C1} radius={[0, 4, 4, 0]} barSize={12}>
                  <LabelList dataKey="현재" position="right" fontSize={11} fill="var(--c-ink-2)" formatter={(v) => `${v}%`} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="총자산 추이">
          <HistoryChart data={hist} dataKey="총자산" color={C1} format={(v) => formatCompact(v)} />
        </Section>
        <Section title="주식 비중 추이" desc={`목표 ${settings.stockPct}%`}>
          <HistoryChart data={hist} dataKey="주식비중" color={C1} format={(v) => `${v}%`} />
        </Section>
      </div>

      <Section title={`스냅샷 기록 (${snapshots.length})`}>
        {snapshots.length === 0 ? (
          <p className="text-sm text-ink-3">입력 탭에서 저장할 때마다 날짜별로 기록돼요 (하루에 하나, 마지막 저장 기준).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-3">
                  <th className="py-2 font-medium">날짜</th>
                  <th className="py-2 text-right font-medium">총자산</th>
                  <th className="py-2 text-right font-medium">주식</th>
                  <th className="py-2 text-right font-medium">현금</th>
                  <th className="py-2 text-right font-medium">주식 비중</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {[...snapshots].reverse().map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0">
                    <td className="py-2.5">{s.date}</td>
                    <td className="py-2.5 text-right font-semibold">{formatCompact(s.total)}</td>
                    <td className="py-2.5 text-right">{formatCompact(s.stockValue)}</td>
                    <td className="py-2.5 text-right">{formatCompact(s.cashValue)}</td>
                    <td className="py-2.5 text-right">{formatPct(s.total > 0 ? (s.stockValue / s.total) * 100 : 0)}</td>
                    <td className="py-2.5 text-right">
                      <button
                        className="rounded-lg p-1.5 text-ink-3 hover:bg-danger-soft hover:text-danger"
                        onClick={() => confirm(`${s.date} 기록을 지울까요?`) && removeSnap(s.id)}
                        aria-label={`${s.date} 기록 삭제`}
                        title="삭제"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  )
}

function HistoryChart({ data, dataKey, color, format }: { data: Record<string, string | number>[]; dataKey: string; color: string; format: (v: number) => string }) {
  if (data.length < 2) return <p className="text-sm text-ink-3">기록이 2개 이상 쌓이면 추이가 보여요.</p>
  return (
    <div className="h-52">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ left: 0, right: 12, top: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="date" tick={axis} axisLine={false} tickLine={false} />
          <YAxis tick={axis} width={56} axisLine={false} tickLine={false} tickFormatter={(v) => format(v)} domain={['auto', 'auto']} />
          <Tooltip contentStyle={tipStyle} labelStyle={tipLabel} formatter={(v) => [format(Number(v)), dataKey]} />
          <Line isAnimationActive={false} type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: 'var(--c-surface)', fill: color }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
