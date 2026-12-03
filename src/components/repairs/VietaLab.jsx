import { L as tr, isIt } from "../lang"
// VietaLab.jsx: the machine for every mistake about what the roots do to
// the coefficients.
//
// Two roots that can be dragged, a leading coefficient that can be changed,
// and the expansion written out at every step so the two relations are never
// recalled, only read:
//
//   a(x − r₁)(x − r₂)  =  a·x²  −  a(r₁ + r₂)·x  +  a·r₁r₂
//
// The minus sign in front of the sum is the single most expensive character
// in this chapter, and here it is not a rule to remember: it is visibly the
// result of multiplying two brackets that each already contain a minus. The
// leading coefficient is in the same picture for the same reason, because a
// reader who has only ever seen a = 1 has no way to know which of the two
// relations it touches. It touches both.
import { useCallback, useEffect, useRef, useState } from "react"
import { motion } from "framer-motion"

const MONO = { fontFamily: "'DM Mono',monospace" }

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

function fmt(n, d = 2) {
  const r = Math.round(n * 10 ** d) / 10 ** d
  if (Object.is(r, -0)) return "0"
  const t = String(r).replace("-", "\u2212")
  return isIt() ? t.replace(".", ",") : t
}
const signed = n => (n < 0 ? `− ${fmt(Math.abs(n), 1)}` : `+ ${fmt(n, 1)}`)
const bracket = r => (r < 0 ? `(x + ${fmt(Math.abs(r), 1)})` : `(x − ${fmt(r, 1)})`)

