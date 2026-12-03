import { L as tr, isIt } from "../lang"
// ParabolaLab.jsx: the machine for every mistake about a quadratic's shape.
//
// One curve, three handles, and every quantity the chapter argues about
// recomputed on every frame: the discriminant with its sign, the vertex with
// its own arithmetic written out (x = −b/2a, not "b/2a"), the crossings when
// there are any, and the set of x where the expression is positive drawn ON
// THE AXIS rather than described.
//
// It exists because a whole family of named mistakes in this project are
// beliefs about what CANNOT happen: that a discriminant is never negative,
// that a parabola always crosses twice, that the sign of a does not change
// which region answers, that a square plus a positive could still dip below
// zero. Every one of them is a claim the reader can falsify with their own
// thumb in about four seconds, and nothing written in prose does that.
import { useCallback, useEffect, useMemo, useState } from "react"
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

// Every number on this page is read by somebody, so it is set with the real
// minus sign rather than the hyphen JavaScript hands back, and a trailing .0
// never survives to the screen.
function fmt(n, d = 2) {
  const r = Math.round(n * 10 ** d) / 10 ** d
  if (Object.is(r, -0)) return "0"
  const t = String(r).replace("-", "\u2212")
  return isIt() ? t.replace(".", ",") : t
}
// the expression as somebody would actually write it: no 1x², no + 0x
function poly(a, b, c) {
  const t = []
  t.push(a === 1 ? "x\u00b2" : a === -1 ? "\u2212x\u00b2" : `${fmt(a, 1)}x\u00b2`)
  if (Math.abs(b) > 1e-9) {
    t.push(b < 0 ? "\u2212" : "+")
    t.push(Math.abs(b) === 1 ? "x" : `${fmt(Math.abs(b), 1)}x`)
  }
  if (Math.abs(c) > 1e-9) {
    t.push(c < 0 ? "\u2212" : "+")
    t.push(fmt(Math.abs(c), 1))
  }
  return t.join(" ")
}
const sgn = n => (Math.abs(n) < 1e-9 ? 0 : n > 0 ? 1 : -1)

function Slider({ name, value, min, max, step, onChange, col, ink, ink2, dark, note }) {
  return (
    <div style={{ flex: "1 1 180px", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem",
                    marginBottom: "0.3rem" }}>
        <span style={{ ...MONO, fontSize: "1.05rem", fontWeight: 800, color: col }}>{name}</span>
        <span style={{ ...MONO, fontSize: "1.15rem", fontWeight: 800, color: ink }}>
          {fmt(value, 1)}
        </span>
        {note && (
          <span style={{ ...MONO, fontSize: "0.82rem", color: ink2, marginLeft: "auto" }}>
            {note}
          </span>
        )}
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        aria-label={tr(`${name}, currently ${fmt(value, 1)}`, `${name}, adesso ${fmt(value, 1)}`)}
        style={{ width: "100%", accentColor: col, height: 26, cursor: "pointer" }} />
    </div>
  )
}

