import { useState, useRef, useCallback, useEffect } from "react"
import { L } from "./lang"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import Coach, { estimateSpeechMs, SpeakThis } from "./Coach"
import { claimCoachOverlay, releaseCoachOverlay } from "./CoachOverlay"
import { sfxTap } from "./sfx"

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
    warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d97f4f" : "#a74e1d",
    sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#5b9a8a" : "#2d5a4e",
    sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#786024",
    // The hue as a FILLED SURFACE, the third job beside the hue and its
    // text-safe partner. On a dark page warm and warmT are the same value,
    // because the colour that reads as type against black is the brighter
    // one, and that is exactly the colour white cannot be read on. One value
    // for both themes: a filled button is its own surface and has no reason
    // to follow the page. Dark enough to hold white at 90%, the faintest the
    // app ever sets it.
    warmF: "#ab5224", sageF: "#2d5a4e", sandF: "#816930",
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
// Tap-outside-to-dismiss, WITHOUT eating the tap.
// This used to be a transparent full-screen div at z-index 399 with an
// onClick. It worked, and it cost the reader a press: Pi arrives after a
// wrong answer, the reader reaches straight for another option, and that
// press only closed Pi. The second press answered. Measured at 390 and at
// 1200 wide, the sheet itself never covers the options, so the catcher was
// buying nothing and charging a press for it at the exact moment the
// reader is trying again.
// A capture-phase listener on the document does the same job and lets the
// press through: Pi closes AND the option registers. Nothing is prevented
// or stopped, so the press behaves as if Pi had not been there. Armed on
// the next frame, so the press that opened the sheet cannot also close it.
function useTapOutsideToDismiss(open, enabled, sheetRef, onDismiss) {
  useEffect(() => {
    if (!open || !enabled) return
    let armed = false
    const arm = requestAnimationFrame(() => { armed = true })
    const onDown = (e) => {
      if (!armed) return
      const sheet = sheetRef.current
      if (sheet && e.target instanceof Node && sheet.contains(e.target)) return
      onDismiss?.()
    }
    const onKey = (e) => { if (e.key === "Escape") onDismiss?.() }
    document.addEventListener("pointerdown", onDown, { capture: true, passive: true })
    document.addEventListener("keydown", onKey)
    return () => {
      cancelAnimationFrame(arm)
      document.removeEventListener("pointerdown", onDown, { capture: true })
      document.removeEventListener("keydown", onKey)
    }
  }, [open, enabled, sheetRef, onDismiss])
}

// ── one bottom surface at a time ───────────────────────────────────────────
// CoachGuide (the slide introduction bar) and CoachTakeover (the stuck
// sheet) are both fixed to the foot of the window, and both can be open in
// the same moment: the reader answers wrong while the introduction is still
// up. Stacked, the sheet's own title and body end up behind the bar, so the
// help Pi came to give is the one thing on screen that cannot be read.
//
// A takeover is the more urgent of the two and it is the one the reader just
// caused, so an opening takeover closes the guide. The guide registers a
// closer while it is open and drops it the moment it is not, which means a
// guide that was never open is never closed and no slide loses an intro it
// had not yet shown.
let _takeovers = 0
const _guideClosers = new Set()
function claimBottom() {
  _takeovers += 1
  if (_takeovers === 1) for (const close of [..._guideClosers]) close()
}
function releaseBottom() { _takeovers = Math.max(0, _takeovers - 1) }

