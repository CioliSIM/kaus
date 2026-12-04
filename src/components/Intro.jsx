import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import Coach, { piSpeak } from "./Coach"
import KausMark from "./KausMark"
import { L } from "./lang"
import LangSwitch from "./LangSwitch"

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
// A function rather than a constant, so the words are read in the language
// the reader has chosen at the moment the card is drawn.
function cards() {
  return [
  {
    kind: "pi", hue: PAL.warm,
    eyebrow: L("Meet your coach", "Il tuo coach"),
    title: L(["I am ", { em: "Pi" }, ", and I live in here."],
             ["Sono ", { em: "Pi" }, ", e vivo qui dentro."]),
    body: L(["My job is ", { em: "the awkward question" }, ", about ten seconds after you think you have got it."],
            ["Il mio lavoro è ", { em: "la domanda scomoda" }, ", una decina di secondi dopo che pensi di aver capito."]),
    cta: L("Go on", "Avanti"),
  },
  {
    kind: "work", hue: PAL.sage,
    eyebrow: L("What this is", "Cos'è questo posto"),
    title: L(["You ", { em: "work" }, " the mathematics. You do not read it."],
             ["La matematica qui ", { em: "si fa" }, ". Non si legge."]),
    steps: [
      L(["Drag the curve", "in the picture, and watch what changes"], ["Trascina la curva", "nel disegno, e guarda cosa cambia"]),
      L(["Pick the answer", "and hear what you did"], ["Scegli la risposta", "e senti cosa hai fatto"]),
      L(["Then the formula", "after the problem it was invented for"], ["Poi la formula", "dopo il problema per cui è nata"]),
    ],
    cta: L("And when I am wrong?", "E quando sbaglio?"),
  },
  {
    kind: "taste", hue: PAL.sand,
    eyebrow: L("Try one", "Provane una"),
    title: L(["Answer this, and ", { em: "watch what I do" }, " with it."],
             ["Rispondi, e ", { em: "guarda cosa ne faccio" }, "."]),
    body: L("Nobody is marking anything. I am going to read the answer back to you.",
            "Nessuno ti dà un voto. Ti rileggo la risposta e ti dico cosa c'è dietro."),
    cta: L("Go on", "Avanti"),
  },
  {
    kind: "track", hue: PAL.warm,
    eyebrow: L("What it costs", "Quanto costa"),
    title: L(["Nothing, and there is ", { em: "no account" }, "."],
             ["Niente, e ", { em: "nessun account" }, "."]),
    body: L(["Two questions, and I will tell you ", { em: "which chapter to open first" }, "."],
            ["Due domande, e ti dico ", { em: "da quale capitolo partire" }, "."]),
    questions: [
      [L("Where it stops", "Dove si ferma"), PAL.warm],
      [L("What for", "Per cosa"), PAL.sage],
    ],
    cta: L("Answer the two questions", "Rispondi alle due domande"),
  },
  ]
}
const CARD_COUNT = 4

// The panel every stage stands on: the gradient, a soft light in one corner
// and a faint grid, so a drawing in white reads as drawn on something.
function Stage({ from, to, children, label, live }) {
  return (
    <div role={live ? "group" : "img"} aria-label={label}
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
    <Stage from={PAL.warm} to={PAL.sand} label={L("Pi, the coach, with the four symbols of the course around him", "Pi, il coach, con i quattro simboli del percorso intorno")}>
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
                    height: "100%", paddingBottom: "8%", boxSizing: "border-box", position: "relative" }}>
        <div style={{ position: "relative" }}>
          <Coach mood="idle" size={piSize} showBubble={false} autoSpeak={false} dark={false} />
          {/* He says hello before the caption does. */}
          <motion.span aria-hidden="true"
            initial={{ opacity: 0, scale: 0.6, y: 8 }} animate={{ opacity: 1, scale: 1, y: [0, -4, 0] }}
            transition={{ opacity: { delay: 0.5, duration: 0.3 }, scale: { delay: 0.5, type: "spring", stiffness: 320, damping: 14 },
                          y: { delay: 1.2, duration: 3.2, repeat: Infinity, ease: "easeInOut" } }}
            style={{ position: "absolute", left: "78%", top: "2%", transformOrigin: "0% 100%",
                     padding: "0.45rem 0.9rem", borderRadius: "18px 18px 18px 4px", background: "#fffdf8",
                     color: "#b0531f", fontFamily: SERIF, fontWeight: 800, whiteSpace: "nowrap",
                     fontSize: "clamp(1.2rem, 5vw, 1.5rem)", letterSpacing: "-0.01em",
                     boxShadow: "0 10px 24px rgba(80,30,5,0.25)" }}>
            {L("Hi!", "Ciao!")}
          </motion.span>
        </div>
      </div>
    </Stage>
  )
}

