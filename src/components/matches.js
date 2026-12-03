// ── THE FIXTURE ─────────────────────────────────────────────────────────────
//
// THE READER-FACING WORD IS "FIXTURE" AND THE CODE SAYS "MATCH", WHICH NEEDS
// explaining before anybody decides one of them is a mistake. The home page's
// third part is called "The real match" and has been since Simone named the
// four parts himself, and it is cross-training: mixed questions with nothing
// above them saying which tool they want. That is a good name and it is his.
// Two different things on one site cannot both be the match, and the reader
// meets the home page first, so this one takes the other word for the thing:
// a fixture is a scheduled competitive game, which is exactly what this is,
// and "put me on" either side of it makes the meaning plain to anybody who
// has not met the word. If that card is ever renamed, every reader-facing
// "fixture" here can become "match" and nothing else has to move.
//
// WHY THIS EXISTS, AND WHY IT IS NOT A TEST.
//
// Everything else in this app is training. Practice has three lives, two
// hints, a coach who explains the moment an answer lands, and it deals a
// fresh sixteen every time, so a run can always be had again and nothing in
// it is final. That is the right shape for training and it is the whole shape
// the app had, which left the sport metaphor on the landing page carrying a
// promise nothing underneath it kept: an athlete's year is organised around
// fixtures, and a reader of this site never had a day on which they
// performed.
//
// A TEST AND A MATCH ARE NOT THE SAME THING, AND THE DIFFERENCE IS WHO ASKS
// FOR IT. A test is set by somebody else, arrives whether or not you are
// ready, and exists to judge you. A match is one you want: you train for it,
// you ask to be put on, and the result is yours. This project is against the
// first and built on the second, so nothing here is ever imposed. The door
// does not appear until the reader has trained in that chapter, the reader is
// the one who opens it, and a match that goes badly costs nothing except
// what every answer in the app already costs: the rating moves, because an
// answer is an answer.
//
// WHAT MAKES IT A MATCH RATHER THAN ANOTHER RUN. Four rules, and all four are
// the same rule: nothing helps you and nothing stops you.
//
//   no hints, because a hint is a coach on the pitch;
//   no lives, so the set is played to the end whatever happens in it. A run
//     that stops on the third mistake cannot produce a result, and a result
//     is the entire point of the exercise;
//   nothing is marked right or wrong until the end, so a question is
//     answered on what the reader knows rather than on how the last one
//     went. The whole review arrives afterwards, which is the one part of
//     practice a match keeps in full: a match nobody learns anything from is
//     a scoreline, and this app is not in the business of scorelines;
//   it is clocked end to end, and the clock is in the record rather than on
//     the screen. There is no countdown and no question is ever taken away.
//
// WHAT IS KEPT. A scoreline, a date, a duration, and what the ten were worth
// before they were answered. Nothing else. Not the questions, not the
// answers: a record of which questions a reader got wrong three months ago is
// a file about a person, and the belief layer already keeps the only part of
// that which is worth keeping, in the reader's own words and on their own
// screen.
//
// THE EXPECTED SCORELINE IS THE ONE THAT MAKES THE OTHER ONE MEAN ANYTHING,
// and it is why it is stored rather than recomputed. Seven of ten says
// nothing by itself: against a chapter the reader owns it is a poor
// afternoon, against one they started last week it is the best result they
// have had. Every question carries a rating and so does the reader, so the
// odds on each of the ten were known before it was asked, and summed they
// are what the reader was expected to take. It cannot be worked out again
// afterwards, because the rating it was computed from has moved since: it is
// a fact about a particular afternoon and it is stored with that afternoon.
import { L } from "./lang"
import { getAllSkills } from "./useSkillRating"
import { CHAPTER_SIZE, chapterOf } from "./skillChapters"
import { getModuleStats } from "./useProgress"

const KEY = "kaus_matches_v1"

// Ten. Sixteen is the training unit and says so on twenty of the twenty-two
// chapter landings, and a match is deliberately shorter than a session: it is
// played at full attention with no lives to spend and no hint to lean on, and
// the last four questions of a sixteen played that way measure stamina rather
// than the chapter. Ten is also a number a reader can hold: seven of ten is a
// result, eleven of sixteen is arithmetic.
export const MATCH_LENGTH = 10

