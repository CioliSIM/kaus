// TheCase.jsx: what a first-time visitor reads before the home page.
//
// The rule for this page is that every paragraph a picture could make
// instead of a sentence is a picture. It argues three times without prose.
//
//   THE BAND       four instruments replace each other on a loop, each one
//                  carrying how badly it kept time, while beside them the
//                  equation sits still. The left half cannot stop changing
//                  and the right half has not moved in 3,800 years. That is
//                  the whole first movement, and the prose around it is two
//                  lines.
//
//   THREE THINGS   a thrown ball, a heartbeat and sunlight, drawn as three
//                  strokes that paint themselves in on scroll. The claim
//                  "three unrelated things, one notation" is seen before it
//                  is read.
//
//   THE SQUARE     the argument for the whole method, in one object. On the
//                  left the identity (a+b)² = a² + 2ab + b², flat and grey
//                  and memorisable. On the right the same fact as the square
//                  it came from, assembling piece by piece, so the 2ab stops
//                  being a term to remember and becomes two rectangles that
//                  can be seen. The teaching standard of the project is that
//                  move.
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

// ── the four instruments ────────────────────────────────────────────────────
const TOOLS = [
  {
    name: "Shadow on a stick", when: "c. 1500 BC", off: "only in sunshine",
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
    name: "Pendulum clock", when: "1656", off: "15 seconds a day",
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
    name: "Quartz clock", when: "1927", off: "nothing left to wear out",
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
    name: "Atomic clock", when: "1955", off: "1 second in 30 billion years",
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

// The band that argues without a sentence: the left half will not hold
// still, the right half has not moved in 3,800 years, and the two are
// compared in one look.
function Replaced({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sandT = textSafe(sand, dark)
  const sageT = textSafe(sage, dark)
  const [i, setI] = useState(0)
  useEffect(() => {
    // 2800ms was a name, a date and a verdict to read, and the row changed
    // while the eye was still on the third line. 3600 clears it.
    const t = setInterval(() => setI(p => (p + 1) % TOOLS.length), 3600)
    return () => clearInterval(t)
  }, [])
  const tool = TOOLS[i]
  const LAB = { ...MONO, fontSize: "0.72rem", letterSpacing: "0.2em",
    textTransform: "uppercase", color: sandT, fontWeight: 700, marginBottom: "0.9rem" }
  return (
    <div style={{ border: `1px solid ${bdr}`, borderRadius: 24, overflow: "hidden",
      margin: "1.5rem 0 1.4rem",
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

        <div style={{ padding: "1.25rem 1.4rem 1.3rem" }}>
          <div style={LAB}>The instruments</div>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", minHeight: 92 }}>
            <div style={{ width: 78, height: 78, flexShrink: 0 }}>
              <AnimatePresence mode="wait">
                <motion.svg key={tool.name} viewBox="0 0 100 100"
                  initial={{ opacity: 0, scale: 0.84, rotate: -10 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  exit={{ opacity: 0, scale: 0.84, rotate: 10 }}
                  transition={{ duration: 0.42, ease: "easeOut" }}
                  style={{ width: 78, height: 78, display: "block" }}>
                  {tool.art(ink2, warmT)}
                </motion.svg>
              </AnimatePresence>
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <AnimatePresence mode="wait">
                <motion.div key={tool.name}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                  <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: "1.2rem",
                    color: ink, lineHeight: 1.2 }}>{tool.name}</div>
                  <div style={{ ...MONO, fontSize: "0.82rem", color: ink2,
                    marginTop: "0.1rem" }}>{tool.when}</div>
                  <div style={{ ...MONO, fontSize: "0.88rem", color: warmT, fontWeight: 700,
                    marginTop: "0.45rem", lineHeight: 1.35 }}>{tool.off}</div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.35rem", marginTop: "0.9rem" }}>
            {TOOLS.map((t, k) => (
              <div key={t.name} style={{ height: 3, flex: 1, borderRadius: 2,
                background: k === i ? warmT : bdr, transition: "background 0.35s" }} />
            ))}
          </div>
        </div>

        <div style={{ padding: "1.25rem 1.4rem 1.3rem" }}>
          <div style={LAB}>The language</div>
          <div style={{ minHeight: 92, display: "flex", flexDirection: "column",
            justifyContent: "center" }}>
            <div style={{ fontFamily: SERIF, fontWeight: 600,
              fontSize: "clamp(1.9rem, 7vw, 2.4rem)", color: warmT,
              letterSpacing: "-0.01em", lineHeight: 1.1 }}>
              a² + b² = c²
            </div>
            <div style={{ ...MONO, fontSize: "0.82rem", color: ink2, marginTop: "0.45rem",
              lineHeight: 1.5 }}>
              clay tablet, southern Iraq<br />c. 1800 BC
            </div>
            <div style={{ ...MONO, fontSize: "0.88rem", color: sageT, fontWeight: 700,
              marginTop: "0.45rem", lineHeight: 1.35 }}>
              no version two, ever
            </div>
          </div>
          <div style={{ height: 3, borderRadius: 2, background: bdr, marginTop: "0.9rem" }} />
        </div>
      </div>
    </div>
  )
}

// ── three unrelated things, one notation ────────────────────────────────────
// Each is one stroke that paints itself in. Nothing is explained underneath,
// because a parabola, a pulse and a wave explain themselves faster than a
// sentence can, and the point is only that they are not the same subject.
const DRAWINGS = [
  { label: "a thrown ball",
    d: "M8 66 Q 60 -6 112 66" },
  { label: "your heartbeat",
    d: "M4 44 H 30 L 38 44 L 45 20 L 54 66 L 62 44 L 74 44 L 80 36 L 86 44 H 116" },
  { label: "sunlight",
    d: "M4 44 Q 18 12 32 44 T 60 44 T 88 44 T 116 44" },
]

function ThreeThings({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark), sandT = textSafe(sand, dark)
  const cols = [warmT, sageT, sandT]
  return (
    <div className="dcase-three" style={{ margin: "1.4rem 0 1.5rem" }}>
      <style>{`
        .dcase-three { display:grid; gap:0.7rem; grid-template-columns:1fr; }
        @media (min-width:540px) { .dcase-three { grid-template-columns:repeat(3,1fr); } }
      `}</style>
      {DRAWINGS.map((g, i) => (
        <motion.div key={g.label}
          initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5, delay: i * 0.12 }}
          style={{ border: `1px solid ${bdr}`, borderRadius: 18, padding: "0.9rem 1rem 0.85rem",
            background: dark ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.55)" }}>
          {/* Capped, or on a phone each of these becomes 220px tall and
              the three of them add a screen and a half to the page for no
              gain. */}
          <svg viewBox="0 0 120 76" aria-hidden="true"
            style={{ width: "100%", maxWidth: 230, height: "auto", display: "block",
              margin: "0 auto" }}>
            <line x1="4" y1="70" x2="116" y2="70" stroke={bdr} strokeWidth="2"
              strokeLinecap="round" />
            <motion.path d={g.d} fill="none" stroke={cols[i]} strokeWidth="3"
              strokeLinecap="round" strokeLinejoin="round"
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 1.15, delay: 0.25 + i * 0.22, ease: "easeInOut" }} />
          </svg>
          <div style={{ ...MONO, fontSize: "0.78rem", color: ink2, marginTop: "0.55rem",
            lineHeight: 1.4 }}>
            {g.label}
          </div>
        </motion.div>
      ))}
    </div>
  )
}

// ── the square: the method, in one object ───────────────────────────────────
// Left, the identity as school hands it over. Right, the square it came out
// of, assembling, so 2ab stops being a term to remember and becomes the two
// rectangles it has always been.
function TheSquare({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark), sandT = textSafe(sand, dark)
  const A = 68, B = 40, T = A + B
  const parts = [
    { x: 0, y: 0, w: A, h: A, c: sageT, t: "a²" },
    { x: A, y: 0, w: B, h: A, c: sandT, t: "ab" },
    { x: 0, y: A, w: A, h: B, c: sandT, t: "ab" },
    { x: A, y: A, w: B, h: B, c: warmT, t: "b²" },
  ]
  const LAB = { ...MONO, fontSize: "0.72rem", letterSpacing: "0.18em",
    textTransform: "uppercase", fontWeight: 700, marginBottom: "0.85rem" }
  // One band, split down the middle, the same shape as the instruments band
  // above. Two free-standing cards of unequal height left the flat one
  // stranded with a hole under it.
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.55 }}
      style={{ border: `1px solid ${bdr}`, borderRadius: 24, overflow: "hidden",
        margin: "1.4rem 0 1.5rem",
        background: dark ? `linear-gradient(120deg, ${warm}12, ${sage}0b)`
                         : `linear-gradient(120deg, ${warm}0b, ${sage}07)` }}>
      <style>{`
        .dcase-sq { display:grid; grid-template-columns:1fr; }
        .dcase-sq > div + div { border-top:1px solid var(--dcs); }
        @media (min-width:620px) {
          .dcase-sq { grid-template-columns:0.84fr 1.16fr; }
          .dcase-sq > div + div { border-top:none; border-left:1px solid var(--dcs); }
        }
      `}</style>
      <div className="dcase-sq" style={{ "--dcs": bdr }}>

      {/* Measured on screen: the two halves of the band stretch to the same
          height, and this one held three short lines at the top with a 270px
          hole under them. The content is centred in its half now, and the
          identity sits in a dashed frame, which both fills the column and
          says what it is: a thing handed over whole, in a box, by somebody
          else. It is set in ink2 at full strength rather than faded, because
          a formula nobody can read cannot be compared with anything. */}
      <div style={{ padding: "1.25rem 1.4rem 1.35rem", display: "flex",
        flexDirection: "column" }}>
        {/* The label stays pinned to the top so the two halves of the band
            open on the same line. Only what is under it is centred, in the
            space the taller half leaves behind. */}
        <div style={{ ...LAB, color: ink2 }}>Handed to you</div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column",
          justifyContent: "center" }}>
        <div style={{ border: `1.5px dashed ${bdr}`, borderRadius: 14,
          padding: "1rem 1rem 1.05rem", background: dark ? "rgba(255,255,255,0.02)"
                                                         : "rgba(255,255,255,0.45)" }}>
          <div style={{ fontFamily: SERIF, fontSize: "clamp(1.1rem,4vw,1.34rem)",
            fontWeight: 600, color: ink2, lineHeight: 1.5, letterSpacing: "0.01em" }}>
            (a + b)² = a² + 2ab + b²
          </div>
        </div>
        <div style={{ ...MONO, fontSize: "0.8rem", color: ink2, opacity: 0.8,
          marginTop: "0.85rem", lineHeight: 1.5 }}>
          now memorise where the 2 came from
        </div>
        </div>
      </div>

      <div style={{ padding: "1.25rem 1.4rem 1.35rem" }}>
        <div style={{ ...LAB, color: warmT }}>Worked out by you</div>
        <div>
          <svg viewBox="-6 -6 120 144" aria-hidden="true"
            style={{ width: "100%", maxWidth: 210, height: "auto", display: "block",
              margin: "0 auto" }}>
            {parts.map((p, i) => (
              <motion.g key={i}
                initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.4, delay: 0.3 + i * 0.28 }}>
                <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="2"
                  fill={p.c} fillOpacity={dark ? 0.22 : 0.16}
                  stroke={p.c} strokeWidth="1.6" />
                <text x={p.x + p.w / 2} y={p.y + p.h / 2 + 5} textAnchor="middle"
                  fontFamily={SERIF} fontSize="15" fontWeight="700" fill={p.c}>{p.t}</text>
              </motion.g>
            ))}
            <line x1="0" y1={T + 8} x2={A} y2={T + 8} stroke={sageT} strokeWidth="2"
              strokeLinecap="round" />
            <line x1={A} y1={T + 8} x2={T} y2={T + 8} stroke={warmT} strokeWidth="2"
              strokeLinecap="round" />
            <text x={A / 2} y={T + 22} textAnchor="middle" fontFamily={SERIF}
              fontSize="13" fontWeight="700" fill={sageT}>a</text>
            <text x={A + B / 2} y={T + 22} textAnchor="middle" fontFamily={SERIF}
              fontSize="13" fontWeight="700" fill={warmT}>b</text>
          </svg>
          <div style={{ fontSize: "0.98rem", color: ink, lineHeight: 1.55,
            marginTop: "0.8rem" }}>
            There are <b style={{ color: sandT }}>two</b> of the <b style={{ color: sandT }}>ab</b>{" "}
            rectangles, one on each side of the square. Nothing to remember.
          </div>
        </div>
      </div>

      </div>
    </motion.div>
  )
}

