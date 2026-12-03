// ── Path ──────────────────────────────────────────────────────────────────
// A slide is a route, and a route shows you one place at a time.
//
// This went through two shapes before it worked. StepOn, the first, hid the
// rest of a dense slide behind a tinted ghost button: it looked optional, so
// a reader could skip the lesson, and what it revealed arrived below the
// fold where the reader had to go and find it.
//
// The second shape fixed the button and the scrolling and kept the mistake
// underneath both: it APPENDED. Press, and something new appears under your
// eyes while everything you have already read is still above you. The
// complaint that produced this version is exact: you cannot tell whether the
// one thing you were shown is the only thing that changed, so you start
// scanning the slide instead of reading the beat, and scanning a slide is
// how a reader ends up next to a question they have not reached.
//
// So it does not append. One beat occupies the screen, the previous one
// leaves, and the rail at the top says where you are and what you have been
// through. Nothing is ever hidden that one tap cannot bring back, and
// nothing appears anywhere except in the one place you are looking.
//
// The control reads → and not ↓, because nothing is about to appear below.
import { L } from "./lang"
import { useState, useRef, useEffect, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { whiteOn, litText } from "./textSafe"
import { glide } from "./pageTop"

// How far below the top of the window the beat comes to rest. The chapter's
// own header sits in the first 56px.
const LANDING = 72

function Rail({ dark, col, beats, at, maxAt, onJump }) {
  return (
    /* A 13 by 13 pixel dot is a thumb target a third the size of the
       smallest one worth drawing, and these dots jump between the beats of a
       route, so a mis-tap sends a reader somewhere they did not ask to go.
       The pill keeps its 13 pixels; the BUTTON around it grows by padding
       that paints nothing, which takes the tap area to about 25 by 35
       without moving a single visible edge. The flex gap shrinks by the same
       amount the padding adds, so the dots sit where they always sat. */
    <div style={{
      display: "flex", alignItems: "center", gap: 0, flexWrap: "wrap",
      marginBottom: "0.9rem",
    }}>
      {beats.map((b, i) => {
        const seen = i <= maxAt
        const here = i === at
        return (
          <button key={i} disabled={!seen}
            onClick={() => seen && onJump(i)}
            aria-label={L(`Step ${i + 1} of ${beats.length}${here ? ", showing now" : seen ? "" : ", not reached yet"}`, `Passo ${i + 1} di ${beats.length}${here ? ", visibile adesso" : seen ? "" : ", non ancora raggiunto"}`)}
            aria-current={here ? "step" : undefined}
            style={{
              display: "block", padding: "11px 6px", border: "none",
              background: "transparent", lineHeight: 0,
              cursor: seen && !here ? "pointer" : "default",
            }}>
            <span aria-hidden="true" style={{
              display: "block",
              width: here ? 30 : 13, height: 13, borderRadius: 7,
              border: `2px solid ${seen ? col : (dark ? "#3a332c" : "#ddd6cd")}`,
              background: here ? col : seen ? `${col}44` : "transparent",
              boxSizing: "border-box",
              transition: "width 0.25s, background 0.25s",
            }}/>
          </button>
        )
      })}
    </div>
  )
}

// No counter on this, and none on the rail either. A route with "3 of 7"
// printed on it turns the lesson into a distance to be covered, and a reader
// counting down is a reader who has stopped attending to the thing in front
// of them. The dots say there is more; they do not say how much more.
export function PathNext({ dark, col, label, onClick }) {
  const bg = whiteOn(col)
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ y: -2, boxShadow: `0 10px 26px ${col}55` }}
      whileTap={{ scale: 0.985 }}
      style={{
        width: "100%", marginTop: "1rem", marginBottom: "0.4rem",
        padding: "1rem 1.2rem",
        borderRadius: 14, cursor: "pointer", border: "none",
        background: dark ? `linear-gradient(135deg, ${bg}, ${bg}cc)` : bg,
        boxShadow: `0 6px 20px ${col}3a`,
        display: "flex", alignItems: "center", gap: "0.9rem", textAlign: "left",
      }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontFamily: "'Fraunces',serif", fontSize: "1.4rem", fontWeight: 700,
          color: "#fff", lineHeight: 1.35,
        }}>
          {label}
        </div>
      </div>
      <motion.span aria-hidden="true"
        animate={{ x: [0, 5, 0] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        style={{
          flexShrink: 0, fontFamily: "'DM Mono',monospace", fontSize: "1.6rem",
          fontWeight: 700, color: "#fff", lineHeight: 1,
        }}>
        →
      </motion.span>
    </motion.button>
  )
}

