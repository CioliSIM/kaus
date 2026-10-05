import { useState, useRef, useCallback, useEffect } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import Coach, { estimateSpeechMs } from "./Coach"
import { setCoachOverlayVisible } from "./CoachOverlay"

// ── FixedLayer ────────────────────────────────────────────────────────────────
// Every one of these overlays is `position: fixed`, which is supposed to
// mean "relative to the viewport" and normally does. But a CSS transform on
// ANY ancestor makes that ancestor the containing block for its fixed
// descendants instead, and every slide renders inside a
// `<motion.div initial={{y:24,scale:0.98}} animate={{y:0,scale:1}}>`. While
// that entrance is playing, and for as long as framer-motion leaves a
// transform or a `will-change: transform` on the node, `bottom: 0` stops
// meaning the bottom of the screen and starts meaning the bottom of a slide
// card that is several screens tall, so the bar renders far down the page,
// behind the card's own rounded edge and shadow, looking too low and cut
// off. A module intro is the worst case, because it opens on the first
// click or scroll, inside the first third of a second.
//
// The fix is structural rather than cosmetic: an overlay that means the
// viewport has to be OUTSIDE the transformed subtree, so it goes to
// document.body through a portal and no ancestor can capture it again.
//
// Use it for anything `position: fixed` rendered from inside slide, module
// or card content. It is not needed for something already mounted at the
// top of the tree, but it costs nothing there either.
//
// Portalling on its own is not enough, because a portal also escapes the
// one thing that was still working: a slide that has been left is hidden
// with `display: none`, which used to take its overlay down with it. Once
// the overlay lives on document.body, `display: none` on the slide no
// longer reaches it, so the bar of the slide being left stays on screen
// beside the bar of the slide just opened and the two talk over each other.
//
// So the layer keeps a zero-height anchor at its ORIGINAL place in the tree
// and mirrors that anchor's visibility. An element with `display: none` has
// no layout box, and `offsetParent === null` is true exactly then, not
// merely when the element is scrolled out of view, which is why this is the
// right test and IntersectionObserver is the wrong one. Checked per
// animation frame, and only while `active`, so the overlay disappears in
// the same frame its slide does.
export function FixedLayer({ children, active = true }) {
  const anchorRef = useRef(null)
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    if (!active) { setOnScreen(true); return }
    let raf = 0
    const tick = () => {
      const el = anchorRef.current
      setOnScreen(!el || el.offsetParent !== null)   // no-op when unchanged
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active])
  return (
    <>
      <span ref={anchorRef} aria-hidden="true" style={{ display: "block", height: 0 }}/>
      {onScreen && typeof document !== "undefined" ? createPortal(children, document.body) : null}
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// COACH COMPANION
// ─────────────────────────────────────────────────────────────────────────────
// The coach is a companion rather than a marginal caption on every slide.
// It can STOP the lesson entirely, walk to the center of the screen, and
// either (a) offer a genuine hand when the reader is visibly stuck, in
// place of a tiny, easy-to-ignore hint button, or (b) throw a surprise
// mini-challenge built specifically for whatever is on screen right now,
// mid-slide, rather than as a bolted-on quiz at the end. There is no third,
// idle mode: nothing here fires on a timer.
//
// This file is the reusable plumbing, so every module can wire it up with a
// handful of calls instead of re-inventing it 22 times:
//
//   const pi = useCoachCompanion({ dark, hint:"..." })
//   ...
//   <SomeDragHandle onGrab={pi.poke} .../>          // harmless no-op today
//   onWrongAnswer={pi.bumpWrong}                     // counts toward "stuck"
//   onCorrectAnswer={pi.clearWrong}                  // resets that count
//   pi.challenge(<MyMiniGame .../>, { title:"..." }) // fire a surprise
//   <CoachTakeover {...pi.takeoverProps}/>           // render once, anywhere
//
// Deliberately NOT fully automatic: real "is the reader stuck" detection
// varies too much between a drag puzzle, a slider and a click game to infer
// generically, so the slide still decides WHEN to call bumpWrong or poke,
// and this owns the timing, the anti-nag rules and the takeover chrome.

function P(dark) {
  return {
    ink:  dark ? "#e8e0d4" : "#1a1814",
    ink2: dark ? "#9e9080" : "#4a4540",
    bdr:  dark ? "#2a2620" : "#ddd5c8",
    card: dark ? "#181510" : "#fffdf8",
    warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d4703a" : "#b3541f",
    sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#569182" : "#2d5a4e",
    sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#7f6626",
  }
}

// ── CoachTakeover ────────────────────────────────────────────────────────────
// NOT a modal. A centered card behind a dimmed full-screen backdrop blocks
// the whole screen and reads as a static wall. The coach physically arrives
// instead: a lively spring entrance rather than a fade, the message
// floating in bigger text on a translucent frosted panel with no opaque
// wall behind it, and the rest of the screen left visible and clickable
// underneath. So a bottom-anchored sheet that slides UP into view,
// frosted-glass background instead of a solid card, and no dimming layer at
// all, only an invisible click-catcher for tap-outside-to-dismiss.
export function CoachTakeover({
  open, dark, mood = "thinking", kind = "tip",
  title, body, actions, dismissible = true, onDismiss, children,
}) {
  const pal = P(dark)
  const accent = kind === "stuck" ? pal.warm : kind === "challenge" ? pal.sand : pal.sage
  const eyebrow = kind === "stuck" ? "Need a hand?" : kind === "challenge" ? "Pi's throwing down a challenge" : "Pi's got a minute"

  // Portalled for the same reason as CoachGuide: a bottom sheet and its
  // full-screen scrim both mean the viewport, and a transformed ancestor
  // would silently redefine that. See FixedLayer at the top of this file.
  return (
    <FixedLayer active={open}>
    <AnimatePresence>
      {open && (
        <>
          {dismissible && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={onDismiss}
              style={{ position: "fixed", inset: 0, zIndex: 399, background: "transparent" }}
            />
          )}
          <motion.div
            initial={{ opacity: 0, y: "12%" }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: "8%" }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            style={{
              position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 400,
              display: "flex", justifyContent: "center",
              padding: "0 1rem env(safe-area-inset-bottom,0) 1rem",
              pointerEvents: "none",
            }}>
            <motion.div
              onClick={e => e.stopPropagation()}
              initial={{ scale: 0.96 }} animate={{ scale: 1 }}
              style={{
                pointerEvents: "auto",
                width: "100%", maxWidth: 640, maxHeight: "76vh", overflowY: "auto",
                background: dark ? "rgba(20,17,13,0.86)" : "rgba(255,253,248,0.9)",
                backdropFilter: "blur(18px) saturate(1.4)", WebkitBackdropFilter: "blur(18px) saturate(1.4)",
                border: `1.5px solid ${accent}4d`, borderBottom: "none",
                borderTop: `4px solid ${accent}`,
                borderRadius: "26px 26px 0 0",
                padding: "1.7rem 1.9rem 1.9rem",
                boxShadow: "0 -18px 60px rgba(0,0,0,0.28)",
                position: "relative",
              }}>
              {dismissible && (
                <button onClick={onDismiss} aria-label="Close"
                  style={{
                    position: "absolute", top: 14, right: 16, background: "none",
                    border: "none", cursor: "pointer", fontSize: "1.4rem",
                    color: pal.ink2, lineHeight: 1, padding: "0.2rem 0.4rem",
                  }}>×</button>
              )}

              {/* The coach arrives with a spring hop, not a fade: the
                  same physical-presence language as the persistent corner
                  figure, just bigger while it takes center stage. */}
              <div style={{ display: "flex", gap: "1.2rem", alignItems: "flex-start" }}>
                <motion.div initial={{ y: -14, rotate: -8, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 340, damping: 16, delay: 0.05 }}
                  style={{ flexShrink: 0 }}>
                  <Coach mood={mood} message={body || title} dark={dark} size={76} autoSpeak={true} showBubble={false} />
                </motion.div>
                <div style={{ flex: 1, minWidth: 0, paddingTop: "0.3rem" }}>
                  <div style={{
                    fontFamily: "'DM Mono',monospace", fontSize: kind === "tip" ? "0.78rem" : "0.7rem", fontWeight: 800,
                    letterSpacing: "0.14em", textTransform: "uppercase", color: accent,
                    marginBottom: "0.6rem",
                  }}>
                    {eyebrow}
                  </div>
                  {title && (
                    <div style={{
                      fontFamily: "'Fraunces',serif", fontSize: "1.5rem", fontWeight: 600,
                      color: pal.ink, marginBottom: "0.6rem", lineHeight: 1.3,
                    }}>
                      {title}
                    </div>
                  )}
                  {body && (
                    // A tip body is set a touch bigger than the rest.
                    // Stuck-help and challenge prompts keep the smaller
                    // size, because the reason to enlarge a body is that
                    // it is being read rather than acted on.
                    <div style={{
                      fontFamily: "'Fraunces',serif", fontSize: kind === "tip" ? "1.4rem" : "1.25rem", color: pal.ink2,
                      lineHeight: 1.6, marginBottom: children ? "1.2rem" : 0,
                    }}>
                      {body}
                    </div>
                  )}
                  {children}
                </div>
              </div>

              {actions?.length > 0 && (
                <div style={{
                  display: "flex", gap: "0.6rem", marginTop: "1.5rem",
                  flexWrap: "wrap", justifyContent: "flex-end",
                }}>
                  {actions.map((act, i) => (
                    <motion.button key={i} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                      onClick={act.onClick}
                      style={{
                        background: act.primary ? accent : "none",
                        border: act.primary ? "none" : `1.5px solid ${pal.bdr}`,
                        color: act.primary ? "#fff" : pal.ink2,
                        borderRadius: 10, padding: "0.65rem 1.4rem", fontSize: "1rem",
                        fontWeight: 700, cursor: "pointer", fontFamily: "'DM Mono',monospace",
                      }}>
                      {act.label}
                    </motion.button>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
    </FixedLayer>
  )
}

// ── useCoachCompanion ────────────────────────────────────────────────────────
// dark:          theme flag, forwarded to the takeover.
// hint:          fallback "here's the actual nudge" text for the stuck-offer
//                (a slide can also pass a fresh one per call via bumpWrong).
// wrongThreshold: consecutive wrong attempts (via bumpWrong) before Pi
//                interrupts immediately with a direct help offer.
// enabled:       set false to fully suspend (e.g. while a slide's own intro
//                animation is still playing, or after the slide is done).
//
// There is no idle timer and no trivia pool here: nothing arms a takeover
// on its own. One opens only when a slide calls bumpWrong past the
// threshold, or challenge(), or say(). `poke()` stays in the returned API
// as a harmless no-op so existing call sites (drag-start handlers and the
// like) do not have to change.
export function useCoachCompanion({
  dark, hint = null, wrongThreshold = 2, enabled = true,
} = {}) {
  // null, or {kind, mood, title, body, node, actions} while one is open
  const [state, setState] = useState(null)
  const stateRef = useRef(null)
  useEffect(() => { stateRef.current = state }, [state])

  const wrongRef = useRef(0)

  const poke = useCallback(() => {}, [])

  const bumpWrong = useCallback((freshHint) => {
    wrongRef.current += 1
    if (wrongRef.current >= wrongThreshold && enabled) {
      setState({
        kind: "stuck", mood: "thinking",
        title: "This one's fighting back a bit.",
        body: freshHint || hint || "No rush. Want a hand with it?",
      })
      wrongRef.current = 0
    }
  }, [wrongThreshold, enabled, hint])

  const clearWrong = useCallback(() => { wrongRef.current = 0 }, [])

  // Fire a custom mid-slide surprise: any React node, hosted in the same
  // takeover chrome. `opts.title`/`opts.body` are optional framing text
  // shown above the custom content; `opts.mood`/`opts.actions` pass through.
  const challenge = useCallback((node, opts = {}) => {
    setState({
      kind: "challenge", mood: opts.mood || "challenge",
      title: opts.title, body: opts.body, node, actions: opts.actions,
    })
  }, [])

  const say = useCallback((opts) => {
    setState({ kind: opts.kind || "tip", mood: opts.mood || "idle", title: opts.title, body: opts.body, actions: opts.actions })
  }, [])

  const dismiss = useCallback(() => {
    setState(null)
  }, [])

  return {
    isOpen: !!state,
    poke, bumpWrong, clearWrong, challenge, say, dismiss,
    takeoverProps: {
      open: !!state,
      dark,
      mood: state?.mood,
      kind: state?.kind,
      title: state?.title,
      body: state?.body,
      children: state?.node,
      actions: state?.actions,
      onDismiss: dismiss,
    },
  }
}

// ── EmbeddedChallenge ────────────────────────────────────────────────────────
// A CoachTakeover that does not dim the page still reads as "a thing
// appeared in front of you, and you are stuck with it until it resolves".
// A surprise mini-game is a thing to play with, so it is embedded in the
// slide instead: these challenges mount INLINE, in the slide's own normal
// flow, exactly where a trigger button would sit, which leaves everything
// above them uncovered and gives nothing to dismiss. They do not go
// through useCoachCompanion().challenge() or CoachTakeover at all.
//
// This component is the shared chrome around that swap: the coach's
// avatar, an eyebrow and a title, borrowing CoachTakeover's
// accent-top-border and warm-card language, but laid out as a normal
// positioned block that pushes the page down instead of floating over it.
export function EmbeddedChallenge({ dark, accent, eyebrow = "Pi's challenge", title, mood = "challenge", children }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      style={{
        background: dark ? `linear-gradient(135deg, ${col}22 0%, rgba(20,17,13,0.92) 55%)`
                          : `linear-gradient(135deg, ${col}18 0%, rgba(255,253,248,0.96) 55%)`,
        border: `1.5px solid ${col}55`, borderTop: `4px solid ${col}`,
        borderRadius: 18, padding: "1.3rem 1.4rem 1.4rem",
        boxShadow: "0 14px 34px rgba(0,0,0,0.14)",
        marginTop: "1rem",
      }}>
      <div style={{ display: "flex", gap: "0.9rem", alignItems: "flex-start", marginBottom: "0.9rem" }}>
        <motion.div initial={{ y: -10, rotate: -6, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 340, damping: 16, delay: 0.05 }}
          style={{ flexShrink: 0 }}>
          <Coach mood={mood} message={null} dark={dark} size={52} autoSpeak={false} showBubble={false}/>
        </motion.div>
        <div style={{ flex: 1, minWidth: 0, paddingTop: "0.15rem" }}>
          <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.7rem", fontWeight: 800,
            letterSpacing: "0.12em", textTransform: "uppercase", color: col, marginBottom: "0.35rem" }}>
            {eyebrow}
          </div>
          {title && (
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: "1.15rem", fontWeight: 600,
              color: pal.ink, lineHeight: 1.35 }}>
              {title}
            </div>
          )}
        </div>
      </div>
      {children}
    </motion.div>
  )
}

// ── CoachGuide ───────────────────────────────────────────────────────────────
// A full-bleed takeover that blocks the entire screen is the wrong shape
// for this. The model is a game NPC exchange: a compact, mostly
// see-through text box low on the screen, a character that stays normal
// sized rather than becoming a wall, and the world around it fully visible
// and unchanged. Nothing about it is a separate page to get through.
//
// The guide is wired into the slide rather than bolted beside it.
// CoachGuide exposes `onBeatChange(i)`, and the calling slide uses that
// index to reveal ITS OWN content beat by beat (a card fading in, a graph
// appearing, drag interactivity unlocking only once the guide finishes),
// so the guide drives the slide's reveal instead of narrating in front of
// it.
//
// No backdrop, no dimming, no full-viewport wrapper: just a small
// translucent bar anchored to the bottom of the viewport with the coach
// riding beside it, always idly bouncing. Advancing is a small text link
// rather than a giant button, or a custom `beat.action` node for an
// embedded mini-interaction.
//
//   <CoachGuide open={open} dark={dark} onDone={()=>...}
//     onBeatChange={i=>...}
//     beats={[
//       { mood:"idle", eyebrow:"Coach Pi", text:"..." },
//       { mood:"challenge", text:"Tap it.",
//         action: (ctx)=><MyDemo {...ctx}/> },
//     ]}/>
export function CoachGuide({ open, dark, beats = [], onDone, onBeatChange }) {
  const [i, setI] = useState(0)
  const [ready, setReady] = useState(false)
  useEffect(() => { if (open) setI(0) }, [open])
  useEffect(() => { if (open) onBeatChange?.(i) }, [open, i])
  // The ambient bubble in the corner (CoachOverlay, fired by any coachSay()
  // or piPresence() elsewhere on the slide) and this bar share ONE voice
  // channel. While this bar is open it OWNS that channel, so the ambient
  // one is suppressed for the duration and handed back the moment this
  // guide closes, and the two voices never talk over each other.
  //
  // Claiming and releasing is gated on `open` rather than run
  // unconditionally. Every visited slide stays mounted, so this effect
  // exists in as many copies as there are visited slides, and a guide that
  // is merely MOUNTED and closed would hand the ambient channel back while
  // another slide's guide still held the floor. Only an open guide may
  // claim or release it.
  useEffect(() => {
    if (!open) return
    setCoachOverlayVisible(false)
    return () => setCoachOverlayVisible(true)
  }, [open])
  // The voice engine (Kokoro TTS with a Web Speech fallback, see Coach.jsx)
  // only speaks when a component passes it BOTH `message` and `autoSpeak`,
  // so a guide built with `autoSpeak={false}` and no `message` is mute.
  //
  // There is deliberately no `stopSpeaking()` on close. It is GLOBAL: it
  // clears the queue and cancels whatever is playing, with no idea whose
  // line that is, so a guide closing half a second after the next slide's
  // guide has already started talking cuts the new line off in the middle.
  // Calling it on close silences the component that has already replaced
  // this one. Gating the stop on `open` is not enough either: a cleanup
  // written that way also runs at MOUNT, where `open` starts false, and
  // every slide that mounts then cuts off whatever is being spoken at that
  // instant. Stopping a line on close requires a real open to closed
  // transition, not a cleanup firing at mount.
  //
  // Nothing is lost by leaving the stop out. When this guide closes its own
  // <Coach> unmounts, and Coach's cleanup already stops the audio, but only
  // while it still holds `_speakerToken` (see Coach.jsx): the owner
  // silences itself and a coach that has been superseded stays out of the
  // way.
  //
  // `wasOpen` below records the previous value of `open`; nothing reads it.
  const wasOpen = useRef(false)
  useEffect(() => { wasOpen.current = open }, [open])
  const pal = P(dark)
  const beat = beats[i]
  const last = i >= beats.length - 1

  function advance() {
    if (!last) setI(n => n + 1)
    else onDone?.()
  }

  // This bar is anchored at `bottom: 0`. The coach is 82px, the text is
  // 1.26rem at 1.4 line-height, and a three-line beat makes the whole thing
  // about 190px tall, which is fine on a tall window and is why a missing
  // height limit reads as correct for a long time. On a SHORT window it is
  // not: with nothing capping it the box simply grows off the TOP of the
  // screen, so what is left on screen is its bottom sliver with the text
  // pushed against the edge. Measured at 398x226, a 193px bar in a 226px
  // viewport. Changing WHERE it is anchored cannot help, because the
  // problem is its SIZE: the height cap plus overflow is the fix.
  //
  // So the bar knows how much room it actually has. The text panel can
  // never take more than half the viewport and scrolls if it needs to, and
  // on a short window the coach and the type both come down a size, so the
  // whole thing still reads as one bar rather than as a wall.
  const [shortView, setShortView] = useState(
    typeof window !== "undefined" && window.innerHeight < 560
  )
  useEffect(() => {
    if (typeof window === "undefined") return
    const onResize = () => setShortView(window.innerHeight < 560)
    onResize()
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])
  const piSize   = shortView ? 52 : 82
  const beatFont = shortView ? "1.02rem" : "1.26rem"

  // This bar is `position: fixed` at the bottom of the window and nothing
  // reserves room for it, so on a slide whose answer options run to the
  // foot of the page it sits ON TOP of them, and the reader is asked to
  // choose between things the coach is standing in front of.
  //
  // The bar keeps floating (it is a toast, not a footer), but while it is
  // up the page gets the bar's measured height plus a small gap back as
  // bottom padding, so every option, every button and every last line can
  // still be scrolled to. Measured from the element rather than guessed,
  // because the bar's height depends on how long the beat is.
  const barRef = useRef(null)
  useEffect(() => {
    if (typeof document === "undefined") return
    const body = document.body
    const prev = body.style.paddingBottom
    if (!(open && beat)) { body.style.paddingBottom = prev || ""; return }
    let raf = 0
    const fit = () => {
      const el = barRef.current
      if (el) {
        const h = Math.ceil(el.getBoundingClientRect().height)
        if (h > 0) body.style.paddingBottom = `${h + 24}px`
      }
      raf = requestAnimationFrame(fit)
    }
    raf = requestAnimationFrame(fit)
    return () => {
      cancelAnimationFrame(raf)
      body.style.paddingBottom = prev || ""
    }
  }, [open, beat])

  // The coach presents, so there is no "read it, then click Continue"
  // between its own lines: a plain beat (no custom `action`) advances
  // itself the instant speech finishes, after a short breathing pause so
  // the box does not vanish on the last word. Action beats get `ready`
  // passed into their ctx instead, so an embedded mini-interaction such as
  // a tap demo can stay inert until the intro line has actually finished,
  // rather than inviting a press before there is anything to understand.
  // `ready` resets on every beat change; a defensive fallback timer covers
  // the case where speech never reports back (audio blocked, engine error)
  // so the guide can never hard-stall waiting for a callback that will not
  // come.
  useEffect(() => { setReady(false) }, [i, open])
  // The safety net cannot be flat. A fixed 5s net is shorter than any beat
  // past a short sentence, so it fires and forces `ready` and the
  // auto-advance while the real voice (onSpeechEnd, wired below) is still
  // mid-sentence: the box moves on before the audio finishes and the next
  // beat's line cancels the one still being spoken. Scaling the net with
  // the text and then capping it has the same failure further out, since a
  // transition line of 250 characters takes closer to 17s of real speech
  // than a 15s ceiling allows, so only long lines break. The real trigger
  // is always `onSpeechEnd` below; this is only a net for speech that never
  // reports back at all.
  //
  // One timer cannot do both jobs, so there are two, and neither guesses:
  //   A  speech never STARTED (autoplay refused, engine error). Short, so
  //      a muted reader is not stuck staring at a bar that will not move.
  //   B  speech started and never reported back (engine hung mid-line).
  //      Long and length-scaled with no ceiling, and in normal use it
  //      never fires, because onSpeechEnd arrives first.
  const [spoke, setSpoke] = useState(false)
  useEffect(() => { setSpoke(false) }, [i, open])
  useEffect(() => {
    if (!open || !beat) return
    const started = spoke
    const wait = started
      ? estimateSpeechMs(beat.text) + 8000   // B: generous, uncapped
      : 4500                                 // A: did it start at all?
    const fallback = setTimeout(() => setReady(true), wait)
    return () => clearTimeout(fallback)
  }, [open, beat, i, spoke])
  // A last beat that deletes itself reads as being cut off. Measured on
  // the running app in an 820px window, in milliseconds from the bar
  // appearing:
  //
  //      31  bar on screen, full line, box 627 -> 820 (193px, at the edge)
  //      69..1969  speech running, character 6 -> 43 of 48
  //    3200  speech ends normally
  //    4134  the box starts its exit and slides DOWN
  //    4740  gone
  //
  // Nothing is broken in the voice there. The box simply lives for 4.7
  // seconds at the very bottom edge of a window whose reader has just
  // opened the slide and is still looking at the top of it, catches a few
  // words out of the corner of the eye, looks down, and finds it already
  // leaving.
  //
  // Auto-advancing BETWEEN beats is right and stays: the coach presents,
  // with no click between its own lines. Auto-DELETING the last one is not
  // the same thing, so the final beat waits for the reader. It stays until
  // it is dismissed, with a visible way to do that, and falls back to a
  // long timeout only so it can never sit there forever if the tab is left
  // alone.
  useEffect(() => {
    if (!open || !beat || beat.action || !ready) return
    if (last) {
      const t = setTimeout(() => advance(), 20000)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => advance(), 850)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, open, beat, last])

  // Portalled to document.body: this bar means "bottom of the screen", and
  // a slide's entrance transform would otherwise redefine what that means.
  // See FixedLayer at the top of this file.
  return (
    <FixedLayer active={open && !!beat}>
    <AnimatePresence>
      {open && beat && (
        // Two things here come from measuring the live bar.
        // (1) `bottom: 0` plus 1rem of padding puts the last pixel of the
        // box on the last pixel of the screen, which reads as still too
        // low, so it floats clear of the edge instead.
        // (2) An exit that slides DOWNWARD off the bottom ends with the
        // message falling out of the window, so it fades in place.
        <motion.div key="coach-guide"
          initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10, scale: 0.985 }}
          transition={{ type: "spring", stiffness: 280, damping: 28 }}
          style={{
            position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 500,
            display: "flex", justifyContent: "center",
            padding: "0 1rem calc(clamp(20px, 5vh, 52px) + env(safe-area-inset-bottom,0))",
            pointerEvents: "none",
          }}>
          <div ref={barRef}
            style={{ width: "100%", maxWidth: 640, display: "flex", alignItems: "flex-end",
              gap: "0.6rem", pointerEvents: "auto" }}>
            {/* Rides along beside the box, always breathing, never a
                still sprite pasted next to the text, with a soft coloured
                glow behind it instead of floating on bare page. */}
            <div style={{ position: "relative", flexShrink: 0 }}>
              <div style={{
                position: "absolute", inset: "10% -18% 10% -18%", borderRadius: "50%",
                background: `radial-gradient(circle, ${pal.warm}55 0%, transparent 70%)`,
                filter: "blur(10px)", zIndex: -1,
              }}/>
              <motion.div animate={{ y: [0, -6, 0] }}
                transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut" }}
                style={{ marginBottom: "0.3rem" }}>
                <Coach mood={beat.mood || "idle"} message={beat.text} dark={dark}
                  size={piSize} autoSpeak={true} showBubble={false}
                  onSpeechStart={() => setSpoke(true)}
                  onSpeechEnd={() => setReady(true)} />
              </motion.div>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={i}
                initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
                onClick={() => { if (!beat.action) advance() }}
                style={{
                  flex: 1, minWidth: 0, position: "relative",
                  cursor: beat.action ? "default" : "pointer",
                  background: dark
                    ? `linear-gradient(135deg, ${pal.warm}2e 0%, rgba(20,17,13,0.74) 55%)`
                    : `linear-gradient(135deg, ${pal.warm}22 0%, rgba(255,253,248,0.72) 55%)`,
                  backdropFilter: "blur(18px) saturate(1.5)", WebkitBackdropFilter: "blur(18px) saturate(1.5)",
                  border: `1.5px solid ${pal.warm}55`, borderRadius: 18,
                  padding: shortView ? "0.7rem 0.85rem" : "0.95rem 1.15rem",
                  // never taller than half the window, so it scrolls
                  // instead of growing off the top
                  maxHeight: "min(50vh, 340px)", overflowY: "auto",
                  boxShadow: `0 14px 34px rgba(0,0,0,0.2), 0 0 0 1px ${pal.warm}14 inset`,
                }}>
                {beat.eyebrow && (
                  <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.68rem", fontWeight: 800,
                    letterSpacing: "0.14em", textTransform: "uppercase", color: pal.warmT, marginBottom: "0.4rem",
                    display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: pal.warm,
                      boxShadow: `0 0 8px ${pal.warm}` }}/>
                    {beat.eyebrow}
                  </div>
                )}
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.08 }}
                  style={{ fontFamily: "'Fraunces',serif", fontSize: beatFont, lineHeight: 1.4,
                    color: pal.ink, marginBottom: beat.action ? "0.8rem" : 0, fontWeight: 500 }}>
                  {beat.text}
                  {/* The coach talks, then the beat moves itself once the
                      line is done, so there is no "read it, then click
                      Continue". A tiny breathing dot, not a button, hints
                      that more is coming, and it disappears just before
                      an auto-advance, so the box never reads as waiting
                      for a click. */}
                  {!beat.action && !last && (
                    <motion.span
                      animate={{ opacity: ready ? 0 : [0.25, 0.9, 0.25] }}
                      transition={{ duration: 1.1, repeat: ready ? 0 : Infinity }}
                      style={{ display: "inline-block", marginLeft: "0.4rem", color: pal.warmT }}>
                      ●
                    </motion.span>
                  )}
                </motion.div>
                {/* The last beat does not delete itself, so it has to say
                    how it goes away. This appears only once the line has
                    finished, so it never reads as a way to skip ahead. */}
                {/* A ghost outline at 0.72rem is a label, and labels are
                    not things people click. Same size class, but filled in
                    the accent with white type, a caret, and one slow
                    breath of a halo once the line has finished: the three
                    things that make a pill read as a button rather than as
                    a caption. It does not need to be big, it needs to look
                    pressable. */}
                {/* A <span> with cursor:pointer looks like a button and
                    behaves like decoration: its click only works because
                    the card above it carries an onClick, and nothing can
                    focus it, so a keyboard cannot get past the coach, who
                    stands between the learner and every slide in the
                    project. This is a real button, it advances on its own
                    click, and Enter and Space work because the browser
                    gives a button those for free. */}
                {!beat.action && last && (
                  <motion.button
                    type="button"
                    onClick={e => { e.stopPropagation(); if (ready) advance() }}
                    aria-label="Got it, continue"
                    initial={{ opacity: 0, y: 4 }}
                    animate={ready
                      ? { opacity: 1, y: 0, scale: [1, 1.045, 1] }
                      : { opacity: 0, y: 4, scale: 1 }}
                    transition={ready
                      ? { duration: 0.25, scale: { duration: 1.9, repeat: Infinity, ease: "easeInOut" } }
                      : { duration: 0.25 }}
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.95 }}
                    style={{ position: "relative", display: "inline-flex", alignItems: "center",
                      gap: "0.45rem", marginTop: "0.7rem", padding: "0.45rem 1rem", borderRadius: 999,
                      border: `2px solid ${pal.warm}`, background: pal.warm, color: "#fff",
                      fontFamily: "'DM Mono',monospace", fontSize: "0.84rem", fontWeight: 800,
                      letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer",
                      boxShadow: `0 4px 14px ${pal.warm}59`, appearance: "none", WebkitAppearance: "none",
                      pointerEvents: ready ? "auto" : "none" }}>
                    Got it
                    <span aria-hidden="true" style={{ fontSize: "1em", opacity: 0.9 }}>→</span>
                    {ready && (
                      <motion.span aria-hidden="true"
                        animate={{ opacity: [0.5, 0, 0.5], scale: [1, 1.28, 1] }}
                        transition={{ duration: 1.9, repeat: Infinity, ease: "easeOut" }}
                        style={{ position: "absolute", inset: -3, borderRadius: 999,
                          border: `2px solid ${pal.warm}`, pointerEvents: "none" }}/>
                    )}
                  </motion.button>
                )}
                {beat.action && beat.action({ advance, pal, dark, ready })}
                {beats.length > 1 && (
                  <div style={{ display: "flex", gap: "0.3rem", marginTop: "0.6rem" }}>
                    {beats.map((_, d) => (
                      <div key={d} style={{ width: d===i?16:6, height: 4, borderRadius: 3,
                        background: d<=i ? pal.warm : `${pal.warm}30`, transition: "all 0.25s" }}/>
                    ))}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
    </FixedLayer>
  )
}
