import { useState } from 'react'
import { usePortfolio } from '../store/portfolio'
import { NumberInput } from '../components/NumberInput'
import { Segmented } from '../components/ui'
import { formatCompact, formatKRW, formatMoney, formatUSD } from '../lib/money'
import { fetchPrices, formatAt, missingTickers, TICKERS_EDIT_URL } from '../lib/prices'
import { diffDays, parseISO } from '../lib/schedule'
import { useDerived } from '../useDerived'
import type { Currency, Holding } from '../lib/types'

export function InputPage({ onSaved }: { onSaved: () => void }) {
  const s = usePortfolio()
  const { total, stockPctNow } = useDerived()
  const { settings, holdings, cash, snapshots } = s
  const last = snapshots[snapshots.length - 1]
  const scale = settings.inputUnit === 'man' ? 10_000 : 1
  const krwSuffix = settings.inputUnit === 'man' ? '만원' : '원'
  const shares = settings.inputMode === 'shares'
  const hasUsd = settings.useUsd || holdings.some((h) => h.currency === 'USD')

  const prevOf = (id: string) => last?.items.find((i) => i.id === id)
  const [loading, setLoading] = useState(false)
  const missing = missingTickers(holdings, s.prices)
  const refresh = async () => {
    setLoading(true)
    const file = await fetchPrices()
    if (file) s.applyPrices(file)
    setLoading(false)
  }

  return (
    <div className="space-y-4 pb-28">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-slate-500">
          {last ? (
            <>
              마지막 입력 <b className="text-slate-700">{last.date.slice(5).replace('-', '/')}</b> · {diffDays(new Date(), parseISO(last.date))}일 전
            </>
          ) : (
            '아직 저장한 기록이 없어요'
          )}
        </div>
        <div className="flex gap-2">
          <Segmented
            size="sm"
            value={settings.inputMode}
            onChange={(v) => s.updateSettings({ inputMode: v })}
            options={[
              { value: 'shares', label: '수량' },
              { value: 'simple', label: '금액' },
            ]}
          />
          <Segmented
            size="sm"
            value={settings.inputUnit}
            onChange={(v) => s.updateSettings({ inputUnit: v })}
            options={[
              { value: 'won', label: '원' },
              { value: 'man', label: '만원' },
            ]}
          />
        </div>
      </div>

      {/* 자동 시세 상태 */}
      <div className="card flex flex-wrap items-center justify-between gap-2 p-3 text-xs text-slate-600">
        <div>
          <b className="text-slate-800">자동 시세</b>{' '}
          {s.prices ? <>현재가 {formatAt(s.prices.updatedAt)} 갱신</> : '불러오지 않음'} · 환율 <b className="tabular-nums">{settings.fxRate.toLocaleString('ko-KR')}</b>원
          {settings.fxAt && <span className="text-slate-400"> ({formatAt(settings.fxAt)})</span>}
        </div>
        <button className="btn-ghost px-2.5 py-1 text-xs" onClick={refresh} disabled={loading}>
          {loading ? '불러오는 중…' : '↻ 시세 새로고침'}
        </button>
        {missing.length > 0 && (
          <p className="w-full rounded-lg bg-amber-50 p-2 text-amber-900">
            <b>{missing.join(', ')}</b> 시세가 아직 없어요. 종목코드 목록에 추가하면 다음 수집(장중 30분마다)부터 자동으로 들어옵니다.{' '}
            <a className="font-semibold underline" href={TICKERS_EDIT_URL} target="_blank" rel="noreferrer">
              목록 수정하기
            </a>
          </p>
        )}
      </div>

      {/* 현금 */}
      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-700">현금</h2>
          <label className="flex items-center gap-2 text-xs text-slate-500">
            <input type="checkbox" checked={settings.useUsd} onChange={(e) => s.updateSettings({ useUsd: e.target.checked })} />
            달러 함께 관리
          </label>
        </div>
        <Row label="원화 현금">
          <NumberInput ariaLabel="원화 현금" value={cash.krw} scale={scale} suffix={krwSuffix} onChange={(n) => s.setCash({ krw: n })} />
        </Row>
        {settings.useUsd && (
          <Row label="달러 현금">
            <NumberInput ariaLabel="달러 현금" value={cash.usd} decimals={2} suffix="USD" onChange={(n) => s.setCash({ usd: n })} />
          </Row>
        )}
        {hasUsd && (
          <Row label="환율 (원/$)">
            <NumberInput ariaLabel="USD/KRW 환율" value={settings.fxRate} decimals={2} suffix="원" onChange={(n) => s.updateSettings({ fxRate: n })} />
          </Row>
        )}
        <p className="text-[11px] text-slate-400">팁: "2340만", "1.2억"처럼 입력해도 돼요. Enter를 누르면 다음 칸으로 넘어갑니다.</p>
      </section>

      {/* 종목 */}
      <section className="card">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-700">종목 {shares ? '(수량 × 현재가)' : '(평가금액)'}</h2>
          <span className="text-xs text-slate-400">이름·코드·목표 비중은 설정 탭에서</span>
        </div>
        {holdings.length === 0 && (
          <div className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
            아직 종목이 없어요. 아래에서 추가하거나
            <button className="ml-1 font-semibold text-blue-700 underline" onClick={s.loadSample}>
              예시 데이터로 둘러보기
            </button>
          </div>
        )}
        <ul className="divide-y divide-slate-100">
          {holdings.map((h) => (
            <HoldingRow
              key={h.id}
              h={h}
              scale={scale}
              krwSuffix={krwSuffix}
              shares={shares}
              prev={prevOf(h.id)?.native}
              fx={settings.fxRate}
              waiting={missing.includes((h.ticker ?? '').toUpperCase())}
            />
          ))}
        </ul>
        <QuickAdd />
      </section>

      {/* 하단 고정 저장 바 */}
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-10 px-3 md:bottom-4 md:left-56">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <div className="text-sm">
            <div className="text-xs text-slate-500">총자산 · 주식 {stockPctNow.toFixed(1)}%</div>
            <div className="text-lg font-bold tabular-nums">{formatCompact(total)}</div>
          </div>
          <button
            className="btn-primary px-5 py-3"
            disabled={total <= 0}
            onClick={() => {
              s.saveSnapshot()
              onSaved()
            }}
          >
            저장 & 리밸런싱 보기
          </button>
        </div>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-3">
      <span className="text-sm text-slate-600">{label}</span>
      {children}
    </div>
  )
}

