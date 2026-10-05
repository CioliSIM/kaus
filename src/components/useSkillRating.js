// The belief layer gets a say in WHICH question fills a slot: questionBonus
// weights the pool toward questions that carry a trap the reader currently
// falls for. useMisconceptions imports nothing, so pulling it in here cannot
// create an import cycle.
import { questionBonus } from "./useMisconceptions"
import { freshnessMap } from "./useQuestionMemory"

// useSkillRating.js: atomic skill rating engine
//
// Every practice question is tagged with a `skill` (an atomic competency,
// e.g. "discriminant" or "vieta-formulas") and a `difficulty` (1-3). Each
// skill gets its own rating on an Elo scale: correct answers raise it,
// wrong answers lower it, and a rating decays while its skill goes
// unpractised, the way physical strength fades without training. That one
// number per skill powers:
//   - an objective, always-visible level
//   - a weakness engine that can pick what to practice next
//   - personal records and milestone moments worth celebrating

const KEY = "mathtutor_skills_v1"

// ── Rating tuning ──────────────────────────────────────────────────
// Four properties the numbers below are chosen to give the scale.
//
// 1. IT IS A REAL ELO. A fixed swing per answer has no equilibrium: at 85%
//    accuracy a flat step climbs without limit, so the number would stop
//    meaning "how good is this skill" and start meaning "how many answers
//    are behind it". Every question carries a rating of its own, the
//    expected score is the logistic of the gap, and the update is
//    K * (outcome - expected). Winning against something far below the
//    rating gains almost nothing; losing to it costs, and the rating
//    settles where the true success rate sits.
//
// 2. K IS PROVISIONAL, NOT CONSTANT. Wide while the estimate is young,
//    tight once there is evidence behind it, so a skill with two answers
//    does not move exactly as far as one with two hundred.
//
// 3. DECAY IS A PULL, NOT A SUBTRACTION. It has a grace week, it pulls
//    toward a resting level rather than toward the floor, it moves a
//    fraction of the remaining gap per day rather than a flat amount, and
//    it is gentler on a skill with real evidence behind it, because that
//    is what detraining looks like.
//
// 4. THE OVERALL IS EVIDENCE-WEIGHTED. A plain mean lets one lucky answer
//    on a new tag move the headline as far as forty answers on an
//    established one.
const STARTING_RATING = 1000

// How far a single answer can move a rating, by how much evidence there is.
// Under four answers nothing is known and the rating moves freely; from four
// to eleven it is settling; from twelve on it is a measurement and stops
// lurching. These thresholds answer a different question from MEASURED_AT on
// the skills page, which is eight and decides whether a number is worth
// believing rather than how far it is still allowed to jump.
const K_NEW = 48, K_PROVISIONAL = 32, K_MEASURED = 18
const K_NEW_UNTIL = 4, K_PROVISIONAL_UNTIL = 12
function kFor(attempts) {
  if (attempts < K_NEW_UNTIL) return K_NEW
  if (attempts < K_PROVISIONAL_UNTIL) return K_PROVISIONAL
  return K_MEASURED
}

// What a question of each difficulty is WORTH, on the same scale as the
// reader. A level-2 question is rated just under the Skilled threshold:
// answer that level reliably and the rating settles there. Difficulty sets
// a target rather than multiplying the swing, so a hard question is harder
// rather than louder.
const DIFFICULTY_RATING = { 1: 980, 2: 1180, 3: 1420 }
const DEFAULT_DIFFICULTY_RATING = 1180

// The logistic every rating system is built on: how often somebody rated `r`
// should beat a question rated `d`. 400 points of gap is the standard decade.
function expectedScore(r, d) {
  return 1 / (1 + Math.pow(10, (d - r) / 400))
}

// Detraining. Not a punishment, a measurement going stale.
const DECAY_GRACE_DAYS = 7      // a week off costs nothing at all
const DECAY_RATE = 0.006        // of the gap to REST, per day past the grace
const DECAY_REST = 950          // what an unpractised skill drifts toward
const DECAY_FLOOR = 600         // and never below this, whatever happens
const DECAY_MAX_DAYS = 180      // past six months nothing further is inferred

