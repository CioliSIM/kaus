// ── tools/prerender.mjs ──────────────────────────────────────────────────────
// ONE REAL PAGE PER CHAPTER, WRITTEN AFTER THE BUILD.
//
// routes.js opens by saying why the router exists, and the first reason on
// its list is that nobody could send a friend to a chapter. The hash router
// gave the address. It could not give the two things that make a shared
// address worth sending, because a fragment never reaches a server and a
// scraper does not run JavaScript:
//
//   a link pasted into a chat showed the site's own card, whichever chapter
//   it pointed at, and a search engine had one page to index rather than
//   twenty-three.
//
// Both are fixed here rather than in the app, because both are decided
// before a single line of the app has run. Each chapter gets a small HTML
// file of its own at /chapter/<slug>/, carrying that chapter's title,
// description and preview card. A scraper reads the head and stops, which is
// all it ever wanted. A person's browser runs one line in that head, which
// adds the hash the app reads, and the app then boots exactly as it does
// from the front door: same bundle, same single copy of the application.
// The PATH IS NOT TOUCHED (6 December 2026). It used to be set back to "/",
// and Search Console showed what that costs: a script that moves a page to
// another path is a redirect to Google, so the chapter pages were filed as
// "page with redirect" and never indexed. siteRoot() in routes.js now names
// the front door by itself instead of reading it off the path.
//
// replaceState rather than a redirect: a redirect costs a second round trip
// on a phone, and it would also put the chapter page in the back history, so
// pressing back would land on a page whose only job is to leave again.
//
// This runs as the second half of `npm run build`. The numbers in each
// description are counted from the bank through the same loader the counts
// tool uses, so a chapter that gains a question gains it here too, and the
// build already refuses to ship a stale count.
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'
import { ROOT } from './counts.mjs'

const OUT = path.join(ROOT, 'dist')
const INDEX = path.join(OUT, 'index.html')

// The domain is read back out of the built index.html rather than from the
// environment a second time. vite.config.js owns that decision and has
// already made it; a canonical link in the built file means it knew the
// domain, and its absence means it did not. One owner, and no way for the
// two halves of the build to disagree about where the site lives.
function siteFrom(html) {
  const m = html.match(/<link rel="canonical" href="([^"]+)\/" \/>/)
  return m ? m[1] : ''
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

// THE TWENTY-TWO DESCRIPTIONS USED TO BE ONE SENTENCE WITH THE NAME AND TWO
// NUMBERS SWAPPED IN. A search result then showed the same sentence twenty-two
// times over, which is the shape a search engine treats as thin content and
// rewrites or drops. The home page already carries one distinct line per
// chapter, written to be read, so the description now leads with that line and
// the counted part follows it.
//
// The blurbs are read out of Home.jsx as TEXT rather than imported: Home.jsx
// is a React component and this file runs before anything has rendered. If the
// shape there ever changes, `blurbs()` comes back empty and every chapter
// falls back to the counted sentence alone, which is correct and never throws.
function blurbs() {
  try {
    const src = fs.readFileSync(path.join(ROOT, 'src/components/Home.jsx'), 'utf8')
    const out = {}
    const re = /\bn:\s*(\d+)\s*,[\s\S]{0,400}?\bdesc:\s*"((?:[^"\\]|\\.)*)"/g
    let m
    while ((m = re.exec(src)) !== null) {
      const n = Number(m[1])
      if (!out[n]) out[n] = m[2].replace(/\\"/g, '"')
    }
    return out
  } catch { return {} }
}

// What the card says under the chapter's name. The counted half is counted and
// never written by hand: the questions are the rows of this chapter in the
// bank, and the beliefs are the distinct ideas those questions' wrong options
// are tagged with, which is the number that says what this chapter can
// actually catch.
//
// A meta description is cut off around 160 characters, so the blurb goes first
// and the counts are appended only when they fit. A blurb long enough to fill
// the line on its own is already the distinct, readable thing this is for.
const DESC_MAX = 165
function describe(name, questions, beliefs, blurb) {
  const b = `${beliefs} named misconception${beliefs === 1 ? '' : 's'}`
  const full = `${questions} practice question${questions === 1 ? '' : 's'}, ${b} behind the wrong answers.`
  const short = `${questions} question${questions === 1 ? '' : 's'}, ${b}.`
  if (!blurb) return `${name} on Kaus: ${full}`
  // The longest tail that still fits, and the blurb alone if neither does.
  for (const tail of [full, short]) {
    const both = `${blurb} ${tail}`
    if (both.length <= DESC_MAX) return both
  }
  return blurb
}