export default function VietaLab({ start = { r1: -1, r2: 3 }, withA = false, task = null,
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
  // The sum and the product are the working rather than the answer, so they
  // wore the grey text colour and their chips read as switched off. Sand is
  // the palette's neutral accent, which is a different thing from grey.
  const SAND = dark ? "#c9a227" : "#a8893e"
  const [r1, setR1] = useState(start.r1)
  const [r2, setR2] = useState(start.r2)
  const [a, setA] = useState(start.a || 1)
  const [solved, setSolved] = useState(false)
  const svgRef = useRef(null)
  const drag = useRef(null)

  const S = r1 + r2, P = r1 * r2
  const B = -a * S, C = a * P

  const narrow = useNarrow()
  const F = narrow ? 1.9 : 1
  // THE LINE HAS TO CONTAIN THE ROOTS IT IS HANDED. A task that opens on the
  // naive factorisation of 12 opens with a root at 12, and a line that stops
  // at 7 drew that root nowhere, printed its label off the edge of the
  // drawing, and told the reader to drag either root while showing one.
  const HI = Math.max(7, Math.ceil(Math.max(Math.abs(start.r1), Math.abs(start.r2)) + 1))
  const LO = -HI
  // Past seven a tick per unit is a grey comb, so the labels thin out while
  // the line keeps its full reach.
  const tick = HI <= 7 ? 1 : Math.ceil(HI / 7)
  const W = 680, H = 92 * F, padX = 34
  const X = useCallback(v => padX + ((v - LO) / (HI - LO)) * (W - padX * 2), [LO, HI])
  const toValue = px => {
    const v = LO + ((px - padX) / (W - padX * 2)) * (HI - LO)
    return Math.max(LO, Math.min(HI, Math.round(v * 2) / 2))
  }
  const pointerTo = e => {
    const svg = svgRef.current
    if (!svg || !drag.current) return
    const r = svg.getBoundingClientRect()
    const v = toValue(((e.clientX - r.left) / r.width) * W)
    if (drag.current === 1) setR1(v); else setR2(v)
  }
  const grab = which => e => {
    drag.current = which
    try { e.target.setPointerCapture(e.pointerId) } catch {}
    pointerTo(e)
  }
  const onMove = e => { if (drag.current) pointerTo(e) }
  const onUp = e => { drag.current = null; try { e.target.releasePointerCapture(e.pointerId) } catch {} }

  // Close enough that one label would be printed over the other.
  const near = Math.abs(X(r1) - X(r2)) < 108 * F

  const want = task && task.want
  const hit = !want ? false
    : (want.sum === undefined || Math.abs(S - want.sum) < 1e-6)
      && (want.product === undefined || Math.abs(P - want.product) < 1e-6)
      && (want.b === undefined || Math.abs(B - want.b) < 1e-6)
      && (want.c === undefined || Math.abs(C - want.c) < 1e-6)
  useEffect(() => { if (hit && !solved) setSolved(true) }, [hit, solved])

  // These are the readings that move while the reader drags a root, and they
  // were set at caption size on a four per cent tint, which is how a live
  // number ends up looking like a disabled field. The value is now the biggest
  // thing in its chip and the chip carries a rail in its own colour, so the
  // two that are the answer can be told from the two that are the working
  // without reading either.
  const Chip = ({ label, value, col, big }) => (
    <div style={{ flex: "1 1 130px", minWidth: 0, borderRadius: 13,
                  borderRight: `1.5px solid ${col}44`, borderBottom: `1.5px solid ${col}44`, borderLeft: `1.5px solid ${col}44`, borderTop: `4px solid ${col}`,
                  background: dark ? `linear-gradient(160deg, ${col}2a, ${COL.card} 70%)`
                                   : `linear-gradient(160deg, ${col}1e, ${COL.card} 70%)`,
                  boxShadow: dark ? "none" : `0 4px 14px ${col}1a`,
                  padding: "0.6rem 0.85rem 0.75rem" }}>
      <div style={{ ...MONO, fontSize: "0.76rem", fontWeight: 800, letterSpacing: "0.14em",
                    textTransform: "uppercase", color: col, marginBottom: "0.3rem" }}>
        {label}
      </div>
      <div style={{ ...MONO, fontSize: big ? "1.4rem" : "1.22rem", fontWeight: 800,
                    color: COL.ink, lineHeight: 1.3, letterSpacing: "-0.01em" }}>
        {value}
      </div>
    </div>
  )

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
                    padding: "0.9rem 0.9rem 1rem", marginBottom: "1rem" }}>
        <div style={{ ...MONO, fontSize: "0.86rem", fontWeight: 800, letterSpacing: "0.14em",
                      textTransform: "uppercase", color: COL.ink2, padding: "0 0.3rem 0.5rem" }}>{tr(<>
          drag either root
        </>, <>trascina una delle radici</>)}</div>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label={tr(`Two roots at ${fmt(r1)} and ${fmt(r2)}.`, `Due radici, in ${fmt(r1)} e ${fmt(r2)}.`)}
          style={{ width: "100%", height: "auto", display: "block", touchAction: "none" }}
          onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
          <line x1={padX} x2={W - padX} y1={46 * F} y2={46 * F} stroke={COL.ink2} strokeWidth={2 * F}
            strokeOpacity="0.5" />
          {Array.from({ length: Math.floor((HI - LO) / tick) + 1 }, (_, k) => LO + k * tick).map(t => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={41 * F} y2={51 * F} stroke={COL.ink2} strokeWidth={1.5 * F}
                strokeOpacity="0.45" />
              <text x={X(t)} y={69 * F} textAnchor="middle" style={{ ...MONO, fontSize: 12 * F }}
                fill={COL.ink2}>{fmt(t)}</text>
            </g>
          ))}
          {[[r1, 1, COL.warm], [r2, 2, COL.sage]].map(([r, which, c]) => (
            <g key={which} style={{ cursor: "ew-resize" }} onPointerDown={grab(which)}>
              <circle cx={X(r)} cy={46 * F} r={16 * F} fill="transparent" />
              <motion.circle cx={X(r)} cy={46 * F} r={10 * F} fill={c} stroke={COL.card} strokeWidth={3 * F}
                animate={{ scale: hit ? [1, 1.15, 1] : 1 }} transition={{ duration: 0.4 }} />
              {/* Two roots a half apart put their two labels in the same
                  place, and "r1 = −1" sat on top of "r2 = 1". When they
                  close up, the labels step aside rather than overlap: the
                  first ends where the second begins. */}
              <text x={X(r) + (near ? (which === 1 ? -9 * F : 9 * F) : 0)} y={24 * F}
                textAnchor={near ? (which === 1 ? "end" : "start") : "middle"}
                style={{ ...MONO, fontSize: 13.5 * F, fontWeight: 800 }} fill={c}>
                r{which} = {fmt(r, 1)}
              </text>
            </g>
          ))}
        </svg>

        {withA && (
          <div style={{ padding: "0.5rem 0.3rem 0" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem",
                          marginBottom: "0.3rem" }}>
              {tr(<><span style={{ ...MONO, fontSize: "1.05rem", fontWeight: 800, color: COL.warm }}>a</span>
              <span style={{ ...MONO, fontSize: "1.15rem", fontWeight: 800, color: COL.ink }}>
                {fmt(a, 1)}
              </span>
              <span style={{ ...MONO, fontSize: "0.82rem", color: COL.ink2, marginLeft: "auto" }}>
                it multiplies both relations, not one
              </span></>, <><span style={{ ...MONO, fontSize: "1.05rem", fontWeight: 800, color: COL.warm }}>a</span><span style={{ ...MONO, fontSize: "1.15rem", fontWeight: 800, color: COL.ink }}>{fmt(a, 1)}</span><span style={{ ...MONO, fontSize: "0.82rem", color: COL.ink2, marginLeft: "auto" }}>moltiplica entrambe le relazioni, non una sola</span></>)}
            </div>
            <input type="range" min={-3} max={3} step={1}
              value={a} onChange={e => setA(Number(e.target.value) || 1)}
              aria-label={tr(`leading coefficient a, currently ${a}`, `coefficiente direttore a, adesso ${a}`)}
              style={{ width: "100%", accentColor: COL.warm, height: 26, cursor: "pointer" }} />
          </div>
        )}
      </div>

      {/* the expansion, one line at a time, so the minus in front of the
          sum is never a rule but always the thing that just happened */}
      <div style={{ borderRadius: 16, border: `1.5px solid ${COL.bdr}`,
                    background: dark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)",
                    padding: "0.9rem 1rem 1rem", marginBottom: "1rem" }}>
        <div style={{ ...MONO, fontSize: "clamp(1.02rem,3vw,1.2rem)", fontWeight: 800,
                      color: COL.ink, lineHeight: 2 }}>
          <div>
            {withA && a !== 1 ? `${fmt(a, 1)} ` : ""}{bracket(r1)}{bracket(r2)}
          </div>
          {/* the middle step only exists when there is something to
              distribute. With a = 1 it is the same line twice, which reads
              as a mistake. */}
          {withA && a !== 1 && (
            <div style={{ color: COL.ink2 }}>
              = {fmt(a, 1)}( x² {signed(-S)}x {signed(P)} )
            </div>
          )}
          <div>
            = {fmt(a, 1) === "1" ? "" : `${fmt(a, 1)}`}x²{" "}
            <span style={{ color: COL.warm }}>{signed(B)}x</span>{" "}
            <span style={{ color: COL.sage }}>{signed(C)}</span>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        <Chip label={tr("sum of roots", "somma delle radici")} value={`${fmt(r1, 1)} + ${fmt(r2, 1)} = ${fmt(S, 1)}`}
          col={SAND} />
        <Chip label={tr("product of roots", "prodotto delle radici")} value={`${fmt(r1, 1)} × ${fmt(r2, 1)} = ${fmt(P, 1)}`}
          col={SAND} />
        <Chip label={tr("b, the x coefficient", "b, il coefficiente della x")} value={`−a(sum) = ${fmt(B, 1)}`} col={COL.warm} big />
        <Chip label={tr("c, the constant", "c, il termine noto")} value={`a(product) = ${fmt(C, 1)}`} col={COL.sage} big />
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
