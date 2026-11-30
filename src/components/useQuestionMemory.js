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
    if (!v || typeof v !== "object" || !v.seen) return { seen: {} }
    return migrate(v)
  } catch { return { seen: {} } }
}

// Rows written before the module prefix was dropped from questionKey read
// "10|<text>" or "|<text>". Stripping the prefix in place is what keeps a
// reader's history: without it every question in the app would look unseen
// on the day this shipped, which is the exact state the freshness map is
// there to avoid. Two rows that collapse onto one keep the later date, so
// the most recent sighting wins. The rewrite is done once, in memory, on
// whatever read comes first, and saved by the next markSeen.
function migrate(v) {
  let touched = false
  const out = {}
  for (const k of Object.keys(v.seen)) {
    const cut = k.indexOf("|")
    // Only a short, digits-or-empty prefix is one of ours. A question whose
    // own text contains a pipe must not be chopped at it.
    const pre = cut >= 0 ? k.slice(0, cut) : null
    const legacy = pre !== null && pre.length <= 3 && /^\d*$/.test(pre)
    const nk = legacy ? k.slice(cut + 1) : k
    if (legacy) touched = true
    if (!out[nk] || out[nk] < v.seen[k]) out[nk] = v.seen[k]
  }
  return touched ? { ...v, seen: out } : v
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
// repeat, so the text is the identity.
//
// THE MODULE NUMBER USED TO BE PART OF THIS KEY, and it split every record
// in two. A chapter's own run does not stamp `mod` on its questions and
// Cross-Training does, so the same question answered in chapter 10 on
// Monday was filed under "|log(a)+log(b) =" and the same question met in a
// mixed run on Tuesday under "10|log(a)+log(b) =". Neither row could see
// the other, so a mixed run would deal a question the reader had answered
// an hour earlier and count it brand new, which is the one thing this file
// exists to stop. The prefix was there in case two chapters word a question
// identically; measured across all 368, no two do, and if two ever did they
// would be the same question and should share a record anyway.
export function questionKey(q) {
  if (!q) return null
  const text = q.q || q.question || null
  if (!text) return null
  return text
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
