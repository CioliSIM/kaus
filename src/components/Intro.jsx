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
// forty-five words, and one obvious thing to press. Nothing scrolls. There
// is no skip: Simone wants every new reader to pass through it, and it is a
// minute long.
//
// On a desktop the stage and the caption stand side by side, because the
// problem it solves is not a phone problem: "non si capisce niente" is about
// the first thirty seconds, and those are the same thirty seconds on a
// laptop.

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

// ── THE FOUR CARDS ──────────────────────────────────────────────────────────
// Simone, on the version before this one: the coach is nice and the idea of
// following Brilliant is right, but the graphics do not strike or interest
// anybody, and the text can be presented far better, in the colours and the
// drawings the rest of the project already uses. So each card is now a STAGE
// and a caption. The stage is a panel in the site's own gradients, warm into
// sand, sage, warm into sage, with the drawing set in white on it, the way
// the welcome card on the front page and the chapter cards in the catalogue
// draw their bands; the caption is the eyebrow, a title with its one key
// phrase in colour, and the body, which on the second card is three steps
// rather than a sentence that lists three things.
//
// AND THERE IS NO SKIP. Simone: the intro cannot be skipped, and the three
// questions cannot be walked past, "tanto ci vuole un minuto". The quiet
// door on the last card and the Skip in the corner are gone, and the live
// card has no "skip this one": its button appears once it has been answered.
const CARDS = [
  {
    kind: "pi", hue: PAL.warm,
    eyebrow: "Who is in here",
    title: ["I am ", { em: "Pi" }, ", and I live in here."],
    body: "My job is the awkward question, about ten seconds after you think you have got it.",
    cta: "Go on",
  },
  {
    kind: "work", hue: PAL.sage,
    eyebrow: "What this is",
    title: ["You ", { em: "work" }, " the mathematics. You do not read it."],
    steps: [
      ["Drag the thing", "and watch what changes"],
      ["Pick the answer", "and hear what you did"],
      ["Then the formula", "after the problem it was invented for"],
    ],
    cta: "And when I am wrong?",
  },
  {
    kind: "taste", hue: PAL.sand,
    eyebrow: "Try one",
    title: ["Answer this, and ", { em: "watch what I do" }, " with it."],
    body: "Nobody is marking anything. I am going to read the answer back to you.",
    cta: "Go on",
  },
  {
    kind: "track", hue: PAL.warm,
    eyebrow: "What it costs",
    title: ["Nothing, and there is ", { em: "no account" }, "."],
    body: "Three questions, and I will tell you which chapter to open first.",
    questions: [
      ["Where it stops", PAL.warm],
      ["What you want", PAL.sage],
      ["What for", PAL.sand],
    ],
    cta: "Answer the three questions",
  },
]

// The panel every stage stands on: the gradient, a soft light in one corner
// and a faint grid, so a drawing in white reads as drawn on something.
function Stage({ from, to, children, label }) {
  return (
    <div role="img" aria-label={label}
      style={{ position: "relative", alignSelf: "stretch", borderRadius: 26, overflow: "hidden",
               background: `linear-gradient(140deg, ${from} 0%, ${to} 100%)`,
               boxShadow: `0 18px 40px ${from}38, 0 2px 6px ${from}22` }}>
      <svg aria-hidden="true" width="100%" height="100%"
           style={{ position: "absolute", inset: 0, opacity: 0.13 }}>
        <defs>
          <pattern id={`g-${label.length}`} width="26" height="26" patternUnits="userSpaceOnUse">
            <path d="M26 0 H0 V26" fill="none" stroke="#fff" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#g-${label.length})`} />
      </svg>
      <div aria-hidden="true" style={{ position: "absolute", inset: 0,
        background: "radial-gradient(120% 80% at 15% 0%, rgba(255,255,255,0.28), rgba(255,255,255,0) 60%)" }} />
      <div style={{ position: "relative", height: "100%" }}>{children}</div>
    </div>
  )
}

