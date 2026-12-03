// ── THE SESSION FOR TODAY ───────────────────────────────────────────────────
//
// THE FILE IS todayPick.js AND NOT today.js, and the project's own build
// plugin is why: kausNames refuses two files a case-insensitive disk cannot
// tell apart once the extension is dropped, and `today.js` beside `Today.jsx`
// is exactly that. On Windows, where the authoritative copy lives, an import
// of "./today" resolves to whichever the disk offers first. It was caught by
// casecheck.py on the first build, the same way season.js was.
//
// WHAT THIS IS. Three things to do today, chosen out of the reader's own
// record, in the shape every training session in every sport has had for a
// hundred years: something to warm up on, the main piece of work, and one
// thing to go after.
//
// WHY IT IS NOT A LIST OF SUGGESTIONS. The app already knew all of this and
// the reader had to assemble it themselves out of four screens: what is due
// for a recheck, which skill has gone quiet, where the season has got to,
// which chapter is ready for a fixture, which skill they have had quicker
// than they are having it now. A coach does not hand an athlete five dials
// and a map. A coach says: today, these three.
//
// EVERY ITEM IS EARNED FROM THE RECORD AND NOTHING IS INVENTED. There is no
// item that exists to fill a slot: if the reader has nothing due, the warm-up
// is the chapter they left halfway, and if there is nothing to go after then
// the sheet is two items long. A card that always has three things on it is a
// card that makes things up, and the day it does that is the day the reader
// stops believing the other two.
//
// NOTHING IS STORED EXCEPT THE CHOICE. The sheet is pinned to the day so it
// does not reshuffle under the reader between one visit and the next, and
// what is pinned is only WHICH items, in the smallest possible form. Whether
// an item is done is worked out fresh every time from the record and the
// diary, by the same rule the season follows: anything that can be derived is
// never stored, because two copies of a fact are two facts that drift.
import { L, chName } from "./lang"
import { dueBeliefs } from "./useMisconceptions"
import { dueSkills, getAllSkills, speedForSkill } from "./useSkillRating"
import { getModuleStats } from "./useProgress"
import { CHAPTERS, chapterOf } from "./skillChapters"
import { skillLabel } from "./skillLabel"
import { seasonState } from "./seasonRead"
import { readinessFor, matchesFor, MATCH_LENGTH } from "./matches"
import { dayKey } from "./trainingLog"
import { sayMs } from "./answerClock"

const KEY = "kaus_today_v1"


// ── WHAT COUNTS AS HAVING DONE IT ───────────────────────────────────────────
//
// "Done" used to be read off the DAY'S TOTALS: the diary said twelve
// questions had been answered today, so "Train Functions" was ticked, even
// when all twelve were answered in Probability. The diary cannot help with
// this and must not: it deliberately keeps no chapter and no question, and
// that is the whole reason it is safe to keep.
//
// What CAN help is the record, which already counts runs per chapter, slides
// per chapter and answers per skill. So an item records where those counters
// stood at the moment it was dealt, and it is done when they have moved by
// the amount below. That is what a training sheet has always been: three
// sets FROM WHERE YOU ARE NOW, not three sets in the world.
const NEEDS = {
  runs: 1,          // one finished run in that chapter
  slides: 4,        // four slides into a chapter not yet read
  resumeSlides: 2,  // two slides on from where it was left
  tries: 3,         // three answers on that one skill. Not six: a sixteen
                    // question run deals the whole chapter, so a named skill
                    // comes round two or three times, and a target no run
                    // can satisfy is a target that never ticks.
}

// The smallest thing that identifies an item, for "what has already been
// dealt today". Kind and subject, nothing else.
export function itemId(it) {
  if (!it || !it.kind) return null
  return `${it.kind}:${it.n ?? it.skill ?? it.id ?? ""}`
}

// A SKILL THIS CARD IS WILLING TO NAME. A row has to say what it is about and
// open a door to where the work is, so a skill with no readable label or no
// chapter is not offered at all. The card would otherwise print "Unknown
// skill has gone quiet" over a button into chapter 1, which is what happened:
// see pickWarmUp. A guard rather than a rename alone, because the next field
// somebody reads by the wrong name should fail by going quiet, not by lying.
function namedSkill(id) {
  if (!id || typeof id !== "string") return false
  if (!chapterOf(id)) return false
  const label = skillLabel(id)
  return !!label && !/unknown/i.test(label)
}