// ── BEING PICKED ────────────────────────────────────────────────────────────
// Nobody is put on before they have trained, which is the one rule that keeps
// this from being a test. Two conditions, and they are deliberately low: the
// point is to keep a reader from walking into a match on their first minute
// in a chapter, not to make the door into an achievement.
//
//   a practice run in this chapter has been finished, so the reader has met
//   the chapter's questions with the coach beside them at least once;
//   and the chapter's skills carry enough answers between them to have
//   measured anything at all.
//
// TRAINED_ANSWERS scales with the chapter rather than being flat. A chapter
// with three skills and one with nine are not the same amount of ground, and
// a flat twelve would mean three answers per skill in one and barely one in
// the other. Four per skill is the same bar useSkillRating uses to call a
// skill measured at all, and it is capped so the biggest chapters do not
// become unreachable.
export const PER_SKILL = 4
export const MAX_TRAINED_ANSWERS = 28

export function answersNeeded(n) {
  const skills = CHAPTER_SIZE[n] || 3
  return Math.min(MAX_TRAINED_ANSWERS, skills * PER_SKILL)
}

// Everything the door needs to know, as one object, so a screen never has to
// work out the arithmetic a second time and reach a different answer.
// `skills` is passed in by callers that already hold getAllSkills(), which is
// most of them, so the whole record is not read twice on one render.
export function readinessFor(n, skills = null) {
  let sk = skills
  if (!sk) { try { sk = getAllSkills() || {} } catch { sk = {} } }
  let answers = 0
  for (const id of Object.keys(sk)) {
    // The skill's chapter, from the resident table and not from the lazy
    // sentence files: this is read during a render and must not wait on a
    // download. See the note on beliefSpine in misconceptions.js for the
    // same lesson learned the hard way.
    if (chapterOf(id) === n) answers += (sk[id].attempts || 0)
  }
  let ranOne = false
  try { ranOne = (getModuleStats(n)?.practiceAttempts || 0) > 0 } catch { ranOne = false }
  const need = answersNeeded(n)
  return { ready: ranOne && answers >= need, answers, need, ranOne }
}


// ── THE RECORD ──────────────────────────────────────────────────────────────
function read() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const v = JSON.parse(raw)
    if (!Array.isArray(v)) return []
    return v.filter(valid)
  } catch { return [] }
}

// Nothing is trusted off disk, the same rule the rating engine follows. A
// match with a score above its total, or a negative duration, would print a
// result that never happened and would sit at the top of a best-of list for
// ever.
function valid(m) {
  return !!m && Number.isInteger(m.n) && m.n >= 1 && m.n <= 22
    && Number.isInteger(m.score) && Number.isInteger(m.total)
    && m.total > 0 && m.score >= 0 && m.score <= m.total
    && typeof m.at === "string" && !Number.isNaN(Date.parse(m.at))
    && (m.ms == null || (typeof m.ms === "number" && Number.isFinite(m.ms) && m.ms > 0))
    // The expectation cannot be negative and cannot exceed the number of
    // questions, since it is a sum of probabilities over exactly that many.
    && (m.exp == null || (typeof m.exp === "number" && Number.isFinite(m.exp)
        && m.exp >= 0 && m.exp <= m.total))
}

// Forty is about four years of monthly matches in every chapter at once. The
// cap is here because a list that only ever grows is a list that one day
// fills the storage the rating lives in.
const KEPT = 40

export function saveMatch({ n, score, total, ms, exp }) {
  const rec = { n: Number(n), score: Number(score), total: Number(total),
                ms: (typeof ms === "number" && Number.isFinite(ms) && ms > 0) ? Math.round(ms) : null,
                // Kept to one decimal, which is the precision it has: it is a
                // sum of ten probabilities and the second decimal of that is
                // noise dressed as rigour.
                exp: (typeof exp === "number" && Number.isFinite(exp) && exp >= 0)
                  ? Math.round(Math.min(exp, Number(total)) * 10) / 10 : null,
                at: new Date().toISOString() }
  if (!valid(rec)) return null
  try {
    const all = [...read(), rec].slice(-KEPT)
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* a blocked store must never cost the reader the match they just played */ }
  return rec
}

export function allMatches() { return read() }

// NEWEST FIRST, AND THE DATE IS NOT ENOUGH ON ITS OWN. This sorted purely on
// the timestamp, which is right until two matches carry the same one, and
// then Array.sort is stable so the ties came back in STORAGE order, which is
// oldest first: "your last match here" printed the first of them. The list is
// appended to in the order matches are played, so the position in it is the
// tie-break, and it is the only one that cannot be wrong.
//
// Two matches to the same millisecond cannot happen to a reader, since a
// match is ten questions. It happened on the first run of the test that found
// this, which is the whole reason the test exists: a thing that cannot happen
// to a person happens immediately to a loop.
export function matchesFor(n) {
  return read()
    .map((m, i) => ({ m, i }))
    .filter(x => x.m.n === Number(n))
    .sort((a, b) => (Date.parse(b.m.at) - Date.parse(a.m.at)) || (b.i - a.i))
    .map(x => x.m)
}

