// ── HOW LONG AN ANSWER TOOK, MEASURED HONESTLY ───────────────────────────────
//
// WHY THERE IS A CLOCK AT ALL, AND WHY IT IS NOT A LIMIT.
//
// This project says, on its own landing page, that a mathematician is an
// athlete. For a long time it measured only whether an answer was right,
// which is half of what any sport measures. Once an athlete can perform the
// movement at all, the whole remaining ladder is speed and the ability to
// hold that speed: a footballer who can only control the ball standing still
// is not a footballer yet. The same is true here. Expanding (x + 3)² should
// cost about a second, and a reader who gets there in nine is not trained on
// it, however right the answer was. Without a clock the rating could not
// tell those two readers apart and gave them the same number.
//
// NOTHING IS EVER FAILED FOR BEING SLOW. There is no countdown anywhere in
// the app, no question is ever taken away, and the time never moves the
// rating by a single point: see the note on recordAnswer in useSkillRating.
// A time is a record, in the sense a runner means it, and the only thing it
// is ever compared against is the same reader on the same skill.
//
// WHAT MAKES A READING A TIME.
//
// A stopwatch left running while the reader is in another tab, or while they
// answer the door, measures the afternoon and not the answer. Three rules,
// and a reading that breaks any of them is thrown away rather than averaged
// in, the way a sprint with a flying start is not a time:
//
//   it only runs while the page is actually visible;
//   it is discarded below FLOOR_MS, because the question cannot have been
//   read that fast, so the reading is a mis-tap or a remembered position;
//   it is discarded above CEILING_MS, because past that the reader was not
//   answering a question, they were somewhere else.
//
// The floor and the ceiling are deliberately wide. The point of throwing a
// reading away is to keep nonsense out of a personal best, not to police
// what counts as thinking.

// Below this a multiple choice cannot have been read, let alone considered.
// Measured against the bank: the shortest prompt in it is about 40 characters
// with four options under it, which is roughly 120 characters of reading, and
// nobody reads 120 characters and decides in half a second.
export const FLOOR_MS = 700
// Two minutes. The slowest question in the bank is a word problem with a
// figure, and a reader working one of those carefully with a pen is inside a
// minute. Past two, the honest reading is that they stopped.
export const CEILING_MS = 120000

// A reading is only a time if it is also CLEAN: right, and arrived at without
// spending a hint. A hinted answer has had part of the work done for it, and a
// wrong answer has no duration worth keeping, in the same way that a missed
// lift has no weight on it. This is the one place that decides, so the session
// and the tests cannot disagree about it.
export function isTimeable({ correct, hint, ms }) {
  return !!correct && !hint && typeof ms === "number" && Number.isFinite(ms) &&
    ms >= FLOOR_MS && ms <= CEILING_MS
}

// ── the stopwatch ───────────────────────────────────────────────────────────
// One per question. `start()` when the question lands, `read()` when the
// answer is locked in. Between those two it accumulates only the stretches
// during which the document was visible, so switching away and coming back
// costs nothing and adds nothing.
//
// It is written as a closure rather than a hook because the session needs to
// read it inside an event handler, synchronously, and a value that a render
// has not caught up with yet is exactly the bug this file is here to avoid.
export function makeAnswerClock(doc) {
  const d = doc || (typeof document !== "undefined" ? document : null)
  let accrued = 0          // visible milliseconds banked from earlier stretches
  let since = null         // when the current visible stretch began
  let stopped = false

  const visible = () => {
    // No document, as in a test or a server render: treat the page as
    // visible, because there is nothing that could have hidden it.
    if (!d) return true
    try { return d.visibilityState !== "hidden" } catch { return true }
  }
  const bank = () => {
    if (since != null) { accrued += Math.max(0, now() - since); since = null }
  }
  const onVisibility = () => {
    if (stopped) return
    if (visible()) { if (since == null) since = now() }
    else bank()
  }

  const api = {
    start() {
      accrued = 0
      stopped = false
      since = visible() ? now() : null
      return api
    },
    // The elapsed VISIBLE time, in whole milliseconds. Reading does not stop
    // the clock, so a caller that reads twice gets two honest numbers.
    read() {
      const live = since != null ? Math.max(0, now() - since) : 0
      return Math.round(accrued + live)
    },
    stop() { bank(); stopped = true; return api.read() },
    // Detaching is the caller's job, because only the caller knows when the
    // question is gone. A listener left on a document outlives the screen
    // that wanted it and goes on banking time for a question nobody is
    // looking at.
    detach() {
      stopped = true
      if (d) { try { d.removeEventListener("visibilitychange", onVisibility) } catch {} }
    },
  }

  if (d) { try { d.addEventListener("visibilitychange", onVisibility) } catch {} }
  return api
}

function now() {
  // performance.now() is monotonic, so a clock corrected mid-question, or a
  // flight across a time zone, cannot produce a negative duration or a
  // twenty-three-hour one. Date.now() is the fallback for anything that does
  // not have it.
  try { if (typeof performance !== "undefined" && performance.now) return performance.now() } catch {}
  return Date.now()
}

// ── saying a duration out loud ──────────────────────────────────────────────
// Under ten seconds reads with one decimal, because at that end a tenth is
// the difference between knowing a thing and working it out. Above, whole
// seconds, and past a minute the minutes are said, because "94s" is a number
// a reader has to convert and "1m 34s" is one they can feel.
export function sayMs(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return null
  const s = ms / 1000
  if (s < 10) return `${(Math.round(s * 10) / 10).toFixed(1)}s`
  if (s < 60) return `${Math.round(s)}s`
  const m = Math.floor(s / 60)
  const rest = Math.round(s - m * 60)
  return rest ? `${m}m ${rest}s` : `${m}m`
}
