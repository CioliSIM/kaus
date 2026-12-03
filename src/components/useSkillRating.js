// The belief layer gets a say in WHICH question fills a slot: questionBonus
// weights the pool toward questions that carry a trap the reader currently
// falls for. useMisconceptions imports nothing, so pulling it in here cannot
// create an import cycle.
import { L } from "./lang"
import { questionBonus } from "./useMisconceptions"
import { freshnessMap } from "./useQuestionMemory"
import { noteWriteFailure, noteWriteSuccess } from "./storageHealth"
import { noteReview } from "./reviewSchedule"
// The clock and the two bounds that decide whether a reading is a time at
// all. Imported rather than restated: a floor written twice is a floor that
// eventually disagrees with itself, and the session, this engine and the test
// all have to throw away the same readings.
import { FLOOR_MS, CEILING_MS, isTimeable } from "./answerClock"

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

// ── THE SECOND AXIS: HOW LONG IT TOOK ───────────────────────────────────────
//
// The rating answers "can you". These answer "do you own it". They are kept
// apart on purpose and the time NEVER moves the rating, because a rating is
// an Elo against the difficulty of a question and folding a duration into it
// would make one number out of two different facts: the reader would not be
// able to tell a slower month from a harder question. A runner has a ranking
// and a set of times, and reads them side by side.
//
// WHAT IS COMPARED, AND WHAT IS NOT. A time is only ever held against the
// same reader on the same skill. Not against other readers, because there are
// none, this app has no server and never sees anybody. And not across skills,
// because a duration on a multiple choice includes reading the thing, and the
// prompts in the bank run from forty characters to a word problem with a
// figure: "you are quicker at the discriminant than at Bayes" would be a
// statement about prose length dressed up as one about mathematics.
//
// TIMES_KEPT is a window and not a history. Eight clean answers is enough for
// a median that one unlucky morning cannot swing, and short enough that the
// number means this month rather than the whole year. The curve of a rating
// over eight weeks is already drawn elsewhere; a second curve of durations
// would be a chart nobody asked for.
const TIMES_KEPT = 8
// Enough clean answers to say anything at all. Two readings have no middle.
const TIMES_FOR_A_VERDICT = 4
// AND THE ONE STANDARD THE PROJECT CAN HONESTLY CLAIM. It is not an absolute
// target, which would have to be invented per skill out of nothing. It is
// consistency against the reader's own best: when the typical answer is
// within this much of the quickest one they have ever given, the quick one
// was not a fluke and the skill is theirs at that speed. Past it, they have
// done it fast once and slowly since, which is the difference between
// knowing a thing and owning it. 1.4 is a wide door on purpose.
const OWNED_WITHIN = 1.4

