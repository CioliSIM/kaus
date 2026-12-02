import { useState, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Coach, { piSpeak } from "./Coach"
import KausMark from "./KausMark"

// ── THE FRONT DOOR, FOR SOMEBODY WHO HAS NEVER BEEN HERE ─────────────────
//
// Simone, after using the site on his own phone: "è inutilizzabile da
// telefono, non si capisce niente", and then exactly what to do about it,
// which is worth keeping in his words because it is the whole brief:
// a short intro that explains the idea with small pictures, then the reader
// is drawn in and the questions start; Pi does not talk the moment you
// arrive, he introduces himself with a message; and the model is Brilliant,
// not for what it says but for how it presents itself and how it brings
// somebody in.
//
// What the home page was doing to a stranger on a phone: two and a half
// screens of manifesto, in a 268px column, before a single thing to press.
// The argument in it is good, which is why it is still there, two taps away
// and whole. It is simply not what a person who has just arrived can use.
//
// So the front door is four cards. One idea each, a drawn figure, at most
// forty-five words, and one obvious thing to press. Nothing scrolls. A
// reader who wants none of it presses Skip and is on the home page, which
// is the page this used to be.
//
// On a desktop it is the same four cards in a 460px column in the middle of
// the paper, because the problem it solves is not a phone problem: "non si
// capisce niente" is about the first thirty seconds, and those are the same
// thirty seconds on a laptop.

const SEEN_KEY = "kaus_intro_v1"

export function introSeen() {
  try { return localStorage.getItem(SEEN_KEY) === "1" } catch { return false }
}
export function markIntroSeen() {
  try { localStorage.setItem(SEEN_KEY, "1") } catch {}
}

const SERIF = "'Fraunces',serif"
const MONO = "'DM Mono',monospace"

const PAL = {
  ink: "#1a1814", ink2: "#4a4540", paper: "#faf7f0", card: "#ffffff",
  bdr: "#ddd5c8", warm: "#c8602a", sage: "#2d5a4e", sand: "#a8893e",
}

// ── THE FIGURES ──────────────────────────────────────────────────────────
// Drawn here, in the app's own palette, rather than fetched: a picture that
// has to arrive over a phone connection before the first screen makes sense
// is a picture that makes the first screen worse. Each one says the single
// thing its card says, and none of them is decoration.

// What working the mathematics looks like: a curve, two crossings, and a
// hand on it. The finger is the whole point: this is a thing you move.
function FigWork() {
  return (
    <svg viewBox="0 0 220 130" width="100%" height="100%" role="img"
         aria-label="A parabola being dragged until it crosses the axis in two places">
      <line x1="16" y1="100" x2="204" y2="100" stroke={PAL.bdr} strokeWidth="2" />
      <line x1="110" y1="16" x2="110" y2="116" stroke={PAL.bdr} strokeWidth="2" />
      {/* THE CURVE HAS TO ACTUALLY CROSS THE AXIS, and the first one did
          not. With the control point at y=150 the vertex of this quadratic
          lands at y=88, which on an axis drawn at y=100 is above it: the
          parabola never met the line, and two green dots sat on that line
          claiming to be its roots. On the front door of a mathematics site,
          to the exact people it is for, that is the first thing anybody
          would see.
          Worked out instead of guessed. For a quadratic Bézier from (40,26)
          to (180,26) with control (110,c), the vertex is at 13 + c/2, so
          c=198 puts it at y=112, twelve pixels below the axis. The same
          curve meets y=100 at t = 0.313 and 0.687, which are x = 84 and
          x = 136, and that is where the roots are drawn. */}
      <motion.path d="M40 26 Q110 198 180 26" fill="none" stroke={PAL.warm} strokeWidth="3.4"
        strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: "easeOut" }} />
      <circle cx="84" cy="100" r="6" fill={PAL.sage} />
      <circle cx="136" cy="100" r="6" fill={PAL.sage} />
      <motion.g initial={{ x: 0 }} animate={{ x: [0, 10, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
        <circle cx="180" cy="26" r="9" fill={PAL.warm} opacity="0.22" />
        <circle cx="180" cy="26" r="4.5" fill={PAL.warm} />
      </motion.g>
    </svg>
  )
}

// What happens to a wrong answer here: it is not crossed out, it is read
// back as the sentence that made it look right.
function FigNamed() {
  return (
    <svg viewBox="0 0 220 130" width="100%" height="100%" role="img"
         aria-label="A wrong answer, and under it the thought that produced it, named">
      {/* MEASURED, BECAUSE THE FIRST VERSION DID NOT FIT. At 14px in a mono
          face, "k² = 36, so k = 36" is about 151px of an svg 220 wide, and
          set from x=40 it ran past the card's right edge with the cross
          printed on top of its last digit. Centred at 12.5px it is 135 wide,
          which leaves the cross a column of its own inside the box. */}
      <rect x="18" y="12" width="184" height="34" rx="9" fill={PAL.card} stroke={PAL.bdr} strokeWidth="1.6" />
      <text x="96" y="34" textAnchor="middle" fontFamily="'DM Mono',monospace" fontSize="12.5"
            fill={PAL.ink2}>k² = 36, so k = 36</text>
      <g stroke={PAL.warm} strokeWidth="2.6" strokeLinecap="round">
        <line x1="176" y1="22" x2="190" y2="36" />
        <line x1="190" y1="22" x2="176" y2="36" />
      </g>
      <motion.path d="M110 52 L110 74" stroke={PAL.sage} strokeWidth="2.4" strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.3, duration: 0.5 }} />
      <path d="M104 68 L110 76 L116 68" fill="none" stroke={PAL.sage} strokeWidth="2.4"
            strokeLinecap="round" strokeLinejoin="round" />
      <rect x="14" y="82" width="192" height="38" rx="11" fill="#eef3ef" stroke={PAL.sage} strokeWidth="1.6" />
      {/* 22 characters at 10.5px mono with 1.4 of tracking is 169px wide, set
          from x=28 inside a box that ends at 206: it reached the border and
          read as an overflow. At 9.6px with 1.1 it is 150, which leaves the
          label a margin of its own on both sides. */}
      <text x="26" y="99" fontFamily="'DM Mono',monospace" fontSize="9.6" fill={PAL.sage}
            letterSpacing="1.1">WHAT YOU WERE GOING ON</text>
      <text x="26" y="113" fontFamily="'Fraunces',serif" fontSize="12" fill={PAL.ink}>
        a square root answers once
      </text>
    </svg>
  )
}

