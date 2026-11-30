// ── The question bank, and the sessions built out of beliefs ────────────────
// The bank itself is no longer here. It lives one file per chapter under
// pool/, and this file holds the selection: the three builders that start
// from a BELIEF rather than from a chapter.
//
// They all work the same way now, and the reason is weight. Every one of
// them used to walk all 368 questions, which meant having all 368 in memory,
// which meant 572 KB on the wire before a single one could be chosen. What
// choosing actually reads off a question is small: its wording, its skill,
// its difficulty, and which belief each wrong option carries. That is what
// poolIndex.js holds, about a tenth of the weight, so the choice is made
// against the index and only the chapters the chosen questions live in are
// fetched.
//
// chapterPool.js is re-exported below, so every existing
// `from "./questionPool"` import keeps working.
import { MIS_IDS, beliefSpine, beliefExists } from "./misconceptions"
import { SKILL_CHAPTER } from "./skillChapters"
import { pickAdaptivePool } from "./useSkillRating"
import { POOL_INDEX } from "./poolIndex"
import { loadChapters, loadedChapter } from "./poolLoad"

export { SESSION_LENGTH, getDefaultQuestions, getQuestionsForModules } from "./chapterPool"

// ── reading the index ────────────────────────────────────────────────────────
// A stand-in carries exactly the fields the pickers read: pickAdaptivePool
// wants `skill`, questionBonus wants `why`, and freshnessMap wants `mod` and
// `q` because together they are the key the question memory stores under. So
// the selection can run on these and never touch the real question until one
// has been chosen.
const STANDINS = POOL_INDEX.map(r => ({
  mod: r[0], at: r[1], q: r[2], skill: r[3], difficulty: r[4],
  why: Object.fromEntries(r[5]),
}))

const BY_BELIEF = new Map()
for (const s of STANDINS) {
  for (const id of new Set(Object.values(s.why))) {
    if (!BY_BELIEF.has(id)) BY_BELIEF.set(id, [])
    BY_BELIEF.get(id).push(s)
  }
}

// Can this belief be argued with at all? Answerable from the index, which
// matters: the mistakes panel asks it once per belief while it is drawing
// the list, and a render cannot wait for a chapter to arrive.
export function hasTrapFor(misId) {
  return !!misId && (BY_BELIEF.get(misId) || []).length > 0
}

export function chaptersForBeliefs(ids) {
  const out = new Set()
  for (const id of (ids || [])) {
    for (const s of (BY_BELIEF.get(id) || [])) out.add(s.mod)
  }
  return [...out]
}

// The one call a screen makes before it starts asking for trap questions
// synchronously. It fetches only the chapters those beliefs are asked in,
// which for a reader with four open beliefs is three or four files rather
// than twenty-two.
export function ensureChaptersForBeliefs(ids) {
  return loadChapters(chaptersForBeliefs(ids))
}

export function ensureAllChapters() {
  return loadChapters(STANDINS.map(s => s.mod))
}

// The real question behind a stand-in, or null while its chapter is still on
// the wire. Nothing here ever invents a question: a caller that gets null
// has asked before ensuring, and the dev warning below says so out loud.
function real(stand) {
  const qs = loadedChapter(stand.mod)
  const q = qs && qs[stand.at]
  return q || null
}

function materialise(stands) {
  const out = []
  let missing = 0
  for (const s of stands) {
    const q = real(s)
    if (!q) { missing++; continue }
    out.push({ ...q, mod: s.mod })
  }
  if (missing && typeof import.meta !== "undefined" && import.meta.env && import.meta.env.DEV) {
    console.warn(`[pool] ${missing} question(s) skipped: their chapter was not loaded. ` +
      `Call ensureChaptersForBeliefs() before the synchronous reads.`)
  }
  return out
}

