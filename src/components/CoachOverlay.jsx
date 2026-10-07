import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Coach, { schedulePresence, clearPresence } from "./Coach"

// ── Global event bus ──────────────────────────────────────────────────────────
const _listeners = new Set()
const _visListeners = new Set()

// This overlay is the AMBIENT channel, the small figure in the bottom-right
// corner. A foreground coach, a guide bar in the middle of the slide, takes
// the floor by calling setCoachOverlayVisible(false). Hiding the overlay is
// not enough on its own: a coachSay() fired in the same instant still sets
// message and active, so the figure visibly lights up and is then cut down
// by the hide, which reads as a flash. The channel therefore carries a real
// claimed/free state, and a line that arrives while it is claimed is DROPPED
// at the bus rather than rendered and killed. The ambient voice is
// suppressed because something else OWNS the channel, which is an ownership
// question and not a visibility one. Dropped, not queued, on purpose: an
// ambient aside is only worth hearing at the moment it applies, and
// replaying it when the guide finishes would put the figure a paragraph
// behind the reader.
let _claimed = false
export function isCoachOverlayClaimed() { return _claimed }

export function coachSay(mood, message) {
  clearPresence()  // stop any pending presence message when Pi speaks
  if (_claimed) return
  _listeners.forEach(fn => fn({ mood, message }))
}

// Pi speaks naturally during silence
// context: "reading" | "exploring" | "thinking_aloud"
// delay: ms before first message (default 4s)
// This returns schedulePresence's teardown, and every module in the app
// calls it as `return piPresence(...)` from inside a useEffect, i.e. as
// though the return value WERE the cleanup. Returning anything else
// registers no cleanup at all: a phase that arms a 5s ambient line and then
// changes at 1s leaves the timer running, and the line lands on a phase the
// reader has already left, or, after unmount, over whatever screen comes
// next.
export function piPresence(context = "reading", delay = 4000) {
  return schedulePresence(context, (msg) => {
    if (_claimed) return   // re-checked at FIRE time, not at schedule time
    _listeners.forEach(fn => fn({ mood: "idle", message: msg }))
  }, delay)
}

export function piSilence() {
  clearPresence()
}

export function setCoachOverlayVisible(visible) {
  _claimed = !visible
  if (_claimed) clearPresence()   // nothing ambient pends while claimed
  _visListeners.forEach(fn => fn(visible))
}

// ── Overlay ───────────────────────────────────────────────────────────────────
// The figure is fixed in the bottom-right corner, but it is not a draggable
// or minimizable pill: there is no minimize and no dismiss control at all.
// It settles into a quiet, breathing shape between messages and then visibly
// HOPS back into an active, talking pose (bigger, bubble out, springy
// entrance) every time it has something to say. Going quiet is the whole of
// its dismissal.
export default function CoachOverlay({ dark, hide }) {
  const [mood, setMood]       = useState("idle")
  const [message, setMessage] = useState(null)
  const [active, setActive]   = useState(false)   // talking vs. quiet figure
  const [hidden, setHidden]   = useState(false)

  const settleTimer  = useRef(null)
  const hiddenRef    = useRef(false)

  // Event bus
  useEffect(() => {
    function handler({ mood: m, message: msg }) {
      // Second half of the same guard. `_claimed` catches a line sent
      // while a guide already holds the floor; this catches the frame-level
      // race where the claim lands between the send and this handler.
      if (hiddenRef.current) return
      setMood(m)
      setMessage(msg)
      setActive(true)
      clearTimeout(settleTimer.current)
      // Stays lit up long enough to read, then settles back to a quiet idle
      // figure on its own. It never disappears and never needs a click.
      const readMs = Math.max(3400, (msg?.length || 0) * 55)
      settleTimer.current = setTimeout(() => setActive(false), readMs)
    }
    _listeners.add(handler)
    return () => { _listeners.delete(handler); clearTimeout(settleTimer.current) }
  }, [])

  // Visibility events
  useEffect(() => {
    function handler(v) {
      hiddenRef.current = !v
      setHidden(!v)
      // Going quiet clears the pending line, so handing the channel back
      // later cannot replay a line belonging to a slide already left.
      if (!v) { setActive(false); setMessage(null); clearTimeout(settleTimer.current) }
    }
    _visListeners.add(handler)
    return () => _visListeners.delete(handler)
  }, [])

  // ── Module entry greeting ─────────────────────────────────────────────────
  // A timed greeting on module entry is deliberately not scheduled here. It
  // would fire coachSay() shortly after `hide` goes from true to false, the
  // same second in which the module's own first slide intro comes up in the
  // middle of the screen, and a greeting on a timer loses to the reader
  // opening a slide. Two things go wrong:
  //   1. It collides. The intro bar claims the ambient channel the moment
  //      it opens, so the greeting either never gets a word out or is cut
  //      down halfway.
  //   2. It is redundant. Every module opens on a real intro slide where
  //      the chapter is introduced properly, so a greeting that invites
  //      somebody to pick a chapter reaches somebody who just picked one.
  // Greeting on first meeting is the greet button's job on the home page
  // (`delta.piMet`) and the slide intro's job inside a module. This overlay
  // stays purely reactive: it speaks when a playground calls coachSay() or
  // piPresence(), and is otherwise a quiet figure.

  return (
    <AnimatePresence>
      {!hidden && !hide && (
        <motion.div
          key="coach-overlay"
          style={{
            position: "fixed", bottom: 16, right: 16, zIndex: 150,
            pointerEvents: "none",
          }}>
          {/* The key swap forces a real exit and entrance every time the
              figure lights up or settles back down: a visible hop, not a
              static figure whose bubble just appears beside it. */}
          <AnimatePresence mode="popLayout">
            <motion.div key={active ? "active" : "idle"}
              initial={{ opacity: 0, y: 64, scale: 0.7, rotate: active ? -6 : 0 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, y: 18, scale: 0.85 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              style={{ pointerEvents: "auto", transformOrigin: "bottom right" }}>
              {/* Pi is the same size whether he is speaking or waiting now.
                  The card beside him is small and flat, and an 84px figure
                  next to it read as a mascot with a caption rather than as
                  the same voice the rest of the app uses. */}
              <Coach mood={mood} message={active ? message : null} dark={dark}
                size={active ? 40 : 44} autoSpeak={active} showBubble={active}/>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
