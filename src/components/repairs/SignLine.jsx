import { L as tr, isIt } from "../lang"
// SignLine.jsx: the machine for every mistake about WHERE a factor changes
// sign.
//
// This is the first of the repair machines, and it exists because a whole
// family of this project's named mistakes are the same mistake wearing
// different clothes: (x − 2) read as vanishing at −2, a product assumed to
// keep one sign across the whole line, an endpoint kept by a strict
// inequality, one arm of a two-sided answer forgotten. Every one of them
// dissolves the moment somebody drags a point along the line and watches
// each bracket's own value change sign under their hand.
//
// Nothing here is a diagram of an idea. The numbers are evaluated live from
// the factors the belief is actually about, so the reader is not being shown
// that the rule is true, they are watching it be true at whatever x they put
// their finger on.
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { motion } from "framer-motion"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"

// The one media query these machines need. The figures are SVG, and CSS
// cannot reach inside an SVG's coordinate system: at phone width the whole
// box is drawn into about 340 real pixels, so a 13 unit label renders at six
// and a half. Everything that is ink rather than layout is multiplied by F
// instead, which keeps a label the same physical size at both ends.
function useNarrow(px = 620) {
  const [narrow, setNarrow] = useState(() => {
    try { return window.matchMedia(`(max-width:${px}px)`).matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia(`(max-width:${px}px)`) } catch { return }
    const on = e => setNarrow(e.matches)
    setNarrow(mq.matches)
    try { mq.addEventListener("change", on) } catch { mq.addListener(on) }
    return () => { try { mq.removeEventListener("change", on) } catch { mq.removeListener(on) } }
  }, [px])
  return narrow
}

// a factor is { text, root, slope }: slope is 1 unless the factor is written
// with a negative coefficient, e.g. (3 − x), where it is -1 and the sign
// pattern is the mirror image. Everything downstream reads valueOf(), never
// the text, so the two can never disagree.
function valueOf(f, x) { return (f.slope === undefined ? 1 : f.slope) * (x - f.root) }

function fmt(n) {
  const r = Math.round(n * 100) / 100
  if (Object.is(r, -0)) return "0"
  const t = String(r).replace("-", "\u2212")
  return isIt() ? t.replace(".", ",") : t
}

// ── the bar that makes the number a thing you can watch ────────────────────
// The three rows under the figure carried a number each and nothing else, so
// a drag changed three strings of digits and the room looked still. Each row
// now carries its own value as a length either side of zero, scaled by the
// most that bracket can be worth anywhere on this line, so dragging moves
// four bars at once and the product's bar visibly follows the other two.
function ValueBar({ pct, col, ink2 }) {
  const w = Math.min(1, Math.abs(pct)) * 50
  return (
    <div style={{ position: "relative", height: 7, borderRadius: 999, marginTop: "0.45rem",
                  background: `${ink2}1f`, overflow: "hidden" }}>
      <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: 0, bottom: 0,
        width: 1.5, marginLeft: -0.75, background: `${ink2}59` }} />
      <motion.div aria-hidden="true"
        animate={{ width: `${w}%`, left: pct < 0 ? `${50 - w}%` : "50%" }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
        style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 999,
                 background: col }} />
    </div>
  )
}

