import { useState } from 'react'
import { parseAmount } from '../lib/money'

interface Props {
  value: number
  onChange: (n: number) => void
  /** 화면 표시 단위 배수 (만원 단위면 10000) */
  scale?: number
  decimals?: number
  suffix?: string
  placeholder?: string
  ariaLabel: string
  className?: string
}

function fmt(n: number, decimals: number): string {
  if (!n) return ''
  return n.toLocaleString('ko-KR', { maximumFractionDigits: decimals })
}

/** 타이핑 중에도 천 단위 콤마를 넣는다. 억/만 같은 단위 글자가 있으면 그대로 둔다. */
function liveFormat(raw: string): string {
  if (!/^[\d,]*\.?\d*$/.test(raw)) return raw
  const [int, frac] = raw.replace(/,/g, '').split('.')
  const intFmt = int === '' ? '' : Number(int).toLocaleString('ko-KR')
  return frac !== undefined ? `${intFmt || '0'}.${frac}` : intFmt
}

/**
 * 숫자 입력칸: 포커스하면 전체 선택(바로 덮어쓰기), Enter로 다음 칸,
 * "2340만" "1.2억" 같은 한글 단위도 이해한다.
 */
export function NumberInput({ value, onChange, scale = 1, decimals = 0, suffix, placeholder = '0', ariaLabel, className = '' }: Props) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? fmt(value / scale, decimals + (scale > 1 ? 4 : 0))
  const invalid = text !== null && parseAmount(text) === null

  const commit = (raw: string) => {
    const n = parseAmount(raw)
    if (n === null) return
    // 한글 단위를 직접 쓴 경우는 이미 원 단위
    const real = /[억만천]/.test(raw) ? n : n * scale
    onChange(Math.max(0, real))
  }

  return (
    <div className={`relative ${className}`}>
      <input
        data-nav
        aria-label={ariaLabel}
        inputMode="decimal"
        enterKeyHint="next"
        autoComplete="off"
        style={suffix ? { paddingRight: `calc(${suffix.length * 0.75}rem + 1rem)` } : undefined}
        className={`field ${invalid ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-100' : ''}`}
        placeholder={placeholder}
        value={shown}
        onFocus={(e) => {
          setText(fmt(value / scale, decimals + (scale > 1 ? 4 : 0)))
          const el = e.currentTarget
          requestAnimationFrame(() => el.select())
        }}
        onChange={(e) => {
          const next = liveFormat(e.target.value)
          setText(next)
          commit(next)
        }}
        onBlur={() => setText(null)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          const all = Array.from(document.querySelectorAll<HTMLInputElement>('input[data-nav]'))
          const i = all.indexOf(e.currentTarget)
          if (i >= 0 && all[i + 1]) all[i + 1].focus()
          else e.currentTarget.blur()
        }}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{suffix}</span>}
    </div>
  )
}
