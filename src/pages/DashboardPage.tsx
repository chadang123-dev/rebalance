import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePortfolio } from '../store/portfolio'
import { Section, Stat } from '../components/ui'
import { formatCompact, formatKRW, formatPct, formatPp } from '../lib/money'
import { dDayLabel, todayISO } from '../lib/schedule'
import { useDerived } from '../useDerived'

const C1 = 'var(--series-1)'
const C2 = 'var(--series-2)'
const NEUTRAL = 'var(--neutral-bar)'
const axis = { fontSize: 11, fill: '#64748b' }
const tipStyle = { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }

export function DashboardPage() {
  const d = useDerived()
  const settings = usePortfolio((s) => s.settings)
  const snapshots = usePortfolio((s) => s.snapshots)
  const removeSnap = usePortfolio((s) => s.deleteSnapshot)
  const { total, stockPctNow, daysLeft, due, levels: lv } = d

  const classData = [
    { name: '목표', 주식: settings.stockPct, 현금: 100 - settings.stockPct },
    { name: '현재', 주식: +stockPctNow.toFixed(1), 현금: +(100 - stockPctNow).toFixed(1) },
  ]
  const holdData = lv.items.map((r) => ({ name: r.name, 목표: +r.inTargetPct.toFixed(1), 현재: +r.inCurrentPct.toFixed(1), drift: r.inDriftPp }))
  const hist = snapshots.map((s) => ({
    date: s.date.slice(2).replace(/-/g, '.'),
    총자산: Math.round(s.total),
    주식비중: s.total > 0 ? +((s.stockValue / s.total) * 100).toFixed(1) : 0,
  }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="총자산" value={formatCompact(total)} sub={formatKRW(total)} />
        <Stat
          label="① 주식 : 현금"
          tone={d.classOver ? 'warn' : 'default'}
          value={`${stockPctNow.toFixed(1)} : ${(100 - stockPctNow).toFixed(1)}`}
          sub={`목표 ${settings.stockPct} : ${100 - settings.stockPct} · 괴리 ${formatPp(lv.stock.driftPp)}`}
        />
        <Stat
          label="② 종목 최대 괴리 (주식 내)"
          tone={d.innerOver ? 'warn' : 'default'}
          value={lv.maxInner ? formatPp(lv.maxInner.inDriftPp) : '-'}
          sub={lv.maxInner ? `${lv.maxInner.name} · 허용 ±${settings.tolerance}%p` : '데이터 없음'}
        />
        <Stat label="다음 리밸런싱" tone={daysLeft <= 0 ? 'warn' : 'default'} value={dDayLabel(daysLeft)} sub={todayISO(due)} />
      </div>

      <Section title="① 주식 vs 현금 — 목표와 현재 (전체 자산 기준)">
        <div className="h-36">
          <ResponsiveContainer>
            <BarChart data={classData} layout="vertical" margin={{ left: 0, right: 16 }} barCategoryGap={10}>
              <XAxis type="number" domain={[0, 100]} hide />
              <YAxis type="category" dataKey="name" width={40} tick={axis} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => `${v}%`} contentStyle={tipStyle} cursor={{ fill: '#f1f5f9' }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar isAnimationActive={false} dataKey="주식" stackId="a" fill={C1} stroke="#fff" strokeWidth={2} radius={[4, 0, 0, 4]}>
                <LabelList dataKey="주식" position="center" fill="#fff" fontSize={12} formatter={(v) => `${v}%`} />
              </Bar>
              <Bar isAnimationActive={false} dataKey="현금" stackId="a" fill={C2} stroke="#fff" strokeWidth={2} radius={[0, 4, 4, 0]}>
                <LabelList dataKey="현금" position="center" fill="#fff" fontSize={12} formatter={(v) => `${v}%`} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Section>

      <Section title="② 주식 안 종목 비중 — 목표 vs 현재 (주식 = 100%)">
        {holdData.length === 0 ? (
          <p className="text-sm text-slate-500">종목을 추가하면 표시돼요.</p>
        ) : (
          <div style={{ height: Math.max(140, holdData.length * 56 + 50) }}>
            <ResponsiveContainer>
              <BarChart data={holdData} layout="vertical" margin={{ left: 4, right: 40 }} barGap={2} barCategoryGap={14}>
                <CartesianGrid horizontal={false} stroke="#eef2f7" />
                <XAxis type="number" tick={axis} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={110} tick={axis} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tipStyle}
                  cursor={{ fill: '#f1f5f9' }}
                  formatter={(v, n) => [`${v}%`, n]}
                  labelFormatter={(l, p) => {
                    const row = p?.[0]?.payload as { drift?: number } | undefined
                    return `${l}${row?.drift !== undefined ? ` · 괴리 ${formatPp(row.drift)}` : ''}`
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar isAnimationActive={false} dataKey="목표" fill={NEUTRAL} radius={[0, 4, 4, 0]} barSize={12} />
                <Bar isAnimationActive={false} dataKey="현재" fill={C1} radius={[0, 4, 4, 0]} barSize={12}>
                  <LabelList dataKey="현재" position="right" fontSize={11} fill="#334155" formatter={(v) => `${v}%`} />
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
        <Section title={`주식 비중 추이 (목표 ${settings.stockPct}%)`}>
          <HistoryChart data={hist} dataKey="주식비중" color={C1} format={(v) => `${v}%`} />
        </Section>
      </div>

      <Section title={`스냅샷 기록 (${snapshots.length})`}>
        {snapshots.length === 0 ? (
          <p className="text-sm text-slate-500">입력 탭에서 저장할 때마다 날짜별로 기록돼요 (하루에 하나, 마지막 저장 기준).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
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
                  <tr key={s.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2">{s.date}</td>
                    <td className="py-2 text-right font-semibold">{formatCompact(s.total)}</td>
                    <td className="py-2 text-right">{formatCompact(s.stockValue)}</td>
                    <td className="py-2 text-right">{formatCompact(s.cashValue)}</td>
                    <td className="py-2 text-right">{formatPct(s.total > 0 ? (s.stockValue / s.total) * 100 : 0)}</td>
                    <td className="py-2 text-right">
                      <button
                        className="text-xs text-slate-400 hover:text-rose-600"
                        onClick={() => confirm(`${s.date} 기록을 지울까요?`) && removeSnap(s.id)}
                        aria-label={`${s.date} 기록 삭제`}
                      >
                        삭제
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
  if (data.length < 2) return <p className="text-sm text-slate-500">기록이 2개 이상 쌓이면 추이가 보여요.</p>
  return (
    <div className="h-52">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ left: 0, right: 12, top: 8 }}>
          <CartesianGrid vertical={false} stroke="#eef2f7" />
          <XAxis dataKey="date" tick={axis} axisLine={false} tickLine={false} />
          <YAxis tick={axis} width={56} axisLine={false} tickLine={false} tickFormatter={(v) => format(v)} domain={['auto', 'auto']} />
          <Tooltip contentStyle={tipStyle} formatter={(v) => [format(Number(v)), dataKey]} />
          <Line isAnimationActive={false} type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: color }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
