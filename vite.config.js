import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

// ── WHERE THE SITE LIVES ─────────────────────────────────────────────────────
// One string, and it is the only place in the project that needs to know the
// domain. Set it the day the domain exists, either by filling in the constant
// on the next line or by building with SITE_URL in the environment:
//
//     bash          SITE_URL=https://kaus.example npm run build
//     PowerShell    $env:SITE_URL="https://kaus.example"; npm run build
//     cmd.exe       set SITE_URL=https://kaus.example && npm run build
//
// The constant is the simpler of the two and survives whoever runs the build.
//
// Four things that cannot be correct without it become correct together: the
// social preview image, which most scrapers refuse to resolve from a relative
// path; the og:url and canonical link, which tell a search engine which
// address is the real one; a sitemap.xml; and the Sitemap line in robots.txt.
// Until it is set, the build leaves all four alone rather than writing a
// guess, because a preview card pointing at the wrong host is worse than no
// preview card and a sitemap pointing at the wrong host is worse than none.
const SITE_FALLBACK = 'https://kaus.academy'   // registered 30 November 2026
const SITE = String(process.env.SITE_URL || SITE_FALLBACK).trim().replace(/\/+$/, '')

// ── THE VISIT COUNTER ────────────────────────────────────────────────────
// Simone asked for a count of visits before the first posts on Reddit, so
// that he can see whether they bring anybody. The counter is Cloudflare Web
// Analytics, because the site is already served by Cloudflare: no cookie,
// nothing stored in the browser, no profile across sites, and it counts page
// views, where they came from and in which country. It never sees an answer,
// a rating or a belief, which all stay in the reader's browser.
// There are two ways to switch it on and they must not both be used, or
// every visit is counted twice:
//   1. the Cloudflare dashboard (Pages project, Metrics, Web Analytics,
//      Enable), which injects the script at the edge with no code at all;
//   2. a token here, from Web Analytics in the dashboard, either as the
//      CF_BEACON_TOKEN environment variable or pasted between the quotes.
// The token is not a secret: it sits in the page for anybody to read.
const CF_BEACON_TOKEN = String(process.env.CF_BEACON_TOKEN || '').trim()

// ── the addresses a search engine and a scraper can see ──────────────────────
// This is a hash router on a static host, which is a deliberate trade written
// up in routes.js: no server rewrite rule, so the site can be dropped
// anywhere and a deep link still resolves. The cost used to land here. A
// crawler does not send the fragment and does not treat #/chapter/limits as a
// separate page, so the site had exactly ONE address however many screens it
// had, and every chapter anybody pasted anywhere showed the same card.
//
// `tools/prerender.mjs` now writes a real file per chapter under /chapter/,
// after this build has run, and writes sitemap.xml and the Sitemap line in
// robots.txt beside them: it is the half of the build that knows which pages
// exist, so it owns all three. `npm run build` runs both halves. A bare
// `vite build` produces the application and no chapter pages, which is a
// perfectly good development build and exactly what it looks like.
//
// What stays here is the head of the front door, because that is index.html
// work and this plugin is the one that rewrites it.

