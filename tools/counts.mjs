// ── THE FOUR NUMBERS THE SITE SAYS ABOUT ITSELF ──────────────────────────────
// The meta description, the social card, the home page and the README all
// quote counts of the question bank. They were written by hand and they drifted:
// the card said 352 questions when the bank held 368, and the home page said
// 826 tagged wrong options when it held 855. A number a reader can check is
// worse than no number when it is wrong, and these are the first thing anyone
// sees when the link is pasted anywhere.
//
// So they are counted from the bank itself, here, and everything that prints
// them reads them from one generated file. The same pass builds the SELECTION
// INDEX the app chooses questions with, for the same reason: two files that
// have to agree with the bank are two files that have to be rebuilt the
// moment it changes. Run `node tools/sync-counts.mjs` after touching any
// chapter; the build refuses to go out of date silently.
//
// The loading goes through VITE, not through Node's own loader and not
// through a second bundler. The project writes its imports without file
// extensions, which Node will not resolve, and vite is the thing that
// already knows how to resolve them exactly as the app does. Anything else
// would be counting a slightly different build.
import { createServer } from 'vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(HERE, '..')

// Every chapter file, loaded through vite exactly as the app loads it.
export async function loadBank() {
  const dir = path.join(ROOT, 'src/components/pool')
  const numbers = fs.readdirSync(dir)
    .filter(f => /^ch\d+\.js$/.test(f))
    .map(f => Number(f.match(/\d+/)[0]))
    .sort((a, b) => a - b)
  const server = await createServer({
    root: ROOT, logLevel: 'silent', configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  const beliefDir = path.join(ROOT, 'src/components/beliefs')
  const beliefFiles = fs.existsSync(beliefDir)
    ? fs.readdirSync(beliefDir).filter(f => /^b\d+\.js$/.test(f))
        .map(f => Number(f.match(/\d+/)[0])).sort((a, b) => a - b)
    : []
  const chapters = {}
  const beliefs = {}
  let practice
  try {
    for (const n of numbers) {
      const mod = await server.ssrLoadModule(`/src/components/pool/ch${n}.js`)
      chapters[n] = mod.Q || []
    }
    // The catalogue is one file per chapter too, and it is read here rather
    // than through misconceptions.js so that the count and the spine both
    // come from the sentences themselves.
    for (const n of beliefFiles) {
      const mod = await server.ssrLoadModule(`/src/components/beliefs/b${n}.js`)
      for (const id of Object.keys(mod.BELIEFS || {})) beliefs[id] = mod.BELIEFS[id]
    }
    // `blindable` decides whether a question may be answered by typing
    // rather than picking. The README quotes how many there are, so it is
    // asked rather than counted a second way here.
    practice = await server.ssrLoadModule('/src/components/PracticeSession.jsx')
  } finally {
    await server.close()
  }
  return { numbers, chapters, beliefFiles, beliefs, blindable: practice?.blindable }
}

export async function siteCounts(bank) {
  const { numbers, chapters: P, beliefs, blindable } = bank || await loadBank()
  const chapters = numbers.length
  let questions = 0, wrong = 0, tagged = 0, typable = 0
  for (const n of numbers) {
    for (const q of P[n]) {
      questions++
      if (typeof blindable === 'function' && blindable(q)) typable++
      const opts = q.options || []
      const correct = opts[q.correct]
      for (const o of opts) {
        if (o === correct) continue
        wrong++
        if (q.why && q.why[o]) tagged++
      }
    }
  }
  return { chapters, questions, wrongOptions: wrong, taggedWrongOptions: tagged,
           beliefs: Object.keys(beliefs).length, typable }
}

// ── the selection index ──────────────────────────────────────────────────────
// Choosing which questions a session deals needs five things off each one:
// which chapter it is in, its wording (which is its identity in the question
// memory), the skill it trains, how hard it is, and which belief each wrong
// option carries. Everything else, the explanation, the walkthrough, the
// picture, is what makes the bank heavy, and none of it is read until a
// question is on screen.
export function poolIndexSource(bank) {
  const { numbers, chapters: P } = bank
  const rows = []
  for (const n of numbers) {
    P[n].forEach((q, i) => {
      const why = q.why && typeof q.why === 'object'
        ? Object.keys(q.why).map(opt => [opt, q.why[opt]])
        : []
      rows.push([n, i, q.q || '', q.skill || '', q.difficulty || 0, why])
    })
  }
  return `// ── GENERATED FILE, DO NOT EDIT BY HAND ──────────────────────────────────────
// Written by \`node tools/sync-counts.mjs\`. One row per question:
//
//   [ chapter, position in that chapter, wording, skill, difficulty,
//     [ [wrong option, the belief it carries], ... ] ]
//
// The wording is here because it is the key the question memory stores under
// (see questionKey in useQuestionMemory.js), so freshness can be weighed
// without opening a single chapter. questionPool.js selects against these
// rows and fetches only the chapters the winners live in.
export const POOL_INDEX = ${JSON.stringify(rows)}
`
}

export function countsFileSource(c) {
  return `// ── GENERATED FILE, DO NOT EDIT BY HAND ──────────────────────────────────────
// Written by \`node tools/sync-counts.mjs\`, which counts the question bank
// itself. Every place the site states one of these numbers out loud reads it
// from here, so the claim and the bank cannot drift apart again. The build
// recounts and fails if this file is stale.
export const SITE_COUNTS = {
  chapters: ${c.chapters},
  questions: ${c.questions},
  wrongOptions: ${c.wrongOptions},
  taggedWrongOptions: ${c.taggedWrongOptions},
  beliefs: ${c.beliefs},
  typable: ${c.typable},
}
`
}

// ── the one belief the home page demonstrates ────────────────────────────────
// THE PITCH CANNOT DEPEND ON A FETCH. The home page shows one named mistake,
// worked, as the single demonstration of the thing no other maths app does:
// a wrong option that says what you were thinking. It is chosen by hand, it
// is the same one for everybody, and it is on the page before a reader has
// answered anything.
//
// When the catalogue became one file per chapter, that block started reading
// a sentence that only arrives once a reader HAS a belief, so for every first
// visit it read null and rendered nothing. The strongest argument on the page
// was missing from the only page that makes it, and nothing failed loudly.
//
// Generating it fixes both halves: the sentence is resident, so the block is
// unconditional and costs no request, and it is still the catalogue's own
// wording rather than a second copy that can drift, because this file writes
// it from beliefs/bN.js and `--check` fails the build when the two differ.
export const SHOWCASE_ID = "average-describes-a-single-trial"

export function showcaseSource(bank) {
  const b = (bank.beliefs || {})[SHOWCASE_ID]
  if (!b || !b.you || !b.but) {
    throw new Error(`showcase belief "${SHOWCASE_ID}" is missing from the catalogue, or has no you/but`)
  }
  return `// ── GENERATED FILE, DO NOT EDIT BY HAND ──────────────────────────────────────
// Written by \`node tools/sync-counts.mjs\`, copied from the catalogue entry
// in src/components/beliefs/bN.js. Edit it THERE: the build checks that this
// file still says what the catalogue says.
//
// One belief, resident, because the home page shows it to everybody as the
// worked example of a named mistake. Every other sentence in the catalogue
// arrives only when a reader has that belief.
export const SHOWCASE_BELIEF = ${JSON.stringify({ id: SHOWCASE_ID, you: b.you, but: b.but }, null, 2)}
`
}

// ── the belief spine ─────────────────────────────────────────────────────────
// What code needs about a belief WITHOUT its sentences: which skill it
// corrupts and which chapter takes it apart. Grouping the beliefs page by
// chapter, counting them, checking that a tag is real and drawing decoys for
// the diagnosis drill all run on this and nothing else, so it is the only
// part of the catalogue that has to be resident.
export function beliefSpineSource(bank) {
  const { beliefs } = bank
  const rows = {}
  for (const id of Object.keys(beliefs)) {
    const b = beliefs[id] || {}
    rows[id] = { s: b.skill || "", m: (b.fix && b.fix.mod) || 0 }
  }
  return `// ── GENERATED FILE, DO NOT EDIT BY HAND ──────────────────────────────────────
// Written by \`node tools/sync-counts.mjs\`. One row per belief:
//
//   id: { s: the skill it corrupts, m: the chapter that takes it apart }
//
// The sentences are in src/components/beliefs/bN.js and arrive when a belief
// is about to be shown. misconceptions.js is the door to both.
export const BELIEF_SPINE = ${JSON.stringify(rows)}
`
}