// `beats`: [{ cue, node, hold, holdNote }].
//
// `cue` is the sentence on the control that BRINGS this beat, so the first
// beat has none. `hold` on the beat being shown withholds the control until
// that beat is finished, for the beats that are a thing to do rather than a
// thing to read; `holdNote` stands in its place so the reader knows they are
// not stuck.
//
// Interactive state belongs to the slide, not to the beat, so a beat that
// leaves the screen and comes back comes back as the reader left it.
//
// `onDone` fires when the last beat is first reached.
// `stack`: the slide is made of PAGES rather than of one page or of a
// route that replaces itself a beat at a time.
//
// THE RULE, STATED PROPERLY. Simone, correcting the first version of this:
// "il fatto non è che io volessi che dovesse rimanere tutta una slide, io
// dicevo solo che nel bel mezzo di uno stesso concetto o di una
// spiegazione, non era sensato portare tutto su una pagina completamente
// nuova ... se stai per presentare un concetto nuovo, o qualcosa per cui
// non serve rileggere e rivedere ciò che si è visto in precedenza, si può
// passare per questioni di ordine ad una pagina pulita."
//
// So a break is not forbidden and stacking is not a virtue in itself. The
// test is what the reader needs in front of them:
//
//   STACK when the next beat continues the same concept, works the same
//   example, or argues from something above it. Taking that away mid
//   argument is the fault that started all this.
//
//   BREAK when the next beat opens a NEW concept that stands on its own
//   and refers to nothing above it. Carrying four screens of finished
//   material into it buys the reader nothing and costs them the clarity of
//   a clean page.
//
// A beat marked `fresh: true` starts a new page: the beats before it come
// off, and this one begins at the top. Everything from the last `fresh`
// beat up to the current one stays on screen together. A slide with no
// `fresh` beat is one growing page; a slide where every beat is `fresh` is
// the old route, and neither extreme is the point.
//
// WHY THERE IS A CHOICE AT ALL. Simone, on Combinatorics: "fai cliccare dei
// tasti come continue per poi far ricomparire una nuova cosa sulla stessa
// slide con sopra delle scritte, non è bello né ordinato ... a questo punto
// allora li fai apparire direttamente sotto dopo aver finito." That became
// the third rule of the house standard: nothing that is on the page ever
// leaves it. A stretch the reader has worked through stays where it is, so
// they can look back at the worked example they are about to copy, and so
// the page never shortens above their eye.
//
// Measured on Sequences before this existed: opening every gate on slide 0
// REMOVED the definition of a sequence and all three of its analogies;
// slide 2 lost Gauss and the sentence that defines a series; slide 4 lost
// "an infinite sum with a finite answer". Every slide in the chapter was
// throwing away what it had just taught.
//
// It is a prop rather than a change to Path itself because twelve chapters
// use this component and their beats were written to replace one another.
// A beat that restates its predecessor's setup reads fine as a replacement
// and as repetition when stacked, so each chapter opts in as it is read
// through.
export default function Path({ dark, col, beats, onDone, stack }) {
  const [at, setAt] = useState(0)
  const [maxAt, setMaxAt] = useState(0)
  const topRef = useRef(null)
  const last = beats.length - 1

  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const stackRef = useRef(stack)
  stackRef.current = stack
  const beatsRef = useRef(beats)
  beatsRef.current = beats
  useEffect(() => { if (maxAt >= last) doneRef.current?.() }, [maxAt, last])

  // The beat replaces what was on screen, so the screen has to go back to
  // the top of it.
  //
  // TWO ANIMATION FRAMES WERE NOT ENOUGH, and the failure was not subtle:
  // measured on the multiplication slide, pressing the way on from the
  // second beat left the page at scrollY 809 instead of 140, which is the
  // reader being dropped into the middle of the beat they were supposed to
  // start reading. AnimatePresence runs in `mode="wait"`, so the beat that
  // is leaving plays its exit first and the new one does not mount for
  // another quarter of a second. The smooth scroll therefore starts while
  // the OLD beat still occupies the page, and whatever the page does to its
  // own height while the two swap, the browser is left finishing a scroll
  // it computed against a layout that no longer exists.
  //
  // So the landing is asserted three times: once straight away, so the
  // movement starts under the reader's finger and reads as a scroll rather
  // than as a jump; then twice more, after the swap and after the new beat
  // has laid out. The later two only act if the page is not already where
  // it should be, which makes them invisible whenever the first one worked.
  const land = useCallback(() => {
    const target = () => {
      const el = topRef.current
      if (!el || typeof el.getBoundingClientRect !== "function") return null
      return Math.max(0, window.scrollY + el.getBoundingClientRect().top - LANDING)
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const y = target()
      if (y != null) window.scrollTo({ top: y, behavior: glide() })
    }))
    for (const ms of [340, 620]) {
      setTimeout(() => {
        const y = target()
        if (y != null && Math.abs(window.scrollY - y) > 8) {
          window.scrollTo({ top: y, behavior: "auto" })
        }
      }, ms)
    }
  }, [])

  const go = useCallback(() => {
    setAt(a => {
      const n = Math.min(a + 1, last)
      setMaxAt(m => Math.max(m, n))
      return n
    })
    // A STACKED PAGE MUST NOT BE TAKEN BACK TO ITS TOP. `land` exists
    // because a replacing beat appears where the old one was and the
    // reader has to be carried to the start of it. When the beats stack,
    // the new one is appended BELOW everything already read, so scrolling
    // to the top of the Path would drag the reader backwards past all of
    // it. The app's own reveal anchor already puts the pressed control
    // near the top of the screen and gives the new stretch the rest, which
    // is the behaviour every other seam in the app has.
    // A beat that starts a clean page is a new page, and a new page starts
    // at the top of itself: the same reason the route always landed. A beat
    // that stacks is appended under what the reader is already reading, so
    // moving them would be taking them backwards; the app's reveal anchor
    // puts the pressed control near the top and gives the new stretch the
    // rest of the screen, which is what every other seam in the app does.
    const nextBeat = beatsRef.current[Math.min(at + 1, last)]
    if (!stackRef.current || (nextBeat && nextBeat.fresh)) land()
  }, [last, land, at])

  const jump = useCallback(i => { setAt(i); land() }, [land])

  const beat = beats[at]
  // The first beat of the page the reader is on: the last `fresh` beat at
  // or before where they are, or the start of the slide.
  let pageStart = 0
  if (stack) { for (let i = at; i >= 0; i--) { if (beats[i] && beats[i].fresh) { pageStart = i; break } } }
  return (
    <div>
      <span ref={topRef} aria-hidden="true"
        style={{ display: "block", height: 0, scrollMarginTop: LANDING }}/>
      {/* NO RAIL ON A STACKED PAGE. The rail is a map of a route: dots for
          the beats, with the one you are on lit, and a tap to jump between
          them. When the beats stack there is no route to be at a point on
          and nothing to jump to, because every beat is already on the page
          below. Measured with it still rendered: on each of the seven
          stacked slides its dots were two controls that changed nothing and
          scrolled the page, one of them backwards by between 1,300 and
          3,100 pixels, which is the reader being thrown to the top of a
          slide they were part-way down. The ✓ headings between the
          stretches say where you are, and they say it in words. */}
      {!stack && <Rail dark={dark} col={col} beats={beats} at={at} maxAt={maxAt} onJump={jump}/>}
      {/* mode="wait" so the two beats never share the screen: a cross-fade
          with both present is the "what else changed" moment all over again,
          in miniature. */}
      {stack ? (
        // The current page: every beat from the last clean break up to the
        // one the reader has reached, each still where they left it. The
        // cue that brought a beat becomes its heading, so a page reads as a
        // short run of named stretches rather than as a pile.
        beats.slice(pageStart, at + 1).map((b, i0) => {
        const i = pageStart + i0
        return (
          <div key={i}>
            {/* A PAGE THAT IS A BREAK SAYS WHAT IT IS. When a beat starts a
                clean page, everything before it is off the screen, so
                without a title the reader arrives at an unlabelled block
                with no idea that the slide moved on deliberately rather
                than lost its place. It carries its own cue, in the same
                family as the ✓ headings below it but with a filled dot
                rather than a tick, because this one is where they are
                rather than something they have finished. */}
            {i === pageStart && pageStart > 0 && b.cue && (
              <div style={{
                display: "flex", alignItems: "center", gap: "0.7rem",
                margin: "0 0 1rem",
              }}>
                <span aria-hidden="true" style={{
                  flexShrink: 0, width: 10, height: 10, borderRadius: "50%",
                  background: col,
                }}/>
                <span style={{
                  fontFamily: "'DM Mono',monospace", fontSize: "0.92rem",
                  fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase",
                  color: litText(col, dark) || col,
                }}>{b.cue}</span>
                <span style={{ flex: 1, height: 1, background: `${col}44` }}/>
              </div>
            )}
            {i > pageStart && (
              <div style={{
                display: "flex", alignItems: "center", gap: "0.7rem",
                margin: "1.5rem 0 0.9rem",
              }}>
                <span aria-hidden="true" style={{
                  flexShrink: 0, width: 24, height: 24, borderRadius: "50%",
                  background: col, color: "#fff", fontSize: "max(12.4px, 0.85rem)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: "'DM Mono',monospace", fontWeight: 800,
                }}>✓</span>
                <span style={{
                  fontFamily: "'DM Mono',monospace", fontSize: "0.92rem",
                  fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase",
                  color: litText(col, dark) || col,
                }}>{b.cue}</span>
                <span style={{ flex: 1, height: 1, background: `${col}44` }}/>
              </div>
            )}
            <motion.div initial={i === at && at > 0 ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
              {b.node}
            </motion.div>
          </div>
        )})
      ) : (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={at}
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
          {beat.node}
        </motion.div>
      </AnimatePresence>
      )}
      {at < last && (beat.hold
        ? <div style={{
            marginTop: "1rem", marginBottom: "0.4rem",
            padding: "0.85rem 1.1rem", borderRadius: 14,
            border: `2px dashed ${col}66`,
            background: dark ? `${col}0c` : `${col}07`,
            fontFamily: "'Fraunces',serif", fontSize: "1.2rem", fontWeight: 600,
            color: dark ? "#b9ada0" : "#6b6258", lineHeight: 1.5, textAlign: "center",
          }}>
            {beat.holdNote || L("Finish this one and the way on opens.", "Finisci questa e la strada si apre.")}
          </div>
        : <PathNext dark={dark} col={col} label={beats[at + 1].cue} onClick={go}/>
      )}
      {!stack && at < maxAt && (
        <button onClick={() => jump(maxAt)}
          style={{
            width: "100%", marginTop: "0.8rem", padding: "0.7rem", borderRadius: 12,
            border: `1.5px solid ${col}55`, background: "transparent", cursor: "pointer",
            fontFamily: "'DM Mono',monospace", fontSize: "1rem", fontWeight: 700,
            color: litText(col, dark) || col,
          }}>
          back to where you were →
        </button>
      )}
    </div>
  )
}
