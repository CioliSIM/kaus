// CircleUnrolled.jsx: the first thing a visitor touches on this site.
//
// WHAT IT HAS TO DO, in Simone's words and they are the right ones: take a
// thing the visitor ALREADY KNOWS and show it in a way they have never seen,
// more interesting and more logical and easier than the way they were given
// it. Not a question, because nobody agrees to be examined on arrival. Not a
// worked proof with a story attached, because that is a lesson in a shop
// window. Not a wall of numbers, which is what sank the version before this
// one: the figure was carrying four labels and four live totals and the
// arithmetic got in front of the picture.
//
// So: the area of a circle. Everybody was handed pi r squared and nobody was
// ever shown where it comes from. Cut the disc into wedges, lay them nose to
// tail, and they make a rectangle as tall as the radius and as wide as half
// the way round. Nothing is added, nothing is thrown away, so that rectangle
// IS the circle. The reader drags one control, the number of cuts, and
// watches a round thing become a straight one.
//
// There is not a single number anywhere in the figure, on purpose. The whole
// argument is two shapes and the fact that one turns into the other.
//
// THE GEOMETRY, because it is exact and not a drawing that looks about
// right. With N wedges, each of angle 2s where s = pi/N, a wedge with its
// apex at the origin opening upward has its straight edges ending at
// (±r sin s, −r cos s). The next wedge along is that same wedge turned
// through half a turn about the midpoint of the shared edge, which puts its
// apex at (r sin s, −r cos s) and its tips at (0, 0) and (2r sin s, 0). So
// the horizontal step per wedge is exactly r sin s, the strip is N r sin s
// wide plus one wedge of overhang at each end, and r sin(pi/N) → pi r / N as
// N grows. The dashed outline is the limit, pi r by r, drawn from the first
// frame so the reader watches the pieces close on it rather than being told
// afterwards that they did.
import { useState } from "react"
import { textSafe } from "./PlayCard"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"

const R = 46          // the radius, in viewBox units, for the strip
const RC = 34         // the radius of the little source circle beside it

// One wedge, apex at the origin, opening upward. Upward is negative y here,
// which is why the arc takes sweep flag 0: in a coordinate system with y
// running down, the short way over the top is the negative direction.
function wedgePath(r, s) {
  const x = r * Math.sin(s), y = -r * Math.cos(s)
  return `M 0 0 L ${x.toFixed(3)} ${y.toFixed(3)} A ${r} ${r} 0 0 0 ${(-x).toFixed(3)} ${y.toFixed(3)} Z`
}

