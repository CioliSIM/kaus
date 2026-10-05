// Persistent progress tracking, held in localStorage under one key.

const KEY = "mathtutor_progress_v1"

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    const state = raw ? JSON.parse(raw) : defaultState()
    return repairCorruptedScores(state)
  } catch { return defaultState() }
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
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {}
}

function defaultState() {
  return {
    xp: 0,
    streak: 0,
    lastActiveDate: null,
    modules: {},        // { [n]: { visited: bool, learnCompleted: bool, practiceScore: number, practiceTotalQ: number, practiceAttempts: number, lastPracticed: string } }
    onboardingDone: false,
    onboardingPromptDismissed: false,
    profile: {},        // { level, goals, knownTopics }
  }
}

export function getProgress() { return load() }

export function markModuleVisited(n) {
  const s = load()
  if (!s.modules[n]) s.modules[n] = {}
  s.modules[n].visited = true
  s.modules[n].lastVisited = new Date().toISOString()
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
  const s = load()
  if (!s.modules[n]) s.modules[n] = {}
  s.modules[n].learnCompleted = true
  s.modules[n].learnCompletedAt = new Date().toISOString()
  // A finished chapter has nothing left to resume, so the position is
  // dropped.
  delete s.modules[n].lastSlide
  delete s.modules[n].lastSlideTotal
  addXP(10)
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

function addXP(amount) {
  const s = load()
  s.xp = (s.xp || 0) + amount
  save(s)
}

function updateStreak(s) {
  const today = new Date().toDateString()
  if (s.lastActiveDate === today) return
  const yesterday = new Date(Date.now() - 86400000).toDateString()
  if (s.lastActiveDate === yesterday) {
    s.streak = (s.streak || 0) + 1
  } else {
    s.streak = 1
  }
  s.lastActiveDate = today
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
export function dismissOnboardingPrompt() {
  const s = load()
  s.onboardingPromptDismissed = true
  save(s)
}

export function resetProgress() {
  localStorage.removeItem(KEY)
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
