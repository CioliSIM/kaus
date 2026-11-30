// Persistent progress tracking, held in localStorage under one key.

import { noteWriteFailure, noteWriteSuccess, considerPersist } from "./storageHealth"
import { track } from "./measure"

const KEY = "mathtutor_progress_v1"

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    const state = normalise(raw ? JSON.parse(raw) : null)
    return repairCorruptedScores(state)
  } catch { return defaultState() }
}

// ── A SAVED RECORD IS UNTRUSTED INPUT, AND IT WAS BEING TRUSTED ─────────────
// Whatever JSON.parse returned used to go straight into the app, so a record
// missing one field was not a degraded experience, it was a WHITE PAGE: the
// first `state.modules[n]` threw before anything rendered, the throw was
// above every error boundary in the tree, and the reader had no header, no
// message and no way back. The only cure was clearing site data, which
// nobody outside this project knows how to do.
//
// It is not a hypothetical. A record can be half written when a tab is
// killed mid-save, a browser can hand back a truncated value under storage
// pressure, an extension can rewrite it, and above all a reader carrying a
// record from an older build meets a newer one every time the site is
// published. Every one of those arrives here.
//
// So the shape is enforced on the way in: every key the app expects exists
// and has the right type, whatever was on disk. A field that survives is
// kept, which is the whole point of the merge, and a field that is missing
// or the wrong kind of thing is replaced by its default rather than
// allowed to reach a caller that will dereference it.
function normalise(parsed) {
  const d = defaultState()
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return d
  const s = { ...d, ...parsed }
  const obj = v => v && typeof v === "object" && !Array.isArray(v)
  if (!obj(s.modules)) s.modules = {}
  if (!obj(s.profile)) s.profile = {}
  if (!Array.isArray(s.onboardingDismissals)) s.onboardingDismissals = []
  if (typeof s.xp !== "number" || !Number.isFinite(s.xp)) s.xp = 0
  if (typeof s.streak !== "number" || !Number.isFinite(s.streak)) s.streak = 0
  if (typeof s.onboardingDone !== "boolean") s.onboardingDone = !!s.onboardingDone
  // One bad module entry should not take the rest of the record with it.
  for (const k of Object.keys(s.modules)) if (!obj(s.modules[k])) delete s.modules[k]
  return s
}

// Repair pass over state as it is loaded. It clamps any saved
// practiceScore that exceeds its practiceTotalQ, and back-fills introSeen
// for modules marked visited before introSeen existed, so an old save
// does not skip the intro screen. It writes back only when it changed
// something.
function repairCorruptedScores(state) {
  if (!state.modules) return state
  let touched = false
  for (const n of Object.keys(state.modules)) {
    const m = state.modules[n]
    if (!m || typeof m !== "object") continue
    if (m.practiceTotalQ && m.practiceScore > m.practiceTotalQ) {
      m.practiceScore = m.practiceTotalQ
      touched = true
    }
    // A module visited under the older shape carries no introSeen at all.
    // The flag is filled in only when it is missing, so a value that was
    // genuinely recorded is left alone. `visited` itself is kept.
    if (m.visited && m.introSeen === undefined) {
      m.introSeen = false
      touched = true
    }
  }
  if (touched) save(state)
  return state
}

function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); noteWriteSuccess() }
  catch (err) { noteWriteFailure("your progress", err) }
}

function defaultState() {
  return {
    xp: 0,
    streak: 0,
    lastActiveDate: null,
    modules: {},        // { [n]: { visited: bool, learnCompleted: bool, practiceScore: number, practiceTotalQ: number, practiceAttempts: number, lastPracticed: string } }
    onboardingDone: false,
    onboardingDismissals: [],   // ISO dates of every "not now"
    profile: {},        // { level, goals, knownTopics }
  }
}

export function getProgress() { return load() }

export function markModuleVisited(n) {
  const s = load()
  if (!s.modules[n]) s.modules[n] = {}
  s.modules[n].visited = true
  s.modules[n].lastVisited = new Date().toISOString()
  updateStreak(s)
  save(s)
}

// Marks that the Learn/Practice intro screen has been passed for this
// module. Distinct from `visited`, which is set on every module load,
// including a load that stops at the intro.
export function markIntroSeen(n) {
  const s = load()
  if (!s.modules[n]) s.modules[n] = {}
  s.modules[n].introSeen = true
  save(s)
}

