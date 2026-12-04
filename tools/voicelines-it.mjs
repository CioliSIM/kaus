// ── EVERY LINE PI SAYS IN ITALIAN, WITH THE NAME ITS AUDIO FILE WILL HAVE ─
//
// The Italian twin of tools/voicelines.mjs, and it runs AFTER it: it reads
// tools/voice-lines.json to know which English lines Pi speaks, and lists
// the Italian of exactly those. Simone, on the PC: "la voce di Pi in
// italiano fa schifo, nemmeno sembra italiana". It was the browser's
// Italian voice, which on Windows Chrome is a desktop voice from ten years
// ago. The English lines stopped depending on the browser months ago by
// being recorded once with a good engine; this does the same for Italian.
//
//   node tools/voicelines.mjs       (the English list, as before)
//   node tools/voicelines-it.mjs    (this one, writes tools/voice-lines-it.json)
//   py tools\say.py                 (speaks both)
//
// HOW AN ITALIAN LINE IS FOUND. Pi's Italian always arrives as the twin of
// an English line he says: the second argument of tr()/L()/Ln(), the
// `isIt() ? "..." : "..."` branch, or a table whose name ends in _IT laid
// over the English table of the same name. So the source is parsed, every
// English/Italian pair is collected, and an Italian line is listed when its
// English twin is on the English list. That ties the two lists together:
// whatever made an English line speakable makes its Italian speakable too,
// and a slide title, which is never spoken in English, is not recorded in
// Italian either.
// Three sources are Italian all the way through and are read whole: the
// hints in pool-it/ (the English hints are all spoken), the beliefs in
// beliefs-it/ (`you`, the reader's own thought, read back after a miss), and
// tools/voice-extra-it.json, which ux/voiceharvest.mjs fills with what the
// running app was actually heard to hand the voice in Italian.
//
// THE KEY is the same hash as the English one, over the Italian AFTER
// speakableIt() has read its notation into words, which is exactly what
// Coach.jsx hands playRecorded for an Italian line. The files live in
// public/voice/it/, so an Italian key can never answer for an English one.
import { parse as babelParse } from "@babel/parser"
import { speakable, speakableIt } from "../src/components/speakable.js"
import { voiceKey } from "../src/components/voiceFiles.js"
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import path from "node:path"

const ROOT = path.join(process.cwd(), "src/components")
const EN = new Set(JSON.parse(readFileSync(path.join(process.cwd(), "tools/voice-lines.json"), "utf8")).map(l => l.text))

// The same files the English list reads.
const SOURCES = [
  "Coach.jsx", "PiArrival.jsx", "PracticeSession.jsx", "CoachOverlay.jsx", "CoachCompanion.jsx",
  "ChapterClose.jsx", "Repair.jsx", "CoachMessage.jsx", "SquarePlayground.jsx", "Home.jsx", "Onboarding.jsx",
  ...readdirSync(path.join(ROOT, "modules")).filter(f => f.endsWith(".jsx")).map(f => "modules/" + f),
  ...readdirSync(path.join(ROOT, "repairs")).filter(f => f.endsWith(".jsx")).map(f => "repairs/" + f),
]

// The same cut Coach.jsx makes before a long line goes to the voice.
function spokenHook(text) {
  const t = String(text).replace(/\s+/g, " ").trim()
  if (t.length <= 200) return t
  const parts = t.match(/[^.!?]+[.!?]+|[^.!?]+$/g)
  if (!parts || parts.length < 2) return t.slice(0, 240)
  const first = parts[0].trim()
  const ask = parts.slice(1).map(x => x.trim()).find(x => /\?$/.test(x))
  const out = ask ? `${first} ${ask}` : first
  return out.length > 300 ? first : out
}

const norm = t => String(t).replace(/\s+/g, " ").trim()
// A string literal, or a template with no holes in it. Anything with a
// number from the reader's session in it is a different sentence every time
// and cannot be recorded, in either language.
function lit(n) {
  if (!n) return null
  if (n.type === "StringLiteral") return n.value
  if (n.type === "TemplateLiteral" && n.expressions.length === 0) return n.quasis[0].value.cooked
  // A sentence with a word in bold is a JSX fragment, and the voice is
  // handed its text: <>So what do you add to <strong>complete the
  // square</strong> here?</>. Read the same way, as long as nothing in it is
  // worked out at runtime.
  if (n.type === "JSXFragment" || n.type === "JSXElement") {
    let out = "", ok = true
    const go = x => {
      if (!ok || !x) return
      if (x.type === "JSXText") out += x.value
      else if (x.type === "JSXExpressionContainer") {
        if (x.expression.type === "StringLiteral") out += x.expression.value
        else if (x.expression.type !== "JSXEmptyExpression") ok = false
      } else if (x.type === "JSXElement" || x.type === "JSXFragment") x.children.forEach(go)
      else ok = false
    }
    go(n)
    return ok ? out.replace(/\s+/g, " ").trim() : null
  }
  return null
}
// Is this English line one Pi says? Whole, as its hook, or as the opening
// sentence a verdict is cut to.
function spokenEn(en) {
  const a = norm(en)
  if (a.length < 4) return false
  if (EN.has(speakable(a)) || EN.has(speakable(spokenHook(a)))) return true
  return false
}

const lines = new Map()
function add(it, from) {
  const a = norm(it)
  if (a.length < 4 || !/[a-zà-ù]{2}/i.test(a)) return
  for (const t of new Set([a, spokenHook(a)])) {
    const said = speakableIt(t)
    if (said.length < 4) continue
    if (!lines.has(said)) lines.set(said, { key: voiceKey(said), text: said, from })
  }
}