export function CoachTakeover({
  open, dark, mood = "thinking", kind = "tip",
  title, body, actions, dismissible = true, onDismiss, children,
}) {
  const pal = P(dark)
  const accent = kind === "stuck" ? pal.warm : kind === "challenge" ? pal.sand : pal.sage
  // The same hue as a surface that can carry white type, for the eyebrow
  // pill. See the F entries in P().
  const accentF = kind === "stuck" ? pal.warmF : kind === "challenge" ? pal.sandF : pal.sageF
  const accentT = kind === "stuck" ? pal.warmT : kind === "challenge" ? pal.sandT : pal.sageT
  const eyebrow = kind === "stuck" ? L("Need a hand?", "Ti serve una mano?") : kind === "challenge" ? L("Pi’s throwing down a challenge", "Pi ti lancia una sfida") : L("Pi’s got a minute", "Pi ha un minuto")
  const sheetRef = useRef(null)
  useTapOutsideToDismiss(open, dismissible, sheetRef, onDismiss)
  // Claim the foot of the window for as long as this sheet is up.
  useEffect(() => {
    if (!open) return
    claimBottom()
    return releaseBottom
  }, [open])

  // Portalled for the same reason as CoachGuide: a bottom sheet and its
  // full-screen scrim both mean the viewport, and a transformed ancestor
  // would silently redefine that. See FixedLayer at the top of this file.
  return (
    <FixedLayer active={open}>
    <AnimatePresence>
      {open && (
        <>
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
              ref={sheetRef}
              onClick={e => e.stopPropagation()}
              initial={{ scale: 0.96 }} animate={{ scale: 1 }}
              style={{
                pointerEvents: "auto",
                width: "100%", maxWidth: 640, maxHeight: "76vh", overflowY: "auto",
                // The sheet used to be near-white with one coloured hairline,
                // which on a cream page is barely a surface at all: Pi walks
                // in to help and arrives as a blank rectangle. It is tinted
                // with its own accent now, warm for stuck, and the tint is
                // strongest at the top edge where the accent band is, so the
                // whole thing reads as one object with a lit rim rather than
                // as paper with a stripe on it.
                background: dark
                  ? `linear-gradient(180deg, ${accent}2e 0%, rgba(20,17,13,0.94) 42%, rgba(20,17,13,0.94) 100%)`
                  : `linear-gradient(180deg, ${accent}24 0%, rgba(255,253,248,0.97) 46%, rgba(255,253,248,0.97) 100%)`,
                backdropFilter: "blur(18px) saturate(1.4)", WebkitBackdropFilter: "blur(18px) saturate(1.4)",
                borderRight: `1.5px solid ${accent}55`, borderLeft: `1.5px solid ${accent}55`, borderBottom: "none",
                borderTop: `5px solid ${accent}`,
                borderRadius: "26px 26px 0 0",
                padding: "1.5rem 1.4rem 1.7rem",
                boxShadow: `0 -18px 60px rgba(0,0,0,0.3), 0 -2px 0 ${accent}66`,
                position: "relative",
              }}>
              {dismissible && (
                <button onClick={onDismiss} aria-label={L("Close", "Chiudi")}
                  style={{
                    position: "absolute", top: 14, right: 16, background: "none",
                    border: "none", cursor: "pointer", fontSize: "1.4rem",
                    color: pal.ink2, lineHeight: 1, padding: "0.2rem 0.4rem",
                  }}>×</button>
              )}

              {/* Pi used to stand in a column on the left with the title and
                  the body squeezed into whatever width was left: on a phone
                  that is about 240px, two or three words a line, for the one
                  passage on screen that the reader actually needs to read.
                  He heads the sheet now, on his own row with the eyebrow
                  beside him, and the words get the full width underneath.

                  The coach arrives with a spring hop, not a fade: the same
                  physical-presence language as the persistent corner figure,
                  just bigger while it takes center stage. */}
              <div style={{ display: "flex", gap: "0.85rem", alignItems: "center", marginBottom: "0.9rem" }}>
                <motion.div initial={{ y: -14, rotate: -8, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 340, damping: 16, delay: 0.05 }}
                  style={{ flexShrink: 0 }}>
                  <Coach mood={mood} message={body || title} dark={dark} size={62} autoSpeak={true} showBubble={false} />
                </motion.div>
                {/* The eyebrow is a filled pill rather than four coloured
                    words floating on the surface. It is the one thing that
                    names what kind of arrival this is, and at 0.7rem in the
                    old treatment it was the smallest type in the sheet. */}
                <motion.span initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.14 }}
                  style={{
                    display: "inline-block", background: accentF, color: "#fff",
                    fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.88rem)", fontWeight: 800,
                    letterSpacing: "0.12em", textTransform: "uppercase",
                    padding: "0.4rem 0.85rem", borderRadius: 999,
                    boxShadow: `0 4px 14px ${accent}55`,
                  }}>
                  {eyebrow}
                </motion.span>
              </div>

              {title && (
                <div style={{
                  fontFamily: "'Fraunces',serif", fontSize: "clamp(1.42rem,5vw,1.62rem)", fontWeight: 700,
                  color: pal.ink, marginBottom: body ? "0.85rem" : "0.2rem", lineHeight: 1.28,
                }}>
                  {title}
                </div>
              )}
              {body && (
                // The body is the help. It used to be set in the muted ink,
                // one shade off the page, directly under a title in full
                // ink: the sentence the reader came for was the quietest
                // thing in the sheet. It gets its own panel now, full ink,
                // with the accent running down its edge, so the eye lands on
                // it before anything else.
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  style={{
                    position: "relative", borderRadius: 14, overflow: "hidden",
                    background: dark ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.82)",
                    border: `1.5px solid ${accent}3d`,
                    padding: "0.9rem 1.05rem 1rem 1.3rem",
                    marginBottom: children ? "1.1rem" : 0,
                  }}>
                  <span aria-hidden="true" style={{
                    position: "absolute", left: 0, top: 0, bottom: 0, width: 5, background: accent,
                  }}/>
                  <div style={{
                    fontFamily: "'Fraunces',serif", fontSize: kind === "tip" ? "1.36rem" : "1.28rem",
                    color: pal.ink, lineHeight: 1.62,
                  }}>
                    {body}
                  </div>
                </motion.div>
              )}
              {children}

              {actions?.length > 0 && (
                <div style={{
                  display: "flex", gap: "0.6rem", marginTop: "1.5rem",
                  flexWrap: "wrap", justifyContent: "flex-end",
                }}>
                  {actions.map((act, i) => (
                    <motion.button key={i} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                      onClick={act.onClick}
                      style={{
                        background: act.primary ? accentF : "none",
                        border: act.primary ? "none" : `1.5px solid ${accent}55`,
                        color: act.primary ? "#fff" : accentT,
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

// ── What Pi used to say on arriving ──────────────────────────────────
// Eight titles lived here, four for the first time a reader got stuck on a
// slide and four for a later time, so that Pi saying "again" was honest.
// They were the headline of the floating panel, and the panel is gone (see
// bumpWrong below), so they went with it. The line Simone caught, "Again,
// so the question is not the problem. Something earlier is.", was one of
// them: delivered over the top of the question, to somebody who had missed
// twice, it reads as a verdict on the reader rather than help with the ask.

// ── useCoachCompanion ────────────────────────────────────────────────────────
// dark:          theme flag, forwarded to the takeover.
// hint:          fallback "here’s the actual nudge" text for the stuck-offer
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

  // THE STUCK PANEL IS GONE, AND THIS IS WHERE IT USED TO OPEN.
  //
  // Two wrong answers on a slide used to raise a floating sheet, bottom of
  // the screen, z-index 400, titled "Need a hand?". Measured on Complex
  // slide 1: it covered the question it had come to help with, so a reader
  // who had just missed twice had the thing they were being asked taken off
  // the screen and replaced by a remark about how they were doing.
  //
  // It also contradicted the rule the whole project already follows, the one
  // that fixed "the coach never speaks": what Pi has to say about an answer
  // belongs INSIDE that question’s own feedback box, the one element that is
  // certainly on screen at the moment of answering. A separate panel is the
  // peripheral overlay that rule exists to replace, wearing a different hat.
  //
  // Nothing is lost by closing it. Every question that calls bumpWrong also
  // carries a `hint` of its own behind the hint button, most carry a
  // `coachTip` under the ask and a `wrongNote` per option, and all of those
  // are in flow, next to the question, and written for it. Counted across
  // the project: 105 bumpWrong calls, and every module holding one has more
  // hints than bumpWrong calls.
  //
  // The counter below still runs and the call sites still pass their text,
  // deliberately. The text is written, it is per-question, and it is the raw
  // material for showing this kind of nudge in flow under the options if
  // that is ever wanted. What it may not do is open a panel over the page.
  const bumpWrong = useCallback((_freshHint) => {
    wrongRef.current += 1
  }, [])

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
export function EmbeddedChallenge({ dark, accent, eyebrow = "Pi’s challenge", title, mood = "challenge", children }) {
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
        borderRight: `1.5px solid ${col}55`, borderBottom: `1.5px solid ${col}55`, borderLeft: `1.5px solid ${col}55`, borderTop: `4px solid ${col}`,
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
          <div style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, 0.7rem)", fontWeight: 800,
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
// WHETHER THE SLIDE BAR IS SPOKEN AS WELL AS WRITTEN. It is, again, and the
// history is worth keeping: it was switched off because the voice read the
// printed line more slowly than the eye does and added nothing, and that
// left Pi mute until somebody pressed a speaker, which Simone called what it
// was: "una cavolata clamorosa". The fix was not the switch, it was WHAT is
// spoken. Coach now speaks the hook and the ask rather than the whole block
// (see spokenHook in Coach.jsx), and these bar lines are one sentence each
// anyway, so they are spoken whole.
const GUIDE_SPEAKS = true

export function CoachGuide({ open, dark, beats: rawBeats = [], onDone, onBeatChange }) {
  // A BEAT WITH NOTHING IN IT IS NOT A BEAT. A JSX comment left inside the
  // beats array compiles to {}, and this walked the reader through an empty
  // bubble they had to dismiss before the slide would go on. Two of those
  // existed in the project, both left behind when a beat was deleted.
  const beats = rawBeats.filter(b => b && (b.text || b.node || b.read))
  const [i, setI] = useState(0)
  const [ready, setReady] = useState(false)
  useEffect(() => { if (open) setI(0) }, [open])
  // Yield the foot of the window to a takeover. `onDone` is written inline
  // by every caller, so it is a new function on every render; the closer
  // registered here reads it out of a ref instead, or the registration
  // would be torn down and rebuilt on each one.
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone }, [onDone])
  useEffect(() => {
    if (!open) return
    const close = () => doneRef.current?.()
    _guideClosers.add(close)
    return () => _guideClosers.delete(close)
  }, [open])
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
  //
  // COUNTED, not a plain boolean. Two bars overlap every time the reader
  // moves from one slide to the next: the arriving one claims the corner
  // while the leaving one is still open, and the leaving one then closes
  // and would hand the corner back over the top of a live claim. See the
  // note at claimCoachOverlay.
  useEffect(() => {
    if (!open) return
    claimCoachOverlay()
    return releaseCoachOverlay
  }, [open])
  // The voice engine (the browser's own SpeechSynthesis, see Coach.jsx)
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

  // A DRAG AIMED AT SOMETHING THIS BAR IS COVERING USED TO GO NOWHERE.
  //
  // The bar is anchored to the bottom of the screen, and on fourteen of the
  // 196 slides every control that is on screen when the reader arrives sits
  // underneath it. A TAP is already handled: the box advances or closes, the
  // bar gets out of the way, and the second tap reaches the control. A DRAG
  // is not. Measured on the quadratic discriminant slide, where the coach
  // says "pull the vertex down" and the vertex handle is a 31px square at
  // y=852 under a bar that owns 715 to 950: a pointer pressed on the bar and
  // pulled 70px moved nothing, closed nothing, and left the reader holding a
  // gesture that the app simply ate.
  //
  // WHY NOT JUST CLOSE ON ANY POINTERDOWN. Because a touch scroll that
  // begins on the bar is the same first event, and closing on it would cut
  // Pi off mid sentence every time somebody swipes near the bottom of a
  // phone. The bar also carries its own scrolling panel for a long line.
  // "Did the page scroll" does not separate the two either: in the measured
  // drag above the page moved 33px on its own while the reader dragged.
  //
  // So the test is about the PLACE, not the gesture. The bar is made
  // transparent for one hit test, and the only thing asked is whether the
  // pixel under the finger belongs to something pressable. On the slides
  // where nothing is hidden, nothing changes at all. Where something is
  // hidden, the bar reads the reach for what it is and leaves.
  //
  // AND THE GESTURE ITSELF HAS TO ARRIVE. Stepping aside is not enough, and
  // measuring it is what showed why: on the discriminant slide the handle
  // still read c = 5 after a 120px drag that had just dismissed the bar,
  // while the identical drag with the bar already gone moved it to 5.75. The
  // reason is that a drag begins with ONE pointerdown. The bar had taken it,
  // so the slider never entered its drag state and every move that followed
  // arrived at an element that was not listening. The reader was left pressing
  // twice for one intention, which is exactly the complaint this code exists
  // to answer.
  //
  // So the press is handed on. The bar goes transparent for good, because it
  // is leaving anyway, and the element under the finger is given the same
  // pointerdown with the REAL pointerId: these handles all call
  // setPointerCapture(e.pointerId) on the way in, and that only succeeds for
  // a pointer that is genuinely down, which this one is. A mousedown follows
  // for anything listening to mouse events instead. Both are wrapped, because
  // a failed hand-off must still leave the bar closing rather than throwing.
  const UNDER_HIT = '[role="slider"],button,[role="button"],input,select,textarea,a[href]'
  function clearTheWay(e) {
    const bar = barRef.current
    if (!bar) return
    const prev = bar.style.pointerEvents
    bar.style.pointerEvents = "none"
    let el = null
    try { el = document.elementFromPoint(e.clientX, e.clientY) } catch {}
    // A descendant that sets `pointerEvents: "auto"` on ITSELF stays hittable
    // even while this bar is transparent, so the hit test can come back with
    // the bar's own Got it button and read it as something hidden. Anything
    // inside the bar is not underneath it.
    for (let n = el, hops = 0; n && n !== document.body && hops < 12; n = n.parentElement, hops++) {
      if (bar.contains(n)) { bar.style.pointerEvents = prev; return }
      if (n.matches && n.matches(UNDER_HIT)) {
        // Stays transparent: the exit animation runs for a few hundred
        // milliseconds and the rest of this drag has to pass straight through
        // it, not wait for the unmount.
        handOff(n, e)
        doneRef.current?.()
        return
      }
    }
    bar.style.pointerEvents = prev
  }

  // Two kinds of control, two kinds of gesture, and only one of them needs
  // the press itself.
  //
  // A SLIDER needs the pointerdown: that is the event its handler turns into
  // a drag, and these handles all call setPointerCapture(e.pointerId) on the
  // way in, which only succeeds for a pointer that is genuinely down. So the
  // press is handed straight on and the drag continues into the control.
  //
  // A BUTTON needs the release. A click happens only when the press and the
  // release share a target, and this press landed on the bar, so the browser
  // will not produce one however transparent the bar then becomes. Pressing
  // it early instead would fire the button for somebody who pressed, thought
  // better of it and slid away. So the release is waited for, and the click
  // is sent only if it lands back on the same control within a dozen pixels.
  // A real click is watched for too, because on some paths the browser
  // re-hit-tests the mousedown after the bar goes transparent and produces
  // one by itself: pressing twice would then undo a toggle.
  function handOff(target, e) {
    const common = {
      bubbles: true, cancelable: true, composed: true, view: window,
      clientX: e.clientX, clientY: e.clientY,
      screenX: e.screenX, screenY: e.screenY,
      button: 0, buttons: 1,
    }
    const dragged = target.getAttribute?.("role") === "slider" || target.tagName === "INPUT"
    if (dragged) {
      try {
        target.dispatchEvent(new PointerEvent("pointerdown", {
          ...common, pointerId: e.pointerId, pointerType: e.pointerType || "mouse",
          isPrimary: true, width: 1, height: 1, pressure: 0.5,
        }))
      } catch {}
      try { target.dispatchEvent(new MouseEvent("mousedown", common)) } catch {}
      return
    }
    const x0 = e.clientX, y0 = e.clientY
    let real = false
    const sawClick = () => { real = true }
    const onUp = ev => {
      window.removeEventListener("pointerup", onUp, true)
      window.removeEventListener("pointercancel", onUp, true)
      const far = Math.abs(ev.clientX - x0) > 12 || Math.abs(ev.clientY - y0) > 12
      setTimeout(() => {
        try { target.removeEventListener("click", sawClick, true) } catch {}
        if (far || real) return
        if (!target.isConnected || target.disabled) return
        let el = null
        try { el = document.elementFromPoint(ev.clientX, ev.clientY) } catch {}
        if (!el || !(el === target || target.contains(el))) return
        try { target.click() } catch {}
      }, 0)
    }
    try { target.addEventListener("click", sawClick, true) } catch {}
    window.addEventListener("pointerup", onUp, true)
    window.addEventListener("pointercancel", onUp, true)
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
  // The bar also has to know how WIDE the window is. Pi at 82px plus the
  // gap and the panel's own padding left Pi's sentence 210px on a phone,
  // two and a half words a line. At 62px he is still unmistakably there
  // and the line he is saying gains about forty pixels.
  const [narrowView, setNarrowView] = useState(
    typeof window !== "undefined" && window.innerWidth < 480
  )
  useEffect(() => {
    if (typeof window === "undefined") return
    const onResize = () => { setShortView(window.innerHeight < 560)
      setNarrowView(window.innerWidth < 480) }
    onResize()
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])
  const piSize   = shortView ? 52 : narrowView ? 62 : 82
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
  // Two things this measurement got wrong, both found by measuring rather
  // than reading.
  //
  // (1) It measured the INNER box. The fixed wrapper around it carries its
  // own bottom padding, clamp(20px, 5vh, 52px), so the bar's real footprint
  // is up to 52px taller than the box. The page was given the box's height
  // and the difference stayed on top of the last lines, which is exactly the
  // failure this padding exists to prevent. `layerRef` measures the wrapper,
  // which is the thing that actually covers the page.
  //
  // (2) It depended on `beat`, and `beat` is `beats[i]` out of an array the
  // caller writes inline, so it is a fresh object on every render of the
  // slide. On any slide with an animation loop that is a new object many
  // times a second, the effect tore down and rebuilt itself just as often,
  // and each teardown put the padding back to nothing for a frame. The page
  // height flickered by 200px continuously, which at the bottom of a scroll
  // makes the content jump under the reader's eyes. The rAF below already
  // re-measures every frame, so beat changes need no effect restart: the
  // dependency is `open` alone.
  const barRef = useRef(null)
  const layerRef = useRef(null)
  useEffect(() => {
    if (typeof document === "undefined") return
    const body = document.body
    const prev = body.style.paddingBottom
    if (!open) { body.style.paddingBottom = prev || ""; return }
    let raf = 0
    const fit = () => {
      const el = layerRef.current || barRef.current
      if (el) {
        const h = Math.ceil(el.getBoundingClientRect().height)
        if (h > 0) body.style.paddingBottom = `${h + 24}px`
      } else if (body.style.paddingBottom) {
        body.style.paddingBottom = prev || ""
      }
      raf = requestAnimationFrame(fit)
    }
    raf = requestAnimationFrame(fit)
    return () => {
      cancelAnimationFrame(raf)
      body.style.paddingBottom = prev || ""
    }
  }, [open])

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
  // THE DEPENDENCY MAY NOT BE `beat`. `beat` is `beats[i]`, and every slide
  // that passes its beats as an array literal hands over a NEW object on
  // every render. On a still slide that happens once and nothing shows. On an
  // ANIMATED slide it happens every frame, and this effect then tears its own
  // timer down and starts it again every frame, so neither net ever reaches
  // the end of its wait. Measured on Parametric slide 1, which animates t
  // continuously: the GOT IT pill was still opacity 0 and pointer-events none
  // eleven seconds in, and the same pill on a still slide is live at 2.6s.
  // Pi could still be dismissed by tapping the bar itself, so nothing was
  // stuck, but the one visible way out was invisible on exactly the slides
  // that move. The index is a number and `spoke` is a boolean, and between
  // them they say everything this timer needs to know.
  useEffect(() => {
    const b = beats[i]
    if (!open || !b) return
    const started = spoke
    // With the bar written rather than spoken (see GUIDE_SPEAKS), there is
    // no voice to wait for and the only honest wait is how long the line
    // takes to READ. Measured against this project's own speech timings,
    // reading runs about two and a half times faster than speaking, and
    // the short floor keeps the pill from appearing under a finger that is
    // still on its way down.
    const wait = !GUIDE_SPEAKS
      ? Math.max(900, Math.min(3200, Math.round((b.text || "").length * 28)))
      : started
      ? estimateSpeechMs(b.text) + 8000      // B: generous, uncapped
      : 4500                                 // A: did it start at all?
    const fallback = setTimeout(() => setReady(true), wait)
    return () => clearTimeout(fallback)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i, spoke])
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
  // Same trap as the fallback timers above: keyed on `beat` this effect
  // restarts its own timer on every render of an animated slide, so the
  // breathing pause between beats never elapses and the coach stops
  // presenting. Keyed on the index it cannot.
  useEffect(() => {
    const b = beats[i]
    if (!open || !b || b.action || !ready) return
    if (last) {
      const t = setTimeout(() => advance(), 20000)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => advance(), 850)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, open, i, last])

  // ── ROOM UNDER THE DOCK ────────────────────────────────────────────────
  // The bar is fixed to the bottom of the window, and measured on a 390x844
  // phone it holds 202px of it, a quarter of the screen, until the reader
  // dismisses it. On the first slide of a chapter that is the lower quarter
  // of the slide the coach is talking ABOUT: the third tile of the figure
  // was cut through the middle of its own caption. Reported as exactly that.
  //
  // The bar is not the problem, being unable to get out from under it is.
  // While it is up, the page carries its height as padding at the foot, so
  // every line of the slide can be scrolled clear of it; the bar itself is
  // fixed, so the padding never moves the bar. Measured each time it opens
  // and on resize, because the beat decides the height, and restored
  // exactly as it was found when the bar goes.
  useEffect(() => {
    if (!(open && beat)) return
    const body = typeof document !== "undefined" ? document.body : null
    if (!body) return
    const had = body.style.paddingBottom
    let raf = 0
    const apply = () => {
      const el = layerRef.current
      if (!el) return
      const h = Math.round(el.getBoundingClientRect().height)
      if (h > 0) body.style.paddingBottom = `${h}px`
    }
    // One frame later: the bar animates in from y:60 and a height read in
    // the same tick is the height of a box that has not been laid out yet.
    raf = requestAnimationFrame(() => { apply(); raf = requestAnimationFrame(apply) })
    window.addEventListener("resize", apply)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", apply)
      body.style.paddingBottom = had
    }
  }, [open, beat])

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
        <motion.div key="coach-guide" ref={layerRef}
          initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10, scale: 0.985 }}
          transition={{ type: "spring", stiffness: 280, damping: 28 }}
          style={{
            position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 500,
            display: "flex", justifyContent: "center",
            padding: "0 clamp(0.7rem, 3vw, 1rem) calc(clamp(20px, 5vh, 52px) + env(safe-area-inset-bottom,0))",
            pointerEvents: "none",
          }}>
          <div ref={barRef} onPointerDown={clearTheWay}
            style={{ width: "100%", maxWidth: 640, display: "flex", alignItems: "flex-end",
              gap: "0.6rem", pointerEvents: "auto" }}>
            {/* Rides along beside the box, always breathing, never a
                still sprite pasted next to the text, with a soft coloured
                glow behind it instead of floating on bare page. */}
            {/* ── AND NOT BESIDE IT ON A PHONE ────────────────────────────
                Measured at 390: the figure and its glow take 78px of the
                left edge and the sheet gets 292, which leaves Pi's own
                sentence 266px, or about 29 characters a line. That is the
                narrowest measure anywhere in the app, on the line a reader
                meets most often. The glow is worse than narrow: it is
                drawn with a negative inset of 34% and 40%, so on a phone it
                reaches eleven pixels off the left of the screen and Pi
                arrives looking half cut off, which is what it looked like
                in the shot Simone was sent.
                So below 480px he is not beside the sheet at all. He goes
                inside it, small, on the row that already says COACH PI,
                and the sentence gets the whole width: 330px, about 36
                characters, which is the figure this project has been
                aiming at since the phone pass began. */}
            {!narrowView && (
            <div style={{ position: "relative", flexShrink: 0 }}>
              {/* HE WAS STANDING ON THE ARTICLE. The panel beside him is
                  solid, for the reason written on it: the slide's own text
                  showed through and neither layer could be read. Pi had a
                  tinted glow instead, which tints the text behind his legs
                  without hiding it, so the one part of this bar that is a
                  drawing had paragraphs running through it. Same job, done
                  properly: paper at the centre, fading out before it has an
                  edge, with the warm tint kept on top of it. */}
              <div style={{
                position: "absolute", inset: "4% -40% 2% -34%", borderRadius: "50%",
                background: dark
                  ? `radial-gradient(ellipse at 50% 56%, #17140f 0%, #17140ff2 66%, #17140fcc 84%, transparent 97%)`
                  : `radial-gradient(ellipse at 50% 56%, #fffdf8 0%, #fffdf8f2 66%, #fffdf8cc 84%, transparent 97%)`,
                filter: "blur(5px)", zIndex: -2,
              }}/>
              <div style={{
                position: "absolute", inset: "10% -18% 10% -18%", borderRadius: "50%",
                background: `radial-gradient(circle, ${pal.warm}44 0%, transparent 70%)`,
                filter: "blur(10px)", zIndex: -1,
              }}/>
              <motion.div animate={{ y: [0, -6, 0] }}
                transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut" }}
                style={{ marginBottom: "0.3rem" }}>
                {/* HE DOES NOT READ OUT WHAT IS WRITTEN BESIDE HIM.
                    The line is printed in the box two inches to the right
                    at reading size, and reading it aloud took longer than
                    reading it and added not one word. Simone: "ce la hai
                    davanti agli occhi ma lo legge piu lentamente il coach
                    e non ti sta dicendo niente di piu di quello che stai
                    leggendo, cosi e inutile". A voice that duplicates the
                    page is a voice with nothing to say, and it spends the
                    one thing Pi has.
                    So the slide bar is written, not spoken, and the
                    speaker beside the line plays it for anybody who would
                    rather hear it. The voice is kept for the moments where
                    it carries something the page does not: the reaction to
                    an answer and the belief underneath it. GUIDE_SPEAKS
                    flips the whole thing back in one line. */}
                <Coach mood={beat.mood || "idle"} message={beat.text} dark={dark}
                  size={piSize} autoSpeak={GUIDE_SPEAKS} showBubble={false}
                  onSpeechStart={() => setSpoke(true)}
                  onSpeechEnd={() => setReady(true)} />
              </motion.div>
            </div>
            )}
            <AnimatePresence mode="wait">
              <motion.div key={i}
                initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
                onClick={() => { if (!beat.action) advance() }}
                style={{
                  flex: 1, minWidth: 0, position: "relative",
                  cursor: beat.action ? "default" : "pointer",
                  // Not walling off the screen was the point, and it still
                  // is: the sheet stays bottom-anchored with nothing dimmed
                  // behind it. But the panel itself was 72% at its clearest
                  // stop and 13% at its warmest, so the slide's own text
                  // showed straight through Pi's words and neither layer
                  // could be read. These are the same two colours the
                  // translucent version composited to, made solid.
                  background: dark
                    ? "linear-gradient(135deg, #352218 0%, #17140f 55%)"
                    : "linear-gradient(135deg, #f8e8dc 0%, #fffdf8 55%)",
                  backdropFilter: "blur(18px) saturate(1.5)", WebkitBackdropFilter: "blur(18px) saturate(1.5)",
                  border: `1.5px solid ${pal.warm}55`, borderRadius: 18,
                  padding: shortView ? "0.7rem 0.85rem" : narrowView ? "0.9rem 0.85rem" : "0.95rem 1.15rem",
                  // never taller than half the window, so it scrolls
                  // instead of growing off the top
                  maxHeight: "min(50vh, 340px)", overflowY: "auto",
                  boxShadow: `0 14px 34px rgba(0,0,0,0.2), 0 0 0 1px ${pal.warm}14 inset`,
                }}>
                {beat.eyebrow && (
                  <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.8rem)", fontWeight: 800,
                    letterSpacing: "0.14em", textTransform: "uppercase", color: pal.warmT, marginBottom: "0.4rem",
                    display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    {/* On a phone the dot becomes Pi himself: the row
                        already names him, so the drawing belongs on it
                        rather than outside the sheet. 26px, which is the
                        height of the eyebrow's own type, so the line does
                        not grow. */}
                    {narrowView
                      ? <span style={{ display: "inline-flex", alignItems: "center", marginRight: "0.1rem" }}>
                          <Coach mood={beat.mood || "idle"} size={13} showBubble={false}
                            autoSpeak={false} dark={dark}/>
                        </span>
                      : <span style={{ width: 6, height: 6, borderRadius: "50%", background: pal.warm,
                          boxShadow: `0 0 8px ${pal.warm}` }}/>}
                    {beat.eyebrow}
                    {/* The way back to the voice, for a line that is no
                        longer read out on its own. It sits in the eyebrow
                        rather than beside the sentence, where it would
                        break the measure. */}
                    <span style={{ marginLeft: "auto" }}>
                      <SpeakThis text={beat.text} mood={beat.mood || "idle"} dark={dark} col={pal.warmT}/>
                    </span>
                  </div>
                )}
                {/* A beat with no eyebrow would otherwise lose the speaker
                    with it, so it gets its own thin row. */}
                {!beat.eyebrow && (
                  <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "0.1rem" }}>
                    <SpeakThis text={beat.text} mood={beat.mood || "idle"} dark={dark} col={pal.warmT}/>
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
                {/* THE BUTTON ITSELF USED TO BREATHE: scale [1, 1.045, 1] on an
                    infinite repeat. Measured, its left edge drifted between
                    64.5px and 67.1px and its width between 118px and 123px, for
                    ever, so the one control standing between the reader and the
                    slide never held still under a thumb. The halo below already
                    breathes, and a halo can, because it is positioned absolutely
                    and carries no hit target of its own. */}
                {!beat.action && last && (
                  <motion.button
                    type="button"
                    // THE ONE SILENT BUTTON IN A CHAPTER. Every control on a
                    // slide ticks, because Module hangs one pointerdown
                    // listener over the chapter's own container; this guide
                    // bar is fixed to the body, outside it. Counted across
                    // 97 slides: this pill is the only control on a chapter
                    // page that sits outside that container, and it is the
                    // most pressed button in the application. It asks for
                    // the tick itself, through the same gate as everything
                    // else, so a reader who turned the sound off hears
                    // nothing here either.
                    onClick={e => { e.stopPropagation(); if (ready) { try { sfxTap() } catch {} ; advance() } }}
                    // This button only ever appears on the LAST beat, where
                    // advance() closes the guide rather than moving anything
                    // on, so "continue" was telling a screen reader it
                    // navigates. It puts Pi away and leaves the reader on the
                    // slide, which is what the label now says.
                    aria-label={L("Got it, close what Coach Pi said", "Capito, chiudi quello che ha detto Pi")}
                    initial={{ opacity: 0, y: 4 }}
                    animate={ready
                      ? { opacity: 1, y: 0, scale: 1 }
                      : { opacity: 0, y: 4, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.95 }}
                    style={{ position: "relative", display: "inline-flex", alignItems: "center",
                      // Measured across 195 slides: white at 13.4px on raw
                      // warm is 4.07:1 and this label needs 4.5, and the
                      // control came out 33px tall where a thumb wants 36
                      // at the very least. The deepened warm takes the same
                      // white to 4.99 and the fill is the only thing that
                      // changes, so the button is the colour it always was.
                      // The trailing letter-space of an uppercase 0.1em label
                      // sits outside the content box, so the button measured
                      // 5px wider than it drew and every chapter's clipping
                      // probe reported it. The extra right padding absorbs it.
                      // AND IT IS STILL NOT BIG ENOUGH FOR A THUMB.
                      // Measured again on all 177 slides: 118 by 40. Forty
                      // is the old floor; this project's own is 44, which
                      // every other control on the page already meets, and
                      // this one is the single most-pressed button in the
                      // application, once or more on every slide of every
                      // chapter. A minimum height rather than more padding,
                      // so the label stays where it is and only the target
                      // grows.
                      minHeight: 44,
                      gap: "0.45rem", marginTop: "0.7rem", padding: "0.62rem 1.3rem 0.62rem 1.15rem", borderRadius: 999,
                      border: `2px solid ${pal.warmF}`, background: pal.warmF, color: "#fff",
                      fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.86rem)", fontWeight: 800,
                      letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer",
                      boxShadow: `0 4px 14px ${pal.warm}59`, appearance: "none", WebkitAppearance: "none",
                      pointerEvents: ready ? "auto" : "none" }}>
                    {L("Got it", "Capito")}{" "}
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
