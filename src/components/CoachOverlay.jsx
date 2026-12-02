import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Coach, { schedulePresence, clearPresence, piSpeak, piSound, piExclaim, isVoiceOn, isSpeaking } from "./Coach"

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
// ── how wide the screen is ───────────────────────────────────────────────
// The corner is a margin on a laptop and the reader's text on a phone. The
// figure stands in the bottom right of a 390px screen, which is on top of
// whatever is there: caught standing over the "spot the type" control on the
// last slide of chapter one. Taps already pass through him under 600px, by a
// rule in index.css; what was left was the ink. See the opacity below.
function usePhone(px = 600) {
  const [on, setOn] = useState(() => {
    try { return window.matchMedia(`(max-width:${px}px)`).matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia(`(max-width:${px}px)`) } catch { return }
    const f = e => setOn(e.matches)
    setOn(mq.matches)
    try { mq.addEventListener("change", f) } catch { mq.addListener(f) }
    return () => { try { mq.removeEventListener("change", f) } catch { mq.removeListener(f) } }
  }, [px])
  return on
}

let _claimed = false
export function isCoachOverlayClaimed() { return _claimed }

// THE FLOOR AND THE VOICE ARE TWO DIFFERENT THINGS, AND CONFLATING THEM
// COST EVERY SPOKEN REACTION INSIDE A CHAPTER.
//
// A slide's own coach bar claims the corner (setCoachOverlayVisible(false))
// so that two figures are never on screen at once. Claiming used to return
// out of coachSay() entirely, and coachSay is the ONLY channel the verdicts
// and the between-slide lines travel on. The bar is mounted for the whole
// time the reader is inside a chapter, which is the whole time those lines
// are produced, so every one of them was printed on screen and none of them
// was ever spoken. Measured with a stub speech engine over chapter 1:
// 4 lines produced, 4 dropped, 0 delivered, and not one of them reached
// speechSynthesis.speak() at all. That is the reported "the message appears
// but I hear nothing".
//
// The claim now suppresses the FIGURE only. When it is held, the line is
// handed straight to the voice, where the speech queue already decides what
// waits and what interrupts.
function sayAloud(mood, message) {
  if (!message || typeof message !== "string") return
  if (!isVoiceOn()) return
  try { piExclaim(mood) } catch {}
  try { piSound(mood) } catch {}
  // A REACTION TAKES THE CHANNEL. AN ARRIVAL REMARK DOES NOT.
  //
  // Most lines here are an answer to something the reader just did, so they
  // cut in rather than queueing behind an ambient line that is no longer
  // about anything on screen. But every module also says a one-line motto
  // for the slide it has just moved to, eighty milliseconds after the slide
  // mounts, on this same channel. With the slide bar silent that was the
  // only voice in the room; now that the bar speaks its own line again, the
  // motto arrived a third of a second into it and cut it off, on every
  // slide change, in all twenty-two chapters. Measured on combinatorics/5:
  // the bar's line died 464ms into a 6.5 second line.
  //
  // So the moods that mean "I am reacting to you" keep the priority channel,
  // and the ambient ones are dropped if something is already being said. Not
  // queued: a motto that arrives ten seconds late is about a screen the
  // reader has moved on from, which is the thing the comment above was
  // written to avoid in the first place.
  const AMBIENT = mood === "exploring" || mood === "idle" || mood === "reading" || mood === "thinking_aloud"
  if (AMBIENT && isSpeaking()) return
  piSpeak(message, mood, null, true).catch(() => {})
}