// Tier thresholds: the "belts" of the system.
// The name is read in the reader's language at the moment it is shown.
const tier = t => ({ ...t, get name() { return L(t.en, t.it) } })
export const TIERS = [
  tier({ en: "Untrained", it: "Non allenato", min: 0,    color: "#8a8478" }),
  tier({ en: "Novice",    it: "Principiante", min: 900,  color: "#a8893e" }),
  tier({ en: "Trained",   it: "Allenato",     min: 1050, color: "#c8602a" }),
  tier({ en: "Skilled",   it: "Esperto",      min: 1200, color: "#2d5a4e" }),
  tier({ en: "Advanced",  it: "Avanzato",     min: 1400, color: "#4a6fa5" }),
  tier({ en: "Elite",     it: "Elite",        min: 1600, color: "#7a4ab5" }),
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
// ── The nine ranks, and the nine colours ────────────────────────────────
// A rank's colour is its identity: it paints that rank's bar on the ridge
// in the training card, its band on the rating curve, its chip on the
// skills header, and the ring round the rank medal. Four of the nine were
// not identities at all.
//
// MEASURED (ux/rankhues.mjs, OKLab distance x100, with a deuteranope and a
// protanope simulation), as the table stood:
//   Pattern Seeker and Grandmaster     dE  0.0   the SAME hex, rank 3 and rank 9
//   Solver and Kaus Scholar            dE  2.3   one gold worn twice
//   Theorem Hunter and Deep Thinker    dE  6.1   adjacent, and 3.0 to a deuteranope
//   First Principles and Solver        dE  8.7   adjacent
// Six of the eight adjacent pairs were under the separation floor, and the
// rarest title in the app was drawn in exactly the colour of the third
// rank. The ridge's own comment claims the ranks ahead "are their own
// colours, and you can see them coming", which was not true of four of them.
//
// The gold, the warm and the sage are PINNED: rank 2, 3 and 4 wear the
// project's own three signature hues on purpose, and nudging them to win a
// tenth of separation would put three ranks slightly off the palette the
// rest of the app is drawn in. The other six were re-stepped inside their
// own family, by search rather than by eye, to the furthest-apart ladder
// those families allow: stone cooled and deepened, the second blue taken
// to a true indigo, the second gold taken to crimson, and the crown to the
// deepest colour on the ladder, which is the one thing it should be.
//
// AFTER: no two ranks anywhere closer than dE 10.6, every adjacent pair
// 10.6 or better and 6.7 or better under either simulation. A floor of 15
// is the target for colour used ALONE; here colour never is, because every
// rank also carries its position on the ridge, its height, its icon and
// its name, which is what the standard allows 6-8 for.
export const RANKS = [
  { name:"First Principles", min:900,  icon:"🔰", color:"#6f6d68", blurb:"Everyone starts here." },
  { name:"Solver",           min:1050, icon:"⚙️", color:"#a8893e", blurb:"The tools are starting to click." },
  { name:"Pattern Seeker",   min:1120, icon:"🔭", color:"#c8602a", blurb:"You’re spotting the shape before the algebra." },
  { name:"Proof Builder",    min:1200, icon:"🧱", color:"#2d5a4e", blurb:"Arguments, not just answers." },
  { name:"Theorem Hunter",   min:1280, icon:"🏹", color:"#1a6fa0", blurb:"You go looking for the result, not the other way round." },
  { name:"Deep Thinker",     min:1400, icon:"🔮", color:"#2f3f8f", blurb:"Comfortable where most people give up." },
  { name:"Olympiad Mind",    min:1500, icon:"🥇", color:"#7a4ab5", blurb:"Competition-grade instincts." },
  { name:"Kaus Scholar",     min:1600, icon:"📚", color:"#a8324a", blurb:"Fluent across the whole programme." },
  { name:"Grandmaster",      min:1750, icon:"👑", color:"#6f4a0e", blurb:"The rarest title in the room." },
]

// The ranks keep their English names, which are titles; what each one says
// about you is translated.
export const RANK_BLURB_IT = {
  "First Principles": "Tutti partono da qui.",
  "Solver": "Gli strumenti iniziano a tornare.",
  "Pattern Seeker": "Vedi la forma prima dell'algebra.",
  "Proof Builder": "Argomenti, non solo risposte.",
  "Theorem Hunter": "Vai a cercare il risultato, non il contrario.",
  "Deep Thinker": "A tuo agio dove quasi tutti si arrendono.",
  "Olympiad Mind": "Istinti da gara.",
  "Kaus Scholar": "Fluente in tutto il programma.",
  "Grandmaster": "Il titolo più raro nella stanza.",
}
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

// A STORED SHAPE IS NOT A PROMISE. This returned whatever JSON.parse gave
// back, and every reader then does Object.keys(state.skills): a payload
// without that key, from an older build or a half-written write, throws on
// the first read and takes the whole screen with it. Anything stored that is
// not an object with a skills object in it is treated as absent, which is
// the state the app already knows how to start from.
// TAGS THAT WERE TWO NAMES FOR ONE COMPETENCE. The pool had grown pairs
// like limit-by-factoring and limits-factoring, carrying the same question
// with different numbers, and special-angles beside standard-angles. Fifteen
// such pairs between them split one reader's evidence in half, so neither
// tag reached the eight answers that make a rating worth believing, and a
// chapter reported thirteen competences while teaching ten. The pool and
// skillChapters.js now use the left-hand name only; this map is what stops
// a record written before that change from stranding its ratings under a tag
// no screen lists any more.
const MERGED_SKILLS = {
  "limits-continuity": "continuity",
  "limits-infinity": "limit-at-infinity",
  "limits-factoring": "limit-by-factoring",
  "limits-lhopital": "lhopital-rule",
  "standard-limits-cosine": "standard-limits",
  "standard-angles": "special-angles",
  "double-angle-formulas": "double-angle",
  "slope-formula": "slope",
  "log-basic-evaluation": "log-evaluation",
  "log-addition-rule": "log-product-rule",
  "complementary-probability": "complement-rule",
  "triangle-angles": "triangle-angle-sum",
  "definite-integrals": "definite-integral",
  "fundamental-theorem-calculus": "fundamental-theorem",
  "integration-by-substitution": "u-substitution",
}

// Fold every retired tag into the one it was a second name for, so the
// evidence adds up instead of being thrown away: attempts and correct sum,
// the rating is their attempt-weighted average (an estimate with forty
// answers behind it should not be dragged by one with two), the best stands
// as the better of the two, and the later practice date wins. Returns true
// when it changed something, which is the signal to write the state back.
function mergeRetiredSkills(skills) {
  let changed = false
  for (const oldId of Object.keys(MERGED_SKILLS)) {
    const from = skills[oldId]
    if (!from) continue
    const newId = MERGED_SKILLS[oldId]
    const into = skills[newId]
    if (!into) {
      skills[newId] = from
    } else {
      const a = Math.max(0, Number(into.attempts) || 0)
      const b = Math.max(0, Number(from.attempts) || 0)
      const ra = Number.isFinite(into.rating) ? into.rating : STARTING_RATING
      const rb = Number.isFinite(from.rating) ? from.rating : STARTING_RATING
      into.rating = (a + b) > 0 ? (ra * a + rb * b) / (a + b) : (ra + rb) / 2
      into.attempts = a + b
      into.correct = (Number(into.correct) || 0) + (Number(from.correct) || 0)
      into.bestRating = Math.max(
        Number.isFinite(into.bestRating) ? into.bestRating : into.rating,
        Number.isFinite(from.bestRating) ? from.bestRating : rb)
      const ta = into.lastPracticed ? new Date(into.lastPracticed).getTime() : 0
      const tb = from.lastPracticed ? new Date(from.lastPracticed).getTime() : 0
      if (tb > ta) into.lastPracticed = from.lastPracticed
      if (Array.isArray(from.history)) {
        into.history = [...(Array.isArray(into.history) ? into.history : []), ...from.history]
      }
    }
    delete skills[oldId]
    changed = true
  }
  return changed
}

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaultState()
    if (!parsed.skills || typeof parsed.skills !== "object" || Array.isArray(parsed.skills)) {
      return { ...defaultState(), ...parsed, skills: {} }
    }
    const state = { ...defaultState(), ...parsed }
    // Runs on every load and does nothing at all once the record is clean,
    // which is after the first write following this change.
    if (mergeRetiredSkills(state.skills)) save(state)
    return state
  } catch { return defaultState() }
}

