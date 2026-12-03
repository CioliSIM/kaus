// ── THE BELIEFS IN ITALIAN ───────────────────────────────────────────────────
// beliefs-it/bN.js, one file per translated chapter, keyed by the same ids
// as beliefs/bN.js. Only the sentences are here; the spine (skill, chapter,
// slide) stays English and is never replaced. misconceptions.js asks
// ensureItalianBeliefs() when it fetches a chapter in Italian, and the two
// getters below are what a screen reads.

import { L, isIt } from "./lang"

const IT = {}                 // id -> { you, but, what, world }
const tried = new Map()       // chapter -> promise

export function ensureItalianBeliefs(k) {
  const n = Number(k)
  if (tried.has(n)) return tried.get(n)
  const p = import(`./beliefs-it/b${n}.js`)
    .then(m => { Object.assign(IT, (m && m.BELIEFS_IT) || {}); return true })
    .catch(() => false)
  tried.set(n, p)
  return p
}

const merged = new Map()
// The entry a screen shows: the English one, with its sentences in Italian
// when the reader reads Italian and the chapter has been translated. The
// merged object is kept, so a screen that compares entries sees one object.
export function italianBelief(id, en) {
  if (!en || !isIt() || !IT[id]) return en
  const hit = merged.get(id)
  if (hit && hit.en === en) return hit.out
  const t = IT[id]
  const out = { ...en,
    you: t.you ? L(en.you, t.you) : en.you,
    but: t.but ? L(en.but, t.but) : en.but,
    fix: en.fix && t.what ? { ...en.fix, what: L(en.fix.what, t.what) } : en.fix }
  merged.set(id, { en, out })
  return out
}
export function italianWorld(id, en) {
  return en && isIt() && IT[id] && IT[id].world ? L(en, IT[id].world) : en
}