// The thesis, as a picture: every hurdle cleared is the step you clear the
// next one from. It is the drawing the home page opens with, in miniature.
function FigTrack() {
  const bars = [[42, 86], [92, 72], [142, 58], [190, 44]]
  return (
    <svg viewBox="0 0 220 130" width="100%" height="100%" role="img"
         aria-label="Hurdles of rising height, and a finish flag">
      <line x1="14" y1="112" x2="206" y2="112" stroke={PAL.bdr} strokeWidth="2.5" />
      {bars.map(([x, top], i) => (
        <motion.g key={x} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 * i, duration: 0.4 }}>
          <line x1={x} y1={top} x2={x} y2="112" stroke={PAL.sand} strokeWidth="3" strokeLinecap="round" />
          <line x1={x - 14} y1={top} x2={x + 14} y2={top} stroke={PAL.warm} strokeWidth="3.4" strokeLinecap="round" />
        </motion.g>
      ))}
      <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
        <line x1="206" y1="30" x2="206" y2="112" stroke={PAL.sage} strokeWidth="2.6" />
        <path d="M206 30 L178 38 L206 48 Z" fill={PAL.sage} />
      </motion.g>
    </svg>
  )
}

// ── THE CARDS ────────────────────────────────────────────────────────────
// Each one is a figure, an eyebrow, a line that could be said out loud, and
// a body of two sentences at most. Counted: 23, 41, 38 and 31 words. The
// manifesto on the home page is 170 and it has earned the right to be,
// three taps further in.
const CARDS = [
  {
    kind: "pi",
    eyebrow: "Who is in here",
    title: "I am Pi, and I live in here.",
    body: "My job is the awkward question, about ten seconds after you think you have got it.",
    cta: "Go on",
  },
  {
    kind: "work",
    eyebrow: "What this is",
    title: "You work the mathematics. You do not read it.",
    body: "Twenty-two chapters. In each one you drag the thing, pick the answer and get told what you did, and the formula turns up after the problem it was invented for.",
    cta: "And when I am wrong?",
  },
  {
    // THE ONE CARD THAT IS NOT A SLIDE.
    // Simone, after using the site: the thing Kaus does that nothing else
    // does, finding the belief under a mistake and taking the reasoning
    // apart, is buried so deep that a reader gives up before reaching it,
    // and his own idea for the fix is the right one: open with it. So this
    // card is not a picture of the mechanism, it is the mechanism, run
    // once, on one line of algebra, in about fifteen seconds.
    kind: "taste",
    eyebrow: "Try one",
    title: "Answer this, and watch what I do with it.",
    body: "Nobody is marking anything. I am going to read the answer back to you.",
    cta: "Go on",
  },
  {
    kind: "track",
    eyebrow: "What it costs",
    title: "Nothing, and there is no account.",
    // NO STOPWATCH. "Twenty seconds" stood here and "3 taps, under a minute"
    // stood on the first question. Simone, on both: non mi piace che
    // specifichi il tempo. A promise about the clock turns three questions
    // about the reader into a task to be got through, and it is the one
    // claim on this card that is about us rather than about them.
    body: "Three questions, and I will tell you which chapter to open first.",
    cta: "Answer the three questions",
    alt: "Just show me the chapters",
  },
]

