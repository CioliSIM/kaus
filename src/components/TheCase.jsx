// TheCase.jsx: what a first-time visitor reads before the home page.
//
// It is shown once, to somebody who has not yet been told what this is, and
// it never comes back. There is therefore no skip anywhere on it, in the
// header or in App.jsx's floating pill: a visitor who skips the only showing
// of the argument never meets the argument. The reading position is carried
// by a hairline at the top of the window instead, with no figure attached to
// it, because putting a stopwatch on a page is a way of telling the reader
// how long they have to endure it.
//
// The rule for the page is that every paragraph a picture could make instead
// of a sentence is a picture. It argues four times without prose.
//
//   THE BAND       four instruments replace each other on a loop, each one
//                  carrying how badly it kept time, while beside them the
//                  equation sits still. One side is labelled "replaced, four
//                  times over" and the other "never replaced", and that is
//                  the whole first movement.
//
//   THE STORY      the three sentences everybody was handed, struck out one
//                  by one as the reader reaches them, and under each one the
//                  thing that is actually true. A claim crossed out with
//                  nothing put in its place is a gesture, not an argument.
//
//   THREE THINGS   a thrown ball, a heartbeat and sunlight, drawn as three
//                  strokes that paint themselves in on scroll, with the
//                  SAME two words under each. The claim "three unrelated
//                  things, one notation" is seen before it is read.
//
//   THE SQUARE     the argument for the whole method, in one object. Across
//                  the top, flat and grey, the identity as school hands it
//                  over. Under it, large, the square it came out of,
//                  assembling piece by piece with both edges labelled, so
//                  the 2 in 2ab stops being a term to remember and becomes
//                  two strips that can be pointed at.
//
// Everything else follows Home.jsx as a specification: the two blurred
// accent blobs, Fraunces at weight 400 with the turn of the headline in
// warmT italic, body copy at 1.22rem weight 500 in `ink` with the
// load-bearing phrase coloured, pull-quotes on a warm rail with a tinted
// gradient, and paragraphs entering alternately from either side.
//
// Figures, all checked against a source: a good pendulum clock drifted
// about 15 seconds a day and what came before it about 15 minutes
// (en.wikipedia.org/wiki/Pendulum_clock); the best optical lattice clocks
// are a second out after about 30 billion years (NIST, 2024); Galileo's
// 1609-10 telescopes magnified about 20x through a lens a few centimetres
// wide, and Jupiter's moons were found in January 1610 (cabinet.ox.ac.uk);
// Plimpton 322, Larsa, c. 1800 BC, tabulates Pythagorean triples. No figure
// is claimed for the 1927 quartz clock because the sourced ones disagree,
// so that row says what it did rather than how well.
import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence, MotionConfig } from "framer-motion"
import { textSafe } from "./PlayCard"
import KausMark from "./KausMark"
import { carryOver } from "./kausStorage"

const SEEN_KEY = carryOver("delta_case_v1", "kaus_case_v1")
export function caseSeen() {
  try { return localStorage.getItem(SEEN_KEY) === "1" } catch { return true }
}
export function markCaseSeen() {
  try { localStorage.setItem(SEEN_KEY, "1") } catch {}
}

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"

// ── how far in, with no clock on it ─────────────────────────────────────────
// A hairline across the top of the window, filling as the page goes by. No
// track behind it and no number beside it: the reader is told where they are,
// never how much longer they have to put up with it.
function ReadingLine({ warm }) {
  const [p, setP] = useState(0)
  useEffect(() => {
    const read = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight
      setP(h > 20 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0)
    }
    read()
    window.addEventListener("scroll", read, { passive: true })
    window.addEventListener("resize", read)
    return () => {
      window.removeEventListener("scroll", read)
      window.removeEventListener("resize", read)
    }
  }, [])
  return (
    <div aria-hidden="true" style={{ position: "fixed", top: 0, left: 0, right: 0,
      height: 3, zIndex: 60, pointerEvents: "none" }}>
      <div style={{ height: "100%", width: `${p * 100}%`, background: warm,
        borderRadius: "0 3px 3px 0", transition: "width 0.1s linear" }} />
    </div>
  )
}

// ── the welcome ───────────────────────────────────────────
// The first thing on the page moves, and what it is doing is measuring: a
// pendulum over a scale, with its own recent positions still fading behind
// it. It is the second instrument in the list below, caught doing the job
// the whole first movement is about, and it earns its place by being the
// argument rather than an ornament in front of it.
//
// Nothing here is synchronised to anything else, which is deliberate: a
// trace that has to line up with a swing can be a few milliseconds out and
// look broken, and the one thing a welcome cannot be is broken. The ghosts
// are the same swing on a delay, so they cannot drift out of step with it.
//
// MotionConfig wraps the page with reducedMotion="user", so for a visitor
// who has asked their system for less movement this stands perfectly still
// and is simply a pendulum hanging over a scale.
// The viewBox starts at 0,0 and the figure is framed by moving the pivot,
// never by cropping: see the note on the rotation origin below.
const PIV = { x: 130, y: 14 }, ROD = 104, SWING = 29
const rad = d => (d * Math.PI) / 180
const atAngle = (d, r) => ({ x: PIV.x + r * Math.sin(rad(d)), y: PIV.y + r * Math.cos(rad(d)) })