function save(state) {
  // A failed write is reported rather than swallowed: see storageHealth.js.
  // The ratings are the part of the record a reader is told is the work of
  // months, so they are the part worth noticing the loss of.
  try { localStorage.setItem(KEY, JSON.stringify(state)); noteWriteSuccess() }
  catch (err) { noteWriteFailure("your ratings", err) }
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
      // How long the clean answers took. See answerClock.js for what makes a
      // reading a time, and speedOf below for what is said about these.
      bestMs: null,
      times: [],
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
  // THE TIMES ARE NEW AND EVERY RECORD IN EXISTENCE PREDATES THEM, so they
  // are rebuilt rather than trusted: a record saved before the clock existed
  // comes back with neither field, and one hand-edited or carried over from
  // another device can come back with anything at all. A single bad entry in
  // here would poison a median and a personal best for good, and unlike a
  // rating there is nothing to compare it against to notice.
  if (!Array.isArray(sk.times)) sk.times = []
  sk.times = sk.times
    .filter(v => typeof v === "number" && Number.isFinite(v) && v >= FLOOR_MS && v <= CEILING_MS)
    .slice(-TIMES_KEPT)
  sk.bestMs = (typeof sk.bestMs === "number" && Number.isFinite(sk.bestMs) &&
    sk.bestMs >= FLOOR_MS && sk.bestMs <= CEILING_MS) ? sk.bestMs : null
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
//
// `timing` is optional and carries { ms, hint } for the answer just given.
// It affects the rating by exactly nothing: see the second axis above. All
// it can do is set or improve a personal best duration and join the window
// of recent clean times, and only when isTimeable says the reading is one.
// A caller with no clock, which is every caller that existed before this
// field, passes nothing and behaves exactly as it did.
export function recordAnswer(skillId, difficulty, correct, timing = null) {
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

  // ── A PERSONAL BEST HAS TO HAVE SOMETHING TO BEAT ───────────────────────
  // The record is updated whenever the rating goes above it, which is simply
  // what a record is. Whether it is worth ANNOUNCING is a different
  // question, and it was not being asked: every account starts at 1000, so
  // the first answer that gains anything is a personal best by arithmetic
  // and the screen said so. Measured on a fresh record: "BEST YET" on every
  // single correct answer for the whole first session, which is the fastest
  // way to make the one genuinely exciting badge in this app mean nothing.
  // Four answers is this project's own bar for a rating worth believing: it
  // is what the evidence page counts as "enough answers to be believed".
  // Under it the record still moves, it just does not get announced.
  const beatsRecord = skill.rating > skill.bestRating
  if (beatsRecord) skill.bestRating = skill.rating
  const isPersonalBest = beatsRecord && skill.attempts >= 4

  // ── and the time, beside the rating and not inside it ───────────────────
  // Everything above this line has already happened: the rating step is
  // complete and does not consult a single field written below.
  let timeKept = null, isQuickest = false, previousBestMs = skill.bestMs
  if (timing && isTimeable({ correct, hint: timing.hint, ms: timing.ms })) {
    timeKept = Math.round(timing.ms)
    skill.times = [...skill.times, timeKept].slice(-TIMES_KEPT)
    // A FIRST TIME IS NOT A PERSONAL BEST. The first clean answer on a skill
    // is by definition the quickest one so far, and announcing it as a
    // record would mean the screen celebrated a record on every skill the
    // reader ever touched, which is how a celebration stops meaning
    // anything. It is stored as the best, it is simply not news.
    if (skill.bestMs == null) skill.bestMs = timeKept
    else if (timeKept < skill.bestMs) { skill.bestMs = timeKept; isQuickest = true }
  }

  // Keep a lightweight history for the growth-curve chart, capped at 50
  // points so localStorage does not grow unbounded.
  skill.history.push({ date: skill.lastPracticed, rating: skill.rating })
  if (skill.history.length > 50) skill.history = skill.history.slice(-50)

  // And the appointment for the next meeting. reviewSchedule.js keeps a
  // diary beside this record: a right answer pushes the next meeting
  // further out, a wrong one brings it back a step. Wrapped because a full
  // or blocked localStorage must never cost the reader the answer they just
  // gave, which is the one thing this function exists to record.
  try { noteReview("skill", skillId, correct) } catch {}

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
    // What the clock made of it. `ms` is null when the reading was not a
    // time, so a caller can tell "slow" from "not measured", which are not
    // the same thing and must never be shown as though they were.
    ms: timeKept,
    isQuickest,
    previousBestMs: isQuickest ? previousBestMs : null,
    bestMs: skill.bestMs,
  }
}