// The live value of the counters an item is measured against.
function counters(it, ctx) {
  const safe = (f, d) => { try { return f() } catch { return d } }
  if (it.kind === "chapter" || it.kind === "resume") {
    const st = safe(() => getModuleStats(it.n) || {}, {})
    return { runs: st.practiceAttempts || 0, slide: st.lastSlide || 0, read: !!st.learnCompleted }
  }
  if (it.kind === "rusty" || it.kind === "skill") {
    const sk = (ctx.skills && ctx.skills[it.skill]) || {}
    return { tries: sk.attempts || 0 }
  }
  return {}
}

// Reading a baseline back. A SHEET PINNED BEFORE BASELINES EXISTED has none,
// and a missing baseline is read as the CURRENT value rather than as zero: the
// row then asks for fresh work instead of ticking itself on work that was
// already behind the reader when it was dealt.
function since(it, c, field, liveKey) {
  const live = c[liveKey] || 0
  const from = typeof it[field] === "number" ? it[field] : live
  return Math.max(0, live - from)
}

// ── choosing ────────────────────────────────────────────────────────────────
// Each picker returns the smallest description of an item that can be stored,
// or null when the reader has not earned that item. The text, the door and
// the done state are all worked out later from this and the record.

function pickWarmUp(ctx, main, skip) {
  // A belief the reader raised and has not settled is the best warm-up there
  // is: it is short, it is theirs, and it is the thing this whole project is
  // about. `includeRechecks` is off: a belief closed weeks ago is a different
  // kind of work and belongs further down a session, not at the start of one.
  //
  // EACH PICKER WALKS ITS CANDIDATES rather than taking the first one, and
  // skips what has already been dealt today. Without that, "Another three"
  // cleared the pin, re-ran deterministic pickers and handed back the same
  // three items: a button promising something it could not deliver.
  const free = it => it && !skip.has(itemId(it))
  for (const b of ctx.beliefs) {
    const it = { kind: "belief", id: b.id }
    if (free(it)) return it
  }
  // Otherwise the chapter left halfway. Coming back to an unfinished thing is
  // a warm-up in any sport: you already know where you were.
  //
  // UNLESS IT IS THE MAIN PIECE, which is why this function is handed the
  // main piece at all. A reader whose season is in the very chapter they left
  // halfway was being given "Back into Functions" as a warm-up and "Functions"
  // as the work: two rows, one door, the same job. Caught by the test that
  // asks whether any two rows send the reader to the same place, which is the
  // kind of thing a card can do for months without anybody naming it.
  const half = ctx.halfRead
  if (half && !(main && main.kind === "chapter" && main.n === half.n)) {
    const it = { kind: "resume", n: half.n }
    if (free(it)) return it
  }
  // And otherwise a skill that has gone quiet, which is the mildest work the
  // record can ask for: it was yours and it is drifting.
  // `skillId`, NOT `id`. dueSkills returns { skillId, rating, drop, ... } and
  // this read r.id, which is undefined: the card offered "Unknown skill has
  // gone quiet" with a door into chapter 1, for any reader with a skill that
  // had drifted. It type-checked, it rendered, every test passed, and it was
  // only visible in a screenshot. Hence namedSkill below, which refuses to
  // deal an item whose subject cannot be named or placed.
  for (const r of ctx.rusty) {
    const it = { kind: "rusty", skill: r.skillId }
    if (free(it) && namedSkill(it.skill)) return it
  }
  return null
}