function Welcome({ ink2, bdr, warm, sage, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark)
  const L = atAngle(-SWING, ROD), R = atAngle(SWING, ROD)
  const arc = `M ${L.x.toFixed(2)} ${L.y.toFixed(2)} A ${ROD} ${ROD} 0 0 1 ${R.x.toFixed(2)} ${R.y.toFixed(2)}`
  const ticks = []
  for (let d = -SWING; d <= SWING + 0.01; d += SWING / 4) {
    const big = Math.abs(d) < 0.01 || Math.abs(Math.abs(d) - SWING) < 0.01
    ticks.push({ a: atAngle(d, ROD + 5), b: atAngle(d, ROD + (big ? 15 : 11)), big })
  }
  const swing = { rotate: [-SWING, SWING, -SWING] }
  const timing = (delay) => ({ duration: 2.9, repeat: Infinity, ease: "easeInOut", delay })
  // A pendulum turns about its pivot and about nothing else, and getting
  // that wrong is visible from across the room. Two ways failed first:
  // framer writes its own transform-origin onto a motion SVG element, so a
  // transformOrigin passed in `style` is discarded and the group spins about
  // the middle of its own box, which swings the top of the rod one way while
  // the bob goes the other; and transform-box:"view-box" measures from the
  // view box's corner, so any viewBox not starting at 0 adds its min-x as an
  // offset on top of that. framer's own originX/originY are proportions of
  // the element's box, and the box here runs from the pivot down to the
  // bottom of the bob, so the top edge at the horizontal centre IS the pivot.
  const origin = { originX: 0.5, originY: 0 }
  return (
    <div style={{ margin: "0 0 1.6rem", display: "flex", justifyContent: "center" }}>
      <svg viewBox="0 0 260 142" aria-hidden="true"
        style={{ width: "100%", maxWidth: 400, height: "auto", display: "block" }}>
        {/* the scale the swing is read against */}
        <path d={arc} fill="none" stroke={bdr} strokeWidth="1.6" strokeLinecap="round" />
        {ticks.map((t, i) => (
          <line key={i} x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y}
            stroke={t.big ? sageT : bdr} strokeWidth={t.big ? 2 : 1.4}
            strokeLinecap="round" opacity={t.big ? 0.75 : 1} />
        ))}
        {/* where it has just been */}
        {[0.3, 0.2, 0.11].map((o, k) => (
          <motion.g key={k} style={origin} animate={swing}
            transition={timing(-(0.07 + k * 0.07))}>
            <line x1={PIV.x} y1={PIV.y} x2={PIV.x} y2={PIV.y + ROD}
              stroke={warmT} strokeWidth="2" strokeLinecap="round" opacity={o} />
            <circle cx={PIV.x} cy={PIV.y + ROD} r="10" fill={warmT} opacity={o} />
          </motion.g>
        ))}
        {/* and where it is */}
        <motion.g style={origin} animate={swing} transition={timing(0)}>
          <line x1={PIV.x} y1={PIV.y} x2={PIV.x} y2={PIV.y + ROD}
            stroke={ink2} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx={PIV.x} cy={PIV.y + ROD} r="10.5" fill={warmT} />
        </motion.g>
        <circle cx={PIV.x} cy={PIV.y} r="4.5" fill={ink2} />
      </svg>
    </div>
  )
}

// ── the four instruments ────────────────────────────────────────────────────
// `off` says how well each one held, in the same grammar, so the four read as
// one crescendo rather than four unrelated captions. The quartz row says what
// it did instead of how well, because the sourced drift figures disagree and
// a number nobody can stand behind does not belong on a first page.
const TOOLS = [
  {
    name: "Shadow on a stick", when: "c. 1500 BC",
    off: "wrong by hours, and only in sunshine",
    art: (c, a) => (
      <>
        <line x1="12" y1="78" x2="88" y2="78" stroke={c} strokeWidth="3" strokeLinecap="round" />
        <line x1="50" y1="78" x2="50" y2="24" stroke={c} strokeWidth="4" strokeLinecap="round" />
        <path d="M50 78 L 82 71" stroke={a} strokeWidth="5" strokeLinecap="round" />
        <circle cx="24" cy="28" r="7" fill={a} opacity="0.5" />
      </>
    ),
  },
  {
    name: "Pendulum clock", when: "1656",
    off: "wrong by 15 seconds a day",
    art: (c, a) => (
      <>
        <rect x="32" y="14" width="36" height="68" rx="5" fill="none" stroke={c} strokeWidth="3" />
        <circle cx="50" cy="33" r="11" fill="none" stroke={c} strokeWidth="2.6" />
        <line x1="50" y1="33" x2="50" y2="26" stroke={c} strokeWidth="2" strokeLinecap="round" />
        <line x1="50" y1="46" x2="50" y2="66" stroke={a} strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="50" cy="70" r="6" fill={a} />
      </>
    ),
  },
  {
    name: "Quartz clock", when: "1927",
    off: "the first clock with nothing moving in it",
    art: (c, a) => (
      <>
        <rect x="30" y="24" width="40" height="52" rx="11" fill="none" stroke={c} strokeWidth="3" />
        <line x1="50" y1="50" x2="50" y2="35" stroke={a} strokeWidth="3" strokeLinecap="round" />
        <line x1="50" y1="50" x2="62" y2="57" stroke={c} strokeWidth="2.6" strokeLinecap="round" />
        <line x1="41" y1="18" x2="59" y2="18" stroke={c} strokeWidth="3" strokeLinecap="round" />
        <line x1="41" y1="82" x2="59" y2="82" stroke={c} strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  {
    name: "Atomic clock", when: "1955",
    off: "wrong by 1 second in 30 billion years",
    art: (c, a) => (
      <>
        <circle cx="50" cy="50" r="6.5" fill={a} />
        {[0, 60, 120].map(d => (
          <ellipse key={d} cx="50" cy="50" rx="33" ry="12" fill="none" stroke={c}
            strokeWidth="2.4" transform={`rotate(${d} 50 50)`} />
        ))}
      </>
    ),
  },
]

// The verdict on a column, as a number rather than a sentence. Four and
// nought, side by side at the top of the band, are read before anything else
// on the page is read, and the two columns underneath then say what the two
// numbers are counting.
function Verdict({ n, word, col, ink2, label, LAB }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start",
      justifyContent: "space-between", gap: "1rem", marginBottom: "0.7rem" }}>
      <div style={{ ...LAB, color: col, marginBottom: 0, paddingTop: "0.5rem" }}>{label}</div>
      <div style={{ textAlign: "right", flexShrink: 0, lineHeight: 1 }}>
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: "2.7rem",
          color: col, lineHeight: 0.85, letterSpacing: "-0.03em" }}>{n}</div>
        <div style={{ ...MONO, fontSize: "0.62rem", letterSpacing: "0.12em",
          textTransform: "uppercase", color: ink2, opacity: 0.8,
          marginTop: "0.35rem" }}>{word}</div>
      </div>
    </div>
  )
}

