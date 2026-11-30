// ── useMisconceptions.js ──────────────────────────────────────────────────────
// The learner model, second layer.
//
// useSkillRating.js answers "how good is this skill". This file answers a
// different question: "what does the reader currently believe that is not
// true". The two are kept apart deliberately: a score and a claim are
// different objects, and merging them would turn the claim back into a
// number.
//
// ── What counts as evidence ──────────────────────────────────────────────────
// Only one thing CREATES a belief in this model: an option that encodes it
// was chosen. Nothing else. Not slowness, not opening the hint, not a wrong
// answer on a neighbouring question. That restraint is the whole point: a map
// that fills itself from weak signals ends up asserting beliefs the reader
// never showed any sign of holding, and then it cannot be trusted about the
// ones they do.
//
// Timing and hint use are still read, but only as MODULATION of evidence a
// pick has already produced:
//
//   a fast pick, no hint   no hesitation, so the belief is held with
//                          confidence           → counts for more
//   a slow pick, or hint   the reader was reaching, closer to not knowing
//                          than to believing    → counts for less
//
//   a fast clean answer    no need to think a way past the trap
//                          → full credit against the belief
//   a slow one, or hint    the trap may have been reasoned around once
//                          without being shed   → half credit
//
// ── Evidence is asymmetric ───────────────────────────────────────────────────
// Choosing the wrong option is an ACT: it is something only someone holding
// that belief would do. Answering correctly is an ABSENCE: it is consistent
// with having shed the belief, and equally consistent with having got past it
// by luck, by elimination, or by remembering this particular question. So a
// single hit can raise a belief, while a single clean answer can never retire
// one. Retiring takes repetition, and it takes time.
//
// ── Only a question that OFFERED the trap can clear it ───────────────────────
// A correct answer to a question that never put the belief on the table
// proves nothing about that belief. This is the rule that keeps the model
// honest, and it is why `recordPick()` takes the question's whole tag list
// and not just the option that was clicked.

import { noteWriteFailure, noteWriteSuccess } from "./storageHealth"
import { noteReview } from "./reviewSchedule"

const KEY = "mathtutor_misconceptions_v1"

// Soft-signal thresholds. First guesses, meant to be calibrated against real
// answer times once there is a week of them. They are deliberately wide, so
// an ordinary, thoughtful answer lands in the neutral band and is weighted 1.
const FAST_MS = 8000
const SLOW_MS = 25000

const W_HIT_CONFIDENT = 1.25   // fast, no hint: acted on without pausing
const W_HIT_PLAIN     = 1.0
const W_HIT_HESITANT  = 0.75   // slow or hinted: closer to not knowing

const W_CLEAR_CLEAN   = 1.0    // fast, no hint
const W_CLEAR_PLAIN   = 0.7
const W_CLEAR_ASSISTED= 0.4    // slow or hinted: may have reasoned around it

// Retiring a belief: all three conditions, not any of them.
const CLEARS_NEEDED   = 3          // cumulative clear weight
const DISTINCT_DAYS   = 3          // on at least this many different days
const SETTLE_MS       = 72 * 3600 * 1000  // and at least one clear this long
                                          // after the last hit

const MAX_EVENTS = 40  // per belief, so localStorage cannot grow unbounded

// ── storage ──────────────────────────────────────────────────────────────────
// Every record is repaired on the way in, the same way useSkillRating.js
// repairs a skill record. A record written by an older build, or arrived
// through importBeliefs, can be missing an array this file later calls
// .reduce or .map on, and the throw lands in a React render rather than
// anywhere it can be caught. Reading is the one place every path passes
// through, so the repair belongs here and the scattered `(b.x || [])` guards
// downstream become belt with braces rather than the only thing holding the
// model up.
function normaliseBelief(b, id) {
  if (!b || typeof b !== "object") return null
  b.id = b.id || id
  for (const k of ["hits", "clears", "disputes", "retiredBefore"]) {
    if (!Array.isArray(b[k])) b[k] = []
  }
  if (typeof b.retiredAt !== "string") b.retiredAt = null
  if (typeof b.lastHit !== "string") b.lastHit = null
  if (typeof b.lastClear !== "string") b.lastClear = null
  if (typeof b.firstSeen !== "string") b.firstSeen = null
  return b
}

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { beliefs: {}, version: 1 }
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return { beliefs: {}, version: 1 }
    if (!parsed.beliefs || typeof parsed.beliefs !== "object") parsed.beliefs = {}
    for (const id of Object.keys(parsed.beliefs)) {
      const b = normaliseBelief(parsed.beliefs[id], id)
      if (b) parsed.beliefs[id] = b; else delete parsed.beliefs[id]
    }
    return parsed
  } catch {
    return { beliefs: {}, version: 1 }
  }
}

