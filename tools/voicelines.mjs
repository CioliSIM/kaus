// ── EVERY LINE PI CAN SAY, WITH THE NAME ITS AUDIO FILE WILL HAVE ────────
//
// The browser's own voices are the only ones a web page can use, and on a
// phone they are poor. The way out is to speak every line once with a good
// engine and ship the audio, which turns Pi from a text-to-speech reader
// into something closer to a recording.
//
// This writes the list. It does NOT make any audio: that has to happen on a
// machine with a voice worth using. What it guarantees is that the name of
// each file is derived from the words themselves, by the same function the
// app will use at runtime, so a line and its recording can never drift
// apart. Change a line's wording and it simply has no recording any more
// and falls back to the browser, which is the safe direction to fail in.
import { speakable } from "../src/components/speakable.js"
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs"
import path from "node:path"

const ROOT = path.join(process.cwd(), "src/components")

// ── WHICH FILES HOLD WORDS PI SAYS ───────────────────────────────────────
// This list is the whole correctness of the thing, and it was wrong.
// It held the files that CALL the voice and not the files that hold the
// WORDS, and the two are not the same: Home.jsx speaks nothing itself, it
// builds the arrival script and hands it to PiArrival, so the four lines a
// first-time visitor hears, the very first words anybody hears from this
// site, were not on the list and had no recording. ux/coverage.mjs found
// them by watching what the browser engine was handed at runtime, which is
// the only test that cannot be fooled by a pattern that looks right.
// A file may name the patterns to use. Home.jsx does, because it is seven
// thousand lines of page as well as a script, and the loose "a long string
// alone on a line" rule would pull in half the prose on the home page.
// Everywhere else the loose rule is what catches the pools.
const SOURCES = [
  { file: "Coach.jsx" }, { file: "PiArrival.jsx" }, { file: "PracticeSession.jsx" },
  { file: "CoachOverlay.jsx" }, { file: "CoachCompanion.jsx" }, { file: "ChapterClose.jsx" },
  { file: "Repair.jsx" }, { file: "CoachMessage.jsx" }, { file: "SquarePlayground.jsx" },
  ...readdirSync(path.join(ROOT, "modules")).filter(f => f.endsWith(".jsx"))
    .map(f => ({ file: "modules/" + f })),
  { file: "Home.jsx", pat: ["L", "mood"] },
  // The three questions speak too, and every word of them is Pi's: the
  // prompt under each question and the answer he gives back to whichever
  // rung, field and goal the reader picks.
  { file: "Onboarding.jsx", pat: ["named", "pool"] },
  // ── AND THE 542 HINTS IN THE QUESTION BANK ───────────────────────────
  // The single biggest hole, and the last one. Every practice question
  // carries a `hint`, and pressing the hint button hands it straight to
  // PiSays, which speaks it: it is the one line a reader asks for out loud,
  // at the exact moment they are stuck. Not one of the 542 was on this list,
  // because the bank lives in src/components/pool/ch1.js to ch22.js and this
  // tool only ever looked at components.
  // `hint` only, and nothing else from those files: a question's prompt, its
  // explanation, its point and its champion move are all read with the eyes,
  // in the feedback box, and recording them would be twenty megabytes of
  // audio nobody ever plays.
  ...Array.from({ length: 22 }, (_, i) => ({ file: `pool/ch${i + 1}.js`, pat: ["speech"] })),
  // ── AND THE 369 BELIEFS ──────────────────────────────────────────────
  // After a wrong answer Pi reads the reader's own thought back to them,
  // which is the sentence this whole project is built around. It is
  // assembled at the moment of the miss, verdict then connector then
  // belief, so the three are spoken as three separate lines (see the `say`
  // array in CoachMessage) and each of them needs its own recording.
  ...Array.from({ length: 22 }, (_, i) => ({ file: `beliefs/b${i + 1}.js`, pat: ["youSaid"] })),
]