// The band that argues without a sentence: the left half will not hold still,
// the right half has not moved in 3,800 years, and the two labels say so
// outright, because the comparison is the point and a reader should not have
// to infer the point from a layout.
function Replaced({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sandT = textSafe(sand, dark)
  const sageT = textSafe(sage, dark)
  const [i, setI] = useState(0)
  useEffect(() => {
    // 2800ms was a name, a date and a verdict to read, and the row changed
    // while the eye was still on the third line. 3800 clears it.
    const t = setInterval(() => setI(p => (p + 1) % TOOLS.length), 3800)
    return () => clearInterval(t)
  }, [])
  const tool = TOOLS[i]
  const LAB = { ...MONO, fontSize: "0.76rem", letterSpacing: "0.2em",
    textTransform: "uppercase", fontWeight: 700, marginBottom: "1.1rem" }
  return (
    <div style={{ border: `1px solid ${bdr}`, borderRadius: 24, overflow: "hidden",
      margin: "1.6rem 0 1.5rem",
      background: dark ? `linear-gradient(120deg, ${warm}16, ${sage}0e)`
                       : `linear-gradient(120deg, ${warm}0f, ${sage}09)` }}>
      <style>{`
        .dcase-band { display:grid; grid-template-columns:1fr; }
        .dcase-band > div + div { border-top:1px solid var(--dcb); }
        @media (min-width:620px) {
          .dcase-band { grid-template-columns:1fr 1fr; }
          .dcase-band > div + div { border-top:none; border-left:1px solid var(--dcb); }
        }
      `}</style>
      <div className="dcase-band" style={{ "--dcb": bdr }}>

        <div style={{ padding: "1.4rem 1.5rem 1.5rem", display: "flex",
          flexDirection: "column" }}>
          <Verdict n="4" word="times replaced" col={warmT} ink2={ink2}
            label="How we kept time" LAB={LAB} />
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: "1.15rem",
            minHeight: 116 }}>
            <div style={{ width: 100, height: 100, flexShrink: 0 }}>
              <AnimatePresence mode="wait">
                <motion.svg key={tool.name} viewBox="0 0 100 100"
                  initial={{ opacity: 0, scale: 0.84, rotate: -10 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  exit={{ opacity: 0, scale: 0.84, rotate: 10 }}
                  transition={{ duration: 0.42, ease: "easeOut" }}
                  style={{ width: 100, height: 100, display: "block" }}>
                  {tool.art(ink2, warmT)}
                </motion.svg>
              </AnimatePresence>
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <AnimatePresence mode="wait">
                <motion.div key={tool.name}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                  <div style={{ fontFamily: SERIF, fontWeight: 600,
                    fontSize: "clamp(1.3rem,4.6vw,1.55rem)", color: ink,
                    lineHeight: 1.15, letterSpacing: "-0.01em" }}>{tool.name}</div>
                  <div style={{ ...MONO, fontSize: "0.92rem", color: ink2,
                    marginTop: "0.2rem" }}>{tool.when}</div>
                  <div style={{ ...MONO, fontSize: "0.98rem", color: warmT, fontWeight: 700,
                    marginTop: "0.6rem", lineHeight: 1.4 }}>{tool.off}</div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.4rem", marginTop: "1.1rem" }}>
            {TOOLS.map((t, k) => (
              <div key={t.name} style={{ height: 4, flex: 1, borderRadius: 2,
                background: k === i ? warmT : bdr, transition: "background 0.35s" }} />
            ))}
          </div>
          {/* Four segments against one unbroken bar on the other side. The
              two rules are the same argument as the two numbers above them,
              said again in the shape of the thing. */}
          <div style={{ ...MONO, fontSize: "0.78rem", color: ink2, opacity: 0.85,
            marginTop: "0.6rem" }}>
            four answers to one question
          </div>
        </div>

        <div style={{ padding: "1.4rem 1.5rem 1.5rem", display: "flex",
          flexDirection: "column" }}>
          <Verdict n="0" word="times replaced" col={sageT} ink2={ink2}
            label="How we wrote it down" LAB={LAB} />
          <div style={{ flex: 1, minHeight: 116, display: "flex", flexDirection: "column",
            justifyContent: "center" }}>
            <div style={{ fontFamily: SERIF, fontWeight: 600,
              fontSize: "clamp(2.2rem, 8.5vw, 3rem)", color: warmT,
              letterSpacing: "-0.01em", lineHeight: 1.05 }}>
              a&sup2; + b&sup2; = c&sup2;
            </div>
            <div style={{ ...MONO, fontSize: "0.92rem", color: ink2, marginTop: "0.7rem",
              lineHeight: 1.5 }}>
              clay tablet, southern Iraq<br />c. 1800 BC
            </div>
            <div style={{ ...MONO, fontSize: "0.98rem", color: sageT, fontWeight: 700,
              marginTop: "0.6rem", lineHeight: 1.4 }}>
              no version two, ever
            </div>
          </div>
          <div style={{ height: 4, borderRadius: 2, background: sageT,
            opacity: 0.45, marginTop: "1.1rem" }} />
          <div style={{ ...MONO, fontSize: "0.78rem", color: ink2, opacity: 0.85,
            marginTop: "0.6rem" }}>
            one answer, still the answer
          </div>
        </div>
      </div>
    </div>
  )
}

// ── three unrelated things, one notation ────────────────────────────────────
// Each is one stroke that paints itself in, and under each one the SAME two
// words. The repetition is the argument: the reader sees the identical label
// three times under three pictures that have nothing to do with each other,
// and the paragraph underneath only names what they have already noticed.
const DRAWINGS = [
  { label: "a thrown ball",  d: "M8 66 Q 60 -6 112 66" },
  { label: "your heartbeat", d: "M4 44 H 30 L 38 44 L 45 20 L 54 66 L 62 44 L 74 44 L 80 36 L 86 44 H 116" },
  { label: "sunlight",       d: "M4 44 Q 18 12 32 44 T 60 44 T 88 44 T 116 44" },
]

function ThreeThings({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark), sandT = textSafe(sand, dark)
  const cols = [warmT, sageT, sandT]
  return (
    <div className="dcase-three" style={{ margin: "1.5rem 0 1.6rem" }}>
      <style>{`
        .dcase-three { display:grid; gap:0.75rem; grid-template-columns:1fr; }
        @media (min-width:540px) { .dcase-three { grid-template-columns:repeat(3,1fr); } }
      `}</style>
      {DRAWINGS.map((g, i) => (
        <motion.div key={g.label}
          initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5, delay: i * 0.12 }}
          style={{ border: `1px solid ${bdr}`, borderRadius: 18,
            padding: "1.05rem 1.1rem 1rem",
            background: dark ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.55)" }}>
          {/* Capped, or on a phone each of these becomes 220px tall and
              the three of them add a screen and a half to the page for no
              gain. */}
          <svg viewBox="0 0 120 76" aria-hidden="true"
            style={{ width: "100%", maxWidth: 250, height: "auto", display: "block",
              margin: "0 auto" }}>
            <line x1="4" y1="70" x2="116" y2="70" stroke={bdr} strokeWidth="2"
              strokeLinecap="round" />
            <motion.path d={g.d} fill="none" stroke={cols[i]} strokeWidth="3.4"
              strokeLinecap="round" strokeLinejoin="round"
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 1.15, delay: 0.25 + i * 0.22, ease: "easeInOut" }} />
          </svg>
          <div style={{ fontFamily: SERIF, fontSize: "1.1rem", fontWeight: 600,
            color: ink, marginTop: "0.8rem", lineHeight: 1.3 }}>
            {g.label}
          </div>
          <div style={{ ...MONO, fontSize: "0.82rem", fontWeight: 700, color: cols[i],
            marginTop: "0.3rem", letterSpacing: "0.04em" }}>
            a function
          </div>
        </motion.div>
      ))}
    </div>
  )
}