export default function SignLine({ factors = [], expr = "", task = null, domain = null,
                                   dark = false, ink, ink2, bdr, card, warm, sage, bad }) {
  const COL = {
    ink: ink || (dark ? "#e8e0d4" : "#1a1814"),
    ink2: ink2 || (dark ? "#9e9080" : "#4a4540"),
    bdr: bdr || (dark ? "#2a2620" : "#ddd5c8"),
    card: card || (dark ? "#161410" : "#ffffff"),
    warm: warm || (dark ? "#d4703a" : "#c8602a"),
    sage: sage || (dark ? "#4a8070" : "#2d5a4e"),
    bad: bad || (dark ? "#cf6a5e" : "#a3362c"),
  }
  // WHITE ON THE WARM ACCENT NEEDS THE ACCENT WALKED DOWN FIRST. The handle
  // and its chip were drawn in flat ink, which is the one colour on this
  // page that belongs to type rather than to the project, and it made the
  // liveliest thing in the room look like a scrollbar. They are warm now,
  // and the chip carries white on the deepened warm the tabs already use.
  COL.hand = dark ? "#b55524" : "#a24c1c"
  const roots = factors.map(f => f.root)
  // A belief may name the span itself, because the line has to contain
  // whatever its task tells the reader to stand on. See root-sign-from-
  // bracket, whose first instruction was to drag x to a number the line did
  // not reach.
  const lo = domain ? domain[0] : Math.min(...roots) - 2.4
  const hi = domain ? domain[1] : Math.max(...roots) + 2.4
  const [x, setX] = useState(() => {
    // start away from every root, so the first drag is the reader's own move
    // and not at the very end of it either: the handle wears a halo until
    // it is first moved, and at the last tenth of the line that halo is
    // drawn half outside the frame.
    const start = Math.min(Math.max(...roots) + 1.4, hi - 1.2)
    return Math.round(start * 10) / 10
  })
  const [bands, setBands] = useState(false)
  // The halo under the handle breathes until the reader moves it once. A
  // figure whose only instruction is a grey line of mono underneath it is a
  // figure most people scroll past, and this one is the whole room.
  const [touched, setTouched] = useState(false)
  const [solved, setSolved] = useState(false)
  const svgRef = useRef(null)
  const dragging = useRef(false)

  const narrow = useNarrow()
  const F = narrow ? 1.9 : 1
  const W = 680, H = 132 * F, padX = 34
  const X = useCallback(v => padX + ((v - lo) / (hi - lo)) * (W - padX * 2), [lo, hi])
  const toValue = useCallback(px => {
    const v = lo + ((px - padX) / (W - padX * 2)) * (hi - lo)
    const r = Math.max(lo, Math.min(hi, Math.round(v * 10) / 10))
    // Snap to a root when the finger is close to one. Several of these tasks
    // ask the reader to stand exactly ON a root, and a tenth of a unit of
    // precision with a thumb on a phone would turn the point of the exercise
    // into a test of motor control.
    for (const rt of roots) if (Math.abs(r - rt) <= 0.15) return rt
    return r
  }, [lo, hi, roots])

  const vals = factors.map(f => valueOf(f, x))
  const product = vals.reduce((a, b) => a * b, 1)
  const atRoot = vals.some(v => Math.abs(v) < 1e-9)
  const sign = atRoot ? 0 : product > 0 ? 1 : -1

  // every sign change on the line, in order, so the bands and the verdict are
  // computed from the same crossings rather than from an assumption about how
  // many there are
  const cuts = useMemo(() => [...new Set(roots)].sort((a, b) => a - b), [roots])
  const segments = useMemo(() => {
    const edges = [lo, ...cuts, hi]
    const out = []
    for (let i = 0; i < edges.length - 1; i++) {
      const mid = (edges[i] + edges[i + 1]) / 2
      const p = factors.reduce((a, f) => a * valueOf(f, mid), 1)
      out.push({ from: edges[i], to: edges[i + 1], sign: p > 0 ? 1 : -1 })
    }
    return out
  }, [cuts, factors, lo, hi])

  const want = task && task.want
  const hit = want === "negative" ? sign < 0
    : want === "positive" ? sign > 0
    : want === "zero" ? sign === 0 : false
  useEffect(() => { if (hit && !solved) setSolved(true) }, [hit, solved])

  const pointerTo = e => {
    const svg = svgRef.current
    if (!svg) return
    const r = svg.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setX(toValue(px))
  }
  const onDown = e => { dragging.current = true; setTouched(true); try { e.target.setPointerCapture(e.pointerId) } catch {} ; pointerTo(e) }
  const onMove = e => { if (dragging.current) pointerTo(e) }
  const onUp = e => { dragging.current = false; try { e.target.releasePointerCapture(e.pointerId) } catch {} }
  const onKey = e => {
    const step = e.shiftKey ? 0.1 : 0.5
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") setTouched(true)
    if (e.key === "ArrowLeft") { e.preventDefault(); setX(v => Math.max(lo, Math.round((v - step) * 10) / 10)) }
    if (e.key === "ArrowRight") { e.preventDefault(); setX(v => Math.min(hi, Math.round((v + step) * 10) / 10)) }
  }

  const signCol = s => s === 0 ? COL.ink2 : s > 0 ? COL.sage : COL.bad
  const signWord = s => s === 0 ? "zero" : s > 0 ? tr("positive", "positiva") : tr("negative", "negativa")

  return (
    <div>
      {/* The one instruction in the room, and it was a pale strip with the
          type of a caption in it. It is the sentence the whole room exists to
          have carried out, so it is set as one: a mark that turns from the
          move to a tick the moment the task lands, the words at reading size,
          and a rail down the side in whichever of the two states it is in. */}
      {task && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: "0.8rem",
                      marginBottom: "1rem", padding: "0.9rem 1.15rem 1rem",
                      borderRadius: 15,
                      borderTop: `1.5px solid ${hit ? COL.sage : COL.warm}44`, borderRight: `1.5px solid ${hit ? COL.sage : COL.warm}44`, borderBottom: `1.5px solid ${hit ? COL.sage : COL.warm}44`,
                      borderLeft: `5px solid ${hit ? COL.sage : COL.warm}`,
                      background: dark
                        ? `linear-gradient(152deg, ${hit ? COL.sage : COL.warm}26, ${COL.card} 60%)`
                        : `linear-gradient(152deg, ${hit ? COL.sage : COL.warm}1c, ${COL.card} 60%)`,
                      boxShadow: dark ? "none" : `0 5px 16px ${hit ? COL.sage : COL.warm}1a` }}>
          <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 9,
            flexShrink: 0, marginTop: "0.12rem", display: "grid", placeItems: "center",
            background: hit ? COL.sage : COL.warm, color: "#fff", ...MONO,
            fontSize: "0.92rem", fontWeight: 800 }}>
            {hit ? "✓" : "→"}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ ...MONO, fontSize: "0.82rem", fontWeight: 800, letterSpacing: "0.15em",
                          textTransform: "uppercase", color: hit ? COL.sage : COL.warm,
                          marginBottom: "0.3rem" }}>
              {hit ? tr("done", "fatto") : tr("your move", "tocca a te")}
            </div>
            <div style={{ fontSize: "clamp(1.1rem,3.3vw,1.2rem)", color: COL.ink,
                          lineHeight: 1.55 }}>
              {task.say}
            </div>
          </div>
        </div>
      )}

      <div style={{ borderRadius: 16, border: `1.5px solid ${COL.bdr}`, background: COL.card,
                    padding: "1rem 0.9rem 1.1rem", marginBottom: "1rem" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between",
                      gap: "0.6rem", flexWrap: "wrap", padding: "0 0.4rem 0.6rem" }}>
          <span style={{ ...MONO, fontSize: "1.15rem", fontWeight: 800, color: COL.ink }}>
            {expr}
          </span>
          {/* The bands are the best thing this figure does and they were
              behind a grey outline the same weight as a caption. */}
          <motion.button onClick={() => setBands(v => !v)}
            whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}
            style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, cursor: "pointer",
                     background: bands
                       ? `linear-gradient(150deg, ${COL.sage}2e, ${COL.card} 72%)`
                       : `linear-gradient(150deg, ${COL.warm}1f, ${COL.card} 72%)`,
                     border: `1.5px solid ${bands ? COL.sage : COL.warm}66`, borderRadius: 999,
                     padding: "0.38rem 0.9rem", color: bands ? COL.sage : COL.warm,
                     minHeight: 36 }}>
            {bands ? tr("hide the bands", "nascondi le fasce") : tr("show the bands", "mostra le fasce")}
          </motion.button>
        </div>

        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label={tr(`A number line. x is at ${fmt(x)}, where ${expr} is ${signWord(sign)}.`, `Una retta dei numeri. x è in ${fmt(x)}, dove ${expr} è ${signWord(sign)}.`)}
          style={{ width: "100%", height: "auto", display: "block", touchAction: "none",
                   cursor: "ew-resize" }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
          {/* the bands, only when asked for: the reader should find them
              first */}
          {/* THE BANDS WERE THE PALEST THING ON THE FIGURE.
              A twelve per cent wash behind the axis and a thirteen unit
              glyph sitting on top of the tick marks: the one thing in the
              room that answers the question the room is about, drawn
              quieter than the ruler. They are a bar under the line now, at
              a strength you can see across a phone, and the sign sits
              above the axis where nothing else is. */}
          {bands && segments.map((s, i) => (
            <rect key={i} x={X(s.from)} y={52 * F}
              width={Math.max(0, X(s.to) - X(s.from) - 3 * F)} height={9 * F} rx={4.5 * F}
              fill={s.sign > 0 ? COL.sage : COL.bad} fillOpacity={dark ? 0.62 : 0.5} />
          ))}
          {bands && segments.map((s, i) => (
            <text key={`t${i}`} x={(X(s.from) + X(s.to)) / 2} y={33 * F} textAnchor="middle"
              style={{ ...MONO, fontSize: 17 * F, fontWeight: 800 }}
              fill={s.sign > 0 ? COL.sage : COL.bad}>
              {s.sign > 0 ? "+" : "−"}
            </text>
          ))}

          <line x1={padX} x2={W - padX} y1={43 * F} y2={43 * F} stroke={COL.ink2}
            strokeWidth={3.2 * F} strokeOpacity="0.45" strokeLinecap="round" />
          {/* integer ticks */}
          {Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, k) => Math.ceil(lo) + k)
            .map(t => (
              <g key={t}>
                <line x1={X(t)} x2={X(t)} y1={38 * F} y2={48 * F} stroke={COL.ink2} strokeWidth={1.5 * F}
                  strokeOpacity="0.45" />
                <text x={X(t)} y={74 * F} textAnchor="middle" style={{ ...MONO, fontSize: 12 * F }}
                  fill={COL.ink2}>{fmt(t)}</text>
              </g>
            ))}
          {/* the roots, named by the factor that dies there */}
          {factors.map((f, i) => (
            <g key={i}>
              <circle cx={X(f.root)} cy={43 * F} r={7 * F} fill={COL.card} stroke={COL.warm}
                strokeWidth={3 * F} />
              {/* On a phone two roots one unit apart put their labels on
                  top of each other, so they stagger and drop the " = 0"
                  that the circle on the axis already says. */}
              <text x={X(f.root)} y={(narrow ? (i % 2 ? 10 : 25) : 22) * F} textAnchor="middle"
                style={{ ...MONO, fontSize: (narrow ? 12 : 13) * F, fontWeight: 800 }}
                fill={COL.warm}>
                {narrow ? f.text : `${f.text} = 0`}
              </text>
            </g>
          ))}
          {/* the handle. The value chip is clamped inside the frame rather
              than riding the dot off the edge at the ends of the line. */}
          <g>
            <line x1={X(x)} x2={X(x)} y1={26 * F} y2={92 * F} stroke={COL.hand}
              strokeWidth={2 * F} strokeOpacity="0.5" strokeDasharray="3 4" />
            {/* The halo is the only thing on the figure that moves on its
                own, and it stops the moment the reader takes over. */}
            {!touched && (
              <motion.circle cx={X(x)} cy={43 * F} r={13 * F} fill={COL.warm}
                animate={{ scale: [1, 2.1, 1], opacity: [0.4, 0, 0.4] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }} />
            )}
            <motion.circle cx={X(x)} cy={43 * F} r={13 * F} fill={COL.hand} stroke={COL.card}
              strokeWidth={3.5 * F}
              animate={{ scale: hit ? [1, 1.22, 1] : 1 }} transition={{ duration: 0.4 }} />
            {(() => {
              const cx = Math.max(38 * F, Math.min(W - 38 * F, X(x)))
              return (
                <g>
                  <rect x={cx - 36 * F} y={96 * F} width={72 * F} height={26 * F} rx={9 * F}
                    fill={COL.hand} />
                  <text x={cx} y={114 * F} textAnchor="middle"
                    style={{ ...MONO, fontSize: 14 * F, fontWeight: 800 }} fill="#fffdf8">
                    x = {fmt(x)}
                  </text>
                </g>
              )
            })()}
          </g>
        </svg>

        {/* The invitation was a line of grey mono under a figure nobody had
            been told was alive. Same two facts, said as an invitation. */}
        <div tabIndex={0} onKeyDown={onKey} role="slider" aria-valuenow={x}
          aria-valuemin={lo} aria-valuemax={hi} aria-label={tr("position of x", "posizione di x")}
          style={{ display: "flex", alignItems: "center", justifyContent: "center",
                   gap: "0.5rem", flexWrap: "wrap", padding: "0.55rem 0 0",
                   outlineOffset: 3, borderRadius: 10 }}>
          {tr(<><span style={{ ...MONO, fontSize: "0.88rem", fontWeight: 800, color: COL.warm,
                         display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            <span aria-hidden="true">↔</span> drag the dot
          </span>
          <span style={{ ...MONO, fontSize: "0.82rem", color: COL.ink2 }}>
            or press ← →
          </span></>, <><span style={{ ...MONO, fontSize: "0.88rem", fontWeight: 800, color: COL.warm,
                         display: "inline-flex", alignItems: "center", gap: "0.35rem" }}><span aria-hidden="true">↔</span> trascina il punto</span><span style={{ ...MONO, fontSize: "0.82rem", color: COL.ink2 }}>o premi ← →</span></>)}
        </div>
      </div>

      {/* the arithmetic, one row per bracket, evaluated where the reader is
          standing. This is the whole argument: the bracket does not care what
          sign you can see inside it, it cares what it is worth at this x. */}
      <div style={{ display: "grid", gap: "0.5rem" }}>
        {factors.map((f, i) => {
          const v = vals[i]
          const s = Math.abs(v) < 1e-9 ? 0 : v > 0 ? 1 : -1
          return (
            // The rows carried their sign in a three per cent wash, which is
            // not a colour anybody reads. The sign is now a rail down the
            // side as well, and the bracket wears its number: a squared
            // bracket produces two rows with the same text in them, which is
            // correct and looks exactly like a repeat until the two are
            // counted.
            <div key={i} style={{ borderRadius: 13,
                                  borderTop: `1.5px solid ${signCol(s)}3a`, borderRight: `1.5px solid ${signCol(s)}3a`, borderBottom: `1.5px solid ${signCol(s)}3a`,
                                  borderLeft: `5px solid ${signCol(s)}`,
                                  background: dark
                                    ? `linear-gradient(140deg, ${signCol(s)}26, ${COL.card} 64%)`
                                    : `linear-gradient(140deg, ${signCol(s)}1a, ${COL.card} 64%)`,
                                  boxShadow: dark ? "none" : `0 4px 12px ${signCol(s)}14`,
                                  padding: "0.65rem 0.9rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.7rem",
                            flexWrap: "wrap" }}>
              <span aria-hidden="true" style={{ ...MONO, fontSize: "0.72rem", fontWeight: 800,
                             width: 20, height: 20, borderRadius: 6, flexShrink: 0,
                             display: "grid", placeItems: "center", color: signCol(s),
                             border: `1px solid ${signCol(s)}55` }}>
                {i + 1}
              </span>
              <span style={{ ...MONO, fontSize: "1.1rem", fontWeight: 800, color: COL.ink,
                             minWidth: 86 }}>
                {f.text}
              </span>
              <span style={{ ...MONO, fontSize: "1.1rem", color: COL.ink2 }}>=</span>
              <span style={{ ...MONO, fontSize: "1.22rem", fontWeight: 800, color: signCol(s) }}>
                {fmt(v)}
              </span>
              <span style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.1em",
                             textTransform: "uppercase", color: signCol(s), marginLeft: "auto" }}>
                {signWord(s)}
              </span>
              </div>
              <ValueBar pct={v / Math.max(Math.abs(valueOf(f, lo)), Math.abs(valueOf(f, hi)), 1e-6)}
                col={signCol(s)} ink2={COL.ink2} />
            </div>
          )
        })}
        <div style={{ borderRadius: 13, border: `2px solid ${signCol(sign)}`,
                      background: dark
                        ? `linear-gradient(140deg, ${signCol(sign)}38, ${COL.card} 68%)`
                        : `linear-gradient(140deg, ${signCol(sign)}24, ${COL.card} 68%)`,
                      boxShadow: dark ? "none" : `0 6px 18px ${signCol(sign)}24`,
                      padding: "0.8rem 0.9rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem", flexWrap: "wrap" }}>
          {tr(<><span style={{ ...MONO, fontSize: "1.1rem", fontWeight: 800, color: COL.ink,
                         minWidth: 92 }}>
            the product
          </span>
          <span style={{ ...MONO, fontSize: "1.1rem", color: COL.ink2 }}>=</span>
          <span style={{ ...MONO, fontSize: "1.35rem", fontWeight: 800, color: signCol(sign) }}>
            {fmt(product)}
          </span>
          <span style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.1em",
                         textTransform: "uppercase", color: signCol(sign), marginLeft: "auto" }}>
            {signWord(sign)}
          </span></>, <><span style={{ ...MONO, fontSize: "1.1rem", fontWeight: 800, color: COL.ink,
                         minWidth: 92 }}>il prodotto</span><span style={{ ...MONO, fontSize: "1.1rem", color: COL.ink2 }}>=</span><span style={{ ...MONO, fontSize: "1.35rem", fontWeight: 800, color: signCol(sign) }}>{fmt(product)}</span><span style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.1em",
                         textTransform: "uppercase", color: signCol(sign), marginLeft: "auto" }}>{signWord(sign)}</span></>)}
          </div>
          {/* The product's bar is drawn on a square-root scale and the
              brackets' are not, on purpose: a bracket is linear in x, so a
              straight scale is the truth about it, while a product of two
              or three of them runs to thirty at the ends of the line and a
              straight scale leaves it invisible across the middle, which is
              exactly where the reader is working. */}
          <ValueBar col={signCol(sign)} ink2={COL.ink2}
            pct={(() => {
              const mx = Math.max(
                Math.abs(factors.reduce((a, f) => a * valueOf(f, lo), 1)),
                Math.abs(factors.reduce((a, f) => a * valueOf(f, hi), 1)), 1e-6)
              return Math.sign(product) * Math.sqrt(Math.abs(product) / mx)
            })()} />
        </div>
      </div>

      {task && hit && task.then && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          style={{ marginTop: "1rem", borderRadius: "0 14px 14px 0",
                   borderLeft: `5px solid ${COL.sage}`,
                   background: dark ? `${COL.sage}14` : `${COL.sage}0b`,
                   padding: "0.85rem 1.05rem 0.9rem 0.95rem" }}>
          <div style={{ ...MONO, fontSize: "0.88rem", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: COL.sage, marginBottom: "0.4rem" }}>{tr(<>
            and that is the rule
          </>, <>ed è questa la regola</>)}</div>
          <div style={{ fontSize: "1.16rem", color: COL.ink, lineHeight: 1.65 }}>
            {task.then}
          </div>
        </motion.div>
      )}
    </div>
  )
}
