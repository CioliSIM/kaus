// useQuestionMemory.js: which questions have been met, and how long ago.
//
// Within one session the deduplication is sound: every question is tagged
// with a `__pid` when the pool is built and removed from the pool by that
// id, which two look-alike objects cannot fool. What a session does not know
// is anything about the sessions before it. The pool is rebuilt from the
// whole bank every time, so a second visit to a chapter draws from the same
// fourteen to sixteen questions the first visit drew from, and the overlap
// is arithmetic rather than bad luck.
//
// So: remember what has been asked, and let the selection prefer what has
// not. Not a ban. A question answered a fortnight ago is worth meeting
// again, and in a bank that size a hard ban would run out of material in one
// sitting. Freshness is a multiplier that starts low on the day a question
// is seen and climbs back to full over two weeks, which is roughly when
// meeting it again stops being repetition and starts being revision. It is
// one voice among three in the selection, not a veto: see the note on FLOOR
// below.

const KEY = "mathtutor_seen_v1"
const FULL_MS = 14 * 24 * 3600 * 1000   // fully fresh again after this long
// The selection multiplies every question's score by a random factor in
// [0.7, 1.3], so the most one question's luck can beat another's is
// 1.3/0.7 = 1.857. Any floor below 1/1.857 = 0.539 therefore makes a seen
// question's BEST case worse than an unseen question's WORST case, and the
// multiplier silently stops being a preference and becomes a ban. A floor of
// 0.18, and again one of 0.45, brings back no seen question at all across
// 2000 picks.
//
// A ban is the wrong instrument. It also outranks the belief model, and a
// question that catches a misconception currently held is exactly the one
// worth meeting again. At 0.62 a seen question overlaps the unseen
// range and usually loses, while 0.62 x the 1.6 belief bonus lands back at
// parity, which is the intended order: recency loses to a good enough reason.
const FLOOR   = 0.62                    // how far a just-seen question drops
const MAX_ROWS = 900                    // bounded store; oldest rows go first

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    const v = raw ? JSON.parse(raw) : null
    return v && typeof v === "object" && v.seen ? v : { seen: {} }
  } catch { return { seen: {} } }
}

function save(state) {
  try {
    const keys = Object.keys(state.seen)
    if (keys.length > MAX_ROWS) {
      // Drop the oldest rows rather than clearing: a store that resets
      // wholesale would make every question look brand new at once, which
      // is the exact problem this file exists to fix.
      keys.sort((a, b) => state.seen[a] - state.seen[b])
      for (const k of keys.slice(0, keys.length - MAX_ROWS)) delete state.seen[k]
    }
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch { /* storage can throw; never let it break a session */ }
}

// A question has no id of its own, and its text is what actually has to not
// repeat, so the text is the identity. The module number is included where
// the question carries one, which Cross-Training sets, so two chapters that
// happen to word a question the same way keep separate records.
export function questionKey(q) {
  if (!q) return null
  const text = q.q || q.question || null
  if (!text) return null
  return `${q.mod ?? ""}|${text}`
}

export function markSeen(q) {
  const k = questionKey(q)
  if (!k) return
  const state = load()
  state.seen[k] = Date.now()
  save(state)
}

// 1 for a question never met, FLOOR for one met just now, climbing linearly
// back to 1 over FULL_MS.
export function freshness(q) {
  const k = questionKey(q)
  if (!k) return 1
  const at = load().seen[k]
  if (!at) return 1
  const age = Date.now() - at
  if (age >= FULL_MS) return 1
  return FLOOR + (1 - FLOOR) * (age / FULL_MS)
}

// One read for a whole pool, so selecting from a bank of hundreds does not
// parse the same JSON once per question.
export function freshnessMap(pool) {
  const seen = load().seen
  const now = Date.now()
  const out = new Map()
  for (const q of pool) {
    const k = questionKey(q)
    const at = k ? seen[k] : null
    if (!at) { out.set(q, 1); continue }
    const age = now - at
    out.set(q, age >= FULL_MS ? 1 : FLOOR + (1 - FLOOR) * (age / FULL_MS))
  }
  return out
}

export function seenCount() {
  try { return Object.keys(load().seen).length } catch { return 0 }
}

export function resetSeen() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
}