// ── The questions that can settle an argument ────────────────────────────────
// Every wrong option in this bank is mapped to a named belief through
// `why`. That map is read forwards at grading time: this option was
// picked, so this belief is held. This reads it backwards. Given a belief,
// it returns which questions in the entire project put that exact trap on
// the table.
//
// `trapOptions` is a list, because dozens of questions offer the same
// belief through two or three different options and keeping only the first
// makes a learner who picked one of the others look like they missed for
// some unrelated reason. `exclude` exists because the head of this list is
// usually the question that just caught them: handing that back as the
// settling question lets somebody close a belief from ten seconds of
// memory, which is the one thing the dispute is written not to allow.
//
// It stays SYNCHRONOUS. The screens that argue with a belief read it inside
// a render or a useMemo, and the honest way to keep those simple is to fetch
// the chapters first: every caller awaits ensureChaptersForBeliefs() at the
// moment the reader opens the argument.
export function getTrapQuestions(misId, { exclude = [] } = {}) {
  if (!misId) return []
  const skip = new Set(exclude.filter(Boolean))
  const out = []
  for (const s of (BY_BELIEF.get(misId) || [])) {
    if (skip.has(s.q)) continue
    const q = real(s)
    if (!q || !q.why) continue
    const traps = Object.keys(q.why).filter(opt => q.why[opt] === misId)
    if (!traps.length) continue
    out.push({ ...q, mod: s.mod, trapOptions: traps, trapOption: traps[0] })
  }
  // Hardest first, and among equals the one offering the most traps, since a
  // question that can catch several beliefs at once is the sterner test.
  out.sort((a, b) =>
    (b.difficulty || 1) - (a.difficulty || 1) ||
    Object.keys(b.why).length - Object.keys(a.why).length)
  return out
}

// The same list, for a caller that can wait: it fetches what it needs first
// and so can never come back short.
export async function loadTrapQuestions(misId, opts) {
  await ensureChaptersForBeliefs([misId])
  return getTrapQuestions(misId, opts)
}

// ── A session assembled from the belief model ────────────────────────────────
// `getQuestionsForModules` builds a session out of chapters. This builds
// one out of sentences: given the beliefs that are due, in order, it
// returns the questions that actually put those traps on the table,
// hardest first within each belief so that getting past one means
// something.
//
// Two questions per belief at most, so a six-question run covers three
// separate ideas rather than hammering one. When the beliefs do not fill
// the run, the rest comes from the ordinary weakness-biased pool, because
// a session that stops at four questions feels broken even when it is
// finished.
//
// It is a promise now. The beliefs decide which chapters are worth fetching,
// so a six-question run over three beliefs fetches three chapters.
export async function getCaseQuestions(beliefIds = [], { n = 6, skills = [] } = {}) {
  const picked = []
  const seen = new Set()
  await ensureChaptersForBeliefs(beliefIds)
  for (const id of beliefIds) {
    if (picked.length >= n) break
    // The two hardest UNSEEN, not the two hardest and then a filter.
    // Beliefs come due in same-skill pairs, and those pairs are offered by
    // the same two questions, so taking the top two and discarding the
    // duplicates leaves the second belief of every pair with nothing and
    // pads the run instead.
    const trap = getTrapQuestions(id).filter(q => !seen.has(q.q)).slice(0, 2)
    for (const q of trap) {
      if (picked.length >= n) break
      seen.add(q.q)
      picked.push(q)
    }
  }
  // After the beliefs, the skills that have gone quiet. A rating that has
  // drifted down from its own best is not the same complaint as a rating
  // that was always low, and it is the one a reader can do something about
  // in six questions.
  if (picked.length < n && skills.length) {
    let rusty = STANDINS.filter(s => s.skill && skills.includes(s.skill) && !seen.has(s.q))
    rusty.sort((a, b) => skills.indexOf(a.skill) - skills.indexOf(b.skill))
    // And then through the adaptive picker, like the generic branch below.
    // Without it two runs in a row serve the same padding in the same
    // order, which is the one thing the question-memory work is there to
    // stop.
    try { rusty = pickAdaptivePool(rusty, rusty.length) } catch { /* keep the plain order */ }
    const want = rusty.slice(0, n - picked.length)
    await loadChapters(want.map(s => s.mod))
    for (const q of materialise(want)) {
      if (picked.length >= n) break
      if (seen.has(q.q)) continue
      seen.add(q.q)
      picked.push(q)
    }
  }
  if (picked.length < n) {
    const all = STANDINS.filter(s => !seen.has(s.q))
    let filler
    try { filler = pickAdaptivePool(all, all.length) } catch { filler = all }
    const want = filler.slice(0, n - picked.length)
    await loadChapters(want.map(s => s.mod))
    for (const q of materialise(want)) {
      if (picked.length >= n) break
      if (seen.has(q.q)) continue
      seen.add(q.q)
      picked.push(q)
    }
  }
  // Shuffled, so the belief questions are not all at the front and the run
  // does not read as a list of problems followed by padding.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[picked[i], picked[j]] = [picked[j], picked[i]]
  }
  return picked
}

