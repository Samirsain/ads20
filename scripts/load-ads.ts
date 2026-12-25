/**
 * Load test for ad serving: page views of 5 slots each, all in flight together, then their views.
 * Local servers only.  BASE_URL=http://localhost:3000 npx tsx scripts/load-ads.ts <linkCode> <concurrent requests> <seconds>
 */
import http from 'node:http'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local URL: ${BASE}`)
const [code, conc = '1000', secs = '15'] = process.argv.slice(2)
const SLOTS = 5
const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity })
const times: number[] = []
let errors = 0
let duplicates = 0
let pages = 0
let views = 0
const url = new URL(BASE)

function get(path: string, ip: string): Promise<string | null> {
  return new Promise((resolve) => {
    const at = performance.now()
    const fail = () => { errors++; resolve(null) }
    http
      .get({ agent, host: '127.0.0.1', port: url.port, path, headers: { 'x-forwarded-for': ip, 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/126 Mobile Safari/537.36' } }, (res) => {
        let body = ''
        res.on('data', (d) => (body += d))
        res.on('end', () => { times.push(performance.now() - at); if (res.statusCode! >= 400) fail(); else resolve(body) })
      })
      .on('error', fail)
  })
}
async function visitor(i: number, until: number) {
  await new Promise((r) => setTimeout(r, Math.random() * 1000))
  while (Date.now() < until) {
    const ip = `10.${i % 250}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`
    const pv = `load${i}x${Math.random().toString(36).slice(2, 14)}`
    const slots = await Promise.all(
      Array.from({ length: SLOTS }, (_, p) => get(`/api/ads/serve?c=${code}&f=native-feed&pv=${pv}&p=${p}`, ip))
    )
    const ads = slots.flatMap((s) => { const j = s ? JSON.parse(s) : { ads: [] }; return j.ads.map((a: { rotationId: string }) => ({ id: a.rotationId, rq: j.rq })) })
    if (new Set(ads.map((a) => a.id)).size !== ads.length) duplicates++
    pages++
    if (ads[0]) { await get(`/api/ads/imp?c=${code}&u=0&rq=${ads[0].rq}&cr=${ads[0].id}`, ip); views++ }
  }
}
async function main() {
  const visitors = Math.ceil(+conc / SLOTS)
  const start = Date.now()
  await Promise.all(Array.from({ length: visitors }, (_, i) => visitor(i, start + +secs * 1000)))
  times.sort((a, b) => a - b)
  const at = (q: number) => Math.round(times[Math.floor(times.length * q)] ?? 0)
  console.log(JSON.stringify({ concurrent: +conc, requests: times.length, perSecond: Math.round(times.length / ((Date.now() - start) / 1000)), p50: at(0.5), p95: at(0.95), p99: at(0.99), errors, pages, views, pagesWithDuplicate: duplicates }))
  process.exit(0)
}
void main()