function save(state) {
  // Reported rather than swallowed: storageHealth.js explains why.
  try { localStorage.setItem(KEY, JSON.stringify(state)); noteWriteSuccess() }
  catch (err) { noteWriteFailure("what you believe", err) }
}

function blank(id) {
  return {
    id,
    hits: [],      // [{ at, w, qid, ms, hint }]
    clears: [],    // [{ at, w, qid, ms, hint }]  since the last hit
    retiredAt: null,   // set when the case was made, cleared the moment the
                       // belief resurfaces: an explicit flag rather than a
                       // comparison of two timestamps, which a hit and a
                       // retirement landing in the same millisecond can get
                       // wrong in exactly the situation that matters
    retiredBefore: [], // every past retirement, kept: a belief that closed
                       // once is worth saying so, and worth saying again if
                       // it comes back
    disputes: [],      // [{ at, won, qid, ms }], see settleDispute below
    firstSeen: null,
    lastHit: null,
    lastClear: null,
  }
}

// ── weighting ────────────────────────────────────────────────────────────────
function hitWeight(ms, hint) {
  if (hint) return W_HIT_HESITANT
  if (typeof ms === "number" && ms > 0) {
    if (ms <= FAST_MS) return W_HIT_CONFIDENT
    if (ms >= SLOW_MS) return W_HIT_HESITANT
  }
  return W_HIT_PLAIN
}

function clearWeight(ms, hint) {
  if (hint) return W_CLEAR_ASSISTED
  if (typeof ms === "number" && ms > 0) {
    if (ms <= FAST_MS) return W_CLEAR_CLEAN
    if (ms >= SLOW_MS) return W_CLEAR_ASSISTED
  }
  return W_CLEAR_PLAIN
}

const dayOf = (iso) => (iso || "").slice(0, 10)

// Every date comparison in this file has to fail CLOSED. An unparseable
// timestamp gives NaN, and NaN fails every comparison, so `days < RECHECK`
// quietly admits it while `days >= RECHECK` quietly rejects it. The second
// is the form used everywhere: a record whose clock cannot be read is not a
// record to act on.
function daysSince(iso) {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return null
  return (Date.now() - t) / 86400000
}

function sum(list) { return list.reduce((a, e) => a + (e.w || 0), 0) }

// Has this belief earned retirement? All three conditions must hold, and the
// clears counted are only those since the most recent hit, because a belief
// that has resurfaced starts its case over.
function retirementCase(b) {
  const weight = sum(b.clears)
  const days = new Set(b.clears.map(c => dayOf(c.at))).size
  const settled = b.lastHit
    ? b.clears.some(c => new Date(c.at) - new Date(b.lastHit) >= SETTLE_MS)
    : b.clears.length > 0
  // Naming a belief in the Read the mistake drill is evidence, and it is the
  // weakest evidence this file accepts, because the reader was never asked to
  // do the mathematics. A case therefore needs at least one clear that came
  // from actually answering a question: without that, eight correct diagnoses
  // across three days reach a clear weight of 3.2 and would close a case the
  // reader had never answered a question about.
  const answered = b.clears.some(c => !c.diagnosis)
  return {
    weight, days, settled, answered,
    met: weight >= CLEARS_NEEDED && days >= DISTINCT_DAYS && settled && answered,
    // what is still missing, in the page's words
    needs: {
      more: Math.max(0, CLEARS_NEEDED - weight),
      days: Math.max(0, DISTINCT_DAYS - days),
      settle: !settled,
      answer: !answered,
    },
  }
}

