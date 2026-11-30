// ── tools/linkcheck.mjs ──────────────────────────────────────────────────────
// EVERY FILE THE BUILT SITE ASKS FOR, ASKED FOR BY NAME.
//
// index.html names eleven things that are not bundled by vite and therefore
// are not checked by anything: a favicon in three sizes, an apple touch
// icon, a manifest, the manifest's own three icons, the preview card, and
// robots.txt. They are plain files in public/, and a plain file in public/
// is exactly the kind that gets renamed, moved into a folder, or simply
// never made. Nothing fails when one is missing. The build is green, the
// site opens, and the only symptom is a blank square in a browser tab or a
// pasted link with no picture, which is the kind of thing a person notices
// about somebody else's site and not their own.
//
// So the build asks for them. Every site-absolute path in the built HTML,
// plus every icon the manifest lists, has to exist in dist. A missing one
// stops the build, because shipping is the moment it stops being fixable
// quietly.
//
// Only paths beginning with "/" are followed. A full URL belongs to somebody
// else's server and is not this build's claim to keep.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'dist')

function htmlFiles(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...htmlFiles(p))
    else if (e.name.endsWith('.html')) out.push(p)
  }
  return out
}

// href="/x", src="/x", and the content="/x" of a meta, which is how the
// preview image is named. A path inside a comment counts: a reference that
// is commented out in the source is not in the built head at all.
const REF = /(?:href|src)="(\/[^"#?]*)"|content="(\/[^"#?]+\.[a-z0-9]+)"/gi

function refsIn(html) {
  const out = new Set()
  for (const m of html.matchAll(REF)) {
    const p = m[1] || m[2]
    if (p && p !== '/') out.add(p.split('?')[0].split('#')[0])
  }
  return out
}

function main() {
  if (!fs.existsSync(OUT)) { console.error('linkcheck: no dist. Run the build first.'); process.exit(1) }
  const pages = htmlFiles(OUT)
  // Counted per FILE, not per reference. Twenty-three pages share one head,
  // so one missing icon is twenty-three identical lines unless they are
  // gathered, and a report nobody reads to the end is not a report.
  const missing = new Map()
  const seen = new Set()
  const note = (ref, who) => missing.set(ref, (missing.get(ref) || []).concat(who))
  for (const page of pages) {
    for (const ref of refsIn(fs.readFileSync(page, 'utf8'))) {
      seen.add(ref)
      if (!fs.existsSync(path.join(OUT, ref))) note(ref, path.relative(OUT, page))
    }
  }
  // The manifest names icons of its own, and nothing else in the project
  // points at them: a phone asks for them only when somebody adds the site
  // to a home screen, which is the least likely moment to be watching.
  const mani = path.join(OUT, 'site.webmanifest')
  if (fs.existsSync(mani)) {
    try {
      for (const icon of (JSON.parse(fs.readFileSync(mani, 'utf8')).icons || [])) {
        const src = String(icon.src || '')
        if (!src.startsWith('/')) continue
        seen.add(src)
        if (!fs.existsSync(path.join(OUT, src))) note(src, 'site.webmanifest')
      }
    } catch (e) { note('site.webmanifest', `is not readable JSON: ${e.message}`) }
  }
  if (missing.size) {
    console.error(`linkcheck: ${missing.size} file(s) the built site asks for are not in dist:`)
    for (const [ref, who] of missing) {
      const from = who.length > 2 ? `${who[0]} and ${who.length - 1} other pages` : who.join(', ')
      console.error(`  ${ref}  <- ${from}`)
    }
    process.exit(1)
  }
  console.log(`linkcheck: ${pages.length} pages, ${seen.size} referenced files, all present`)
}

main()