// Pi on his own stage, with the four symbols of the hurdle track drifting
// round him: the same four that climb the staircase on the front page.
function FigPi({ piSize }) {
  const sym = [["√", "14%", "22%", 0], ["Σ", "80%", "18%", 0.6], ["π", "86%", "64%", 1.2], ["∞", "10%", "70%", 1.8]]
  return (
    <Stage from={PAL.warm} to={PAL.sand} label="Pi, the coach, with the four symbols of the course around him">
      {sym.map(([t, x, y, d]) => (
        <motion.span key={t} aria-hidden="true"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 0.85, y: [0, -8, 0] }}
          transition={{ opacity: { delay: d * 0.3, duration: 0.5 }, y: { delay: d, duration: 4, repeat: Infinity, ease: "easeInOut" } }}
          style={{ position: "absolute", left: x, top: y, transform: "translate(-50%,-50%)",
                   fontFamily: SERIF, fontWeight: 700, fontSize: "clamp(1.6rem, 6vw, 2.2rem)",
                   color: "rgba(255,255,255,0.85)", textShadow: "0 2px 10px rgba(0,0,0,0.12)" }}>
          {t}
        </motion.span>
      ))}
      <div style={{ position: "absolute", left: "50%", bottom: "9%", width: "46%", height: 18,
                    transform: "translateX(-50%)", borderRadius: "50%",
                    background: "rgba(60,30,10,0.22)", filter: "blur(4px)" }} />
      <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end",
                    height: "100%", paddingBottom: "8%", boxSizing: "border-box" }}>
        <Coach mood="idle" size={piSize} showBubble={false} autoSpeak={false} dark={false} />
      </div>
    </Stage>
  )
}

// A parabola being dragged until it meets the axis twice: the first thing
// the first chapter asks a reader to do, drawn in white on sage.
function FigWork() {
  return (
    <Stage from="#3d7262" to={PAL.sage} label="A parabola being dragged until it crosses the axis in two places">
      <svg viewBox="0 0 220 150" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <line x1="16" y1="104" x2="204" y2="104" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
        <line x1="110" y1="20" x2="110" y2="128" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeDasharray="4 5" />
        <motion.path d="M40 30 Q110 202 180 30" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: "easeOut" }} />
        <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.9, type: "spring", stiffness: 300 }}>
          <circle cx="84" cy="104" r="7" fill={PAL.warm} stroke="#fff" strokeWidth="2.5" />
          <circle cx="136" cy="104" r="7" fill={PAL.warm} stroke="#fff" strokeWidth="2.5" />
        </motion.g>
        <motion.g initial={{ x: 0 }} animate={{ x: [0, 10, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
          <circle cx="180" cy="30" r="12" fill="#fff" opacity="0.25" />
          <circle cx="180" cy="30" r="6" fill="#fff" />
          <path d="M192 44 l7 7 M199 44 v7 h-7" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        </motion.g>
      </svg>
    </Stage>
  )
}

// Rising hurdles to a flag, warm into sage: the same picture as the front
// page's Mind, in motion, so the last card and the first page are one place.
function FigTrack() {
  const bars = [[46, 96], [96, 80], [146, 64], [192, 48]]
  return (
    <Stage from={PAL.warm} to={PAL.sage} label="Hurdles of rising height, and a finish flag">
      <svg viewBox="0 0 230 150" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <line x1="14" y1="122" x2="214" y2="122" stroke="rgba(255,255,255,0.6)" strokeWidth="2.5" />
        {bars.map(([x, top], i) => (
          <motion.g key={x} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 * i, duration: 0.4 }}>
            <line x1={x} y1={top} x2={x} y2="122" stroke="rgba(255,255,255,0.7)" strokeWidth="3" strokeLinecap="round" />
            <line x1={x - 15} y1={top} x2={x + 15} y2={top} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
            <text x={x} y={top - 9} textAnchor="middle" fontFamily="Fraunces, Georgia, serif" fontSize="13"
                  fontWeight="700" fill="rgba(255,255,255,0.9)">{["√", "Σ", "π", "∞"][i]}</text>
          </motion.g>
        ))}
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
          <line x1="214" y1="26" x2="214" y2="122" stroke="#fff" strokeWidth="2.6" />
          <path d="M214 26 L186 34 L214 44 Z" fill="#fff" />
        </motion.g>
      </svg>
    </Stage>
  )
}

function Figure({ kind, piSize }) {
  if (kind === "pi") return <FigPi piSize={piSize} />
  if (kind === "work") return <FigWork />
  return <FigTrack />
}