function HoldingRow({
  h,
  scale,
  krwSuffix,
  shares,
  prev,
  fx,
  waiting,
}: {
  h: Holding
  scale: number
  krwSuffix: string
  shares: boolean
  prev?: number
  fx: number
  waiting: boolean
}) {
  const [code, setCode] = useState('')
  const update = usePortfolio((s) => s.updateHolding)
  const usd = h.currency === 'USD'
  const sc = usd ? 1 : scale
  const suffix = usd ? 'USD' : krwSuffix
  const change = prev !== undefined && prev > 0 ? ((h.value - prev) / prev) * 100 : null
  const krw = usd ? h.value * fx : h.value
  const dollars = usd ? h.value : fx > 0 ? h.value / fx : 0
  return (
    <li className="py-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <div className="min-w-0 truncate text-sm font-semibold">
          {h.name}
          {h.ticker && <span className="ml-1.5 text-[11px] font-normal text-slate-400">{h.ticker}</span>}
          {usd && <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">USD</span>}
        </div>
        <div className="shrink-0 text-[11px] text-slate-400 tabular-nums">
          {prev !== undefined ? <>이전 {formatMoney(prev, h.currency)}</> : '이전 기록 없음'}
          {change !== null && Math.abs(change) >= 0.05 && (
            <span className={`ml-1 font-semibold ${change > 0 ? 'text-red-600' : 'text-blue-600'}`}>
              {change > 0 ? '+' : ''}
              {change.toFixed(1)}%
            </span>
          )}
        </div>
      </div>
      {shares ? (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="label">보유 수량</span>
            <NumberInput
              ariaLabel={`${h.name} 보유 수량`}
              value={h.qty ?? 0}
              decimals={4}
              suffix="주"
              placeholder="수량"
              onChange={(n) => update(h.id, { qty: n, price: h.price ?? 0 })}
            />
          </div>
          <div>
            <span className="label">
              현재가{' '}
              {h.priceManual && h.price ? (
                <span className="text-violet-600">수동 입력{h.ticker ? ' · 시세 오면 자동 전환' : ''}</span>
              ) : h.ticker && h.priceAt ? (
                <span className="text-emerald-600">자동 {formatAt(h.priceAt)}</span>
              ) : waiting ? (
                <span className="text-amber-600">시세 대기 · 직접 입력 가능</span>
              ) : h.ticker ? (
                <span className="text-slate-400">불러오는 중…</span>
              ) : (
                <span className="text-amber-600">코드 필요</span>
              )}
            </span>
            <NumberInput
              className={waiting && !h.price ? 'rounded-xl ring-2 ring-amber-300' : ''}
              ariaLabel={`${h.name} 현재가`}
              value={h.price ?? 0}
              decimals={usd ? 2 : 0}
              suffix={usd ? '$' : '원'}
              placeholder="현재가"
              onChange={(n) => update(h.id, { price: n, qty: h.qty ?? 0, priceAt: undefined, priceManual: n > 0 ? true : undefined })}
            />
          </div>
          <div className="col-span-2 flex justify-end gap-2 text-sm tabular-nums">
            <b>{formatKRW(krw)}</b>
            <span className="text-slate-500">· {formatUSD(dollars)}</span>
          </div>
          {!h.ticker && (
            <form
              className="col-span-2 flex items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900"
              onSubmit={(e) => {
                e.preventDefault()
                if (code.trim()) update(h.id, { ticker: code.trim().toUpperCase() })
              }}
            >
              <span className="flex-1">종목코드를 넣으면 현재가·환율이 자동으로 들어와요</span>
              <input className="field w-24 py-1 text-left uppercase" placeholder="예: QLD" value={code} onChange={(e) => setCode(e.target.value)} aria-label={`${h.name} 종목코드`} />
              <button className="btn-primary px-2.5 py-1 text-xs" type="submit">
                적용
              </button>
            </form>
          )}
        </div>
      ) : (
        <>
          <NumberInput ariaLabel={`${h.name} 평가금액`} value={h.value} scale={sc} decimals={usd ? 2 : 0} suffix={suffix} onChange={(n) => update(h.id, { value: n })} />
          <div className="mt-1 text-right text-xs text-slate-500 tabular-nums">{usd ? formatKRW(krw) : formatUSD(dollars)}</div>
        </>
      )}
    </li>
  )
}

function QuickAdd() {
  const add = usePortfolio((s) => s.addHolding)
  const [name, setName] = useState('')
  const [ticker, setTicker] = useState('')
  const [currency, setCurrency] = useState<Currency>('KRW')
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button className="btn-ghost mt-3 w-full border-dashed" onClick={() => setOpen(true)}>
        + 종목 추가
      </button>
    )
  return (
    <form
      className="mt-3 flex flex-wrap gap-2 rounded-xl bg-slate-50 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        add({ name: name.trim(), ticker: ticker.trim().toUpperCase() || undefined, currency, targetPct: 0, value: 0, qty: 0, price: 0 })
        setName('')
        setTicker('')
      }}
    >
      <input autoFocus className="field min-w-0 flex-1 text-left" placeholder="종목명 (예: TIGER 미국나스닥100)" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="field w-32 text-left" placeholder="코드 (005930, QQQ)" value={ticker} onChange={(e) => setTicker(e.target.value)} />
      <Segmented
        size="sm"
        value={currency}
        onChange={setCurrency}
        options={[
          { value: 'KRW', label: '원화' },
          { value: 'USD', label: '달러' },
        ]}
      />
      <button className="btn-primary" type="submit">
        추가
      </button>
      <button className="btn-ghost" type="button" onClick={() => setOpen(false)}>
        닫기
      </button>
      <p className="w-full text-[11px] text-slate-500">종목코드를 넣으면 현재가가 자동으로 들어와요 (국내 6자리 코드, 미국 티커). 목표 비중은 0%로 추가되니 설정 탭에서 정하거나 "균등 분배"를 누르세요.</p>
    </form>
  )
}