function Figure({ kind, piSize }) {
  if (kind === "pi") {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%" }}>
        {/* autoSpeak off, and that is the point of this screen: Pi arrives
            in writing. A browser will not play audio in a tab nobody has
            touched yet, so a Pi who talks on arrival is a Pi whose first
            two sentences are never heard, which is exactly what Simone
            reported. He says hello here, and his voice starts the moment
            the reader presses something. */}
        <Coach mood="idle" size={piSize} showBubble={false} autoSpeak={false} dark={false} />
      </div>
    )
  }
  const F = kind === "work" ? FigWork : kind === "named" ? FigNamed : FigTrack
  return <div style={{ height: "100%", display: "flex", alignItems: "center" }}><F /></div>
}

// ── THE TASTE: ONE BELIEF, TAKEN APART, ON THE WAY IN ───────────────────
// This is the only card a reader does something on, and it exists because
// of the thing Simone said about the site's own best idea: the reader never
// reaches it. The belief layer, 369 named thoughts behind 542 wrong
// answers, sits behind a chapter, a slide run and a practice session, and a
// stranger on a phone gives up long before any of it.
//
// So it is run once, here, on the shortest line of algebra that carries a
// real belief: k squared is 36. Nearly everybody answers 6. 6 is not wrong,
// it is incomplete, and the reason it feels complete is a sentence a reader
// has never heard said out loud: a square root answers once. That sentence
// is the product. Fifteen seconds, two taps, and the reader has met it.
//
// Three rules held here, all three learned the hard way elsewhere in this
// app. Nothing is marked: there is no red, no score, no "incorrect". The
// right answer gets the same reveal as the wrong one, because the belief is
// interesting either way and a reader who got it right is owed the same
// show. And it unfolds at reading pace, a third of a second between rows,
// because Simone is right that a thing which appears all at once is a thing
// nobody reads.
const TASTE = {
  expr: "k\u00b2 = 36",
  ask: "so k =",
  one: "6",
  both: "6 or \u22126",
  belief: "a square root answers once",
  rows: [
    { mark: "\u2713", col: PAL.sage,
      line: "6 \u00d7 6 = 36",
      gloss: "true, and nobody gets this part wrong" },
    { mark: "\u2717", col: PAL.warm,
      line: "so k = 6",
      gloss: "the whole mistake is the word \u201cso\u201d" },
    { mark: "\u2234", col: PAL.sand,
      line: "(\u22126) \u00d7 (\u22126) = 36",
      gloss: "squaring threw the sign away, and the answer kept the loss" },
  ],
}