export default function ParabolaLab({ start = { a: 1, b: -2, c: -3 }, sliders = ["a", "b", "c"],
                                      region = null, task = null, dark = false,
                                      ink, ink2, bdr, card, warm, sage, bad }) {
  const COL = {
    ink: ink || (dark ? "#e8e0d4" : "#1a1814"),
    ink2: ink2 || (dark ? "#9e9080" : "#4a4540"),
    bdr: bdr || (dark ? "#2a2620" : "#ddd5c8"),
    card: card || (dark ? "#161410" : "#ffffff"),
    warm: warm || (dark ? "#d4703a" : "#c8602a"),
    sage: sage || (dark ? "#4a8070" : "#2d5a4e"),
    bad: bad || (dark ? "#cf6a5e" : "#a3362c"),
  }
  // The vertex is neither right nor wrong, so it wore the grey text colour and
  // its tile read as switched off. Sand is the palette's neutral accent and is
  // what every other neutral reading in this app is set in.
  const SAND = dark ? "#c9a227" : "#a8893e"
  const [a, setA] = useState(start.a)
  const [b, setB] = useState(start.b)
  const [c, setC] = useState(start.c)
  const [solved, setSolved] = useState(false)

  // a = 0 is not a parabola, and a slider that can land there turns the whole
  // picture into a line without warning. It steps over zero instead.
  const setAsafe = v => setA(Math.abs(v) < 0.25 ? (v >= 0 ? 0.5 : -0.5) : v)

  const D = b * b - 4 * a * c
  const vx = -b / (2 * a)
  const vy = a * vx * vx + b * vx + c
  const roots = D >= 0
    ? [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].sort((p, q) => p - q)
    : []

  const narrow = useNarrow()
  const F = narrow ? 1.75 : 1
  const W = 680, H = 330 * F, padL = 40 * F, padR = 30 * F, padT = 18 * F, padB = 54 * F
  const XD = 6.5
  const ys = useMemo(() => {
    const out = []
    for (let i = 0; i <= 80; i++) {
      const x = -XD + (i / 80) * 2 * XD
      out.push(a * x * x + b * x + c)
    }
    out.push(vy, 0)
    return out
  }, [a, b, c, vy])
  const yLo = Math.max(-40, Math.min(...ys) - 2)
  const yHi = Math.min(40, Math.max(...ys) + 2)
  const X = useCallback(v => padL + ((v + XD) / (2 * XD)) * (W - padL - padR), [padL, padR])
  const Y = useCallback(v => padT + (1 - (v - yLo) / (yHi - yLo)) * (H - padT - padB),
    [yLo, yHi, padT, padB, H])

  // The Δ card sits where the eye already is. An upward parabola fills both
  // top corners, though, and a card dropped on the curve cuts the stroke in
  // half and reads as a rendering fault, so the card asks the curve which
  // corner it is not using and takes that one.
  const badgeX = useMemo(() => {
    const w = 168 * F, h = 40 * F, top = padT - 2 * F
    const crowding = x0 => {
      let n = 0
      for (let i = 0; i <= 80; i++) {
        const x = -XD + (i / 80) * 2 * XD
        const y = a * x * x + b * x + c
        if (y < yLo || y > yHi) continue
        const px = X(x), py = Y(y)
        if (px >= x0 - 4 * F && px <= x0 + w + 4 * F && py >= top - 4 * F && py <= top + h + 4 * F) n++
      }
      return n
    }
    // Right first, because that is where the card has always been, then the
    // gap between the branches, then left. An upward parabola leaves the
    // middle of the top open; a downward one leaves the corners open.
    const spots = [W - padR - w, (padL + W - padR - w) / 2, padL]
    let best = spots[0], low = crowding(spots[0])
    for (const x0 of spots.slice(1)) {
      const n = crowding(x0)
      if (n < low) { best = x0; low = n }
    }
    return best
  }, [a, b, c, X, Y, yLo, yHi, F, W, padL, padR, padT])

  const vLabelY = (() => {
    const base = Y(vy) + (a > 0 ? 24 * F : -14 * F)
    const ticks = Y(0) + 20 * F
    if (Math.abs(base - ticks) >= 15 * F) return base
    const moved = a > 0 ? ticks + 19 * F : Y(0) - 33 * F
    return Math.min(H - 4 * F, Math.max(12 * F, moved))
  })()

  const path = useMemo(() => {
    const pts = []
    for (let i = 0; i <= 160; i++) {
      const x = -XD + (i / 160) * 2 * XD
      const y = a * x * x + b * x + c
      if (y < yLo - 50 || y > yHi + 50) { pts.push(null); continue }
      pts.push([X(x), Y(y)])
    }
    let d = "", pen = false
    for (const p of pts) {
      if (!p) { pen = false; continue }
      d += `${pen ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)} `
      pen = true
    }
    return d
  }, [a, b, c, X, Y, yLo, yHi])

  // the solution set of the inequality, as intervals on the axis, computed
  // from the sign of the expression rather than from a remembered rule
  const solution = useMemo(() => {
    if (!region) return []
    const wantPos = region === ">0" || region === ">=0"
    const test = v => {
      const y = a * v * v + b * v + c
      return wantPos ? y > 0 : y < 0
    }
    if (!roots.length) return test(0) ? [[-XD, XD]] : []
    if (roots.length === 2 && Math.abs(roots[0] - roots[1]) < 1e-9) {
      return test(roots[0] + 1) ? [[-XD, roots[0]], [roots[0], XD]] : []
    }
    const [r1, r2] = roots
    const out = []
    if (test(r1 - 1)) out.push([-XD, r1])
    if (test((r1 + r2) / 2)) out.push([r1, r2])
    if (test(r2 + 1)) out.push([r2, XD])
    return out
  }, [region, a, b, c, roots])

  const hit = useMemo(() => {
    if (!task) return false
    if (task.kind === "delta") {
      if (task.want === "<0") return D < -0.01
      if (task.want === "=0") return Math.abs(D) < 0.26
      if (task.want === ">0") return D > 0.01
    }
    if (task.kind === "vertex") return Math.abs(vx - task.at) < 0.12
    if (task.kind === "region") {
      if (task.want === "inside") return solution.length === 1
        && solution[0][0] > -XD + 0.01 && solution[0][1] < XD - 0.01
      if (task.want === "outside") return solution.length === 2
      if (task.want === "nothing") return solution.length === 0
      if (task.want === "everything") return solution.length === 1
        && solution[0][0] <= -XD + 0.01 && solution[0][1] >= XD - 0.01
    }
    return false
  }, [task, D, vx, solution])
  useEffect(() => { if (hit && !solved) setSolved(true) }, [hit, solved])

  const dCol = D < 0 ? COL.bad : Math.abs(D) < 1e-9 ? COL.warm : COL.sage
  const dWord = D < 0 ? tr("no real crossings", "nessun attraversamento reale") : Math.abs(D) < 1e-9 ? tr("one, it just touches", "uno, tocca appena")
    : tr("two crossings", "due attraversamenti")

  // These are the whole point of the room: three numbers that move while the
  // reader drags. They were set at the size of a caption on a four per cent
  // tint, which is how a live reading ends up looking like a disabled field.
  // The value is now the largest thing in its tile, the tint carries, and the
  // tile has a rail in its own colour so a reading that has gone green or red
  // can be seen without reading it.
  const Readout = ({ label, children, col }) => (
    <div style={{ flex: "1 1 150px", minWidth: 0, borderRadius: 13,
                  borderRight: `1.5px solid ${col}44`, borderBottom: `1.5px solid ${col}44`, borderLeft: `1.5px solid ${col}44`, borderTop: `4px solid ${col}`,
                  background: dark ? `linear-gradient(160deg, ${col}2a, ${COL.card} 70%)`
                                   : `linear-gradient(160deg, ${col}1e, ${COL.card} 70%)`,
                  boxShadow: dark ? "none" : `0 4px 14px ${col}1a`,
                  padding: "0.6rem 0.85rem 0.75rem" }}>
      <div style={{ ...MONO, fontSize: "0.76rem", fontWeight: 800, letterSpacing: "0.14em",
                    textTransform: "uppercase", color: col, marginBottom: "0.35rem" }}>
        {label}
      </div>
      <div style={{ ...MONO, fontSize: "1.3rem", fontWeight: 800, color: COL.ink,
                    lineHeight: 1.3, letterSpacing: "-0.01em" }}>
        {children}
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
        <div style={{ ...MONO, fontSize: "1.12rem", fontWeight: 800, color: COL.ink,
                      padding: "0 0.3rem 0.5rem" }}>
          y = {poly(a, b, c)}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label={tr(`A parabola. The discriminant is ${fmt(D)}, which means ${dWord}.`, `Una parabola. Il discriminante è ${fmt(D)}, quindi ${dWord}.`)}
          style={{ width: "100%", height: "auto", display: "block" }}>
          {/* the solution set, drawn on the axis where it lives */}
          {solution.map((s, i) => (
            <rect key={i} x={X(s[0])} y={Y(0) - 7 * F} width={Math.max(2, X(s[1]) - X(s[0]))}
              height={14 * F} fill={COL.sage} fillOpacity={dark ? 0.4 : 0.28} rx={3 * F} />
          ))}
          {/* axes */}
          <line x1={padL} x2={W - padR} y1={Y(0)} y2={Y(0)} stroke={COL.ink2} strokeWidth={1.5 * F}
            strokeOpacity="0.55" />
          {X(0) > padL && X(0) < W - padR && (
            <line x1={X(0)} x2={X(0)} y1={padT} y2={H - padB} stroke={COL.ink2} strokeWidth={1.5 * F}
              strokeOpacity="0.3" />
          )}
          {[-6, -4, -2, 2, 4, 6].map(t => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={Y(0) - 4 * F} y2={Y(0) + 4 * F} stroke={COL.ink2}
                strokeWidth={1.5 * F} strokeOpacity="0.4" />
              <text x={X(t)} y={Y(0) + 20 * F} textAnchor="middle"
                style={{ ...MONO, fontSize: 12 * F, paintOrder: "stroke", stroke: COL.card, strokeWidth: 4 * F, strokeLinejoin: "round" }}
                fill={COL.ink2} fillOpacity="0.8">{fmt(t, 0)}</text>
            </g>
          ))}
          {/* the curve */}
          <motion.path d={path} fill="none" stroke={a > 0 ? COL.warm : COL.bad} strokeWidth={3.5 * F}
            strokeLinecap="round" />
          {/* the crossings */}
          {roots.map((r, i) => (
            <g key={i}>
              <circle cx={X(r)} cy={Y(0)} r={7 * F} fill={COL.card} stroke={COL.sage}
                strokeWidth={3 * F} />
              <text x={X(r)} y={Y(0) - 14 * F} textAnchor="middle"
                style={{ ...MONO, fontSize: 12.5 * F, fontWeight: 800, paintOrder: "stroke", stroke: COL.card, strokeWidth: 4 * F, strokeLinejoin: "round" }}
                fill={COL.sage}>
                {fmt(r)}
              </text>
            </g>
          ))}
          {/* the vertex, with its own arithmetic */}
          <g>
            {/* A vertex sitting on the axis wants the same line as the axis
                numbers, and the halo then wipes out whichever tick it lands
                on: "(2, −1)" printed over the 2 it is standing on. When the
                two want one line, the vertex takes the one below. */}
            <line x1={X(vx)} x2={X(vx)} y1={Y(vy)} y2={Y(0)} stroke={COL.ink} strokeWidth={1.5 * F}
              strokeOpacity="0.4" strokeDasharray="3 4" />
            <circle cx={X(vx)} cy={Y(vy)} r={6.5 * F} fill={COL.ink} stroke={COL.card}
              strokeWidth={2.5 * F} />
            <text x={X(vx)} y={vLabelY} textAnchor="middle"
              style={{ ...MONO, fontSize: 12.5 * F, fontWeight: 800, paintOrder: "stroke", stroke: COL.card, strokeWidth: 4 * F, strokeLinejoin: "round" }}
              fill={COL.ink}>
              ({fmt(vx)}{isIt() ? "; " : ", "}{fmt(vy)})
            </text>
          </g>
          {/* the discriminant, where the eye already is */}
          <g>
            <rect x={badgeX} y={padT - 2 * F} width={168 * F} height={40 * F}
              rx={10 * F}
              fill={COL.card} fillOpacity={dark ? 0.94 : 0.96} stroke={`${dCol}55`}
              strokeWidth={1.5 * F} />
            <text x={badgeX + 158 * F} y={padT + 15 * F} textAnchor="end"
              style={{ ...MONO, fontSize: 15 * F, fontWeight: 800 }} fill={dCol}>
              Δ = {fmt(D)}
            </text>
            <text x={badgeX + 158 * F} y={padT + 31 * F} textAnchor="end"
              style={{ ...MONO, fontSize: 11 * F, fontWeight: 700, letterSpacing: "0.07em" }}
              fill={dCol} fillOpacity="0.9">
              {dWord.toUpperCase()}
            </text>
          </g>
        </svg>

        <div style={{ display: "flex", gap: "1.1rem", flexWrap: "wrap", padding: "0.4rem 0.3rem 0" }}>
          {sliders.includes("a") && (
            <Slider name="a" value={a} min={-3} max={3} step={0.5} onChange={setAsafe}
              col={COL.warm} ink={COL.ink} ink2={COL.ink2} dark={dark}
              note={a > 0 ? tr("opens up", "verso l'alto") : tr("opens down", "verso il basso")} />
          )}
          {sliders.includes("b") && (
            <Slider name="b" value={b} min={-8} max={8} step={0.5} onChange={setB}
              col={COL.warm} ink={COL.ink} ink2={COL.ink2} dark={dark} note={tr("slides it sideways", "la sposta di lato")} />
          )}
          {sliders.includes("c") && (
            <Slider name="c" value={c} min={-10} max={10} step={0.5} onChange={setC}
              col={COL.warm} ink={COL.ink} ink2={COL.ink2} dark={dark} note={tr("lifts it", "la alza")} />
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        <Readout label="b² − 4ac" col={dCol}>
          {fmt(b * b)} − {4 * a * c < 0 ? `(${fmt(4 * a * c)})` : fmt(4 * a * c)}{" "}
          = <span style={{ color: dCol }}>{fmt(D)}</span>
        </Readout>
        <Readout label={tr("vertex at −b/2a", "vertice in −b/2a")} col={SAND}>
          −({fmt(b, 1)})/{fmt(2 * a, 1)} = {fmt(vx)}
        </Readout>
        <Readout label={tr("crossings", "attraversamenti")} col={roots.length ? COL.sage : COL.bad}>
          {roots.length === 0 ? tr("none", "nessuno") : roots.length === 2 && Math.abs(roots[0] - roots[1]) < 1e-9
            ? tr(`${fmt(roots[0])} (twice)`, `${fmt(roots[0])} (doppia)`) : roots.map(r => fmt(r)).join(tr("  and  ", "  e  "))}
        </Readout>
        {region && (
          <Readout label={tr(`where it is ${region === "<0" ? "below 0" : "above 0"}`, `dove è ${region === "<0" ? "sotto lo 0" : "sopra lo 0"}`)} col={COL.sage}>
            {solution.length === 0 ? tr("nowhere", "da nessuna parte")
              : solution.map(s => { const A = s[0] <= -XD + 0.01 ? "−∞" : fmt(s[0]), B = s[1] >= XD - 0.01 ? "+∞" : fmt(s[1]); return tr(`${A} to ${B}`, `da ${A} a ${B}`) })
                  .join(tr("   and   ", "   e   "))}
          </Readout>
        )}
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