const BLURBS = blurbs()

async function chapters() {
  const server = await createServer({
    root: ROOT, logLevel: 'silent', configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const routes = await server.ssrLoadModule('/src/components/routes.js')
    const sc = await server.ssrLoadModule('/src/components/skillChapters.js')
    const idx = await server.ssrLoadModule('/src/components/poolIndex.js')
    const traps = (await server.ssrLoadModule('/src/components/chapterTraps.js')).CHAPTER_TRAPS || {}
    const rows = idx.POOL_INDEX || []
    const out = []
    for (const [n, slug] of Object.entries(routes.CHAPTER_SLUGS)) {
      const ch = Number(n)
      const mine = rows.filter(r => r[0] === ch)
      const beliefs = new Set()
      for (const r of mine) for (const pair of (r[5] || [])) beliefs.add(pair[1])
      // The thoughts the chapter takes apart, and three of its questions,
      // written into the page itself (see the noscript block in pageFor).
      let thoughts = [], sample = []
      try {
        const B = (await server.ssrLoadModule(`/src/components/beliefs/b${ch}.js`)).BELIEFS || {}
        thoughts = (traps[ch] || []).map(id => B[id] && B[id].you).filter(Boolean)
      } catch { /* a chapter without beliefs keeps the short page */ }
      try {
        const Q = (await server.ssrLoadModule(`/src/components/pool/ch${ch}.js`)).Q || []
        sample = Q.filter(q => q && q.q && Array.isArray(q.options) && q.options.length)
          .slice(0, 3).map(q => ({ q: q.q, options: q.options.map(String) }))
      } catch { /* likewise */ }
      out.push({ n: ch, slug, name: (sc.CHAPTERS[ch] || {}).name || `Chapter ${ch}`,
                 questions: mine.length, beliefs: beliefs.size, blurb: BLURBS[ch] || '',
                 thoughts, sample })
    }
    return out.sort((a, b) => a.n - b.n)
  } finally { await server.close() }
}

function pageFor(index, c, site) {
  const title = `${c.name} · Kaus`
  const desc = describe(c.name, c.questions, c.beliefs, c.blurb)
  let html = index

  // The address the app reads, set before the bundle is parsed. The module
  // script at the end of the body is deferred, so this plain script in the
  // head is guaranteed to run first. Everything the page loads is an
  // absolute path, so moving the address does not move an asset.
  const jump = `
    <script>
      /* This file exists so that a link to this chapter has a name and a
         preview card of its own. The application reads the fragment, so
         the fragment is set here, and ONLY the fragment: the path stays
         where it is. A page whose script moves it to another path is a
         redirect to a search engine, and Google filed every chapter page
         as "page with redirect" pointing at the front door. A fragment is
         not part of a page's address, so adding one moves nothing. A hash
         the reader already has (a reload after walking elsewhere in the
         app) is left alone. */
      (function () {
        var to = ${JSON.stringify(`#/chapter/${c.slug}`)}
        var h = location.hash
        if (h && h !== "#") return
        try { history.replaceState(null, "", location.pathname + location.search + to) }
        catch (e) { location.hash = to }
      })()
    </script>
  `
  html = html.replace('</head>', () => `${jump}  </head>`)
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`)
  html = html.replace(/(<meta name="description" content=")[^"]*(")/,
    (_m, a, b) => `${a}${esc(desc)}${b}`)
  for (const key of ['og:title', 'twitter:title']) {
    html = html.replace(new RegExp(`((?:property|name)="${key}" content=")[^"]*(")`),
      (_m, a, b) => `${a}${esc(title)}${b}`)
  }
  for (const key of ['og:description', 'twitter:description']) {
    html = html.replace(new RegExp(`((?:property|name)="${key}" content=")[^"]*(")`),
      (_m, a, b) => `${a}${esc(desc)}${b}`)
  }
  if (site) {
    const here = `${site}/chapter/${c.slug}/`
    html = html.replace(/<link rel="canonical" href="[^"]*" \/>/, () => `<link rel="canonical" href="${here}" />`)
    html = html.replace(/<meta property="og:url" content="[^"]*" \/>/, () => `<meta property="og:url" content="${here}" />`)
  }
  // What a reader with scripting off, and a crawler that does not run any,
  // is told. The front door's version of this says what the site is; this
  // one says what this page is, which is the whole reason the file exists.
  html = html.replace(/(<noscript>)([\s\S]*?)(<\/noscript>)/, (_m, open, _body, close) => `${open}
      <div style="max-width:40rem;margin:4rem auto;padding:0 1.25rem;
                  font-family:Georgia,'Times New Roman',serif;color:#1a1814;line-height:1.6">
        <h1 style="font-size:2rem;margin:0 0 0.6rem;letter-spacing:-0.02em">${esc(c.name)}</h1>
        <p style="font-size:1.1rem;color:#4a4540;margin:0 0 1rem">${esc(desc)}</p>
        ${c.thoughts.length ? `<h2 style="font-size:1.2rem;margin:1.6rem 0 0.5rem">Thoughts this chapter takes apart</h2>
        <p style="font-size:1rem;color:#4a4540;margin:0 0 0.6rem">Each one is the reason behind a common wrong answer.</p>
        <ul style="margin:0 0 1rem;padding-left:1.2rem">${c.thoughts.map(t => `<li style="margin:0.3rem 0"><em>&ldquo;${esc(t)}&rdquo;</em></li>`).join('')}</ul>` : ''}
        ${c.sample.length ? `<h2 style="font-size:1.2rem;margin:1.6rem 0 0.5rem">Three of its ${c.questions} practice questions</h2>
        <ol style="margin:0 0 1rem;padding-left:1.4rem">${c.sample.map(q => `<li style="margin:0.5rem 0">${esc(q.q)}<br><span style="color:#4a4540">${q.options.map(esc).join(' &middot; ')}</span></li>`).join('')}</ol>` : ''}
        <p style="font-size:1rem;color:#4a4540;margin:0">
          The chapter is worked rather than read: you drag the curve, you choose the
          option, and the page answers what you did, naming the thought behind a wrong
          answer. None of that can happen without JavaScript, so turn it on to train here.
        </p>
      </div>
    ${close}`)
  return html
}