// ── WHAT THE TIMES ADD UP TO ────────────────────────────────────────────────
// A pure reading of one skill's durations, so the screens and the test all
// get the same verdict from the same arithmetic. Takes a skill object, which
// is what getSkill and getAllSkills already hand out, so no screen has to go
// back to storage for it.
//
// `state` is the one word the UI prints:
//   "none"     no clean answers yet, so there is nothing to say and the
//              screens say nothing rather than a zero;
//   "early"    some readings, not enough to call anything;
//   "owned"    the typical answer is within OWNED_WITHIN of the best;
//   "uneven"   it has been done quickly and is not being done quickly now.
// There is deliberately no "slow": a reader whose best and median are both
// long is consistent at their own speed, which is a trained skill, and
// calling that slow would need an absolute standard this project does not
// have and would have to invent.
export function speedOf(skill) {
  const times = (skill && Array.isArray(skill.times)) ? skill.times : []
  const best = (skill && typeof skill.bestMs === "number") ? skill.bestMs : null
  const n = times.length
  if (!n || best == null) return { state: "none", best: null, median: null, samples: 0, ratio: null }
  const sorted = [...times].sort((a, b) => a - b)
  // The median and not the mean: one answer where the reader went to make
  // coffee without switching tabs should not drag the figure the way an
  // average would, and a window of eight is small enough that it could.
  const median = n % 2
    ? sorted[(n - 1) / 2]
    : Math.round((sorted[n / 2 - 1] + sorted[n / 2]) / 2)
  const ratio = best > 0 ? median / best : null
  if (n < TIMES_FOR_A_VERDICT) return { state: "early", best, median, samples: n, ratio }
  return {
    state: (ratio != null && ratio <= OWNED_WITHIN) ? "owned" : "uneven",
    best, median, samples: n, ratio,
  }
}

