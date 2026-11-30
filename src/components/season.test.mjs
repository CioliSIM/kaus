// The season read back out of the record. Every one of these decides a
// sentence on the home page, and the state of play in particular: a strip
// that says a reader is ready for their fixture when they are not, or that
// the season is over when it is not, is worse than no strip.
const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)) },
  removeItem: k => { store.delete(k) },
  clear: () => store.clear(),
}
const { seasonState, chapterState } = await import('./seasonRead.js')
const { getSeason } = await import('./recommend.js')

let pass = 0, fail = 0
const is = (n, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : '  ' + extra}`) }

const PROFILE = { level: 'algebra', goal: 'understand', weak: 'geometry' }

// The two keys the reading is derived from, and nothing else is ever written.
function seed({ modules = {}, matches = [] } = {}) {
  store.clear()
  store.set('mathtutor_progress_v1', JSON.stringify({ onboardingDone: true, modules }))
  if (matches.length) store.set('kaus_matches_v1', JSON.stringify(matches))
}
const trained = { visited: true, learnCompleted: true, practiceAttempts: 1,
                  practiceScore: 12, practiceTotalQ: 16 }
const started = { visited: true }
const readOnly = { visited: true, learnCompleted: true }
const match = n => ({ n, score: 7, total: 10, ms: 200000, at: new Date().toISOString() })

// ── nothing to draw ─────────────────────────────────────────────────────────
seed()
is('no profile, no season', seasonState(null) === null)
is('an empty profile, no season', seasonState({}) === null)
is('a profile with no level, no season', seasonState({ goal: 'exam' }) === null)
is('a nonsense profile still does not throw',
   (() => { try { return seasonState({ level: 'xx', goal: 'yy', weak: 'zz' }) !== undefined } catch { return false } })())

// ── a chapter's four states ─────────────────────────────────────────────────
seed({ modules: { 1: {}, 2: started, 3: readOnly, 4: trained, 5: trained },
       matches: [match(5)] })
is('a chapter never opened is waiting', chapterState(1) === 'waiting', chapterState(1))
is('one only visited is open', chapterState(2) === 'open', chapterState(2))
is('read but never run is still only open', chapterState(3) === 'open', chapterState(3))
is('read and run is trained', chapterState(4) === 'trained', chapterState(4))
is('and a fixture played is played', chapterState(5) === 'played', chapterState(5))
is('a chapter with no record at all is waiting', chapterState(22) === 'waiting')

// ── the shape of the strip ──────────────────────────────────────────────────
seed()
const s0 = seasonState(PROFILE)
const raw = getSeason(PROFILE)
is('a season is produced for a real profile', !!s0)
is('it carries every chapter the engine chose',
   s0.chapters.length === raw.modules.length, `${s0.chapters.length} vs ${raw.modules.length}`)
is('and no others',
   s0.chapters.every(c => raw.modules.includes(c.n)))
is('every chapter has a name and a block',
   s0.chapters.every(c => c.name && ['opening', 'build', 'match'].includes(c.block)),
   JSON.stringify(s0.chapters.map(c => [c.n, c.block])))
// THE MATCH IS LAST. The engine pulls the weakest area to the front, so the
// chapter it names as the match can sit anywhere in `modules`, and a strip
// reading opening, match, build is three words in the wrong order.
is('the chapter being trained toward is last in the row',
   s0.chapters[s0.chapters.length - 1].block === 'match',
   JSON.stringify(s0.chapters.map(c => c.block)))
is('and there is exactly one of it',
   s0.chapters.filter(c => c.block === 'match').length === 1)
is('with nothing done, nothing is counted', s0.trained === 0)
is('and the next one is the first of the row', s0.next && s0.next.n === s0.chapters[0].n,
   JSON.stringify(s0.next))
is('a fresh season is neither ready nor complete', !s0.readyForMatch && !s0.complete)

// ── walking through it ──────────────────────────────────────────────────────
// Everything before the match trained, the match not played: the week before
// the game, which is the one state the strip leads with.
{
  const all = seasonState(PROFILE)
  const before = all.chapters.filter(c => c.block !== 'match')
  const mods = {}
  for (const c of before) mods[c.n] = trained
  seed({ modules: mods })
  const s = seasonState(PROFILE)
  is('everything trained but unplayed is ready for the fixture', s.readyForMatch,
     JSON.stringify({ trained: s.trained, total: s.total, played: s.matchPlayed }))
  is('and is NOT complete', !s.complete)
  is('the count does not include the unplayed fixture',
     s.trained === before.length, `${s.trained} of ${s.total}`)
  is('and next points at the chapter being trained toward',
     s.next && s.next.block === 'match', JSON.stringify(s.next))

  // READING THE MATCH CHAPTER IS NOT PLAYING ITS FIXTURE. A reader can train
  // the last chapter and still have the fixture ahead of them, and the strip
  // has to keep saying so.
  seed({ modules: { ...mods, [all.match.n]: trained } })
  const s2 = seasonState(PROFILE)
  is('training the last chapter does not finish the season', !s2.complete,
     JSON.stringify({ trained: s2.trained, total: s2.total, played: s2.matchPlayed }))
  is('it is still ready for the fixture', s2.readyForMatch)

  // And now the fixture.
  seed({ modules: { ...mods, [all.match.n]: trained }, matches: [match(all.match.n)] })
  const s3 = seasonState(PROFILE)
  is('the fixture played finishes the season', s3.complete,
     JSON.stringify({ trained: s3.trained, total: s3.total, played: s3.matchPlayed }))
  is('and the whole row is counted', s3.trained === s3.total, `${s3.trained} of ${s3.total}`)
  is('nothing is next any more', s3.next === null, JSON.stringify(s3.next))
  is('and the best there is reported', s3.matchBest && s3.matchBest.score === 7,
     JSON.stringify(s3.matchBest))

  // A fixture in a chapter the season does not contain changes nothing.
  const outside = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]
    .find(n => !all.chapters.some(c => c.n === n))
  seed({ modules: mods, matches: [match(outside)] })
  const s4 = seasonState(PROFILE)
  is('a fixture outside the season does not finish it', !s4.complete,
     `played ${outside}, season ${JSON.stringify(all.chapters.map(c => c.n))}`)
}

// ── the middle of it ────────────────────────────────────────────────────────
{
  const all = seasonState(PROFILE)
  const first = all.chapters[0], second = all.chapters[1]
  seed({ modules: { [first.n]: trained, [second.n]: started } })
  const s = seasonState(PROFILE)
  is('one behind you is counted as one', s.trained === 1, String(s.trained))
  is('and the one you are inside is next', s.next && s.next.n === second.n,
     JSON.stringify(s.next))
  is('and it is reported as started, not as waiting', s.next.state === 'open', s.next.state)
  is('a season in the middle is neither ready nor complete', !s.readyForMatch && !s.complete)
}

// ── every profile produces a legible season ─────────────────────────────────
// 96 combinations through the same reading, with a half-finished record, so
// that no combination can produce a strip with no next step and no end.
{
  const { LEVELS, GOALS, FIELDS } = await import('./recommend.js')
  let bad = 0
  for (const level of LEVELS) for (const goal of GOALS) for (const weak of FIELDS) {
    const p = { level, goal, weak }
    const s0 = seasonState(p)
    if (!s0) { bad++; console.log('   no season for', JSON.stringify(p)); continue }
    const mods = {}
    mods[s0.chapters[0].n] = trained
    seed({ modules: mods })
    const s = seasonState(p)
    const ok = s && s.chapters.length >= 5 && s.total === s.chapters.length
      && s.chapters[s.chapters.length - 1].block === 'match'
      && s.chapters.filter(c => c.block === 'match').length === 1
      && s.next != null && !s.complete
      && new Set(s.chapters.map(c => c.n)).size === s.chapters.length
    if (!ok) { bad++; console.log('   ' + JSON.stringify(p), JSON.stringify(s && {
      total: s.total, blocks: s.chapters.map(c => c.block), next: s.next }).slice(0, 180)) }
  }
  is('all 96 profiles give a season with a next step and an end', bad === 0, `${bad} bad`)
}

// ── a corrupt record cannot take the strip down ─────────────────────────────
store.clear()
store.set('mathtutor_progress_v1', 'not json at all')
store.set('kaus_matches_v1', '{"not":"an array"}')
is('a corrupt record still produces a season',
   (() => { try { const s = seasonState(PROFILE); return !!s && s.trained === 0 } catch (e) { return 'threw: ' + e.message } })() === true)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