function kausSite() {
  return {
    name: 'kaus-site-url',
    apply: 'build',

    // The absolute URLs, written into the head at build time rather than
    // kept in the source, so the checked-in index.html stays honest about
    // knowing no domain.
    // Said out loud, once, at the top of the build. Without a domain the
    // preview card cannot resolve: og:image stays a relative path and every
    // scraper that matters refuses to guess a host for it, so a pasted link
    // arrives with no picture at all. That is the one consequence of leaving
    // SITE_FALLBACK empty that is invisible from inside the site, which is
    // exactly why it is printed rather than left to be discovered.
    buildStart() {
      if (SITE) return
      this.warn(
        "no domain set, so four things cannot be written: the social preview "
        + "image (og:image stays relative and scrapers will not resolve it), "
        + "og:url, the canonical link, and the sitemap that tools/prerender.mjs "
        + "writes after this. Set SITE_FALLBACK in vite.config.js, or build "
        + "with SITE_URL=https://your.domain."
      )
    },

    transformIndexHtml(html) {
      if (!SITE) return html
      // Function replacements, not string ones. String.replace reads $& and
      // $1 inside a replacement STRING, so a domain containing a dollar
      // sign would quietly rewrite itself into the head. A function is
      // handed the match and returns exactly what it is given.
      // ── WHAT A SEARCH ENGINE IS TOLD ABOUT THE SITE ITSELF ─────────────
      // A page can describe itself in the title and the description and
      // still leave an engine with no idea what the SITE is, who publishes
      // it, or what its mark looks like. That is the gap behind "searching
      // kaus.academy gives me no logo": there was nothing anywhere on the
      // page naming an organisation or pointing at an image of it.
      //
      // This is the smallest graph that closes it. An Organization with a
      // square logo, the site itself named in its own block below, and the
      // thing itself declared for what it is, a free learning resource that
      // runs in a browser. The logo is the 512px square, because a logo
      // offered to a search engine has to be a real image at a real size
      // rather than a favicon.
      // ── THE SITE NAME IS ITS OWN BLOCK NOW, AND IT IS THE ONLY ONE ─────
      // Google prints the name above the URL in a result from a site-name
      // system of its own, and its documentation is explicit about two
      // things: WebSite structured data is the most important signal if you
      // want to state a preference, and there must not be a second WebSite
      // block anywhere on the page. It also shows the shape it reads, which
      // is a bare top-level WebSite with name and url and nothing else.
      // Ours said Kaus already, but it said it as the middle node of an
      // @graph, wearing an @id and a publisher reference. Nothing in the
      // documentation forbids that and a graph is valid schema, so this is
      // not a bug being fixed: it is the difference between stating a
      // preference in the exact form the system is documented to read and
      // stating it in a form that is merely legal. The graph keeps the
      // organisation and the application, which is what it is for.
      // What this cannot do is force the name. Google says the system is
      // automated, that it may show a domain instead when it is "less
      // confident in a name you provided", and that a recrawl takes days to
      // weeks. A two-day-old domain with no mention of it anywhere else on
      // the web is exactly the low-confidence case, so the rest of the work
      // is off this page: references to the name, and time.
      const site = {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Kaus",
        url: `${SITE}/`,
      }
      const ld = {
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Organization", "@id": `${SITE}/#org`, name: "Kaus",
            url: `${SITE}/`, logo: `${SITE}/icon-512.png`, image: `${SITE}/og.png`,
            founder: { "@type": "Person", name: "Simone Urciuoli" } },
          { "@type": "WebApplication", "@id": `${SITE}/#app`, name: "Kaus",
            url: `${SITE}/`, applicationCategory: "EducationalApplication",
            operatingSystem: "Any browser",
            inLanguage: "en",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
            publisher: { "@id": `${SITE}/#org` },
            description: "Twenty-two chapters of mathematics worked rather than read, with a coach that names the belief behind a wrong answer." },
        ],
      }
      const head =
        `<link rel="canonical" href="${SITE}/" />\n    `
        + `<meta property="og:url" content="${SITE}/" />\n    `
        + `<script type="application/ld+json">${JSON.stringify(site)}</script>\n    `
        + `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n    `
        + '<meta property="og:type"'
      // The counter goes last in the body, deferred, so it never stands in
      // front of the page. A token that is not a plain token is refused
      // rather than written into an attribute.
      const beacon = /^[A-Za-z0-9_-]{8,64}$/.test(CF_BEACON_TOKEN)
        ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${CF_BEACON_TOKEN}"}'></script>\n  `
        : ''
      return html
        .replace(/content="\/og\.png"/g, () => `content="${SITE}/og.png"`)
        .replace('<meta property="og:type"', () => head)
        .replace('</body>', () => beacon + '</body>')
    },

  }
}