function pickMain(ctx, skip) {
  // THE MAIN PIECE IS WHATEVER THE SEASON SAYS IS NEXT, because that is what
  // the reader themselves asked for when they answered the three questions.
  // A daily card that sends somebody somewhere their own plan does not go is
  // a card competing with the plan.
  const free = it => it && !skip.has(itemId(it))
  const s = ctx.season
  const run = []
  if (s && s.next) run.push(s.next.n)
  // A SECOND DEAL DOES NOT ADVANCE THE SEASON. The first version walked down
  // the season's chapters, so a reader who asked for another three was sent
  // into the NEXT unread chapter while the current one was still unread:
  // exactly the queue-jumping the season exists to prevent. What a second
  // main piece may be is a chapter already read, trained again, which is
  // ordinary training and not a jump. Caught by the test that asks what a
  // reader with no record at all is offered.
  for (const n of ctx.readChapters) run.push(n)
  if (ctx.lastChapter) run.push(ctx.lastChapter)
  if (!run.length) run.push(1)
  for (const n of run) {
    const it = { kind: "chapter", n }
    if (free(it)) return it
  }
  return null
}

function pickTarget(ctx, skip) {
  const free = it => it && !skip.has(itemId(it))
  // A FIXTURE IS ALWAYS THE TARGET WHEN THERE IS ONE TO PLAY. It is the only
  // thing in the app that produces a result, and a session that ends in one
  // is a week with a game at the end of it.
  for (const n of ctx.fixturesReady) {
    const it = { kind: "fixture", n }
    if (free(it)) return it
  }
  // Otherwise a time to beat, which is the other kind of thing a session can
  // be pointed at. Only on a skill the reader HAS had quicker than they are
  // having it now: speedOf calls that "uneven", and it is the one state where
  // a target is a fact about them rather than a number somebody picked.
  for (const u of ctx.unevens) {
    const it = { kind: "time", skill: u.id, target: u.best }
    if (free(it) && namedSkill(it.skill)) return it
  }
  // And otherwise the weakest measured skill in the chapter the season is in,
  // which is the honest "go after this" when there is nothing to beat.
  for (const w of ctx.weakests) {
    const it = { kind: "skill", skill: w.id }
    if (free(it) && namedSkill(it.skill)) return it
  }
  return null
}

// Everything the pickers read, gathered once. Each read is wrapped: a card is
// never worth taking the home page down for.
function gather(profile) {
  const safe = (f, d) => { try { return f() } catch { return d } }
  const skills = safe(() => getAllSkills() || {}, {})
  const season = safe(() => seasonState(profile), null)
  const beliefs = safe(() => dueBeliefs() || [], [])
  const rusty = safe(() => dueSkills() || [], [])

  // A chapter opened and left between slide 1 and the end, and every chapter
  // read to the end: the second list is what a second main piece may be.
  let halfRead = null, lastChapter = null, lastAt = 0
  const read = []
  for (const n of Object.keys(CHAPTERS).map(Number)) {
    const st = safe(() => getModuleStats(n) || {}, {})
    // `Date.parse(0)` IS THE FIRST OF JANUARY 2000, not zero: parse coerces
    // its argument to a string, and "0" is a year. So the old
    // `Date.parse(a || b || c || 0) || 0` gave every chapter with no
    // timestamps a date in 2000, and "the chapter you were last in" came
    // back as chapter 1 for a reader who had never opened anything. Found
    // because a test asked what a reader with no record is offered.
    const when = st.lastSlideAt || st.lastVisited || st.lastPracticed || null
    const at = when ? (Date.parse(when) || 0) : 0
    if (at > lastAt) { lastAt = at; lastChapter = n }
    if (st.learnCompleted) read.push(n)
    if (!halfRead && st.lastSlide && !st.learnCompleted) halfRead = { n, slide: st.lastSlide }
  }
  // In season order where there is a season, so a second deal still feels
  // like the reader's own plan rather than chapter numbers.
  const readChapters = season
    ? [...season.chapters.map(c => c.n).filter(n => read.includes(n)),
       ...read.filter(n => !season.chapters.some(c => c.n === n))]
    : read

  // The chapter the season is in, for the two items that need a subject.
  const here = season && season.next ? season.next.n : lastChapter

  // A chapter ready for a fixture and not played today. NOT "not played at
  // all": a reader who played one this morning has had their game, and a card
  // asking for a second one before the day is out is a card that cannot be
  // satisfied.
  // EVERY CHAPTER THE READER HAS A RECORD IN, NOT ONLY THE SEASON'S. The first
  // version looked at the season and the chapter being worked, which meant a
  // reader trained and ready in a chapter their season does not contain was
  // never offered the fixture waiting in it: the one thing in the app that
  // produces a result, withheld because of where a plan happened to point.
  // The season still goes first, so a fixture inside the plan is preferred.
  const fixturesReady = []
  const byRecency = Object.keys(CHAPTERS).map(Number)
    .map(n => ({ n, at: safe(() => {
      const st = getModuleStats(n) || {}
      const when = st.lastPracticed || st.lastSlideAt || st.lastVisited || null
      return when ? (Date.parse(when) || 0) : 0
    }, 0) }))
    .filter(r => r.at > 0).sort((a, b) => b.at - a.at).map(r => r.n)
  const order = [...new Set(
    [here, ...(season ? season.chapters.map(c => c.n) : []), ...byRecency].filter(Boolean)
  )]
  for (const n of order) {
    if (!safe(() => readinessFor(n, skills).ready, false)) continue
    const today = dayKey()
    const playedToday = safe(() => matchesFor(n), []).some(m => dayKey(m.at) === today)
    if (!playedToday) fixturesReady.push(n)
  }

  // A skill the reader has had quicker than they are having it now, preferring
  // one in the chapter they are working in.
  const unevens = []
  const ids = Object.keys(skills)
  const ordered = [...ids.filter(id => chapterOf(id) === here), ...ids.filter(id => chapterOf(id) !== here)]
  for (const id of ordered) {
    const sp = safe(() => speedForSkill(id), null)
    if (sp && sp.state === "uneven" && sp.best) unevens.push({ id, best: sp.best })
  }

  // The measured skills of the chapter being worked, thinnest first.
  const weakests = ids
    .filter(id => chapterOf(id) === here && (skills[id].attempts || 0) >= 4)
    .sort((a, b) => skills[a].rating - skills[b].rating)
    .map(id => ({ id }))

  return { skills, season, beliefs, rusty, halfRead, lastChapter, here,
           readChapters, fixturesReady, unevens, weakests }
}