export function coachSay(mood, message) {
  clearPresence()  // stop any pending presence message when Pi speaks
  if (_claimed) { sayAloud(mood, message); return }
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

// ── TWO OWNERS, ONE CORNER ──────────────────────────────────────────────────
//
// Two different kinds of caller decide whether the ambient figure is there.
// A MODE takes it for as long as it is on screen: the practice session, and
// a chapter's landing page, which is deliberately coach-free. A SLIDE takes
// it for as long as its own guide bar is open, and two slides overlap every
// time the reader moves from one to the next.
//
// These were two independent switches writing the same boolean, and a
// boolean cannot describe an overlap. Both failures it produced were real
// and both were reported:
//
//   1. Arriving on a slide, the figure in the bottom-right corner appears
//      for a fraction of a second and is then taken away as the bar opens
//      in the middle. The leaving slide's bar closes on its own poll, which
//      can tick after the arriving slide has already claimed the corner,
//      and the closing one hands it back over a claim that is still live.
//   2. A chapter resumed at a saved slide has no figure in the corner at
//      all, for the whole chapter: the landing page's one-way "hide" ran on
//      mount and the one-way "show" lived in the handler for a button that
//      reader never pressed.
//
// So the two are kept apart. `_base` is what the mode wants, `_claims`
// counts the slides currently holding the corner, and the figure is there
// only when the mode wants it AND nothing is holding it. A mode may now say
// "show" at any moment without tearing the corner out from under a bar, and
// the last slide to let go is the one that gives it back.
let _base = true
let _claims = 0
function applyCoachOverlay() {
  const visible = _base && _claims === 0
  _claimed = !visible
  if (_claimed) clearPresence()   // nothing ambient pends while claimed
  _visListeners.forEach(fn => fn(visible))
}
// Taken by a mode: a practice session, or a chapter sitting on its landing
// page. Says nothing about slides.
export function setCoachOverlayVisible(visible) {
  _base = visible
  applyCoachOverlay()
}
// Taken by one slide's guide bar, for as long as that bar is mounted.
export function claimCoachOverlay() {
  _claims += 1
  applyCoachOverlay()
}
export function releaseCoachOverlay() {
  _claims = Math.max(0, _claims - 1)
  applyCoachOverlay()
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
  const phone = usePhone()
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
  // Introducing Pi is PiArrival's job on the home page, where he flies in
  // on his own once per session and says hello, and the slide intro's job
  // inside a module. App.jsx hides this overlay while the home screen is
  // up, so the two are never in the same corner at the same time. This overlay
  // stays purely reactive: it speaks when a playground calls coachSay() or
  // piPresence(), and is otherwise a quiet figure.

  // THE HAND-OVER IS A CUT, NOT A FADE.
  //
  // When a slide's own guide bar claims the corner, this used to leave
  // through AnimatePresence: a spring that drops the figure 18px, shrinks
  // it and fades it over about two tenths of a second. On a slide the
  // reader has just arrived at, that is a figure visibly being taken off
  // the screen in front of them, immediately before a second figure
  // springs up in the middle. Two animations in opposite directions,
  // a quarter of a second apart, read as a glitch rather than as one
  // voice moving.
  //
  // A claim is not the figure going away, it is the figure being
  // somewhere else, so it cuts. Handing the channel back still plays the
  // entrance below, because arriving is worth noticing. `hide`, which is
  // the whole overlay being switched off on the home screen, keeps its
  // animated exit: nothing is taking its place there.
  if (hidden) return null

  return (
    <AnimatePresence>
      {!hide && (
        <motion.div
          key="coach-overlay"
          style={{
            position: "fixed", bottom: 16, right: 16, zIndex: 150,
            pointerEvents: "none",
            // HE WAS STANDING OFF THE EDGE OF THE PHONE. The row is a
            // figure plus a panel that may run to 380px, and 30 + 380 on a
            // 390px screen with 16px of margin on the right is sixty pixels
            // of the sentence past the left edge, where it is simply not
            // there. The corner takes what the screen has.
            maxWidth: "calc(100vw - 32px)",
            display: "flex", justifyContent: "flex-end",
            boxSizing: "border-box",
          }}>
          {/* The key swap forces a real exit and entrance every time the
              figure lights up or settles back down: a visible hop, not a
              static figure whose bubble just appears beside it. */}
          <AnimatePresence mode="popLayout">
            <motion.div key={active ? "active" : "idle"}
              initial={{ opacity: 0, y: 64, scale: 0.7, rotate: active ? -6 : 0 }}
              // The opacity lives in the ANIMATE and not in the style: this
              // element is a motion.div whose animate already drives opacity
              // to 1, and a motion value beats an inline style every time.
              // Measured: with the style on it the corner figure came back
              // computed at 1 on a phone.
              animate={{ opacity: phone && !active ? 0.6 : 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, y: 18, scale: 0.85 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              // QUIET, HE LETS THE PAGE THROUGH HIM. Same treatment as the
              // arrival figure on the home page and for the same reason: on a
              // phone this corner is the reader's text, not a margin. Six
              // tenths is still plainly a figure and the words behind him are
              // readable; the instant he has something to say he is whole
              // again, because then he is the thing being read.
              style={{ pointerEvents: "auto", transformOrigin: "bottom right" }}>
              {/* Pi is the same size whether he is speaking or waiting now.
                  The card beside him is small and flat, and an 84px figure
                  next to it read as a mascot with a caption rather than as
                  the same voice the rest of the app uses. */}
              {/* `bubbleSolid` and `quietFx` are both about the one thing
                  that makes this instance different from every other Coach
                  in the app: it is not inside a card, it is on top of the
                  article. A translucent panel there has the page's own text
                  running underneath Pi's sentence, and the thought bubbles
                  and confetti are drawn outside the figure's box, which at
                  the corner of the screen means off it. */}
              <Coach mood={mood} message={active ? message : null} dark={dark}
                // Waiting on a phone he is smaller: at 320 the 44 figure stood
                // over the last four words of every line of a chapter's
                // opening paragraph.
                size={active ? 46 : (phone ? 36 : 44)} autoSpeak={active} showBubble={active}
                shell quietFx bubbleWidth={300} rowGap=".55rem"/>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