// The same reading for a named skill, for callers holding an id rather than a
// record. Decay is irrelevant to a duration, so this reads the raw entry.
export function speedForSkill(skillId) {
  try {
    const state = load()
    if (!state.skills[skillId]) return speedOf(null)
    return speedOf(normalise(state.skills[skillId]))
  } catch { return speedOf(null) }
}

// ── THE MATCHUP ──────────────────────────────────────────────────────────────
// Every question carries a rating and so does the reader, so every question
// is a match with odds on it, and this engine has been computing those odds
// all along to decide what an answer is worth. It was never shown. A screen
// that says "MEDIUM" is saying something about the question; a screen that
// says 1041 against 1180 is saying something about the reader AND the
// question, which is the only version either of them can act on: the same
// question is a formality for one person and a reach for another.
//
// Exported from here rather than worked out again in the session, because
// the odds the reader is shown and the odds the rating step pays out on
// have to be the same number. Two copies of a logistic is how a screen ends
// up promising one thing and the arithmetic doing another.
export function matchupFor(skillId, difficulty) {
  const qRating = DIFFICULTY_RATING[difficulty] || DEFAULT_DIFFICULTY_RATING
  let you = STARTING_RATING
  try { const s = getSkill(skillId); if (s && Number.isFinite(s.rating)) you = s.rating } catch { /* no record yet */ }
  const expected = expectedScore(you, qRating)
  // The four words are the reader's, not the engine's: a probability is the
  // honest number and a word is what anybody actually acts on. The bands are
  // deliberately wide, because a percentage point either side of 0.5 is not
  // a different situation.
  const read = expected >= 0.68 ? L("yours", "tua")
             : expected >= 0.42 ? L("even", "alla pari")
             : expected >= 0.22 ? L("uphill", "in salita")
             : L("a reach", "un azzardo")
  return { you, it: qRating, expected, read }
}

// Overall rating: an evidence-weighted average of every practised skill.
// This is the single number shown on the home screen.
// THE FORMULA, ONCE, SO THREE SCREENS CANNOT DISAGREE ABOUT IT.
// It was written out three times: here, again in MindProfile to replay the
// curve, and a third time in SkillsMap to work out last week's figure. The
// third copy had drifted into a plain unweighted mean with no prior, so the
// map compared this week's weighted number against last week's unweighted
// one and printed the gap between two different formulas as a change in the
// reader's rating. On an account that had answered nothing for a week it
// read "down 48". Everything now calls this.
//
// Weighted by evidence: a skill answered once is a guess and carries a
// guess's weight; one answered twelve times or more carries its full share.
// Without this a single lucky answer on a brand new tag moved the headline
// number as far as a month of work on an established one.
//
// ...and then pulled back toward the starting rating by how little evidence
// there is in TOTAL. Weighting by evidence alone has its own bias: somebody
// who has drilled one skill to 1900 and barely touched five others would
// read as Advanced overall, on the strength of one tag out of 178. The
// prior is worth PRIOR_SKILLS fully-evidenced skills, so early on it holds
// the headline near where it started and every new skill you actually build
// evidence on moves it for real. By the time there is a body of work behind
// the number the prior is nothing, which is exactly when it should be.
export const PRIOR_SKILLS = 3

