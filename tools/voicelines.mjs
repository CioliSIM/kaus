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
  L:       { re: () => /\bL\(\s*"((?:[^"\\]|\\.){4,300})"/g, min: 4 },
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

const lines = new Map()
for (const { file: rel, pat } of SOURCES) {
  let src
  try { src = readFileSync(path.join(ROOT, rel), "utf8") } catch { continue }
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
      const said = speakable(raw.replace(/\\"/g, '"'))
      if (said.length < min) continue
      if (!lines.has(said)) lines.set(said, { key: voiceKey(said), text: said, from: rel })
    }
  }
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
