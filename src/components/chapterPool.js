// ── One chapter of questions, and a session dealt out of it ──────────────────
// The two ways a session is built out of CHAPTERS, which is the common one:
// a chapter's own practice run, and a cross-training run spanning several.
// Neither of them needs to know a single thing about beliefs, so neither of
// them loads the belief index: opening a chapter now costs that chapter and
// the picker, about 30 KB, where it used to cost the whole 572 KB bank.
//
// The belief-driven builders live in questionPool.js, which re-exports
// everything here so that `from "./questionPool"` keeps working.
import { pickAdaptivePool, getAllSkills, matchupFor } from "./useSkillRating"
// Only the match uses this, as a tie-breaker between two equally fair
// questions. See getMatchQuestions at the foot of this file.
import { freshnessMap } from "./useQuestionMemory"
import { loadChapter, loadChapters, loadedChapter } from "./poolLoad"

// Cross-Training builds a shuffled question pool spanning ANY set of
// modules (one chapter, a whole discipline, several disciplines at once).
// Each question is tagged with the module it came from (`mod`) so that,
// once the session ends, XP and the module's own completion figure are
// credited back to the exact chapter each question belongs to: a mixed
// session still updates per-chapter progress correctly, it just updates
// several chapters instead of one. Exported so Home.jsx can build a pool
// without knowing how the bank is shaped.
//
// It returns a promise now: the chapters the session spans are fetched
// first, and only those. Home.jsx already awaited this call, so nothing
// changed at the other end.
//
// SIXTEEN, LIKE EVERY OTHER RUN IN THIS APP.
// This handed back the WHOLE pool of every chapter chosen. Measured on a
// two-terrain pick: "1/192" above the first question, a progress bar that
// moves half a percent per answer, and a points target of 2596. Nothing
// promises 192 anywhere, the three lives end the run long before it, and
// the completion screen then reports "question 5 of 192". A chapter run is
// capped at sixteen on purpose and says so in those words on the landing
// page; a mixed run is the same unit of work drawn from more places, so it
// is the same number. The pool it is drawn FROM is still every question in
// every chapter chosen, which is what makes two runs over the same terrain
// different runs.
// The weakest skill these terrains actually ask about, and the question on
// it the reader is least likely to take. Not getWeakestSkill(), which reads
// the whole record: a run over Geometry should not end on a skill from
// Probability just because that is where the reader is thinnest.
// matchupFor is the one place the odds are computed, so the question picked
// here and the odds printed on it cannot disagree.
function pickBoss(pool) {
  let skills = {}
  try { skills = getAllSkills() || {} } catch { return null }
  const asked = new Set(pool.map(q => q.skill).filter(Boolean))
  let weakest = null
  for (const id of Object.keys(skills)) {
    if (!asked.has(id)) continue
    if (!weakest || skills[id].rating < skills[weakest].rating) weakest = id
  }
  if (!weakest) return null
  const cands = pool.filter(q => q.skill === weakest)
  if (!cands.length) return null
  // Lowest expected score is the hardest one FOR THIS READER, which is not
  // the same as the highest difficulty once their rating is in the middle
  // of the table.
  let best = null, bestE = 2
  for (const q of cands) {
    let e = 0.5
    try { e = matchupFor(weakest, q.difficulty || 1).expected } catch { /* no record */ }
    if (e < bestE) { bestE = e; best = q }
  }
  if (!best) return null
  // Marked on a COPY, so nothing in the loaded chapter cache carries a flag
  // from a run that is over.
  //
  // AND THE SOURCE COMES BACK WITH IT, WHICH IS NOT A DETAIL. The copy is a
  // new object, so `pool.filter(q => q !== boss)` matched nothing and the
  // question the run was going to end on stayed in the pool it was meant to
  // have been taken out of. A chapter run could therefore ask the same
  // question twice, once in the middle and once as the held-back last one,
  // and it has been able to do that for as long as the held-back last one
  // has existed. It needs the adaptive picker to draw that one question out
  // of twenty-odd and both copies carry different __pid by the time
  // PracticeSession sees them, so nothing ever noticed.
  //
  // HOW IT WAS FOUND, because it says something about method: not by a
  // probe. The warm-up added below had the same shape of mistake, filtering
  // on a field the objects do not carry at this stage, and that one WAS
  // caught at once by a probe that dealt twenty runs and found them all two
  // questions long. Fixing it meant reading the boss filter beside it, and
  // the boss filter was wrong in the same way and had been for rounds.
  // A probe finds the fault it was pointed at; the one next to it is found
  // by reading what the fault was sitting beside.
  return { q: { ...best, __boss: true, __bossSkill: weakest }, src: best }
}

