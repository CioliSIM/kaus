// ── THE TRAINING LOG ────────────────────────────────────────────────────────
//
// WHAT WAS MISSING. This app measured skill and measured nothing else. The
// rating says how good the reader is getting; the belief file says what they
// think; and the amount of WORK they had actually put in was nowhere, which
// is the one number every athlete in the world keeps. A runner's diary is not
// a list of race results, it is kilometres. Reading a whole chapter left no
// trace except a flag saying the chapter had been read.
//
// So: a diary. Per day, the volume. It is not a second copy of the record and
// it cannot be used in its place: the record says what the reader KNOWS and
// this says what they DID, and the two answer different questions. Nothing in
// here feeds the rating, nothing in here is a score, and a day with a lot of
// work and nothing learned is a real day that both files describe honestly.
//
// WHAT A DAY HOLDS, and why each one is a thing worth counting:
//   min     minutes with a chapter actually on screen. Visible time only, by
//           the same rule answerClock uses: a tab left open over lunch is not
//           an hour of training.
//   slides  slides worked through in Learn.
//   reps    checks answered inside those slides. The machinery that counts
//           these has existed in all twenty-two chapters for rounds and threw
//           the number away at the end of every chapter: SLIDE_TALLY records
//           every pick, and its only reader was neutered to `return null`.
//   first   how many of those reps were right first time, no hint.
//   qs      questions answered in Practice.
//   fix     fixtures played to the end.
//
// NOT KEPT: which chapter, which question, which answer. A diary of what
// somebody got wrong on a Tuesday in March is a file about a person, and the
// belief layer already keeps the only part of that worth keeping, in the
// reader's own words. The log is counts and nothing else.
const KEY = "kaus_log_v1"

// Four months. Long enough to show a season, short enough that the diary can
// never become the biggest thing in a browser's storage, which is shared with
// the rating the whole app is built on.
const KEEP_DAYS = 120

