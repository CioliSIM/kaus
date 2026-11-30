// ── THE THREE WAYS A LAZY CATALOGUE GETS READ TOO EARLY ──────────────────────
// The question bank and the belief sentences are one file per chapter, and
// they arrive AFTER the first render of whatever screen asked for them. That
// moved a whole class of mistake into this project, and every instance of it
// looked the same from the outside: a screen that reports confidently on
// something it has not got yet.
//
// What was actually found, and fixed, when this was audited by hand:
//
//   1. SkillsMap's `useMap` was a useMemo with an EMPTY dependency list, so
//      it ran once, at the only moment the sentences are guaranteed to be
//      absent. Opening that screen directly told a reader with four open
//      causes that nothing of theirs was on file, for ever.
//   2. Repair's cause cards read `m.fix` straight off `getMisconception(id)`,
//      which answers null until the file lands, so pressing the door to that
//      page threw into the root error boundary.
//   3. Home's worked example read a sentence that only a reader who already
//      holds a belief ever downloads, so the page's central demonstration was
//      missing from every first visit.
//
// This script looks for the shapes those three had, by reading the source.
// It is not a type checker and it does not run the app: it is the cheap
// standing guard for an expensive lesson. `node tools/lazycheck.mjs`.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DIR = path.join(HERE, '..', 'src/components')

// The readers that answer differently before and after a fetch.
const LAZY = ['getMisconception', 'loadedChapter', 'getTrapQuestions', 'beliefsReady']
// What a file calls when it has asked for what it is about to print.
const ASKS = ['useBeliefText', 'ensureBeliefs', 'onBeliefsLoaded', 'ensureChaptersForBeliefs',
              'loadChapter', 'loadChapters', 'ensureAllBeliefs']

// Walks from an opening parenthesis to its partner, skipping strings,
// template literals, regex-free comments and nested brackets. The same job
// the splitters needed, kept small here.
function matchParen(s, open) {
  let d = 0
  for (let i = open; i < s.length; i++) {
    const c = s[i]
    if (c === '"' || c === "'" || c === '`') {
      const q = c
      i++
      while (i < s.length && s[i] !== q) { if (s[i] === '\\') i++; i++ }
      continue
    }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue }
    if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i); if (i < 0) return -1; i++; continue }
    if (c === '(') d++
    else if (c === ')') { d--; if (d === 0) return i }
  }
  return -1
}

const lineOf = (s, i) => s.slice(0, i).split('\n').length

const faults = []
const notes = []
const files = fs.readdirSync(DIR).filter(f => /\.(jsx|js)$/.test(f))

for (const f of files) {
  const src = fs.readFileSync(path.join(DIR, f), 'utf8')

  // 1 ── a memo over lazy data that never runs again
  for (const kind of ['useMemo', 'useCallback']) {
    let at = 0
    for (;;) {
      const i = src.indexOf(kind + '(', at)
      if (i < 0) break
      const close = matchParen(src, i + kind.length)
      if (close < 0) break
      at = close + 1
      const call = src.slice(i, close + 1)
      // The dependency list is the last argument; an empty one is the fault.
      if (!/,\s*\[\s*\]\s*\)$/.test(call)) continue
      const used = LAZY.filter(n => call.includes(n + '('))
      if (used.length) {
        faults.push(`${f}:${lineOf(src, i)} ${kind} with no dependencies reads ${used.join(', ')}. ` +
          `It will run once, before the file arrives, and never again.`)
      }
    }
  }

  // 2 ── a sentence dereferenced without being checked for
  let m
  const deref = /getMisconception\(([^()]*)\)\s*\./g
  while ((m = deref.exec(src))) {
    faults.push(`${f}:${lineOf(src, m.index)} getMisconception(${m[1]}). is read straight off the ` +
      `call, and it answers null until the chapter lands.`)
  }

  // 3 ── a file that prints sentences without ever asking for them
  if (src.includes('getMisconception(') && !ASKS.some(n => src.includes(n + '('))) {
    notes.push(`${f} reads getMisconception but never asks for the text ` +
      `(${ASKS.slice(0, 3).join(', ')}, ...). Either it is reached only from a screen that ` +
      `already did, or it is dead code.`)
  }
}

for (const n of notes) console.log('note:  ' + n)
if (!faults.length) {
  console.log(`\nNothing reads the lazy files too early. ${files.length} files checked.`)
  process.exit(0)
}
console.log('')
for (const x of faults) console.log('FAULT: ' + x)
console.log(`\n${faults.length} to fix.`)
process.exit(1)
