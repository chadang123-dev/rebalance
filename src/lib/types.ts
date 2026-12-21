export type Currency = 'KRW' | 'USD'

export interface Holding {
  id: string
  name: string
  currency: Currency
  /** 주식 내부 목표 비중 (%), 주식 전체 = 100 */
  targetPct: number
  /** 현재 평가금액 (종목 통화 기준) */
  value: number
  /** 주수 모드: 현재가 (종목 통화 기준) */
  price?: number
  /** 주수 모드: 보유 수량 */
  qty?: number
  /** 자동 시세용 종목코드 (예: 005930, QQQ) */
  ticker?: string
  /** 현재가 기준 시각 (자동 시세면 ISO 시각) */
  priceAt?: string
  /** 현재가를 직접 입력함 (자동 시세가 들어오면 자동으로 해제) */
  priceManual?: boolean
}

export type ScheduleRule =
  | { kind: 'monthly'; day: number }
  | { kind: 'quarterly'; day: number }
  | { kind: 'semiannual'; day: number }
  | { kind: 'yearly'; month: number; day: number }
  | { kind: 'days'; days: number }

export type InputMode = 'simple' | 'shares'
export type InputUnit = 'won' | 'man'
export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  /** 전체 자산 중 주식 목표 비중 (%) */
  stockPct: number
  /** 허용 오차 (%p) */
  tolerance: number
  schedule: ScheduleRule
  /** USD/KRW 환율 */
  fxRate: number
  useUsd: boolean
  inputMode: InputMode
  inputUnit: InputUnit
  notify: boolean
  /** 앱을 열 때 현재가·환율 자동 반영 */
  autoPrice: boolean
  /** 환율 기준 시각 */
  fxAt?: string
  /** 리밸런싱 범위: 통합 / 주식 내부만 */
  scope: 'combined' | 'inner'
  /** 주문 단위: 정수 주수 / 소수점 */
  orderUnit: 'whole' | 'fractional'
  /** 화면 테마 */
  theme: Theme
}

export interface Cash {
  krw: number
  usd: number
}

export interface SnapshotItem {
  id: string
  name: string
  /** 원화 환산 평가금액 */
  value: number
  /** 종목 통화 기준 원래 금액 */
  native: number
  currency: Currency
}

export interface Snapshot {
  id: string
  /** YYYY-MM-DD */
  date: string
  total: number
  stockValue: number
  cashValue: number
  items: SnapshotItem[]
}

export interface RebalanceAction {
  name: string
  amount: number
  shares?: number
}

export interface RebalanceRecord {
  id: string
  date: string
  mode: 'standard' | 'deposit'
  deposit?: number
  total: number
  actions: RebalanceAction[]
}

export interface PortfolioData {
  settings: Settings
  holdings: Holding[]
  cash: Cash
  snapshots: Snapshot[]
  log: RebalanceRecord[]
  /** 마지막 리밸런싱 완료일 YYYY-MM-DD */
  lastRebalancedAt: string | null
  /** 앱 사용 시작일 YYYY-MM-DD (첫 예정일 기준) */
  startedAt: string
}
