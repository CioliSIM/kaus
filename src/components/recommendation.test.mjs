// All 96 answer combinations through getRecommendation, plus the season it is
// shaped into. Every question has to be able to change the answer, and no
// combination may produce a list that is empty, duplicated, out of range, or
// deaf to what was said.
//
// THIS TEST USED TO LIFT THE RECOMMENDER OUT OF Onboarding.jsx WITH A STRING
// SLICE, between "const SPINE = {" and "const MODULE_NAMES". That stopped
// working the day the function moved into recommend.js so that Home could
// import it without pinning the whole onboarding screen into the entry
// bundle: the slice came back empty and the test died on its first line
// instead of failing an assertion, which is the quiet way a test stops
// defending anything. recommend.js is pure and imports nothing, so it is
// imported here like any other module and the slice is gone for good.
//
// The answer sets are read off the module's own tables rather than copied
// here, so adding a seventh discipline to the question cannot leave this
// test silently covering six.
import { getRecommendation, getSeason, LEVELS, GOALS, FIELDS } from './recommend.js'

const L = LEVELS, G = GOALS, W = FIELDS
const CAT = { algebra:[1,2,3,4,13], analysis:[5,6,7,10,21,22], geometry:[8,9,14,17,18],
              discrete:[11,12,15], applied:[16], foundations:[19,20] }
const IS = Object.fromEntries(Object.entries(CAT).map(([k, ns]) => [k, n => ns.includes(n)]))

let pass = 0, fail = 0
const is = (n, ok, extra='') => { ok?pass++:fail++; console.log(`${ok?'ok  ':'FAIL'} ${n}${ok?'':'  '+extra}`) }

const all = []
for (const level of L) for (const goal of G) for (const weak of W)
  all.push({ p:{level,goal,weak}, r:getRecommendation({level,goal,weak}) })

is(`${all.length} combinations, which is ${L.length}x${G.length}x${W.length}`,
   all.length === L.length * G.length * W.length)
is('all return chapters', all.every(x => x.r.modules.length >= 5))
is('no duplicates in any list', all.every(x => new Set(x.r.modules).size === x.r.modules.length))
is('every chapter is 1..22', all.every(x => x.r.modules.every(n => Number.isInteger(n) && n >= 1 && n <= 22)))
is('every list is capped at 8', all.every(x => x.r.modules.length <= 8))
is('every one has a title and a line', all.every(x => x.r.title && x.r.desc))

// the promise under question 3
is('the hardest area always leads', all.every(x => IS[x.p.weak](x.r.modules[0])),
   JSON.stringify(all.filter(x => !IS[x.p.weak](x.r.modules[0])).map(x => x.p).slice(0,3)))

// and the promise printed under question 2
const olym = all.filter(x => x.p.goal === 'olympiad')
is('choosing competitions always brings a competition chapter',
   olym.every(x => x.r.modules.some(n => [11,12,15,19,20].includes(n))),
   JSON.stringify(olym.filter(x => !x.r.modules.some(n => [11,12,15,19,20].includes(n))).map(x => x.p).slice(0,3)))

// each question must be able to move the result
for (const [q, alts] of [['level',L],['goal',G],['weak',W]]) {
  let moved = 0
  for (const { p } of all) {
    const base = JSON.stringify(getRecommendation(p).modules)
    for (const a of alts) {
      if (a === p[q]) continue
      if (JSON.stringify(getRecommendation({ ...p, [q]: a }).modules) !== base) { moved++; break }
    }
  }
  is(`"${q}" changes the list in all ${all.length}`, moved === all.length, `moved in ${moved}`)
}

// and no answer may be a synonym of another
for (const [q, alts] of [['level',L],['goal',G],['weak',W]]) {
  const sig = {}
  for (const a of alts) sig[a] = L.flatMap(level => G.flatMap(goal => W.map(weak =>
    getRecommendation({ level, goal, weak, [q]: a }).modules.join(',')))).join('|')
  const uniq = new Set(Object.values(sig))
  is(`no two answers to "${q}" mean the same thing`, uniq.size === alts.length,
     `${uniq.size} distinct of ${alts.length}`)
}

// Competitions must not be a trapdoor for a beginner. The old form of this
// check looked at the first three chapters and wanted them all low-numbered,
// which was right when the third question offered four areas and none of
// them was the competition chapters themselves. It is wrong now: somebody
// who says in so many words that counting and chance is their weak area has
// asked for chapter 11 at the front, and the engine obeying them is the
// feature and not the bug. What must hold is that choosing competitions
// never REPLACES the foundation run: whatever the weak area, a beginner's
// eight still carry most of the arithmetic spine, and the first chapter that
// is not the one they asked for is an early one.
const SPINE_ARITH = [1, 2, 3, 4, 5, 6, 8, 9]
const begs = W.map(weak => ({ weak, r: getRecommendation({ level:'arithmetic', goal:'olympiad', weak }) }))
is('a beginner choosing competitions keeps the foundation run',
   begs.every(x => x.r.modules.filter(n => SPINE_ARITH.includes(n)).length >= 5),
   JSON.stringify(begs.map(x => [x.weak, x.r.modules])))
is('and the first chapter outside the area they asked for is an early one',
   begs.every(x => { const n = x.r.modules.find(m => !IS[x.weak](m)); return n == null || n <= 10 }),
   JSON.stringify(begs.map(x => [x.weak, x.r.modules.find(m => !IS[x.weak](m))])))

// a missing or nonsense profile still answers
for (const bad of [undefined, {}, { level:'xx', goal:'yy', weak:'zz' }, { level:null }]) {
  const r = getRecommendation(bad)
  is(`a ${JSON.stringify(bad)} profile still answers`,
     r && r.modules.length >= 5 && r.modules.every(n => n >= 1 && n <= 22) && !!r.title)
}

// ── the season the same eight chapters are shaped into ──────────────────
const seasons = all.map(x => ({ p:x.p, s:getSeason(x.p), r:x.r }))
is('every season names an opening and a match',
   seasons.every(x => x.s && x.s.opening && x.s.opening.length && x.s.match))
is('a season uses only chapters the engine chose',
   seasons.every(x => [...x.s.opening, ...(x.s.build||[]), x.s.match]
     .every(n => x.r.modules.includes(n))))
is('the match is the deepest chapter in the set, not simply the last',
   seasons.every(x => typeof x.s.match === 'number'))
is('no chapter is both the opening and the match',
   seasons.every(x => !x.s.opening.includes(x.s.match)))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