// Tier thresholds: the "belts" of the system.
export const TIERS = [
  { name: "Untrained", min: 0,    color: "#8a8478" },
  { name: "Novice",    min: 900,  color: "#a8893e" },
  { name: "Trained",   min: 1050, color: "#c8602a" },
  { name: "Skilled",   min: 1200, color: "#2d5a4e" },
  { name: "Advanced",  min: 1400, color: "#4a6fa5" },
  { name: "Elite",     min: 1600, color: "#7a4ab5" },
]

export function tierForRating(rating) {
  let tier = TIERS[0]
  for (const t of TIERS) { if (rating >= t.min) tier = t }
  return tier
}

// ── Rank ladder ───────────────────────────────────────────────────
// RANKS sits on the SAME Elo scale as the per-skill ratings above, so a
// skill tier and the overall rank always read the same ruler. The number
// that decides the rank is getOverallRating(), the same value the tier
// card is built from, and the thresholds reuse an existing TIERS or
// ACHIEVEMENTS anchor wherever one exists (1050, 1200, 1400, 1500, 1600).
// Like any Elo rating it can go DOWN as well as up: a rough session is
// allowed to cost a few points, exactly as a loss costs a chess player.
//
// First Principles starts at 900, not 0. A brand-new account sits at
// exactly STARTING_RATING before answering anything, and a band starting
// at 0 would put that fresh account about 95% of the way to Solver on day
// one, which reads as a bug rather than a beginning. 900 keeps a fresh
// account meaningfully inside its first rank and still catches a rating
// that has dipped below where it started.
//
// The icons form a deliberate progression and are kept clear of every
// module and category icon used elsewhere on the page, so a rank never
// looks like it is borrowing a chapter icon.
export const RANKS = [
  { name:"First Principles", min:900,  icon:"🔰", color:"#8a8478", blurb:"Everyone starts here." },
  { name:"Solver",           min:1050, icon:"⚙️", color:"#a8893e", blurb:"The tools are starting to click." },
  { name:"Pattern Seeker",   min:1120, icon:"🔭", color:"#c8602a", blurb:"You're spotting the shape before the algebra." },
  { name:"Proof Builder",    min:1200, icon:"🧱", color:"#2d5a4e", blurb:"Arguments, not just answers." },
  { name:"Theorem Hunter",   min:1280, icon:"🏹", color:"#1a6fa0", blurb:"You go looking for the result, not the other way round." },
  { name:"Deep Thinker",     min:1400, icon:"🔮", color:"#3d5a99", blurb:"Comfortable where most people give up." },
  { name:"Olympiad Mind",    min:1500, icon:"🥇", color:"#7a4ab5", blurb:"Competition-grade instincts." },
  { name:"Kaus Scholar",     min:1600, icon:"📚", color:"#b5862a", blurb:"Fluent across the whole programme." },
  { name:"Grandmaster",      min:1750, icon:"👑", color:"#c8602a", blurb:"The rarest title in the room." },
]

export function rankForPoints(rating) {
  let rank = RANKS[0]
  for (const r of RANKS) { if (rating >= r.min) rank = r }
  return rank
}

// Returns the current rank plus everything a progress UI needs: the
// next rank up (null if already at the top), how many rating points
// into the current band, how many the band spans, and a 0-100
// percent, the same shape an "XP to next level" bar expects.
// Defaults to the live overall rating (getOverallRating()) when no
// explicit value is passed, so every caller reads the one real number.
export function getRankProgress(rating) {
  const total = typeof rating === "number" ? rating : getOverallRating()
  const idx = RANKS.findIndex(r => r === rankForPoints(total))
  const rank = RANKS[idx]
  const next = RANKS[idx + 1] || null
  if (!next) return { rank, next:null, into:Math.round(total - rank.min), span:0, pct:100 }
  const span = next.min - rank.min
  const into = Math.max(0, Math.round(total - rank.min))
  return { rank, next, into, span, pct: Math.max(0, Math.min(100, Math.round((into / span) * 100))) }
}

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : defaultState()
  } catch { return defaultState() }
}

function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {}
}

function defaultState() {
  return {
    skills: {},  // keyed by skillId; normalise() lists the per-skill fields
  }
}