// ── THE LIVE CARD ────────────────────────────────────────────────────────────
// k² = 36 was right in spirit and too much like a textbook: Simone, it is a
// bit banal, find the example that best shows the cause and the reasoning
// behind a wrong answer. This one does it with no algebra at all, so every
// stranger can answer it, and the wrong answer is not careless, it is a
// belief nearly everybody holds: that 10% is a fixed amount. The price goes
// up ten euros and comes down ten euros, so it is back where it was. It is
// not, because the second 10% is taken from a bigger number, and that is a
// sentence about percentages people carry into every discount they see.
const TASTE = {
  belief: "ten per cent is always the same ten euros",
  rows: [
    { mark: "✓", col: PAL.sage,
      line: "€100 + 10% = €110",
      gloss: "true, and nobody gets this part wrong" },
    { mark: "✗", col: PAL.warm,
      line: "€110 − 10% = €100",
      gloss: "ten euros went on, so ten euros come off: that is the whole mistake" },
    { mark: "∴", col: PAL.sand,
      line: "€110 − €11 = €99",
      gloss: "a percentage is always of something, and the something got bigger" },
  ],
}

function TasteRow({ row, delay }) {
  return (
    <motion.div initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.32, ease: "easeOut" }}
      style={{ display: "flex", gap: "0.7rem", alignItems: "flex-start" }}>
      <span aria-hidden="true" style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 8,
        display: "grid", placeItems: "center", background: `${row.col}1c`,
        fontFamily: MONO, fontSize: "0.95rem", fontWeight: 800, color: row.col }}>{row.mark}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontFamily: MONO,
          fontSize: "max(13px, 0.95rem)", color: PAL.ink, lineHeight: 1.35 }}>
          {row.line}
        </span>
        <span style={{ display: "block", fontSize: "max(12.4px, 0.86rem)",
          color: PAL.ink2, lineHeight: 1.45, marginTop: "0.1rem" }}>
          {row.gloss}
        </span>
      </span>
    </motion.div>
  )
}

function PriceStep({ top, bottom, col, delay, said }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
      <span style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", fontWeight: 800, color: col,
                     letterSpacing: "0.04em" }}>{top}</span>
      <span style={{ minWidth: 54, padding: "0.35rem 0.55rem", borderRadius: 10, textAlign: "center",
                     background: said ? `${said}18` : "#fff", border: `1.5px solid ${said || col + "55"}`,
                     fontFamily: SERIF, fontWeight: 700, fontSize: "clamp(1.05rem, 4.4vw, 1.25rem)", color: PAL.ink }}>
        {bottom}
      </span>
    </motion.div>
  )
}

