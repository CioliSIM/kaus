// ── SFX: THE SOUND A CONTROL MAKES WHEN YOU USE IT ──────────────────────
//
// Measured across the 22 chapters, sound coverage was wildly uneven:
// FunctionModule touched an audio call 42 times, Geometry 3D and
// Probability four times each, and not one chapter made a sound while
// something was being DRAGGED, which is the interaction most playgrounds
// are built on. Writing beeps into 22 files by hand would leave the same
// gaps a month from now, so the sound is attached once, here, and wired to
// every chapter from a single place in Module.jsx.
//
// Everything is gated on the same switch that silences Pi. Somebody who
// turned the voice off wants a quiet page, and a tick is not a loophole.
import { voiceOn as soundOn } from "./voicePref"

// One context for the whole app, and it is no longer this file's. The note
// that used to be here said three separate contexts had been merged into
// this one; counted again later, there were twenty-five, because each of the
// twenty-two chapters had quietly grown one of its own. They all come from
// audio.js now.
import { playOnCtx } from "./audio"

// A short shaped blip. Everything below is this with different numbers.
//
// THROUGH playOnCtx, NOT runningAudioCtx. The context takes a few tens of
// milliseconds to come out of suspended after the gesture that opened it,
// and a caller that asks for a RUNNING context in that window is handed
// nothing and plays nothing: the reader's first press of a session was
// silent. playOnCtx waits out that one resume and then calls this.
function blip(freq, { dur = 0.055, vol = 0.055, type = "sine", delay = 0 } = {}) {
  playOnCtx(c => {
    const t = c.currentTime + delay
    const o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.value = freq
    o.connect(g); g.connect(c.destination)
    // A ramp rather than a step: an oscillator switched on at full gain
    // clicks, and twenty of those while dragging is a rattle.
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.start(t); o.stop(t + dur + 0.02)
    o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
  })
}

// A control was pressed. Soft and low, because this fires on every button
// in the app and anything brighter becomes a woodpecker.
export function sfxTap() {
  if (!soundOn()) return
  blip(392, { dur: 0.05, vol: 0.05, type: "triangle" })
}

// A control was pressed and something opened or advanced: two notes up.
export function sfxStep() {
  if (!soundOn()) return
  blip(523, { dur: 0.07, vol: 0.05, type: "triangle" })
  blip(784, { dur: 0.10, vol: 0.045, type: "triangle", delay: 0.06 })
}

// Something is being dragged. The pitch follows the position, so a drag
// sounds like a sweep and the ear learns the direction of travel before
// the eye finds the readout. Rate limited, or a fast drag fires sixty
// times a second.
let lastDrag = 0
export function sfxDrag(v01) {
  if (!soundOn()) return
  const now = typeof performance !== "undefined" ? performance.now() : Date.now()
  if (now - lastDrag < 55) return
  lastDrag = now
  const v = Math.max(0, Math.min(1, Number(v01) || 0))
  // Just over an octave, which is wide enough to hear and narrow enough
  // not to shriek at the top of a long drag.
  blip(330 * Math.pow(2, v * 1.15), { dur: 0.035, vol: 0.032, type: "sine" })
}

// ── AND IT IS INSTALLED ONCE, FOR THE WHOLE APPLICATION ─────────────────
//
// This listener used to live in Module.jsx as `useChapterSfx`, attached to
// the slide container, which is why a chapter answered every press and the
// rest of the app answered none of them: the home, the skills map, the
// repair file, the practice card, the onboarding ladder and the opening's
// own pairing game were all silent. It is the same code, moved up to the
// root, so one install covers every screen there will ever be.
//
// It is delegated and passive: one pointerdown on the root, a pointermove
// that only speaks while something is being dragged, and a keydown for the
// readers who move a slider with the arrow keys. Nothing is attached to any
// control, so a new screen gets the sound by existing.
function dragReading(el, e) {
  const now = el.getAttribute?.("aria-valuenow")
  if (now != null) {
    const lo = parseFloat(el.getAttribute("aria-valuemin") ?? "0")
    const hi = parseFloat(el.getAttribute("aria-valuemax") ?? "100")
    if (hi > lo) return (parseFloat(now) - lo) / (hi - lo)
  }
  const box = (el.ownerSVGElement || el).getBoundingClientRect?.()
  if (!box || !box.width) return 0.5
  const horizontal = box.width >= box.height
  return horizontal ? (e.clientX - box.left) / box.width
                    : 1 - (e.clientY - box.top) / box.height
}

export function installSfx(root) {
  if (!root || !root.addEventListener) return () => {}
  let armed = null, origin = null, moved = false
  const down = e => {
    const t = e.target
    if (!t || !t.closest) return
    const control = t.closest('button,[role="button"],[role="slider"],[role="tab"],a[href],input,select,label,summary')
    const inDrawing = !!t.closest("svg")
    if (!control && !inDrawing) return
    // A CLOSED DOOR STILL ANSWERS. A disabled control used to return in
    // silence, and the sweep found 15 of the project's 25 silent presses were
    // exactly that: "answer both to commit", "locked", "Pick one, then
    // commit", "Finish this one first". The label says why it is shut, and
    // nothing at all said the press had even landed. sfxEdge is the sound
    // this file already keeps for reaching a boundary, which is what this is.
    if (control && (control.disabled || control.getAttribute?.("aria-disabled") === "true")) {
      sfxEdge(); return
    }
    armed = control || t
    origin = { x: e.clientX, y: e.clientY }
    moved = false
    sfxTap()
  }
  const move = e => {
    if (!armed || !origin) return
    if (!moved) {
      if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 4) return
      moved = true
    }
    sfxDrag(dragReading(armed, e))
  }
  const up = () => { armed = null; origin = null; moved = false }
  const key = e => {
    const t = e.target
    if (!t || !t.closest) return
    if (!/Arrow|Page|Home|End/.test(e.key)) return
    const sl = t.closest('[role="slider"]')
    if (sl) sfxDrag(dragReading(sl, { clientX: 0, clientY: 0 }))
  }
  // CAPTURE, NOT BUBBLE. On the document this has to see the press before
  // anything inside can stop it: parametric/7's "watch the wheel roll"
  // control sits on a figure whose own drag handler stops the pointerdown,
  // and that one press was the last silent control in the project. The
  // gesture listeners in audio.js are on capture for the same reason.
  // Passive as well, because this only ever makes a sound.
  const OPT = { capture: true, passive: true }
  root.addEventListener("pointerdown", down, OPT)
  window.addEventListener("pointermove", move, OPT)
  window.addEventListener("pointerup", up, OPT)
  window.addEventListener("pointercancel", up, OPT)
  root.addEventListener("keydown", key, OPT)
  return () => {
    root.removeEventListener("pointerdown", down, OPT)
    window.removeEventListener("pointermove", move, OPT)
    window.removeEventListener("pointerup", up, OPT)
    window.removeEventListener("pointercancel", up, OPT)
    root.removeEventListener("keydown", key, OPT)
  }
}

// Reached a boundary, a snap point, or the end of a track.
export function sfxEdge() {
  if (!soundOn()) return
  blip(240, { dur: 0.08, vol: 0.05, type: "triangle" })
}
