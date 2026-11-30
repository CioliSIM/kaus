// StaircaseProof.jsx: the one thing on the landing page that the visitor DOES.
//
// WHY IT EXISTS. The landing argues, at length and well, that a formula is
// somebody's discovery that reached the reader as a rule, and that working a
// thing out yourself is a pleasure. Then it asks the reader to take all of
// that on the page's word for nine screens on a phone. That is the one place
// in the whole project where the house rule is broken: everywhere else the
// reader acts first and the name arrives afterwards as a label for what they
// just did. The front door was the exception, and it was the worst place for
// one, because it is the only screen most visitors will ever see.
//
// So the claim is proved rather than asserted, in about fifteen seconds, on
// the most memorised formula in school.
//
// THE OBJECT. 1 + 2 + ... + n is a staircase of blocks. A second staircase,
// turned half way round, is exactly the set of holes in the first, so the two
// together close into a flawless n by (n+1) rectangle with nothing left over
// and nothing missing. One staircase is therefore half of n(n+1), and that is
// the formula, arrived at by looking rather than by being told. The reader
// then drags the number of steps and watches it keep closing, which is the
// difference between one example and a reason.
//
// WHY THIS ONE AND NOT ANOTHER. It needs no prior mathematics at all, which
// matters because the visitor this page is written for is somebody who
// decided years ago that the subject was not for them. It is one tap to the
// payoff, not a drag, because a drag asks for commitment before anything has
// been earned. The surprise is physical: a jagged thing becomes a perfect
// rectangle, and you feel it land before you have read a word about it. And
// it ends on Gauss at nine years old, which is the landing's whole thesis
// with a name and a date on it.
//
// NOTHING HERE IS A DOOR. The page has one way in and it is at the foot of
// the argument, by an explicit decision of Simone's: a visitor who skips the
// only showing of the case never meets the case. The deepest beat of this
// figure therefore leads further INTO the figure (take it to 100) rather than
// out of the page.
import { useState, useEffect, useRef, useId } from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"

// The outline of a staircase of n steps, as one path. Column i runs from
// x = i-1 to x = i and stands i blocks tall inside a rectangle n wide and
// n+1 tall, so the whole figure always has one row of headroom: that spare
// row is the (n+1) in the formula, and it is visible before it is named.
function stairPath(n) {
  const H = n + 1
  let d = `M 0 ${H}`
  for (let i = 1; i <= n; i++) d += ` L ${i - 1} ${H - i} L ${i} ${H - i}`
  return d + ` L ${n} ${H} Z`
}

// ── the figure ──────────────────────────────────────────────────────────────
// Three ways of drawing the same staircase, chosen by how many blocks there
// are, because the point of the last one is that counting has stopped being
// available:
//   up to 14 steps   every block drawn, with a gap, so they are countable
//   up to 30 steps   one rounded column per step, still obviously stepped
//   beyond that      a single silhouette, too fine to count, still closing
function Stair({ n, mode, fill, stroke, op }) {
  const H = n + 1
  if (mode === "blocks") {
    const g = 0.07, out = []
    for (let i = 1; i <= n; i++) for (let k = 1; k <= i; k++)
      out.push(<rect key={`${i}.${k}`} x={i - 1 + g} y={H - k + g}
        width={1 - 2 * g} height={1 - 2 * g} rx={0.16} fill={fill} opacity={op} />)
    return <>{out}</>
  }
  if (mode === "columns") {
    const g = 0.06
    return <>{Array.from({ length: n }, (_, j) => {
      const i = j + 1
      return <rect key={i} x={i - 1 + g} y={H - i + g}
        width={1 - 2 * g} height={i - 2 * g} rx={0.16} fill={fill} opacity={op} />
    })}</>
  }
  return <path d={stairPath(n)} fill={fill} opacity={op} stroke={stroke}
    strokeWidth={0.06} strokeLinejoin="round" />
}