// ── the square: the method, in one object ───────────────────────────────────
// One column, not two. Measured, the two-column version spent a whole half of
// the band on three short lines and left a 270px hole under them, and the
// figure that carries the argument was squeezed into the other half. So the
// identity runs across the top as a thin grey strip, the way it was handed
// over, and the square it came out of gets the full width underneath.
//
// Both edges of the square are labelled, not just the bottom one. The two ab
// strips are the only thing in the picture that has to be counted, and they
// are only obviously two if the reader can see the two cuts that made them.
function TheSquare({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark), sandT = textSafe(sand, dark)
  const A = 68, B = 40, T = A + B
  const parts = [
    { x: 0, y: 0, w: A, h: A, c: sageT, t: "a²" },
    { x: A, y: 0, w: B, h: A, c: sandT, t: "ab" },
    { x: 0, y: A, w: A, h: B, c: sandT, t: "ab" },
    { x: A, y: A, w: B, h: B, c: warmT, t: "b²" },
  ]
  const LAB = { ...MONO, fontSize: "0.76rem", letterSpacing: "0.2em",
    textTransform: "uppercase", fontWeight: 700 }
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.55 }}
      style={{ border: `1px solid ${bdr}`, borderRadius: 24, overflow: "hidden",
        margin: "1.5rem 0 1.6rem",
        background: dark ? `linear-gradient(120deg, ${warm}12, ${sage}0b)`
                         : `linear-gradient(120deg, ${warm}0b, ${sage}07)` }}>

      {/* Handed over: one strip, wrapping on a phone and sitting on one line
          across a laptop. Nothing is centred and nothing is padded out,
          because the whole point of this row is that it is a thing somebody
          slid across a desk at you.

          Every term wears the colour of the piece of the square it turns out
          to be, and the a and the b wear the colours of the two edges. That
          is the only bridge between the formula and the figure, and without
          it the reader has to build it themselves out of nothing.

          There used to be "now memorise where the 2 came from" sitting here.
          It was meant as school's voice and it read as this project's, which
          is the opposite of everything the page argues. What replaces it is
          the reader's own question, asked at the top of the figure that
          answers it. */}
      <div style={{ padding: "1.1rem 1.4rem 1.15rem", display: "flex", flexWrap: "wrap",
        alignItems: "baseline", gap: "0.5rem 1.2rem",
        borderBottom: `1px solid ${bdr}`,
        background: dark ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.4)" }}>
        <div style={{ ...LAB, color: ink2 }}>Handed to you</div>
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.3rem,5vw,1.78rem)",
          fontWeight: 600, color: ink2, lineHeight: 1.35, letterSpacing: "-0.01em" }}>
          (<b style={{ color: sageT }}>a</b> + <b style={{ color: warmT }}>b</b>)&sup2; ={" "}
          <b style={{ color: sageT }}>a&sup2;</b> +{" "}
          <b style={{ color: sandT }}>2ab</b> +{" "}
          <b style={{ color: warmT }}>b&sup2;</b>
        </div>
      </div>

      <div style={{ padding: "1.4rem 1.4rem 1.6rem" }}>
        <div style={{ ...LAB, color: warmT, marginBottom: "0.7rem" }}>Worked out by you</div>
        <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500,
          fontSize: "clamp(1.25rem,4.6vw,1.6rem)", color: ink, lineHeight: 1.3,
          marginBottom: "1.4rem" }}>
          So where does the <b style={{ color: sandT, fontStyle: "normal" }}>2</b> come from?
        </div>
        <svg viewBox="-30 -8 148 150" aria-hidden="true"
          style={{ width: "100%", maxWidth: 330, height: "auto", display: "block",
            margin: "0 auto" }}>
          {parts.map((p, i) => (
            <motion.g key={i}
              initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.4, delay: 0.3 + i * 0.28 }}>
              <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="2"
                fill={p.c} fillOpacity={dark ? 0.22 : 0.16}
                stroke={p.c} strokeWidth="1.6" />
              <text x={p.x + p.w / 2} y={p.y + p.h / 2 + 5.5} textAnchor="middle"
                fontFamily={SERIF} fontSize="16" fontWeight="700" fill={p.c}>{p.t}</text>
            </motion.g>
          ))}
          {/* The two cuts, drawn as the sides they measure. Bottom edge and
              left edge both split at a, which is the whole reason there are
              two leftover strips and not one. */}
          <line x1="0" y1={T + 9} x2={A} y2={T + 9} stroke={sageT} strokeWidth="2.4"
            strokeLinecap="round" />
          <line x1={A} y1={T + 9} x2={T} y2={T + 9} stroke={warmT} strokeWidth="2.4"
            strokeLinecap="round" />
          <text x={A / 2} y={T + 25} textAnchor="middle" fontFamily={SERIF}
            fontSize="14" fontWeight="700" fill={sageT}>a</text>
          <text x={A + B / 2} y={T + 25} textAnchor="middle" fontFamily={SERIF}
            fontSize="14" fontWeight="700" fill={warmT}>b</text>
          <line x1="-9" y1="0" x2="-9" y2={A} stroke={sageT} strokeWidth="2.4"
            strokeLinecap="round" />
          <line x1="-9" y1={A} x2="-9" y2={T} stroke={warmT} strokeWidth="2.4"
            strokeLinecap="round" />
          <text x="-19" y={A / 2 + 5} textAnchor="middle" fontFamily={SERIF}
            fontSize="14" fontWeight="700" fill={sageT}>a</text>
          <text x="-19" y={A + B / 2 + 5} textAnchor="middle" fontFamily={SERIF}
            fontSize="14" fontWeight="700" fill={warmT}>b</text>
        </svg>
        <div style={{ fontSize: "clamp(1rem,3.2vw,1.08rem)", color: ink, lineHeight: 1.65,
          marginTop: "1.2rem", maxWidth: 560 }}>
          Because a square has <b style={{ color: sandT }}>two</b> edges, and both of
          them get cut at the same place. Side <b style={{ color: sageT }}>a</b> +{" "}
          <b style={{ color: warmT }}>b</b>, cut where <b style={{ color: sageT }}>a</b>{" "}
          ends, on the bottom and on the side. The big corner is{" "}
          <b style={{ color: sageT }}>a&sup2;</b>, the small one{" "}
          <b style={{ color: warmT }}>b&sup2;</b>, and what is left over is two strips,
          each one <b style={{ color: sageT }}>a</b> long and{" "}
          <b style={{ color: warmT }}>b</b> wide. The{" "}
          <b style={{ color: sandT }}>2</b> in{" "}
          <b style={{ color: sandT }}>2ab</b> is those two strips.{" "}
          <strong style={{ color: warmT, fontWeight: 700 }}>It was never a thing to
          remember. It was a thing to see.</strong>
        </div>
      </div>
    </motion.div>
  )
}