export function lastMatchFor(n) {
  const list = matchesFor(n)
  return list.length ? list[0] : null
}

// THE BEST IS THE HIGHEST SCORE, AND THE CLOCK ONLY BREAKS A TIE. Ranking by
// time would turn the match into a race, which is the one thing this app has
// said all the way through that it is not: the reader is never hurried, and
// the clock is kept because a duration beside a result is information, not
// because quicker is better than right.
export function bestMatchFor(n) {
  const list = matchesFor(n)
  if (!list.length) return null
  return list.reduce((best, m) => {
    if (m.score !== best.score) return m.score > best.score ? m : best
    if (m.ms != null && best.ms != null && m.ms !== best.ms) return m.ms < best.ms ? m : best
    return best
  })
}

// The same rule across every chapter: date first, then position.
export function lastMatch() {
  const list = read()
    .map((m, i) => ({ m, i }))
    .sort((a, b) => (Date.parse(b.m.at) - Date.parse(a.m.at)) || (b.i - a.i))
  return list.length ? list[0].m : null
}

// ── SAYING IT ───────────────────────────────────────────────────────────────
// A scoreline is read as a scoreline, "7 of 10", and never as a percentage.
// Seventy per cent is a mark on a test; seven of ten is a result.
export function sayScore(m) {
  if (!m) return null
  return L(`${m.score} of ${m.total}`, `${m.score} su ${m.total}`)
}

// ── THE RESULT AGAINST THE ODDS ─────────────────────────────────────────────
// The sentence that turns a scoreline into a result. It is deliberately
// about the MARGIN and never about the score: a four out of ten where the
// odds gave the reader two is a better afternoon than an eight where they
// gave eight, and every reader knows that about sport and almost nobody has
// ever been told it about mathematics.
//
// Nothing here consoles and nothing scolds. A result under the odds is said
// plainly and the review underneath does the rest of the work: the one thing
// that would make this screen worthless is a sentence that tries to make a
// bad afternoon feel like a good one, because then no afternoon means
// anything.
export const MARGIN_CLEAR = 1.0   // inside this either way, it was as expected
export const MARGIN_WIDE = 2.5    // past this, it is worth saying out loud

export function sayMargin(m) {
  if (!m || typeof m.exp !== "number" || !m.total) return null
  const margin = m.score - m.exp
  if (margin >= MARGIN_WIDE) return L("Well above what the odds gave you.", "Molto sopra quello che ti davano le probabilità.")
  if (margin >= MARGIN_CLEAR) return L("More than the odds gave you.", "Più di quello che ti davano le probabilità.")
  if (margin > -MARGIN_CLEAR) return L("About what the odds gave you.", "Più o meno quello che ti davano le probabilità.")
  if (margin > -MARGIN_WIDE) return L("Under what the odds gave you.", "Sotto quello che ti davano le probabilità.")
  return L("Well under what the odds gave you.", "Molto sotto quello che ti davano le probabilità.")
}

// Four words for how a match went, and the one thing none of them does is
// pass or fail it. A match is a result, and a result you did not like is a
// reason to train, which is what the screen offers next to it.
export function sayHow(m) {
  if (!m || !m.total) return null
  const f = m.score / m.total
  if (f === 1) return L("Nothing got through", "Non è passato niente")
  if (f >= 0.8) return L("A good day", "Una buona giornata")
  if (f >= 0.6) return L("Held", "Tenuto")
  if (f >= 0.4) return L("A hard one", "Una dura")
  return L("That one got away", "Questa è scappata")
}

// How long ago, in the words a person uses. Not a date: "14 November" makes
// the reader count, and the only thing they want from this figure is whether
// it was recent.
export function sayWhen(at) {
  const t = Date.parse(at)
  if (Number.isNaN(t)) return null
  const days = Math.floor((Date.now() - t) / 86400000)
  if (days <= 0) return L("today", "oggi")
  if (days === 1) return L("yesterday", "ieri")
  if (days < 14) return L(`${days} days ago`, `${days} giorni fa`)
  if (days < 60) return L(`${Math.round(days / 7)} weeks ago`, `${Math.round(days / 7)} settimane fa`)
  const months = Math.round(days / 30)
  return months < 24 ? L(`${months} months ago`, `${months} mesi fa`) : L("a long time ago", "molto tempo fa")
}