// ── the one entry point ──────────────────────────────────────────────────────
// offered   every misconception id this question could have caught
// picked    the id encoded by the option chosen, or null (correct / untagged)
// correct   whether the answer was right
// ms        time from the question appearing to the answer
// hint      whether the hint was open before answering
//
// Returns a small event object the caller may use for UI, or null when the
// question carried no tags at all (the overwhelming majority, for now).
export function recordPick({ offered = [], picked = null, correct = false, ms = null, hint = false, qid = null } = {}) {
  if ((!offered || offered.length === 0) && !picked) return null

  const state = load()
  const now = new Date().toISOString()
  const events = { raised: [], retired: [], progressed: [] }

  // 1. The act. A wrong pick on a tagged option is the only thing that can
  //    create or revive a belief.
  if (!correct && picked) {
    const b = state.beliefs[picked] || blank(picked)
    const w = hitWeight(ms, hint)
    b.hits.push({ at: now, w, qid, ms, hint })
    if (b.hits.length > MAX_EVENTS) b.hits = b.hits.slice(-MAX_EVENTS)
    b.firstSeen = b.firstSeen || now
    b.lastHit = now
    // A hit restarts the case for retirement: whatever clean answers came
    // before, they did not survive contact with the belief. A belief that had
    // been retired is simply held again, and the old retirement moves into
    // history rather than being erased.
    b.clears = []
    if (b.retiredAt) { b.retiredBefore = [...b.retiredBefore, { at: b.retiredAt }].slice(-MAX_EVENTS); b.retiredAt = null }
    state.beliefs[picked] = b
    // A belief that has just caught the reader again starts its diary over
    // at three days, whatever it had earned before. See reviewSchedule.js.
    try { noteReview("belief", picked, false) } catch {}
    events.raised.push(picked)
  }

  // 2. The absence. A correct answer is evidence against every belief this
  //    question actually offered, and against nothing else.
  if (correct) {
    const w = clearWeight(ms, hint)
    for (const id of offered) {
      const b = state.beliefs[id]
      if (!b || !b.lastHit) continue   // never held: nothing to clear
      if (isRetired(b)) continue       // already retired: leave it alone
      b.clears.push({ at: now, w, qid, ms, hint })
      if (b.clears.length > MAX_EVENTS) b.clears = b.clears.slice(-MAX_EVENTS)
      b.lastClear = now
      const c = retirementCase(b)
      if (c.met) {
        b.retiredAt = now
        events.retired.push(id)
      } else {
        events.progressed.push(id)
      }
      state.beliefs[id] = b
      // A clean answer to a question that OFFERED this belief pushes its
      // next meeting one rung further out. Only the offered ones, for the
      // same reason the clear itself is only credited here: a question that
      // never put the trap on the table says nothing about it.
      try { noteReview("belief", id, true) } catch {}
    }
  }

  save(state)
  return events
}

// ── what to put in front of somebody today ───────────────────────────────────
// Every adaptive engine in this field schedules a TOPIC: the weakest thing,
// or the node whose spaced repetition is due. That is a reasonable thing to
// schedule and it is not the most useful thing this model knows.
//
// What this model knows is finer. A belief one clean answer away from closing
// can actually be finished today, and finishing something is worth more than
// a rating moving forty points. A belief that has caught the same reader four
// separate times is the most expensive item on the board whatever the ratings
// say. Neither is visible in a number, and neither is what a topic scheduler
// would pick.
//
// The queue is ordered with the reason attached, because a queue that cannot
// say why it chose something is a queue nobody should trust.
//
// A belief closed this long ago is worth putting on the table again. Not
// because the model doubts the closure, which was earned under rules written
// to be hard to satisfy, but because people forget: the rating engine already
// says so by decaying, and a map that can only ever close things is the
// monotone progress bar this project argues against. Nothing special happens
// on a recheck. If the trap catches the reader again the ordinary rules raise
// the belief and the card says it came back after closing, which is a truer
// thing to be told than a permanent tick.
const RECHECK_DAYS = 21

