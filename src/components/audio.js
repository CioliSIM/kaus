// ── ONE AUDIO CONTEXT, FOR THE WHOLE APPLICATION ────────────────────────
//
// Every file that makes a sound had solved the same problem on its own, and
// the fix each of them wrote is correct inside its own file and wrong across
// the application. Counted: twenty-two chapter modules with a private
// singleton each, plus sfx.js, plus the coach, plus useSounds. Twenty-five
// possible AudioContexts in one document.
//
// Each of those files carries a comment explaining that a browser caps the
// live contexts a page may hold (WebKit at four to six, Chrome at six) and
// that past the cap the constructor throws straight into a bare catch, so
// every sound dies silently for the rest of the session with nothing in the
// console. That is exactly what happens here, just one level up: a reader
// who makes a sound in four or five different chapters in one sitting, which
// is an ordinary evening in this app, opens a context in each of them and
// then the next chapter is mute. Nothing in the console, and nothing the
// reader can do about it except reload.
//
// So there is one, here, and everything else asks this file for it. It is
// created on first use rather than at import, because a context built before
// any user gesture starts suspended and some browsers count it against the
// cap anyway.

// ── AND ONE SWITCH, FOR THE WHOLE APPLICATION TOO ───────────────────────
//
// sfx.js said it already: "Everything is gated on the same switch that
// silences Pi. Somebody who turned the voice off wants a quiet page, and a
// tick is not a loophole." It was true of sfx.js and of nothing else.
// Measured with the switch off: a practice answer still played its five-note
// chord and the Continue still ticked, because useSounds asks for the
// context directly; the coach's own correct and wrong tones did the same;
// and all twenty-two chapters have a private playSound that checks only
// whether a context exists. Three of the four sound paths in the app ignored
// the reader.
//
// The gate belongs here for the same reason the context does: this is the
// one place everything that makes a sound has to come through. With the
// switch off there is no context to hand out, so sfx, the chapters, the
// coach's tones and the practice chords all fall silent together, and they
// all come back the moment it is turned on, because the question is asked
// per call rather than once at import.
//
// Speech is NOT gated here. Pi's voice goes through speechSynthesis, not
// through an AudioContext, and Coach.jsx turns that off on the same switch.
// The switch itself, and how long it is remembered, live in voicePref.js.
import { voiceOn as soundOn } from "./voicePref"

let _ctx = null
let _gestured = false
let _resuming = false

// NOTHING IS BUILT BEFORE THE READER HAS TOUCHED THE PAGE.
//
// A context created on a page nobody has interacted with starts suspended,
// and every attempt to resume it prints "The AudioContext was not allowed to
// start" to the console. Measured over six screens and three chapters: 120 of
// them, which is the only warning the application produces at all. It is also
// wasteful, because the browser counts that suspended context against the cap
// this file exists to respect.
//
// So the first touch, key or tap is what opens the gate, and the same handler
// wakes a context the browser has parked while the tab sat in the background.
// The listeners stay on: they are passive, they do nothing but set a flag, and
// a tab can be backgrounded any number of times in one session.
function markGesture() {
  _gestured = true
  wake()
}
function wake() {
  if (!_ctx || _ctx.state !== "suspended" || _resuming) return
  _resuming = true
  try { _ctx.resume().catch(() => {}).finally(() => { _resuming = false }) }
  catch { _resuming = false }
}
if (typeof window !== "undefined") {
  for (const ev of ["pointerdown", "keydown", "touchstart"]) {
    try { window.addEventListener(ev, markGesture, { capture: true, passive: true }) } catch {}
  }
}

// A GESTURE THAT HAPPENED BEFORE THIS FILE LOADED STILL COUNTS.
//
// The listeners above only see what arrives after this module is imported,
// and this module arrives with the chapter's chunk. Measured: the first real
// press on a freshly opened chapter was made BEFORE the import landed, so the
// flag was still false when the sound was asked for and that one press was
// silent. The browser remembers the activation whether or not anybody was
// listening, so ask it as well. Chrome and the browsers built on it implement
// this; where it is missing the answer is undefined and nothing changes.
function hasGestured() {
  if (_gestured) return true
  try {
    const ua = navigator.userActivation
    if (ua && ua.hasBeenActive) { _gestured = true; return true }
  } catch {}
  return false
}

export function sharedAudioCtx() {
  if (!soundOn()) return null
  if (!hasGestured()) return null
  try {
    if (!_ctx) {
      const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)
      if (!AC) return null
      _ctx = new AC()
      // ON AN IPHONE WITH THE RING SWITCH ON SILENT, WEB AUDIO IS MUTED and
      // an <audio> element is not, so Pi's recorded voice played and every
      // chime around it did not: a right answer with no sound, on the phone
      // most readers use. Safari 17 lets a page say its sound is playback
      // rather than ambient, which is what a voice and its chimes are.
      try { if (navigator.audioSession) navigator.audioSession.type = "playback" } catch {}
    }
    wake()
    return _ctx
  } catch { return null }
}

// The same context, but only once it is actually running. A caller that
// schedules against currentTime wants this one: on a suspended context the
// clock does not advance, so the note is queued for a moment that never
// arrives and the next resume plays all of them at once.
export function runningAudioCtx() {
  const c = sharedAudioCtx()
  return c && c.state === "running" ? c : null
}

// ── AND THE FIRST PRESS OF A SESSION IS NOT SILENT ──────────────────────
//
// resume() is a promise. The gate above opens on the gesture, the context is
// created and asked to wake, and for the next few tens of milliseconds its
// state is still "suspended": every caller asks runningAudioCtx(), is handed
// null, and drops the sound. Measured with a probe that counts the
// oscillators each press starts: with 250ms between opening the gate and
// pressing a control, a quarter of the presses in two chapters made no sound
// at all; with 1500ms, all of them did. The reader's own first press is
// exactly the 250ms case.
//
// So a sound asks for the context through this instead. If it is running the
// note is played now, which is every press after the first. If it is only
// suspended the resume is awaited ONCE and the note plays on the other side
// of it, a few tens of milliseconds late and audible, rather than never.
// Nothing is queued against a stopped clock: the callback re-reads
// currentTime when it finally runs.
export function playOnCtx(fn) {
  const c = sharedAudioCtx()
  if (!c) return
  if (c.state === "running") { try { fn(c) } catch {} ; return }
  try {
    c.resume().then(() => { if (c.state === "running") { try { fn(c) } catch {} } })
     .catch(() => {})
  } catch {}
}

// ONE ANSWER, ONE CHIME. A right answer in practice played the practice
// card's major chord and, a moment later, Pi's own sting for "correct",
// which is the same four notes on a slightly different beat: the two
// chords landed on top of each other and smeared, and a wrong answer
// stacked two different falling pairs the same way. The practice chime
// leaves a mark here and Pi's answer stings stand down for a moment after
// it. Pi's sting still plays wherever no chime came first.
let _chimeAt = 0
export function markChime() {
  _chimeAt = typeof performance !== "undefined" ? performance.now() : Date.now()
}
export function chimedRecently(ms = 900) {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now()
  return now - _chimeAt < ms
}