// ── the sheet ───────────────────────────────────────────────────────────────
// Pinned to the day. A reader who opens the app at nine and again at six gets
// the same three things, which is what makes it a session rather than a feed.
// One deal: three slots, whatever each is worth, skipping what has been
// dealt already today.
function deal(ctx, skip) {
  // THE MAIN PIECE IS CHOSEN FIRST even though it sits second on the card:
  // the warm-up is allowed to be anything except the main piece repeated,
  // so it has to know what the main piece is before it chooses.
  const main = pickMain(ctx, skip)
  // EACH ITEM CARRIES ITS SLOT, because the role is the slot and not the
  // position. A reader with nothing to warm up on and nothing to go after
  // got a one-row sheet holding the main piece, and the card called it
  // "Warm-up": the role was being read off the index of the filtered array,
  // so the last thing standing always wore the first name. Found by a probe
  // on a seeded record, not by reading the code.
  //
  // AND EACH ITEM CARRIES ITS BASELINE: where the counters it is measured
  // against stood when it was dealt. See NEEDS at the top of the file.
  return [pickWarmUp(ctx, main, skip), main, pickTarget(ctx, skip)]
    .map((it, slot) => {
      if (!it) return null
      const c = counters(it, ctx)
      const out = { ...it, slot }
      if (typeof c.runs === "number") out.fromRuns = c.runs
      if (typeof c.slide === "number") out.fromSlide = c.slide
      if (typeof c.tries === "number") out.fromTries = c.tries
      return out
    })
    .filter(Boolean)
}

function readPin(key) {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null")
    if (!v || v.day !== key) return { items: null, used: [], seen: [] }
    return {
      items: Array.isArray(v.items) ? v.items : null,
      used: Array.isArray(v.used) ? v.used.filter(x => typeof x === "string") : [],
      seen: Array.isArray(v.seen) ? v.seen.filter(x => typeof x === "string") : [],
    }
  } catch { return { items: null, used: [], seen: [] } }
}

function writePin(key, items, used, seen = []) {
  try { localStorage.setItem(KEY, JSON.stringify({ day: key, items, used, seen })) }
  catch { /* unpinned, still correct */ }
}

