// ── THE SEASON, READ BACK ────────────────────────────────────────────────────
//
// THE FILE IS seasonRead.js AND NOT season.js, and the project's own build
// plugin is why. kausNames in vite.config.js refuses two files that a
// case-insensitive disk cannot tell apart once the extension is dropped, and
// `season.js` beside `Season.jsx` is exactly that: on Windows, where the
// authoritative copy of this project lives, `import "./season"` resolves to
// whichever of the two the disk offers first. It failed the build on the
// first try, which is the plugin doing the job it was written for.
//
// WHAT WENT WRONG, AND IT WENT WRONG QUIETLY.
//
// getSeason in recommend.js shapes the three onboarding answers into a real
// season: an opening you start in, a build in the middle, and one chapter
// named as the thing you are training toward. It is a good piece of work and
// until now it was imported by exactly one file, Onboarding.jsx, where it was
// drawn once, at the end of the three questions, and then thrown away. Of the
// reader's three answers, the only thing that survived onto the home page was
// a single "up next" suggestion.
//
// An athlete always knows where they are in their season: which block they
// are in, how much of it is behind them, and what is at the end of it. A
// reader of this site knew none of that thirty seconds after answering the
// questions that set it. So the season is read back here, on every visit, out
// of the record that already exists.
//
// NOTHING NEW IS STORED. This is the whole point and it is the rule that
// keeps the strip from ever lying. A stored "season progress" field would be
// a second copy of facts the record already holds, and the two would drift
// the first time a reader cleared a chapter from somewhere else, brought a
// record over from another device, or answered the three questions again. So
// where the reader stands is DERIVED, every time, from what they have
// actually done: the chapter stats useProgress already keeps, and the
// fixtures matches.js already keeps. If a chapter is trained, the season says
// so, because the season is only a reading of the record.
//
// AND THE SEASON NOW ENDS IN SOMETHING. A season whose last item is "read a
// chapter" is a list with a bigger font on the final line. The chapter
// getSeason names as the match is the one the reader is training toward, so
// what completes it is a fixture played there, which is the one thing in this
// app that is a performance rather than a session. That is also why the two
// features are worth having together: the fixture gives the season an end,
// and the season gives the fixture a reason.
import { getSeason, getRecommendation } from "./recommend"
import { getModuleStats } from "./useProgress"
import { CHAPTERS } from "./skillChapters"
import { matchesFor, bestMatchFor } from "./matches"

// Four states a chapter in a season can be in, and they are derived in this
// order, each one strictly more than the last:
//
//   "waiting"  never opened;
//   "open"     opened, and something has been done in it, but not both
//              halves: the chapter has been read or trained, not both;
//   "trained"  the chapter has been read to the end AND run at least once.
//              This is the bar the fixture uses to let somebody be put on,
//              and it is the same bar here on purpose: two different
//              definitions of "done with this chapter" on one site is how a
//              reader ends up with a strip that says they are ready and a
//              door that says they are not;
//   "played"   a fixture has been played in it, which only the chapter at
//              the end of the season is ever asked for.
export function chapterState(n) {
  let st = {}
  try { st = getModuleStats(n) || {} } catch { st = {} }
  const read = !!st.learnCompleted
  const ran = (st.practiceAttempts || 0) > 0
  let played = false
  try { played = matchesFor(n).length > 0 } catch { played = false }
  if (played) return "played"
  if (read && ran) return "trained"
  if (st.visited || read || ran) return "open"
  return "waiting"
}

const DONE = { played: true, trained: true }

// ── the whole season, as the strip needs it ─────────────────────────────────
// Returns null when there is nothing to draw, which is the honest answer for
// a reader who has not answered the three questions: a season invented for
// somebody who never chose one would be the app telling them what they want.
export function seasonState(profile) {
  if (!profile || !profile.level) return null
  let s = null
  try { s = getSeason(profile) } catch { return null }
  // THE SEASON'S NAME COMES FROM getRecommendation AND NOT FROM getSeason,
  // which does not return one: `s.title` was undefined, so the strip drew
  // its eyebrow and no name for a week. The two functions read the same
  // three answers and the second calls the first, so there is one title and
  // this is where it lives.
  let title = null
  try { title = (getRecommendation(profile) || {}).title || null } catch { title = null }
  if (!s || !Array.isArray(s.modules) || !s.modules.length) return null

  const block = (n) => (n === s.match ? "match"
    : (s.opening || []).includes(n) ? "opening" : "build")
  const chapters = s.modules.map(n => ({
    n,
    name: (CHAPTERS[n] && CHAPTERS[n].name) || `Chapter ${n}`,
    short: (CHAPTERS[n] && CHAPTERS[n].short) || null,
    icon: (CHAPTERS[n] && CHAPTERS[n].icon) || null,
    block: block(n),
    state: chapterState(n),
  }))
  // ORDERED AS THE SEASON, NOT AS THE ENGINE LEFT IT. getSeason pulls the
  // weakest area to the front, so the chapter it names as the match can sit
  // anywhere in `modules`, and a strip that reads opening, match, build is a
  // strip of three words in the wrong order. The match goes last, where it
  // belongs, and the rest keep the engine's order inside their own block.
  const ordered = [
    ...chapters.filter(c => c.block === "opening"),
    ...chapters.filter(c => c.block === "build"),
    ...chapters.filter(c => c.block === "match"),
  ]

  const trained = ordered.filter(c => DONE[c.state]).length
  const matchChapter = ordered.find(c => c.block === "match") || null
  const matchPlayed = !!(matchChapter && matchChapter.state === "played")
  // THE NEXT ONE IS THE FIRST THING NOT DONE, IN SEASON ORDER, and the match
  // is not offered as "next" until everything before it is behind the reader.
  // A season that sends somebody to its hardest chapter on day one is a list
  // sorted by difficulty, which is what it was built to stop being.
  const before = ordered.filter(c => c.block !== "match")
  const next = before.find(c => !DONE[c.state])
    || (matchChapter && !matchPlayed ? matchChapter : null)

  return {
    title,
    order: s.order || null,
    weakLine: s.weakLine || null,
    chapters: ordered,
    match: matchChapter,
    matchPlayed,
    matchBest: matchChapter ? safeBest(matchChapter.n) : null,
    trained,
    total: ordered.length,
    next,
    // The season is over when everything in it has been trained AND the
    // fixture at the end of it has been played. Trained-but-not-played is
    // deliberately not finished: that is the week before the game.
    complete: trained === ordered.length && matchPlayed,
    // And this is the one the strip actually leads with: the week before the
    // game, when everything is trained and the fixture is still to come.
    readyForMatch: !matchPlayed && before.every(c => DONE[c.state]),
  }
}

function safeBest(n) {
  try { return bestMatchFor(n) } catch { return null }
}