// ── the story, crossed out ──────────────────────────────────────────────────
// The second movement is the only one carrying its argument in a solid
// block of prose, and it carries it as a list inside a sentence, which is
// the weakest place a list can live. The three claims are lifted out and
// struck through one by one as the reader reaches them. No data is needed
// for this and none is implied: it is the three sentences the reader has
// heard all their life, being crossed off in front of them.
const STORY = [
  "only a few can excel at it",
  "it runs on memory",
  "you either have the mind or you do not",
]

function TheStory({ ink, ink2, bdr, warm, dark }) {
  const warmT = textSafe(warm, dark)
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
    }, { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} style={{ display: "grid", gap: "0.6rem", margin: "1.3rem 0 1.2rem",
      gridTemplateColumns: "repeat(auto-fit,minmax(min(210px,100%),1fr))" }}>
      {STORY.map((line, i) => (
        <motion.div key={line}
          initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.45, delay: i * 0.1 }}
          style={{ border: `1px dashed ${bdr}`, borderRadius: 14,
            padding: "0.85rem 1rem 0.9rem",
            background: dark ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.5)" }}>
          <div style={{ ...MONO, fontSize: "0.68rem", letterSpacing: "0.16em",
            textTransform: "uppercase", color: ink2, opacity: 0.7, marginBottom: "0.4rem" }}>
            they told you
          </div>
          {/* Three ways to cross a sentence out, two of them wrong.

              A rule laid over the paragraph strikes through the GAP between
              lines as soon as a claim wraps onto two, so it has to be the
              text's own line-through, which breaks where the text breaks.
              But line-through sits at the font's strikeout height, which in
              Fraunces is the middle of the x-height, and measured at 2.5px
              over full-strength ink it took the claim off the page: the
              reader could not read the thing being denied, and a denial
              landing on nothing is not an argument.

              So the rule is drawn on an INVISIBLE copy of the same text
              underneath, and the readable copy sits on top of it. The line
              still breaks exactly where the words break, and the letters
              now interrupt it instead of the other way round, which is what
              a sentence crossed out by hand actually looks like. */}
          <div style={{ position: "relative" }}>
            <div aria-hidden="true"
              style={{ position: "absolute", inset: 0, fontFamily: SERIF,
                fontSize: "1.1rem", fontWeight: 600, lineHeight: 1.4,
                color: "transparent", textDecoration: "line-through",
                textDecorationColor: warmT, WebkitTextDecorationColor: warmT,
                textDecorationThickness: "2.2px",
                clipPath: on ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
                transition: `clip-path 0.55s ease-in-out ${0.45 + i * 0.26}s` }}>
              {line}
            </div>
            <div style={{ position: "relative", fontFamily: SERIF, fontSize: "1.1rem",
              fontWeight: 600, color: ink2, lineHeight: 1.4 }}>
              {line}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  )
}

