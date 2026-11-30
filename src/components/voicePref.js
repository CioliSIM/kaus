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