// ── the story, crossed out, and what is true instead ────────────────────────
// Three ways to cross a sentence out, two of them wrong.
//
// A rule laid over the paragraph strikes through the GAP between lines as
// soon as a claim wraps onto two, so it has to be the text's own
// line-through, which breaks where the text breaks. But line-through sits at
// the font's strikeout height, which in Fraunces is the middle of the
// x-height, and measured at 2.5px over full-strength ink it took the claim
// off the page: the reader could not read the thing being denied, and a
// denial landing on nothing is not an argument.
//
// So the rule is drawn on an INVISIBLE copy of the same text underneath, and
// the readable copy sits on top of it. The line still breaks exactly where
// the words break, and the letters now interrupt it instead of the other way
// round, which is what a sentence crossed out by hand actually looks like.
function Struck({ claim, on, delay, ink2, warmT }) {
  const type = { fontFamily: SERIF, fontSize: "clamp(1.35rem,5.2vw,1.72rem)",
                 fontWeight: 600, lineHeight: 1.22, letterSpacing: "-0.015em" }
  return (
    <div style={{ position: "relative" }}>
      <div aria-hidden="true" style={{ ...type, position: "absolute", inset: 0,
        color: "transparent", textDecoration: "line-through",
        textDecorationColor: warmT, WebkitTextDecorationColor: warmT,
        textDecorationThickness: "3px",
        clipPath: on ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
        transition: `clip-path 0.6s ease-in-out ${delay}s` }}>
        {claim}
      </div>
      <div style={{ ...type, position: "relative", color: ink2 }}>{claim}</div>
    </div>
  )
}

// Each claim gets an answer of its own, and the answer is the same size as
// the claim, because this is a call and a response rather than a statement
// and a footnote.
//
// It was tried once with a paragraph under each: three claims, three
// explanations, and the whole movement went flat. A sentence crossed out in
// front of somebody is theatre, and theatre stops the moment a paragraph
// arrives to account for it. So the answer is four or five words, large,
// and the one paragraph that does the explaining comes after all three, by
// which point the reader is already arguing back.
const STORY = [
  { claim: "only a few can excel at it",
    truth: "nobody is born fluent in anything" },
  { claim: "it runs on memory",
    truth: "nothing in it has to be remembered" },
  { claim: "you either have the mind or you do not",
    truth: "you used it this morning, working out the time" },
]

