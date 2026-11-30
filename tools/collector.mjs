// ── A destination for the counters, small enough to read in one sitting ──────
//   node tools/collector.mjs            listens on 8787 and writes events.jsonl
//   node tools/collector.mjs --report   prints the funnel out of that file
//
// src/components/measure.js sends nothing until it is given somewhere to send
// it. This is that somewhere: a reference collector, so the measurement can
// be seen working before anybody signs up to a service, and so the shape of
// what arrives is something you can look at rather than take on trust.
//
//   SITE: VITE_MEASURE_URL=http://127.0.0.1:8787/collect npm run build
//
// It keeps nothing but what the beacon carries: an event name, a timestamp, a
// chapter number and a band. No address is written down, no header is kept,
// no cookie is set, and there is no identifier to join rows with, which is
// the same promise the card in the app makes to the reader. Rows are one JSON
// object per line, so the file can be read with anything.
//
// It is deliberately not a product. Thirty lines of Node with no dependencies
// can be deployed as a serverless function, or replaced by a hosted service
// the day one is chosen: the app sends the same body either way.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOG = path.join(ROOT, 'tools/events.jsonl')
const PORT = Number(process.env.PORT || 8787)

// THE PATH, AND THEN THE THINGS THAT ARE NOT ON IT. Reading all nine
// counters as one ladder would say that everybody who finished a run then
// failed to read a chapter through, which is not a drop: they are different
// routes through the same site. Only the first list is a sequence.
const FUNNEL = [
  ['landing_seen', 'saw the opening'],
  ['landing_played', 'touched the puzzle'],
  ['home_seen', 'reached the home'],
  ['chapter_opened', 'opened a chapter'],
  ['practice_started', 'began a run'],
  ['practice_finished', 'finished the run'],
]
const ALSO = [
  ['chapter_finished', 'read a chapter through'],
  ['due_started', 'came back to what was due'],
  ['record_saved', 'took a copy of the record'],
]

if (process.argv.includes('--report')) {
  report()
} else {
  http.createServer((req, res) => {
    // A browser beacon is a cross-origin POST, so it needs these two and
    // nothing else.
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'content-type')
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }
    if (req.method !== 'POST') { res.writeHead(405); res.end(); return }
    let body = ''
    req.on('data', c => { body += c; if (body.length > 64_000) req.destroy() })
    req.on('end', () => {
      try {
        const data = JSON.parse(body)
        const rows = Array.isArray(data.events) ? data.events : []
        const out = rows
          .filter(r => r && typeof r.e === 'string')
          .map(r => JSON.stringify({ e: r.e, t: r.t || Date.now(), at: r.at, band: r.band }))
        if (out.length) fs.appendFileSync(LOG, out.join('\n') + '\n')
        console.log(`+${out.length} ${out.map(o => JSON.parse(o).e).join(' ')}`)
      } catch { /* a body that is not ours is dropped without a word */ }
      res.writeHead(204); res.end()
    })
  }).listen(PORT, () => {
    console.log(`collecting on http://127.0.0.1:${PORT}/collect -> ${LOG}`)
    console.log(`build the site with VITE_MEASURE_URL=http://127.0.0.1:${PORT}/collect`)
  })
}

function report() {
  let rows = []
  try {
    rows = fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  } catch {
    console.log('no events yet: run the collector, then use the site.')
    return
  }
  const count = {}
  for (const r of rows) count[r.e] = (count[r.e] || 0) + 1
  const top = count[FUNNEL[0][0]] || 0
  console.log(`${rows.length} events\n`)
  let prev = null
  for (const [name, said] of FUNNEL) {
    const n = count[name] || 0
    const ofTop = top ? ` ${(n / top * 100).toFixed(0)}% of arrivals` : ''
    const drop = prev != null && prev > 0 && n <= prev
      ? `  (${((1 - n / prev) * 100).toFixed(0)}% stopped here)` : ''
    console.log(`  ${String(n).padStart(6)}  ${said.padEnd(26)}${ofTop}${drop}`)
    prev = n
  }
  console.log('')
  for (const [name, said] of ALSO) {
    console.log(`  ${String(count[name] || 0).padStart(6)}  ${said}`)
  }
  const byChapter = {}
  for (const r of rows) if (r.e === 'chapter_opened' && r.at) byChapter[r.at] = (byChapter[r.at] || 0) + 1
  const ch = Object.entries(byChapter).sort((a, b) => b[1] - a[1])
  if (ch.length) console.log('\n  chapters opened:', ch.map(([n, c]) => `${n}:${c}`).join(' '))
  const bands = {}
  for (const r of rows) if (r.e === 'practice_finished' && r.band) bands[r.band] = (bands[r.band] || 0) + 1
  if (Object.keys(bands).length) console.log('  runs ended:', Object.entries(bands).map(([b, c]) => `${b} ${c}`).join(', '))
}