export default function StaircaseProof({ ink, ink2, bdr, warm, sage, sand, warmT, sageT, sandT, dark }) {
  const [n, setN] = useState(7)
  const [fitted, setFitted] = useState(false)
  const [moved, setMoved] = useState(false)
  const [t, setT] = useState(0)          // 0 apart, 1 locked together
  const reduced = useReducedMotion()
  const rid = useId().replace(/:/g, "")
  const liveRef = useRef(null)

  const W = n, H = n + 1
  const total = (n * (n + 1)) / 2
  const mode = n <= 14 ? "blocks" : n <= 30 ? "columns" : "solid"

  // The fit, driven by hand rather than by framer's SVG transform handling:
  // an SVG rotate() carries its own centre as two arguments, which is the one
  // form that needs no transform-box and behaves the same in every engine.
  useEffect(() => {
    if (!fitted) { setT(0); return }
    if (reduced) { setT(1); return }
    let raf = 0, start = 0
    const D = 900
    const step = (now) => {
      if (!start) start = now
      const p = Math.min(1, (now - start) / D)
      // easeOutBack, a little overshoot so it lands rather than arrives
      const c1 = 1.18, c3 = c1 + 1
      setT(1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2))
      if (p < 1) raf = requestAnimationFrame(step); else setT(1)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [fitted, reduced])

  // Everybody gets the punchline. The slider is the better way to arrive at
  // it, because moving it yourself is what turns one example into a reason,
  // but a reader who fits the two staircases and then just looks at them
  // would otherwise never be told what they had found.
  const [patience, setPatience] = useState(false)
  useEffect(() => {
    if (!fitted) return
    const id = setTimeout(() => setPatience(true), 9000)
    return () => clearTimeout(id)
  }, [fitted])
  const payoff = fitted && (moved || patience)

  const s = 0.86 + 0.14 * Math.min(1, t)
  const bTransform =
    `rotate(${180 * t} ${W / 2} ${H / 2}) ` +
    `translate(${W / 2} ${H / 2}) scale(${s}) translate(${-W / 2} ${-H / 2})`

  // The two edge labels live OUTSIDE the rectangle, so the gutter has to
  // grow with the drawing: at 100 steps a fixed half-unit margin is half a
  // percent of the figure and the label lands on top of the blocks.
  const pad = Math.max(0.9, n * 0.08)
  const chip = {
    ...MONO, fontSize: "0.92rem", fontWeight: 800, letterSpacing: "0.06em",
    padding: "0.3rem 0.7rem", borderRadius: 999, whiteSpace: "nowrap",
  }

  function setSteps(v) {
    const k = Math.max(3, Math.min(100, Math.round(v)))
    setN(k)
    if (k !== 7) setMoved(true)
  }

  return (
    <div style={{
      position: "relative", borderRadius: 22, overflow: "hidden",
      border: `2px solid ${sand}4d`, margin: "0 0 1.9rem",
      background: dark
        ? `linear-gradient(150deg, ${warm}14 0%, #16140f 52%, ${sage}16 100%)`
        : `linear-gradient(150deg, ${warm}0f 0%, #fffdf8 52%, ${sage}12 100%)`,
      boxShadow: dark ? "0 10px 40px rgba(0,0,0,0.35)" : `0 10px 34px ${sand}1f`,
    }}>
      <div style={{ padding: "clamp(1.1rem, 4vw, 1.7rem)" }}>

        {/* The frame. Not "a demo" and not "try this": a question, with the
            one promise that matters on a page about memorising. */}
        <div style={{ ...MONO, fontSize: "0.93rem", fontWeight: 800,
          letterSpacing: "0.13em", textTransform: "uppercase", color: sandT,
          marginBottom: "0.55rem" }}>
          Nobody is going to tell you a method
        </div>
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.45rem, 5vw, 1.95rem)",
          fontWeight: 600, letterSpacing: "-0.02em", color: ink, lineHeight: 1.18,
          marginBottom: "0.5rem", textWrap: "balance" }}>
          Add up every whole number from 1 to{" "}
          <span style={{ color: warmT }}>{n}</span>.
        </div>
        <div style={{ fontSize: "clamp(1.02rem, 3.3vw, 1.14rem)", color: ink2,
          lineHeight: 1.6, marginBottom: "1rem" }}>
          {!fitted
            ? <>One column per number, each one a block taller than the last.
                You could count them, and that is the only reason this one is small.</>
            : <>Two staircases close into a rectangle with nothing left over,
                because <strong style={{ color: ink, fontWeight: 700 }}>the second
                one is exactly the gaps in the first</strong>.</>}
        </div>

        {/* ── the drawing ───────────────────────────────────────────────── */}
        <div style={{
          borderRadius: 16, padding: "0.7rem 0.6rem 0.5rem", marginBottom: "0.9rem",
          background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.7)",
          border: `1px solid ${bdr}`,
        }}>
          <svg
            role="img"
            aria-label={fitted
              ? `A staircase of ${n} columns in warm orange, one block taller each time, with a second staircase in green turned halfway round and fitted into it. Together they fill a rectangle ${n} across and ${n + 1} up, with no gaps.`
              : `A staircase of ${n} columns, the first one block tall, the last ${n} blocks tall, with an empty row of headroom above it.`}
            viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ display: "block", margin: "0 auto",
              height: "clamp(192px, 46vw, 276px)", width: "auto", maxWidth: "100%" }}>
            <defs>
              <clipPath id={`sp-${rid}`}>
                <rect x={-pad} y={-pad} width={W + 2 * pad} height={H + 2 * pad} />
              </clipPath>
            </defs>

            {/* The rectangle the two of them are heading for, drawn faintly
                from the start. It is the headroom made visible: the figure
                is n across and n+1 up before anything has been added to it,
                so the +1 in the formula is never a surprise term. */}
            <rect x={0} y={0} width={W} height={H} rx={0.18}
              fill="none" stroke={sand} strokeWidth={0.07}
              strokeDasharray={fitted ? "none" : "0.34 0.3"}
              opacity={fitted ? 0.85 : 0.45}
              style={{ transition: "opacity 0.4s" }} />

            <g clipPath={`url(#sp-${rid})`}>
              <Stair n={n} mode={mode} fill={warm} stroke={warm} op={1} />
              {fitted && (
                <g transform={bTransform} opacity={Math.min(1, 0.25 + t)}>
                  <Stair n={n} mode={mode} fill={sage} stroke={sage} op={1} />
                </g>
              )}
            </g>

            {/* The two edges, named only once the rectangle is real. */}
            {fitted && t > 0.72 && (
              <g opacity={(t - 0.72) / 0.28} style={{ pointerEvents: "none" }}>
                <text x={W / 2} y={H + pad * 0.82} textAnchor="middle"
                  fontSize={Math.max(0.5, H * 0.055)} fontWeight="800"
                  fill={warmT} fontFamily="'DM Mono',monospace">{W}</text>
                <text x={-pad * 0.62} y={H / 2} textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={Math.max(0.5, H * 0.055)} fontWeight="800"
                  fill={sageT} fontFamily="'DM Mono',monospace"
                  transform={`rotate(-90 ${-pad * 0.62} ${H / 2})`}>{H}</text>
              </g>
            )}
          </svg>
        </div>

        {/* ── the one control, until it has been pressed ────────────────── */}
        <AnimatePresence initial={false} mode="wait">
          {!fitted ? (
            <motion.div key="go" exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}>
              <button type="button" onClick={() => setFitted(true)}
                style={{
                  display: "inline-flex", alignItems: "center", gap: "0.7rem",
                  border: "none", cursor: "pointer", borderRadius: 999,
                  padding: "0.82rem 1.4rem 0.82rem 1.1rem",
                  background: warm, color: "#fff",
                  boxShadow: `0 8px 24px ${warm}4d`,
                  fontFamily: SERIF, fontSize: "clamp(1.08rem, 3.6vw, 1.2rem)",
                  fontWeight: 700, letterSpacing: "-0.01em",
                }}>
                <span aria-hidden="true" style={{
                  width: 30, height: 30, borderRadius: 9, flexShrink: 0,
                  background: "rgba(255,255,255,0.2)",
                  display: "inline-flex", alignItems: "center",
                  justifyContent: "center" }}>
                  <svg viewBox="0 0 12 12" width="17" height="17">
                    <path d="M1 11 L1 9 L4 9 L4 6 L7 6 L7 3 L10 3 L10 11 Z"
                      fill="#fff" opacity="0.95" />
                  </svg>
                </span>
                Drop a second staircase in
              </button>
              <div style={{ ...MONO, fontSize: "0.92rem", color: ink2,
                marginTop: "0.6rem", letterSpacing: "0.02em" }}>
                one tap, and then it is yours to play with
              </div>
            </motion.div>
          ) : (
            <motion.div key="out" initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.5 }}>

              {/* What the rectangle reads, in the order you would read it off
                  the picture: across, up, the two multiplied, and your half. */}
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center",
                gap: "0.45rem", marginBottom: "0.85rem" }}>
                <span style={{ ...chip, color: warmT,
                  background: `${warm}1a`, border: `1.5px solid ${warm}59` }}>{n} across</span>
                <span style={{ ...MONO, color: ink2, fontWeight: 800 }}>×</span>
                <span style={{ ...chip, color: sageT,
                  background: `${sage}1a`, border: `1.5px solid ${sage}59` }}>{n + 1} up</span>
                <span style={{ ...MONO, color: ink2, fontWeight: 800 }}>=</span>
                <span style={{ ...chip, color: ink,
                  background: `${sand}1f`, border: `1.5px solid ${sand}66` }}>
                  {(n * (n + 1)).toLocaleString("en-GB")} blocks
                </span>
              </div>
              <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 700,
                color: ink2, letterSpacing: "0.02em", marginBottom: "0.7rem" }}>
                and one staircase is half of that
              </div>

              <div ref={liveRef} aria-live="polite" style={{
                fontFamily: SERIF, fontSize: "clamp(1.6rem, 6vw, 2.3rem)",
                fontWeight: 800, letterSpacing: "-0.02em", color: ink,
                lineHeight: 1.15, marginBottom: "1rem" }}>
                1 + 2 + … + {n} ={" "}
                <span style={{ color: warmT }}>{total.toLocaleString("en-GB")}</span>
              </div>

              {/* ── the slider: one example is not a reason ─────────────── */}
              <div style={{ borderTop: `1px dashed ${bdr}`, paddingTop: "0.9rem" }}>
                <label htmlFor={`steps-${rid}`} style={{ ...MONO, display: "block",
                  fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.12em",
                  textTransform: "uppercase", color: sandT, marginBottom: "0.45rem" }}>
                  Change the number of steps
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8rem",
                  flexWrap: "wrap" }}>
                  <input id={`steps-${rid}`} type="range" min={3} max={100} step={1}
                    value={n}
                    onChange={e => setSteps(+e.target.value)}
                    aria-valuetext={`${n} steps, adding to ${total}`}
                    style={{ flex: "1 1 190px", minWidth: 150, accentColor: warm,
                      height: 26, cursor: "pointer" }} />
                  <button type="button" onClick={() => setSteps(100)}
                    style={{ ...MONO, fontSize: "0.92rem", fontWeight: 800,
                      letterSpacing: "0.06em", cursor: "pointer",
                      padding: "0.42rem 0.85rem", borderRadius: 999,
                      color: n === 100 ? "#fff" : sageT,
                      background: n === 100 ? sage : `${sage}14`,
                      border: `1.5px solid ${sage}66` }}>
                    take it to 100
                  </button>
                </div>
                <div style={{ fontSize: "clamp(1rem, 3.2vw, 1.1rem)", color: ink2,
                  lineHeight: 1.6, marginTop: "0.6rem" }}>
                  {n > 30
                    ? <>Far too many to count now, and the rectangle closes exactly
                        the same way.</>
                    : <>It closes at every single one. That is the difference between
                        an example and a reason.</>}
                </div>
              </div>

              {/* ── the payoff ─────────────────────────────────────────── */}
              <AnimatePresence>
                {payoff && (
                  <motion.div key="gauss"
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                    style={{ marginTop: "1.1rem", paddingTop: "1rem",
                      borderTop: `2px solid ${warm}40` }}>
                    <div style={{ fontSize: "clamp(1.04rem, 3.4vw, 1.17rem)",
                      color: ink, lineHeight: 1.72 }}>
                      This is handed over in school as{" "}
                      {/* nowrap: at 390 it broke after the plus and left
                          "1) / 2" starting the next line, which is a
                          formula cut in half on the one page that is
                          arguing formulas deserve better. */}
                      <strong style={{ ...MONO, color: warmT, fontWeight: 800,
                        fontSize: "1.06em", whiteSpace: "nowrap" }}>n(n + 1) / 2</strong>,
                      to be kept.
                      <br /><br />
                      Carl Friedrich Gauss was nine when a teacher set his class to add
                      up 1 to 100, to buy himself a quiet hour. Gauss put his slate down
                      after a few seconds with one number on it, and the number was{" "}
                      <strong style={{ color: ink, fontWeight: 800 }}>5050</strong>.
                      Two centuries of retelling have moved the details of that
                      afternoon about, and the arithmetic has not moved at all: there is
                      no way to that number in a few seconds by adding.{" "}
                      <strong style={{ color: sageT, fontWeight: 700 }}>He had seen the
                      rectangle.</strong>
                    </div>
                    <div style={{ ...MONO, fontSize: "0.95rem", color: ink2,
                      letterSpacing: "0.02em", marginTop: "0.9rem",
                      paddingTop: "0.75rem", borderTop: `1px dashed ${bdr}` }}>
                      That is the whole of what is below, twenty-two times over.
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