// THE PARABOLA YOU CAN ACTUALLY DRAG. It was a drawing of one being dragged,
// with "Drag the thing" written underneath, and the people Simone sent it to
// did exactly what it said: they put a finger on it and pulled. Nothing
// moved, and on a phone a finger pulled down a page is the browser's own
// gesture for reloading it. So the picture is the thing it promised, and
// then a little more, because Simone asked for it to hook the reader from
// the first minute: the low point follows the finger, the places where the
// curve meets the axis light up with their values, the part of the curve
// under the axis is shaded, the equation underneath rewrites itself as it
// moves, and there is a small goal: find all three cases, twice, once and
// never. That is the first move of the first chapter, done before the
// reader has opened anything. `touch-action: none` keeps the finger on the
// curve instead of on the page.
const VW = 240, VH = 180
const AXY = 100, X0 = 120, U = 22        // the x axis, the origin, one unit
const A = 0.5                            // y = ½(x − h)² + k
const SNAP = 0.25
const H_MIN = -2.5, H_MAX = 2.5, K_MIN = -2, K_MAX = 2
const snap = v => Math.round(v / SNAP) * SNAP
const sx = X => X0 + U * X
const sy = Y => AXY - U * Y
function rootsOf(h, k) {
  if (k > 0) return []
  if (k === 0) return [h]
  const d = Math.sqrt(-k / A)
  return [h - d, h + d]
}
function curveD(h, k) {
  let d = ""
  for (let x = 0; x <= VW; x += 4) {
    const X = (x - X0) / U
    const y = sy(A * (X - h) * (X - h) + k)
    d += (d ? " L" : "M") + x + " " + Math.max(-400, y).toFixed(1)
  }
  return d
}
// The shaded part: the curve between the two crossings, closed along the
// axis, which is the stretch where the function is negative.
function underD(h, k) {
  const r = rootsOf(h, k)
  if (r.length < 2) return null
  let d = `M${sx(r[0]).toFixed(1)} ${AXY}`
  const n = 24
  for (let i = 1; i < n; i++) {
    const X = r[0] + (r[1] - r[0]) * i / n
    d += ` L${sx(X).toFixed(1)} ${sy(A * (X - h) * (X - h) + k).toFixed(1)}`
  }
  return d + ` L${sx(r[1]).toFixed(1)} ${AXY} Z`
}
// Numbers as a reader writes them: a minus sign, and in Italian a comma.
function num(v, it) {
  const r = Math.round(v * 10) / 10
  const exact = Math.abs(v - r) < 1e-9
  let t = Math.abs(r).toFixed(Number.isInteger(r) ? 0 : 1)
  if (it) t = t.replace(".", ",")
  return (r < 0 ? "−" : "") + (exact ? "" : "≈ ") + t
}
function equation(h, k, it) {
  const f = v => { let t = String(Math.abs(v)); if (it) t = t.replace(".", ","); return t }
  const sq = h === 0 ? "x²" : h > 0 ? `(x − ${f(h)})²` : `(x + ${f(h)})²`
  const tail = k === 0 ? "" : k > 0 ? ` + ${f(k)}` : ` − ${f(k)}`
  return `y = ½${sq}${tail}`
}
function FigWork() {
  const it = L(false, true)
  const [v, setV] = useState({ h: 0, k: -2 })
  const [touched, setTouched] = useState(false)
  const [found, setFound] = useState(() => new Set([2]))
  const drag = useRef(null)
  const svg = useRef(null)
  const reduce = useReducedMotion()
  const roots = rootsOf(v.h, v.k)
  const count = roots.length
  const all = found.size === 3

  // Each case found once is ticked off, and a new one is felt as well as
  // seen on a phone that can vibrate.
  const lastCount = useRef(count)
  useEffect(() => {
    if (lastCount.current === count) return
    lastCount.current = count
    try { if (touched && navigator.vibrate) navigator.vibrate(count === 1 ? 18 : 9) } catch {}
    setFound(f => (f.has(count) ? f : new Set([...f, count])))
  }, [count, touched])

  const toSvg = e => {
    const el = svg.current
    if (!el || !el.getScreenCTM) return null
    const m = el.getScreenCTM()
    if (!m) return null
    const pt = el.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    return pt.matrixTransform(m.inverse())
  }
  const place = (h, k) => {
    setV({ h: Math.max(H_MIN, Math.min(H_MAX, snap(h))), k: Math.max(K_MIN, Math.min(K_MAX, snap(k))) })
  }
  const onDown = e => {
    const p = toSvg(e)
    if (!p) return
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
    // Grabbing anywhere moves the curve by the same amount the finger moves,
    // so it never jumps to wherever the finger landed.
    drag.current = { h: v.h, k: v.k, x: p.x, y: p.y }
    setTouched(true)
  }
  const onMove = e => {
    const d = drag.current
    if (!d) return
    const p = toSvg(e)
    if (p) place(d.h + (p.x - d.x) / U, d.k - (p.y - d.y) / U)
  }
  const onUp = () => { drag.current = null }
  const onKey = e => {
    const step = { ArrowUp: [0, SNAP], ArrowDown: [0, -SNAP], ArrowLeft: [-SNAP, 0], ArrowRight: [SNAP, 0] }[e.key]
    if (!step) return
    e.preventDefault(); setTouched(true); place(v.h + step[0], v.k + step[1])
  }

  const say = all && touched ? L("All three. That is the first move of the first chapter.", "Tutte e tre. È la prima mossa del primo capitolo.")
    : !touched ? L("Drag the curve, find all three below", "Trascina la curva: trovale tutte e tre")
    : count === 2 ? L("It crosses the axis twice", "Taglia l'asse due volte")
    : count === 1 ? L("It just touches the axis, once", "Tocca l'asse una volta sola")
    : L("It misses the axis completely", "Non tocca mai l'asse")
  const goals = [[2, L("twice", "due volte")], [1, L("once", "una volta")], [0, L("never", "mai")]]
  const vx = sx(v.h), vy = sy(v.k)
  const under = underD(v.h, v.k)

  return (
    <Stage from="#3d7262" to={PAL.sage} label={L("A parabola you can drag", "Una parabola da trascinare")} live>
      {/* What it is doing, and the equation it is doing it with. */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 12, display: "flex", flexDirection: "column",
                    alignItems: "center", gap: 6, pointerEvents: "none", zIndex: 1, padding: "0 12px" }}>
        <motion.span key={say} aria-live="polite"
          initial={reduce ? false : { scale: 0.94, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
          style={{ padding: "0.42rem 0.9rem 0.42rem 0.45rem", borderRadius: 999,
            background: all && touched ? "#fffdf8" : "rgba(255,255,255,0.95)", color: PAL.sage, fontFamily: SERIF, fontWeight: 700,
            fontSize: "clamp(1rem, 4vw, 1.14rem)", lineHeight: 1.2, textAlign: "left",
            boxShadow: all && touched ? `0 0 0 3px ${PAL.warm}66, 0 8px 20px rgba(10,40,30,0.25)` : "0 6px 16px rgba(10,40,30,0.18)",
            display: "inline-flex", alignItems: "center", gap: "0.55rem", maxWidth: "100%" }}>
          <span aria-hidden="true" style={{ minWidth: 28, height: 28, borderRadius: 9, display: "grid", flexShrink: 0,
            placeItems: "center", background: count || (all && touched) ? PAL.warm : "#7f938a", color: "#fff",
            fontFamily: SERIF, fontSize: "1.05rem", fontWeight: 800 }}>{all && touched ? "★" : count}</span>
          {say}
        </motion.span>
        <span aria-hidden="true" style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 600,
          fontSize: "clamp(0.98rem, 3.9vw, 1.1rem)", color: "#fff", letterSpacing: "0.01em",
          padding: "0.12rem 0.6rem", borderRadius: 999, background: "rgba(16,44,35,0.5)",
          fontVariantNumeric: "tabular-nums" }}>
          {equation(v.h, v.k, it)}
        </span>
      </div>

      <svg ref={svg} viewBox={`0 0 ${VW} ${VH}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet"
        role="slider" tabIndex={0}
        aria-label={L("The parabola's lowest point. Drag it, or use the arrow keys.", "Il punto più basso della parabola. Trascinalo, o usa le frecce.")}
        aria-valuetext={say} aria-valuenow={v.k} aria-valuemin={K_MIN} aria-valuemax={K_MAX}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onKeyDown={onKey}
        style={{ touchAction: "none", cursor: "grab", outline: "none", display: "block",
                 userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
        <defs>
          <filter id="kaus-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <linearGradient id="kaus-under" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={PAL.warm} stopOpacity="0.15" />
            <stop offset="1" stopColor={PAL.warm} stopOpacity="0.5" />
          </linearGradient>
        </defs>
        {/* The axis, with a tick at every whole number. */}
        <line x1="6" y1={AXY} x2={VW - 6} y2={AXY} stroke="rgba(255,255,255,0.62)" strokeWidth="1.8" />
        {[-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map(n => (
          <line key={n} x1={sx(n)} y1={AXY - 3} x2={sx(n)} y2={AXY + 3} stroke="rgba(255,255,255,0.5)" strokeWidth="1.4" />
        ))}
        <path d={`M${VW - 12} ${AXY - 4} L${VW - 5} ${AXY} L${VW - 12} ${AXY + 4}`} fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="1.8" strokeLinecap="round" />
        <text x={VW - 10} y={AXY + 16} textAnchor="middle" fontFamily="Fraunces, Georgia, serif" fontStyle="italic"
              fontSize="11" fill="rgba(255,255,255,0.75)">x</text>
        <line x1={vx} y1="8" x2={vx} y2={VH - 4} stroke="rgba(255,255,255,0.22)" strokeWidth="1.4" strokeDasharray="3 5" />

        {under && <path d={under} fill="url(#kaus-under)" />}
        <path d={curveD(v.h, v.k)} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="9"
              filter="url(#kaus-glow)" strokeLinecap="round" strokeLinejoin="round" />
        <path d={curveD(v.h, v.k)} fill="none" stroke="#fff" strokeWidth="3.4"
              strokeLinecap="round" strokeLinejoin="round" />

        {roots.map((x, n) => (
          <g key={count + "-" + n}>
            <motion.circle cx={sx(x)} cy={AXY} r="6.5" fill={count === 1 ? "#f0b43c" : PAL.warm} stroke="#fff" strokeWidth="2.4"
              initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 340, damping: 15 }}
              style={{ transformBox: "fill-box", transformOrigin: "center" }} />
            <text x={sx(x)} y={AXY + (count === 1 ? -14 : 20)} textAnchor="middle"
                  fontFamily="Fraunces, Georgia, serif" fontWeight="700" fontSize="10.5" fill="#fff"
                  style={{ paintOrder: "stroke", stroke: "rgba(20,50,40,0.55)", strokeWidth: 3 }}>
              {num(x, it)}
            </text>
          </g>
        ))}

        {/* The handle: the low point, with a ring that breathes until the
            first touch, so it is plain what to take hold of. */}
        {!touched && !reduce && (
          <motion.circle cx={vx} cy={vy} r="12" fill="none" stroke="#fff" strokeWidth="2"
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
            animate={{ opacity: [0.9, 0.1, 0.9], scale: [0.9, 1.7, 0.9] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
        )}
        <circle cx={vx} cy={vy} r="24" fill="rgba(255,255,255,0.001)" />
        <circle cx={vx} cy={vy + 1.5} r="9" fill="rgba(0,0,0,0.18)" />
        <circle cx={vx} cy={vy} r="9" fill="#fff" stroke={PAL.warm} strokeWidth="2.6" />
        <path d={`M${vx - 3.4} ${vy - 1.8} l3.4 -3.6 l3.4 3.6 M${vx - 3.4} ${vy + 1.8} l3.4 3.6 l3.4 -3.6`}
              stroke={PAL.warm} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />

        {/* All three found: a small burst from the low point. */}
        {all && touched && !reduce && [0, 1, 2, 3, 4, 5, 6, 7].map(n => {
          const ang = (n / 8) * Math.PI * 2
          return (
            <motion.circle key={"b" + n} cx={vx} cy={vy} r="2.6" fill={n % 2 ? "#f0b43c" : "#fff"}
              initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(ang) * 34, y: Math.sin(ang) * 34, opacity: 0 }}
              transition={{ duration: 0.9, ease: "easeOut" }} />
          )
        })}
      </svg>

      {/* The goal: all three cases. */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 12, display: "flex", justifyContent: "center",
                    alignItems: "center", gap: 6, flexWrap: "wrap", pointerEvents: "none", padding: "0 10px" }}>
        {goals.map(([n, label]) => {
          const got = found.has(n) && (touched || n === 2)
          const now = count === n
          return (
            <span key={n} style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "0.22rem 0.6rem 0.22rem 0.3rem",
              borderRadius: 999, fontFamily: SERIF, fontWeight: 700, fontSize: "0.92rem",
              background: got ? "#fffdf8" : "rgba(255,255,255,0.14)", color: got ? PAL.sage : "rgba(255,255,255,0.9)",
              border: `1.5px solid ${now ? "#f0b43c" : got ? "#fffdf8" : "rgba(255,255,255,0.35)"}`,
              transition: "background 0.25s, color 0.25s, border-color 0.25s" }}>
              <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 7, display: "grid", placeItems: "center",
                background: got ? PAL.warm : "rgba(255,255,255,0.18)", color: "#fff", fontSize: "0.78rem", fontWeight: 800 }}>
                {got ? "✓" : n}
              </span>
              {label}
            </span>
          )
        })}
      </div>
    </Stage>
  )
}

// Rising hurdles to a flag, warm into sage: the same picture as the front
// page's Mind, in motion, so the last card and the first page are one place.
function FigTrack() {
  const bars = [[46, 96], [96, 80], [146, 64], [192, 48]]
  return (
    <Stage from={PAL.warm} to={PAL.sage} label={L("Hurdles of rising height, and a finish flag", "Ostacoli sempre più alti, e una bandiera d'arrivo")}>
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
          {/* The pennant flies to the right, off the last hurdle: pointing
              left, it was drawn straight over the ∞ above it. */}
          <line x1="214" y1="22" x2="214" y2="122" stroke="#fff" strokeWidth="2.6" />
          <path d="M214 22 L229 29.5 L214 37 Z" fill="#fff" />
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
// THE REASONING, ONE STEP AT A TIME, AND BIG ENOUGH TO FOLLOW. Simone:
// here everything is too small, make it bigger and present the reasoning
// better. Each step says what is being done, shows the sum in the serif at
// reading size, and says in a full sentence why. The wrong step is struck
// through where it goes wrong, and the one that settles it stands on its
// own panel. A function, so it is read in the reader's language.
function taste() {
  return {
    belief: L("ten per cent is always the same ten euros", "il dieci per cento vale sempre gli stessi dieci euro"),
    rows: [
      { mark: "✓", col: PAL.sage, step: L("Up 10%", "Su del 10%"),
        sum: ["€100", " + 10% = ", "€110"],
        why: L("10% of €100 is €10. Nobody gets this part wrong.", "Il 10% di €100 è €10. Qui non sbaglia nessuno.") },
      { mark: "✗", col: PAL.warm, step: L("Down 10%, the usual way", "Giù del 10%, come fanno tutti"),
        sum: ["€110", " − €10 = ", "€100"], wrong: true,
        why: L("Ten euros went on, so ten euros come off. That is the mistake.",
               "Dieci euro sono saliti, quindi dieci euro scendono. Ecco l'errore.") },
      { mark: "✓", col: PAL.sage, step: L("Down 10%, done properly", "Giù del 10%, fatto bene"), settle: true,
        sum: ["€110", " − €11 = ", "€99"],
        why: L("10% of €110 is €11. The second percentage is taken from the new, bigger price.",
               "Il 10% di €110 è €11. La seconda percentuale si calcola sul prezzo nuovo, più alto.") },
    ],
    // The middle step for a reader who answered €99: the trap, named as the
    // one they walked past.
    dodged: { mark: "○", col: PAL.sand, step: L("Where most people go", "Dove cascano quasi tutti"),
      sum: ["€110", " − €10 = ", "€100"], wrong: true,
      why: L("Most people take ten euros off again. You did not, and that is the whole difference.",
             "Quasi tutti tolgono di nuovo dieci euro. Tu no, ed è tutta la differenza.") },
  }
}

function TasteRow({ row, delay, lastRow }) {
  const ink = row.col === PAL.sand ? "#7d6427" : row.col === PAL.warm ? "#b0531f" : PAL.sage
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.34, ease: "easeOut" }}
      style={{ display: "flex", gap: "0.8rem", alignItems: "stretch" }}>
      {/* The rail: a numbered stop, and the line that joins it to the next. */}
      <span aria-hidden="true" style={{ display: "flex", flexDirection: "column", alignItems: "center",
                                         flexShrink: 0, width: 34 }}>
        <span style={{ width: 34, height: 34, borderRadius: 11, display: "grid", placeItems: "center",
          background: row.settle ? row.col : `${row.col}1f`, color: row.settle ? "#fffdf8" : ink,
          fontFamily: SERIF, fontSize: "1.08rem", fontWeight: 800,
          boxShadow: row.settle ? `0 6px 14px ${row.col}40` : "none" }}>{row.mark}</span>
        {!lastRow && <span style={{ flex: 1, width: 2, minHeight: 14, marginTop: 4, borderRadius: 2,
                                    background: `${PAL.bdr}` }} />}
      </span>
      <span style={{ minWidth: 0, flex: 1, paddingBottom: lastRow ? 0 : "0.35rem",
                     ...(row.settle ? { padding: "0.7rem 0.85rem", borderRadius: 14,
                         background: `${row.col}0f`, border: `1.5px solid ${row.col}38` } : null) }}>
        <span style={{ display: "block", fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", fontWeight: 800,
                       letterSpacing: "0.08em", textTransform: "uppercase", color: ink, marginBottom: "0.2rem" }}>
          {row.step}
        </span>
        <span style={{ display: "block", fontFamily: SERIF, fontWeight: 700, color: PAL.ink,
                       fontSize: "clamp(1.3rem, 5.6vw, 1.55rem)", lineHeight: 1.2, letterSpacing: "-0.01em",
                       fontVariantNumeric: "tabular-nums" }}>
          {row.sum[0]}<span style={{ color: PAL.ink2, fontWeight: 600 }}>{row.sum[1]}</span>
          <span style={row.wrong
            ? { color: ink, textDecoration: "line-through", textDecorationThickness: "2px" }
            : { color: row.settle ? ink : PAL.ink }}>{row.sum[2]}</span>
        </span>
        <span style={{ display: "block", fontSize: "clamp(1rem, 3.9vw, 1.08rem)",
                       color: PAL.ink2, lineHeight: 1.45, marginTop: "0.25rem" }}>
          {row.why}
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
  const TASTE = taste()
  useEffect(() => {
    if (!answered) return
    const parts = picked === "right"
      ? [L("Right. What catches nearly everybody is this.", "Giusto. Quello che inganna quasi tutti è questo."), TASTE.belief]
      : [L("What you were going on was this.", "Il ragionamento che hai fatto è questo."), TASTE.belief]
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
          {L(<>A jacket costs <strong>{"€"}100</strong>. Its price goes up 10%, then down 10%.</>,
             <>Una giacca costa <strong>{"€"}100</strong>. Il prezzo sale del 10%, poi scende del 10%.</>)}
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", gap: "0.45rem" }}>
          <PriceStep top={L("start", "inizio")} bottom={"€100"} col={PAL.ink2} delay={0.1} />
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
              {L("What does it cost now?", "Quanto costa adesso?")}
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
              {right ? L("What catches nearly everybody", "Quello che inganna quasi tutti") : L("What you were going on", "Il ragionamento che hai fatto")}
            </div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.35 }}
              style={{ fontFamily: SERIF, fontSize: "clamp(1.18rem, 5vw, 1.38rem)",
                fontWeight: 700, color: PAL.ink, lineHeight: 1.25, letterSpacing: "-0.015em",
                padding: "0.55rem 0.8rem", borderRadius: 12, background: `${PAL.sand}18`,
                borderLeft: `3px solid ${PAL.sand}` }}>
              {"“"}{TASTE.belief}{"”"}
            </motion.div>
            <div className="taste-rows" style={{ marginTop: "1.1rem", display: "flex",
              flexDirection: "column", gap: "0.35rem" }}>
              {TASTE.rows.map((row, n) => (
                <TasteRow key={row.step} delay={0.55 + n * 0.35} lastRow={n === TASTE.rows.length - 1}
                  row={right && n === 1 ? TASTE.dodged : row} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// THE WORDS THAT MATTER, IN COLOUR. Simone: bigger, more beautiful, more
// colourful. The key phrase of every title and every body line is set in a
// two-tone gradient of the card's own colours, over a soft highlighter
// stroke in the same hue, so the eye lands on it first. The gradient is
// clipped to the letters; the stroke sits on an outer span, so a phrase
// that wraps keeps both on each line (box-decoration-break: clone).
const GRAD = {
  [PAL.warm]: ["#b0531f", "#94701f"],
  [PAL.sage]: ["#24503f", "#2f7a5c"],
  [PAL.sand]: ["#7d6427", "#b0531f"],
}
function Em({ children, hue, strong = true }) {
  const [a, b] = GRAD[hue] || [hue, hue]
  const clone = { boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }
  return (
    <span style={{ ...clone, backgroundImage: `linear-gradient(transparent 64%, ${hue}2b 64%, ${hue}2b 92%, transparent 92%)`,
                   borderRadius: 4, padding: "0 0.06em" }}>
      <span style={{ ...clone, backgroundImage: `linear-gradient(100deg, ${a}, ${b})`,
                     WebkitBackgroundClip: "text", backgroundClip: "text", color: a,
                     WebkitTextFillColor: "transparent", fontWeight: strong ? 700 : undefined }}>
        {children}
      </span>
    </span>
  )
}
function Title({ parts, hue }) {
  if (!Array.isArray(parts)) return parts
  return parts.map((p, i) => typeof p === "string"
    ? <span key={i}>{p}</span>
    : <Em key={i} hue={hue}>{p.em}</Em>)
}

// WHERE THE READER WAS, IF THE PAGE IS RELOADED UNDER THEM. A reload in the
// middle of the intro used to start it again from the first card, and on a
// phone a reload can happen without anybody asking for one: the browser's
// pull-to-refresh, a tab brought back from the background, the system
// reclaiming memory. Simone's testers met exactly that, a page that kept
// starting over and would not let them through. The card they were on is
// kept for the life of the tab, so a reload puts them back on it.
const AT_KEY = "kaus_intro_at"
function savedCard() {
  try {
    const n = Number(sessionStorage.getItem(AT_KEY))
    return Number.isInteger(n) && n > 0 && n < CARD_COUNT ? n : 0
  } catch { return 0 }
}

export default function Intro({ onQuestions }) {
  const [i, setI] = useState(savedCard)
  useEffect(() => { try { sessionStorage.setItem(AT_KEY, String(i)) } catch {} }, [i])
  // And no pull-to-refresh while the intro is up: there is nothing on these
  // four cards to refresh, and one of them is a curve you pull with a finger.
  useEffect(() => {
    let el = null, before = ""
    try { el = document.documentElement; before = el.style.overscrollBehaviorY; el.style.overscrollBehaviorY = "none" } catch {}
    return () => { try { if (el) el.style.overscrollBehaviorY = before } catch {} }
  }, [])
  const [picked, setPicked] = useState(null)
  const CARDS = cards()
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
        {waiting ? L("Pick an answer first", "Prima scegli una risposta") : <>{c.cta} <span aria-hidden="true">{"\u2192"}</span></>}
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
        /* The curve is something to hold, so its stage never gets squeezed
           below the size a thumb needs. */
        .intro-stage.work { min-height: 300px; }
        @media (max-height: 640px) { .intro-stage.work { min-height: 236px; } }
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
          .intro-foot-desk { display: flex; position: sticky; bottom: 0; z-index: 2; padding-bottom: 1rem; }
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
          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.7rem" }}>
            <span style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", letterSpacing: "0.1em",
                           color: PAL.ink2, fontWeight: 700 }}>
              {i + 1} / {CARDS.length}
            </span>
            <LangSwitch hue={PAL.sage} compact />
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={i} className="intro-grid"
            initial={{ opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -22 }}
            transition={{ duration: 0.3, ease: "easeOut" }}>

            {c.kind !== "taste" && (
              <div className={"intro-stage " + c.kind}><Figure kind={c.kind} piSize={piSize} /></div>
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
                           fontSize: c.kind === "taste" ? "clamp(1.7rem, 7vw, 2.3rem)" : c.kind === "work" ? "clamp(1.8rem, 7.6vw, 2.8rem)" : "clamp(2rem, 8.6vw, 3rem)",
                           fontWeight: 700, lineHeight: 1.08, letterSpacing: "-0.028em", textWrap: "balance" }}>
                {picked != null && c.kind === "taste"
                  ? <Title hue={c.hue} parts={L(["That is the whole ", { em: "idea of this place" }, "."],
                                                ["Questa è tutta ", { em: "l'idea di questo posto" }, "."])} />
                  : <Title parts={c.title} hue={c.hue} />}
              </h1>
              {c.body && (
                <p style={{ margin: "0 0 0.2rem", fontSize: "clamp(1.14rem, 4.4vw, 1.3rem)", lineHeight: 1.55,
                            color: "#3d3833", letterSpacing: "-0.005em" }}>
                  {picked != null && c.kind === "taste"
                    ? <Title hue={c.hue} parts={L(["Every wrong option in here is one of these: ", { em: "named" }, ", and then trained until it is not yours any more."],
                                                  ["Ogni risposta sbagliata qui dentro è una di queste: ", { em: "ha un nome" }, ", e la alleni finché non è più tua."])} />
                    : <Title parts={c.body} hue={c.hue} />}
                </p>
              )}
              {c.steps && (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", marginTop: "0.1rem" }}>
                  {c.steps.map(([a, b], n) => (
                    <motion.div key={a} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + n * 0.12 }}
                      style={{ display: "flex", alignItems: "center", gap: "0.75rem",
                               padding: "0.5rem 0.75rem", borderRadius: 14, background: PAL.card,
                               border: `1px solid ${PAL.bdr}`, boxShadow: "0 3px 10px rgba(60,40,20,0.05)" }}>
                      <span style={{ width: 30, height: 30, borderRadius: 10, flexShrink: 0, display: "grid",
                                     placeItems: "center", background: [PAL.warm, PAL.sage, PAL.sand][n],
                                     color: "#fffdf8", fontFamily: MONO, fontWeight: 800, fontSize: "0.85rem" }}>
                        {n + 1}
                      </span>
                      <span style={{ lineHeight: 1.3 }}>
                        <span style={{ fontFamily: SERIF, fontWeight: 700, fontSize: "clamp(1.1rem, 4.3vw, 1.2rem)", color: ["#b0531f", PAL.sage, "#7d6427"][n] }}>{a}</span>{" "}
                        <span style={{ color: "#3d3833", fontSize: "clamp(1rem, 3.9vw, 1.06rem)" }}>{b}</span>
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
                      <span style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 700, fontSize: "clamp(1.02rem, 4vw, 1.12rem)",
                                     color: col === PAL.sand ? "#7d6427" : col === PAL.warm ? "#b0531f" : col }}>{q}</span>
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

        {/* Stuck to the foot of the screen on a phone. Once the live card
            has been answered it is taller than a phone, and a button that
            has scrolled out of sight is a page that seems to have no way on. */}
        <div className="intro-foot-phone" style={{ width: "calc(100% + 2rem)", maxWidth: "calc(480px + 2rem)", alignSelf: "center",
                      boxSizing: "border-box", padding: "0 1rem", margin: "auto -1rem 0",
                      marginTop: "auto", position: "sticky", bottom: 0, zIndex: 2,
                      paddingBottom: "max(0.4rem, env(safe-area-inset-bottom))",
                      background: `linear-gradient(to bottom, ${PAL.paper}00, ${PAL.paper} 1.4rem)` }}>{footer}</div>
      </div>
    </div>
  )
}
