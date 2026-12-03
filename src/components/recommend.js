// ── Which chapters, in which order ──────────────────────────────────────────
// The reading of the three onboarding answers: a spine for the level, a
// reshaping for the goal, and the weakest area pulled to the front. It lived
// in Onboarding.jsx, and Home imported it from there, which pinned the whole
// onboarding screen into the entry bundle for the sake of one pure function
// over a few tables.
import { L } from "./lang"

const SPINE = {
  // Nothing assumed. Algebra end to end, then the first functions.
  arithmetic:  [1, 2, 3, 4, 5, 6, 8, 9],
  // The algebra is there; this is the bridge to analysis.
  algebra:     [5, 6, 7, 10, 8, 13, 11, 12],
  // Trigonometry and logs are known, so: the run-up to calculus.
  precalculus: [7, 10, 21, 22, 14, 17, 12, 15],
  // Calculus is there. What is left is the hard and the beautiful.
  calculus:    [21, 22, 19, 20, 15, 13, 18, 11],
}

const CAT_OF = {
  1:"Algebra",2:"Algebra",3:"Algebra",4:"Algebra",13:"Algebra",
  5:"Analysis",6:"Analysis",7:"Analysis",10:"Analysis",21:"Analysis",22:"Analysis",
  8:"Geometry",9:"Geometry",14:"Geometry",17:"Geometry",18:"Geometry",
  11:"Discrete",12:"Discrete",15:"Discrete",16:"Applied",19:"Foundations",20:"Foundations",
}
// SIX DISCIPLINES, NOT FOUR, AND NOT "WHERE YOU ARE WEAKEST".
// The question this reads used to ask which area the reader was worst at,
// and it offered four: algebra, geometry, analysis, proof writing. Both
// halves of that were wrong.
//
// Four left two of the catalogue's six disciplines unaskable. Nobody could
// say they wanted the counting and chance chapters, or the money ones, so
// eight of the twenty-two could never be pulled forward by anybody.
//
// And weakness is the wrong axis. Simone: "nulla ti deve dare fastidio,
// piuttosto di cosa vuoi diventare piu appassionato". Somebody can clear
// the whole ladder and still want to go back through logarithms properly,
// and under the old question there was no way to say so: the ladder had
// already decided they were past it. Where you reach and what you want to
// own are two different facts, and the screen now asks for both.
const IS_WEAK = {
  algebra:     n => CAT_OF[n] === "Algebra",
  analysis:    n => CAT_OF[n] === "Analysis",
  geometry:    n => CAT_OF[n] === "Geometry",
  discrete:    n => CAT_OF[n] === "Discrete",
  applied:     n => CAT_OF[n] === "Applied",
  foundations: n => CAT_OF[n] === "Foundations",
}
// The chapters that look least like school, for somebody who came to look
// around rather than to pass anything.
const UNUSUAL = [13, 15, 20, 12, 17]
const COMPETITION = [11, 12, 15, 19, 20]

const LEVEL_WORD = { arithmetic:"Foundations", algebra:"Algebra to analysis",
                     precalculus:"Into calculus", calculus:"Advanced" }
const WEAK_WORD  = { algebra:"algebra", analysis:"analysis", geometry:"geometry",
                     discrete:"counting and chance", applied:"the applied chapters",
                     foundations:"proof and olympiad" }
const GOAL_LINE = {
  understand: "In the order each one is built on the last, because that is what deep looks like.",
  exam:       "One from each area before any second one, so nothing is left untouched.",
  olympiad:   "The usual run first, then the chapters competitions are actually made of.",
  curious:    "Opening with the ones that look least like school.",
}

// The same words in the reader's language, read at the moment they are used.
const LEVEL_IT = { arithmetic:"Le basi", algebra:"Dall'algebra all'analisi",
                   precalculus:"Verso l'analisi", calculus:"Avanzato" }
const WEAK_IT  = { algebra:"l'algebra", analysis:"l'analisi", geometry:"la geometria",
                   discrete:"conteggi e probabilità", applied:"i capitoli applicati",
                   foundations:"dimostrazioni e olimpiadi" }