// Apply time-decay to a single skill based on days since last practice.
// Mirrors detraining in athletics: a skill left alone long enough loses
// ground, which is the pressure that rewards training consistently instead
// of cramming once.
function applyDecay(skill) {
  if (!skill.lastPracticed) return skill
  const daysSince = (Date.now() - new Date(skill.lastPracticed).getTime()) / 86400000
  const idle = Math.min(DECAY_MAX_DAYS, daysSince - DECAY_GRACE_DAYS)
  if (idle <= 0) return skill
  // Exponential pull toward REST, not a flat subtraction toward the floor: a
  // skill already at REST does not decay at all, and one well above it loses
  // most in the first weeks and then flattens out, which is how a measurement
  // actually goes stale. A skill with real evidence behind it holds better,
  // because forty answers do not become uninformative as fast as four do.
  const evidence = Math.min(1, (skill.attempts || 0) / 20)
  const rate = DECAY_RATE * (1 - 0.55 * evidence)
  const gap = skill.rating - DECAY_REST
  if (gap <= 0) return skill
  const decayed = DECAY_REST + gap * Math.exp(-rate * idle)
  return { ...skill, rating: Math.max(DECAY_FLOOR, decayed) }
}

function getSkillRaw(state, skillId) {
  if (!state.skills[skillId]) {
    state.skills[skillId] = {
      rating: STARTING_RATING,
      attempts: 0,
      correct: 0,
      lastPracticed: null,
      bestRating: STARTING_RATING,
      frac: 0,
      history: [],
    }
  }
  return normalise(state.skills[skillId])
}

// Nothing is trusted off disk. A record saved by an older version can come
// back without a `history` array or without `frac`, and the next answer then
// throws on `skill.history.push`, which breaks the one action the whole app
// exists for. Every field is put back to a usable value before anything
// reads it, so a record written by any past or future version can still be
// answered against. A rating that comes back as a string, a NaN or nothing
// at all falls back to STARTING_RATING rather than poisoning every average
// it is part of.
function normalise(sk) {
  const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d)
  sk.rating = Math.max(DECAY_FLOOR, num(sk.rating, STARTING_RATING))
  sk.attempts = Math.max(0, Math.round(num(sk.attempts, 0)))
  sk.correct = Math.max(0, Math.min(sk.attempts, Math.round(num(sk.correct, 0))))
  sk.bestRating = num(sk.bestRating, sk.rating)
  sk.frac = num(sk.frac, 0)
  if (!Array.isArray(sk.history)) sk.history = []
  return sk
}

// ── Public API ────────────────────────────────────────────────────

// Get the current (decayed) rating + stats for one skill.
export function getSkill(skillId) {
  const state = load()
  const raw = getSkillRaw(state, skillId)
  return applyDecay(raw)
}

// Get all skills with their decayed ratings, for dashboards and the
// weakness engine.
export function getAllSkills() {
  const state = load()
  const result = {}
  for (const id of Object.keys(state.skills)) {
    result[id] = applyDecay(normalise(state.skills[id]))
  }
  return result
}

