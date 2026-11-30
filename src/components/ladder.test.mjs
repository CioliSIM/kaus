// ONE RATING, ONE NAME.
//
// There are two ladders in this app and they are not alternatives:
//
//   TIERS  Untrained · Novice · Trained · Skilled · Advanced · Elite
//          the belts of ONE SKILL, or of one chapter's rating.
//   RANKS  First Principles · Solver · Pattern Seeker · Proof Builder ·
//          Theorem Hunter · Deep Thinker · Olympiad Mind · Kaus Scholar ·
//          Grandmaster, which is what the READER is overall.
//
// Both read the same Elo ruler on purpose, so a skill at 1200 and a reader at
// 1200 are the same distance along the same scale. What went wrong is that
// three screens named the OVERALL rating with the skill ladder: a reader at
// 1000 was "Novice" in the skills header, "Novice" in the mind card and
// "First Principles" in the training card forty pixels above it, which is one
// number wearing two names on one page.
//
// The rule, enforced here: tierForRating and bandOf are never handed the
// overall rating. The overall goes through rankForPoints, rankBandOf or
// getRankProgress. A new screen that reaches for the wrong one fails here
// rather than two months later in front of a reader.
import fs from 'node:fs'
import path from 'node:path'

let pass = 0, fail = 0
const is = (n, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : '  ' + extra}`) }

const HERE = path.dirname(new URL(import.meta.url).pathname)
const blank = m => [...m].map(c => (c === '\n' ? '\n' : ' ')).join('')
const read = f => fs.readFileSync(f, 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, blank)
  .replace(/\/\/[^\n]*/g, blank)

const files = fs.readdirSync(HERE)
  .filter(f => /\.jsx$/.test(f))
  .map(f => path.join(HERE, f))

// ── the skill ladder is never given the reader's own number ────────────────
{
  // `overall`, `d.overall`, `getOverallRating()`: the three spellings the app
  // uses for the one number that belongs to the reader rather than to a skill.
  const WRONG = /\b(?:tierForRating|bandOf)\s*\(\s*(?:[A-Za-z_$][\w$]*\.)?overall\b|\b(?:tierForRating|bandOf)\s*\(\s*getOverallRating\s*\(/
  const bad = []
  for (const f of files) {
    const s = read(f)
    for (const line of s.split('\n')) {
      if (WRONG.test(line)) bad.push(`${path.basename(f)}: ${line.trim().slice(0, 80)}`)
    }
  }
  is('the overall rating never wears a skill tier', bad.length === 0, bad.join(' | '))
}

// ── and the rank ladder is never given a single skill's number ─────────────
{
  const WRONG = /\b(?:rankForPoints|rankBandOf)\s*\(\s*(?:s|sk|c|selC|skill)\.rating\b/
  const bad = []
  for (const f of files) {
    const s = read(f)
    for (const line of s.split('\n')) {
      if (WRONG.test(line)) bad.push(`${path.basename(f)}: ${line.trim().slice(0, 80)}`)
    }
  }
  is('a single skill never wears the reader’s rank', bad.length === 0, bad.join(' | '))
}

// ── both ladders still climb, and still start where they say ───────────────
{
  const src = read(path.join(HERE, 'useSkillRating.js'))
  const nums = name => {
    const m = src.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\n\\]`))
    return m ? [...m[1].matchAll(/min:\s*(\d+)/g)].map(x => Number(x[1])) : []
  }
  const tiers = nums('TIERS'), ranks = nums('RANKS')
  is('TIERS has six belts', tiers.length === 6, String(tiers.length))
  is('RANKS has nine ranks', ranks.length === 9, String(ranks.length))
  const rises = a => a.every((v, i) => i === 0 || v > a[i - 1])
  is('every tier threshold is above the one before', rises(tiers), tiers.join(' '))
  is('every rank threshold is above the one before', rises(ranks), ranks.join(' '))
  // A brand-new account sits at STARTING_RATING and has to be INSIDE the first
  // rank, not most of the way through it.
  is('the rank ladder starts at 900, below a new account', ranks[0] === 900, String(ranks[0]))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