export function dueBeliefs({ includeRechecks = false } = {}) {
  const out = []
  for (const b of getBeliefs()) {
    if (b.status === "retired") {
      if (!includeRechecks || !b.retiredAt) continue
      const age = daysSince(b.retiredAt)
      // Fails closed: an unreadable timestamp is not a recheck, and it is
      // certainly not "closed NaN days ago".
      if (!(age >= RECHECK_DAYS)) continue
      const days = Math.floor(age)
      out.push({ ...b, rank: 4, reason: `closed ${days} days ago, worth checking` })
      continue
    }
    const needs = (b.progress && b.progress.needs) || {}
    // "One clean answer from closing" has to read ALL THREE conditions that
    // retirement needs, not the weight alone. A belief cleared four times in
    // a single day satisfies the weight and is still two calendar days and a
    // seventy-two hour settle away, so reading the weight alone would promise
    // something the card then fails to deliver, every day, which is the worst
    // thing a queue whose whole pitch is that it can justify its own order
    // can do.
    const nearlyClosed = b.status === "fading"
      && (needs.more || 0) <= 1 && !needs.days && !needs.settle && !needs.answer
    if (nearlyClosed) {
      out.push({ ...b, rank: 0, reason: "one clean answer from closing" })
    } else if ((b.hits || 0) >= 3) {
      out.push({ ...b, rank: 1, reason: `has caught you ${b.hits} times` })
    } else if (b.status === "fading") {
      const d = needs.days || 0
      out.push({ ...b, rank: 2, reason: d > 0
        ? `a case is building, ${d} more day${d === 1 ? "" : "s"} of it`
        : "a case is building against it" })
    } else {
      out.push({ ...b, rank: 3, reason: b.hits === 1 ? "one slip so far" : `${b.hits} slips so far` })
    }
  }
  // strength is floored at zero in getBeliefs, so most fading beliefs report
  // 0 and strength alone would degenerate to insertion order. Hits, then
  // recency.
  out.sort((a, b) => a.rank - b.rank
    || (b.strength || 0) - (a.strength || 0)
    || (b.hits || 0) - (a.hits || 0)
    || new Date(b.lastHit || 0) - new Date(a.lastHit || 0))
  return out
}

// ── naming somebody else's mistake ───────────────────────────────────────────
// Every other entry point to this model is a question the learner answered.
// This one is a question they DIAGNOSED: shown a wrong answer to a problem,
// which belief produced it.
//
// It is deliberately the weakest evidence this file accepts, and it is
// one-directional. Naming a belief correctly is real evidence that it is not
// held, because it can be seen from outside, but it is weaker than answering
// the question, since the mathematics was never asked for. So it clears at
// the assisted weight and it can never retire a belief on its own: it can
// only be one of the three days the ordinary case needs.
//
// Getting the diagnosis wrong creates nothing at all. Failing to name a
// belief is not the same as holding it, and the first rule of this file is
// that only an act impossible without holding a belief may create one.
export function recordDiagnosis({ id, correct = false, qid = null } = {}) {
  if (!id || !correct) return null
  const state = load()
  const b = state.beliefs[id]
  if (!b || !b.lastHit || isRetired(b)) return null   // never held
  const now = new Date().toISOString()
  b.clears.push({ at: now, w: W_CLEAR_ASSISTED, qid, ms: null, hint: false, diagnosis: true })
  if (b.clears.length > MAX_EVENTS) b.clears = b.clears.slice(-MAX_EVENTS)
  b.lastClear = now
  const c = retirementCase(b)
  if (c.met) b.retiredAt = now
  state.beliefs[id] = b
  save(state)
  return { cleared: true, retired: c.met, id }
}

