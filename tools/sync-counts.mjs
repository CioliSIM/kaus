// ── KEEPS EVERY PRINTED COUNT HONEST ─────────────────────────────────────────
//   node tools/sync-counts.mjs           writes the numbers everywhere
//   node tools/sync-counts.mjs --check   says whether anything is stale, and
//                                        exits 1 if it is (used by the build)
//
// What it writes:
//   src/components/siteCounts.js   the one module the interface reads
//   index.html                     the meta description a search engine quotes
//   tools/og.html                  the social card, ready to be re-rendered
//
// The card itself is a PNG and cannot be rewritten by a text tool, so this
// script prepares the page it is made from and tells you when the picture is
// older than the bank it describes.
import fs from 'node:fs'
import path from 'node:path'
import { loadBank, siteCounts, countsFileSource, poolIndexSource, beliefSpineSource, showcaseSource, ROOT } from './counts.mjs'

// Where the three blocks of the card sit, tuned by rendering and measuring
// against the card already in public/. See the note in ogPage.
const OG = { nameTop: 142, lineTop: 360, countTop: 538, nameSize: 190 }

const args = new Set(process.argv.slice(2))
const CHECK = args.has('--check')

const bank = await loadBank()
const c = await siteCounts(bank)
const stale = []

function put(rel, next) {
  const file = path.join(ROOT, rel)
  const prev = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
  if (prev === next) return false
  stale.push(rel)
  if (!CHECK) fs.writeFileSync(file, next)
  return true
}

// 1 ── the module the interface reads
put('src/components/siteCounts.js', countsFileSource(c))

// 2 ── the index the app selects questions against. This is not cosmetic:
//      a stale index means the picker is choosing from questions that have
//      moved, so the build treats it exactly like a stale count.
put('src/components/poolIndex.js', poolIndexSource(bank))
put('src/components/beliefSpine.js', beliefSpineSource(bank))
//      And the one belief the home page works through for a reader who has
//      none of their own. Generated for the same reason as the index: a
//      sentence quoted in two places is a sentence that will disagree with
//      itself eventually.
put('src/components/showcaseBelief.js', showcaseSource(bank))

// 3 ── the meta description. Only the three numbers are touched: the sentence
//      around them is copy and belongs to whoever wrote it.
{
  const file = path.join(ROOT, 'index.html')
  const html = fs.readFileSync(file, 'utf8')
  const next = html.replace(
    /(<meta name="description" content="[^"]*?)(\d+) chapters, (\d+) practice questions, and (\d+) named mistakes/,
    (_m, head) => `${head}${c.chapters} chapters, ${c.questions} practice questions, and ${c.beliefs} named mistakes`,
  )
  if (next !== html) {
    stale.push('index.html')
    if (!CHECK) fs.writeFileSync(file, next)
  }
}

// 4 ── the README, which quotes the same counts in prose. Only the numbers
//      are touched; if the sentences around them change, the patterns below
//      stop matching and say so rather than guessing.
{
  const file = path.join(ROOT, 'README.md')
  if (fs.existsSync(file)) {
    const md = fs.readFileSync(file, 'utf8')
    let next = md
      .replace(/All \d+ practice questions carry a belief map/,
        () => `All ${c.questions} practice questions carry a belief map`)
      .replace(/\d+ of their \d+ wrong options are tagged/,
        () => `${c.taggedWrongOptions} of their ${c.wrongOptions} wrong options are tagged`)
      .replace(/a catalogue of \d+ named ideas/,
        () => `a catalogue of ${c.beliefs} named ideas`)
      .replace(/and that is \d+ of the \d+, you can/,
        () => `and that is ${c.typable} of the ${c.questions}, you can`)
    if (next !== md) {
      stale.push('README.md')
      if (!CHECK) fs.writeFileSync(file, next)
    }
  }
}

// 5 ── the social card's source page
put('tools/og.html', ogPage(c))

