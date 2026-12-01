// PairUp.jsx: the one thing on the opening that is not reading.
//
// WHY THIS AND NOT THE FIGURE THAT CAME BEFORE IT.
//
// The opening used to begin with a one-stroke puzzle, the childhood game of
// drawing a figure without lifting the pen. It did carry the argument: you
// get out by looking somewhere else rather than by trying harder. Simone,
// though: "non hai ancora trovato la cosa giusta per far veramente incarnare
// questo progetto e interessare e divertire." He is right about what was
// missing. A pen-and-paper game is a game, and the mathematics in it is a
// parity argument the reader never sees. The first minute of this project
// should be mathematics happening under the reader's own finger.
//
// So: add every whole number from 1 to 100. The reader says first whether
// there is any way through that is not ninety-nine additions, which nearly
// everybody answers honestly with no. Then they tap two numbers and get
// their total. Any two. The ends come to 101, and so do the next ends, and
// the next, and at that point the reader has found it rather than been told
// it. The remaining pairs fall on their own, fifty of them, and the whole
// thing lands on one multiplication.
//
// Everything the page argues afterwards is in that minute: a formula is a
// discovery compressed, the wrong belief had a shape and a name, and the
// rule you find yourself is the one you keep.
//
// THE READER IS NEVER BLOCKED. Any two chips can be tapped at any time and
// the sum is shown whatever it is, because a path you are only allowed to
// walk one way is a demonstration and not a discovery. The nudge towards the
// ends arrives only after two pairs that were not ends, and "show me" is
// there for anybody who would rather be told.

import { useState, useMemo } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { textSafe } from "./PlayCard"
import { track } from "./measure"
import { useSounds } from "./useSounds"
import { sfxStep } from "./sfx"

const MONO = "'DM Mono',monospace"
const SERIF = "'Fraunces',serif"
const N = 100

