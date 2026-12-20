import type { PortfolioData } from './types'
import { DEFAULT_SETTINGS, emptyData } from './defaults'
import { todayISO } from './schedule'

export const APP_ID = 'personal-rebalance'
export const SCHEMA_VERSION = 1

export function exportJson(data: PortfolioData): string {
  return JSON.stringify({ app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data }, null, 2)
}

export function backupFilename(): string {
  return `rebalance-backup-${todayISO()}.json`
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 백업 JSON을 검증하고 빠진 값은 기본값으로 채운다. 잘못된 파일이면 Error. */
export function importJson(text: string): PortfolioData {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('JSON 파일을 읽을 수 없습니다.')
  }
  if (!isObj(parsed) || parsed.app !== APP_ID || !isObj(parsed.data)) {
    throw new Error('이 앱에서 내보낸 백업 파일이 아닙니다.')
  }
  if (typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > SCHEMA_VERSION) {
    throw new Error('더 새로운 버전의 앱에서 만든 백업입니다.')
  }
  const d = parsed.data
  const base = emptyData()
  if (!Array.isArray(d.holdings)) throw new Error('백업에 종목 목록이 없습니다.')
  return {
    settings: { ...DEFAULT_SETTINGS, ...(isObj(d.settings) ? d.settings : {}) },
    holdings: d.holdings as PortfolioData['holdings'],
    cash: { ...base.cash, ...(isObj(d.cash) ? d.cash : {}) },
    snapshots: Array.isArray(d.snapshots) ? (d.snapshots as PortfolioData['snapshots']) : [],
    log: Array.isArray(d.log) ? (d.log as PortfolioData['log']) : [],
    lastRebalancedAt: typeof d.lastRebalancedAt === 'string' ? d.lastRebalancedAt : null,
    startedAt: typeof d.startedAt === 'string' ? d.startedAt : base.startedAt,
  }
}