// 6 ── the card itself is a picture: it can only be reported on
// The comparison is against tools/og.html rather than against the bank:
// that page is only rewritten when one of the numbers on it CHANGES, so a
// chapter edited for its wording does not nag about a picture that is still
// telling the truth.
const png = path.join(ROOT, 'public/og.png')
const page = path.join(ROOT, 'tools/og.html')
let cardNote = ''
if (fs.existsSync(png) && fs.existsSync(page)) {
  if (fs.statSync(png).mtimeMs < fs.statSync(page).mtimeMs) {
    cardNote = 'public/og.png is older than the question bank: re-render it from tools/og.html at 1200x630.'
  }
}

// ── EVERY BELIEF NEEDS ITS LINE IN beliefWorld.js ───────────────────────────
// The belief page and the skills map print WHAT BREAKS IT and then, under a
// dashed rule, WHERE IT COSTS YOU. The second block is wrapped in a guard, so
// a belief with no line there loses it silently: nothing breaks, nothing is
// logged, and the only way to notice is to hold two cards side by side.
// That is exactly how thirty-nine of them went missing, when the file was
// written at 330 beliefs and the bank grew to 369 around it.
// A belief is the unit of this app's model of a reader. If one of them cannot
// say what it costs, that is worth a failed build and one line of writing.
const worldSrc = fs.readFileSync(path.join(ROOT, 'src/components/beliefWorld.js'), 'utf8')
const worldIds = new Set([...worldSrc.matchAll(/^ {2}"([a-z0-9-]+)":/gm)].map(m => m[1]))
const worldless = Object.keys(bank.beliefs).filter(id => !worldIds.has(id))
// The other direction is dead text rather than a hole a reader can fall into:
// a line left behind by a belief that has been renamed or removed. Said out
// loud, never fatal.
const worldOrphans = [...worldIds].filter(id => !bank.beliefs[id])

if (CHECK) {
  // A stale TEXT count ships a false claim and is worth stopping a build for,
  // because one command fixes it. A stale PICTURE cannot be fixed by a
  // command, so it is said out loud and the build carries on: a card one
  // number behind is still better than no card, and a build that cannot
  // finish teaches whoever runs it to skip the check.
  if (cardNote) console.error('WARNING: ' + cardNote)
  if (worldOrphans.length) {
    console.error('WARNING: beliefWorld.js has ' + worldOrphans.length +
      ' line(s) for a belief that no longer exists: ' + worldOrphans.join(', '))
  }
  if (worldless.length) {
    console.error(worldless.length + ' belief(s) have no WHERE IT COSTS YOU line in src/components/beliefWorld.js:')
    for (const id of worldless) console.error('  ' + id)
    console.error('Write one line each: a place in the world, the belief as the subject,')
    console.error('nothing the `but` has already said, and nothing that is not true.')
    console.error('The three rules are written out at the top of that file.')
    process.exit(1)
  }
  if (stale.length) {
    console.error('Counts are stale in: ' + stale.join(', '))
    console.error(`The bank holds ${c.chapters} chapters, ${c.questions} questions, ${c.taggedWrongOptions} tagged wrong options, ${c.beliefs} beliefs.`)
    console.error('Run: node tools/sync-counts.mjs')
    process.exit(1)
  }
  console.log('Counts match the bank.' + (cardNote ? ' (the card is behind)' : ''))
  console.log(`Every one of the ${Object.keys(bank.beliefs).length} beliefs has a line in beliefWorld.js.`)
} else {
  console.log(`chapters ${c.chapters} · questions ${c.questions} · tagged wrong options ${c.taggedWrongOptions} · beliefs ${c.beliefs} · typable ${c.typable}`)
  console.log(stale.length ? 'updated: ' + stale.join(', ') : 'nothing to update')
  console.log(`beliefWorld.js: ${worldIds.size} lines for ${Object.keys(bank.beliefs).length} beliefs` +
    (worldless.length ? `, MISSING ${worldless.length}: ` + worldless.join(', ') : ', none missing') +
    (worldOrphans.length ? `, ${worldOrphans.length} orphaned` : ''))
  if (cardNote) console.log(cardNote)
}

