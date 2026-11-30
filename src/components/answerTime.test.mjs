// The clock and the verdict it produces, over every shape of record that can
// reach them. The arithmetic is small and every screen in the app now prints
// it, so it is worth more than a glance.
//
// Nothing here touches the real store beyond a localStorage stub: speedOf is
// pure and takes the entry it is handed, which is exactly why it was written
// that way.
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const { isTimeable, FLOOR_MS, CEILING_MS, sayMs, makeAnswerClock } = await import('./answerClock.js')
const { speedOf } = await import('./useSkillRating.js')

let pass = 0, fail = 0
const is = (n, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : '  ' + extra}`) }

// ── what counts as a time ───────────────────────────────────────────────────
is('a clean answer in range is a time', isTimeable({ correct: true, hint: false, ms: 4000 }))
is('a wrong answer is never a time', !isTimeable({ correct: false, hint: false, ms: 4000 }))
is('a hinted answer is never a time', !isTimeable({ correct: true, hint: true, ms: 4000 }))
is('below the floor is thrown away', !isTimeable({ correct: true, hint: false, ms: FLOOR_MS - 1 }))
is('the floor itself is kept', isTimeable({ correct: true, hint: false, ms: FLOOR_MS }))
is('above the ceiling is thrown away', !isTimeable({ correct: true, hint: false, ms: CEILING_MS + 1 }))
is('the ceiling itself is kept', isTimeable({ correct: true, hint: false, ms: CEILING_MS }))
// JSON.stringify turns NaN and Infinity both into "null", so the names here
// are written out rather than derived: three lines reading "null is not a
// duration" is a test report that cannot be acted on.
for (const [name, bad] of [['undefined', undefined], ['null', null], ['NaN', NaN],
                           ['Infinity', Infinity], ['a negative', -5],
                           ['a string', '4000'], ['an object', {}]])
  is(`${name} is not a duration`, !isTimeable({ correct: true, hint: false, ms: bad }))

// ── the verdict ─────────────────────────────────────────────────────────────
const sk = (times, bestMs) => ({ times, bestMs: bestMs ?? (times.length ? Math.min(...times) : null) })

is('no record at all says nothing', speedOf(null).state === 'none')
is('an empty record says nothing', speedOf(sk([])).state === 'none')
is('a record with times but no best says nothing',
   speedOf({ times: [3000], bestMs: null }).state === 'none')
is('one reading is early', speedOf(sk([3000])).state === 'early')
is('three readings are still early', speedOf(sk([3000, 3100, 3200])).state === 'early')
is('four consistent readings are owned', speedOf(sk([3000, 3100, 3200, 3300])).state === 'owned',
   JSON.stringify(speedOf(sk([3000, 3100, 3200, 3300]))))
is('four readings well off the best are uneven',
   speedOf(sk([2000, 9000, 9500, 10000])).state === 'uneven',
   JSON.stringify(speedOf(sk([2000, 9000, 9500, 10000]))))

// the boundary itself, stated rather than implied: median exactly 1.4x the
// best is owned, a hair over is not.
is('exactly at the door is owned', speedOf(sk([1000, 1400, 1400, 1400])).state === 'owned')
is('a hair past the door is uneven', speedOf(sk([1000, 1410, 1410, 1410])).state === 'uneven')

// the median, not the mean: one long answer must not decide the verdict
const withOutlier = speedOf(sk([2000, 2100, 2200, 2300, 60000]))
is('one very long answer does not swing the verdict', withOutlier.state === 'owned',
   JSON.stringify(withOutlier))
is('and the median is a real middle', withOutlier.median === 2200, String(withOutlier.median))
is('an even count averages the two middles',
   speedOf(sk([1000, 2000, 3000, 4000])).median === 2500,
   String(speedOf(sk([1000, 2000, 3000, 4000])).median))

// a reader who is consistently unhurried is OWNED, not slow. There is no
// absolute standard in this project and this is the test that says so.
is('consistently unhurried is owned, never slow',
   speedOf(sk([40000, 41000, 42000, 43000])).state === 'owned')

// ── saying it ───────────────────────────────────────────────────────────────
is('under ten seconds carries a decimal', sayMs(6420) === '6.4s', sayMs(6420))
is('ten and over is whole seconds', sayMs(10400) === '10s', sayMs(10400))
is('and past a minute it says minutes', sayMs(94000) === '1m 34s', sayMs(94000))
is('a round minute drops the seconds', sayMs(120000) === '2m', sayMs(120000))
is('nothing is said about nothing', sayMs(0) === null && sayMs(null) === null && sayMs(NaN) === null)

// ── the stopwatch itself ────────────────────────────────────────────────────
// A fake document, so the hidden-tab rule can be tested without a browser.
function fakeDoc() {
  const listeners = []
  return {
    visibilityState: 'visible',
    addEventListener: (_, f) => listeners.push(f),
    removeEventListener: (_, f) => { const i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1) },
    hide() { this.visibilityState = 'hidden'; listeners.forEach(f => f()) },
    show() { this.visibilityState = 'visible'; listeners.forEach(f => f()) },
    get count() { return listeners.length },
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

{
  const d = fakeDoc()
  const c = makeAnswerClock(d).start()
  await sleep(120)
  const visible = c.read()
  is('it counts the time the page was visible', visible >= 90 && visible <= 400, String(visible))
  d.hide()
  const atHide = c.read()
  await sleep(200)
  const afterHidden = c.read()
  is('and none of the time it was hidden',
     Math.abs(afterHidden - atHide) <= 15, `${atHide} then ${afterHidden}`)
  d.show()
  await sleep(100)
  const resumed = c.read()
  is('it picks up again when the page comes back', resumed >= afterHidden + 70,
     `${afterHidden} then ${resumed}`)
  const stopped = c.stop()
  await sleep(100)
  is('stop means stopped', Math.abs(c.read() - stopped) <= 2)
  is('a listener is attached while it runs', d.count === 1)
  c.detach()
  is('and taken off when the question goes', d.count === 0)
}

{
  // Starting while the page is ALREADY hidden, which happens to a reader who
  // opens a chapter in a background tab and comes to it later. The question
  // was on screen for none of that.
  const d = fakeDoc()
  d.visibilityState = 'hidden'
  const c = makeAnswerClock(d).start()
  await sleep(120)
  is('a question that landed in a background tab has no time yet', c.read() === 0, String(c.read()))
  d.show()
  await sleep(120)
  is('and starts counting when the reader actually arrives', c.read() >= 90, String(c.read()))
  c.detach()
}

{
  const c = makeAnswerClock(null).start()
  await sleep(60)
  is('with no document at all it still measures', c.read() >= 40, String(c.read()))
  c.detach()
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