// ── THE FIRST ONE ───────────────────────────────────────────────────────────
// A RUN HAD NO WARM-UP AND NOBODY TRAINS THAT WAY. Every session in this app
// opened on a question picked by the same weakness-biased engine as the rest
// of it, which means a reader coming back after two weeks met something at
// the edge of what they can do as the first thing they saw. No athlete starts
// a session at full intensity, and nobody who has been away starts there at
// all: a session has a shape, and the shape begins with something you own.
//
// So the first question is drawn from the reader's STRONGEST measured skill
// among the ones this chapter asks about, and within that skill the question
// they are most likely to take. It is the mirror image of pickBoss at the
// other end, and it uses the same matchupFor, so the two ends of a run are
// chosen by one piece of arithmetic.
//
// IT COSTS A SLOT RATHER THAN ADDING ONE: sixteen stays sixteen, because the
// count is promised on every chapter landing. A reader with no record has no
// strongest skill and no warm-up, and their run is exactly what it was.
//
// MEASURED, NOT ASSUMED: a skill needs four answers behind it to be the
// strongest anything. Below that the rating is still mostly the 1000
// everybody starts at, and opening on a skill the reader has met once is not
// a warm-up, it is a coin toss with a friendly name.
const WARMUP_MIN_ATTEMPTS = 4

function pickWarmUp(pool, exclude) {
  let skills = {}
  try { skills = getAllSkills() || {} } catch { return null }
  const asked = new Set(pool.map(q => q.skill).filter(Boolean))
  let best = null
  for (const id of Object.keys(skills)) {
    if (!asked.has(id)) continue
    if ((skills[id].attempts || 0) < WARMUP_MIN_ATTEMPTS) continue
    if (!best || skills[id].rating > skills[best].rating) best = id
  }
  if (!best) return null
  const cands = pool.filter(q => q.skill === best && q !== exclude)
  if (!cands.length) return null
  // Highest expected score is the one this reader is most likely to take,
  // which is not the same as the lowest difficulty once their rating is
  // somewhere in the middle of the table.
  let pick = null, bestE = -1
  for (const q of cands) {
    let e = 0.5
    try { e = matchupFor(best, q.difficulty || 1).expected } catch { /* no record */ }
    if (e > bestE) { bestE = e; pick = q }
  }
  if (!pick) return null
  // A copy, and the source with it, for the reason written out in pickBoss.
  return { q: { ...pick, __warm: true, __warmSkill: best }, src: pick }
}

export async function getQuestionsForModules(moduleNumbers, { n = 16 } = {}) {
  const nums = Array.from(moduleNumbers || [])
  // Fetched in parallel, then read back out of the cache one chapter at a
  // time. Reading the cache rather than the returned array is what keeps
  // `mod` attached to the right questions: loadChapters removes duplicates,
  // so its result is not positionally the same list that went in.
  await loadChapters(nums)
  const pool = []
  for (const n of nums) {
    for (const q of (loadedChapter(n) || [])) pool.push({ ...q, mod: n })
  }
  // Weakness-biased selection instead of a pure shuffle, on the same
  // grounds as getDefaultQuestions below: a Cross-Training session should
  // still lean toward whatever the student is weakest at, across every
  // chapter it spans. Home.jsx only checks that the returned array is not
  // empty before starting a session, and a terrain always holds more than
  // one question, so the cap can never make that check fail. The result is
  // deliberately
  // NOT difficulty-sorted: PracticeSession picks live, question by
  // question, based on how the session is actually going. Falls back to a
  // plain shuffle if the adaptive engine throws, so Cross-Training can
  // never fail to start.
  const want = Math.min(n, pool.length)
  try {
    // ── THE LAST ONE ─────────────────────────────────────────────────────
    // A mixed run ends on the hardest thing in it rather than on whatever
    // the shuffle had left over. (It is not THE MATCH: that is a different
    // run with different rules and it lives in matches.js and
    // getMatchQuestions below. This sentence used to say a mixed run was
    // the match, which was true of the metaphor and is now false of the
    // app.) The last
    // question is drawn from the weakest skill the chosen terrains ask
    // about, at the rating the reader is least likely to beat, and the
    // session announces it as such before asking it.
    // It costs a slot rather than adding one: sixteen stays sixteen,
    // because the count is promised on the landing page.
    // A reader with no record has no weakest skill, so there is no last
    // one either, and the run is exactly what it was before.
    // The same shape a chapter run has, over whatever terrains were chosen:
    // the strongest skill among all of them opens, the weakest closes.
    const boss = pickBoss(pool)
    const warm = want > 2 ? pickWarmUp(pool, boss && boss.src) : null
    const taken = new Set([boss && boss.src, warm && warm.src].filter(Boolean))
    const ends = (warm ? 1 : 0) + (boss ? 1 : 0)
    if (ends && want > ends) {
      const middle = pickAdaptivePool(pool.filter(q => !taken.has(q)), Math.max(0, want - ends))
      return [...(warm ? [warm.q] : []), ...middle, ...(boss ? [boss.q] : [])]
    }
    return pickAdaptivePool(pool, want)
  } catch (e) {
    console.warn("Adaptive pool selection failed, using plain shuffle:", e)
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]]
    }
    return pool.slice(0, want)
  }
}

