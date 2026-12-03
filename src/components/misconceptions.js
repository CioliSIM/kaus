// ── misconceptions.js ─────────────────────────────────────────────────────────
// The catalogue of named beliefs.
//
// useSkillRating.js remembers SKILLS: an Elo per skill, updated by
// recordAnswer() on every practice answer. What a score cannot say is WHAT
// IS BELIEVED. "Weak at sign-analysis" is a score; "the solution of
// x² − 4 > 0 lies between the roots" is a sentence, and it is the sentence
// that can be argued with.
//
// The sentence is available because every wrong option in this app is a
// NAMED slip rather than a plausible-looking number. Most apps throw that
// away at grading time, because their distractors mean nothing. Here each
// one is evidence about a specific belief, and this file is the vocabulary
// that evidence is written in.
//
// Each entry:
//   id     stable key, also the key the learner model stores against
//   you    the belief in the learner's own voice, present tense. This is
//          what the page prints, so it has to be a claim a person could
//          argue with, never a topic ("area and length") and never a grade
//          ("weak at ...").
//   but    the one line that breaks it. Not a rule to memorise: the reason.
//   skill  the skill id (useSkillRating.js) this belief corrupts, so the
//          two models can be read side by side.
//   fix    where in Learn the belief is taken apart: { mod, slide, what }.
//          `mod` is the module number used by PRACTICE_QUESTIONS and
//          MODULE_MAP.
//
// A misconception is only listed when a real wrong option encodes it. Not
// every wrong answer earns an entry: misreading which root was asked for is
// a slip, not a belief, and inventing a belief out of it would make the map
// say things the evidence never showed.
//
// Ids are shared across modules ON PURPOSE. `root-is-the-constant` is
// offered by a Quadratic question and an Inequalities question, and a
// learner who holds it trips on both, which is the first thing this model
// can show that a per-skill score structurally cannot.
//
// ── WHERE THE SENTENCES LIVE NOW ─────────────────────────────────────────────
// They used to be in this file, all 330 of them, and because the home page
// imports this module to draw a belief card they travelled in the home's own
// chunk: 172 KB, a fifth of everything a first visit downloads, for sentences
// a reader holding no beliefs never sees.
//
// So the file split in two. The SPINE, which is every id with the skill it
// corrupts and the chapter that takes it apart, is generated into
// beliefSpine.js and stays resident: it is what grouping, counting, and
// checking that a tag is real actually need. The SENTENCES are in
// beliefs/bN.js, one file per chapter, and arrive when a belief is about to
// be shown.
//
// The one thing a caller has to do differently: a sentence that has not been
// fetched is not there yet, so `getMisconception` returns null and the
// screens that print beliefs call `ensureBeliefs(ids)` first, in the effect
// or the handler that already knows which beliefs it is about to show. Code
// that only needs the skill or the chapter calls `beliefSpine(id)` and never
// waits for anything.
import { isIt, LANG_EVT } from "./lang"
import { ensureItalianBeliefs, italianBelief } from "./beliefsIt"
import { BELIEF_SPINE } from "./beliefSpine"

// Every id, for iteration and for validating tags at build time.
export const MIS_IDS = Object.keys(BELIEF_SPINE)

// { skill, mod } for any belief, with no fetching. The two things other
// models need in order to line a belief up beside a rating or a chapter.
export function beliefSpine(id) {
  const r = BELIEF_SPINE[id]
  return r ? { skill: r.s, mod: r.m } : null
}

export function beliefExists(id) {
  return !!id && Object.prototype.hasOwnProperty.call(BELIEF_SPINE, id)
}

// ── fetching the sentences ───────────────────────────────────────────────────
const loaded = new Map()      // chapter number -> { id: entry }
const inflight = new Map()
// Chapters whose fetch came back with nothing. KEPT SEPARATELY FROM `loaded`
// on purpose: a screen waiting for a sentence has two quite different things
// to say, and it had been guessing between them on a four second timer. On a
// slow connection that timer announced a failure over a file that was still
// coming, and then the sentences appeared underneath the announcement. Now
// the loader says which happened and the screens repeat it.
const failed = new Set()
const waiting = new Set()     // listeners, so a screen can redraw when text lands

function announce() {
  for (const fn of waiting) { try { fn() } catch { /* a listener must not break a fetch */ } }
}

export function onBeliefsLoaded(fn) {
  waiting.add(fn)
  return () => waiting.delete(fn)
}