// ── TWO NAMES ONE DISK CANNOT TELL APART ─────────────────────────────────────
// Voices.jsx and voices.js sat side by side in src/components for a day. On
// Linux everything passed: the dev server, the production build, twenty page
// loads with no console error. On Windows the home page threw on every load.
// A bundler resolving `import Voices from "./Voices"` tries .mjs, then .js,
// then .jsx, and asks the disk whether each exists; Windows and macOS answer
// yes to Voices.js when what is there is voices.js, so the import came back
// with the DATA module, React was handed undefined where a component
// belonged, and the page went down.
//
// tools/casecheck.py has found this in a second since the day it happened,
// and the README has said to run it before a build that matters. A check you
// have to remember is a check that is not run on the build that matters, and
// this one guards a bug that cannot be seen by running the site on the
// machine it was written on. So the build asks, the same way it already asks
// whether the numbers are stale. The Python tool stays: it takes a directory
// and is the one to reach for while moving files around.
function kausNames() {
  // The extensions a bare import can resolve to, in the order bundlers try.
  const CODE = new Set(['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'])
  function walk(dir, groups) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules') continue
      const p = path.join(dir, e.name)
      if (e.isDirectory()) { walk(p, groups); continue }
      const ext = path.extname(e.name).toLowerCase()
      if (!CODE.has(ext)) continue
      const key = `${dir}\u0000${path.basename(e.name, path.extname(e.name)).toLowerCase()}`
      groups.set(key, (groups.get(key) || []).concat(e.name))
    }
  }
  return {
    name: 'kaus-names',
    apply: 'build',
    buildStart() {
      const groups = new Map()
      try { walk(path.resolve('src'), groups) } catch { return }
      const bad = [...groups].filter(([, names]) => names.length > 1)
      if (!bad.length) return
      this.error(bad.map(([key, names]) =>
        `${key.split('\u0000')[0]}: ${names.sort().join(', ')} cannot be told apart by a `
        + `case-insensitive disk once the extension is dropped, and an import of `
        + `./${key.split('\u0000')[1]} resolves to whichever one it offers first. `
        + `Rename or remove one side.`).join('\n'))
    },
  }
}

// ── THE NUMBERS THE SITE QUOTES ABOUT ITSELF ─────────────────────────────────
// The card said 352 questions while the bank held 368, and the home page said
// 826 tagged wrong options while it held 855. Both had been true once. A
// number a reader can check is worse than no number when it is wrong, so the
// build recounts the bank and refuses to ship a stale claim. The check runs
// in its own process because it loads the question bank through a throwaway
// vite server, and a build should not be nesting one inside itself.
function kausCounts() {
  return {
    name: 'kaus-counts',
    apply: 'build',
    buildStart() {
      const r = spawnSync(process.execPath, ['tools/sync-counts.mjs', '--check'],
        { cwd: path.resolve('.'), encoding: 'utf8' })
      const said = `${r.stdout || ''}${r.stderr || ''}`.trim()
      if (r.status === 0) { if (said) this.warn(said); return }
      this.error(said || 'tools/sync-counts.mjs --check failed')
    },
  }
}

// ── THE PHONES IT HAS TO RUN ON ──────────────────────────────────────────────
// Left alone, Vite 8 writes code for the browsers of spring 2023 (Safari and
// iOS 16.4, Chrome 111). Its output used `a ||= b`, `a &&= b` and class
// fields, and a phone one or two system versions behind, which is most of the
// phones a link sent to friends ends up on, does not read past the first
// such line: the whole script is refused, nothing runs, and the page sits on
// "Opening" for ever. Simone: I sent it to people to try and they said it
// does not run on their phones. The syntax is lowered to what an iPhone on
// iOS 13 and a four-year-old Android browser read; nothing in the source
// changes and the files grow by a few hundred bytes. CSS gets the same
// floor, so a colour or a layout rule a phone does not know is written in a
// form it does.
const PHONES = ['es2020', 'safari13', 'ios13', 'chrome80', 'edge88', 'firefox78']

export default defineConfig({
  plugins: [react(), kausNames(), kausCounts(), kausSite()],
  build: {
    target: PHONES,
    cssTarget: ['safari13', 'ios13', 'chrome80', 'edge88', 'firefox78'],
  },
  server: {
    hmr: {
      overlay: true,
      timeout: 5000,
    },
    watch: {
      usePolling: false,
    }
  },
  optimizeDeps: {
    force: false,
  }
})