// Each pattern carries its own floor, because the floor is about how sure
// the shape makes us. A string sitting alone in an array could be anything,
// so it has to be long enough to read as a sentence. A string paired with
// one of Pi's six faces is speech and nothing else, so four characters is
// enough: "Hello." is a line he says, and on a phone the browser engine
// reading three words badly is exactly the complaint this whole channel
// exists to answer.
const PATS = {
  say:     { re: () => /\bsay=\{?"((?:[^"\\]|\\.){10,300})"/g },
  message: { re: () => /\bmessage=\{?"((?:[^"\\]|\\.){10,300})"/g },
  pool:    { re: () => /^\s{2,}"((?:[^"\\]|\\.){25,300})"[,\s}\])]*$/gm },
  // L("..."), the arrival script's own constructor
  L:       { re: () => /\bLn\(\s*"((?:[^"\\]|\\.){4,300})"/g, min: 4 },
  // ["...", "idle"] and friends: a line with the face he says it with
  mood:    { re: () => /\[\s*"((?:[^"\\]|\\.){4,300})",\s*"(?:idle|thinking|correct|wrong|proud|surprised|sly|warm)"/g,
             min: 4 },
  // A table keyed by chapter number: CHAPTER_OPEN is twenty-two sentences
  // held as `1: "..."`, which the bare-string rule cannot see because the
  // key is in front of it. This is the sentence that says what a chapter's
  // questions are really testing, and it is spoken in every single practice
  // session, which made it the most-heard uncovered line in the app.
  keyed:   { re: () => /^\s{2,}\d{1,3}:\s*"((?:[^"\\]|\\.){25,600})"[,\s}\])]*$/gm },
  // `pi: "..."` and the three answer tables in the opening questions, which
  // are `arithmetic: "..."` and the like. Only files that ask for this
  // pattern get it: a rule that reads any `word: "sentence"` would, in a
  // module, hoover up every slide title and hint in the chapter.
  // THE TAIL IS NOT ALWAYS A COMMA. A line that closes its object on the
  // same line ends `" },` and the first version of this rule, which
  // demanded a comma or nothing, missed every one of them. That is how the
  // prompt under each of the three questions, `pi: "..." },`, stayed
  // uncovered through two passes of this tool.
  named:   { re: () => /^\s{2,}[A-Za-z_]\w*:\s*"((?:[^"\\]|\\.){25,600})"[,\s}\])]*$/gm },
  // THE SLIDE GUIDES, WHICH ARE MOST OF WHAT PI SAYS INSIDE A CHAPTER.
  // Every module has its own SlideIntro and hands it `beats`, and a beat
  // carries its sentence as `text:`. Two hundred and sixty-one of them
  // across the twenty-two chapters, every one spoken out loud, and not one
  // was on this list: the generic "a long string alone on a line" rule
  // cannot see a string that has a key in front of it. ux/coverage3.mjs
  // caught the first of them in the quadratics opening slide.
  // The key list is deliberately short. Any `word: "..."` rule would take
  // every slide title, hint and caption in the app with it, and a recording
  // nobody ever plays is a megabyte and a minute of synthesis for nothing.
  // THE END OF THE LINE WAS THE WRONG THING TO INSIST ON.
  // This rule wanted the string to be the last thing on its line, which is
  // how a beat is written and is NOT how a coach tip is written: those sit
  // inside an options object with more properties after them on the same
  // line. Simone opened Systems of Equations and the first coach message he
  // met was read by the browser engine in a different voice, then the next
  // one came back in Pi's: twenty-nine literals in that one chapter were
  // missing, and every one of them was a coachTip or a hint that happened
  // to have a comma after it.
  // So the anchor is gone and `hint` is in the list. A hint is spoken out
  // loud in two places, the companion's offered hand inside a chapter and
  // PiSays over a practice question, which makes it one of the lines a
  // reader is most likely to hear.
  // AND A COLON WAS THE WRONG THING TO INSIST ON TOO.
  // The same line can arrive as an object property, `coachTip: "..."`, or
  // as a JSX attribute, `coachTip="..."`, and a chapter uses whichever fits
  // the component it is handing the line to. Systems of Equations writes
  // every one of its tips as an attribute, which is why relaxing the
  // end-of-line anchor alone changed nothing there: the rule was still
  // looking for a colon. Both forms now, with the optional brace that a JSX
  // attribute written `prop={"..."}` puts in the way.
  speech:  { re: () => /\b(?:text|say|says|pi|coachTip|quip|hint)\s*[:=]\s*\{?\s*"((?:[^"\\]|\\.){10,600})"/g,
             min: 10 },
  // coachSay("correct", "..."), the other way a module speaks: a mood and a
  // sentence, in that order, as arguments rather than as object keys. The
  // lines that arrive mid-exercise, when the reader has just moved
  // something or got something right, are all written this way.
  // Only the literal form can be caught. A line built with backticks and a
  // number in it, `x = ${x}. Square it first.`, is a different sentence on
  // every press and could not be recorded if we wanted to: those fall back
  // to the browser engine by design, which is what it is there for.
  coachSay:{ re: () => /\bcoachSay\(\s*"[a-z]+"\s*,\s*"((?:[^"\\]|\\.){10,600})"/g, min: 10 },
  // `you: "..."` in src/components/beliefs: the thought itself, in the
  // reader's voice. Nothing else from those files is spoken.
  youSaid: { re: () => /\byou\s*:\s*"((?:[^"\\]|\\.){8,400})"/g, min: 8 },
}
const DEFAULT_PATS = ["say", "message", "pool", "L", "mood", "keyed", "speech", "coachSay"]