export function markLearnCompleted(n) {
  // READING A CHAPTER THROUGH IS SOMETHING TO LOSE TOO. The other half of
  // this request is in savePracticeResult: a reader who only reads and never
  // practises still has a record worth asking the browser to keep.
  try { considerPersist() } catch {}
  // The far end of the funnel: a chapter opened and then actually finished.
  // Without it the only thing measurable is that people arrive.
  try { track("chapter_finished", { at: Number(n) }) } catch {}
  const s = load()
  if (!s.modules[n]) s.modules[n] = {}
  s.modules[n].learnCompleted = true
  s.modules[n].learnCompletedAt = new Date().toISOString()
  updateStreak(s)
  // A finished chapter has nothing left to resume, so the position is
  // dropped.
  delete s.modules[n].lastSlide
  delete s.modules[n].lastSlideTotal
  // THE TEN POINTS FOR FINISHING A CHAPTER WERE BEING THROWN AWAY.
  // addXP() loads its own copy of the state, adds to it and saves it; the
  // save(s) on the next line then writes the copy THIS function has been
  // holding since before that happened, which still carries the old xp. So
  // every chapter anybody has ever read through awarded ten points and then
  // immediately overwrote them. Added to the copy in hand instead, saved
  // once, like every other field here.
  s.xp = (s.xp || 0) + 10
  save(s)
}

// Remembers the position inside a module's Learn slides, so the chapter can
// offer to resume on the next visit. `markLearnCompleted` clears it, a
// finished chapter never records a new one, and slide 0 is never saved
// because it is the natural starting point.
export function saveLearnPosition(n, slideIndex, totalSlides) {
  if (!slideIndex) return
  const s = load()
  if (!s.modules[n]) s.modules[n] = {}
  if (s.modules[n].learnCompleted) return
  s.modules[n].lastSlide = slideIndex
  s.modules[n].lastSlideTotal = totalSlides
  s.modules[n].lastSlideAt = new Date().toISOString()
  updateStreak(s)
  save(s)
}

// Returns { slide, total } for a resumable position, or null when there is
// nothing to resume: never started, already finished, or left at slide 0.
export function getLearnPosition(n) {
  const m = getModuleStats(n)
  if (m.learnCompleted || !m.lastSlide) return null
  return { slide: m.lastSlide, total: m.lastSlideTotal || null }
}

export function clearLearnPosition(n) {
  const s = load()
  if (!s.modules[n]) return
  delete s.modules[n].lastSlide
  delete s.modules[n].lastSlideTotal
  save(s)
}

export function savePracticeResult(n, score, total) {
  // THE MOMENT THERE IS SOMETHING TO LOSE. A reader who has just finished a
  // run has a rating, a few beliefs and a chapter's progress in this
  // browser, which is when it is worth asking the browser to treat that as
  // storage it should not reclaim. Asking on arrival would be asking before
  // there was anything to keep, and Firefox puts a prompt on the screen for
  // it. It never blocks and it is asked at most once a load.
  try { considerPersist() } catch {}
  // A zero or invalid total, such as an empty question set, makes the
  // division below produce NaN. That NaN is added into s.xp and
  // persisted, corrupting the career XP total for every later read of
  // this state.
  if (!total || total <= 0) return 0
  const s = load()
  if (!s.modules[n]) s.modules[n] = {}
  // A score can never exceed its total. The clamp keeps a double-counted
  // answer from being stored as a score above the question count.
  const clampedScore = Math.max(0, Math.min(score, total))
  const prev = s.modules[n].practiceScore || 0
  const prevTotal = s.modules[n].practiceTotalQ || 0
  // Keep best score
  if (clampedScore / total > (prev / (prevTotal || 1))) {
    s.modules[n].practiceScore = clampedScore
    s.modules[n].practiceTotalQ = total
  }
  s.modules[n].practiceAttempts = (s.modules[n].practiceAttempts || 0) + 1
  s.modules[n].lastPracticed = new Date().toISOString()
  const xpGain = Math.round((clampedScore / total) * 20)
  s.xp = (s.xp || 0) + xpGain
  updateStreak(s)
  save(s)
  return xpGain
}