// The sitemap is written here and nowhere else, because this is the half of
// the build that knows which pages exist. vite.config.js writes the Sitemap
// line in robots.txt, which needs only the domain.
function sitemap(site, cs) {
  const today = new Date().toISOString().slice(0, 10)
  const url = (loc, pri) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${pri}</priority>
  </url>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Written by tools/prerender.mjs. The front door, and one page per
     chapter, each of which is a real file under /chapter/. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[url(`${site}/`, '1.0'), ...cs.map(c => url(`${site}/chapter/${c.slug}/`, '0.8'))].join('\n')}
</urlset>
`
}

async function main() {
  if (!fs.existsSync(INDEX)) {
    console.error('prerender: no dist/index.html. Run the build first.')
    process.exit(1)
  }
  const index = fs.readFileSync(INDEX, 'utf8')
  const site = siteFrom(index)
  const cs = await chapters()
  for (const c of cs) {
    const dir = path.join(OUT, 'chapter', c.slug)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'index.html'), pageFor(index, c, site))
  }
  // The sitemap and the line in robots.txt that advertises it are written
  // together or not at all: a robots.txt pointing at a sitemap.xml that was
  // never written is a worse state than a robots.txt that says nothing.
  if (site) {
    fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap(site, cs))
    const robots = path.join(OUT, 'robots.txt')
    let txt = ''
    try { txt = fs.readFileSync(robots, 'utf8') } catch { txt = 'User-agent: *\nAllow: /\n' }
    txt = txt.replace(/^Sitemap:.*$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd()
    fs.writeFileSync(robots, `${txt}\n\nSitemap: ${site}/sitemap.xml\n`)
  }
  console.log(`prerender: ${cs.length} chapter pages`
    + (site ? ', sitemap.xml and the robots.txt Sitemap line'
            : ', no sitemap (the build knows no domain)'))
}

main().catch(e => { console.error('prerender failed:', e); process.exit(1) })