// How many questions one chapter's practice session deals. Twenty of the
// twenty-two chapter landings say "sixteen" out loud, so the number lives
// here once rather than being whatever the bank happens to hold.
export const SESSION_LENGTH = 16

// Default questions for modules without specific ones
export async function getDefaultQuestions(n) {
  // The chapter's own file, and nothing else. `mod` is not stamped on
  // these, and it no longer matters to the question memory either way:
  // that memory keys on the question's text alone, so a question met in a
  // chapter run and the same question met in a mixed run now share one
  // record. See the note on questionKey in useQuestionMemory.js.
  // NOT WRAPPED IN A CATCH, ON PURPOSE. A chapter whose file does not
  // arrive is a different thing from a chapter with nothing in it, and the
  // placeholder below says "being added", which would be a lie about a
  // download that failed. The rejection travels to Module.jsx, which has a
  // screen for it and a button that really does try again.
  const own = await loadChapter(n)
  const pool = (own && own.length) ? own : [
    { type:"mcq", q:`This is a practice question for chapter ${n}.`,
      options:["Option A","Option B","Option C"], correct:0,
      explanation:"Practice questions for this chapter are being added." },
  ]
  // Weakness-biased pool, NOT pre-sorted easy to hard. A fixed ramp would
  // decide difficulty once, before the session even starts.
  // PracticeSession picks live, question by question, moving difficulty up
  // on a correct streak and back down on a miss (see pickAdaptivePool in
  // useSkillRating.js). Falls back to the original order if the adaptive
  // engine throws, so a module can never fail to open because of it.
  //
  // AND IT IS SIXTEEN, WHATEVER THE BANK HOLDS. Every chapter landing in
  // the project promises "sixteen questions, three lives" in those words,
  // and until the bank was deepened the promise was kept by accident:
  // there were exactly sixteen questions in each chapter, so dealing the
  // whole pool dealt sixteen. That also meant a second run through a
  // chapter met the same sixteen in a different order, and the adaptive
  // picker had nothing left to choose between.
  //
  // With a deeper bank the cap is what makes the depth worth having: the
  // session stays the length it says it is, and WHICH sixteen is decided
  // by the weakness scoring, the belief bonus and the freshness map that
  // pickAdaptivePool already runs, so coming back a second time is a
  // different sixteen rather than the same list reshuffled.
  try {
    // A CHAPTER RUN ENDS ON ITS OWN WEAKEST SKILL, the same way a mixed one
    // does. Here it is the weakest of the handful of skills this chapter
    // teaches, which is the honest close of a run that was about this
    // chapter: whatever you are still thinnest at in here, at the rating
    // you are least likely to beat. No record, no weakest skill, no last
    // one, and the run is exactly what it was.
    // A RUN WITH A SHAPE: something you own, the work, and the hardest thing
    // in here. The two ends are chosen by matchupFor and the middle by the
    // adaptive picker, and both ends cost a slot rather than adding one.
    // Either end can be absent, for a reader with no record or a chapter
    // with too few questions, and the run is simply shorter at that end.
    const want = Math.min(SESSION_LENGTH, pool.length)
    const boss = pickBoss(pool)
    const warm = want > 2 ? pickWarmUp(pool, boss && boss.src) : null
    const taken = new Set([boss && boss.src, warm && warm.src].filter(Boolean))
    const ends = (warm ? 1 : 0) + (boss ? 1 : 0)
    if (ends && want > ends) {
      const middle = pickAdaptivePool(pool.filter(q => !taken.has(q)), want - ends)
      return [...(warm ? [warm.q] : []), ...middle, ...(boss ? [boss.q] : [])]
    }
    return pickAdaptivePool(pool, want)
  } catch (e) {
    console.warn("Adaptive question selection failed, using default order:", e)
    return pool.slice(0, SESSION_LENGTH)
  }
}