// ── THE ONE MOMENT THE CARD IS ALLOWED TO MOVE ──────────────────────────────
//
// A row goes from waiting to done while the reader is somewhere else: inside
// the chapter, inside the run, inside the fixture. They come back to a card
// that has quietly changed, and a change nobody saw happen is a change that
// did not land. So a row the record has finished AND the reader has not yet
// been shown as finished is marked `fresh`, the node draws its tick once, and
// it is written down as seen.
//
// WRITTEN DOWN, rather than held in memory, because the home page unmounts
// the moment a chapter opens: a flag in a ref would be gone exactly when the
// reader is coming back to the thing it was meant to mark. It is three or
// four short strings a day, and it is the difference between a card that
// congratulates you every time you look at it, which is noise, and one that
// does it once, which is a session being ticked off a sheet.
export function markSeen(ids) {
  const key = dayKey()
  const pin = readPin(key)
  if (!pin.items) return
  const add = (ids || []).filter(x => typeof x === "string" && !pin.seen.includes(x))
  if (!add.length) return
  writePin(key, pin.items, pin.used, [...pin.seen, ...add])
}

export function todaySheet(profile) {
  const key = dayKey()
  const pin = readPin(key)
  const ctx = gather(profile)
  let items = pin.items
  let used = pin.used
  if (!items) {
    items = deal(ctx, new Set(used))
    used = [...used, ...items.map(itemId).filter(Boolean)]
    writePin(key, items, used, pin.seen)
  }
  // THE STORED SHEET IS STILL CHECKED AGAINST THE RECORD. A pinned item whose
  // subject has since gone, a belief that no longer exists or a chapter that
  // was renumbered, would otherwise sit on the card all day with nothing
  // behind it.
  // A sheet pinned before this change has no slot on its items, so the index
  // stands in: an older sheet reads as it did and today's reads correctly.
  const rows = items.map((it, i) => describe(it, ctx, it && typeof it.slot === "number" ? it.slot : i))
    .filter(Boolean)
    // Done, and not yet shown as done. See markSeen above.
    .map(r => ({ ...r, fresh: !!r.done && !pin.seen.includes(itemId(r)) }))
  // IS THERE ANYTHING ELSE TO DEAL? Asked by dealing another sheet against
  // everything already dealt today and seeing whether it holds anything. The
  // card offers "Another three" only when the answer is yes, because the
  // alternative is a button that hands back what is already on screen.
  const more = deal(ctx, new Set(used)).length > 0
  return { day: key, items: rows, done: rows.filter(r => r.done).length,
           shape: shapeOf(rows), more, ctx }
}

// ── WHAT KIND OF DAY THIS IS ────────────────────────────────────────────────
//
// Every training session in every sport has a name before it has a content:
// match day, intervals, technique, an easy one. The name is not decoration,
// it is the thing an athlete uses to know what they are walking into, and a
// card that deals three items and names none of it is a list again.
//
// IT IS READ OFF THE THREE ITEMS AND NEVER CHOSEN. There is no fifth thing
// deciding what today "should" be: the fixture makes it a match day because
// there is a fixture on it, an unread chapter makes it new ground because
// the chapter has not been read. If the rules below ever disagree with the
// rows, the rows are right and this is wrong.
function shapeOf(rows) {
  if (!rows.length) return null
  const has = k => rows.some(r => r.kind === k)
  if (has("fixture")) return L("Match day", "Giorno di partita")
  if (rows.some(r => r.kind === "chapter" && r.mark === "book")) return L("New ground", "Terreno nuovo")
  if (has("time")) return L("Against the clock", "Contro il tempo")
  if (has("rusty") || has("skill")) return L("Sharpening", "Affilare")
  if (has("belief")) return L("Settling up", "Chiudere i conti")
  return L("Steady", "Regolare")
}