// A FAILED FETCH IS CACHED AS NOTHING AT ALL, not as a chapter with no
// beliefs in it. The first version stored `{}` on failure, which made
// `beliefsReady` answer true for a chapter whose sentences had never
// arrived: the screen stopped waiting, printed no belief, and never asked
// again for the rest of the page. Storing nothing keeps readiness honest,
// lets the next screen that needs those sentences try again, and costs one
// retry on the way, which is a no-op in a browser that has already written
// the failed fetch off (see the note in poolLoad.js, where it was measured)
// and worth its four tenths of a second in the ones that have not.
async function fetchBeliefs(k) {
  try {
    const m = await import(`./beliefs/b${k}.js`)
    return (m && m.BELIEFS) || {}
  } catch (first) {
    await new Promise(r => setTimeout(r, 450))
    const m = await import(`./beliefs/b${k}.js`)
    return (m && m.BELIEFS) || {}
  }
}

function loadChapter(mod) {
  const k = Number(mod)
  if (loaded.has(k)) return Promise.resolve(loaded.get(k))
  if (inflight.has(k)) return inflight.get(k)
  const p = fetchBeliefs(k)
    .then(t => isIt() ? ensureItalianBeliefs(k).then(() => t) : t)
    .then(t => {
      loaded.set(k, t)
      inflight.delete(k)
      announce()
      return t
    })
    .catch(e => {
      inflight.delete(k)
      failed.add(k)
      console.warn(`[beliefs] chapter ${k} did not arrive`, e)
      // Nothing to draw, and the callers all treat a missing sentence as
      // nothing to draw. Resolving rather than rejecting is what keeps one
      // missing chapter out of the way of the others in the same screen.
      // The chapter is remembered as FAILED rather than as empty, which is
      // what lets a screen say "did not arrive" only when that is true.
      announce()
      return {}
    })
  inflight.set(k, p)
  return p
}

export function chaptersForBeliefIds(ids) {
  const out = new Set()
  for (const id of (ids || [])) {
    const r = BELIEF_SPINE[id]
    if (r) out.add(r.m)
  }
  return [...out]
}

// Called by a screen before it prints beliefs. Fetches only the chapters
// those beliefs belong to, which for a reader with four open beliefs is
// three files of about six kilobytes.
export function ensureBeliefs(ids) {
  return Promise.all(chaptersForBeliefIds(ids).map(loadChapter))
}

export function ensureAllBeliefs() {
  const all = new Set()
  for (const id of MIS_IDS) all.add(BELIEF_SPINE[id].m)
  return Promise.all([...all].map(loadChapter))
}

export function beliefsReady(ids) {
  return chaptersForBeliefIds(ids).every(m => loaded.has(m))
}

// True once a chapter holding one of these beliefs has come back empty. The
// difference between "the sentences are on their way" and "the sentences are
// not coming", which is the difference between asking a reader to wait and
// asking them to reload.
export function beliefsFailed(ids) {
  return chaptersForBeliefIds(ids).some(m => failed.has(m))
}

// The whole entry, or null while its chapter is still on the wire. Null is
// the honest answer: every caller in this project already treats a missing
// belief as nothing to draw, so a sentence never appears half written.
export function getMisconception(id) {
  const r = BELIEF_SPINE[id]
  if (!r) return null
  const t = loaded.get(r.m)
  return italianBelief(id, (t && t[id]) || null)
}

// Switching to Italian with chapters of beliefs already here: fetch their
// Italian and let the screens that are listening redraw.
try {
  window.addEventListener(LANG_EVT, () => {
    if (!isIt()) return
    Promise.all([...loaded.keys()].map(ensureItalianBeliefs)).then(announce)
  })
} catch { /* no window in a test */ }

// ── Reading a question's tags ────────────────────────────────────────────────
// A tagged question carries `why`, a map from OPTION TEXT to misconception
// id. Keyed by text rather than by index on purpose: several question
// components in this project shuffle their options at mount, and an
// index-keyed map would silently attach the wrong belief to the wrong answer
// the moment it ran anywhere but here.
//
// Two readings are needed, and they are not the same:
//   offeredBy(q)          every belief this question could catch, so its
//                         correct answer is evidence AGAINST all of them
//   tagForOption(q, text) the belief the learner actually acted on
//
// Both only ask whether a tag names a real belief, so both read the spine and
// neither waits for a sentence.

export function offeredBy(q) {
  if (!q || !q.why) return []
  const out = []
  for (const id of Object.values(q.why)) {
    if (id && beliefExists(id) && !out.includes(id)) out.push(id)
  }
  return out
}

export function tagForOption(q, optionText) {
  if (!q || !q.why || optionText == null) return null
  const id = q.why[optionText]
  return id && beliefExists(id) ? id : null
}