// A SHORT, STABLE NAME. Not a counter, because a counter changes meaning
// the moment a line is inserted above it and every file after it would be
// wrong. The words decide the name, so the same words always find the same
// file and different words never collide into one.
export function voiceKey(spokenText) {
  let h1 = 0x811c9dc5, h2 = 0x01000193
  const s = String(spokenText)
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0
    h2 = Math.imul(h2 + c, 2246822519) >>> 0
  }
  return (h1.toString(36) + h2.toString(36)).slice(0, 12)
}

// ── A SPEECH ATTRIBUTE WHOSE VALUE IS AN EXPRESSION ──────────────────────
// `text={won ? "You were right and I was wrong..." : trapped ? "..." : "..."}`
// is three spoken lines inside one attribute, and no regex anchored to the
// start of the value can see past the `won ?`. The repair screen is written
// that way and all three of its closing lines were uncovered.
// So this one counts braces instead of matching a shape: from a speech
// attribute's opening brace to its matching close, every quoted string in
// between is a line Pi can say. Strings, comments and nested braces are
// skipped properly, which a regex cannot do.
const ATTR = /\b(?:text|say|says|message|pi|hint|coachTip|quip)\s*=\s*\{/g
function attrStrings(src) {
  const out = []
  for (const m of src.matchAll(ATTR)) {
    let i = m.index + m[0].length, depth = 1
    const n = src.length
    while (i < n && depth > 0) {
      const c = src[i]
      if (c === "{") { depth++; i++; continue }
      if (c === "}") { depth--; i++; continue }
      if (c === "/" && src[i + 1] === "/") { const j = src.indexOf("\n", i); i = j < 0 ? n : j; continue }
      if (c === "/" && src[i + 1] === "*") { const j = src.indexOf("*/", i); i = j < 0 ? n : j + 2; continue }
      if (c === '"' || c === "'" || c === "`") {
        const q = c; let j = i + 1
        while (j < n && src[j] !== q) { if (src[j] === "\\") j++; j++ }
        const body = src.slice(i + 1, j)
        if (q === '"' && body.length >= 10 && body.length <= 600) out.push(body)
        i = j + 1
        continue
      }
      i++
    }
  }
  return out
}

// ── TWO LANGUAGES IN THE SOURCE, ONE SET OF RECORDINGS ───────────────────
// The way in is translated (see lang.js): a string that used to be written
// "Go on" is now L("Go on", "Avanti"), and a table of lines is followed by
// its *_IT twin. The recordings are English, so the source is read the way
// it was before the Italian arrived: every L(...) or tr(...) whose first
// argument is a plain string collapses to that string, and every table
// whose name ends in _IT is dropped. Without this the Italian would be
// queued for an English voice, and the English lines now wrapped in L()
// would lose the shape the patterns below look for.
function skipString(src, i) {
  const q = src[i]; let j = i + 1
  while (j < src.length && src[j] !== q) { if (src[j] === "\\") j++; j++ }
  return j + 1
}
function closeOf(src, i) {
  // i is at an opening bracket; returns the index just past its match
  const open = src[i], close = { "(": ")", "[": "]", "{": "}" }[open]
  let depth = 0
  while (i < src.length) {
    const c = src[i]
    if (c === '"' || c === "'" || c === "`") { i = skipString(src, i); continue }
    if (c === "/" && src[i + 1] === "/") { const j = src.indexOf("\n", i); i = j < 0 ? src.length : j; continue }
    if (c === "/" && src[i + 1] === "*") { const j = src.indexOf("*/", i); i = j < 0 ? src.length : j + 2; continue }
    if (c === open) depth++
    else if (c === close) { depth--; if (depth === 0) return i + 1 }
    i++
  }
  return src.length
}
// THE CHAPTERS ARE TRANSLATED WHOLE NOW, AND A REGEX CANNOT READ THEM.
// A slide's Italian is a JSX fragment as often as a string, tr(<>…</>, <>…</>),
// and an Italian sentence is full of apostrophes ("l'unica") sitting in JSX
// text, where a quote-counting scanner takes them for the start of a string
// and reads the rest of the file inside out. So the source is parsed, every
// tr(...) or L(...) with an Italian argument is replaced by its English
// argument exactly as written, and only then do the patterns below run on
// it. The old string-only collapse stays behind as the fallback for a file
// the parser refuses.
import { parse as babelParse } from "@babel/parser"
function englishByParse(src) {
  const ast = babelParse(src, { sourceType: "module", plugins: ["jsx"], errorRecovery: false })
  const calls = []
  const walk = n => {
    if (!n || typeof n.type !== "string") return
    if (n.type === "CallExpression" && n.callee.type === "Identifier" &&
        (n.callee.name === "tr" || n.callee.name === "L") && n.arguments.length >= 2)
      calls.push(n)
    for (const k in n) {
      if (k === "loc" || k === "leadingComments" || k === "trailingComments" || k === "innerComments") continue
      const v = n[k]
      if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v.type === "string") walk(v)
    }
  }
  walk(ast.program)
  // An Italian table (a const whose name ends in _IT) is dropped here too,
  // by the parser's own bounds: its JSX text is full of apostrophes, and the
  // bracket scanner below would read "l'ora" as the start of a string.
  const tables = []
  for (const st of ast.program.body) {
    const d = st.type === "ExportNamedDeclaration" ? st.declaration : st
    if (d && d.type === "VariableDeclaration" &&
        d.declarations.some(x => x.id.type === "Identifier" && /_IT$/.test(x.id.name)))
      tables.push({ start: st.start, end: st.end, drop: true })
  }
  const parts = [...calls, ...tables].sort((a, b) => a.start - b.start)
  const english = (from, to) => {
    let out = "", at = from
    for (const c of parts) {
      if (c.start < at || c.end > to) continue
      if (c.drop) { out += src.slice(at, c.start); at = c.end; continue }
      const a = c.arguments[0]
      out += src.slice(at, c.start) + english(a.start, a.end)
      at = c.end
    }
    return out + src.slice(at, to)
  }
  return english(0, src.length)
}
function englishOnly(src) {
  try { src = englishByParse(src) } catch { /* fall back to the string-only collapse below */ }
  // drop the Italian tables
  for (;;) {
    const m = /\bconst\s+\w+_IT\s*=\s*([\[{])/.exec(src)
    if (!m) break
    const start = m.index, b = m.index + m[0].length - 1
    src = src.slice(0, start) + src.slice(closeOf(src, b))
  }
  // collapse L("en", it) and tr("en", it) to "en"
  const re = /(^|[^\w.])(?:L|tr)\(\s*"/g
  let out = "", last = 0, m
  while ((m = re.exec(src))) {
    const callStart = m.index + m[1].length
    const paren = src.indexOf("(", callStart)
    const strStart = src.indexOf('"', paren)
    const strEnd = skipString(src, strStart)
    const after = src.slice(strEnd).match(/^\s*,/)
    if (!after) continue
    const end = closeOf(src, paren)
    out += src.slice(last, callStart) + src.slice(strStart, strEnd)
    last = end
    re.lastIndex = end
  }
  return out + src.slice(last)
}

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

const lines = new Map()
for (const { file: rel, pat } of SOURCES) {
  let src
  try { src = englishOnly(readFileSync(path.join(ROOT, rel), "utf8")) } catch { continue }
  // the brace scanner runs on every source file: it is about where a line is
  // handed over, not about how the file happens to be written
  for (const body of attrStrings(src)) {
    if (!/[a-z]{3}/.test(body)) continue
    if (/[{}<>]|style=|className=/.test(body)) continue
    if (/\b(?:clamp|calc|rgba?|var|translate|linear-gradient)\(|\d(?:px|rem|vw|vh)\b/.test(body)) continue
    if (/:\s*$/.test(body)) continue
    if (/^[a-z]{2}/.test(body)) continue
    const said = speakable(body.replace(/\\"/g, '"'))
    if (said.length < 10) continue
    if (!lines.has(said)) lines.set(said, { key: voiceKey(said), text: said, from: rel })
  }
  for (const name of (pat || DEFAULT_PATS)) {
    const { re, min = 12 } = PATS[name]
    for (const m of src.matchAll(re())) {
      const raw = m[1]
      if (!/[a-z]{3}/.test(raw)) continue
      if (/[{}<>]|style=|className=/.test(raw)) continue
      // ── THREE THINGS THAT LOOK LIKE LINES AND ARE NOT ────────────────
      // A CSS value. `clamp(1.12rem,4vw,1.38rem)` sat in the list wearing
      // one of the speech keys, and would have been read out loud by a
      // voice actor at four in the morning.
      if (/\b(?:clamp|calc|rgba?|var|translate|linear-gradient)\(|\d(?:px|rem|vw|vh)\b/.test(raw)) continue
      // A lead-in that is always glued to something else. "You still
      // think:" is never said on its own, so a recording of it is a file
      // that can never be found.
      if (/:\s*$/.test(raw)) continue
      // The tail of a sentence that begins somewhere else: a fragment
      // starting with a lower-case WORD, such as "then here is the one I
      // would have asked next". A line that starts with a lower-case
      // single letter is a different thing and stays, because that is how
      // a sentence about x or n begins.
      if (/^[a-z]{2}/.test(raw)) continue
      // The names of the engine's voices. getBestVoice in Coach.jsx lists
      // them one per line, which is exactly the shape of a line of speech,
      // and eight of them were on this list waiting to be recorded: "Microsoft
      // Ryan Online (Natural) - English (United Kingdom)", read aloud by Ryan.
      if (/^(?:Microsoft|Google) .*English/.test(raw)) continue
      const said = speakable(raw.replace(/\\"/g, '"'))
      if (said.length < min) continue
      if (!lines.has(said)) lines.set(said, { key: voiceKey(said), text: said, from: rel })
      // A LONG LINE IS SPOKEN AS ITS HOOK. Coach hands a block over 200
      // characters to the voice as its first sentence and its question
      // (spokenHook in Coach.jsx), so the recording it looks for is the
      // hook's, and only the whole line was ever on this list. Pi then sat
      // silent on exactly the longest replies until the speaker was pressed,
      // which plays the whole line. Both are listed now.
      const hooked = spokenHook(raw.replace(/\\"/g, '"'))
      if (hooked !== raw.replace(/\s+/g, " ").trim()) {
        const h = speakable(hooked)
        if (h.length >= min && !lines.has(h)) lines.set(h, { key: voiceKey(h), text: h, from: "hook" })
      }
    }
  }
}
// ── AND WHAT THE APP WAS HEARD TO SAY ────────────────────────────────────
// Reading the source and looking for shapes has been wrong three times, each
// time in a way the source could not show: a file nobody scanned, an equals
// sign where a colon was expected, a string that was not last on its line.
// ux/voiceharvest.mjs asks the other way round: it opens every slide of
// every chapter, the home, the questions and a practice run, and records
// what the app hands to the speech layer. Whatever that walk heard and this
// tool could not find lives in tools/voice-extra.json, and is merged here.
// The entries are already in spoken form, so they are keyed as they stand.
try {
  const extra = JSON.parse(readFileSync(path.join(process.cwd(), "tools/voice-extra.json"), "utf8"))
  for (const said of (extra.lines || [])) {
    if (typeof said !== "string" || said.length < 6) continue
    if (!lines.has(said)) lines.set(said, { key: voiceKey(said), text: said, from: "harvest" })
  }
} catch {}

// ── THE FIRST SENTENCE OF A VERDICT, ON ITS OWN ──────────────────────────
// After a wrong answer the panel prints the whole message and Pi speaks only
// its opening sentence, then the connector, then the belief: verdictOnly()
// in CoachMessage cuts at the first full stop. That cut string is not any of
// the lines above, so the most-heard moment in the app, the one right after
// a miss, had no recording for its first word. Every pool line's first
// sentence is added here as a line in its own right. They are short, there
// are about a hundred and thirty of them, and one of them is "No."
// Only the lines that verdictOnly can ever be handed, which are the pools in
// Coach.jsx that getMsg draws from. Applied to every line in the project it
// added thirteen hundred fragments nobody will ever hear.
for (const [said, rec] of [...lines.entries()]) {
  if (rec.from !== "Coach.jsx") continue
  const m = said.match(/^[^.!?]*[.!?]/)
  if (!m) continue
  const first = m[0].trim()
  if (first.length < 3 || first === said || lines.has(first)) continue
  lines.set(first, { key: voiceKey(first), text: first, from: "verdict" })
}

const out = [...lines.values()].sort((a, b) => a.key.localeCompare(b.key))
const keys = new Set(out.map(l => l.key))
if (keys.size !== out.length) { console.error("key collision, stopping"); process.exit(1) }

// The list is a BUILD input, not something the site serves: the app works
// the key out from the words it already has, so shipping 167 KB of the same
// words to every visitor would buy nothing.
writeFileSync(path.join(process.cwd(), "tools/voice-lines.json"),
  JSON.stringify(out.map(({ key, text }) => ({ key, text })), null, 1))
const chars = out.reduce((a, l) => a + l.text.length, 0)
console.log(`${out.length} lines, ${chars.toLocaleString()} characters, 0 key collisions`)
console.log(`written to tools/voice-lines.json`)