// ── the learner argues back ───────────────────────────────────────────────────
// Every other function here is the model stating what it holds. This is the
// only one where the learner contradicts it, which makes the model a
// NEGOTIABLE open learner model rather than merely an inspectable one.
//
// ── why a dispute may retire a belief in one answer ──────────────────────────
// The ordinary path is deliberately slow: three days, three clean answers,
// seventy-two hours after the last hit. The reason is written at the top of
// this file. A correct answer is an ABSENCE. It is consistent with having
// shed the belief and equally consistent with elimination, luck, or
// remembering this particular question, so no single one of them can be
// trusted.
//
// A dispute is not an absence. The learner reads the sentence, states that it
// is not theirs, and is then handed the HARDEST question in the whole bank
// that offers exactly that trap, with the hint withheld, having already said
// what the answer should be. Getting it right is an act, made under a
// declared stake, against an item chosen to catch this specific belief. That
// is the same asymmetry argument the rest of the file runs on, pointed the
// other way, and it is why one answer is allowed to settle what three clean
// days otherwise would.
//
// Losing is not neutral either. Picking the trap after claiming not to hold
// it is the strongest single piece of evidence this model can receive, so it
// lands as a full-weight hit, and the belief remembers that it was contested
// and survived the contest. `won` in the stored record is always the
// LEARNER's result, which is why getBeliefs exports disputesWon and
// disputesLost on the learner's convention and the card reads "you argued, it
// held" for a loss. `trap` says whether the option actually chosen was the
// one encoding THIS belief, and it is load-bearing: without it, a dispute
// answered wrongly for some unrelated reason records as the strongest
// possible evidence for the belief under argument, which is precisely the
// inference the first rule of this file forbids. Only walking into the trap
// counts as walking into the trap.
export function settleDispute({ id, correct = false, trap = false, ms = null, qid = null } = {}) {
  if (!id) return null
  const state = load()
  const b = state.beliefs[id]
  // A dispute is an argument ABOUT a belief the model holds. If it does not
  // hold one, there is nothing to settle, and fabricating a record here would
  // let this function create a belief, which is the one thing the top of this
  // file says nothing but a tagged wrong pick may do.
  if (!b || !b.lastHit || isRetired(b)) return null

  const now = new Date().toISOString()
  b.disputes.push({ at: now, won: !!correct, trap: !!trap, qid, ms })
  if (b.disputes.length > MAX_EVENTS) b.disputes = b.disputes.slice(-MAX_EVENTS)

  if (correct) {
    // Settled by the learner. The case starts over before the winning clear
    // is filed, exactly as a hit makes it start over, so the retirement rests
    // on this one act rather than on it plus whatever accumulated before.
    b.clears = [{ at: now, w: W_CLEAR_CLEAN, qid, ms, hint: false, dispute: true }]
    b.lastClear = now
    b.retiredAt = now
    state.beliefs[id] = b
    save(state)
    return { won: true, id }
  }

  if (!trap) {
    // Wrong, but not by walking into this trap. That is a miss on the
    // question, not evidence about the belief, and the caller is told so it
    // can say the honest thing rather than claiming a win it did not have.
    state.beliefs[id] = b
    save(state)
    return { won: false, trap: false, id }
  }

  // Lost, by choosing the very option this belief encodes. A hit, at full
  // confident weight whatever the clock said: hesitating does not soften a
  // belief that has just been defended.
  b.hits.push({ at: now, w: W_HIT_CONFIDENT, qid, ms, hint: false, dispute: true })
  if (b.hits.length > MAX_EVENTS) b.hits = b.hits.slice(-MAX_EVENTS)
  b.firstSeen = b.firstSeen || now
  b.lastHit = now
  b.clears = []
  if (b.retiredAt) {
    b.retiredBefore = [...b.retiredBefore, { at: b.retiredAt }].slice(-MAX_EVENTS)
    b.retiredAt = null
  }
  state.beliefs[id] = b
  save(state)
  return { won: false, trap: true, id }
}

function isRetired(b) {
  return !!(b && b.retiredAt)
}

// ── reading the model ────────────────────────────────────────────────────────
// `live`      held, and nothing yet argues otherwise
// `fading`    held, with a case building against it
// `retired`   the case was made: repeated, on different days, after the fact

export function getBeliefs() {
  const state = load()
  const out = []
  for (const b of Object.values(state.beliefs)) {
    if (!b.lastHit && !b.retiredAt) continue
    const c = retirementCase(b)
    const status = isRetired(b) ? "retired" : (b.clears.length > 0 ? "fading" : "live")
    out.push({
      id: b.id,
      status,
      hits: b.hits.length,
      strength: Math.max(0, sum(b.hits) - sum(b.clears)),
      lastHit: b.lastHit,
      lastClear: b.lastClear,
      firstSeen: b.firstSeen,
      retiredAt: b.retiredAt || null,
      heldAgain: (b.retiredBefore || []).length,
      // hitQids: the questions that actually caught this belief, most recent
      // first, so the dispute can avoid handing back the very item the reader
      // has just failed and still has the answer to in their head. The
      // dispute counts below let a card say "you argued for this and it held"
      // rather than only "closed".
      hitQids: [...b.hits].reverse().map(h => h.qid).filter(Boolean),
      disputes: (b.disputes || []).length,
      disputesWon: (b.disputes || []).filter(d => d.won).length,
      disputesLost: (b.disputes || []).filter(d => !d.won).length,
      lastDispute: (b.disputes || []).length
        ? b.disputes[b.disputes.length - 1] : null,
      // A belief retired by winning an argument has a real retirement and a
      // case the ordinary rules would still call unfinished, so anything
      // reading `progress.needs` beside the word "closed" would print "two
      // more clean answers" under it. A closed case is met.
      progress: isRetired(b) ? { ...c, met: true, needs: { more: 0, days: 0, settle: false, answer: false } } : c,
    })
  }
  // Strongest first, then most recent: the page reads top-down as "what you
  // most clearly believe right now".
  out.sort((a, b2) => {
    const rank = { live: 0, fading: 1, retired: 2 }
    if (rank[a.status] !== rank[b2.status]) return rank[a.status] - rank[b2.status]
    if (b2.strength !== a.strength) return b2.strength - a.strength
    return new Date(b2.lastHit || 0) - new Date(a.lastHit || 0)
  })
  return out
}

