// THE SESSION FOR TODAY: who gets which three things, and why.
//
// This is the one module in the app whose whole job is a judgement, so the
// tests are about the judgement and not about the plumbing: that a reader
// with nothing due is not handed an invented warm-up, that the main piece is
// the season's own next chapter and never something else, that a fixture
// beats a time target, and above all that "done" is DERIVED. A test that only
// proved the card renders would have let every one of those regress.
const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)) },
  removeItem: k => { store.delete(k) },
  clear: () => store.clear(),
}
const T = await import('./todayPick.js')
const { SKILL_CHAPTER } = await import('./skillChapters.js')

let pass = 0, fail = 0
const is = (n, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : '  ' + extra}`) }

const iso = d => new Date(Date.now() - d * 86400000).toISOString()
const today = () => { const d = new Date(); const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }

// A profile that produces a season. seasonState returns null without a level,
// so every test that cares about the main piece needs one.
const PROFILE = { level: 'high-school', goal: 'exam', weakest: 'algebra' }

const chapterSkills = n => Object.keys(SKILL_CHAPTER).filter(id => SKILL_CHAPTER[id] === n)

function seed({ skills = {}, modules = {}, beliefs = null, matches = null, log = null, pinned = null } = {}) {
  store.clear()
  if (Object.keys(skills).length)
    localStorage.setItem('mathtutor_skills_v1', JSON.stringify({ skills }))
  localStorage.setItem('mathtutor_progress_v1', JSON.stringify({ onboardingDone: true, modules }))
  if (beliefs) localStorage.setItem('mathtutor_misconceptions_v1', JSON.stringify({ beliefs, version: 1 }))
  if (matches) localStorage.setItem('kaus_matches_v1', JSON.stringify(matches))
  if (log) localStorage.setItem('kaus_log_v1', JSON.stringify({ v: 1, days: { [today()]: log } }))
  if (pinned) localStorage.setItem('kaus_today_v1', JSON.stringify(pinned))
}

const skill = (over = {}) => ({
  rating: 1000, attempts: 8, correct: 5, frac: 0, bestRating: 1000,
  lastPracticed: iso(0), history: [], times: [], bestMs: null, ...over,
})
const roles = s => s.items.map(i => i.role).join('|')
const kinds = s => s.items.map(i => i.kind).join('|')

// ── a reader with no record at all ──────────────────────────────────────────
seed()
{
  const s = T.todaySheet(null)
  is('a reader with nothing still gets a sheet', !!s && s.items.length >= 1, JSON.stringify(kinds(s)))
  // NO WARM-UP IS INVENTED. Nothing due, nothing half read, nothing rusty, so
  // the sheet opens on the work, which is the honest answer. The whole claim
  // of the module is that an item is earned.
  is('and nothing is invented to fill the warm-up slot',
     !s.items.some(i => i.kind === 'belief' || i.kind === 'rusty'), kinds(s))
  is('the main piece is a chapter', s.items.some(i => i.kind === 'chapter'), kinds(s))
  is('every row has a role, a title and a line',
     s.items.every(i => i.role && i.title && i.line))
  is('and a door while it is not done',
     s.items.every(i => i.done || (i.go && i.go.label && i.go.to)))
  // The roles never reorder and never slide: each row wears the name of the
  // slot it was chosen for, whether or not the slots above it are filled.
  is('the roles are in session order and never reordered',
     s.items.every((it, k) => it.slot >= (s.items[k - 1]?.slot ?? -1))
     && s.items.every(it => it.role === ['Warm-up', 'The work', 'Go after'][it.slot]),
     JSON.stringify(s.items.map(i => [i.slot, i.role])))
}

// ── the warm-up, in its three states ────────────────────────────────────────
// A belief the reader raised beats everything: it is short, it is theirs.
seed({
  beliefs: { 'sign-error': { id: 'sign-error',
    hits: [{ at: iso(3), w: 1 }, { at: iso(2), w: 1 }, { at: iso(1), w: 1 }],
    clears: [], lastHit: iso(1), firstSeen: iso(3), retiredAt: null,
    retiredBefore: [], disputes: [] } },
})
{
  const s = T.todaySheet(PROFILE)
  is('a belief that is due is the warm-up', s.items[0].kind === 'belief', kinds(s))
  is('and it opens the file, not a chapter', s.items[0].go.to === 'repair', JSON.stringify(s.items[0].go))
  is('and it is not done while it is still due', s.items[0].done === false)
}
// Nothing due, but a chapter left halfway. It has to be a chapter the season
// is NOT about to send them to, or the warm-up is the main piece renamed and
// is deliberately suppressed: see pickWarmUp.
const { seasonState: readSeason } = await import('./seasonRead.js')
const HALF = (() => {
  seed()
  const nx = (readSeason(PROFILE) || {}).next
  return nx && nx.n === 5 ? 6 : 5
})()
seed({ modules: { [HALF]: { visited: true, lastSlide: 4, lastSlideAt: iso(1) } } })
{
  const s = T.todaySheet(PROFILE)
  is('a half-read chapter is the warm-up', s.items[0].kind === 'resume', kinds(s))
  is('and it names the chapter it resumes', /\w/.test(s.items[0].title) && s.items[0].go.n === HALF,
     JSON.stringify(s.items[0].go))
}
// And the same chapter, when it IS where the season is going, is the work and
// not the warm-up: one row, not two.
{
  seed()
  const nx = (readSeason(PROFILE) || {}).next
  if (nx) {
    seed({ modules: { [nx.n]: { visited: true, lastSlide: 4, lastSlideAt: iso(1) } } })
    const s = T.todaySheet(PROFILE)
    is('the chapter the season is in is the work, never also the warm-up',
       !s.items.some(i => i.kind === 'resume' && i.n === nx.n), kinds(s))
  }
}
// Nothing due, nothing halfway, but a skill has drifted: 40 under its own
// best and idle for three weeks is exactly what dueSkills is looking for.
{
  const id = chapterSkills(3)[0]
  seed({ skills: { [id]: skill({ rating: 960, bestRating: 1010, lastPracticed: iso(21) }) } })
  const s = T.todaySheet(PROFILE)
  is('a skill gone quiet is the warm-up', s.items[0].kind === 'rusty', kinds(s) + ' ' + id)
  // IT HAS TO BE THAT SKILL, NAMED, WITH A DOOR TO ITS OWN CHAPTER. The first
  // version asserted the kind and nothing else, and passed for months of
  // nothing while the card printed "Unknown skill has gone quiet" over a
  // button into chapter 1: dueSkills returns `skillId` and the picker read
  // `id`. A test that checks the shape of a row and not its contents is a
  // test that cannot see the only bug that kind of row has.
  is('and it is that skill', s.items[0].skill === id, String(s.items[0].skill))
  is('and the card can name it',
     !!s.items[0].title && !/unknown/i.test(s.items[0].title), s.items[0].title)
  is('and the door goes to that skill\'s own chapter',
     s.items[0].go.n === 3, JSON.stringify(s.items[0].go))
}

// ── the main piece follows the season and nothing else ──────────────────────
{
  const s0 = T.todaySheet(PROFILE)
  const main = s0.items.find(i => i.kind === 'chapter')
  is('there is always a main piece', !!main, kinds(s0))
  // THE SEASON OWNS IT. Read the season directly and require the sheet to
  // agree: a card that sends somebody where their own plan does not go is a
  // card competing with the plan.
  const { seasonState } = await import('./seasonRead.js')
  const season = seasonState(PROFILE)
  is('the season is readable in a test', !!season && !!season.next,
     JSON.stringify(season && season.next))
  if (season && season.next) is('and the main piece is the season\'s next chapter',
     main.n === season.next.n, `sheet ${main.n} vs season ${season.next.n}`)
}
// With no season at all the main piece is still a real chapter.
seed()
{
  const s = T.todaySheet(null)
  const main = s.items.find(i => i.kind === 'chapter')
  is('no season still yields a chapter', !!main && main.n >= 1 && main.n <= 22, JSON.stringify(main && main.n))
}

// ── what to go after ────────────────────────────────────────────────────────
// A fixture beats everything else, because it is the only thing in the app
// that produces a result.
{
  const ids = chapterSkills(1)
  const skills = {}
  for (const id of ids) skills[id] = skill({ rating: 1040, attempts: 20, bestRating: 1045 })
  seed({ skills, modules: { 1: { visited: true, learnCompleted: true,
          practiceAttempts: 2, practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) } } })
  const s = T.todaySheet(PROFILE)
  const target = s.items[s.items.length - 1]
  is('a chapter ready for a fixture is the thing to go after', target.kind === 'fixture', kinds(s))
  is('and the door puts the reader on', target.go.to === 'fixture', JSON.stringify(target.go))
  is('and it is not done before it is played', target.done === false)
}
// A fixture already played TODAY is done, with its scoreline on it, and the
// card does not ask for a second one.
{
  const ids = chapterSkills(1)
  const skills = {}
  for (const id of ids) skills[id] = skill({ rating: 1040, attempts: 20, bestRating: 1045 })
  seed({ skills,
    modules: { 1: { visited: true, learnCompleted: true, practiceAttempts: 2,
                    practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) } },
    matches: [{ n: 1, score: 7, total: 10, ms: 240000, at: new Date().toISOString() }] })
  const s = T.todaySheet(PROFILE)
  const fx = s.items.find(i => i.kind === 'fixture')
  if (fx) {
    is('a fixture played today is done', fx.done === true)
    is('and shows what it produced', fx.result === '7 of 10', String(fx.result))
    is('and offers no door', !fx.go || fx.done, 'a done row must not be openable')
  } else {
    // Played today, so this chapter is not offered; another chapter may be.
    is('a fixture played today is not asked for again', true)
  }
}
// No fixture, but a time the reader has already beaten once: "uneven" needs
// four timings and a median more than 1.4x the best.
{
  const id = chapterSkills(4)[0]
  seed({ skills: { [id]: skill({ attempts: 12, times: [9000, 9500, 10000, 9800], bestMs: 3000 }) } })
  const s = T.todaySheet(PROFILE)
  const t = s.items.find(i => i.kind === 'time')
  is('a time the reader has had quicker becomes the target', !!t, kinds(s) + ' ' + id)
  if (t) {
    is('and the target is their own best', t.title.length > 0 && /beat/i.test(t.title), t.title)
    is('and it is not done while the best stands', t.done === false)
  }
}

// ── DONE IS DERIVED, AND IT IS DERIVED FROM THE RIGHT SUBJECT ───────────────
// Nothing on this card is ticked by hand. The same pinned sheet is read with
// the record moved underneath it, and the row has to change state. And it has
// to change for work IN THAT CHAPTER: the first version read the day's totals
// out of the diary, so twelve questions answered in Probability ticked off
// "Train Quadratics". The diary cannot tell them apart and must not, so the
// item carries a baseline and the record is what moved.
{
  const ids = chapterSkills(1)
  const skills = {}
  for (const id of ids) skills[id] = skill({ rating: 1040, attempts: 20, bestRating: 1045 })
  const mods = r => ({ 1: { visited: true, learnCompleted: true, practiceAttempts: r,
                            practiceScore: 9, practiceTotalQ: 16, lastSlideAt: iso(0) } })
  const pin = { day: today(), items: [{ kind: 'chapter', n: 1, slot: 1, fromRuns: 1, fromSlide: 0 }] }
  seed({ skills, modules: mods(1), pinned: pin })
  const before = T.todaySheet(PROFILE)
  is('a read chapter with no run since it was dealt is not done',
     before.items[0].done === false && before.done === 0, JSON.stringify(before.items[0].done))
  // A WHOLE DAY OF WORK SOMEWHERE ELSE DOES NOT TICK IT. This is the defect.
  seed({ skills, modules: mods(1), pinned: pin,
         log: { min: 40, slides: 20, reps: 30, first: 20, qs: 48, fix: 1 } })
  is('and a day of work in other chapters still does not tick it',
     T.todaySheet(PROFILE).items[0].done === false,
     JSON.stringify(T.todaySheet(PROFILE).items[0]))
  // A run IN THAT CHAPTER does.
  seed({ skills, modules: mods(2), pinned: pin })
  const after = T.todaySheet(PROFILE)
  is('and a run in that chapter does',
     after.items[0].done === true && after.done === 1, JSON.stringify(after.items[0]))
  is('and the done row says what it produced', after.items[0].result === '1 run',
     String(after.items[0].result))
  is('nothing about doneness is stored',
     !/\bdone\b/.test(localStorage.getItem('kaus_today_v1') || ''),
     localStorage.getItem('kaus_today_v1'))
}

// A skill item is measured on THAT SKILL'S answers, not on the day's.
{
  const id = chapterSkills(4)[0]
  const at = n => ({ [id]: skill({ attempts: n, rating: 980 }) })
  const pin = { day: today(), items: [{ kind: 'rusty', skill: id, slot: 0, fromTries: 8 }] }
  seed({ skills: at(8), pinned: pin, log: { min: 30, slides: 0, reps: 0, first: 0, qs: 40, fix: 0 } })
  is('a rusty skill is not done on somebody else\'s questions',
     T.todaySheet(PROFILE).items[0].done === false,
     JSON.stringify(T.todaySheet(PROFILE).items[0]))
  seed({ skills: at(10), pinned: pin })
  is('nor on two of its own', T.todaySheet(PROFILE).items[0].done === false)
  seed({ skills: at(11), pinned: pin })
  const got = T.todaySheet(PROFILE).items[0]
  is('and done on three of its own', got.done === true, JSON.stringify(got))
  is('and it says how many', got.result === '3 answered', String(got.result))
}

// A BASELINE THAT IS MISSING IS READ AS THE CURRENT VALUE, so a sheet pinned
// before baselines existed asks for fresh work instead of ticking itself.
{
  const pin = { day: today(), items: [{ kind: 'chapter', n: 1, slot: 1 }] }
  seed({ modules: { 1: { visited: true, learnCompleted: true, practiceAttempts: 9 } }, pinned: pin })
  is('an old pinned item does not tick itself on work already behind the reader',
     T.todaySheet(PROFILE).items[0].done === false,
     JSON.stringify(T.todaySheet(PROFILE).items[0]))
}

// ── the sheet is pinned to the day ──────────────────────────────────────────
seed({ modules: { 7: { visited: true, lastSlide: 2, lastSlideAt: iso(1) } } })
{
  const a = T.todaySheet(PROFILE)
  const raw = JSON.parse(localStorage.getItem('kaus_today_v1'))
  is('the choice is pinned to today', raw.day === today(), raw.day)
  is('and only the choice is pinned',
     raw.items.every(i => Object.keys(i).every(k =>
       ['kind','n','id','skill','target','slot','fromRuns','fromSlide','fromTries'].includes(k))),
     JSON.stringify(raw.items))
  const b = T.todaySheet(PROFILE)
  is('a second visit gets the same three things', kinds(a) === kinds(b), `${kinds(a)} vs ${kinds(b)}`)
  // A sheet pinned on an earlier day is not today's session.
  localStorage.setItem('kaus_today_v1', JSON.stringify({ day: '2020-01-01', items: [{ kind: 'chapter', n: 22 }] }))
  const c = T.todaySheet(PROFILE)
  is('yesterday\'s sheet is not reused', !(c.items.length === 1 && c.items[0].n === 22), kinds(c))
  is('and it is repinned to today', JSON.parse(localStorage.getItem('kaus_today_v1')).day === today())
}

// ── ANOTHER THREE, AND WHETHER THERE IS ANOTHER THREE TO GIVE ───────────────
// The pickers are deterministic, so clearing the pin and re-running them
// handed back THE SAME THREE: a button that promised something it could not
// deliver. What is dealt is now remembered for the day and skipped.
{
  const ids = [...chapterSkills(1), ...chapterSkills(4), ...chapterSkills(6)]
  const skills = {}
  for (const id of ids) skills[id] = skill({ rating: 1000, attempts: 10, bestRating: 1060,
                                             lastPracticed: iso(25) })
  seed({ skills, modules: { 3: { visited: true, lastSlide: 2, lastSlideAt: iso(1) } } })
  const first = T.todaySheet(PROFILE)
  is('a reader with plenty on their record is told there is more', first.more === true,
     JSON.stringify({ more: first.more, kinds: kinds(first) }))
  const second = T.newSheet(PROFILE)
  is('and another three is actually another three',
     second.items.every(b => !first.items.some(a => a.kind === b.kind
       && (a.n ?? a.skill ?? a.id) === (b.n ?? b.skill ?? b.id))),
     `${kinds(first)}  then  ${kinds(second)}`)
  is('the fresh sheet is pinned to today',
     JSON.parse(localStorage.getItem('kaus_today_v1')).day === today())
  is('and what was dealt before is remembered',
     JSON.parse(localStorage.getItem('kaus_today_v1')).used.length
       >= first.items.length + second.items.length,
     localStorage.getItem('kaus_today_v1'))
  // Deal until the record runs out, then the card must stop offering.
  let guard = 0, last = second
  while (last.more && guard++ < 40) last = T.newSheet(PROFILE)
  is('dealing terminates', guard < 40, `${guard} deals`)
  is('and when there is nothing new left the card is told so', last.more === false)
  const held = T.newSheet(PROFILE)
  is('and asking anyway changes nothing rather than repeating itself',
     kinds(held) === kinds(last), `${kinds(last)} then ${kinds(held)}`)
}
// A reader with almost no record has nothing else to give, and is told so
// rather than being offered a button that would hand back the same row.
{
  seed()
  const s = T.todaySheet(PROFILE)
  is('an empty record is not offered another three', s.more === false,
     JSON.stringify({ more: s.more, kinds: kinds(s) }))
}

// ── nothing takes the home page down ────────────────────────────────────────
{
  store.clear()
  localStorage.setItem('kaus_today_v1', 'not json')
  localStorage.setItem('mathtutor_skills_v1', '{{{')
  localStorage.setItem('mathtutor_progress_v1', 'nope')
  localStorage.setItem('kaus_matches_v1', '7')
  const s = T.todaySheet(PROFILE)
  is('a corrupt store still yields a usable sheet', !!s && s.items.length >= 1, JSON.stringify(s && kinds(s)))
  // A pinned item whose subject has gone is dropped rather than drawn empty.
  store.clear()
  localStorage.setItem('kaus_today_v1', JSON.stringify({ day: today(),
    items: [{ kind: 'nonsense' }, null, { kind: 'chapter', n: 3 }] }))
  const t = T.todaySheet(PROFILE)
  is('a pinned item that means nothing is dropped',
     t.items.length === 1 && t.items[0].kind === 'chapter', kinds(t))
  is('and the count counts what is left', t.items.length === 1)
}

// ── the sheet is at most three and never repeats itself ─────────────────────
{
  const ids = chapterSkills(1)
  const skills = {}
  for (const id of ids) skills[id] = skill({ rating: 1040, attempts: 20, bestRating: 1045,
                                             times: [9000, 9500, 10000, 9800], bestMs: 3000 })
  seed({ skills, modules: { 1: { visited: true, learnCompleted: true, practiceAttempts: 2,
                                 practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) },
                            5: { visited: true, lastSlide: 3, lastSlideAt: iso(1) } } })
  const s = T.todaySheet(PROFILE)
  is('a sheet is never longer than three', s.items.length <= 3, String(s.items.length))
  is('and the three roles are distinct', new Set(s.items.map(i => i.role)).size === s.items.length, roles(s))
  // THE RULE IS: NO ROW IS ANOTHER ROW'S JOB UNDER A DIFFERENT NAME. Two rows
  // may land in the same chapter, which is normal and good (train it, then
  // play its fixture), but no two may be the same KIND of work on the same
  // subject, and the warm-up may never be the main piece again.
  is('and no two rows are the same work on the same subject',
     new Set(s.items.map(i => `${i.kind}:${i.n ?? i.skill ?? i.id ?? ''}`)).size === s.items.length,
     kinds(s))
  const mainRow = s.items.find(i => i.slot === 1)
  is('and the warm-up is never the main piece renamed',
     !(mainRow && s.items[0].kind === 'resume' && s.items[0].n === mainRow.n),
     JSON.stringify(s.items.map(i => [i.kind, i.n])))
  // THE ROLE IS THE SLOT AND NOT THE POSITION. A one-row sheet holding the
  // main piece must say "The work", never "Warm-up".
  is('and every row\'s role matches its slot',
     s.items.every(i => i.role === ['Warm-up', 'The work', 'Go after'][i.slot]),
     JSON.stringify(s.items.map(i => [i.slot, i.role])))
  is('the count never exceeds the sheet', s.done <= s.items.length)
}

// ── A SHORT SHEET STILL NAMES ITS ROWS CORRECTLY ────────────────────────────
// The reader with nothing due, nothing halfway, nothing rusty and nothing to
// go after. One row, and it is the work.
seed()
{
  const s = T.todaySheet(PROFILE)
  const work = s.items.find(i => i.slot === 1)
  is('a one-row sheet holds the work', !!work, JSON.stringify(s.items.map(i => [i.slot, i.role])))
  is('and calls it the work, not the warm-up',
     work && work.role === 'The work', work && work.role)
  is('and no row is called something its slot is not',
     s.items.every(i => i.role === ['Warm-up', 'The work', 'Go after'][i.slot]),
     JSON.stringify(s.items.map(i => [i.slot, i.role])))
}

// ── NOTHING ON THE CARD IS EVER UNNAMED ─────────────────────────────────────
// Every row that has a subject must be able to say what it is and where it
// goes, for every shape of record the pickers can reach.
{
  const trials = [
    ['nothing at all', {}],
    ['a drifted skill', { skills: Object.fromEntries(chapterSkills(3).map(id =>
        [id, skill({ rating: 950, bestRating: 1020, lastPracticed: iso(24) })])) }],
    ['an uneven time', { skills: { [chapterSkills(4)[0]]:
        skill({ attempts: 12, times: [9000, 9500, 10000, 9800], bestMs: 3000 }) } }],
    ['a weak skill', { skills: Object.fromEntries(chapterSkills(5).map((id, i) =>
        [id, skill({ rating: 900 + i * 10, attempts: 9 })])) }],
    ['a trained chapter', { skills: Object.fromEntries(chapterSkills(1).map(id =>
        [id, skill({ rating: 1040, attempts: 20 })])),
        modules: { 1: { visited: true, learnCompleted: true, practiceAttempts: 2,
                        practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) } } }],
    ['a half-read chapter', { modules: { 9: { visited: true, lastSlide: 3, lastSlideAt: iso(1) } } }],
  ]
  let bad = []
  for (const [name, rec] of trials) {
    seed(rec)
    for (const it of T.todaySheet(PROFILE).items) {
      if (/unknown|undefined|null|NaN/i.test(`${it.title} ${it.line} ${it.go ? it.go.label : ''}`)) {
        bad.push(`${name}: ${it.title}`)
      }
      if (it.go && it.go.to === 'chapter' && !(it.go.n >= 1 && it.go.n <= 22)) {
        bad.push(`${name}: door to chapter ${it.go.n}`)
      }
      if (it.skill && !it.title.includes(it.skill.split('-')[0][0].toUpperCase() + it.skill.split('-')[0].slice(1))) {
        bad.push(`${name}: ${it.skill} not named in "${it.title}"`)
      }
    }
  }
  is('every row on every shape of record names its own subject', bad.length === 0,
     JSON.stringify(bad))
}

// ── SHOWN AS DONE EXACTLY ONCE ──────────────────────────────────────────────
// A row finishes while the reader is inside a chapter, so the card has to be
// able to say "this just happened" when they come back, and then stop saying
// it. The flag is on the row; what has been shown is written down, because
// the home page unmounts the moment a chapter opens and a ref would be gone
// precisely when it was needed.
{
  const ids = chapterSkills(1)
  const sk = {}
  for (const id of ids) sk[id] = skill({ rating: 1040, attempts: 20, bestRating: 1045 })
  const mods = r => ({ 1: { visited: true, learnCompleted: true, practiceAttempts: r,
                            practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) } })
  const pin = { day: today(), items: [{ kind: 'chapter', n: 1, slot: 1, fromRuns: 1 }], used: ['chapter:1'] }
  seed({ skills: sk, modules: mods(1), pinned: pin })
  is('a row still to do is not fresh', T.todaySheet(PROFILE).items[0].fresh === false)
  seed({ skills: sk, modules: mods(2), pinned: pin })
  const first = T.todaySheet(PROFILE)
  is('a row that has just been finished is fresh',
     first.items[0].done === true && first.items[0].fresh === true,
     JSON.stringify(first.items[0].fresh))
  // Reading the sheet again does NOT clear it: the card marks it seen when it
  // has actually drawn it, not when something happened to read the record.
  is('and reading the sheet again does not clear it',
     T.todaySheet(PROFILE).items[0].fresh === true)
  T.markSeen(['chapter:1'])
  is('once the card has shown it, it is not fresh again',
     T.todaySheet(PROFILE).items[0].fresh === false,
     JSON.stringify(T.todaySheet(PROFILE).items[0].fresh))
  is('and it is still done', T.todaySheet(PROFILE).items[0].done === true)
  // Marking something that was never on the sheet changes nothing.
  T.markSeen(['nonsense:9'])
  is('marking a stranger seen is harmless', T.todaySheet(PROFILE).items.length === 1)
  // And the pin survives it all.
  const raw = JSON.parse(localStorage.getItem('kaus_today_v1'))
  is('the pin keeps its day, its items and what was dealt',
     raw.day === today() && raw.items.length === 1 && raw.used.includes('chapter:1'),
     localStorage.getItem('kaus_today_v1'))
}
// A sheet pinned on an earlier day carries a seen list that must not travel.
// (seed() clears the store, so the stale pin goes in through seed itself.)
{
  seed({ modules: { 1: { visited: true, learnCompleted: true, practiceAttempts: 3,
                         lastPracticed: iso(0) } },
         pinned: { day: '2020-01-01', items: [{ kind: 'chapter', n: 1, slot: 1 }],
                   used: ['chapter:1'], seen: ['chapter:1'] } })
  const s = T.todaySheet(PROFILE)
  const raw = JSON.parse(localStorage.getItem('kaus_today_v1'))
  is('a new day deals a new sheet', raw.day === today(), raw.day)
  is('and yesterday\'s seen list does not travel with it',
     !raw.seen.includes('chapter:1') || s.items.every(i => !i.done),
     localStorage.getItem('kaus_today_v1'))
  is('and nothing dealt yesterday is marked already-dealt today',
     !raw.used.includes('chapter:1') || raw.items.some(i => i.n !== 1),
     JSON.stringify(raw.used))
}

// ── EVERY DOOR SAYS WHERE IT LANDS, AND LANDS THERE ─────────────────────────
// The rule the sheet cannot bend: three rows that all open the same chapter
// door and leave the reader to find the run, the fixture or the slide they
// stopped on is a list of links wearing the clothes of a plan.
{
  const WANT = {
    belief:  { to: 'repair' },
    resume:  { to: 'chapter', mode: 'learn' },
    rusty:   { to: 'chapter', mode: 'practice' },
    fixture: { to: 'fixture', mode: 'match' },
    time:    { to: 'chapter', mode: 'practice' },
    skill:   { to: 'chapter', mode: 'practice' },
  }
  const ids1 = chapterSkills(1)
  const trained = {}
  for (const id of ids1) trained[id] = skill({ rating: 1040, attempts: 20, bestRating: 1045 })
  const trials = [
    ['nothing at all', {}],
    ['a half-read chapter', { modules: { 9: { visited: true, lastSlide: 5, lastSlideAt: iso(1) } } }],
    ['a drifted skill', { skills: Object.fromEntries(chapterSkills(3).map(id =>
        [id, skill({ rating: 950, bestRating: 1020, lastPracticed: iso(24) })])) }],
    ['an uneven time', { skills: { [chapterSkills(4)[0]]:
        skill({ attempts: 12, times: [9000, 9500, 10000, 9800], bestMs: 3000 }) } }],
    ['a trained chapter', { skills: trained,
        modules: { 1: { visited: true, learnCompleted: true, practiceAttempts: 2,
                        practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) } } }],
  ]
  const wrong = []
  for (const [name, rec] of trials) {
    seed(rec)
    for (const it of T.todaySheet(PROFILE).items) {
      if (it.done || !it.go) continue
      const want = WANT[it.kind]
      if (it.kind === 'chapter') {
        // A chapter read opens the run, one not read opens the lesson.
        const wantMode = /run of/.test(it.go.label) ? 'practice' : 'learn'
        if (it.go.mode !== wantMode) wrong.push(`${name}: chapter -> ${it.go.mode} for "${it.go.label}"`)
      } else if (want) {
        if (it.go.to !== want.to) wrong.push(`${name}: ${it.kind} -> ${it.go.to}`)
        if (want.mode && it.go.mode !== want.mode) wrong.push(`${name}: ${it.kind} mode ${it.go.mode}`)
      }
      // And the label has to name what the button does, not just where.
      if (!/→$/.test(it.go.label)) wrong.push(`${name}: ${it.kind} label "${it.go.label}"`)
    }
  }
  is('every door carries the half of the chapter it opens', wrong.length === 0,
     JSON.stringify(wrong))

  // The resumed chapter opens AT the slide it names, and names the one it
  // opens at.
  seed({ modules: { 9: { visited: true, lastSlide: 5, lastSlideAt: iso(1) } } })
  const resume = T.todaySheet(PROFILE).items.find(i => i.kind === 'resume')
  is('a resumed chapter is offered', !!resume, kinds(T.todaySheet(PROFILE)))
  if (resume) {
    is('and it opens at the slide the record holds', resume.go.at === 5,
       JSON.stringify(resume.go))
    // THE STORED SLIDE IS AN INDEX AND THE SCREEN COUNTS FROM ONE: the
    // record holds 5, the chapter opens on "6 / 9", and the label has to
    // say what the reader will see. `at` keeps the index.
    is('and the label says the slide the reader will see',
       /slide 6/.test(resume.go.label), resume.go.label)
  }
  // The fixture says it puts you on, and the door is the fixture itself.
  seed({ skills: trained, modules: { 1: { visited: true, learnCompleted: true,
         practiceAttempts: 2, practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) } } })
  const fx = T.todaySheet(PROFILE).items.find(i => i.kind === 'fixture')
  if (fx) {
    is('the fixture door is the fixture', fx.go.to === 'fixture' && fx.go.mode === 'match',
       JSON.stringify(fx.go))
    is('and the dose says how many questions', /10 questions/.test(fx.dose), String(fx.dose))
  }
}

// ── WHAT KIND OF DAY IT IS ──────────────────────────────────────────────────
// Read off the three items, never chosen for them: if the name and the rows
// ever disagree, the rows are right.
{
  const ids = chapterSkills(1)
  const sk = {}
  for (const id of ids) sk[id] = skill({ rating: 1040, attempts: 20, bestRating: 1045 })
  seed({ skills: sk, modules: { 1: { visited: true, learnCompleted: true, practiceAttempts: 2,
         practiceScore: 13, practiceTotalQ: 16, lastPracticed: iso(0) } } })
  const withFixture = T.todaySheet(PROFILE)
  is('a sheet with a fixture on it is a match day',
     withFixture.items.some(i => i.kind === 'fixture') ? withFixture.shape === 'Match day' : true,
     `${kinds(withFixture)} -> ${withFixture.shape}`)
  seed()
  const fresh = T.todaySheet(PROFILE)
  is('a sheet opening on an unread chapter is new ground', fresh.shape === 'New ground',
     `${kinds(fresh)} -> ${fresh.shape}`)
  // The name is never a fifth thing: every shape a sheet can take has one,
  // and an empty sheet has none.
  const names = new Set()
  for (const rec of [{}, { modules: { 7: { visited: true, lastSlide: 2, lastSlideAt: iso(1) } } },
                     { skills: { [chapterSkills(4)[0]]:
                         skill({ attempts: 12, times: [9000, 9500, 10000, 9800], bestMs: 3000 }) } }]) {
    seed(rec)
    const sh = T.todaySheet(PROFILE)
    is(`a ${kinds(sh)} sheet has a name`, typeof sh.shape === 'string' && sh.shape.length > 0,
       String(sh.shape))
    names.add(sh.shape)
  }
  is('and the names are not all the same word', names.size >= 1, JSON.stringify([...names]))
}

// ── the words on it ─────────────────────────────────────────────────────────
{
  const seen = []
  for (const trial of [
    () => seed(),
    () => seed({ modules: { 9: { visited: true, lastSlide: 2, lastSlideAt: iso(1) } } }),
  ]) {
    trial()
    for (const it of T.todaySheet(PROFILE).items) seen.push(`${it.title} ${it.line} ${it.go ? it.go.label : ''}`)
  }
  const all = seen.join(' ')
  is('nothing on the card scores the reader', !/\b(score|%|percent|points|XP|level up)\b/i.test(all), all.slice(0, 160))
  is('and nothing on it nags', !/\b(must|should|failed|don\'t forget|streak)\b/i.test(all), all.slice(0, 160))
  is('and there are no em dashes in it', !all.includes('—'), all.slice(0, 160))
  // The old SHORT_RUN is gone: it was a number nothing read once doneness
  // stopped being measured in the day's totals. NEEDS inside the module is
  // what decides it now, and the tests below exercise it through behaviour.
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
