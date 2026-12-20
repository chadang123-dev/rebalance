import type { ReactNode } from 'react'
import { formatKRW, formatNumber } from '../lib/money'

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div role="radiogroup" className="inline-flex rounded-xl bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg font-semibold transition ${size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'} ${
            value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 매수(빨강)/매도(파랑)/유지 배지 — 국내 증권사 관례 색 + 글자 */
export function ActionBadge({ amount, shares, threshold }: { amount: number; shares?: number; threshold: number }) {
  if (Math.abs(amount) < threshold) {
    return <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">유지</span>
  }
  const buy = amount > 0
  return (
    <span
      className={`inline-flex flex-col items-end rounded-xl px-2.5 py-1 text-xs font-bold tabular-nums ${
        buy ? 'bg-red-50 text-red-700 ring-1 ring-red-200' : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
      }`}
    >
      <span>
        {buy ? '▲ 매수 +' : '▼ 매도 −'}
        {formatKRW(Math.abs(amount)).replace('원', '')}원
      </span>
      {shares !== undefined && (
        <span className="font-semibold opacity-80">
          {shares === 0 ? '1주 미만' : `${buy ? '+' : '−'}${formatNumber(Math.abs(shares), 4)}주`}
        </span>
      )}
    </span>
  )
}

export function Stat({ label, value, sub, tone = 'default' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'default' | 'warn' }) {
  return (
    <div className={`card ${tone === 'warn' ? 'border-amber-300 bg-amber-50' : ''}`}>
      <div className="label">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-700">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}