function TheStory({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark)
  const sandT = textSafe(sand, dark)
  // Framer would not interpolate the clip-path here (it left the overlay at
  // inset(0 100% 0 0) and nothing was ever struck out), so the reveal is a
  // plain CSS transition driven by one observer. It cannot silently fail: the
  // struck copy is in the DOM from the start and only its clip moves.
  const [on, setOn] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined") { setOn(true); return }
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { setOn(true); io.disconnect() }
    }, { threshold: 0.12 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} style={{ border: `1px solid ${bdr}`, borderRadius: 24,
      overflow: "hidden", margin: "1.6rem 0 1.5rem",
      background: dark ? `linear-gradient(120deg, ${warm}14, ${sage}0c)`
                       : `linear-gradient(120deg, ${warm}0d, ${sage}08)` }}>
      {STORY.map((s, i) => {
        const strike = 0.45 + i * 0.55
        return (
          <div key={s.claim}
            style={{ display: "flex", alignItems: "flex-start", gap: "1.15rem",
              padding: "1.5rem 1.6rem 1.6rem",
              borderTop: i === 0 ? "none" : `1px solid ${bdr}` }}>
            <div aria-hidden="true" style={{ ...MONO, fontSize: "1.1rem", fontWeight: 700,
              color: `${warmT}59`, lineHeight: 1.45, flexShrink: 0 }}>
              {String(i + 1).padStart(2, "0")}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <Struck claim={s.claim} on={on} delay={strike}
                ink2={ink2} warmT={warmT} />
              {/* The answer arrives after the rule has finished crossing the
                  claim out, never with it. Both lines are the same size on
                  purpose: an answer set smaller than the thing it answers
                  reads as a footnote, and a footnote cannot win an argument. */}
              <div style={{ display: "flex", gap: "0.9rem", marginTop: "0.85rem",
                opacity: on ? 1 : 0,
                transform: on ? "translateY(0)" : "translateY(6px)",
                transition: `opacity 0.5s ease-out ${strike + 0.55}s,`
                          + ` transform 0.5s ease-out ${strike + 0.55}s` }}>
                <div aria-hidden="true" style={{ width: 3, borderRadius: 2,
                  background: sageT, flexShrink: 0 }} />
                <div style={{ fontFamily: SERIF,
                  fontSize: "clamp(1.35rem,5.2vw,1.72rem)", fontWeight: 700,
                  color: sageT, lineHeight: 1.22, letterSpacing: "-0.015em" }}>
                  {s.truth}
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}


export default function TheCase({ dark = false, onEnter }) {
  const ink   = dark ? "#e8e0d4" : "#1a1814"
  const ink2  = dark ? "#9e9080" : "#4a4540"
  const bdr   = dark ? "#2a2620" : "#ddd5c8"
  const warm  = dark ? "#d4703a" : "#c8602a"
  const sand  = dark ? "#b89848" : "#a8893e"
  const sage  = dark ? "#4a8070" : "#2d5a4e"
  const warmT = textSafe(warm, dark)
  const sandT = textSafe(sand, dark)
  const sageT = textSafe(sage, dark)

  const P = { fontSize: "clamp(1.08rem, 3.4vw, 1.22rem)", fontWeight: 500, color: ink,
              lineHeight: 1.7, marginBottom: "0.95rem" }
  const B = { color: ink, fontWeight: 700 }

  useEffect(() => { try { window.scrollTo(0, 0) } catch {} }, [])
  function go() { markCaseSeen(); onEnter && onEnter() }

  const rise = (d, x = 0) => ({
    initial: { opacity: 0, y: 12, x },
    animate: { opacity: 1, y: 0, x: 0 },
    transition: { duration: 0.5, delay: d, ease: "easeOut" },
  })
  const seen = (d = 0, x = 0) => ({
    initial: { opacity: 0, y: 14, x },
    whileInView: { opacity: 1, y: 0, x: 0 },
    viewport: { once: true, amount: 0.35 },
    transition: { duration: 0.55, delay: d, ease: "easeOut" },
  })
  const quote = {
    borderLeft: `4px solid ${warm}`, borderRadius: "0 14px 14px 0",
    padding: "1rem 1.25rem 1rem 1.3rem", margin: "1.2rem 0 1.2rem -0.15rem",
    background: dark ? "rgba(200,96,42,0.10)" : "rgba(200,96,42,0.07)",
  }
  const Q = { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500,
              fontSize: "clamp(1.22rem, 4.4vw, 1.5rem)", color: ink, lineHeight: 1.5, margin: 0 }
  const H2 = { fontFamily: SERIF, fontSize: "clamp(1.7rem,5.6vw,2.4rem)", fontWeight: 400,
               letterSpacing: "-0.02em", color: ink, lineHeight: 1.1, margin: "0 0 1.1rem" }

  return (
    <MotionConfig reducedMotion="user">
    {/* The page paints its own paper. It is the first thing anybody sees
        and it is shown before the visitor has chosen anything, so it should
        look the way the project looks, and App hands it a light theme for
        that reason. The dark palette below still works if that changes. */}
    <div style={{ minHeight: "100vh", background: dark ? "#0f0e0c" : "#f9f6f0",
      padding: "clamp(1rem, 3vh, 1.7rem) 1.2rem 3.5rem" }}>
      <ReadingLine warm={warmT} />
      <div style={{ maxWidth: 780, margin: "0 auto" }}>

        {/* The wordmark: the mark and the name, in the same two colours the
            home page uses. It deliberately arrives before the reader knows
            what it means, and the reveal at the foot of this page does not
            announce the name, it explains the one already on screen. */}
        <div style={{ marginBottom: "clamp(1.3rem, 4vh, 2.2rem)" }}>
          <div style={{ fontFamily: SERIF, fontSize: "clamp(2.3rem,8vw,2.9rem)",
            fontWeight: 600, lineHeight: 1,
            display: "inline-flex", alignItems: "baseline", gap: "0.18em" }}>
            <span style={{ color: sageT }}>Kaus</span>
            <KausMark color={warmT} size={0.46} style={{ transform: "translateY(-0.3em)" }} />
          </div>
        </div>

        {/* ── 1. replaced, and not replaced ──────────────────────────────── */}
        <div style={{ position: "relative", overflow: "hidden", marginBottom: "2rem" }}>
          <div aria-hidden="true" style={{ position: "absolute", top: -150, left: -130,
            width: 440, height: 440, borderRadius: "50%", background: warm,
            opacity: dark ? 0.16 : 0.10, filter: "blur(90px)", pointerEvents: "none" }} />
          <div aria-hidden="true" style={{ position: "absolute", top: -70, right: -170,
            width: 400, height: 400, borderRadius: "50%", background: sage,
            opacity: dark ? 0.14 : 0.08, filter: "blur(100px)", pointerEvents: "none" }} />

          <div style={{ position: "relative" }}>
            {/* The page welcomes with a thing that moves and then names
                itself, and it does not tell the visitor it is their first
                visit, which is the one fact in the building they already
                have. "The case" is paid off three thousand pixels down,
                where causa turns out to mean both the reason and the case. */}
            <motion.div {...rise(0)}>
              <Welcome ink2={ink2} bdr={bdr} warm={warm} sage={sage} dark={dark} />
            </motion.div>

            <motion.div {...rise(0.08)} style={{ ...MONO, fontSize: "0.82rem",
              letterSpacing: "0.2em", textTransform: "uppercase", color: sandT,
              fontWeight: 700, marginBottom: "0.9rem" }}>
              The case
            </motion.div>

            <motion.h1 {...rise(0.1)}
              style={{ fontFamily: SERIF, fontSize: "clamp(2.1rem,7.6vw,3.3rem)",
                fontWeight: 400, letterSpacing: "-0.02em", color: ink, lineHeight: 1.05,
                margin: "0 0 1.2rem" }}>
              Everything we ever built<br />to measure the world<br />
              <span style={{ color: warmT, fontStyle: "italic" }}>has been replaced.</span>
            </motion.h1>

            <motion.p {...rise(0.3, -8)} style={P}>
              A shadow on a stick became a pendulum, the pendulum became a quartz crystal,
              the crystal became a single atom. <strong style={B}>Four answers to one
              question</strong>, and nothing of the first survives in the last. Every one
              of them was the finest instrument on earth the day it was finished, and every
              one of them is now in a museum.
            </motion.p>

            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.42 }}>
              <Replaced ink={ink} ink2={ink2} bdr={bdr} warm={warm} sage={sage}
                sand={sand} dark={dark} />
            </motion.div>

            <motion.div {...rise(0.58, 10)} style={quote}>
              <p style={Q}>
                <span style={{ fontStyle: "normal", fontWeight: 700 }}>a&sup2; + b&sup2; = c&sup2;</span>{" "}
                was pressed into wet clay 3,800 years ago and it is still exactly true.{" "}
                <span style={{ color: warmT, fontWeight: 700, fontStyle: "normal" }}>
                  English from a thousand years ago has to be translated. That does not.
                </span>
              </p>
            </motion.div>

            <motion.p {...rise(0.68, -8)} style={{ ...P, marginBottom: 0 }}>
              Nothing else people make behaves like this. Empires, languages, the finest
              machines of every century: all of it gets replaced.{" "}
              <strong style={{ color: sageT, fontWeight: 700 }}>This one thing we got
              right the first time</strong>, and it has been sitting there ever since,
              waiting for anybody who wants it.
            </motion.p>
          </div>
        </div>

        {/* ── 2. so why ──────────────────────────────────────────────────── */}
        <motion.h2 {...seen()} style={H2}>
          So why does almost nobody<br />
          <span style={{ color: sageT, fontStyle: "italic" }}>feel they own it?</span>
        </motion.h2>

        <motion.p {...seen(0.08, -8)} style={P}>
          Nobody ever sat you down and said it out loud. You picked it up the way anybody
          picks up an accent, out of a hundred small moments in a classroom, and by about
          twelve it had set into <strong style={B}>three sentences</strong>.
        </motion.p>

        <TheStory ink={ink} ink2={ink2} bdr={bdr} warm={warm} sage={sage}
          sand={sand} dark={dark} />

        <motion.p {...seen(0, 8)} style={{ ...P, marginBottom: "2.4rem" }}>
          <strong style={{ color: warmT, fontWeight: 700 }}>Not one of the three is
          true.</strong> Deciding whether you could still make it, this morning, from the
          time on the clock and how far you had to go, is the same machinery as all the
          rest of it, running on smaller numbers. But the story is the most expensive thing
          anybody ever handed you: it leaves most people quietly certain they were not
          built for this, and almost nobody ever goes back to check.{" "}
          <strong style={{ color: sageT, fontWeight: 700 }}>You are about to go back and
          check.</strong>
        </motion.p>

        {/* ── 3. a language you already speak ────────────────────────────── */}
        <motion.h2 {...seen()} style={H2}>
          It is a language,<br />
          <span style={{ color: warmT, fontStyle: "italic" }}>and you already speak it.</span>
        </motion.h2>

        <motion.p {...seen(0.08, -8)} style={P}>
          Every other language you learn so that other people can understand you. This is the
          only one you learn so that <strong style={B}>you</strong> can understand what is
          around you.
        </motion.p>

        <ThreeThings ink={ink} ink2={ink2} bdr={bdr} warm={warm} sage={sage}
          sand={sand} dark={dark} />

        <motion.p {...seen(0, 8)} style={{ ...P, marginBottom: "2.4rem" }}>
          A ball nobody caught, a muscle in your chest, and light that left the sun eight
          minutes ago. Three things with nothing whatever to do with each other, and{" "}
          <strong style={B}>the same two words under all three</strong>. You have been using
          that idea since you were small, in the shopping and the bills and how long before
          you leave for the train, without once being told what it was called.{" "}
          <strong style={{ color: warmT, fontWeight: 700 }}>Everyone is a
          mathematician.</strong>
        </motion.p>

        {/* ── 4. the method ─────────────────────────────────────────────── */}
        <motion.div {...seen(0, 10)} style={quote}>
          <p style={Q}>
            A formula you worked out and a formula you were handed are not the same object.{" "}
            <span style={{ color: warmT, fontWeight: 700, fontStyle: "normal" }}>
              Only one of them is yours.
            </span>
          </p>
        </motion.div>

        <TheSquare ink={ink} ink2={ink2} bdr={bdr} warm={warm} sage={sage}
          sand={sand} dark={dark} />

        <motion.p {...seen(0, -8)} style={P}>
          That is the whole of it. Kaus never opens with the formula. It opens with the
          situation the formula came out of and leaves you in there, working, until the
          formula turns up in your hands as the obvious thing to write down.{" "}
          <strong style={B}>That arrival is the point of the entire project.</strong> It
          takes about a second, it is unmistakable when it happens, and most people have
          gone their whole lives without once being allowed to have one.
        </motion.p>

        <motion.p {...seen(0.06, 8)} style={{ ...P, marginBottom: "2.4rem" }}>
          If being told were as good as finding out, nobody would ever get on a plane again.
          Every photograph of every city is already online, in better light than you will
          get, with nobody standing in front of it.{" "}
          <strong style={{ color: sageT, fontWeight: 700 }}>We go anyway</strong>, because
          the photograph was never the thing.
        </motion.p>

        {/* ── 5. the name ───────────────────────────────────────────────── */}
        {/* The name lands here and nowhere else. A visitor who has just
            read the case for the subject and the case for the method is the
            only visitor for whom a name can mean anything, so it arrives as
            the conclusion of the argument rather than as a label at the top
            of a page. Three beats, each one caused by the one above it,
            which is the same shape every explanation in this project uses.
            And the word is never defined: it is deduced, because a name
            that has to be explained has already lost. */}
        <motion.p {...seen(0.1, -8)} style={P}>
          And every wrong answer you have ever given had a reason. Not a mood, not a bad
          day, not a shortage of talent: <strong style={B}>a reason, with a shape</strong>,
          that you used on purpose and would use again tomorrow. Nobody ever asked you what
          it was. They marked it wrong and moved on, and the reason stayed exactly where
          it was.
        </motion.p>

        <motion.div {...seen(0.16)} style={{ ...quote, padding: "1.8rem 1.6rem 1.7rem 1.7rem" }}>
          <div style={{ fontFamily: SERIF, fontWeight: 600, letterSpacing: "-0.035em",
            fontSize: "clamp(3.1rem, 12.5vw, 4.9rem)", lineHeight: 1, color: ink,
            display: "flex", alignItems: "baseline", gap: "0.18em", marginBottom: "1.4rem" }}>
            Kaus
            <KausMark color={warmT} size={0.46} style={{ transform: "translateY(-0.3em)" }} />
          </div>

          {/* The derivation, drawn rather than asserted. A reader who can
              see causa lose its ending and keep its sound does not need to
              be told where the name came from, and a name somebody works
              out for themselves is a name they keep. Three terms, two
              arrows, and the middle one carries the colour because the stem
              is the only step that is actually doing anything. */}
          {/* No aria-label here on purpose: the words and their captions
              are real text and read in order by themselves, and an
              aria-label on a div with no role is ignored by most screen
              readers anyway. Only the arrows are hidden, because "right
              arrow" three times is not what the figure says. */}
          <div style={{ display: "flex", alignItems: "flex-start", flexWrap: "wrap",
                     gap: "0.7rem 0.9rem", marginBottom: "1.4rem" }}>
            {[["causa", "the reason", ink],
              ["caus‑", "the stem", warmT],
              ["Kaus", "the name", sageT]].map(([word, label, col], i, all) => (
              // Trailing arrow, not leading: see the same figure in Home.jsx.
              // A wrapped row must never open with a dangling glyph.
              <div key={word} style={{ display: "flex", alignItems: "flex-start",
                                       gap: "0.7rem" }}>
                <div>
                  <div style={{ ...MONO, fontSize: "clamp(1.2rem,4vw,1.45rem)", fontWeight: 700,
                                color: col, letterSpacing: "0.01em", lineHeight: 1.3 }}>
                    {word}
                  </div>
                  <div style={{ ...MONO, fontSize: "0.74rem", letterSpacing: "0.12em",
                                textTransform: "uppercase", color: ink2, opacity: 0.8,
                                marginTop: "0.25rem", whiteSpace: "nowrap" }}>
                    {label}
                  </div>
                </div>
                {i < all.length - 1 && (
                  <span aria-hidden="true" style={{ ...MONO, fontSize: "1.15rem", color: ink2,
                    opacity: 0.55, lineHeight: 1.5, paddingTop: "0.15rem" }}>&rarr;</span>
                )}
              </div>
            ))}
          </div>

          <p style={{ ...P, marginBottom: "0.9rem" }}>
            Latin's <em>c</em> was always a <em>k</em>. It softened centuries later, and only
            in front of an <em>e</em> or an <em>i</em>, and this word has neither: Italian
            still says <em>causa</em>, English still says <em>cause</em>.{" "}
            <strong style={B}>Kaus is that word with its ending taken off, written the way it
            was always said out loud.</strong>
          </p>
          <p style={{ ...P, marginBottom: 0 }}>
            And <em>causa</em> never meant only the reason. In a Roman court it was the case
            itself: the claim, the evidence, the thing somebody had to stand up and prove.
            Both senses are doing work here.{" "}
            <strong style={{ color: sageT, fontWeight: 700 }}>It names the reason, and it
            keeps the case.</strong>
          </p>
        </motion.div>

        <motion.p {...seen(0.22, 8)} style={{ ...P, marginBottom: "1.8rem" }}>
          So this one does not grade the result.{" "}
          <strong style={{ color: sageT, fontWeight: 700 }}>It goes and gets the cause.</strong>
        </motion.p>

        <motion.div {...seen(0.28)}>
          <motion.button whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: 0.97 }}
            onClick={go}
            style={{ background: warm, border: "none", borderRadius: 16,
              padding: "1.15rem 2.6rem", color: "#fff", fontFamily: SERIF,
              fontSize: "1.35rem", fontWeight: 700, cursor: "pointer",
              boxShadow: `0 10px 28px ${warm}4d` }}>
            Come in &rarr;
          </motion.button>
          <div style={{ ...MONO, fontSize: "0.88rem", color: ink2, marginTop: "1.1rem",
            letterSpacing: "0.04em", lineHeight: 1.6 }}>
            22 chapters, and not one of them opens with a formula.
          </div>
        </motion.div>
      </div>
    </div>
    </MotionConfig>
  )
}
