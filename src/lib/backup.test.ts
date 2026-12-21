import { describe, expect, it } from 'vitest'
import { exportText, importJson, importText } from './backup'
import { emptyData, sampleHoldings } from './defaults'

describe('백업 텍스트', () => {
  it('왕복 복원 (한글 포함)', () => {
    const d = { ...emptyData(), holdings: sampleHoldings() }
    const txt = exportText(d)
    expect(txt.startsWith('RBN1:')).toBe(true)
    const back = importText(`복사한 내용\n${txt}\n`)
    expect(back.holdings.map((h) => h.name)).toEqual(d.holdings.map((h) => h.name))
  })
  it('옛 백업(새 설정 항목 없음)도 기본값으로 채움', () => {
    const old = JSON.stringify({ app: 'personal-rebalance', schemaVersion: 1, data: { holdings: [], settings: { stockPct: 80 } } })
    const d = importJson(old)
    expect(d.settings.stockPct).toBe(80)
    expect(d.settings.scope).toBe('combined')
    expect(d.settings.orderUnit).toBe('whole')
    expect(d.settings.theme).toBe('system')
  })
  it('잘린 텍스트는 오류', () => {
    expect(() => importText('RBN1:@@@')).toThrow()
    expect(() => importText('hello')).toThrow()
  })
})