// Record the outcome of answering a question tagged with a skill.
// Returns { ratingBefore, ratingAfter, delta, isPersonalBest, tierChanged }
// so the UI can react (celebrate a PB, announce a tier-up).
//
// IMPORTANT: this is only called from Practice sessions, never from
// Learn. Learn questions are guided exercises with hints and immediate
// re-explanation, so answering them is not a fair measure of skill, the
// same way warm-up reps do not count toward a personal record.
// Only Practice (no hints, real stakes) feeds the rating.
export function recordAnswer(skillId, difficulty, correct) {
  const state = load()
  const skill = getSkillRaw(state, skillId)
  const decayed = applyDecay(skill)
  skill.rating = decayed.rating

  const ratingBefore = skill.rating
  const tierBefore = tierForRating(ratingBefore)

  // A real Elo step. The question has a rating of its own, the expected score
  // is the logistic of the gap, and the move is what the result was worth
  // against what it should have been. From 1600 against a level-1 question,
  // at K_NEW a win earns about one point and a miss costs about forty-seven.
  const qRating = DIFFICULTY_RATING[difficulty] || DEFAULT_DIFFICULTY_RATING
  const expected = expectedScore(skill.rating, qRating)
  const outcome = correct ? 1 : 0
  const K = kFor(skill.attempts)
  // The ratings stay whole numbers, because the reader reads them, but
  // rounding every step on its own quietly biases the whole system: far above
  // an easy question a win rounds to zero while a loss still rounds to nearly
  // the whole of K, so a very accurate reader would drift upward forever on
  // the rounding alone. The remainder is carried in `frac` instead, so
  // nothing is ever lost or invented and several small wins eventually add up
  // to the point they are worth.
  const exact = K * (outcome - expected) + (skill.frac || 0)
  const delta = Math.round(exact)
  skill.frac = exact - delta

  skill.rating = Math.max(DECAY_FLOOR, skill.rating + delta)
  skill.attempts += 1
  if (correct) skill.correct += 1
  skill.lastPracticed = new Date().toISOString()

  const isPersonalBest = skill.rating > skill.bestRating
  if (isPersonalBest) skill.bestRating = skill.rating

  // Keep a lightweight history for the growth-curve chart, capped at 50
  // points so localStorage does not grow unbounded.
  skill.history.push({ date: skill.lastPracticed, rating: skill.rating })
  if (skill.history.length > 50) skill.history = skill.history.slice(-50)

  save(state)

  const tierAfter = tierForRating(skill.rating)

  const tierBeforeIdx = TIERS.indexOf(tierBefore)
  const tierAfterIdx = TIERS.indexOf(tierAfter)

  return {
    ratingBefore,
    ratingAfter: skill.rating,
    delta: skill.rating - ratingBefore,
    isPersonalBest,
    // Only an upward tier movement counts as a celebratory event. Dropping
    // a tier after a wrong answer is never shown as an achievement; that
    // would undermine the whole reward system.
    tierChanged: tierAfterIdx > tierBeforeIdx,
    tierBefore: tierBefore.name,
    tierAfter: tierAfter.name,
  }
}

// Overall rating: an evidence-weighted average of every practised skill.
// This is the single number shown on the home screen.
export function getOverallRating() {
  const skills = getAllSkills()
  const ids = Object.keys(skills)
  if (ids.length === 0) return STARTING_RATING
  // Weighted by evidence. A skill answered once is a guess and carries a
  // guess's weight; one answered twelve times or more carries its full share.
  // Without this a single lucky answer on a brand new tag moved the headline
  // number as far as a month of work on an established one.
  let num = 0, den = 0
  for (const id of ids) {
    const w = Math.min(1, ((skills[id].attempts || 0) + 1) / (K_PROVISIONAL_UNTIL + 1))
    num += skills[id].rating * w
    den += w
  }
  // ...and then pulled back toward the starting rating by how little evidence
  // there is in TOTAL. Weighting by evidence alone has its own bias: somebody
  // who has drilled one skill to 1900 and barely touched five others would
  // read as Advanced overall, on the strength of one tag out of 193. The
  // prior is worth PRIOR_SKILLS fully-evidenced skills, so early on it holds
  // the headline near where it started and every new skill you actually build
  // evidence on moves it for real. By the time there is a body of work behind
  // the number the prior is nothing, which is exactly when it should be.
  const PRIOR_SKILLS = 3
  num += STARTING_RATING * PRIOR_SKILLS
  den += PRIOR_SKILLS
  if (den === 0) return STARTING_RATING
  return Math.round(num / den)
}