export default function CircleUnrolled({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const warmT = textSafe(warm, dark), sageT = textSafe(sage, dark), sandT = textSafe(sand, dark)

  // Even, so the wedges always alternate cleanly, and starting low enough
  // that the first thing on screen is obviously NOT a rectangle yet. The
  // whole of the interaction is the distance between here and the other end.
  const [n, setN] = useState(6)
  const s = Math.PI / n
  const step = R * Math.sin(s)          // the horizontal advance per wedge
  const lim = Math.PI * R               // the width the strip closes on
  const shift = lim / 2 - (step * (n - 1)) / 2
  const closed = n >= 34

  const wedge = wedgePath(R, s)
  const smallWedge = wedgePath(RC, s)

  const fill = (i) => (dark ? warm : warm)
  const op = (i) => (i % 2 ? (dark ? 0.34 : 0.26) : (dark ? 0.17 : 0.12))

  const cap = { ...MONO, fontSize: "max(12.4px, 0.78rem)", letterSpacing: "0.07em", color: ink2,
    textAlign: "center", marginTop: "0.5rem", lineHeight: 1.4 }

  return (
    <div style={{ border: `1px solid ${bdr}`, borderRadius: 24, overflow: "hidden",
      background: dark ? `linear-gradient(120deg, ${warm}12, ${sage}0b)`
                       : `linear-gradient(120deg, ${warm}0b, ${sage}07)` }}>

      {/* Handed over, exactly as school hands it over: one line, grey, with
          no working and no reason, sitting above the thing that explains it. */}
      <div style={{ padding: "1.1rem 1.4rem 1.15rem", display: "flex", flexWrap: "wrap",
        alignItems: "baseline", gap: "0.4rem 1.2rem",
        borderBottom: `1px solid ${bdr}`,
        background: dark ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.4)" }}>
        <div style={{ ...MONO, fontSize: "max(12.4px, 0.76rem)", letterSpacing: "0.2em",
          textTransform: "uppercase", fontWeight: 700, color: ink2 }}>
          Handed to you
        </div>
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.3rem,5vw,1.78rem)",
          fontWeight: 600, color: ink2, lineHeight: 1.35, letterSpacing: "-0.01em" }}>
          area of a circle = <b style={{ color: ink2 }}>&pi;r&sup2;</b>
        </div>
      </div>

      <div style={{ padding: "1.4rem 1.3rem 1.6rem" }}>
        <div style={{ ...MONO, fontSize: "max(12.4px, 0.76rem)", letterSpacing: "0.2em",
          textTransform: "uppercase", fontWeight: 700, color: warmT,
          marginBottom: "0.6rem" }}>
          Yours to cut
        </div>
        <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500,
          fontSize: "clamp(1.3rem,5vw,1.7rem)", color: ink, lineHeight: 1.25,
          marginBottom: "0.3rem", textWrap: "balance" }}>
          Nothing about a circle is straight.
        </div>
        <div style={{ fontFamily: SERIF, fontWeight: 600,
          fontSize: "clamp(1.1rem,4vw,1.4rem)", color: ink, lineHeight: 1.3,
          marginBottom: "1.2rem", textWrap: "balance" }}>
          So what is it doing with a rectangle&rsquo;s area?
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end",
          justifyContent: "center", gap: "0.9rem 1.6rem" }}>

          {/* The source. Without it the strip is a row of shapes from
              nowhere, and the one thing the reader has to believe is that
              these came off that. */}
          <div style={{ flex: "0 0 auto" }}>
            <svg viewBox={`${-RC - 3} ${-RC - 3} ${2 * RC + 6} ${2 * RC + 6}`}
              aria-hidden="true" style={{ width: 104, height: 104, display: "block" }}>
              {/* Every wedge has its apex at the origin, which is the centre
                  of this viewBox, so the disc is built by rotation alone. */}
              {Array.from({ length: n }, (_, i) => (
                <path key={i} d={smallWedge} fill={fill(i)} fillOpacity={op(i)}
                  stroke={warmT} strokeWidth="0.8" strokeOpacity="0.55"
                  transform={`rotate(${((i * 360) / n).toFixed(2)})`}/>
              ))}
            </svg>
            <div style={cap}>the circle,<br/>cut up</div>
          </div>

          {/* The same pieces, nose to tail, inside the rectangle they are
              closing on. The outline is dashed until they have closed on it
              and solid once they have, which is the only thing on this
              figure that ever announces anything. */}
          <div style={{ flex: "1 1 320px", minWidth: 0 }}>
            <svg viewBox={`-18 ${-R - 8} ${lim + 32} ${R + 32}`} aria-hidden="true"
              style={{ width: "100%", height: "auto", display: "block" }}>
              <rect x="0" y={-R} width={lim} height={R} rx="1.5"
                fill="none" stroke={closed ? sageT : ink2}
                strokeOpacity={closed ? 0.9 : 0.4} strokeWidth={closed ? 1.6 : 1}
                strokeDasharray={closed ? "none" : "4 4"} />
              <g transform={`translate(${shift} 0)`}>
                {Array.from({ length: n }, (_, i) => (
                  <path key={i} d={wedge} fill={fill(i)} fillOpacity={op(i)}
                    stroke={warmT} strokeWidth="0.8" strokeOpacity="0.55"
                    transform={i % 2
                      ? `translate(${(i - 1) * step} 0) rotate(180 ${step / 2} ${(-R * Math.cos(s)) / 2})`
                      : `translate(${i * step} 0)`}/>
                ))}
              </g>
              {/* The two sides, named, and only once the pieces have closed
                  on them. Before that they would be labels on a claim that
                  has not been made yet; after it they are the two words the
                  paragraph underneath needs, in the places they refer to.
                  Words, never numbers: a measurement printed here would be
                  one more thing to read and would make the figure look like
                  a worked example, which is the one thing it must not be. */}
              {closed && (
                <g>
                  <text x="-7" y={-R / 2} textAnchor="middle" fill={warmT}
                    fontFamily="'DM Mono',monospace" fontSize="7.5" fontWeight="700"
                    letterSpacing="0.6" transform={`rotate(-90 -7 ${-R / 2})`}>
                    radius
                  </text>
                  <text x={lim / 2} y="15" textAnchor="middle" fill={sageT}
                    fontFamily="'DM Mono',monospace" fontSize="7.5" fontWeight="700"
                    letterSpacing="0.6">
                    half the way round
                  </text>
                </g>
              )}
            </svg>
            <div style={cap}>
              {/* Once the two sides are labelled on the figure itself, a
                  caption that also names them is the same words twice. */}
              {closed
                ? <>the same pieces, now a rectangle</>
                : <>the same pieces, laid nose to tail</>}
            </div>
          </div>
        </div>

        {/* One control, and it is the only thing to do on this page. */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.9rem",
          maxWidth: 420, margin: "1.5rem auto 0" }}>
          <label htmlFor="kaus-slices" style={{ ...MONO, fontSize: "max(12.4px, 0.8rem)", color: ink2,
            letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700,
            whiteSpace: "nowrap" }}>
            cut it finer
          </label>
          <input id="kaus-slices" type="range" min={4} max={48} step={2} value={n}
            onChange={(e) => setN(Number(e.target.value))}
            aria-label="How many pieces the circle is cut into"
            aria-valuetext={`${n} pieces`}
            style={{ flex: 1, minWidth: 0, accentColor: warmT, cursor: "pointer" }} />
        </div>

        <div style={{ fontSize: "clamp(1rem,3.2vw,1.08rem)", color: ink, lineHeight: 1.65,
          marginTop: "1.4rem", maxWidth: 620 }}>
          Nothing was added and nothing was thrown away, so that rectangle{" "}
          <strong style={{ color: ink, fontWeight: 700 }}>is</strong> the circle. It
          stands as tall as the <b style={{ color: warmT }}>radius</b>, and it runs as
          wide as <b style={{ color: sageT }}>half the way round</b>. That is the whole
          of it: a circle covers as much as the radius times half its own edge.{" "}
          <b style={{ color: sandT }}>&pi;r&sup2;</b> is that sentence written short.{" "}
          <strong style={{ color: warmT, fontWeight: 700 }}>It was never a thing to
          remember. It was a thing to see.</strong>
        </div>
      </div>
    </div>
  )
}
