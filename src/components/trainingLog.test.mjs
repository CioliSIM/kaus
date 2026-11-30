// The diary: what it counts, what it refuses, and the two readings that end
// up on a card about somebody's week.
const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)) },
  removeItem: k => { store.delete(k) },
}
const L = await import('./trainingLog.js')

let pass = 0, fail = 0
const is = (n, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : '  ' + extra}`) }
const reset = () => store.clear()
const KEY = 'kaus_log_v1'
const raw = () => JSON.parse(store.get(KEY) || '{"days":{}}').days
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return L.dayKey(d) }

// ── the day key ─────────────────────────────────────────────────────────────
is('today has a key', /^\d{4}-\d{2}-\d{2}$/.test(L.dayKey()))
is('a date gets its own key', L.dayKey('2026-03-04T23:30:00') === '2026-03-04')
is('and nonsense gets none', L.dayKey('whenever') === null)
// THE READER'S OWN DAY, NOT UTC. Somebody training at eleven at night should
// see that work on the day they did it, so the key is built from local parts.
{
  const d = new Date(2026, 2, 4, 23, 30)
  is('a local late evening stays on its own day', L.dayKey(d) === '2026-03-04', L.dayKey(d))
}

// ── counting ────────────────────────────────────────────────────────────────
reset()
is('an empty diary has an empty day',
   JSON.stringify(L.dayTotals()) === JSON.stringify({ min:0, slides:0, reps:0, first:0, qs:0, fix:0 }))
L.noteRep({ firstTry: true }); L.noteRep({ firstTry: false }); L.noteRep()
is('reps are counted', L.dayTotals().reps === 3, String(L.dayTotals().reps))
is('and first-time ones apart', L.dayTotals().first === 1, String(L.dayTotals().first))
L.noteSlide(); L.noteSlide(4)
is('slides are counted', L.dayTotals().slides === 5)
L.noteAnswers(); L.noteAnswers(15)
is('questions are counted', L.dayTotals().qs === 16)
L.noteFixture()
is('fixtures are counted', L.dayTotals().fix === 1)

// ── minutes, which are the easiest thing to get wrong ───────────────────────
reset()
L.noteTime(30000)
is('half a minute is not yet a minute', L.dayTotals().min === 0, String(L.dayTotals().min))
L.noteTime(40000)
is('and the remainder is carried, not thrown away', L.dayTotals().min === 1, String(L.dayTotals().min))
// 10s are still carried from above, so 5m59s banks six and leaves 9s waiting.
L.noteTime(5 * 60000 + 59000)
is('whole minutes bank and the rest waits', L.dayTotals().min === 7, String(L.dayTotals().min))
for (const bad of [0, -5, NaN, Infinity, '600000', null, undefined]) L.noteTime(bad)
is('nonsense is never a minute', L.dayTotals().min === 7, String(L.dayTotals().min))
// And the 9s that are left are not lost: they bank with the next 51.
L.noteTime(51000)
is('the carry survives to the next reading', L.dayTotals().min === 8, String(L.dayTotals().min))

// ── nothing is trusted off disk ─────────────────────────────────────────────
reset()
store.set(KEY, JSON.stringify({ days: {
  [day(0)]: { min: 10, slides: 4, reps: 6, first: 3, qs: 8, fix: 1 },
  [day(1)]: { min: -4, slides: 2.6, reps: 'lots', first: null, qs: 3 },
  'not-a-date': { min: 999 },
  [day(2)]: 'nonsense',
}}))
const d0 = L.dayTotals(day(0)), d1 = L.dayTotals(day(1))
is('a good day comes back whole', d0.min === 10 && d0.fix === 1)
is('a negative is dropped', d1.min === 0, String(d1.min))
is('a fraction is rounded', d1.slides === 3, String(d1.slides))
is('a string count is dropped', d1.reps === 0, String(d1.reps))
is('and the good fields of a bad row survive', d1.qs === 3, String(d1.qs))
is('a key that is not a date is not a day',
   !Object.keys(raw()).includes('not-a-date') || L.dayTotals('not-a-date').min === 0)
is('a row that is not an object is skipped', L.dayTotals(day(2)).min === 0)
reset()
store.set(KEY, 'not json at all')
is('a corrupt diary reads as empty', L.dayTotals().reps === 0)
L.noteRep({})
is('and writing over it works', L.dayTotals().reps === 1)

// ── the week ────────────────────────────────────────────────────────────────
reset()
store.set(KEY, JSON.stringify({ days: {
  [day(0)]: { min: 12, slides: 3, reps: 5, first: 4, qs: 0, fix: 0 },
  [day(2)]: { min: 20, slides: 9, reps: 11, first: 7, qs: 16, fix: 1 },
  [day(6)]: { min: 5, slides: 0, reps: 0, first: 0, qs: 6, fix: 0 },
  [day(30)]: { min: 99, slides: 99, reps: 99, first: 99, qs: 99, fix: 9 },
}}))
const rows = L.lastDays(7)
is('a week is seven days, rest days included', rows.length === 7)
is('and they run oldest first', rows[0].key === day(6) && rows[6].key === day(0),
   `${rows[0].key} .. ${rows[6].key}`)
const t = L.totals(rows)
is('the week totals only the week', t.min === 37 && t.qs === 22 && t.fix === 1,
   JSON.stringify(t))
is('a day outside it is not counted', t.slides === 12, String(t.slides))
is('sessions are days with work in them', L.sessionsIn(rows) === 3, String(L.sessionsIn(rows)))
is('an empty week has no sessions', L.sessionsIn(L.lastDays(7).map(r => ({ key: r.key }))) === 0)

// ── the week before it ──────────────────────────────────────────────────────
// Seven days, the seven before the last seven, with no overlap in either
// direction: an off-by-one here would count a day twice and make every week
// look busier than it was.
reset()
{
  const mk = n => ({ min: 1, slides: 0, reps: 0, first: 0, qs: 0, fix: 0, _n: n })
  const days = {}
  for (let i = 0; i < 20; i++) days[day(i)] = mk(i)
  store.set(KEY, JSON.stringify({ days }))
  const now = L.lastDays(7), before = L.weekBefore(7)
  is('the week before is seven days too', before.length === 7, String(before.length))
  is('and it runs oldest first', before[0].key === day(13) && before[6].key === day(7),
     `${before[0].key} .. ${before[6].key}`)
  const overlap = before.filter(b => now.some(n => n.key === b.key))
  is('and it does not overlap this week', overlap.length === 0,
     JSON.stringify(overlap.map(o => o.key)))
  is('and a day counted in one is not counted in the other',
     L.totals(now).min === 7 && L.totals(before).min === 7,
     `${L.totals(now).min} / ${L.totals(before).min}`)
}
reset()
is('an empty diary has an empty week before it', L.totals(L.weekBefore(7)).min === 0)

// ── the streak, derived rather than incremented ─────────────────────────────
reset()
is('no diary, no streak', L.streakFrom() === 0)
const mk = ds => { const o = {}; for (const n of ds) o[day(n)] = { min: 1, slides:0, reps:0, first:0, qs:0, fix:0 }; return o }
is('today alone is one', L.streakFrom(mk([0])) === 1)
is('three days running is three', L.streakFrom(mk([0,1,2])) === 3)
// A STREAK THAT RESETS AT MIDNIGHT IS A COUNTER PUNISHING SOMEBODY FOR BEING
// ASLEEP. Today being empty does not break a run that is otherwise unbroken.
is('today not done yet does not break it', L.streakFrom(mk([1,2,3])) === 3,
   String(L.streakFrom(mk([1,2,3]))))
is('a gap does break it', L.streakFrom(mk([0,1,3,4])) === 2, String(L.streakFrom(mk([0,1,3,4]))))
is('only yesterday is one', L.streakFrom(mk([1])) === 1)
is('a week ago alone is nothing', L.streakFrom(mk([7])) === 0, String(L.streakFrom(mk([7]))))

// ── the cap ─────────────────────────────────────────────────────────────────
reset()
{
  const days = {}
  for (let i = 0; i < 300; i++) days[day(i)] = { min: 1, slides:0, reps:0, first:0, qs:0, fix:0 }
  store.set(KEY, JSON.stringify({ days }))
  L.noteRep({})            // any write trims
  const kept = Object.keys(raw())
  is('the diary is capped', kept.length <= 120, String(kept.length))
  is('and the cap keeps the NEWEST days', kept.includes(day(0)) && !kept.includes(day(299)))
}

// ── how long a session usually runs ─────────────────────────────────────────
// The median and not the mean: one tab left open all afternoon must not
// become "your sessions usually run two hours".
reset()
is('nothing is claimed with no days at all', L.usualSession() === null)
{
  const days = {}
  for (const [i, m] of [[0, 20], [1, 24]]) days[day(i)] = { min: m, slides:0, reps:0, first:0, qs:0, fix:0 }
  store.set(KEY, JSON.stringify({ days }))
  is('nor with two', L.usualSession() === null, String(L.usualSession()))
  days[day(2)] = { min: 22, slides:0, reps:0, first:0, qs:0, fix:0 }
  store.set(KEY, JSON.stringify({ days }))
  is('three days is a usual', L.usualSession() === 22, String(L.usualSession()))
  days[day(3)] = { min: 400, slides:0, reps:0, first:0, qs:0, fix:0 }
  store.set(KEY, JSON.stringify({ days }))
  is('and one afternoon left open does not drag it',
     L.usualSession() <= 30, String(L.usualSession()))
  days[day(40)] = { min: 2, slides:0, reps:0, first:0, qs:0, fix:0 }
  store.set(KEY, JSON.stringify({ days }))
  is('a day outside the window is not in it', L.usualSession() >= 20, String(L.usualSession()))
  // A day with work but no banked minute is not a session with a length.
  reset()
  const only = {}
  for (const i of [0, 1, 2]) only[day(i)] = { min: 0, slides: 4, reps: 3, first: 2, qs: 6, fix: 0 }
  store.set(KEY, JSON.stringify({ days: only }))
  is('days with work but no minutes make no usual', L.usualSession() === null,
     String(L.usualSession()))
}

// ── saying it ───────────────────────────────────────────────────────────────
is('nothing is said about no minutes', L.sayMinutes(0) === null && L.sayMinutes(null) === null)
is('under an hour is minutes', L.sayMinutes(42) === '42 min', L.sayMinutes(42))
is('an hour is an hour', L.sayMinutes(60) === '1h', L.sayMinutes(60))
is('and over it carries the rest', L.sayMinutes(97) === '1h 37', L.sayMinutes(97))
// "1h 6" reads as a typo where "1h 06" reads as a time.
is('and a single minute past the hour is padded', L.sayMinutes(66) === '1h 06', L.sayMinutes(66))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
