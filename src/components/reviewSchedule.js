// ── reviewSchedule.js ────────────────────────────────────────────────────────
// WHEN SOMETHING IS WORTH MEETING AGAIN.
//
// Two files already know WHAT has gone quiet. useSkillRating's dueSkills()
// finds the skills that have drifted below their own best and sat untouched
// for over a week, and useMisconceptions' dueBeliefs() finds the beliefs
// that are open, nearly closed, or were closed long enough ago to be worth
// rechecking. Both answer with a reason in words, and both answer the same
// way every day until something changes.
//
// That is a THRESHOLD, and a threshold is not a schedule. It can say "this
// has been quiet for eight days" but it cannot say "you have now met this
// three times and got it right each time, so the next useful day to see it
// again is five weeks away, not tomorrow". The difference matters: a queue
// built on thresholds alone shows the same reader the same twelve things
// every week until they are sick of them, and it never grows the gap
// between meetings, which is the one thing that makes a meeting worth
// having.
//
// So this file keeps an appointment for each item instead:
//
//   box     how many times in a row it has been met and answered cleanly
//   next    the day it is worth meeting again, from the table below
//
// The intervals are the ordinary expanding ladder, and the numbers are not
// arbitrary: each is roughly double the one before, which is the shape of
// the forgetting curve the spacing effect is named after.
//
//   box 0   3 days      just met, or just missed
//   box 1   7 days      a week later
//   box 2   16 days     a fortnight and a bit
//   box 3   35 days     a month
//   box 4   70 days     two months, and it stays there
//
// ── Getting it wrong is not symmetric, for the same reason as everywhere
// else in this model ─────────────────────────────────────────────────────────
// A wrong answer on a SKILL is ordinary. Sixteen questions in a run and one
// of them goes astray; that is a bad minute, not the collapse of a month of
// work, so a miss steps back one box and no further.
//
// A belief that catches the reader AGAIN is a different event. The belief
// was supposed to be gone, and it has just demonstrated that it is not, so
// its schedule starts over at three days. That asymmetry is the same one
// useMisconceptions is built on: choosing the wrong option is an act, and
// answering correctly is an absence.
//
// ── This file stores its own record and reads nobody else's ──────────────────
// It is imported by useSkillRating and useMisconceptions, which call
// noteReview() when they record an answer, so it must not import them back.
// Merging its queue with theirs is done by the caller that already holds
// both, through mergeDue() below, which is a pure function over two arrays.
import { noteWriteFailure, noteWriteSuccess } from "./storageHealth"

const KEY = "kaus.review.v1"

// Days per box. The last entry is the ceiling: nothing is ever put further
// away than two months, because a record that old is a guess about a person
// who has changed.
export const INTERVALS = [3, 7, 16, 35, 70]

// A record nobody has touched in half a year is not a schedule any more, it
// is luggage. The store is pruned on write rather than on read, so reading
// stays cheap and a reader who never answers anything never pays for it.
const FORGET_DAYS = 200

const now = () => Date.now()
const iso = (t) => new Date(t).toISOString()

// Every date comparison here fails CLOSED, the way the two model files do:
// a timestamp that cannot be read means "not due", never "due now".
function at(s) {
  const t = new Date(s).getTime()
  return Number.isFinite(t) ? t : null
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null")
    if (!raw || typeof raw !== "object" || typeof raw.items !== "object" || !raw.items) {
      return { items: {}, version: 1 }
    }
    return { items: raw.items, version: 1 }
  } catch { return { items: {}, version: 1 } }
}

function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); noteWriteSuccess() }
  catch (err) { noteWriteFailure("when things come back", err) }
}

function prune(items) {
  const cut = now() - FORGET_DAYS * 86400000
  for (const k of Object.keys(items)) {
    const t = at(items[k] && items[k].last)
    if (t == null || t < cut) delete items[k]
  }
  return items
}

export function keyFor(kind, id) { return `${kind}:${id}` }