// A fresh sheet, for the reader who has done all three and wants more. It
// does not clear what was done: the diary holds that, and the card says so.
// And it does not clear what was DEALT either, which is the whole point: the
// new three are three the reader has not been given today.
export function newSheet(profile) {
  const key = dayKey()
  const { used } = readPin(key)
  const ctx = gather(profile)
  const items = deal(ctx, new Set(used))
  // NOTHING NEW TO GIVE, SO NOTHING CHANGES. The card should not have offered
  // the button in this state (todaySheet says `more: false`), and if it is
  // reached anyway the honest response is to leave the sheet alone rather
  // than deal the same three a second time.
  if (!items.length) return todaySheet(profile)
  const { seen } = readPin(key)
  writePin(key, items, [...used, ...items.map(itemId).filter(Boolean)], seen)
  return todaySheet(profile)
}

const ROLES = ["Warm-up", "The work", "Go after"]
const ROLES_IT = ["Riscaldamento", "Il lavoro", "All'attacco"]

// ── WHAT A DOOR PROMISES ────────────────────────────────────────────────────
//
// Every `go` on this card now carries WHERE IT LANDS, not just which chapter
// it is about: a mode, and for a chapter left half read, the slide. The
// labels say the same thing in words. This is the one rule the sheet cannot
// bend: three rows that each open the same chapter door and leave the reader
// to find the run, the fixture or the slide they stopped on is a list of
// links wearing the clothes of a plan, and the reader learns in two days
// that the buttons do not mean anything in particular.
//
//   belief   the file for that belief, where one question settles it
//   resume   Learn, at the slide they stopped on
//   rusty    Practice: a run in that skill's chapter
//   chapter  Learn for one not read, Practice for one already read
//   fixture  the fixture itself, not the chapter door two taps away
//   time     Practice, where the clock runs
//   skill    Practice, the run that ends on that skill
//
// ── THE DOSE ────────────────────────────────────────────────────────────────
//
// Every row on a training sheet carries how much of it there is, and it is
// never buried in the prose: three sets of eight, four hundred metres, ten
// minutes easy. This card had the dose, and it had it halfway through a
// sentence, so the one thing a reader scanning the sheet actually needs in
// order to decide what they have time for was the one thing they had to read
// a paragraph to find.
//
// It sits beside the role, in mono, and the sentence under it gives the dose
// back: a line that says "three questions is enough" above a chip that says
// "3 questions" is the same fact printed twice. Where a row genuinely has no
// dose, reading a chapter you have not read, it carries none rather than an
// invented one.

// THE MARK IS A NAME AND NOT A PICTURE. Each row used to carry an emoji, and
// seven emoji from seven different corners of a font are seven different
// drawing styles sitting in a column: a brain, a stadium and a stopwatch do
// not belong to the same hand, and they belong to nobody's hand on this page.
// What a row carries now is the NAME of a mark, and Today.jsx draws it in the
// row's own colour, in the same two-stroke language as the season's marks
// above it. The names are: belief, book, again, bolt, pennant, clock, target.