export function overallFrom(entries) {
  let num = STARTING_RATING * PRIOR_SKILLS, den = PRIOR_SKILLS
  for (const e of entries) {
    if (!e || !Number.isFinite(e.rating)) continue
    const w = Math.min(1, ((e.attempts || 0) + 1) / (K_PROVISIONAL_UNTIL + 1))
    num += e.rating * w; den += w
  }
  if (den === 0) return STARTING_RATING
  return Math.round(num / den)
}

export function getOverallRating() {
  const skills = getAllSkills()
  const ids = Object.keys(skills)
  if (ids.length === 0) return STARTING_RATING
  return overallFrom(ids.map(id => ({ rating: skills[id].rating,
                                      attempts: skills[id].attempts || 0 })))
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

// ── what has gone quiet ──────────────────────────────────────────────────────
// The twin of dueBeliefs() in useMisconceptions.js, and it is built on the
// same principle: a queue that cannot say WHY it chose something is a queue
// nobody should trust, so every entry carries its reason in words.
//
// This file already knows everything needed to answer "what is slipping".
// applyDecay pulls a rating toward REST while its skill goes unanswered, and
// bestRating remembers where it stood at its highest. The distance between
// those two is the whole measurement: not "this was always low", which is a
// different complaint and not one six questions can fix, but "this was
// yours and it is going".
//
// Three thresholds, and the reason each one is where it is:
//   minAttempts  under four answers the rating is not a measurement, so a
//                drop in it is not evidence of anything. The same floor the
//                skills page uses before it ranks anything.
//   minIdleDays  the decay grants a grace week, so nothing can have drifted
//                before day seven and a queue that speaks earlier is
//                inventing urgency. Eight is the first day it is allowed to.
//   minDrop      twelve points is roughly one missed answer's worth of
//                movement on a settled rating: small enough to catch the
//                drift while it is still cheap, large enough that rounding
//                never puts anything on the list.
//
// Home calls this a second time with harsher numbers for the word "rusty",
// which is the severe case of the same thing rather than a second rule.
// There is one algorithm here on purpose: two definitions of going stale,
// each with its own arithmetic, is how a model starts contradicting itself
// on two different screens.
export const DUE_SKILL_DEFAULTS = { minAttempts: 4, minDrop: 12, minIdleDays: 8 }

export function dueSkills({ minAttempts = 4, minDrop = 12, minIdleDays = 8 } = {}) {
  const sk = getAllSkills()
  const now = Date.now()
  const out = []
  for (const id of Object.keys(sk)) {
    const s = sk[id]
    if ((s.attempts || 0) < minAttempts) continue
    const best = s.bestRating || s.rating
    const drop = best - s.rating
    if (drop < minDrop) continue
    // lastPracticed is an ISO STRING, and subtracting it from a number gives
    // NaN, which fails every comparison and would let every skill through
    // the gate this function is built around. Written so that a date that
    // cannot be read excludes the skill rather than admitting it.
    const t = s.lastPracticed ? new Date(s.lastPracticed).getTime() : NaN
    const idle = Number.isFinite(t) ? (now - t) / 86400000 : null
    if (idle == null || !(idle >= minIdleDays)) continue
    const d = Math.round(drop), days = Math.round(idle)
    const rank = d >= 35 ? 0 : days >= 21 ? 1 : 2
    const reason = rank === 0 ? `${d} points below your own best`
      : rank === 1 ? `${days} days since you last answered one`
      : `drifting, ${d} points off your best`
    out.push({ skillId: id, rating: Math.round(s.rating), best: Math.round(best),
               drop: d, idleDays: days, rank, reason })
  }
  // Biggest loss first, and then the longest silence. The rank decides the
  // sentence, never the order: sorting by rank would put a small drop that
  // happens to be three weeks old above a skill that has lost forty points,
  // and the reader would be sent to the cheaper of the two.
  out.sort((a, b) => b.drop - a.drop || b.idleDays - a.idleDays)
  return out
}

export function resetSkills() {
  try { localStorage.removeItem(KEY) } catch {}
}

// ── Achievements ──────────────────────────────────────────────────
// Badges that mark genuinely memorable moments: a first 5K, a new bench
// press max, thirty days in a row at the gym. These are checked after every
// answer and persisted once unlocked, so they build up into a permanent
// collection rather than a one-off toast that is forgotten.

const ACH_KEY = "mathtutor_achievements_v1"

// THE DESC IS READ AT THE MOMENT IT UNLOCKS, AND NOWHERE ELSE. Only newly
// unlocked badges are rendered, on the screen at the end of a session, so
// these are not requirements a reader browses: they are the one sentence
// that arrives with the badge. They used to restate the condition that had
// just been met ("Answer your first practice question"), which tells a
// reader something they did thirty seconds ago. Each one now says what the
// moment is worth. See VOICE.md.
export const ACHIEVEMENTS = [
  { id:"first-rep",        name:"First Rep",        icon:"🥇", desc:"Your first answer. Everything else here is measured from this one." },
  { id:"first-pb",         name:"First Personal Best", icon:"📈", desc:"You beat your own best on a skill, which is the only record here worth beating." },
  { id:"five-skills",      name:"Five Disciplines",  icon:"🧭", desc:"Five separate skills with a number of their own now." },
  { id:"ten-skills",       name:"Decathlete",        icon:"🏟️", desc:"Ten skills tracked. Most people never find out they have that many." },
  { id:"trained-tier",     name:"Trained",           icon:"🎽", desc:"Trained, overall. The rating has stopped being an accident." },
  { id:"skilled-tier",     name:"Skilled",           icon:"🏅", desc:"Skilled, overall. That is a great many questions read properly." },
  { id:"advanced-tier",    name:"Advanced",          icon:"🏆", desc:"Advanced, overall. Most of what turns up now, you have met before." },
  { id:"elite-tier",       name:"Elite",             icon:"👑", desc:"Elite, overall. One tier above this, and nothing after it." },
  { id:"perfect-session",  name:"Clean Sweep",       icon:"✨", desc:"A whole session and nothing got past you." },
  { id:"streak-3",         name:"Hot Streak",        icon:"🔥", desc:"Three in a row. A rhythm, possibly." },
  { id:"streak-7",         name:"On Fire",           icon:"🔥", desc:"Seven in a row. That is not luck any more." },
  { id:"comeback",         name:"Comeback",          icon:"💪", desc:"Missed one, then took the next. That is the hard one." },
  { id:"mastery",          name:"Mastery",           icon:"⭐", desc:"One skill past 1500. You could take that one apart for somebody else now." },
]
// Name and sentence in Italian, by id. The English stays the record's key.
export const ACH_IT = {
  "first-rep":       ["Prima ripetizione", "La tua prima risposta. Tutto il resto qui si misura da questa."],
  "first-pb":        ["Primo record personale", "Hai battuto il tuo record su un'abilità, che è l'unico record qui che valga la pena battere."],
  "five-skills":     ["Cinque discipline", "Cinque abilità diverse, ognuna con il suo numero."],
  "ten-skills":      ["Decatleta", "Dieci abilità seguite. Quasi nessuno scopre di averne così tante."],
  "trained-tier":    ["Allenato", "Allenato, nel complesso. La valutazione ha smesso di essere un caso."],
  "skilled-tier":    ["Abile", "Abile, nel complesso. Sono moltissime domande lette come si deve."],
  "advanced-tier":   ["Avanzato", "Avanzato, nel complesso. Quasi tutto quello che arriva adesso l'hai già incontrato."],
  "elite-tier":      ["Élite", "Élite, nel complesso. Un livello sopra questo, e niente dopo."],
  "perfect-session": ["Percorso netto", "Un giro intero e non ti è sfuggito niente."],
  "streak-3":        ["Serie calda", "Tre di fila. Forse un ritmo."],
  "streak-7":        ["In fiamme", "Sette di fila. Non è più fortuna."],
  "comeback":        ["Rimonta", "Sbagliata una, presa la successiva. È quella difficile."],
  "mastery":         ["Padronanza", "Un'abilità oltre 1500. Adesso potresti spiegarla a qualcun altro."],
}


function loadAchievements() {
  try {
    const raw = localStorage.getItem(ACH_KEY)
    return raw ? JSON.parse(raw) : { unlocked: {} }
  } catch { return { unlocked: {} } }
}

function saveAchievements(state) {
  try { localStorage.setItem(ACH_KEY, JSON.stringify(state)); noteWriteSuccess() }
  catch (err) { noteWriteFailure("your achievements", err) }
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