function BeliefTaste({ picked, onPick }) {
  const answered = picked != null
  // Spoken once there is something to say, and only then: the line is the
  // reader's own answer read back.
  useEffect(() => {
    if (!answered) return
    const parts = picked === "right"
      ? ["Right. What catches nearly everybody is this.", TASTE.belief]
      : ["What you were going on was this.", TASTE.belief]
    const t = setTimeout(() => {
      parts.forEach((part, n) => {
        piSpeak(part, n === 0 ? "thinking" : "idle", undefined, n === 0).catch(() => {})
      })
    }, 420)
    return () => clearTimeout(t)
  }, [answered, picked])

  const right = picked === "right"
  const arrow = <span aria-hidden="true" style={{ color: PAL.ink2, fontSize: "1.1rem", alignSelf: "flex-end", paddingBottom: 8 }}>{"→"}</span>
  return (
    <div className="taste-card" style={{ borderRadius: 20, overflow: "hidden", background: PAL.card,
      border: `1.5px solid ${PAL.sand}55`, boxShadow: `0 14px 32px ${PAL.sand}26` }}>
      {/* The question as a little strip of prices, so it is SEEN before it
          is read: a hundred, ten per cent on, ten per cent off, and a gap. */}
      <div style={{ padding: "1rem 1rem 0.95rem",
                    background: `linear-gradient(135deg, ${PAL.sand}2e, ${PAL.warm}14)` }}>
        <div style={{ fontSize: "max(13px, 1rem)", color: PAL.ink, lineHeight: 1.45, marginBottom: "0.8rem" }}>
          A jacket costs <strong>{"€"}100</strong>. Its price goes up 10%, then down 10%.
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", gap: "0.45rem" }}>
          <PriceStep top="start" bottom={"€100"} col={PAL.ink2} delay={0.1} />
          {arrow}
          <PriceStep top="+10%" bottom={"€110"} col={PAL.sage} delay={0.25} />
          {arrow}
          <PriceStep top={"−10%"} bottom={answered ? (right ? "€99" : "€100") : "?"} col={PAL.warm} delay={0.4}
            said={answered ? (right ? PAL.sage : PAL.warm) : null} />
        </div>
      </div>
      <div style={{ padding: "0.95rem 1rem 1.05rem" }}>
        {!answered && (
          <>
            <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: "1.08rem", color: PAL.ink,
                          textAlign: "center", marginBottom: "0.75rem" }}>
              What does it cost now?
            </div>
            <div style={{ display: "flex", gap: "0.6rem" }}>
              {[["wrong", "€100"], ["right", "€99"]].map(([id, label]) => (
                <motion.button key={id} whileTap={{ scale: 0.97 }} whileHover={{ y: -2 }} onClick={() => onPick(id)}
                  style={{ flex: "1 1 0", minHeight: 60, cursor: "pointer",
                    borderRadius: 14, border: `1.5px solid ${PAL.sand}66`,
                    background: `linear-gradient(160deg, #fffdf8, ${PAL.paper})`, color: PAL.ink,
                    fontFamily: SERIF, fontSize: "1.3rem", fontWeight: 700,
                    boxShadow: `0 4px 12px ${PAL.sand}22` }}>
                  {label}
                </motion.button>
              ))}
            </div>
          </>
        )}
        {answered && (
          <>
            <div role="status" aria-live="polite"
              style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", letterSpacing: "0.14em",
                       textTransform: "uppercase", color: right ? PAL.sage : PAL.warm, fontWeight: 800,
                       marginBottom: "0.3rem" }}>
              {right ? "What catches nearly everybody" : "What you were going on"}
            </div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.35 }}
              style={{ fontFamily: SERIF, fontSize: "clamp(1.18rem, 5vw, 1.38rem)",
                fontWeight: 700, color: PAL.ink, lineHeight: 1.25, letterSpacing: "-0.015em",
                padding: "0.55rem 0.8rem", borderRadius: 12, background: `${PAL.sand}18`,
                borderLeft: `3px solid ${PAL.sand}` }}>
              {"“"}{TASTE.belief}{"”"}
            </motion.div>
            <div className="taste-rows" style={{ marginTop: "0.9rem", display: "flex",
              flexDirection: "column", gap: "0.6rem" }}>
              {TASTE.rows.map((row, n) => (
                <TasteRow key={row.line} delay={0.55 + n * 0.32}
                  row={right && n === 1
                    ? { ...row, mark: "○", col: PAL.sand,
                        line: "most people say €100",
                        gloss: "you did not, and that is the whole difference" }
                    : row} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Title({ parts, hue }) {
  return parts.map((p, i) => typeof p === "string"
    ? <span key={i}>{p}</span>
    : <span key={i} style={{ color: hue }}>{p.em}</span>)
}

export default function Intro({ onQuestions }) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState(null)
  const c = CARDS[i]
  const last = i === CARDS.length - 1
  const waiting = c.kind === "taste" && picked == null
  const hueT = c.hue === PAL.sand ? "#7d6427" : c.hue === PAL.warm ? "#b0531f" : PAL.sage

  const [piSize] = useState(() => {
    try {
      const band = Math.max(150, Math.min(360, window.innerHeight * 0.4))
      return Math.round(Math.max(78, Math.min(150, band / 2.45)))
    } catch { return 118 }
  })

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

  // ── the one thing to press ─────────────────────────────────────────────
  // One button, full width on a phone at the foot where the thumb is; on a
  // desktop it sits under the caption (see .intro-foot-desk). On the live
  // card it is grey until the question is answered.
  const footer = (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", width: "100%" }}>
      <div className="intro-dots" style={{ display: "flex", gap: "0.42rem", justifyContent: "center",
                    marginTop: "1.4rem", marginBottom: "0.55rem" }}>
        {CARDS.map((_, n) => (
          <span key={n} aria-hidden="true" style={{
            width: n === i ? 24 : 8, height: 8, borderRadius: 999,
            background: n === i ? c.hue : n < i ? PAL.sage : PAL.bdr,
            transition: "width 0.25s, background 0.25s",
          }} />
        ))}
      </div>
      <motion.button whileTap={waiting ? undefined : { scale: 0.985 }}
        onClick={() => { if (waiting) return; last ? done(onQuestions) : go() }}
        aria-disabled={waiting || undefined}
        style={{ width: "100%", minHeight: 56, borderRadius: 16, border: "none",
                 background: waiting ? PAL.bdr : `linear-gradient(135deg, #b0531f, ${PAL.warm})`,
                 color: waiting ? PAL.ink2 : "#fffdf8", cursor: waiting ? "default" : "pointer",
                 fontFamily: SERIF, fontWeight: 700, fontSize: "clamp(1.04rem, 3.6vw, 1.12rem)",
                 letterSpacing: "-0.01em", opacity: waiting ? 0.7 : 1,
                 boxShadow: waiting ? "none" : `0 10px 24px ${PAL.warm}45`,
                 transition: "background 0.25s, color 0.25s, opacity 0.25s" }}>
        {waiting ? "Pick an answer first" : <>{c.cta} <span aria-hidden="true">{"\u2192"}</span></>}
      </motion.button>
    </div>
  )

  return (
    <div className="intro-page" style={{
      minHeight: "100svh", color: PAL.ink,
      background: `radial-gradient(90% 60% at 0% 0%, ${PAL.warm}14, transparent 60%),
                   radial-gradient(90% 60% at 100% 100%, ${PAL.sage}14, transparent 60%), ${PAL.paper}`,
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      padding: "1.1rem 1rem 1.4rem", boxSizing: "border-box",
    }}>
      <style>{`
        .intro-grid { display: flex; flex-direction: column; gap: 1.1rem; flex: 1; min-height: 0; }
        /* On a phone the stage takes whatever height the words leave, so the
           words sit by the button and there is no band of empty paper. */
        .intro-stage { flex: 1 1 auto; min-height: 170px; max-height: 600px; display: flex; }
        .intro-stage > * { flex: 1 1 auto; min-width: 0; }
        .intro-foot-desk { display: none; }
        @media (min-width: 900px) {
          .intro-wrap { max-width: 980px !important; }
          .intro-grid { display: grid; grid-template-columns: 1.05fr 1fr; gap: 3rem; align-items: center; flex: 0 0 auto; }
          .intro-stage { height: 440px; max-height: none; }
          .intro-text { padding-bottom: 0.5rem; }
          /* On a desktop the whole thing is one centred panel and the button
             belongs under the words it answers, not at the foot of the
             window five hundred pixels away. */
          .intro-wrap { flex: 0 0 auto !important; }
          .intro-foot-desk { display: flex; }
          .intro-foot-phone { display: none !important; }
        }
      `}</style>
      <div className="intro-wrap" style={{ width: "100%", maxWidth: 480, flex: 1, display: "flex",
                                            flexDirection: "column", minHeight: 0 }}>
        {/* The name, and how far in. No skip: see the note above CARDS. */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                      gap: "1rem", marginBottom: "1rem" }}>
          <span style={{ fontFamily: SERIF, fontSize: "1.45rem", fontWeight: 600,
                         color: PAL.sage, letterSpacing: "-0.02em", lineHeight: 1,
                         display: "flex", alignItems: "baseline", gap: "0.17em" }}>
            Kaus
            <KausMark color={PAL.warm} size={0.44} style={{ transform: "translateY(-0.3em)" }} />
          </span>
          <span style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", letterSpacing: "0.1em",
                         color: PAL.ink2, fontWeight: 700 }}>
            {i + 1} / {CARDS.length}
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={i} className="intro-grid"
            initial={{ opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -22 }}
            transition={{ duration: 0.3, ease: "easeOut" }}>

            {c.kind !== "taste" && (
              <div className="intro-stage"><Figure kind={c.kind} piSize={piSize} /></div>
            )}

            <div className="intro-text" style={{ display: "flex", flexDirection: "column", minHeight: 0,
                                                  justifyContent: c.kind === "taste" ? "flex-start" : "flex-end",
                                                  flex: c.kind === "taste" ? "1 1 auto" : undefined,
                                                  gridColumn: c.kind === "taste" ? "1 / -1" : undefined,
                                                  maxWidth: c.kind === "taste" ? 560 : undefined,
                                                  width: "100%", justifySelf: "center" }}>
              <div style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: "0.45rem",
                            padding: "0.28rem 0.7rem", borderRadius: 999, marginBottom: "0.7rem",
                            background: `${c.hue}17`, border: `1px solid ${c.hue}40`,
                            fontFamily: MONO, fontSize: "max(12.4px, 0.78rem)", letterSpacing: "0.14em",
                            textTransform: "uppercase", color: hueT, fontWeight: 800 }}>
                <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 99, background: c.hue }} />
                {c.eyebrow}
              </div>
              <h1 style={{ margin: "0 0 0.7rem", fontFamily: SERIF,
                           fontSize: c.kind === "taste" ? "clamp(1.5rem, 6.2vw, 2rem)" : "clamp(1.75rem, 7.4vw, 2.6rem)",
                           fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.025em", textWrap: "balance" }}>
                {picked != null && c.kind === "taste"
                  ? <>That is the whole <span style={{ color: hueT }}>idea of this place</span>.</>
                  : <Title parts={c.title} hue={hueT} />}
              </h1>
              {c.body && (
                <p style={{ margin: "0 0 0.2rem", fontSize: "clamp(1.04rem, 3.9vw, 1.16rem)", lineHeight: 1.6,
                            color: PAL.ink2 }}>
                  {picked != null && c.kind === "taste"
                    ? "Every wrong option in here is one of these: named, and then trained until it is not yours any more."
                    : c.body}
                </p>
              )}
              {c.steps && (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", marginTop: "0.2rem" }}>
                  {c.steps.map(([a, b], n) => (
                    <motion.div key={a} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + n * 0.12 }}
                      style={{ display: "flex", alignItems: "center", gap: "0.75rem",
                               padding: "0.6rem 0.8rem", borderRadius: 14, background: PAL.card,
                               border: `1px solid ${PAL.bdr}`, boxShadow: "0 3px 10px rgba(60,40,20,0.05)" }}>
                      <span style={{ width: 30, height: 30, borderRadius: 10, flexShrink: 0, display: "grid",
                                     placeItems: "center", background: [PAL.warm, PAL.sage, PAL.sand][n],
                                     color: "#fffdf8", fontFamily: MONO, fontWeight: 800, fontSize: "0.85rem" }}>
                        {n + 1}
                      </span>
                      <span style={{ lineHeight: 1.3 }}>
                        <span style={{ fontFamily: SERIF, fontWeight: 700, fontSize: "1.08rem", color: PAL.ink }}>{a}</span>{" "}
                        <span style={{ color: PAL.ink2, fontSize: "0.98rem" }}>{b}</span>
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
              {c.questions && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginTop: "0.75rem" }}>
                  {c.questions.map(([q, col], n) => (
                    <span key={q} style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem",
                                           padding: "0.3rem 0.65rem 0.3rem 0.35rem", borderRadius: 999,
                                           background: PAL.card, border: `1px solid ${col}44` }}>
                      <span style={{ width: 24, height: 24, borderRadius: 8, display: "grid", placeItems: "center",
                                     background: col, color: "#fffdf8", fontFamily: MONO, fontWeight: 800,
                                     fontSize: "max(12px, 0.74rem)" }}>{String(n + 1).padStart(2, "0")}</span>
                      <span style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 600, fontSize: "0.98rem",
                                     color: PAL.ink }}>{q}</span>
                    </span>
                  ))}
                </div>
              )}
              {c.kind === "taste" && (
                <div style={{ marginTop: "0.9rem" }}><BeliefTaste picked={picked} onPick={setPicked} /></div>
              )}
              <div className="intro-foot-desk" style={{ marginTop: "0.6rem" }}>{footer}</div>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="intro-foot-phone" style={{ width: "100%", maxWidth: 480, alignSelf: "center",
                      marginTop: "auto" }}>{footer}</div>
      </div>
    </div>
  )
}
