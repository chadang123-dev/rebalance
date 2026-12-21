import { useRef, useState } from 'react'
import { pickData, usePortfolio } from '../store/portfolio'
import { Section, Segmented } from '../components/ui'
import { stockWeightsSum } from '../lib/rebalance'
import { buildIcs, downloadText } from '../lib/ics'
import { backupFilename, exportJson, exportText, importJson, importText } from '../lib/backup'
import { copyText } from '../lib/clipboard'
import { Modal } from '../components/Modal'
import { Icon } from '../components/Icon'
import { notificationsSupported, requestPermission } from '../lib/notify'
import { TICKERS_EDIT_URL } from '../lib/prices'
import { dDayLabel, describeRule, todayISO } from '../lib/schedule'
import { useDerived } from '../useDerived'
import type { Currency, ScheduleRule, Theme } from '../lib/types'

type Kind = ScheduleRule['kind']

export function SettingsPage() {
  const s = usePortfolio()
  const { due, daysLeft } = useDerived()
  const { settings, holdings } = s
  const sum = stockWeightsSum(holdings)
  const diff = Math.round((100 - sum) * 100) / 100
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasted, setPasted] = useState('')
  const rule = settings.schedule

  const setRule = (kind: Kind) => {
    const day = 'day' in rule ? rule.day : 1
    const next: ScheduleRule =
      kind === 'days' ? { kind, days: 30 } : kind === 'yearly' ? { kind, month: 1, day } : { kind, day }
    s.updateSettings({ schedule: next })
  }

  return (
    <div className="space-y-4">
      <Section title="화면 테마" right={
          <Segmented<Theme>
            size="sm"
            value={settings.theme}
            onChange={(v) => s.updateSettings({ theme: v })}
            options={[
              { value: 'system', label: <><Icon name="monitor" size={14} />시스템</> },
              { value: 'light', label: <><Icon name="sun" size={14} />라이트</> },
              { value: 'dark', label: <><Icon name="moon" size={14} />다크</> },
            ]}
          />
        }
      >
        <p className="-mt-2 text-xs text-ink-3">시스템을 고르면 휴대폰·PC의 다크 모드 설정을 따라가요.</p>
      </Section>

      <Section title="주식 vs 현금 목표 비중" desc="전체 자산 기준">
        <div className="flex items-center gap-3">
          <span className="w-16 text-sm font-semibold text-[var(--series-1)]">주식</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={settings.stockPct}
            onChange={(e) => s.setStockPct(+e.target.value)}
            className="flex-1 accent-brand"
            aria-label="주식 목표 비중"
          />
          <span className="w-16 text-right text-sm font-semibold text-cash">현금</span>
        </div>
        <div className="mt-3 flex items-center justify-center gap-3 text-lg font-bold tabular-nums">
          <PctInput value={settings.stockPct} onChange={s.setStockPct} label="주식 %" />
          <span className="text-ink-3">:</span>
          <PctInput value={100 - settings.stockPct} onChange={(v) => s.setStockPct(100 - v)} label="현금 %" />
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {[60, 70, 75, 80, 90].map((p) => (
            <button key={p} className={`btn-ghost rounded-xl px-3 py-1.5 text-xs ${settings.stockPct === p ? 'bg-brand-soft text-brand' : ''}`} onClick={() => s.setStockPct(p)}>
              {p}:{100 - p}
            </button>
          ))}
        </div>
      </Section>

      <Section
        title="종목 목표 비중"
        desc="주식 안에서 · 주식 = 100%"
        right={
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${diff === 0 ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'}`}>
              합계 {sum.toFixed(1)}% {diff > 0 ? `· ${diff}% 남음` : diff < 0 ? `· ${-diff}% 초과` : '✓'}
            </span>
            <button className="btn-ghost rounded-xl px-3 py-1.5 text-xs" onClick={s.equalizeWeights} disabled={holdings.length === 0}>
              균등 분배
            </button>
          </div>
        }
      >
        <ul className="space-y-2">
          {holdings.map((h, i) => (
            <li key={h.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-surface-2 p-2.5">
              <div className="flex w-full min-w-0 gap-2 sm:w-auto sm:flex-1">
                <input className="field min-w-0 flex-1 bg-surface text-left" value={h.name} aria-label="종목명" onChange={(e) => s.updateHolding(h.id, { name: e.target.value })} />
                <input
                  className="field w-24 bg-surface text-left uppercase"
                  value={h.ticker ?? ''}
                  placeholder="코드"
                  aria-label={`${h.name} 종목코드`}
                  onChange={(e) => s.updateHolding(h.id, { ticker: e.target.value.trim().toUpperCase() || undefined })}
                />
              </div>
              <Segmented<Currency>
                size="sm"
                value={h.currency}
                onChange={(c) => s.updateHolding(h.id, { currency: c })}
                options={[
                  { value: 'KRW', label: '₩' },
                  { value: 'USD', label: '$' },
                ]}
              />
              <div className="flex items-center gap-2">
                <div className="relative w-24">
                  <input
                    type="number"
                    inputMode="decimal"
                    className="field bg-surface pr-7"
                    value={h.targetPct || ''}
                    placeholder="0"
                    aria-label={`${h.name} 목표 비중`}
                    onChange={(e) => s.updateHolding(h.id, { targetPct: Math.max(0, +e.target.value || 0) })}
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-3">%</span>
                </div>
              </div>
              <div className="ml-auto flex justify-end gap-1">
                <IconBtn label="위로" onClick={() => s.moveHolding(h.id, -1)} disabled={i === 0}>
                  <Icon name="arrow-up" size={16} />
                </IconBtn>
                <IconBtn label="아래로" onClick={() => s.moveHolding(h.id, 1)} disabled={i === holdings.length - 1}>
                  <Icon name="arrow-down" size={16} />
                </IconBtn>
                <IconBtn label="삭제" danger onClick={() => confirm(`${h.name}을(를) 삭제할까요?`) && s.removeHolding(h.id)}>
                  <Icon name="trash" size={16} />
                </IconBtn>
              </div>
            </li>
          ))}
        </ul>
        <button className="btn-ghost mt-3 w-full py-3 text-brand" onClick={() => s.addHolding({ name: '새 종목', currency: 'KRW', targetPct: 0, value: 0, qty: 0, price: 0 })}>
          <Icon name="plus" size={16} strokeWidth={2.2} />
          종목 추가
        </button>
        <p className="mt-3 text-[11px] text-ink-3">
          종목코드(국내 6자리, 미국 티커)를 넣으면 현재가가 자동으로 들어와요. 처음 쓰는 코드는{' '}
          <a className="font-semibold text-brand underline" href={TICKERS_EDIT_URL} target="_blank" rel="noreferrer">
            종목코드 목록
          </a>
          에도 한 줄 추가해 주세요.
        </p>
        <p className="mt-1 text-[11px] text-ink-3">합계가 100%가 아니어도 계산은 비율대로 맞춰서 해요. 그래도 100%로 맞춰 두는 걸 권장합니다.</p>
      </Section>

      <Section title="괴리 경고 · 환율">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">허용 오차 (① 주식/현금, ② 종목 비중 중 하나라도 이만큼 벗어나면 "리밸런싱 필요")</span>
            <div className="mt-1 flex items-center gap-2">
              <input type="range" min={1} max={15} step={0.5} value={settings.tolerance} onChange={(e) => s.updateSettings({ tolerance: +e.target.value })} className="flex-1 accent-brand" />
              <b className="w-16 text-right tabular-nums">±{settings.tolerance}%p</b>
            </div>
          </label>
          <label className="block">
            <span className="label">
              USD/KRW 환율 {settings.autoPrice ? '(자동)' : '(직접 입력)'}
            </span>
            <div className="mt-1 flex items-center gap-2">
              <input type="number" className="field" value={settings.fxRate || ''} onChange={(e) => s.updateSettings({ fxRate: +e.target.value || 0 })} />
              <label className="flex shrink-0 items-center gap-1 text-xs text-ink-2">
                <input type="checkbox" className="accent-brand" checked={settings.useUsd} onChange={(e) => s.updateSettings({ useUsd: e.target.checked })} /> 달러 현금
              </label>
            </div>
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="accent-brand" checked={settings.autoPrice} onChange={(e) => s.updateSettings({ autoPrice: e.target.checked })} />
            앱을 열 때 현재가·환율 자동 반영 (장중 30분마다 수집된 시세, 최대 30분~1시간 늦을 수 있음)
          </label>
        </div>
      </Section>

      <Section title="리밸런싱 주기 · 알림" right={<span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-2">다음 {todayISO(due)} ({dDayLabel(daysLeft)})</span>}>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field w-auto text-left" value={rule.kind} onChange={(e) => setRule(e.target.value as Kind)} aria-label="주기">
            <option value="monthly">매월</option>
            <option value="quarterly">분기별 (3·6·9·12월)</option>
            <option value="semiannual">반기별 (6·12월)</option>
            <option value="yearly">연 1회</option>
            <option value="days">직접 일수 지정</option>
          </select>
          {rule.kind === 'yearly' && (
            <select className="field w-auto" value={rule.month} onChange={(e) => s.updateSettings({ schedule: { ...rule, month: +e.target.value } })} aria-label="월">
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}월
                </option>
              ))}
            </select>
          )}
          {'day' in rule && (
            <select className="field w-auto" value={rule.day} onChange={(e) => s.updateSettings({ schedule: { ...rule, day: +e.target.value } })} aria-label="일">
              {Array.from({ length: 28 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}일
                </option>
              ))}
            </select>
          )}
          {rule.kind === 'days' && (
            <div className="relative w-28">
              <input type="number" min={1} className="field pr-8" value={rule.days} onChange={(e) => s.updateSettings({ schedule: { kind: 'days', days: Math.max(1, +e.target.value || 1) } })} aria-label="일수" />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-3">일</span>
            </div>
          )}
        </div>
        <p className="mt-2 text-xs text-ink-3">{describeRule(rule)} · 완료 처리하면 다음 예정일로 넘어가요. (일자는 1~28일 중 선택: 모든 달에 있는 날짜)</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-surface-2 p-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold"><Icon name="calendar" size={16} className="text-brand" />캘린더 반복 알람 (추천)</div>
            <p className="mt-1 text-xs text-ink-3">.ics 파일을 받아 구글/애플 캘린더에 추가하면 앱을 안 열어도 3일 전·당일 오전 9시에 휴대폰 알림이 와요.</p>
            <button
              className="btn-primary mt-3"
              onClick={() => downloadText(`rebalance-${rule.kind}.ics`, buildIcs(rule, due), 'text/calendar;charset=utf-8')}
            >
              .ics 다운로드
            </button>
          </div>
          <div className="rounded-2xl bg-surface-2 p-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold"><Icon name="bell" size={16} className="text-brand" />브라우저 알림</div>
            <p className="mt-1 text-xs text-ink-3">앱을 열었을 때(또는 열어 둔 동안) D-3·D-Day·괴리 초과를 알려 줘요. 브라우저를 닫으면 오지 않습니다.</p>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-brand"
                checked={settings.notify}
                disabled={!notificationsSupported()}
                onChange={async (e) => {
                  if (!e.target.checked) return s.updateSettings({ notify: false })
                  const p = await requestPermission()
                  s.updateSettings({ notify: p === 'granted' })
                  if (p !== 'granted') setMsg('알림 권한이 허용되지 않았어요. 브라우저 설정에서 허용해 주세요.')
                }}
              />
              {notificationsSupported() ? '알림 받기' : '이 브라우저는 알림을 지원하지 않아요'}
            </label>
          </div>
        </div>
      </Section>

      <Section title="데이터 백업">
        <div className="mb-4 rounded-2xl bg-brand-soft p-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-brand"><Icon name="devices" size={16} />텍스트로 기기 간 옮기기</div>
          <p className="mt-1 text-xs text-ink-2">복사한 텍스트를 카톡 "나와의 채팅" 등으로 보낸 뒤, 다른 기기에서 붙여넣으면 그대로 옮겨져요.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="btn-primary"
              onClick={async () => {
                const ok = await copyText(exportText(pickData(usePortfolio.getState())))
                setMsg(ok ? '백업 텍스트를 복사했어요. 메신저에 붙여넣어 보내세요.' : '복사에 실패했어요. JSON 내보내기를 써 주세요.')
              }}
            >
              백업 텍스트 복사
            </button>
            <button className="btn-ghost bg-surface" onClick={() => setPasteOpen(true)}>
              텍스트 붙여넣기로 복원
            </button>
          </div>
        </div>
        <p className="mb-3 text-xs text-ink-3">데이터는 이 브라우저에만 저장돼요. 브라우저 데이터를 지우거나 기기를 바꾸기 전에 꼭 JSON으로 내보내 두세요.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => downloadText(backupFilename(), exportJson(pickData(usePortfolio.getState())), 'application/json')}>
            <Icon name="download" size={16} />
            JSON 내보내기
          </button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={16} />
            JSON 불러오기
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const data = importJson(await f.text())
                if (!confirm('지금 데이터를 백업 파일 내용으로 바꿀까요?')) return
                s.replaceAll(data)
                setMsg(`불러왔어요: 종목 ${data.holdings.length}개, 스냅샷 ${data.snapshots.length}개`)
              } catch (err) {
                setMsg((err as Error).message)
              }
            }}
          />
          <button className="btn-ghost text-danger hover:text-danger" onClick={() => confirm('모든 데이터를 지울까요? 되돌릴 수 없어요.') && s.resetAll()}>
            전체 초기화
          </button>
        </div>
        {msg && <p className="mt-3 text-sm font-semibold text-ink">{msg}</p>}
      </Section>

      {pasteOpen && (
        <Modal title="텍스트 붙여넣기로 복원" onClose={() => setPasteOpen(false)}>
          <p className="mb-3 text-xs text-ink-3">다른 기기에서 복사한 "RBN1:"로 시작하는 텍스트 전체를 붙여넣으세요. 지금 이 기기의 데이터는 덮어써져요.</p>
          <textarea
            className="field h-32 w-full text-left font-mono text-xs"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="RBN1:..."
            aria-label="백업 텍스트"
          />
          <div className="mt-3 flex gap-2">
            <button
              className="btn-primary flex-1"
              disabled={!pasted.trim()}
              onClick={() => {
                try {
                  const data = importText(pasted)
                  s.replaceAll(data)
                  setMsg(`복원했어요: 종목 ${data.holdings.length}개, 스냅샷 ${data.snapshots.length}개`)
                  setPasted('')
                  setPasteOpen(false)
                } catch (err) {
                  setMsg((err as Error).message)
                  setPasteOpen(false)
                }
              }}
            >
              복원
            </button>
            <button className="btn-ghost" onClick={() => setPasteOpen(false)}>
              취소
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function PctInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="relative w-24">
      <input type="number" min={0} max={100} className="field pr-7 text-center text-lg font-bold" value={value} aria-label={label} onChange={(e) => onChange(+e.target.value || 0)} />
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-3">%</span>
    </div>
  )
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-9 w-9 place-items-center rounded-xl bg-surface text-ink-2 transition disabled:opacity-30 ${danger ? 'hover:bg-danger-soft hover:text-danger' : 'hover:text-ink'}`}
    >
      {children}
    </button>
  )
}