// THE STREAK COUNTED ONE THING, AND IT WAS THE RAREST THING IN THE APP.
//
// updateStreak was called from exactly one place: savePracticeResult, which
// fires only when a whole practice run has been finished and scored. So a
// reader who came in every day, opened chapters, read slides and answered
// questions, and simply did not sit a full sixteen-question run to the end,
// was shown 1 day in a row for ever. Simone, who is in here every day:
// "non credo proprio conti realmente i giorni di streak, il che e
// impossibile." Measured: one call site, and that call site is the end of a
// funnel almost nothing reaches on a given day.
//
// What it counts now is a day you did something, which is what a streak in
// a training app has always meant: opened a chapter, read a slide, finished
// one, or answered a question. Not merely loading the home page, because
// the card this number sits on says in so many words that nothing on it was
// set by the reader and all of it is read off their work, and a number that
// goes up for opening a tab would make that sentence false.
//
// It stays cheap to call: the first call of the day does one write and
// every call after it returns before touching anything.
//
// AND NOTHING READS s.streak ANY MORE. The number the reader sees is counted
// backwards out of the training diary (trainingLog.streakFrom), because a
// number that is only ever incremented cannot be checked against anything,
// and because this one is only touched when a practice run is scored: a day
// spent reading slides did not keep it alive, which is not what the paragraph
// above claims. The write stays, it costs one field and it keeps
// lastActiveDate, which the clock-and-date-line reasoning below is still
// worth having; but if you are looking for the streak on screen, it is the
// diary's.
function updateStreak(s) {
  const today = new Date().toDateString()
  if (s.lastActiveDate === today) return false
  const yesterday = new Date(Date.now() - 86400000).toDateString()
  if (s.lastActiveDate === yesterday) {
    s.streak = (s.streak || 0) + 1
  // A DATE IN THE FUTURE IS NOT A BROKEN STREAK. The stored date can be
  // ahead of today for reasons that have nothing to do with the reader
  // missing a day: a clock that was wrong and has been corrected, a flight
  // east across the date line, and above all a record brought over from
  // another device by "Bring one back", which carries whatever date that
  // device wrote. Treating it as a gap threw away a streak of any length
  // and set it to 1. Measured: a record whose date is tomorrow collapsed a
  // 4-day streak to 1. It is held instead, with today's date written over
  // the future one so the next real day counts normally.
  } else if (s.lastActiveDate && new Date(s.lastActiveDate) > new Date(today)) {
    s.streak = s.streak || 1
  } else {
    s.streak = 1
  }
  s.lastActiveDate = today
  return true
}

// Called from every point where the reader has genuinely done something.
// Safe to call as often as you like.
export function touchStreak() {
  const s = load()
  if (updateStreak(s)) save(s)
}

export function saveProfile(profile) {
  const s = load()
  s.profile = profile
  s.onboardingDone = true
  save(s)
}

// The onboarding invite on the home screen is optional, so declining it is
// remembered the same way onboardingDone is. Without that, the invite
// would come back on every reload.
// "Not now" used to mean never. The flag was set once and the invite was
// the only door onboarding had, so a single tap put the feature beyond
// reach for good, with nothing anywhere else in the app able to open it.
// A date instead of a boolean: the invite comes back a fortnight later, and
// twice is the end of it. The old boolean is still honoured as a dismissal
// that has already used up both of its turns, so nobody who tapped it in a
// past version is asked again.
export const ONBOARDING_RETURN_DAYS = 14
export const ONBOARDING_MAX_DISMISSALS = 2

export function dismissOnboardingPrompt() {
  const s = load()
  s.onboardingDismissals = [...(s.onboardingDismissals || []), new Date().toISOString()]
  delete s.onboardingPromptDismissed
  save(s)
}

// True when the invite is allowed on screen: onboarding not done, and either
// never waved away or waved away long enough ago and not too often.
export function onboardingInviteDue(state) {
  const s = state || load()
  if (s.onboardingDone) return false
  if (s.onboardingPromptDismissed) return false          // a pre-date dismissal
  const d = s.onboardingDismissals || []
  if (d.length >= ONBOARDING_MAX_DISMISSALS) return false
  if (!d.length) return true
  const last = Date.parse(d[d.length - 1])
  if (!Number.isFinite(last)) return true
  return (Date.now() - last) / 86400000 >= ONBOARDING_RETURN_DAYS
}

export function resetProgress() {
  // iOS in private browsing, and any browser with site data blocked, throws
  // here rather than returning. A reset that cannot write is still a reset
  // as far as this session is concerned, so it must not take the page down.
  try { localStorage.removeItem(KEY) } catch {}
}

export function getModuleStats(n) {
  const s = load()
  return s.modules[n] || {}
}

export function getPctForModule(n) {
  const m = getModuleStats(n)
  if (!m.practiceTotalQ) return null
  // Clamp to [0, 100]. A score should never exceed its total, but a stored
  // pair that does would otherwise render as a percentage above 100.
  const raw = (m.practiceScore / m.practiceTotalQ) * 100
  return Math.max(0, Math.min(100, Math.round(raw)))
}
