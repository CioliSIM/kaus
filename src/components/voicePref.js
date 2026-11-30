// ── HOW LONG SILENCE LASTS ───────────────────────────────────────────────
//
// Pi is not decoration on top of the chapters, he is the thing that makes
// Kaus a tutor instead of a book, and the switch that silences him used to
// be written into localStorage, where it stays for good. One right-click on
// the first evening and the reader never hears him again, on any chapter,
// for the rest of the year, probably having forgotten they ever pressed
// anything. That is how a tutor quietly turns back into a textbook.
//
// A page that speaks on its own still owes the reader a way to stop it: a
// shared room, a library, a classroom with the projector on. So the switch
// stays. What changed is how long it is remembered.
//
//   "session"  the silence lasts the sitting. Close the tab, come back
//              tomorrow, and Pi is there again, because he is part of the
//              thing rather than a feature that was switched off once.
//   "forever"  the old behaviour: once muted, muted until turned back on.
//
// One line decides it, and everything that asks about sound (the voice,
// the coach's tones, the clicks and drags of every chapter) reads the
// answer from here.
export const SILENCE_LASTS = "session"

import { carryOver } from "./kausStorage"

const VOICE_KEY = carryOver("delta_voice", "kaus_voice")

function store() {
  try {
    return SILENCE_LASTS === "forever" ? window.localStorage : window.sessionStorage
  } catch { return null }
}

// A reader who muted under the old rule still carries a "0" in
// localStorage. Nothing reads it while silence is session-scoped, and it is
// cleared once here so that switching SILENCE_LASTS back to "forever"
// starts from what the reader asks for then, not from a press they made
// months ago and have forgotten.
if (SILENCE_LASTS !== "forever") {
  try { window.localStorage.removeItem(VOICE_KEY) } catch {}
}

export function voiceOn() {
  try {
    const s = store()
    return !s || s.getItem(VOICE_KEY) !== "0"
  } catch { return true }
}

export function writeVoicePref(on) {
  try {
    const s = store()
    if (s) s.setItem(VOICE_KEY, on ? "1" : "0")
  } catch {}
}

// ── WHICH VOICE, NOT JUST WHETHER ────────────────────────────────────────
//
// On a phone this is not a preference, it is a repair. iOS hands a web page
// only the compact system voices: the Enhanced and Premium packs a reader
// can download in Settings are for the operating system's own Spoken
// Content and are never exposed to a browser, and since every browser on
// iOS runs WebKit there is no browser that escapes it. So the best a page
// can do on a phone is choose well among a short list of ordinary voices,
// and which of them is least bad differs by device and by ear. Nobody can
// decide that from here.
//
// Unlike the silence, this is remembered for good. A reader who has found
// the voice they can stand should not have to find it again tomorrow.
const VOICE_NAME_KEY = carryOver("delta_voice_name", "kaus_voice_name")

export function readVoiceName() {
  try { return window.localStorage.getItem(VOICE_NAME_KEY) || null } catch { return null }
}

export function writeVoiceName(name) {
  try {
    if (name) window.localStorage.setItem(VOICE_NAME_KEY, name)
    else window.localStorage.removeItem(VOICE_NAME_KEY)
  } catch {}
}