export default function PairUp({ ink, ink2, bdr, warm, sage, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark)
  // THE FIRST INTERACTIVE MINUTE OF THE PROJECT WAS SILENT. Tapping two
  // chips, finding that the ends come to 101, and watching the remaining
  // fifty pairs fall: the whole discovery happened without a sound. Every
  // press gets the app's tap from the root listener; these three are the
  // moments that deserve more than a tap, because they are the moments the
  // reader has found something.
  const sounds = useSounds()

  // null until the reader answers; then "grind" or "trick".
  const [called, setCalled] = useState(null)
  // numbers already spent, and the pairs made so far
  const [picked, setPicked] = useState([])   // 0, 1 or 2 numbers mid-pair
  const [pairs, setPairs] = useState([])     // [[a,b], ...]
  const [fell, setFell] = useState(false)    // the rest pairing itself

  const spent = useMemo(() => {
    const s = new Set(picked)
    for (const [a, b] of pairs) { s.add(a); s.add(b) }
    return s
  }, [picked, pairs])

  const endPairs = pairs.filter(([a, b]) => a + b === N + 1).length
  const found = endPairs >= 3 || fell
  // Only after two pairs that were not the ends, so the reader gets to look
  // on their own first.
  const nudge = !found && pairs.length >= 2 && endPairs === 0

  function tap(k) {
    if (fell || spent.has(k)) return
    if (picked.length === 0) { setPicked([k]); return }
    const a = picked[0]
    const next = [...pairs, [Math.min(a, k), Math.max(a, k)]]
    setPicked([])
    setPairs(next)
    const ends = next.filter(([x, y]) => x + y === N + 1).length
    // A pair that comes to 101 is the thing the page is for, so it says so:
    // two notes up for one of those, and the chord on the third, which is
    // the moment the reader has the rule rather than a coincidence. Any
    // other pair is an honest attempt and gets the ordinary tap it already
    // had from the press itself.
    try {
      if (ends === 3) sounds.correct()
      else if (a + k === N + 1) sfxStep()
    } catch {}
    if (ends === 3) track("landing_played")
  }

  function fall() {
    // Everything not yet spent pairs smallest with largest, which is what
    // the reader has just done three times by hand.
    const left = []
    for (let i = 1; i <= N; i++) if (!spent.has(i)) left.push(i)
    const rest = []
    while (left.length > 1) rest.push([left.shift(), left.pop()])
    setPairs(p => [...p, ...rest])
    setFell(true)
    // Fifty pairs land at once, which is the one place on this page where
    // the fanfare is earned.
    try { sounds.levelUp() } catch {}
  }

  const lastSum = pairs.length ? pairs[pairs.length - 1][0] + pairs[pairs.length - 1][1] : null
  const total = pairs.length

  const CHIP = (k) => {
    const gone = spent.has(k)
    const held = picked[0] === k
    return (
      <button key={k} type="button" onClick={() => tap(k)}
        disabled={gone || fell}
        aria-label={`${k}${gone ? ", already paired" : ""}`}
        style={{
          appearance: "none", cursor: gone || fell ? "default" : "pointer",
          fontFamily: MONO, fontSize: "clamp(0.72rem, 2.5vw, 0.86rem)",
          fontWeight: held ? 800 : 600,
          // Ten columns of a hundred numbers cannot be 44px wide on a 390px
          // phone, and the wall of them IS the point being made. So the
          // height goes as far as it can and nothing here is destructive:
          // the worst a mis-tap can do is pair two numbers the reader did
          // not mean, which still shows a total and still counts.
          lineHeight: 1, padding: 0, height: 38, minWidth: 0,
          borderRadius: 7,
          border: `1.5px solid ${held ? warmT : gone ? "transparent" : bdr}`,
          background: held ? warmT : gone ? (dark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.035)") : "transparent",
          color: held ? (dark ? "#17140f" : "#fffdf8") : gone ? ink2 : ink,
          opacity: gone ? 0.35 : 1,
          transition: "background 0.18s ease, border-color 0.18s ease, opacity 0.3s ease",
        }}>
        {k}
      </button>
    )
  }

  return (
    <div style={{ border: `1px solid ${bdr}`, borderRadius: 20, overflow: "hidden",
      margin: "1.5rem 0 1.6rem",
      background: dark ? "rgba(255,255,255,0.025)" : "rgba(255,255,255,0.6)" }}>

      <div style={{ padding: "0.85rem 1.3rem", borderBottom: `1px solid ${bdr}`,
        fontFamily: MONO, fontSize: "max(12.4px, 0.86rem)", fontWeight: 800, letterSpacing: "0.15em",
        textTransform: "uppercase", color: warmT,
        background: dark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)" }}>
        Everybody has been set this
      </div>

      <div style={{ padding: "1.3rem clamp(1rem, 4vw, 1.5rem) 1.5rem" }}>
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.35rem, 4.6vw, 1.85rem)",
          fontWeight: 500, color: ink, lineHeight: 1.22, margin: "0 0 0.9rem",
          textWrap: "balance", maxWidth: "26ch" }}>
          Add every whole number from 1 to 100.
        </div>

        {/* ── the call, before anything is touched ──────────────────────── */}
        {called === null && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            <div style={{ fontSize: "1.1rem", color: ink, lineHeight: 1.6,
              marginBottom: "0.9rem", maxWidth: "40ch" }}>
              Call it before you start. Is there a way through this that is not
              ninety-nine additions?
            </div>
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
              {[["grind", "No, you just add them"], ["trick", "There is one, I do not know it"]].map(([k, t]) => (
                <button key={k} type="button" onClick={() => setCalled(k)}
                  style={{ appearance: "none", cursor: "pointer", minHeight: 44,
                    padding: "0.55rem 0.95rem", borderRadius: 999,
                    border: `1.5px solid ${bdr}`, background: "transparent",
                    fontFamily: SERIF, fontSize: "1.08rem", fontWeight: 600, color: ink }}>
                  {t}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* ── the grid ──────────────────────────────────────────────────── */}
        {called !== null && (
          <>
            <div style={{ fontSize: "1.08rem", color: ink2, lineHeight: 1.55,
              marginBottom: "0.85rem", maxWidth: "42ch" }}>
              {pairs.length === 0
                ? <>Tap any two of them and I will give you their total. Any two at all.</>
                : found
                  ? <>Every pair you took from the two ends came to the same number.</>
                  : nudge
                    ? <>Nothing wrong with those. Try the smallest one left and the largest one left.</>
                    : <>Keep going. Two more.</>}
            </div>

            {/* THE WALL FOLDS AWAY ONCE IT HAS BEEN FOLDED. Left on screen
                after the fall it is four hundred pixels of spent numbers
                sitting between the reader and the one line the whole minute
                was for. It leaves the way it was used: all at once. */}
            <AnimatePresence initial={false}>
              {!fell && (
                <motion.div key="grid"
                  exit={{ opacity: 0, y: -10, transition: { duration: 0.45 } }}
                  style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))",
                    gap: "clamp(3px, 1vw, 6px)", marginBottom: "1.1rem" }}>
                  {Array.from({ length: N }, (_, i) => CHIP(i + 1))}
                </motion.div>
              )}
            </AnimatePresence>

            {/* the running tally of pairs, each one a total */}
            <AnimatePresence initial={false}>
              {pairs.length > 0 && (
                <motion.div key="tally"
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  style={{ display: "flex", alignItems: "center", gap: "0.7rem",
                    flexWrap: "wrap", marginBottom: "1rem" }}>
                  {pairs.slice(-3).map(([a, b], i) => (
                    <span key={`${a}-${b}`} style={{ fontFamily: MONO,
                      fontSize: "1.02rem", fontWeight: 700,
                      color: a + b === N + 1 ? sageT : ink2,
                      border: `1.5px solid ${(a + b === N + 1 ? sageT : bdr)}`,
                      borderRadius: 999, padding: "0.26rem 0.7rem" }}>
                      {a} + {b} = {a + b}
                    </span>
                  ))}
                  {fell && (
                    <span style={{ fontFamily: MONO, fontSize: "1.02rem",
                      fontWeight: 700, color: ink2 }}>
                      and {total - 3} more, all 101
                    </span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* ── the turn ─────────────────────────────────────────────── */}
            {endPairs >= 3 && !fell && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                style={{ borderTop: `1px solid ${bdr}`, paddingTop: "1.1rem" }}>
                <div style={{ fontFamily: SERIF, fontSize: "clamp(1.25rem, 4.4vw, 1.5rem)",
                  fontWeight: 700, color: ink, lineHeight: 1.3, marginBottom: "0.5rem",
                  letterSpacing: "-0.015em", textWrap: "balance" }}>
                  Three times, and the same total three times. That is not luck.
                </div>
                <div style={{ fontSize: "1.08rem", color: ink, lineHeight: 1.62,
                  maxWidth: "44ch", marginBottom: "0.9rem" }}>
                  Every step you take in from the left is a step the other end takes
                  back. One up, one down, and the total cannot move.
                </div>
                <button type="button" onClick={fall}
                  style={{ appearance: "none", cursor: "pointer", minHeight: 44,
                    padding: "0.6rem 1.1rem", borderRadius: 999, border: "none",
                    background: warmT, color: dark ? "#17140f" : "#fffdf8",
                    fontFamily: SERIF, fontSize: "1.1rem", fontWeight: 700 }}>
                  Let the rest fall &rarr;
                </button>
              </motion.div>
            )}

            {/* ── the landing ──────────────────────────────────────────── */}
            {fell && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                style={{ borderTop: `1px solid ${bdr}`, paddingTop: "1.2rem" }}>
                <div style={{ fontFamily: MONO, fontSize: "clamp(1.4rem, 6vw, 2rem)",
                  fontWeight: 800, color: ink, marginBottom: "0.6rem" }}>
                  50 &times; 101 = <span style={{ color: warmT }}>5050</span>
                </div>
                <div style={{ fontSize: "1.12rem", color: ink, lineHeight: 1.66,
                  maxWidth: "44ch", marginBottom: "1rem" }}>
                  One multiplication. Not ninety-nine additions, and it was never going
                  to be: the hundred numbers were never the thing to look at. The two
                  ends were.
                </div>
                <div style={{ display: "flex", gap: "0.8rem", alignItems: "flex-start",
                  marginBottom: "1rem" }}>
                  <span aria-hidden="true" style={{ width: 3, borderRadius: 2,
                    background: sageT, flexShrink: 0, alignSelf: "stretch" }} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)",
                      fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase",
                      color: sageT, marginBottom: "0.35rem" }}>
                      What you were going on
                    </span>
                    <span style={{ display: "block", fontFamily: SERIF, fontStyle: "italic",
                      fontSize: "clamp(1.16rem, 4.2vw, 1.34rem)", fontWeight: 600,
                      color: ink, lineHeight: 1.38 }}>
                      {called === "grind"
                        ? <>A list this long can only be walked one step at a time.</>
                        : <>There is a trick here, and tricks are things you are told.</>}
                    </span>
                  </span>
                </div>
                <div style={{ fontSize: "1.06rem", color: ink2, lineHeight: 1.62,
                  maxWidth: "46ch" }}>
                  {called === "grind"
                    ? <>It can be folded instead, and now it always can: any run of evenly
                       spaced numbers, however long, is its two ends multiplied by half
                       the count.</>
                    : <>Nobody told you. You tapped two numbers, then two more, and the
                       reason was sitting in the totals. It is yours now, for any run of
                       evenly spaced numbers you are ever handed.</>}
                </div>
                <div style={{ marginTop: "1.1rem", paddingTop: "0.9rem",
                  borderTop: `1px dashed ${bdr}`, fontSize: "1rem", color: ink2,
                  lineHeight: 1.6, maxWidth: "46ch" }}>
                  The story goes that a schoolmaster set this to buy himself a quiet hour,
                  and a nine-year-old handed it back almost at once. Whether or not it
                  happened that way, it is the same hour you just saved.
                </div>
              </motion.div>
            )}

            {/* For anybody who would rather be told than look. */}
            {!found && pairs.length >= 4 && (
              <button type="button" onClick={() => { setPicked([]); setPairs([[1, 100], [2, 99], [3, 98]]) }}
                style={{ appearance: "none", cursor: "pointer", minHeight: 44,
                  padding: "0.5rem 0", background: "none", border: "none",
                  fontFamily: MONO, fontSize: "1rem", fontWeight: 700, color: sageT }}>
                Show me the two to tap &rarr;
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