export function getLiveBeliefs() {
  return getBeliefs().filter(b => b.status !== "retired")
}

export function isHeld(id) {
  const b = load().beliefs[id]
  return !!(b && b.lastHit && !isRetired(b))
}

// ── acting on it ─────────────────────────────────────────────────────────────
// A question that offers a trap the learner currently holds is worth more
// than one that does not. Returned as a multiplier so it can be folded into
// the existing weakness-biased selection in useSkillRating.js without
// replacing it: the skill model still decides the neighbourhood, this decides
// which question inside it earns the slot.
export function questionBonus(q, offeredFn) {
  try {
    const offered = offeredFn ? offeredFn(q) : (q && q.why ? Object.values(q.why) : [])
    if (!offered || offered.length === 0) return 1
    const state = load()
    let held = 0
    for (const id of offered) {
      const b = state.beliefs[id]
      if (b && b.lastHit && !isRetired(b)) held += 1
    }
    if (held === 0) return 1
    return 1 + Math.min(0.6, 0.35 * held)
  } catch { return 1 }
}

export function resetBeliefs() {
  try { localStorage.removeItem(KEY) } catch {}
}

// ── moving to an account later ───────────────────────────────────────────────
// The whole model is one serialisable object under one key, with no
// references to anything outside it. Signing in, when it exists, is this
// object going up and coming back down: export and import are written now so
// that the day the endpoint arrives, nothing in the model has to change.
export function exportBeliefs() {
  const state = load()
  return { ...state, exportedAt: new Date().toISOString() }
}

export function importBeliefs(incoming, { merge = true } = {}) {
  if (!incoming || typeof incoming !== "object" || !incoming.beliefs) return false
  if (!merge) { save({ beliefs: incoming.beliefs, version: 1 }); return true }
  const state = load()
  for (const [id, raw] of Object.entries(incoming.beliefs)) {
    // An incoming record is repaired before anything reads it, the same way
    // load() repairs the local ones. Without this, one import of a record
    // missing `hits` makes every later getBeliefs() throw inside a React
    // render, permanently, with no way back but clearing storage.
    const b = normaliseBelief(raw, id)
    if (!b) continue
    const mine = state.beliefs[id]
    if (!mine) { state.beliefs[id] = b; continue }
    // Merge by event history, keeping both sides' evidence in time order.
    const byTime = (x, y) => new Date(x.at) - new Date(y.at)
    mine.hits = [...mine.hits, ...b.hits].sort(byTime).slice(-MAX_EVENTS)
    mine.clears = [...mine.clears, ...b.clears].sort(byTime).slice(-MAX_EVENTS)
    // disputes and retiredBefore are merged and trimmed like hits and clears.
    // Dropping disputes here would silently throw away every argument the
    // learner had ever won whenever two devices merge, and MAX_EVENTS is what
    // bounds the record, which retiredBefore would otherwise grow past.
    mine.disputes = [...mine.disputes, ...b.disputes].sort(byTime).slice(-MAX_EVENTS)
    mine.retiredBefore = [...mine.retiredBefore, ...b.retiredBefore].sort(byTime).slice(-MAX_EVENTS)
    mine.retiredAt = [mine.retiredAt, b.retiredAt].filter(Boolean).sort().slice(-1)[0] || null
    mine.firstSeen = [mine.firstSeen, b.firstSeen].filter(Boolean).sort()[0] || null
    mine.lastHit = [mine.lastHit, b.lastHit].filter(Boolean).sort().slice(-1)[0] || null
    mine.lastClear = [mine.lastClear, b.lastClear].filter(Boolean).sort().slice(-1)[0] || null
    state.beliefs[id] = mine
  }
  save(state)
  return true
}