// ── THE MATCH'S OWN TEN ─────────────────────────────────────────────────────
// A DIFFERENT PICK FROM EVERY OTHER RUN IN THE APP, AND THE DIFFERENCE IS THE
// WHOLE POINT. Every pool above is weakness-biased: pickAdaptivePool leans
// toward whatever the reader is thinnest at, because that is what training is
// for. A match is not training. It has to be able to say "this is how I stand
// in this chapter", and a set drawn from the reader's three worst skills
// cannot say that about a chapter with nine. It would also mean the better a
// reader got, the harder their matches, so the scoreline could never improve
// and the record would be worthless.
//
// So the match is REPRESENTATIVE. Two rules:
//
//   round robin by skill, so the chapter's skills are covered one each before
//   any of them is asked twice. Ten questions over a nine-skill chapter means
//   nine different skills and one repeat, rather than four questions about
//   the discriminant;
//
//   and within a skill, the question nearest an even contest. matchupFor
//   gives the odds the rating engine itself pays out on, and the one picked
//   is the one whose expected score is closest to a coin toss. Not the
//   hardest, which would make a match a wall, and not the easiest, which
//   would make it a formality. A fixture is against somebody near your level.
//
// Freshness breaks ties: of two questions equally close to even, the one the
// reader has seen least recently. It is a tie-breaker and not a filter,
// because a chapter whose questions have all been met should still produce a
// match rather than nothing.
// A FIXTURE HAS NO WARM-UP AND NO LAST ONE, and leaving both out is the
// point rather than an omission. You warm up BEFORE a game, not inside it,
// and a set whose first question was chosen to be easy and whose last was
// chosen to be hard is not ten questions about a chapter, it is a ramp. The
// ten here are chosen by one rule from end to end.
export async function getMatchQuestions(n, { length = 10 } = {}) {
  const own = await loadChapter(n)
  const pool = (own || []).filter(q => q && (!q.type || q.type === "mcq" || q.type === "numeric"))
  if (!pool.length) return []
  // freshnessMap returns a Map KEYED BY THE QUESTION OBJECT, not by id. It is
  // read with .get here for that reason; an index by __pid comes back
  // undefined for every question and the tie-break silently stops working.
  let fresh = null
  try { fresh = freshnessMap(pool) } catch { fresh = null }
  const freshOf = q => { try { return fresh?.get(q) ?? 0 } catch { return 0 } }
  const evenness = (q) => {
    // Distance from an even contest. No record on the skill means no odds to
    // read, and 0.5 is the honest assumption: a skill nobody has answered is
    // neither a formality nor a wall.
    let e = 0.5
    try { if (q.skill) e = matchupFor(q.skill, q.difficulty || 2).expected } catch { /* no record */ }
    return Math.abs(e - 0.5)
  }
  // Grouped by skill, each group sorted so the front of it is the fairest
  // contest in that skill. An untagged question is its own group under "",
  // which keeps a chapter whose questions carry no skills working.
  const bySkill = new Map()
  for (const q of pool) {
    const k = q.skill || ""
    if (!bySkill.has(k)) bySkill.set(k, [])
    bySkill.get(k).push(q)
  }
  for (const list of bySkill.values()) {
    list.sort((a, b) => {
      const d = evenness(a) - evenness(b)
      if (Math.abs(d) > 0.001) return d
      // freshnessMap scores a question by how long since it was last met, so
      // the higher score is the staler question, which is the one to ask.
      return freshOf(b) - freshOf(a)
    })
  }
  // THE SKILLS ARE VISITED IN A SHUFFLED ORDER, not in the order the chapter
  // file happens to list them. A fixed order would mean the first question of
  // every match in a chapter was about the same skill for ever, which is a
  // pattern a reader learns instead of a chapter they are tested on.
  const keys = [...bySkill.keys()]
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]]
  }
  const out = []
  let round = 0
  while (out.length < Math.min(length, pool.length)) {
    let tookOne = false
    for (const k of keys) {
      if (out.length >= length) break
      const list = bySkill.get(k)
      if (list.length > round) { out.push(list[round]); tookOne = true }
    }
    // Nothing left at this depth in any skill: the chapter is smaller than
    // the match wants, and the match is the size of the chapter.
    if (!tookOne) break
    round += 1
  }
  return out
}
