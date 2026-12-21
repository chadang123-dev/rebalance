import type { ReactNode } from 'react'
import { formatKRW, formatNumber } from '../lib/money'
import { Icon } from './Icon'

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
}: {
  value: T
  options: { value: T; label: ReactNode; ariaLabel?: string }[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div role="radiogroup" className="inline-flex rounded-2xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.ariaLabel}
          onClick={() => onChange(o.value)}
          className={`inline-flex items-center gap-1 rounded-xl font-semibold transition ${size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm'} ${
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink-2'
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
    return <span className="inline-flex rounded-xl bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink-3">유지</span>
  }
  const buy = amount > 0
  return (
    <span className={`inline-flex flex-col items-end rounded-xl px-3 py-1.5 text-xs font-bold tabular-nums ${buy ? 'bg-buy-soft text-buy' : 'bg-sell-soft text-sell'}`}>
      <span className="inline-flex items-center gap-0.5">
        <Icon name={buy ? 'arrow-up' : 'arrow-down'} size={12} strokeWidth={2.6} />
        {buy ? '매수 +' : '매도 −'}
        {formatKRW(Math.abs(amount)).replace('원', '')}원
      </span>
      {shares !== undefined && (
        <span className="font-semibold opacity-75">{shares === 0 ? '1주 미만' : `${buy ? '+' : '−'}${formatNumber(Math.abs(shares), 4)}주`}</span>
      )}
    </span>
  )
}

export function Stat({ label, value, sub, tone = 'default' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'default' | 'warn' }) {
  const warn = tone === 'warn'
  return (
    <div className={`card ${warn ? 'bg-warn-soft' : ''}`}>
      <div className={`flex items-center gap-1 text-[13px] font-medium ${warn ? 'text-warn' : 'text-ink-3'}`}>
        {warn && <Icon name="alert" size={14} />}
        {label}
      </div>
      <div className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-3">{sub}</div>}
    </div>
  )
}

export function Section({ title, desc, right, children }: { title: string; desc?: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-ink">{title}</h2>
          {desc && <p className="mt-0.5 text-xs text-ink-3">{desc}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}