// ── how far in, rather than a way out ────────────────────────────
// This page is shown once, to a visitor who has not yet been told what the
// project is, and it never comes back. A skip in the corner therefore costs
// the only reading of the argument there will ever be, and it was taken out
// for that reason, here and in the floating pill App.jsx puts on every
// screen.
//
// What a reader wants from the corner of a long page is not a door out of it
// but an end in sight, so the corner carries the distance instead. The figure
// is measured, not decorative: 620 words at a reading pace of roughly two
// hundred a minute.
function HowFar({ ink2, bdr, warm }) {
  const [p, setP] = useState(0)
  useEffect(() => {
    const read = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight
      setP(h > 0 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0)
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
    <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
      <div style={{ ...MONO, fontSize: "0.7rem", letterSpacing: "0.14em",
        textTransform: "uppercase", color: ink2, opacity: 0.8, whiteSpace: "nowrap" }}>
        a three minute read
      </div>
      <div aria-hidden="true" style={{ width: 64, height: 4, borderRadius: 3,
        background: bdr, overflow: "hidden", flexShrink: 0 }}>
        {/* A floor on the fill, so the track reads as a thing that will
            fill rather than as a grey dash somebody forgot to remove. */}
        <div style={{ width: `${Math.max(0.07, p) * 100}%`, height: "100%", background: warm,
          borderRadius: 3, transition: "width 0.12s linear" }} />
      </div>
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
      <div style={{ maxWidth: 780, margin: "0 auto" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
          marginBottom: "clamp(1.3rem, 4vh, 2.2rem)" }}>
          {/* The wordmark: the mark and the name, in the same two colours
              the home page uses. It deliberately arrives before the reader
              knows what it means, and the reveal at the foot of this page
              does not announce the name, it explains the one already on
              screen. */}
          <div style={{ fontFamily: SERIF, fontSize: "1.9rem", fontWeight: 600, lineHeight: 1,
            display: "flex", alignItems: "baseline", gap: "0.18em" }}>
            <span style={{ color: sageT }}>Kaus</span>
            <KausMark color={warmT} size={0.44} style={{ transform: "translateY(-0.3em)" }} />
          </div>
          <HowFar ink2={ink2} bdr={bdr} warm={warmT} />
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
            <motion.div {...rise(0)} style={{ ...MONO, fontSize: "0.82rem",
              letterSpacing: "0.2em", textTransform: "uppercase", color: sandT,
              fontWeight: 700, marginBottom: "0.9rem" }}>
              First time here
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
              question</strong>, and nothing of the first survives in the last. The eye went
              the same way, from a lens Galileo could hold to a mirror six and a half metres
              across.
            </motion.p>

            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.42 }}>
              <Replaced ink={ink} ink2={ink2} bdr={bdr} warm={warm} sage={sage}
                sand={sand} dark={dark} />
            </motion.div>

            <motion.div {...rise(0.58, 10)} style={quote}>
              <p style={Q}>
                <span style={{ fontStyle: "normal", fontWeight: 700 }}>a² + b² = c²</span>{" "}
                was pressed into wet clay 3,800 years ago and it is still exactly true.{" "}
                <span style={{ color: warmT, fontWeight: 700, fontStyle: "normal" }}>
                  English from a thousand years ago has to be translated. That does not.
                </span>
              </p>
            </motion.div>
          </div>
        </div>

        {/* ── 2. so why ──────────────────────────────────────────────────── */}
        <motion.h2 {...seen()} style={H2}>
          So why does almost nobody<br />
          <span style={{ color: sageT, fontStyle: "italic" }}>feel they own it?</span>
        </motion.h2>

        <motion.p {...seen(0.08, -8)} style={P}>
          Because at some point, all of us were handed the same story.
        </motion.p>

        <TheStory ink={ink} ink2={ink2} bdr={bdr} warm={warm} dark={dark} />

        <motion.p {...seen(0, 8)} style={{ ...P, marginBottom: "2.2rem" }}>
          <strong style={{ color: warmT, fontWeight: 700 }}>Not one of the three is
          true</strong>, and the story is expensive. It leaves nearly everybody quietly
          certain they were not built for this, and almost nobody ever goes back to check.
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

        <motion.p {...seen(0, 8)} style={{ ...P, marginBottom: "2.2rem" }}>
          Three unrelated things, one notation, and it was invented for none of them. You use
          it yourself all day, in the shopping and the bills and how long before you leave for
          the train.{" "}
          <strong style={{ color: warmT, fontWeight: 700 }}>Everyone is a mathematician.</strong>{" "}
          Most of us were simply never told.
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
          That is the whole of what Kaus does differently. Not the formula first, then an
          exercise built so the formula drops straight in.{" "}
          <strong style={B}>The reasoning first, worked out by you</strong>, until the
          formula falls out of it in your hands.
        </motion.p>

        <motion.p {...seen(0.06, 8)} style={{ ...P, marginBottom: "1.6rem" }}>
          If being told were as good as finding out, none of us would ever travel anywhere
          again. Every photograph of every city is already online, in better light than you
          will get. <strong style={{ color: sageT, fontWeight: 700 }}>We go anyway.</strong>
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
          Every wrong answer you have ever given had a reason. Not a mood and not a bad
          day: <strong style={B}>a reason, with a shape</strong>, that you used on purpose
          and would use again.
        </motion.p>

        <motion.div {...seen(0.16)} style={{ ...quote, padding: "1.6rem 1.5rem 1.5rem 1.6rem" }}>
          <div style={{ fontFamily: SERIF, fontWeight: 600, letterSpacing: "-0.035em",
            fontSize: "clamp(3rem, 12vw, 4.6rem)", lineHeight: 1, color: ink,
            display: "flex", alignItems: "baseline", gap: "0.18em", marginBottom: "1.1rem" }}>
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
                     gap: "0.55rem 0.7rem", marginBottom: "1.1rem" }}>
            {[["causa", "the reason", ink],
              ["caus\u2011", "the stem", warmT],
              ["Kaus", "the name", sageT]].map(([word, label, col], i, all) => (
              // Trailing arrow, not leading: see the same figure in Home.jsx.
              // A wrapped row must never open with a dangling glyph.
              <div key={word} style={{ display: "flex", alignItems: "flex-start",
                                       gap: "0.55rem" }}>
                <div>
                  <div style={{ ...MONO, fontSize: "clamp(1rem,3.2vw,1.12rem)", fontWeight: 700,
                                color: col, letterSpacing: "0.01em", lineHeight: 1.4 }}>
                    {word}
                  </div>
                  <div style={{ ...MONO, fontSize: "0.72rem", letterSpacing: "0.1em",
                                textTransform: "uppercase", color: ink2, opacity: 0.75,
                                marginTop: "0.1rem", whiteSpace: "nowrap" }}>
                    {label}
                  </div>
                </div>
                {i < all.length - 1 && (
                  <span aria-hidden="true" style={{ ...MONO, fontSize: "1rem", color: ink2,
                    opacity: 0.55, lineHeight: 1.6, paddingTop: "0.1rem" }}>&rarr;</span>
                )}
              </div>
            ))}
          </div>

          <p style={{ ...P, marginBottom: "0.9rem" }}>
            Latin's <em>c</em> was always a <em>k</em>. It softened centuries later only in
            front of an <em>e</em> or an <em>i</em>, and this word has neither: Italian still
            says <em>causa</em>, English still says <em>cause</em>.{" "}
            <strong style={B}>Kaus is that word with its ending taken off, written the way it
            has always been said.</strong>
          </p>
          <p style={{ ...P, marginBottom: 0 }}>
            And <em>causa</em> never meant only the reason. In a Roman court it was the
            case itself: the claim, the evidence, the thing somebody had to prove. Both
            senses are in use here.{" "}
            <strong style={{ color: sageT, fontWeight: 700 }}>It names the reason, and it
            keeps the case.</strong>
          </p>
        </motion.div>

        <motion.p {...seen(0.22, 8)} style={{ ...P, marginBottom: "1.6rem" }}>
          So this one does not grade the result.{" "}
          <strong style={{ color: sageT, fontWeight: 700 }}>It goes and gets the cause.</strong>
        </motion.p>

        <motion.div {...seen(0.28)}>
          <motion.button whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: 0.97 }}
            onClick={go}
            style={{ background: warm, border: "none", borderRadius: 15,
              padding: "1.05rem 2.3rem", color: "#fff", fontFamily: SERIF,
              fontSize: "1.25rem", fontWeight: 700, cursor: "pointer",
              boxShadow: `0 10px 28px ${warm}4d` }}>
            Come in →
          </motion.button>
          <div style={{ ...MONO, fontSize: "0.85rem", color: ink2, marginTop: "1rem",
            letterSpacing: "0.05em" }}>
            22 chapters, and not one of them opens with a formula.
          </div>
        </motion.div>
      </div>
    </div>
    </MotionConfig>
  )
}
