// The match record: what is kept, what is refused, and the arithmetic of
// being picked. Every one of these decides something a reader sees, and two
// of them (the validator and the best-of rule) decide what sits at the top of
// a list for years.
//
// A localStorage stub with real behaviour, because the whole module is about
// reading and writing one key and a getter that always returns null would
// test nothing.
const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)) },
  removeItem: k => { store.delete(k) },
  clear: () => store.clear(),
}
const M = await import('./matches.js')

let pass = 0, fail = 0
const is = (n, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : '  ' + extra}`) }
const reset = () => store.clear()

// ── what gets kept ──────────────────────────────────────────────────────────
reset()
is('an empty record has no matches', M.allMatches().length === 0)
is('and nothing to report for a chapter',
   M.lastMatchFor(1) === null && M.bestMatchFor(1) === null && M.lastMatch() === null)

const saved = M.saveMatch({ n: 1, score: 7, total: 10, ms: 240000 })
is('a match is kept', !!saved && M.allMatches().length === 1)
is('and comes back for its own chapter', M.lastMatchFor(1)?.score === 7)
is('and not for another one', M.lastMatchFor(2) === null)
is('it carries a date', typeof saved.at === 'string' && !Number.isNaN(Date.parse(saved.at)))

// ── what gets refused ───────────────────────────────────────────────────────
reset()
const bad = [
  ['a score above its total', { n: 1, score: 11, total: 10 }],
  ['a negative score', { n: 1, score: -1, total: 10 }],
  ['no total', { n: 1, score: 0, total: 0 }],
  ['a chapter that does not exist', { n: 23, score: 1, total: 10 }],
  ['chapter zero', { n: 0, score: 1, total: 10 }],
  ['a fractional score', { n: 1, score: 1.5, total: 10 }],
  ['a missing chapter', { score: 1, total: 10 }],
]
for (const [name, rec] of bad) {
  const before = M.allMatches().length
  const out = M.saveMatch(rec)
  is(`${name} is refused`, out === null && M.allMatches().length === before,
     JSON.stringify(out))
}
// A duration that is nonsense is dropped WITHOUT losing the match: the
// scoreline is the result and the clock is beside it.
reset()
const noClock = M.saveMatch({ n: 3, score: 5, total: 10, ms: -4 })
is('a nonsense duration costs the clock and not the match',
   !!noClock && noClock.score === 5 && noClock.ms === null, JSON.stringify(noClock))

// And a record hand-edited in storage cannot poison a reading.
reset()
localStorage.setItem('kaus_matches_v1', JSON.stringify([
  { n: 1, score: 9, total: 10, at: new Date().toISOString() },     // fine
  { n: 1, score: 99, total: 10, at: new Date().toISOString() },    // impossible
  { n: 1, score: 5, total: 10, at: 'not a date' },                 // undated
  'nonsense', null, 42,
]))
is('a corrupt store yields only the entries that make sense',
   M.matchesFor(1).length === 1 && M.bestMatchFor(1).score === 9,
   JSON.stringify(M.matchesFor(1)))

// ── the best of them ────────────────────────────────────────────────────────
reset()
const day = n => new Date(Date.now() - n * 86400000).toISOString()
localStorage.setItem('kaus_matches_v1', JSON.stringify([
  { n: 4, score: 6, total: 10, ms: 100000, at: day(9) },
  { n: 4, score: 8, total: 10, ms: 300000, at: day(5) },
  { n: 4, score: 8, total: 10, ms: 200000, at: day(2) },
  { n: 4, score: 7, total: 10, ms: 50000,  at: day(1) },
]))
is('the best is the highest score', M.bestMatchFor(4).score === 8)
is('and the clock only breaks a tie', M.bestMatchFor(4).ms === 200000,
   String(M.bestMatchFor(4).ms))
is('a quicker worse match is never the best', M.bestMatchFor(4).score !== 7)
is('the last one is the most recent', M.lastMatchFor(4).score === 7)
is('and lastMatch spans every chapter', M.lastMatch().n === 4)

reset()
localStorage.setItem('kaus_matches_v1', JSON.stringify([
  { n: 2, score: 5, total: 10, at: day(10) },
  { n: 7, score: 5, total: 10, at: day(1) },
]))
is('the most recent across chapters wins lastMatch', M.lastMatch().n === 7)

// ── the list cannot grow for ever ───────────────────────────────────────────
reset()
for (let i = 0; i < 60; i++) M.saveMatch({ n: 1, score: i % 11, total: 10 })
is('the stored list is capped', M.allMatches().length <= 40, String(M.allMatches().length))
is('and the cap keeps the NEWEST, not the oldest',
   M.lastMatchFor(1).score === 59 % 11, String(M.lastMatchFor(1).score))

// ── being picked ────────────────────────────────────────────────────────────
// answersNeeded scales with the chapter and is capped, so a nine-skill
// chapter is not four times the wait of a two-skill one.
const needs = []
for (let n = 1; n <= 22; n++) needs.push(M.answersNeeded(n))
is('every chapter has a reachable bar',
   needs.every(v => v >= M.PER_SKILL && v <= M.MAX_TRAINED_ANSWERS), JSON.stringify(needs))
is('a bigger chapter asks for more, up to the cap',
   Math.max(...needs) <= M.MAX_TRAINED_ANSWERS && Math.min(...needs) >= 4)

// readinessFor takes the skills it is handed, so the gate can be tested
// without a record. getModuleStats reads localStorage, which the stub above
// answers for, so practiceAttempts is zero and the first condition fails.
reset()
const noSkills = M.readinessFor(1, {})
is('nobody is put on with no record at all', !noSkills.ready)
is('and the reason given is the run, not the count',
   noSkills.ranOne === false && noSkills.answers === 0)

// A record with plenty of answers but no finished run is still not ready:
// the two conditions are AND, which is the rule that keeps a reader from
// walking into a match having never met the chapter with the coach beside
// them.
const manyAnswers = {}
try {
  const { SKILL_CHAPTER } = await import('./skillChapters.js')
  for (const id of Object.keys(SKILL_CHAPTER)) {
    if (SKILL_CHAPTER[id] === 1) manyAnswers[id] = { attempts: 50 }
  }
} catch { /* reported below */ }
is('the skill table was readable', Object.keys(manyAnswers).length > 0,
   'no skills found for chapter 1')
const plenty = M.readinessFor(1, manyAnswers)
is('plenty of answers and no finished run is not ready', !plenty.ready)
is('but the answers are counted', plenty.answers >= M.answersNeeded(1),
   String(plenty.answers))

// With a finished run written where useProgress keeps it, the door opens.
localStorage.setItem('mathtutor_progress_v1', JSON.stringify({
  modules: { 1: { practiceAttempts: 1, practiceScore: 9, practiceTotalQ: 16 } },
}))
const ready = M.readinessFor(1, manyAnswers)
is('a finished run plus enough answers opens the door', ready.ready,
   JSON.stringify(ready))
// And answers in ANOTHER chapter do not open this one's door.
const elsewhere = {}
try {
  const { SKILL_CHAPTER } = await import('./skillChapters.js')
  for (const id of Object.keys(SKILL_CHAPTER)) {
    if (SKILL_CHAPTER[id] === 5) elsewhere[id] = { attempts: 50 }
  }
} catch {}
is('answers in another chapter do not count here',
   !M.readinessFor(1, elsewhere).ready, JSON.stringify(M.readinessFor(1, elsewhere)))

// ── the words ───────────────────────────────────────────────────────────────
is('a scoreline is a scoreline', M.sayScore({ score: 7, total: 10 }) === '7 of 10')
is('nothing is said about no match', M.sayScore(null) === null && M.sayHow(null) === null)
const hows = [10, 9, 8, 7, 6, 5, 4, 3, 0].map(sc => M.sayHow({ score: sc, total: 10 }))
is('every result has a word for it', hows.every(h => typeof h === 'string' && h.length > 0),
   JSON.stringify(hows))
is('and not one of them passes or fails it',
   hows.every(h => !/pass|fail|%|percent/i.test(h)), JSON.stringify(hows))
is('a perfect one is its own word', M.sayHow({ score: 10, total: 10 }) !== M.sayHow({ score: 9, total: 10 }))

is('today is today', M.sayWhen(new Date().toISOString()) === 'today')
is('yesterday is yesterday', M.sayWhen(day(1)) === 'yesterday')
is('a week is counted in days', M.sayWhen(day(5)) === '5 days ago')
is('a month is counted in weeks', /weeks ago$/.test(M.sayWhen(day(30))), M.sayWhen(day(30)))
is('a year is counted in months', /months ago$/.test(M.sayWhen(day(300))), M.sayWhen(day(300)))
is('and a nonsense date says nothing', M.sayWhen('whenever') === null)

// ── THE EXPECTED SCORELINE, AND THE MARGIN ──────────────────────────────────
// The number that turns a scoreline into a result, so the rules about what it
// may be are worth holding down.
reset()
const withExp = M.saveMatch({ n: 1, score: 7, total: 10, exp: 5.37 })
is('an expectation is kept', withExp && withExp.exp === 5.4, JSON.stringify(withExp))
is('and rounded to the one decimal it has', withExp.exp === 5.4)

reset()
for (const [name, exp, want] of [
  ['no expectation at all', null, null],
  ['an impossible negative', -1, null],
]) {
  const r = M.saveMatch({ n: 2, score: 5, total: 10, exp })
  is(`${name} costs the expectation and not the match`,
     !!r && r.score === 5 && r.exp === want, JSON.stringify(r))
}
reset()
const over = M.saveMatch({ n: 2, score: 5, total: 10, exp: 99 })
is('an expectation above the number of questions is clamped',
   over && over.exp === 10, JSON.stringify(over))

// And a hand-edited store cannot smuggle one in.
reset()
localStorage.setItem('kaus_matches_v1', JSON.stringify([
  { n: 3, score: 5, total: 10, exp: 4, at: new Date().toISOString() },
  { n: 3, score: 5, total: 10, exp: 40, at: new Date().toISOString() },
  { n: 3, score: 5, total: 10, exp: -2, at: new Date().toISOString() },
]))
is('an impossible expectation off disk is refused with its match',
   M.matchesFor(3).length === 1 && M.matchesFor(3)[0].exp === 4,
   JSON.stringify(M.matchesFor(3)))

// The margin, which is the only reading of an afternoon that means the same
// thing to a beginner and to somebody three months in.
const margin = (score, exp) => M.sayMargin({ score, exp, total: 10 })
is('nothing is said without an expectation', M.sayMargin({ score: 7, total: 10 }) === null)
is('and nothing about no match', M.sayMargin(null) === null)
is('above the odds is said', /above/i.test(margin(9, 5)), margin(9, 5))
is('more than the odds is said', /more/i.test(margin(7, 5.5)), margin(7, 5.5))
is('about the odds is said', /about/i.test(margin(5, 5.2)), margin(5, 5.2))
is('under the odds is said', /^under/i.test(margin(4, 5.6)), margin(4, 5.6))
is('well under is said', /well under/i.test(margin(2, 7)), margin(2, 7))
// THE MARGIN AND NOT THE SCORE. This is the whole claim of the feature and
// the one assertion that would catch somebody rewriting it as a percentage.
is('a low score against low odds beats a high one against high odds',
   /above|more/i.test(margin(4, 1.5)) && /about|under/i.test(margin(8, 8.2)),
   `${margin(4, 1.5)} | ${margin(8, 8.2)}`)
is('and every margin has a sentence',
   [0,1,2,3,4,5,6,7,8,9,10].every(sc => typeof margin(sc, 5) === 'string'))
is('not one of them passes or fails it',
   [0,2,5,8,10].every(sc => !/pass|fail|%|percent|well done|bad/i.test(margin(sc, 5))))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
