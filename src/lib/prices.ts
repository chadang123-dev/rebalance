import type { Currency, Holding } from './types'

export interface Quote {
  symbol: string
  price: number
  currency: Currency
  name: string
  at: string
}

export interface PriceFile {
  updatedAt: string
  fx: { rate: number; at: string; source: string } | null
  quotes: Record<string, Quote>
  missing: string[]
}

/** 종목코드 목록 파일 편집 주소 (GitHub 로그인 상태면 핸드폰에서도 바로 수정 가능) */
export const TICKERS_EDIT_URL = 'https://github.com/chadang123-dev/rebalance/edit/main/tickers.txt'

export function normalizeTicker(t: string | undefined): string {
  return (t ?? '').trim().toUpperCase()
}

/**
 * 배포 사이트에 같이 올라가는 prices.json(GitHub Actions가 장중 30분마다 갱신)을 읽는다.
 * 환율이 없으면 frankfurter(유럽중앙은행 기준)로 보충한다.
 */
export async function fetchPrices(): Promise<PriceFile | null> {
  let file: PriceFile | null = null
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}prices.json?t=${Date.now()}`, { cache: 'no-store' })
    if (res.ok) file = (await res.json()) as PriceFile
  } catch {
    // 오프라인 등
  }
  if (!file?.fx) {
    try {
      const res = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW')
      if (res.ok) {
        const j = (await res.json()) as { date: string; rates: { KRW: number } }
        file = {
          updatedAt: file?.updatedAt ?? new Date().toISOString(),
          quotes: file?.quotes ?? {},
          missing: file?.missing ?? [],
          fx: { rate: j.rates.KRW, at: `${j.date}T00:00:00Z`, source: '유럽중앙은행' },
        }
      }
    } catch {
      // 무시
    }
  }
  return file
}

/** 종목코드는 있는데 시세 파일에 없는 종목 (tickers.txt에 추가가 필요) */
export function missingTickers(holdings: Holding[], file: PriceFile | null): string[] {
  if (!file) return []
  return holdings.map((h) => normalizeTicker(h.ticker)).filter((t) => t && !file.quotes[t])
}

export function formatAt(iso: string | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