// ── The drill that asks a learner to read a mistake ──────────────────────────
// Every other item in this project asks the learner to produce an answer.
// This one hands them somebody else's wrong answer and asks which belief
// produced it, which is a different act: the wrong idea has to be held at
// arm's length and named, rather than avoided.
//
// It costs no new content. The bank already maps all 826 wrong options to the
// named beliefs behind them; this reads that map and turns one row of it
// into a question. The decoys are drawn from the same skill first and the
// same chapter second, so the choice is between beliefs that could
// plausibly have produced the same wrong answer rather than between one
// plausible sentence and two absurd ones.
//
// `prefer` is the set of beliefs the learner currently holds. Rows for
// those beliefs win the draw, because seeing your own mistake named and
// made by somebody else is the cheapest way to start seeing it from
// outside.
//
// The row is drawn from the index, so the draw itself is free; the one
// chapter the winning row lives in is fetched afterwards.
export async function getDiagnosisItem({ prefer = [], exclude = [] } = {}) {
  const rows = []
  for (const s of STANDINS) {
    for (const opt of Object.keys(s.why)) {
      const id = s.why[opt]
      if (!beliefExists(id)) continue
      if (exclude.includes(`${s.q}::${opt}`)) continue
      rows.push({ stand: s, mod: s.mod, wrong: opt, id })
    }
  }
  if (!rows.length) return null
  const wanted = prefer.length ? rows.filter(r => prefer.includes(r.id)) : []
  const pool = wanted.length ? wanted : rows
  const row = pool[Math.floor(Math.random() * pool.length)]
  await loadChapters([row.mod])
  const q = real(row.stand)
  if (!q) return null

  // The decoys are chosen on the SPINE: which skill a belief corrupts and
  // which chapter takes it apart is all the ladder below reads, and neither
  // of those is a sentence, so the drill can choose without fetching one.
  const mine = beliefSpine(row.id) || { skill: "", mod: 0 }
  const others = MIS_IDS.filter(k => k !== row.id)
  const sameSkill = others.filter(k => (beliefSpine(k) || {}).skill === mine.skill)
  const sameChapter = others.filter(k => mine.mod && (beliefSpine(k) || {}).mod === mine.mod)
  // Two things would make this answerable without reading anything. Decoys
  // taken in catalogue order mean the same belief always arrives with the
  // same two companions; and decoys never drawn from the reader's own open
  // list, while the answer always is, let anybody who has read the belief
  // map pick the sentence they recognise as theirs and score full marks.
  // So the ladder is shuffled and the held beliefs are offered as decoys
  // too.
  const shuffle = arr => {
    const a = [...arr]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  const heldDecoys = shuffle(others.filter(k => prefer.includes(k)))
  const ladder = [...shuffle(sameSkill), ...heldDecoys, ...shuffle(sameChapter), ...shuffle(others)]
  const decoys = []
  for (const k of ladder) {
    if (decoys.length >= 2) break
    if (decoys.includes(k)) continue
    decoys.push(k)
  }
  const choices = [row.id, ...decoys]
  // The answer must not always sit in the same slot.
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[choices[i], choices[j]] = [choices[j], choices[i]]
  }
  return {
    key: `${q.q}::${row.wrong}`,
    question: q.q,
    mod: row.mod,
    wrong: row.wrong,
    correctAnswer: q.options[q.correct],
    id: row.id,
    choices,
    // The question's own figure travelled no further than this function, so
    // the drill was asking the reader to judge an answer to a question it was
    // showing them half of. Every other place in the app that puts a question
    // on screen draws its picture; this one could not, because the picture was
    // not in what it was handed.
    visual: q.visual || null,
    viz: q.viz || null,
    skill: q.skill || null,
  }
}

// skillChapters.js maps every skill tag in the bank to the chapter it is
// asked in, and the skills page groups its figure by that map. The map is
// derived from the bank, so it can only fall out of date when a question is
// added and the map is not regenerated. The check reads the index, so it
// costs nothing and still covers every chapter.
if (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.DEV) {
  const orphans = []
  for (const s of STANDINS) {
    if (s.skill && SKILL_CHAPTER[s.skill] === undefined && !orphans.includes(s.skill)) {
      orphans.push(s.skill)
    }
  }
  if (orphans.length) {
    console.warn("[skillChapters] skill tags with no chapter, regenerate the map:", orphans)
  }
}
