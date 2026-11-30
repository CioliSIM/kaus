// WHAT THE BANK'S STRINGS ARE ALLOWED TO CONTAIN, AND WHY IT IS A TEST.
//
// Every explanation, hint, point, championMove and `how` line in the question
// bank is a PLAIN STRING, and every screen that prints one sends it through
// RichText in CoachMessage.jsx. RichText recognises exactly one thing, the
// pair <strong>...</strong>, and passes everything else through as characters
// the reader sees. That is the right design: the bank is full of inequalities
// like "−2 < x < 2" and an HTML parser would swallow them as tags.
//
// The consequence is the trap. Writing "&lt;" in one of these strings, the way
// you would in HTML, puts the four characters & l t ; on the page. It compiles,
// it renders, no checker in the project sees it, and the reader of a chapter
// about inequalities reads "&gt; 0 is the two outer pieces". Forty-six of them
// were live, across quadratic-inequalities and sequences, and they were found
// by looking at the screen rather than by any check.
//
// The same holds in reverse for a tag: anything other than <strong> is printed
// in full, angle brackets and all, so <em> or <br> in a bank string is a
// defect the moment it is written.
import fs from 'node:fs'
import path from 'node:path'

let pass = 0, fail = 0
const is = (n, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : '  ' + extra}`) }

const HERE = path.dirname(new URL(import.meta.url).pathname)
// COMMENTS ARE NOT STRINGS. The belief files explain themselves at length and
// one of those explanations says "fetches beliefs/b<fix.mod>.js", which is
// prose about a filename and not a tag on anybody's screen. Stripped the same
// way every other scanner in this project strips them, before anything is
// counted.
const read = f => fs.readFileSync(f, 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/^\s*\/\/.*$/gm, ' ')
const files = []
for (const dir of ['pool', 'beliefs']) {
  const d = path.join(HERE, dir)
  for (const f of fs.readdirSync(d)) if (f.endsWith('.js')) files.push(path.join(d, f))
}
files.push(path.join(HERE, 'beliefWorld.js'))
is('the bank files are where the test thinks they are', files.length > 40, String(files.length))

// ── an HTML entity is four characters on the page ───────────────────────────
{
  const bad = []
  for (const f of files) {
    const s = read(f)
    for (const m of s.matchAll(/&[a-zA-Z]{2,8};|&#\d{2,5};/g)) {
      bad.push(`${path.basename(f)}: ${s.slice(Math.max(0, m.index - 40), m.index + m[0].length + 10).replace(/\s+/g, ' ')}`)
    }
  }
  is('no string in the bank carries an HTML entity', bad.length === 0,
     `${bad.length}, first: ${bad[0] || ''}`)
}

// ── and no tag but the one RichText knows ───────────────────────────────────
{
  const bad = []
  for (const f of files) {
    const s = read(f)
    // A TAG, AND NOT AN INEQUALITY. The loose pattern matched "x<2 or x>" in
    // a chapter whose whole subject is the < sign: anything between a letter
    // and the next > read as a tag, and the test accused the bank of six
    // faults it did not have. A tag's name is followed by >, a space or a
    // slash, and nothing inside it is a quote or a newline.
    for (const m of s.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)(?=[\s/>])[^<>"'\n]*>/g)) {
      if (m[1].toLowerCase() === 'strong') continue
      bad.push(`${path.basename(f)}: ${m[0]}`)
    }
  }
  is('no tag in the bank but <strong>', bad.length === 0,
     `${bad.length}, first: ${bad[0] || ''}`)
}

// ── and every <strong> it opens, it closes ──────────────────────────────────
{
  const bad = []
  for (const f of files) {
    const s = read(f)
    const open = (s.match(/<strong>/g) || []).length
    const close = (s.match(/<\/strong>/g) || []).length
    if (open !== close) bad.push(`${path.basename(f)}: ${open} open, ${close} closed`)
  }
  is('every <strong> in the bank is closed', bad.length === 0, bad.join(' | '))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