// ── the card ────────────────────────────────────────────────────────────────
// A plain page at exactly 1200x630, so the picture can be remade by anyone
// with a browser and a screenshot. The fonts are the two the site uses, and
// the colours are the ones in the palette. Nothing here is imported from the
// app: a build step that drags the whole interface in just to draw a card is
// a build step that breaks whenever the interface does.
function ogPage(c) {
  // Measured off the card that was already in public/, not guessed: the word
  // sits at x 101-525 and y 182-308, the mark is three 24px dots with the
  // apex at (581.5, 187.6) and the feet 31px below and 15.5px either side,
  // the sentence lines start at y 376 and 431, and the count line runs from
  // x 93 to x 854 at y 544. Everything below is absolute so the layout
  // cannot drift with a font fallback, and the mark is drawn as geometry for
  // the same reason KausMark.jsx draws it as geometry: no face renders the
  // therefore sign at this size without turning it to dust.
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Kaus social card, ${c.questions} questions</title>
<!-- GENERATED by tools/sync-counts.mjs. Open it, capture exactly 1200x630,
     save over public/og.png. The numbers come from the question bank. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700;9..144,800&family=DM+Mono:wght@500&display=swap" rel="stylesheet">
<style>
  html,body{margin:0;padding:0;background:#fff}
  .card{width:1200px;height:630px;position:relative;overflow:hidden;
    background:#faf7f2;
    background-image:radial-gradient(1150px 540px at 90% 6%, #f7ece1 0%, rgba(247,236,225,0) 60%);
    font-family:'Fraunces',Georgia,serif;-webkit-font-smoothing:antialiased}
  .bar{position:absolute;top:0;left:0;right:0;height:10px;display:flex}
  .bar i{display:block;height:100%}
  .bar i:nth-child(1){width:33.33%;background:#c8602a}
  .bar i:nth-child(2){width:33.33%;background:#a8893e}
  .bar i:nth-child(3){width:33.34%;background:#2d5a4e}
  /* THE NAME IS SET IN WHATEVER FRAUNCES THE MACHINE CAN REACH. Google
     serves the variable font, whose low optical sizes are the sturdy cut the
     first card was made with; a machine that cannot reach Google falls back
     to the static 800 in the site's own font folder, which at this size is a
     little narrower and finer. Both are Fraunces 800 and both read as the
     same wordmark. The stroke below closes most of the gap between them, so
     a card re-rendered anywhere looks like the same card. */
  .name{position:absolute;left:92px;top:${OG.nameTop}px;font-size:${OG.nameSize}px;font-weight:800;
    font-optical-sizing:none;font-variation-settings:'opsz' 11,'wght' 800;
    -webkit-text-stroke:1.6px #2d5a4e;paint-order:stroke fill;
    color:#2d5a4e;line-height:1;letter-spacing:-0.02em;white-space:nowrap}
  .mark{position:absolute;left:524px;top:171px}
  .line{position:absolute;left:92px;top:${OG.lineTop}px;width:1020px;
    font-size:43px;font-weight:700;color:#1a1814;line-height:1.279}
  .line .o{color:#c8602a}
  .line .g{color:#2d5a4e}
  .counts{position:absolute;left:92px;top:${OG.countTop}px;font-family:'DM Mono',monospace;
    font-size:20px;font-weight:500;letter-spacing:0.2em;color:#6b6253;
    text-transform:uppercase;white-space:nowrap}
</style>
</head>
<body>
  <div class="card">
    <div class="bar"><i></i><i></i><i></i></div>
    <div class="name">Kaus</div>
    <svg class="mark" width="55" height="55" viewBox="0 0 55 55" aria-hidden="true">
      <circle cx="27" cy="12" r="12" fill="#c8602a"/>
      <circle cx="12" cy="43" r="12" fill="#c8602a"/>
      <circle cx="43" cy="43" r="12" fill="#c8602a"/>
    </svg>
    <div class="line">A mistake is <span class="o">what shows</span>. A kaus is <span class="g">what<br>made it show</span>.</div>
    <div class="counts">${c.chapters} chapters &middot; ${c.questions} questions &middot; ${c.beliefs} named mistakes</div>
  </div>
</body>
</html>
`
}
