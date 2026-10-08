// ── accountPrompt.js ─────────────────────────────────────────────────────────
// WHEN to offer to keep somebody's progress, and nothing whatever about how.
//
// This file holds no UI, no network and no storage of learner data. It takes
// the three stores the app already keeps, reads them, and answers one
// question: is this a moment at which asking is fair. Keeping that decision
// in one pure function is the only way it can be argued with, tested against
// invented histories, and changed later without hunting through screens.
//
// ── The three rules it enforces ──────────────────────────────────────────────
//
// 1. Ask only when there is something to lose, and hand the caller the real
//    numbers so the words on screen can name it. "Save your progress" is a
//    feature talking. "Three days in a row and 47 answers, on this device
//    only" is a fact, and a fact is the only honest reason to interrupt.
//
// 2. Ask at the end of something. Every gate below is tied to a completion,
//    never to a page load and never to a question in flight. The caller is
//    expected to run this when a run finishes, a chapter closes or a belief
//    closes, not on a timer.
//
// 3. Ask rarely, and never again once told no twice. After a decline the
//    stake has to have roughly doubled AND a week has to have passed, or the
//    gate has to be a different KIND of thing. Three asks is the ceiling for
//    the life of the account. A fourth would be nagging, and nagging a person
//    about an email address is how a project that says it respects them stops
//    being believed.
//
// What happens after the third decline is not silence: the training card
// carries a permanent, unclickable line saying the work lives on this device
// only. That is information somebody is owed. It is not a request.

const KEY = "kaus_account_prompt_v1"

export const GATES = {
  // A first object worth keeping: a chapter finished, a belief closed, or
  // enough answers that losing them would sting. Whichever lands first.
  FIRST_KEEP: "first-keep",
  // The one number that is both visible and fragile. A streak is destroyed
  // by exactly the thing an account prevents, which makes the ask true
  // rather than promotional.
  STREAK: "streak",
  // The analysis stops being noise once several chapters carry real
  // evidence. At that point the shape IS the thing somebody would lose.
  PORTRAIT: "portrait",
}

// Deliberately not low. Each of these is a threshold past which a reasonable
// person would be annoyed to lose what they have, and no earlier.
export const T = {
  ANSWERS_FIRST: 40,      // answers across all skills
  STREAK_DAYS: 3,
  PORTRAIT_CHAPTERS: 3,   // chapters holding at least EVIDENCE answers each
  EVIDENCE: 4,
  MAX_ASKS: 3,
  QUIET_DAYS: 7,          // after a decline
  STAKE_GROWTH: 1.9,      // and the stake must have grown by about this much
}

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    const p = raw ? JSON.parse(raw) : null
    if (!p || typeof p !== "object") return blank()
    return {
      signedIn: !!p.signedIn,
      asks: Array.isArray(p.asks) ? p.asks : [],
    }
  } catch { return blank() }
}
function blank() { return { signedIn: false, asks: [] } }
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch {} }

// One number standing for "how much is at risk", used only to decide whether
// the stake has grown enough to be worth a second ask. Answers dominate
// because they are what everything else is computed from; a day of a streak
// is worth roughly ten answers, and a closed belief roughly twenty, which is
// a judgement rather than a measurement and is written here so it can be
// argued with.
export function stakeOf({ answers = 0, streak = 0, closed = 0 }) {
  return answers + streak * 10 + closed * 20
}

// Reads the three stores. Every field is optional: a store that has never
// been written yet simply contributes nothing, which is the correct reading
// of a learner who has done nothing.
export function readStake(progress, skills, beliefs) {
  const sk = skills || {}
  const answers = Object.keys(sk).reduce((a, id) => a + (sk[id].attempts || 0), 0)
  const perChapterEvidence = {}
  for (const id of Object.keys(sk)) {
    const n = sk[id].attempts || 0
    if (n <= 0) continue
    perChapterEvidence[id] = n
  }
  const mods = (progress && progress.modules) || {}
  const chaptersFinished = Object.keys(mods).filter(
    n => mods[n].learnCompleted && (mods[n].practiceAttempts || 0) > 0).length
  const closed = Object.values(beliefs || {}).filter(b => b && b.retiredAt).length
  return {
    answers,
    streak: (progress && progress.streak) || 0,
    chaptersFinished,
    closed,
    chaptersWithEvidence: 0,   // filled by the caller that knows the mapping
    perChapterEvidence,
  }
}

// `evidenceChapters` is passed in rather than computed, because the skill to
// chapter map lives in skillChapters.js and this file is kept free of the
// catalogue on purpose: it should stay testable with invented numbers.
export function decide(stake, { evidenceChapters = 0, onboardingResolved = true,
                                now = Date.now(), state = null } = {}) {
  const s = state || load()
  if (s.signedIn) return null
  // The training card already carries one request. Two in the same place is
  // one too many, and the onboarding one was there first.
  if (!onboardingResolved) return null
  if (s.asks.length >= T.MAX_ASKS) return null

  const value = stakeOf(stake)
  const last = s.asks[s.asks.length - 1] || null

  const gate =
    (stake.chaptersFinished >= 1 || stake.closed >= 1 || stake.answers >= T.ANSWERS_FIRST)
      ? GATES.FIRST_KEEP
    : stake.streak >= T.STREAK_DAYS ? GATES.STREAK
    : evidenceChapters >= T.PORTRAIT_CHAPTERS ? GATES.PORTRAIT
    : null

  // A later gate outranks an earlier one once it is reached, so somebody who
  // declined at one chapter and then built a real portrait is asked about
  // the portrait, not about the chapter again.
  const best = evidenceChapters >= T.PORTRAIT_CHAPTERS ? GATES.PORTRAIT
    : stake.streak >= T.STREAK_DAYS ? GATES.STREAK
    : gate
  if (!best) return null

  if (last) {
    const days = (now - new Date(last.at).getTime()) / 86400000
    const sameKind = last.gate === best
    if (sameKind) return null                       // never the same gate twice
    if (!(days >= T.QUIET_DAYS)) return null        // and never within the week
    if (!(value >= (last.value || 0) * T.STAKE_GROWTH)) return null
  }
  return { gate: best, stake, value }
}

export function recordAsk(gate, value, now = Date.now()) {
  const s = load()
  s.asks.push({ gate, value, at: new Date(now).toISOString() })
  save(s)
}
export function markSignedIn() { const s = load(); s.signedIn = true; save(s) }
export function promptState() { return load() }
// Always true while nothing is signed in. The training card uses it for the
// permanent line, which is a statement and not a request, so it is shown
// whether or not anybody has been asked anything.
export function isLocalOnly() { return !load().signedIn }