const GOAL_IT = {
  understand: "Nell'ordine in cui ognuno si regge sul precedente, perché è così che si va a fondo.",
  exam:       "Uno per area prima di qualsiasi secondo, così niente resta scoperto.",
  olympiad:   "Prima il percorso classico, poi i capitoli di cui sono fatte davvero le gare.",
  curious:    "Si parte dai capitoli meno scolastici.",
}
const levelWord = k => L(LEVEL_WORD[k], LEVEL_IT[k])
const weakWord  = k => L(WEAK_WORD[k], WEAK_IT[k])
const goalLine  = k => L(GOAL_LINE[k], GOAL_IT[k])

const uniq = a => [...new Set(a)]

// ── The three answer sets, named once ───────────────────────────────────────
// The answers to the three onboarding questions are the keys of the tables
// above, and nothing outside this file should be keeping a second copy of
// them. The test that walks every combination reads them from here, so a
// seventh discipline added to the question cannot leave that test quietly
// covering six and reporting a pass.
export const LEVELS = Object.keys(SPINE)
export const GOALS = Object.keys(GOAL_LINE)
export const FIELDS = Object.keys(IS_WEAK)

export function getRecommendation(profile) {
  const level = SPINE[profile && profile.level] ? profile.level : "algebra"
  const goal = GOAL_LINE[profile && profile.goal] ? profile.goal : "understand"
  const weak = IS_WEAK[profile && profile.weak] ? profile.weak : null

  let mods = [...SPINE[level]]

  // ── goal reshapes it ──────────────────────────────────────────────────
  if (goal === "exam") {
    // Round robin across the areas present, so a revision plan touches
    // everything once before it touches anything twice.
    const byCat = new Map()
    for (const n of mods) {
      const c = CAT_OF[n] || "other"
      if (!byCat.has(c)) byCat.set(c, [])
      byCat.get(c).push(n)
    }
    const out = []
    let more = true
    while (more) {
      more = false
      for (const list of byCat.values()) if (list.length) { out.push(list.shift()); more = true }
    }
    mods = out
  } else if (goal === "curious") {
    mods = uniq([...UNUSUAL.filter(n => mods.includes(n)), ...mods])
  } else if (goal === "olympiad") {
    // Appending the competition chapters was not enough. Every spine is
    // already eight long and the list is cut at eight, so for anybody below
    // calculus the appended chapters fell off the end and the line printed
    // under the question, "then the chapters competitions are actually made
    // of", was false: measured over the sixteen arithmetic and algebra
    // combinations, none of them contained a single competition chapter.
    // Two of them are now carried inside the eight rather than after it.
    const tail = COMPETITION.filter(n => !mods.includes(n)).slice(0, 2)
    mods = uniq([...mods.slice(0, 8 - tail.length), ...tail, ...mods])
  }

  // ── and the hardest area gets the front ───────────────────────────────
  if (weak) {
    const hard = mods.filter(IS_WEAK[weak])
    // Somebody whose hard area is nowhere in their spine still deserves an
    // answer, so one chapter of it is brought in rather than ignored.
    if (!hard.length) {
      const first = Object.keys(CAT_OF).map(Number).filter(IS_WEAK[weak]).sort((a, b) => a - b)[0]
      if (first) hard.push(first)
    }
    mods = uniq([...hard, ...mods])
  }

  mods = mods.slice(0, 8)

  // LAST, AFTER THE CUT, because the weakest-area pull happens after the
  // goal reshaping and can push the competition chapters back off the end:
  // arithmetic + competitions + geometry put 8 and 9 at the front and
  // evicted both of them again. One slot of the eight is reserved rather
  // than hoped for, so the promise under the question holds in all 80
  // combinations instead of 79.
  if (goal === "olympiad" && !mods.some(n => COMPETITION.includes(n))) {
    const add = COMPETITION.find(n => !mods.includes(n))
    if (add) mods = [...mods.slice(0, 7), add]
  }

  const title = weak ? L(`${LEVEL_WORD[level]}, ${WEAK_WORD[weak]} first`, `${LEVEL_IT[level]}, prima ${WEAK_IT[weak]}`)
                     : levelWord(level)
  return { title, desc: goalLine(goal), modules: mods }
}

