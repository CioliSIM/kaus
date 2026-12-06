// ── THE FOUR MISTAKES EACH CHAPTER'S OWN PAGE NAMES ──────────────────────
// Writes src/components/chapterTraps.js: for every chapter, the four beliefs
// the question bank sets a trap for most often, most frequent first. The
// chapter landing prints them under the two doors ("Thoughts this chapter
// takes apart"), and tools/prerender.mjs writes them into each chapter's own
// HTML page, so a reader and a search engine both meet what the chapter is
// actually about rather than one line and two buttons.
//
//   node tools/chapter-traps.mjs
//
// Not run by the build: the ids are stable, and a belief that disappears is
// filtered out at runtime by beliefExists, so a stale list loses a line
// rather than breaking a page. Run it again after the bank changes a lot.
import fs from "node:fs"
import path from "node:path"
import { POOL_INDEX } from "../src/components/poolIndex.js"
import { BELIEF_SPINE } from "../src/components/beliefSpine.js"

const PER = 4
const count = {}
for (const row of POOL_INDEX) {
  const [ch, , , , , traps] = row
  for (const [, id] of traps || []) {
    if (!id || !BELIEF_SPINE[id] || BELIEF_SPINE[id].m !== ch) continue
    count[ch] ??= new Map()
    count[ch].set(id, (count[ch].get(id) || 0) + 1)
  }
}
const order = Object.keys(BELIEF_SPINE)
const out = {}
for (let ch = 1; ch <= 22; ch++) {
  const m = count[ch] || new Map()
  out[ch] = [...m.entries()]
    .sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]))
    .slice(0, PER).map(([id]) => id)
}
// THREE QUESTIONS PER CHAPTER, in both languages, for the "you will meet
// these" list on the same landing. Short ones, different skills where
// possible, easiest first, so the list reads as a taste and not a test.
// The Italian comes from pool-it/chN.js, matched on the English start `k`.
const samples = {}
for (let ch = 1; ch <= 22; ch++) {
  const en = (await import(`../src/components/pool/ch${ch}.js`)).Q || []
  let it = []
  try { it = (await import(`../src/components/pool-it/ch${ch}.js`)).IT || [] } catch {}
  const rows = en.map((q, i) => ({ q, t: it[i] }))
    .filter(({ q, t }) => q && typeof q.q === "string" && q.q.length <= 90 && !/<|\{/.test(q.q)
      && t && typeof t.k === "string" && q.q.startsWith(t.k) && typeof t.q === "string")
    .sort((a, b) => (a.q.difficulty || 2) - (b.q.difficulty || 2))
  const pick = [], skills = new Set()
  for (const r of rows) { if (pick.length < 3 && !skills.has(r.q.skill)) { pick.push(r); skills.add(r.q.skill) } }
  for (const r of rows) { if (pick.length < 3 && !pick.includes(r)) pick.push(r) }
  samples[ch] = pick.map(({ q, t }) => ({ en: q.q, it: t.q }))
}
const file = `// ── GENERATED FILE, DO NOT EDIT BY HAND ──────────────────────────────────────
// Written by \`node tools/chapter-traps.mjs\`. For each chapter, the four
// beliefs its questions set a trap for most often. Printed on the chapter
// landing and in the chapter's own HTML page (tools/prerender.mjs).
export const CHAPTER_TRAPS = ${JSON.stringify(out)}
// Three of each chapter's practice questions, English and Italian, for the
// same landing: a taste of the practice, never with the answer.
export const CHAPTER_SAMPLES = ${JSON.stringify(samples)}
`
fs.writeFileSync(path.join(process.cwd(), "src/components/chapterTraps.js"), file)
console.log(Object.entries(out).map(([k, v]) => `${k}:${v.length}/${samples[k].length}`).join(" "))