// ── Weakness engine ───────────────────────────────────────────────
// Given a pool of questions (each with a `skill` and `difficulty`),
// returns a re-ordered, re-weighted selection biased toward the weakest
// skills, without ever fully dropping strong ones, since athletes still
// drill fundamentals once they are strong.
export function pickAdaptiveQuestions(questionPool, count) {
  const skills = getAllSkills()

  // Score each question: lower skill rating means higher priority.
  // Untouched skills (no rating recorded yet) sit at medium priority
  // rather than lowest, so new material gets introduced instead of being
  // buried behind remediation forever.
  function priority(q) {
    const s = skills[q.skill]
    if (!s) return 0.5  // neutral priority for never-seen skills
    // Normalize: rating 600, the floor, gives priority 1.0; rating 1600
    // gives the floor priority of 0.15.
    const norm = Math.max(0, Math.min(1, (1600 - s.rating) / 1000))
    return 0.15 + norm * 0.85  // mastered skills still show up
  }

  // Weighted shuffle: three independent voices, multiplied. priority() is the
  // skill model choosing the neighbourhood, questionBonus is the belief model
  // choosing which question inside it earns the slot, and freshnessMap pushes
  // down whatever was asked recently. Each returns 1 when it has nothing to
  // say, so an empty history leaves this selection exactly as it was.
  const fresh = freshnessMap(questionPool)
  const withScores = questionPool.map(q => ({ q, score: priority(q) * questionBonus(q) * (fresh.get(q) ?? 1) * (0.7 + Math.random() * 0.6) }))
  withScores.sort((a, b) => b.score - a.score)
  const picked = withScores.slice(0, count).map(x => x.q)

  // Progressive difficulty: once the weakness-biased set of questions is
  // chosen, present them easiest-first, a warm-up before the real work, like
  // a session ramping in intensity rather than opening with the hardest rep.
  // Ties keep their weakness-biased relative order.
  return picked
    .map((q, i) => ({ q, i, d: q.difficulty || 1 }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map(x => x.q)
}

// Live adaptive difficulty needs a pool that is still weakness-biased but
// NOT pre-sorted easy-to-hard. A fixed ramp baked in before the session
// starts cannot react to how the answers are going, which is what makes a
// pre-sorted pool unusable for it. This reuses the identical
// weighted-priority selection above and simply stops before the final
// difficulty sort, handing PracticeSession a pool it can pick from live,
// question by question. pickAdaptiveQuestions is left untouched for any
// caller that still wants the fixed ramp.
export function pickAdaptivePool(questionPool, count) {
  const skills = getAllSkills()

  // Same priority scoring as pickAdaptiveQuestions: lower skill rating
  // means higher priority, untouched skills sit at neutral priority.
  function priority(q) {
    const s = skills[q.skill]
    if (!s) return 0.5
    const norm = Math.max(0, Math.min(1, (1600 - s.rating) / 1000))
    return 0.15 + norm * 0.85
  }

  // Same weighted shuffle as pickAdaptiveQuestions, and this is where it
  // stops: no difficulty sort afterward, so the caller gets a weakness-biased
  // pool in a genuinely mixed order. priority() is the skill model choosing
  // the neighbourhood, questionBonus is the belief model choosing which
  // question inside it earns the slot, and freshnessMap pushes down whatever
  // was asked recently. Each returns 1 when it has nothing to say, so an
  // empty history leaves this selection exactly as it was.
  const fresh = freshnessMap(questionPool)
  const withScores = questionPool.map(q => ({ q, score: priority(q) * questionBonus(q) * (fresh.get(q) ?? 1) * (0.7 + Math.random() * 0.6) }))
  withScores.sort((a, b) => b.score - a.score)
  return withScores.slice(0, count).map(x => x.q)
}

// Find the single weakest practised skill, used to power "Today's Focus"
// style prompts on the home screen.
export function getWeakestSkill() {
  const skills = getAllSkills()
  const ids = Object.keys(skills)
  if (ids.length === 0) return null
  let weakest = null
  for (const id of ids) {
    if (!weakest || skills[id].rating < skills[weakest].rating) weakest = id
  }
  return { skillId: weakest, ...skills[weakest] }
}

export function resetSkills() {
  localStorage.removeItem(KEY)
}

// ── Achievements ──────────────────────────────────────────────────
// Badges that mark genuinely memorable moments: a first 5K, a new bench
// press max, thirty days in a row at the gym. These are checked after every
// answer and persisted once unlocked, so they build up into a permanent
// collection rather than a one-off toast that is forgotten.

const ACH_KEY = "mathtutor_achievements_v1"

export const ACHIEVEMENTS = [
  { id:"first-rep",        name:"First Rep",        icon:"🥇", desc:"Answer your first practice question." },
  { id:"first-pb",         name:"First Personal Best", icon:"📈", desc:"Beat your own rating on any skill for the first time." },
  { id:"five-skills",      name:"Five Disciplines",  icon:"🧭", desc:"Track at least 5 different atomic skills." },
  { id:"ten-skills",       name:"Decathlete",        icon:"🏟️", desc:"Track at least 10 different atomic skills." },
  { id:"trained-tier",     name:"Trained",           icon:"🎽", desc:"Reach Trained tier overall." },
  { id:"skilled-tier",     name:"Skilled",           icon:"🏅", desc:"Reach Skilled tier overall." },
  { id:"advanced-tier",    name:"Advanced",          icon:"🏆", desc:"Reach Advanced tier overall." },
  { id:"elite-tier",       name:"Elite",             icon:"👑", desc:"Reach Elite tier overall." },
  { id:"perfect-session",  name:"Clean Sweep",       icon:"✨", desc:"Finish a Practice session with a perfect score." },
  { id:"streak-3",         name:"Hot Streak",        icon:"🔥", desc:"Answer 3 questions correctly in a row." },
  { id:"streak-7",         name:"On Fire",           icon:"🔥", desc:"Answer 7 questions correctly in a row." },
  { id:"comeback",         name:"Comeback",          icon:"💪", desc:"Recover from a wrong answer to get the next one right." },
  { id:"mastery",          name:"Mastery",           icon:"⭐", desc:"Push any single skill rating to 1500 or higher." },
]

function loadAchievements() {
  try {
    const raw = localStorage.getItem(ACH_KEY)
    return raw ? JSON.parse(raw) : { unlocked: {} }
  } catch { return { unlocked: {} } }
}

function saveAchievements(state) {
  try { localStorage.setItem(ACH_KEY, JSON.stringify(state)) } catch {}
}

export function getUnlockedAchievements() {
  const state = loadAchievements()
  return ACHIEVEMENTS.filter(a => state.unlocked[a.id])
    .map(a => ({ ...a, unlockedAt: state.unlocked[a.id] }))
}

export function isUnlocked(id) {
  const state = loadAchievements()
  return !!state.unlocked[id]
}

// Unlocks an achievement if not already unlocked. Returns the achievement
// object if this call newly unlocked it, otherwise null, which is how
// callers decide whether to show a celebration.
function unlock(id) {
  const state = loadAchievements()
  if (state.unlocked[id]) return null
  state.unlocked[id] = new Date().toISOString()
  saveAchievements(state)
  return ACHIEVEMENTS.find(a => a.id === id) || null
}

// Call this after recordAnswer() with the outcome and running session
// context. Returns an array of newly-unlocked achievements (usually
// empty, occasionally one, rarely more than one at once).
export function checkAchievements({ correct, isPersonalBest, currentStreak, isPerfectSession, justRecoveredFromWrong }) {
  const newly = []
  const state = load()
  const totalSkills = Object.keys(state.skills).length
  const overall = getOverallRating()

  // "First Rep" fires on literally the first practice question ever
  // answered, so it must not depend on that question being tagged with a
  // skill: untagged questions skip recordAnswer entirely, and gating this on
  // totalSkills could leave it permanently un-unlockable for anyone
  // practising untagged content. unlock() is idempotent, so attempting it on
  // every call is safe.
  { const u = unlock("first-rep"); if (u) newly.push(u) }
  if (isPersonalBest)   { const u = unlock("first-pb"); if (u) newly.push(u) }
  if (totalSkills >= 5)  { const u = unlock("five-skills"); if (u) newly.push(u) }
  if (totalSkills >= 10) { const u = unlock("ten-skills"); if (u) newly.push(u) }

  if (overall >= 1050) { const u = unlock("trained-tier"); if (u) newly.push(u) }
  if (overall >= 1200) { const u = unlock("skilled-tier"); if (u) newly.push(u) }
  if (overall >= 1400) { const u = unlock("advanced-tier"); if (u) newly.push(u) }
  if (overall >= 1600) { const u = unlock("elite-tier"); if (u) newly.push(u) }

  if (isPerfectSession) { const u = unlock("perfect-session"); if (u) newly.push(u) }
  if (currentStreak >= 3) { const u = unlock("streak-3"); if (u) newly.push(u) }
  if (currentStreak >= 7) { const u = unlock("streak-7"); if (u) newly.push(u) }
  if (justRecoveredFromWrong) { const u = unlock("comeback"); if (u) newly.push(u) }

  // Use decayed ratings here, the same as getOverallRating() above. Checking
  // the raw, un-decayed state.skills values would let a skill that has since
  // decayed back below 1500 still trigger this milestone off a stale stored
  // high, inconsistent with every other rating shown.
  const anyMastery = Object.values(getAllSkills()).some(s => s.rating >= 1500)
  if (anyMastery) { const u = unlock("mastery"); if (u) newly.push(u) }

  return newly
}
