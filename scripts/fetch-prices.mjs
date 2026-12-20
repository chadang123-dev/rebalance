// tickers.txt에 적힌 종목의 현재가와 USD/KRW 환율을 Yahoo에서 받아 prices.json으로 저장한다.
// 사용: node scripts/fetch-prices.mjs [출력경로=public/prices.json]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const out = process.argv[2] ?? 'public/prices.json'
const tickers = readFileSync(new URL('../tickers.txt', import.meta.url), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.replace(/#.*/, '').trim().toUpperCase())
  .filter(Boolean)

const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function chart(symbol) {
  for (const host of HOSTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; rebalance-price-bot)' },
        })
        if (res.status === 404) return null
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const meta = (await res.json())?.chart?.result?.[0]?.meta
        if (!meta || typeof meta.regularMarketPrice !== 'number') return null
        return {
          symbol: meta.symbol,
          price: meta.regularMarketPrice,
          currency: meta.currency,
          name: meta.shortName || meta.longName || meta.symbol,
          at: new Date((meta.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString(),
        }
      } catch (e) {
        console.warn(`  ${symbol} @${host}: ${e.message}`)
        await sleep(800)
      }
    }
  }
  return null
}

/** 6자리 국내 코드는 코스피(.KS) → 코스닥(.KQ) 순서로 찾는다 */
function candidates(t) {
  if (/^[0-9][0-9A-Z]{5}$/.test(t)) return [`${t}.KS`, `${t}.KQ`]
  return [t]
}

const quotes = {}
const missing = []
for (const t of tickers) {
  let q = null
  for (const sym of candidates(t)) {
    q = await chart(sym)
    if (q) break
  }
  if (q && (q.currency === 'KRW' || q.currency === 'USD')) {
    quotes[t] = q
    console.log(`✓ ${t} → ${q.symbol} ${q.price} ${q.currency} (${q.name})`)
  } else {
    missing.push(t)
    console.log(`✗ ${t} 시세 없음${q ? ` (통화 ${q.currency} 미지원)` : ''}`)
  }
  await sleep(300)
}

const fxq = await chart('KRW=X')
const fx = fxq ? { rate: fxq.price, at: fxq.at, source: 'Yahoo KRW=X' } : null
console.log(fx ? `✓ USD/KRW ${fx.rate}` : '✗ 환율 없음')

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify({ updatedAt: new Date().toISOString(), fx, quotes, missing }, null, 2))
console.log(`→ ${out} (${Object.keys(quotes).length}/${tickers.length})`)