// Everything a card needs to draw one line, worked out from the stored choice
// and the record as it stands right now.
function describe(it, ctx, slot) {
  if (!it || !it.kind) return null
  // A PINNED ITEM WHOSE SUBJECT HAS GONE IS DROPPED, not drawn empty: a skill
  // id that no longer exists, a chapter renumbered under a sheet pinned this
  // morning. The same guard the pickers use.
  if (it.skill && !namedSkill(it.skill)) return null
  if (it.n != null && !CHAPTERS[it.n]) return null
  const role = L(ROLES[slot], ROLES_IT[slot]) || L("Also", "Inoltre")
  const chap = n => (CHAPTERS[n] ? chName(CHAPTERS[n], n) : L(`Chapter ${n}`, `Capitolo ${n}`))
  const shortChap = n => (CHAPTERS[n] ? (chName(CHAPTERS[n], n, true) || CHAPTERS[n].name) : L(`Chapter ${n}`, `Capitolo ${n}`))

// EVERY LINE ON A ROW IS ONE SHORT SENTENCE, and that is a rule rather than
// a preference. Simone, looking at the card on the home page: «è tutto
// scaglionato ... riscrivi le cose dentro perché devono essere poche, buone e
// motivare l'utente e fargli capire esattamente cos'è.» Three rows with a
// two-line explanation each is four hundred pixels of reading before the
// first button, on a card whose whole job is to be acted on in ten seconds.
// The role says which part of the session it is, the dose says how much, the
// title says what, and the line gets ONE clause to say why it is worth doing.
  switch (it.kind) {
    case "belief": {
      // Done when the belief is no longer among the ones due: settled, or
      // answered past today's appointment.
      const stillDue = ctx.beliefs.some(b => b.id === it.id)
      return { ...it, role, mark: "belief",
        title: L("Settle one you raised", "Chiudi un conto aperto"),
        dose: L("1 question", "1 domanda"),
        line: L("Due today, and it closes either way.", "Scade oggi, e si chiude in ogni caso."),
        go: { to: "repair", id: it.id, label: L("Take the question →", "Prendi la domanda →") },
        done: !stillDue }
    }
    case "resume": {
      const c = counters(it, ctx)
      const moved = since(it, c, "fromSlide", "slide")
      const done = c.read || moved >= NEEDS.resumeSlides
      return { ...it, role, mark: "book",
        title: L(`Back into ${shortChap(it.n)}`, `Torna in ${shortChap(it.n)}`),
        // THE STORED SLIDE IS AN INDEX AND THE SCREEN COUNTS FROM ONE. The
        // label said "slide 4" and the chapter opened on "5 / 9": the same
        // slide, named two different ways, which is the one thing a button
        // that promises a place must not do. `at` keeps the index because
        // that is what Module takes; only the words are moved up by one.
        // Found by the probe that presses each door and reads the screen it
        // lands on, not by reading either file.
        dose: c.slide ? L(`from slide ${c.slide + 1}`, `dalla slide ${c.slide + 1}`) : L("where you stopped", "da dove ti eri fermato"),
        line: L("You stopped part way. The easiest work there is.", "Ti eri fermato a metà. È il lavoro più facile che ci sia."),
        go: { to: "chapter", n: it.n, mode: "learn", at: c.slide || null,
              label: c.slide ? L(`Back in at slide ${c.slide + 1} →`, `Rientra dalla slide ${c.slide + 1} →`) : L(`Back into ${shortChap(it.n)} →`, `Torna in ${shortChap(it.n)} →`) },
        done,
        result: done ? (c.read ? L("read to the end", "letto fino in fondo") : L(`${moved} more ${moved === 1 ? "slide" : "slides"}`, `${moved} slide in più`)) : null }
    }
    case "rusty": {
      const c = counters(it, ctx)
      const went = since(it, c, "fromTries", "tries")
      const done = went >= NEEDS.tries
      return { ...it, role, mark: "again",
        title: L(`${skillLabel(it.skill)} has gone quiet`, `${skillLabel(it.skill)}: è un po' che tace`),
        dose: L(`${NEEDS.tries} of them`, `${NEEDS.tries} domande`),
        line: L("It was yours and it has drifted. A run brings it round.", "Era tua e si è allontanata. Una serie la riporta indietro."),
        go: { to: "chapter", n: chapterOf(it.skill), mode: "practice",
              label: L(`Start a run in ${shortChap(chapterOf(it.skill))} →`, `Inizia una serie in ${shortChap(chapterOf(it.skill))} →`) },
        done,
        result: done ? L(`${went} answered`, `${went} risposte`) : null }
    }
    case "chapter": {
      const c = counters(it, ctx)
      const read = c.read
      // A READ CHAPTER IS DONE BY A RUN IN IT, and an unread one by getting
      // properly into it. Both are counted in that chapter and nowhere else.
      const runs = since(it, c, "fromRuns", "runs")
      const moved = since(it, c, "fromSlide", "slide")
      const done = read ? runs >= NEEDS.runs : (c.read || moved >= NEEDS.slides)
      return { ...it, role, mark: read ? "bolt" : "book",
        title: read ? L(`Train ${shortChap(it.n)}`, `Allena ${shortChap(it.n)}`) : `${chap(it.n)}`,
        dose: read ? L("a run of 16", "una serie da 16") : L("the lesson", "la lezione"),
        line: read
          ? L("Opens on your strongest, ends on your weakest.", "Parte dal tuo punto forte, finisce sul più debole.")
          : L("The problem first, the formula after.", "Prima il problema, poi la formula."),
        go: read
          ? { to: "chapter", n: it.n, mode: "practice", label: L(`Start a run of 16 →`, `Inizia una serie da 16 →`) }
          // A CHAPTER NOT YET READ OPENS ON ITS DOOR AND NOT ON SLIDE ONE,
          // and that is deliberate: the door carries the hook, the three
          // terms of a Learn session (nothing is scored, the problem before
          // the formula, stop and come back) and the choice of halves. A
          // button labelled "Read" that landed there would be promising the
          // lesson and delivering the hall outside it, so it says "Open".
          : { to: "chapter", n: it.n, mode: "learn", label: L(`Open ${shortChap(it.n)} →`, `Apri ${shortChap(it.n)} →`) },
        done,
        result: !done ? null
          : read ? L(`${runs} ${runs === 1 ? "run" : "runs"}`, `${runs} serie`)
          : (moved >= NEEDS.slides ? L(`${moved} slides in`, `${moved} slide fatte`) : L("read to the end", "letto fino in fondo")) }
    }
    case "fixture": {
      const today = dayKey()
      const played = (() => { try { return matchesFor(it.n) } catch { return [] } })()
      const todayOne = played.find(m => dayKey(m.at) === today)
      return { ...it, role, mark: "pennant",
        title: L(`The fixture in ${shortChap(it.n)}`, `La partita in ${shortChap(it.n)}`),
        // THE DOSE IS A FEW WORDS, NOT A SENTENCE: "10 questions, no hints,
        // no lives" wrapped onto a second line beside the role and broke the
        // one line on the row that is meant to be scanned in a glance. The
        // rules go back into the sentence, where they have room.
        dose: L(`${MATCH_LENGTH} questions`, `${MATCH_LENGTH} domande`),
        line: L("No hints, no lives, and the result is kept.", "Niente indizi, niente vite, e il risultato resta."),
        go: { to: "fixture", n: it.n, mode: "match", label: L("Put me on →", "Mettimi in campo →") },
        done: !!todayOne,
        result: todayOne ? L(`${todayOne.score} of ${todayOne.total}`, `${todayOne.score} su ${todayOne.total}`) : null }
    }
    case "time": {
      const sp = (() => { try { return speedForSkill(it.skill) } catch { return null } })()
      const beaten = !!(sp && sp.best && it.target && sp.best < it.target)
      return { ...it, role, mark: "clock",
        title: L(`Beat ${sayMs(it.target)} on ${skillLabel(it.skill)}`, `Batti ${sayMs(it.target)} su ${skillLabel(it.skill)}`),
        dose: L("no hint", "nessun indizio"),
        line: L("You have been quicker than this. The clock runs in a run.", "Sei stato più veloce di così. In una serie il cronometro corre."),
        go: { to: "chapter", n: chapterOf(it.skill), mode: "practice",
              label: L(`Start a run in ${shortChap(chapterOf(it.skill))} →`, `Inizia una serie in ${shortChap(chapterOf(it.skill))} →`) },
        done: beaten,
        result: beaten && sp ? sayMs(sp.best) : null }
    }
    case "skill": {
      const sk = ctx.skills[it.skill]
      const c = counters(it, ctx)
      const went = since(it, c, "fromTries", "tries")
      const done = went >= NEEDS.tries
      return { ...it, role, mark: "target",
        title: L(`${skillLabel(it.skill)} is your thinnest here`, `${skillLabel(it.skill)} è il tuo punto più debole qui`),
        dose: L(`${NEEDS.tries} of them`, `${NEEDS.tries} domande`),
        line: sk ? L(`Rated ${Math.round(sk.rating)}. A run here ends on it.`, `Rating ${Math.round(sk.rating)}. Una serie qui finisce su questa.`) : L("A run here ends on it.", "Una serie qui finisce su questa."),
        go: { to: "chapter", n: chapterOf(it.skill), mode: "practice",
              label: L(`Start a run in ${shortChap(chapterOf(it.skill))} →`, `Inizia una serie in ${shortChap(chapterOf(it.skill))} →`) },
        done,
        result: done ? L(`${went} answered`, `${went} risposte`) : null }
    }
    default: return null
  }
}