function TasteRow({ row, delay }) {
  return (
    <motion.div initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.32, ease: "easeOut" }}
      style={{ display: "flex", gap: "0.65rem", alignItems: "flex-start" }}>
      <span aria-hidden="true" style={{ flexShrink: 0, width: 20, textAlign: "center",
        fontFamily: MONO, fontSize: "1rem", fontWeight: 800, color: row.col,
        lineHeight: 1.35 }}>{row.mark}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontFamily: MONO,
          fontSize: "max(13px, 0.95rem)", color: PAL.ink, lineHeight: 1.35 }}>
          {row.line}
        </span>
        <span style={{ display: "block", fontSize: "max(12.4px, 0.84rem)",
          color: PAL.ink2, lineHeight: 1.45, marginTop: "0.1rem" }}>
          {row.gloss}
        </span>
      </span>
    </motion.div>
  )
}

function BeliefTaste({ picked, onPick }) {
  const answered = picked != null
  // PI'S FIRST WORDS OUT LOUD, AND THE RIGHT ONES.
  // Nothing is spoken on the way in until the reader has pressed something,
  // because a browser will not play audio into a tab nobody has touched and
  // a Pi whose opening line is never heard is worse than a silent one. By
  // this card they have pressed twice, so the channel is open, and the
  // sentence worth spending it on is the belief itself: it is the thing the
  // whole site is built to find, and hearing it named is different from
  // reading it. Two parts, so each is looked up on its own: the connector is
  // already recorded, the belief goes in voice-extra.json for the next run
  // of say.py. Until then the one-voice rule holds it silent for its reading
  // time rather than handing it to the browser engine, which is the right
  // failure.
  useEffect(() => {
    if (!answered) return
    const parts = picked === "both"
      ? ["Right. What catches nearly everybody is this.", TASTE.belief]
      : ["What you were going on was this.", TASTE.belief]
    const t = setTimeout(() => {
      parts.forEach((part, n) => {
        piSpeak(part, n === 0 ? "thinking" : "idle", undefined, n === 0).catch(() => {})
      })
    }, 420)
    return () => clearTimeout(t)
  }, [answered, picked])
  const whole = picked === "both"
  const choice = picked === "both" ? TASTE.both : TASTE.one
  return (
    <div className="taste-card" style={{ borderRadius: 16, background: PAL.card,
      border: `1.5px solid ${PAL.bdr}`,
      padding: picked == null ? "1.4rem 1rem 1.5rem" : "0.95rem 1rem 1.15rem" }}>

      {!answered && (
        <>
          <div style={{ fontFamily: MONO, fontSize: "clamp(1.45rem, 6.6vw, 1.9rem)",
            color: PAL.ink, textAlign: "center", lineHeight: 1.2 }}>
            {TASTE.expr}
          </div>
          {/* NOT UPPERCASED. Every other small mono line in this app is a
              label and wears capitals; this one is algebra, and "SO K =" is
              a variable shouted at a reader who is about to be asked what it
              equals. */}
          <div style={{ fontFamily: MONO, fontSize: "max(13px, 1rem)",
            letterSpacing: "0.04em", color: PAL.ink2,
            textAlign: "center", margin: "0.55rem 0 1rem" }}>
            {TASTE.ask}
          </div>
          <div style={{ display: "flex", gap: "0.6rem" }}>
            {[["one", TASTE.one], ["both", TASTE.both]].map(([id, label]) => (
              <motion.button key={id} whileTap={{ scale: 0.97 }} onClick={() => onPick(id)}
                style={{ flex: "1 1 0", minHeight: 64, cursor: "pointer",
                  borderRadius: 14, border: `1.5px solid ${PAL.bdr}`,
                  background: PAL.paper, color: PAL.ink,
                  fontFamily: MONO, fontSize: "max(14px, 1.1rem)", fontWeight: 700 }}>
                {label}
              </motion.button>
            ))}
          </div>
        </>
      )}

      {answered && (
        <>
          {/* The question collapses to one line the moment it is answered:
              the reader knows what they pressed, and the room is needed for
              what comes of it. */}
          {/* The reveal replaces a question with an answer and a reader who
              cannot see it has no way of knowing that happened. */}
          <div role="status" aria-live="polite"
            style={{ display: "flex", alignItems: "baseline", gap: "0.5rem",
            flexWrap: "wrap", fontFamily: MONO, fontSize: "max(13px, 0.98rem)",
            color: PAL.ink2 }}>
            <span>{TASTE.expr},</span>
            <span style={{ color: PAL.ink }}>you said k = {choice}</span>
          </div>

          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.35 }}
            style={{ marginTop: "0.85rem", paddingTop: "0.85rem",
              borderTop: `1px solid ${PAL.bdr}` }}>
            <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)",
              letterSpacing: "0.14em", textTransform: "uppercase", color: PAL.sage,
              fontWeight: 700, marginBottom: "0.3rem" }}>
              {whole ? "What catches nearly everybody" : "What you were going on"}
            </div>
            <div style={{ fontFamily: SERIF, fontSize: "clamp(1.18rem, 5vw, 1.4rem)",
              fontWeight: 700, color: PAL.ink, lineHeight: 1.25,
              letterSpacing: "-0.015em" }}>
              {TASTE.belief}
            </div>
          </motion.div>

          <div className="taste-rows" style={{ marginTop: "0.95rem", display: "flex",
            flexDirection: "column", gap: "0.6rem" }}>
            {TASTE.rows.map((row, n) => (
              <TasteRow key={row.line} delay={0.6 + n * 0.34}
                row={whole && n === 1
                  ? { ...row, mark: "\u25cb", col: PAL.sand,
                      line: "most people stop at k = 6",
                      gloss: "you did not, and that is the whole difference" }
                  : row} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export default function Intro({ onQuestions, onSkip, onChapters }) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState(null)
  const c = CARDS[i]
  const last = i === CARDS.length - 1
  const soft = c.kind === "taste" && picked == null

  // Pi is drawn at a size, not at a percentage, so on a short phone a figure
  // sized for a tall one hangs out of its band. Coach renders about 2.2 times
  // the number it is given, the band is 34vh, and this is that arithmetic:
  // the full 148 on a tall screen, smaller in step under it, and never below
  // a size at which the whistle stops being a whistle.
  const [piSize] = useState(() => {
    try {
      const band = Math.max(140, Math.min(380, window.innerHeight * 0.4))
      return Math.round(Math.max(80, Math.min(168, band / 2.2)))
    } catch { return 118 }
  })

  // The hardware back button, and the browser's own back arrow, should step
  // back through the cards rather than leave the site. One history entry per
  // card, pushed as it opens.
  useEffect(() => {
    const onPop = () => setI(n => (n > 0 ? n - 1 : 0))
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  const go = () => {
    if (last) return
    try { window.history.pushState({ intro: i + 1 }, "") } catch {}
    setI(i + 1)
  }
  const done = where => { markIntroSeen(); where() }

  return (
    <div style={{
      minHeight: "100svh", background: PAL.paper, color: PAL.ink,
      display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center",
      padding: "1.1rem 1rem 1.4rem",
    }}>
      {/* ── the panel ───────────────────────────────────────────────────
          On a phone this is the screen, and it fills it. On a laptop it
          stops growing: index.css holds it to 680px tall above 900px wide,
          because a card built for a thumb, stretched to the full height of
          a 27-inch monitor, puts five hundred pixels of paper between the
          picture and the sentence that explains it. Centred instead, it
          reads as a panel somebody laid on the desk. */}
      <div className="intro-stack" style={{ width: "100%", maxWidth: 460, flex: 1,
                                            display: "flex", flexDirection: "column",
                                            minHeight: 0 }}>
      {/* ── whose door this is, and the way out ─────────────────────────
          THE NAME WAS MISSING. Four screens of a stranger's first thirty
          seconds opened with "I am Pi, and I live in here", and nothing on
          any of them said what "here" was: a reader who arrives from a
          search result or a link had no way to learn the name of the place
          until they had pressed through to the home page. It is set here
          the way the home page sets it, the sage word and the therefore
          mark, so the two front doors are recognisably the same building.
          Skip is quiet but always there, because a door you cannot refuse
          is not a door. The dots moved down to sit with the button: that
          is where the thumb is, and "how long is this" is a question a
          reader asks of the thing they are about to press. */}
      <div style={{ width: "100%", maxWidth: 460, display: "flex", alignItems: "center",
                    justifyContent: "space-between", gap: "1rem" }}>
        <span style={{ fontFamily: SERIF, fontSize: "1.3rem", fontWeight: 600,
                       color: PAL.sage, letterSpacing: "-0.02em", lineHeight: 1,
                       display: "flex", alignItems: "baseline", gap: "0.17em" }}>
          Kaus
          <KausMark color={PAL.warm} size={0.44} style={{ transform: "translateY(-0.3em)" }} />
        </span>
        <button onClick={() => done(onSkip)}
          style={{ background: "none", border: "none", cursor: "pointer", color: PAL.ink2,
                   fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)", letterSpacing: "0.1em",
                   textTransform: "uppercase", padding: "0.6rem 0.2rem 0.6rem 0.8rem", minHeight: 44 }}>
          {/* "Skip intro", not "Skip": the live card has its own "Skip this
              one" at the foot, and two buttons both reading Skip, one
              meaning this card and one meaning all of them, is a guess the
              reader should not have to make. */}
          Skip intro
        </button>
      </div>

      <div style={{ width: "100%", maxWidth: 460, flex: 1, display: "flex",
                    flexDirection: "column", gap: "0.2rem", minHeight: 0 }}>
        <AnimatePresence mode="wait">
          <motion.div key={i}
            initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            style={{ display: "flex", flexDirection: "column", gap: "0.1rem", flex: 1, minHeight: 0 }}>

            {/* The figure gets a fixed slice of the screen rather than a
                fixed height in pixels: on a 667px phone a 220px picture is
                a third of everything there is, and on a tall one it looks
                lost. 30vh, floored and capped so it never does either. */}
            {/* THE BLOCK WAS FLOATING. With the whole card centred in what was
                left of the screen, a 390x844 phone put 138px of nothing above
                the picture and 138px more between the last line and the
                button, and the card read as adrift rather than composed. The
                figure takes that slack instead: it is given the band between
                the masthead and the words, and centres itself inside it, so
                the words always sit just above the thing you press and the
                picture always sits about a third of the way down. Floored so
                it is never a stamp, capped so a tall screen does not turn it
                into a poster. The height is deliberately a definite one and
                not a flex-grow: a figure drawn at height 100% inside a box
                whose own height is grown rather than stated resolves to its
                content height in Chrome, which is how Pi ended up sitting at
                the top of a 557px band with 300px of nothing under him. The
                slack goes to the spacer below instead, where it belongs. */}
            {c.kind !== "taste" && (
              // 40vh, not 34: on a 390x844 phone 34 left 250px of empty
              // paper between the picture and the words. The picture takes
              // most of it now and the words still sit by the button.
              <div style={{ height: "clamp(140px, 40vh, 380px)" }}>
                <Figure kind={c.kind} piSize={piSize} />
              </div>
            )}

            {/* THE LIVE CARD READS THE OTHER WAY ROUND. Three cards show a
                picture and then say something about it, so the words sit at
                the bottom by the button. This one asks for a tap and then
                answers it, so the words that set it up go first and the
                thing the reader is working on takes the room under them.
                Same furniture, reversed, because the order of reading is
                reversed. */}
            {c.kind === "taste" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.1rem",
                            flex: 1, justifyContent: "center", minHeight: 0 }}>
                <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)",
                              letterSpacing: "0.16em", textTransform: "uppercase",
                              color: PAL.warm, fontWeight: 800, marginBottom: "0.5rem" }}>
                  {c.eyebrow}
                </div>
                <h1 style={{ margin: "0 0 0.55rem", fontFamily: SERIF,
                             fontSize: "clamp(1.42rem, 6vw, 1.95rem)", fontWeight: 700,
                             lineHeight: 1.16, letterSpacing: "-0.022em",
                             textWrap: "balance" }}>
                  {picked == null ? c.title : "That is the whole idea of this place."}
                </h1>
                <p style={{ margin: "0 0 1rem", fontSize: "max(13px, 0.98rem)",
                            lineHeight: 1.55, color: PAL.ink2 }}>
                  {picked == null
                    ? c.body
                    : "Every wrong option in here is one of these, named, and then trained until it is not yours any more."}
                </p>
                <BeliefTaste picked={picked} onPick={setPicked} />
              </div>
            )}

            {/* The air of the card, all of it in one place: under the picture
                and above the words, so that the words and the button they
                lead to read as a single block at the bottom of the screen
                where the thumb already is. On a short phone it collapses to
                a single line of breathing room and nothing scrolls: the two
                fixed margins here and under the dots are the ones index.css
                halves under 700px tall, which is what stopped the last card,
                the only one with two buttons, scrolling on a 640px phone. */}
            {c.kind !== "taste" && (
              <div className="intro-air" style={{ flex: "1 1 auto", minHeight: "1.2rem" }}
                   aria-hidden="true" />
            )}

            {c.kind !== "taste" && (
              <>
                <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)", letterSpacing: "0.16em",
                              textTransform: "uppercase", color: PAL.warm, fontWeight: 800,
                              marginBottom: "0.55rem" }}>
                  {c.eyebrow}
                </div>
                <h1 style={{ margin: "0 0 0.7rem", fontFamily: SERIF,
                             fontSize: "clamp(1.62rem, 7vw, 2.25rem)", fontWeight: 700,
                             lineHeight: 1.14, letterSpacing: "-0.022em", textWrap: "balance" }}>
                  {c.title}
                </h1>
                <p style={{ margin: 0, fontSize: "clamp(1.04rem, 3.9vw, 1.16rem)", lineHeight: 1.6,
                            color: PAL.ink2 }}>
                  {c.body}
                </p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* ── the one thing to press ──────────────────────────────────────
          Full width, 56 tall, at the bottom of the screen where a thumb
          already is. On the last card there are two, and the quiet one is
          a real door rather than a dismissal: somebody who would rather
          choose their own chapter is not a reader to be argued with. */}
      <div style={{ width: "100%", maxWidth: 460, display: "flex", flexDirection: "column",
                    gap: "0.6rem" }}>
        <div className="intro-dots" style={{ display: "flex", gap: "0.42rem", justifyContent: "center",
                      marginTop: "1.7rem", marginBottom: "0.55rem" }}>
          {CARDS.map((_, n) => (
            <span key={n} aria-hidden="true" style={{
              width: n === i ? 22 : 8, height: 8, borderRadius: 999,
              background: n === i ? PAL.warm : n < i ? PAL.sage : PAL.bdr,
              transition: "width 0.25s, background 0.25s",
            }} />
          ))}
        </div>
        {/* TWO LOUD THINGS ON ONE SCREEN IS ONE TOO MANY. On the live card
            the question is the thing to press, so until it has been answered
            this button steps back to an outline and lets it be. It is never
            disabled: a reader who does not want to answer a question on the
            way in is entitled to walk past it, and a greyed-out button that
            refuses to move is a door you cannot refuse in the other
            direction. */}
        <motion.button whileTap={{ scale: 0.985 }}
          onClick={() => (last ? done(onQuestions) : go())}
          style={{ width: "100%", minHeight: 56, borderRadius: 15,
                   border: soft ? `1.5px solid ${PAL.bdr}` : "none",
                   background: soft ? "transparent" : PAL.warm,
                   color: soft ? PAL.ink2 : "#fffdf8", cursor: "pointer",
                   fontFamily: SERIF, fontWeight: 700, fontSize: "clamp(1.02rem, 3.6vw, 1.1rem)",
                   letterSpacing: "-0.01em",
                   boxShadow: soft ? "none" : `0 6px 18px ${PAL.warm}38`,
                   transition: "background 0.25s, color 0.25s" }}>
          {soft ? "Skip this one" : <>{c.cta} <span aria-hidden="true">→</span></>}
        </motion.button>
        {last && (
          <button onClick={() => done(onChapters || onSkip)}
            style={{ width: "100%", minHeight: 52, borderRadius: 15, cursor: "pointer",
                     background: "transparent", color: PAL.ink,
                     border: `1.5px solid ${PAL.bdr}`,
                     fontFamily: SERIF, fontWeight: 700, fontSize: "1.02rem" }}>
            {c.alt}
          </button>
        )}
      </div>
      </div>
    </div>
  )
}