// ── the one write ────────────────────────────────────────────────────────────
// Called from recordAnswer in useSkillRating and from recordPick in
// useMisconceptions, which are the two places in the application where the
// reader demonstrates something about an item. Everything this file knows
// comes from those two calls, so an item nobody has answered since this was
// written simply has no appointment, and mergeDue falls back to the older
// queues for it.
export function noteReview(kind, id, ok) {
  if (!kind || !id) return null
  const state = load()
  const k = keyFor(kind, id)
  const prev = state.items[k] || { box: 0, last: null, next: null, seen: 0 }
  const box = ok
    ? Math.min(INTERVALS.length - 1, (prev.box || 0) + 1)
    // A belief that has caught the reader again starts over; a skill that
    // lost one answer steps back one rung. See the note at the top.
    : (kind === "belief" ? 0 : Math.max(0, (prev.box || 0) - 1))
  const t = now()
  const entry = {
    box,
    last: iso(t),
    next: iso(t + INTERVALS[box] * 86400000),
    seen: (prev.seen || 0) + 1,
  }
  state.items[k] = entry
  save({ ...state, items: prune(state.items) })
  return entry
}

export function reviewEntry(kind, id) {
  const e = load().items[keyFor(kind, id)]
  return e || null
}

// ── the queue this file owns ─────────────────────────────────────────────────
// Only items whose appointment has arrived, newest appointment last, each
// carrying the same kind of plain reason the other two queues give.
export function dueItems() {
  const items = load().items
  const t = now()
  const out = []
  for (const k of Object.keys(items)) {
    const e = items[k]
    const when = at(e && e.next)
    if (when == null || when > t) continue
    const i = k.indexOf(":")
    if (i < 1) continue
    const kind = k.slice(0, i), id = k.slice(i + 1)
    const over = Math.floor((t - when) / 86400000)
    out.push({
      kind, id, box: e.box || 0, seen: e.seen || 0,
      overdueDays: over,
      reason: over <= 0 ? "due today"
        : over === 1 ? "a day past its date"
        : `${over} days past its date`,
    })
  }
  out.sort((a, b) => b.overdueDays - a.overdueDays)
  return out
}

// The next appointment in the diary, or null if the diary is empty. The
// line on the home page uses it to say when there will be something, so
// that "nothing is due" does not read as "this is finished".
export function nextDueAt() {
  const items = load().items
  let soonest = null
  for (const k of Object.keys(items)) {
    const when = at(items[k] && items[k].next)
    if (when == null) continue
    if (soonest == null || when < soonest) soonest = when
  }
  return soonest
}

// ── one list out of three ────────────────────────────────────────────────────
// A pure function on purpose: the caller passes the two older queues, so
// this file never imports the models that import it.
//
// The appointment wins where there is one. Where there is not, which is
// every item a reader met before this file existed, the old thresholds
// still speak, and that is the right fallback rather than a silent queue on
// the first day. An item that HAS an appointment in the future is held
// back even if an old threshold would have raised it: that is the entire
// point of keeping a diary.
export function mergeDue({ beliefs = [], skills = [] } = {}) {
  const items = load().items
  const t = now()
  const held = (kind, id) => {
    const when = at(items[keyFor(kind, id)] && items[keyFor(kind, id)].next)
    return when != null && when > t
  }
  const out = []
  const seen = new Set()
  for (const d of dueItems()) {
    const k = keyFor(d.kind, d.id)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(d)
  }
  for (const b of beliefs) {
    if (!b || !b.id) continue
    const k = keyFor("belief", b.id)
    if (seen.has(k) || held("belief", b.id)) continue
    seen.add(k)
    out.push({ kind: "belief", id: b.id, reason: b.reason || "open", box: null, overdueDays: 0 })
  }
  for (const s of skills) {
    if (!s || !s.skillId) continue
    const k = keyFor("skill", s.skillId)
    if (seen.has(k) || held("skill", s.skillId)) continue
    seen.add(k)
    out.push({ kind: "skill", id: s.skillId, reason: s.reason || "drifting", box: null, overdueDays: 0 })
  }
  return out
}

export function resetReviewSchedule() {
  try { localStorage.removeItem(KEY) } catch {}
}