function walk(n, fn) {
  if (!n || typeof n.type !== "string") return
  fn(n)
  for (const k in n) {
    if (k === "loc" || k === "leadingComments" || k === "trailingComments" || k === "innerComments") continue
    const v = n[k]
    if (Array.isArray(v)) v.forEach(x => walk(x, fn))
    else if (v && typeof v.type === "string") walk(v, fn)
  }
}
function literalsIn(n) {
  const out = []
  walk(n, x => { const s = lit(x); if (s != null && (x.type === "StringLiteral" || x.type === "TemplateLiteral")) out.push(s) })
  return out
}

let pairs = 0, tablesPaired = 0, tablesLoose = 0
for (const rel of SOURCES) {
  let src, ast
  try { src = readFileSync(path.join(ROOT, rel), "utf8") } catch { continue }
  try { ast = babelParse(src, { sourceType: "module", plugins: ["jsx"] }) } catch (e) { console.warn("parse failed", rel, e.message); continue }
  const decls = new Map()
  walk(ast.program, n => {
    // tr("en", "it"), L("en", "it"), Ln("en", "it")
    if (n.type === "CallExpression" && n.callee.type === "Identifier" &&
        ["tr", "L", "Ln"].includes(n.callee.name) && n.arguments.length >= 2) {
      const en = lit(n.arguments[0]), it = lit(n.arguments[1])
      if (en != null && it != null) { pairs++; if (spokenEn(en)) add(it, rel) }
    }
    // isIt() ? "it" : "en"
    if (n.type === "ConditionalExpression" && n.test.type === "CallExpression" &&
        n.test.callee.type === "Identifier" && n.test.callee.name === "isIt") {
      const it = lit(n.consequent), en = lit(n.alternate)
      if (en != null && it != null) { pairs++; if (spokenEn(en)) add(it, rel) }
    }
    if (n.type === "VariableDeclarator" && n.id.type === "Identifier" && n.init) decls.set(n.id.name, n.init)
  })
  // NAME_IT laid over NAME: paired string by string when the two line up,
  // and when they do not, every sentence in the Italian table is listed,
  // because a table of Pi's lines is the likeliest thing in a file to be
  // spoken and a recording too many costs a second of synthesis.
  for (const [name, init] of decls) {
    if (!/_IT$/.test(name)) continue
    const enInit = decls.get(name.slice(0, -3))
    const itS = literalsIn(init), enS = enInit ? literalsIn(enInit) : []
    if (enInit && itS.length === enS.length) {
      tablesPaired++
      itS.forEach((it, i) => { if (spokenEn(enS[i])) add(it, rel) })
    } else {
      tablesLoose++
      itS.filter(t => t.length >= 10 && /\s/.test(t)).forEach(t => add(t, rel))
    }
  }
}

// The hints, Italian all the way through.
const SPEECH_KEYS = new Set(["hint", "text", "say", "says", "pi", "coachTip", "quip"])
for (let k = 1; k <= 22; k++) {
  let src
  try { src = readFileSync(path.join(ROOT, `pool-it/ch${k}.js`), "utf8") } catch { continue }
  walk(babelParse(src, { sourceType: "module" }).program, n => {
    if (n.type === "ObjectProperty" && !n.computed && SPEECH_KEYS.has(n.key.name || n.key.value)) {
      const v = lit(n.value); if (v && v.length >= 10) add(v, `pool-it/ch${k}.js`)
    }
  })
}
// The beliefs, read back to the reader after a miss.
for (let k = 1; k <= 22; k++) {
  let src
  try { src = readFileSync(path.join(ROOT, `beliefs-it/b${k}.js`), "utf8") } catch { continue }
  walk(babelParse(src, { sourceType: "module" }).program, n => {
    if (n.type === "ObjectProperty" && !n.computed && (n.key.name || n.key.value) === "you") {
      const v = lit(n.value); if (v && v.length >= 8) add(v, `beliefs-it/b${k}.js`)
    }
  })
}
// And what the running app was heard to say in Italian. These are already
// in spoken form, so they are keyed as they stand.
try {
  const extra = JSON.parse(readFileSync(path.join(process.cwd(), "tools/voice-extra-it.json"), "utf8"))
  for (const said of (extra.lines || [])) {
    if (typeof said !== "string" || said.length < 4) continue
    if (!lines.has(said)) lines.set(said, { key: voiceKey(said), text: said, from: "harvest" })
  }
} catch {}

// The opening sentence of every coach line on its own, as the English list
// does: after a miss Pi says only the verdict's first sentence (verdictOnly
// in CoachMessage), and that cut string is a line in its own right.
for (const [said, rec] of [...lines.entries()]) {
  if (rec.from !== "Coach.jsx") continue
  const m = said.match(/^[^.!?]*[.!?]/)
  if (!m) continue
  const first = m[0].trim()
  if (first.length < 3 || first === said || lines.has(first)) continue
  lines.set(first, { key: voiceKey(first), text: first, from: "verdict" })
}

const out = [...lines.values()].sort((a, b) => a.key.localeCompare(b.key))
if (new Set(out.map(l => l.key)).size !== out.length) { console.error("key collision, stopping"); process.exit(1) }
writeFileSync(path.join(process.cwd(), "tools/voice-lines-it.json"),
  JSON.stringify(out.map(({ key, text }) => ({ key, text })), null, 1))
const chars = out.reduce((a, l) => a + l.text.length, 0)
console.log(`${out.length} Italian lines, ${chars.toLocaleString()} characters (${pairs} pairs read, ${tablesPaired} tables paired, ${tablesLoose} read whole)`)
console.log(`written to tools/voice-lines-it.json`)