// ── The season ────────────────────────────────────────────────
// The three answers used to end in a flat row of eight chapter chips, which
// is a list and not a plan: nothing in it said where you were going, what
// the first move was, or when you would know you had arrived. A list is also
// the one shape that reads as a language app’s lesson tree, which is exactly
// what this project is not.
//
// So the same eight chapters come back shaped like a season: an opening you
// start in, a build in the middle, and one chapter named as the thing you
// are training toward. Nothing is invented here that the engine above did
// not already choose; this reads the set it produced and says out loud what
// each part of it is for.
//
// THE MATCH IS NOT SIMPLY THE LAST OF THE EIGHT, and it was at first. The
// engine pulls the weakest area to the FRONT, so for somebody who said
// proof writing is their weak foot the list opens on Olympiad Mathematics
// and ends on Combinatorics, and calling the last one "what you are
// training toward" would have been false on the screen it is printed on.
// The match is the deepest chapter in the set, which is a property of the
// chapter rather than of where the sort happened to leave it.
const DEPTH = {
  1:1, 2:1, 3:1, 16:1, 4:2, 5:2, 6:2, 10:2,
  8:3, 9:3, 14:3,
  7:4, 11:4, 12:4, 17:4,
  13:5, 15:5, 18:5, 21:5, 22:6,
  19:7, 20:8,
}

// HOW WELL A CHAPTER OPENS, best first. The questions end on one chapter
// to start with, and Simone wants that first one to win the reader over:
// of the three the engine puts in the opening, all at the right depth, the
// one that leads with the strongest surprise goes first.
const APPEAL = [12, 5, 8, 11, 13, 21, 6, 15, 14, 20, 22, 1, 7, 17, 9, 10, 18, 19, 4, 2, 3, 16]
const appeal = n => { const i = APPEAL.indexOf(n); return i < 0 ? APPEAL.length : i }

export function getSeason(profile) {
  const rec = getRecommendation(profile)
  const engine = rec.modules
  // The opening is the first three after the match is taken out; whichever
  // of those opens best moves to the very front, everything else keeps its
  // place, so the season and its first chapter cannot disagree.
  const pre = (() => {
    const d = n => DEPTH[n] || 0
    let m = engine[engine.length - 1], b = -1
    engine.slice(1).forEach(n => { if (d(n) >= b) { b = d(n); m = n } })
    return engine.filter(n => n !== m).slice(0, 3)
  })()
  const lead = [...pre].sort((a, b) => appeal(a) - appeal(b))[0]
  const mods = lead != null ? [lead, ...engine.filter(n => n !== lead)] : engine
  const weak = IS_WEAK[profile && profile.weak] ? profile.weak : null

  // The deepest chapter present, and the latest of them on a tie, so a set
  // whose hardest two are level pulls the one the reader reaches last.
  //
  // THE FIRST CHAPTER IS NOT ELIGIBLE, and leaving it eligible printed a
  // contradiction on the screen. Somebody at pre-calculus who said proof
  // writing was their weak area got Mathematical Proofs pulled to the front
  // by the engine, then lifted out of the front by this line because it is
  // also the deepest thing in their set, and the page said "proof writing
  // goes to the front" directly above a plan that opened on Limits. The
  // match is chosen from everything after the opening chapter, so the
  // promise under question three and the shape of the season cannot
  // disagree.
  const pool = mods.slice(1)
  let match = pool[pool.length - 1]
  let best = -1
  pool.forEach(n => { const d = DEPTH[n] || 0; if (d >= best) { best = d; match = n } })

  const rest = mods.filter(n => n !== match)
  const opening = rest.slice(0, 3)
  const build = rest.slice(3)

  return {
    modules: mods,
    opening, build, match,
    first: rest[0] != null ? rest[0] : match,
    order: rec.desc,
    weakLine: weak
      ? L(`${WEAK_WORD[weak]} goes to the front, because that is the one you want`,
          `metto in testa ${weakWord(weak)}, perché è quello che vuoi`)
      : null,
  }
}