// A day is the reader's own local day, not UTC: somebody training at eleven
// at night should see that work on the day they did it.
export function dayKey(d) {
  const t = d ? new Date(d) : new Date()
  if (Number.isNaN(t.getTime())) return null
  const p = n => String(n).padStart(2, "0")
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`
}

const FIELDS = ["min", "slides", "reps", "first", "qs", "fix"]
const blank = () => ({ min: 0, slides: 0, reps: 0, first: 0, qs: 0, fix: 0 })

function read() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const v = JSON.parse(raw)
    if (!v || typeof v !== "object" || Array.isArray(v)) return {}
    const days = v.days && typeof v.days === "object" ? v.days : {}
    // NOTHING IS TRUSTED OFF DISK, the same rule the rating engine follows. A
    // negative or fractional count would print "−3 slides" on a card about
    // somebody's week, and a key that is not a date would sit in the diary
    // for four months being skipped by every reader of it.
    const out = {}
    for (const k of Object.keys(days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue
      const row = days[k]
      if (!row || typeof row !== "object") continue
      const clean = blank()
      for (const f of FIELDS) {
        const n = row[f]
        if (typeof n === "number" && Number.isFinite(n) && n > 0) clean[f] = Math.round(n)
      }
      out[k] = clean
    }
    return out
  } catch { return {} }
}

function write(days) {
  try {
    // Trimmed on every write rather than by a sweep nobody runs: the oldest
    // keys go when there are more than KEEP_DAYS of them, and the keys sort
    // as dates because they are written as YYYY-MM-DD.
    const keys = Object.keys(days).sort()
    const keep = keys.slice(-KEEP_DAYS)
    const out = {}
    for (const k of keep) out[k] = days[k]
    localStorage.setItem(KEY, JSON.stringify({ v: 1, days: out }))
  } catch { /* a blocked store costs the diary, never the work */ }
}

// Every writer goes through this one function, so a field can only be added
// in one place and a day can only be created in one shape.
function add(counts) {
  const k = dayKey()
  if (!k) return
  const days = read()
  const row = days[k] || blank()
  for (const f of FIELDS) {
    const n = counts[f]
    if (typeof n === "number" && Number.isFinite(n) && n > 0) row[f] += Math.round(n)
  }
  days[k] = row
  write(days)
}

// ── what the app calls ──────────────────────────────────────────────────────
// Each one is wrapped by its caller, and each one is a no-op on a browser that
// refuses storage. None of them is allowed to be load-bearing: losing a day of
// the diary must never cost the reader an answer.

// One check inside a slide, answered. `firstTry` means right at the first
// attempt with no hint opened, which is the only version of a rep worth
// telling apart: it is the difference between a movement you have and one you
// are still finding.
export function noteRep({ firstTry } = {}) {
  add({ reps: 1, first: firstTry ? 1 : 0 })
}

// A slide worked through in Learn. Counted on the way OUT of a slide rather
// than on the way in, so opening a chapter and closing it again is not nine
// slides of training.
export function noteSlide(n = 1) { add({ slides: n }) }

// Minutes with a chapter on screen. Takes milliseconds and banks whole
// minutes only, carrying the remainder in memory for the rest of the visit:
// writing a fraction of a minute on every slide change would round away most
// of a session, and storing fractions would print "12.37 minutes" at the
// other end.
let carryMs = 0
export function noteTime(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return
  carryMs += ms
  const whole = Math.floor(carryMs / 60000)
  if (whole > 0) { carryMs -= whole * 60000; add({ min: whole }) }
}

export function noteAnswers(n = 1) { add({ qs: n }) }
export function noteFixture() { add({ fix: 1 }) }

// ── what the screens read ───────────────────────────────────────────────────
export function dayTotals(key) {
  const days = read()
  return days[key || dayKey()] || blank()
}

// The last n days, oldest first, every day present whether or not anything
// was done in it. A week of training read off a list with the rest days
// missing is a week that looks like seven sessions.
export function lastDays(n = 7) {
  const days = read()
  const out = []
  const now = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const k = dayKey(d)
    out.push({ key: k, ...(days[k] || blank()) })
  }
  return out
}

// The seven days BEFORE the last n, for the one comparison a training diary
// is actually for: not whether a week was good, which nothing can say, but
// whether it was more or less than the one before it.
export function weekBefore(n = 7) {
  const days = read()
  const out = []
  const now = new Date()
  for (let i = 2 * n - 1; i >= n; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const k = dayKey(d)
    out.push({ key: k, ...(days[k] || blank()) })
  }
  return out
}

export function totals(rows) {
  const t = blank()
  for (const r of rows || []) for (const f of FIELDS) t[f] += r[f] || 0
  return t
}

// Days with anything at all in them, which is the only honest definition of a
// session: a day the reader opened the app and did nothing is not one.
export function sessionsIn(rows) {
  return (rows || []).filter(r => FIELDS.some(f => (r[f] || 0) > 0)).length
}

// THE CURRENT STREAK IS COUNTED FROM THE DIARY AND NOT STORED. useProgress
// keeps its own streak number, written forward on every active day, and a
// number that is only ever incremented cannot be checked against anything. A
// streak derived from the days that actually hold work can be read twice and
// agree with itself. Today not being done yet does not break it: a streak
// that resets at midnight and comes back at nine in the morning is a counter
// punishing somebody for being asleep.
export function streakFrom(days = null) {
  const d = days || read()
  let n = 0
  const cur = new Date()
  // Allow today to be empty, then require every day before it.
  for (let i = 0; i < KEEP_DAYS + 1; i++) {
    const probe = new Date(cur)
    probe.setDate(probe.getDate() - i)
    const row = d[dayKey(probe)]
    const worked = !!row && FIELDS.some(f => (row[f] || 0) > 0)
    if (worked) { n += 1; continue }
    if (i === 0) continue
    break
  }
  return n
}

// HOW LONG THE READER'S OWN SESSIONS RUN. The median over the days that hold
// minutes, not the mean: one afternoon left open drags an average and says
// nothing true about an ordinary day. Null until there are enough days to
// have a usual, because "your sessions usually run 4 minutes" after one visit
// is a number about nothing. It is measured and not a target: no session is
// ever asked to reach it.
export function usualSession(within = 30, least = 3) {
  const days = read()
  const mins = []
  const now = new Date()
  for (let i = 0; i < within; i++) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const row = days[dayKey(d)]
    if (row && row.min > 0) mins.push(row.min)
  }
  if (mins.length < least) return null
  mins.sort((a, b) => a - b)
  const n = mins.length
  return n % 2 ? mins[(n - 1) / 2] : Math.round((mins[n / 2 - 1] + mins[n / 2]) / 2)
}

// Minutes said the way a person says them.
export function sayMinutes(min) {
  if (!min || min < 1) return null
  if (min < 60) return `${Math.round(min)} min`
  const h = Math.floor(min / 60)
  const rest = Math.round(min - h * 60)
  // Padded, because an hour and six minutes written "1h 6" reads as a typo
  // where "1h 06" reads as a time. Seen on the card, not in a test.
  return rest ? `${h}h ${String(rest).padStart(2, "0")}` : `${h}h`
}
