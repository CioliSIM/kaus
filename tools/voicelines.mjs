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
const FILES = [
  "Coach.jsx", "PiArrival.jsx", "PracticeSession.jsx", "CoachOverlay.jsx",
  "CoachCompanion.jsx", "ChapterClose.jsx", "Repair.jsx",
  ...readdirSync(path.join(ROOT, "modules")).filter(f => f.endsWith(".jsx")).map(f => "modules/" + f),
]
const PAT = [
  /\bsay=\{?"((?:[^"\\]|\\.){10,300})"/g,
  /\bmessage=\{?"((?:[^"\\]|\\.){10,300})"/g,
  /^\s{2,}"((?:[^"\\]|\\.){25,300})",?\s*$/gm,
]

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
for (const rel of FILES) {
  let src
  try { src = readFileSync(path.join(ROOT, rel), "utf8") } catch { continue }
  for (const re of PAT) for (const m of src.matchAll(re)) {
    const raw = m[1]
    if (!/[a-z]{3}/.test(raw)) continue
    if (/[{}<>]|style=|className=/.test(raw)) continue
    const said = speakable(raw.replace(/\\"/g, '"'))
    if (said.length < 12) continue
    if (!lines.has(said)) lines.set(said, { key: voiceKey(said), text: said, from: rel })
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
