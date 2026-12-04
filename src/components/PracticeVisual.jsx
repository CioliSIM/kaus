import { motion } from "framer-motion"
import { L } from "./lang"

// ── PracticeVisual ───────────────────────────────────────────────────────────
// A small library of generic, topic-flavored, gently animated diagrams shown
// above the question text in Practice. These are DECORATIVE: they never try
// to plot a specific question's actual numbers (parsing question text for
// coefficients would be fragile and could render something that looks
// "wrong" for a specific question). Instead each tag gets one honest,
// always-correct generic shape for its topic (a real parabola, a real
// rotating unit circle, a real tangent line to a real curve) so nothing ever
// contradicts the math a student is about to read.
//
// Keyed purely by the `tag` string on a question's `visual` field. Unknown
// or missing tags fall back to VGeneric rather than crashing the session.

// Same warm/sage/sand palette as PracticeSession's P() helper, duplicated
// here rather than imported so this file has no dependency on
// PracticeSession's internals and can never create an import cycle.
function P(dark) {
  return {
    ink:  dark ? "#e8e0d4" : "#1a1814",
    ink2: dark ? "#9e9080" : "#4a4540",
    bg2:  dark ? "#181510" : "#f2ede4",
    bdr:  dark ? "#2a2620" : "#ddd5c8",
    card: dark ? "#1a1714" : "#ffffff",
    warm: dark ? "#d4703a" : "#c8602a",
    sage: dark ? "#4a8070" : "#2d5a4e",
    sand: dark ? "#b89848" : "#a8893e",
  }
}

function hash(str) {
  let h = 0
  const s = String(str ?? "seed")
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}
// Deterministic 0..1 pseudo-random from a seed and index, so the same
// question always renders the same decorative layout instead of jittering
// on every re-render (React re-renders this component often; Math.random()
// here would make the diagram visibly "jump" each time).
function rnd(seed, i) { return (hash(`${seed}-${i}`) % 977) / 977 }
function deg(a) { return (a * Math.PI) / 180 }

// A set of N+1 angle steps around a full circle (0..360 inclusive), used to
// animate a rotating radius or vector by tweening an SVG element's cx/cy or
// x2/y2 attributes through these positions. Framer Motion interpolates
// numeric SVG attributes given as arrays, so this gives a smooth, cheap
// rotation loop with no per-frame JS at all.
function angleSteps(n = 12) {
  const out = []
  for (let i = 0; i <= n; i++) out.push(deg((360 / n) * i))
  return out
}

const VB = "0 0 240 150"
function Frame({ children }) {
  // These are mood illustrations beside a practice question: the question
  // itself carries every word that matters, so naming them would put a
  // second, vaguer description of the same thing in front of a screen reader
  // before the question.
  return (
    <svg viewBox={VB} width="96%" height="96%" aria-hidden="true" focusable="false"
      style={{ display: "block", overflow: "visible" }}>
      {children}
    </svg>
  )
}

// ── Individual diagrams ──────────────────────────────────────────────────────

function VParabola({ pal }) {
  const cx = 120, cy = 118
  const path = `M ${cx - 92} ${cy - 4} Q ${cx} ${cy - 118} ${cx + 92} ${cy - 4}`
  return (
    <Frame>
      <line x1={10} y1={cy} x2={230} y2={cy} stroke={pal.bdr} strokeWidth={1.5} />
      {/* The faint whole shape stays under the drawing hand, so a still
          moment of the loop is never an empty box. */}
      <path d={path} fill="none" stroke={pal.warm} strokeOpacity={0.2} strokeWidth={4}
        strokeLinecap="round" strokeLinejoin="round"/>
      <motion.path d={path} fill="none" stroke={pal.warm} strokeWidth={4} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 2.2, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }} />
      {[cx - 74, cx + 74].map((x, i) => (
        <motion.circle initial={{opacity:0.75}} key={i} cx={x} cy={cy} r={5.5} fill={pal.sage}
          animate={{ scale: [1, 1.5, 1], opacity: [0.75, 1, 0.75] }}
          transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.3 }} />
      ))}
    </Frame>
  )
}

function VNumberline({ pal }) {
  const y = 75
  return (
    <Frame>
      <line x1={20} y1={y} x2={220} y2={y} stroke={pal.ink2} strokeWidth={2} />
      {Array.from({ length: 9 }).map((_, i) => (
        <line key={i} x1={20 + i * 25} y1={y - 6} x2={20 + i * 25} y2={y + 6} stroke={pal.ink2} strokeWidth={1.5} />
      ))}
      <motion.rect initial={{width:75}} y={y - 11} height={22} rx={11} fill={pal.sage} opacity={0.32}
        animate={{ x: [45, 115, 45], width: [75, 95, 75] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }} />
      <motion.circle initial={{cx:45}} cy={y} r={5.5} fill={pal.warm}
        animate={{ cx: [45, 115, 45] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }} />
    </Frame>
  )
}

function VIntersectingLines({ pal }) {
  return (
    <Frame>
      <line x1={20} y1={28} x2={220} y2={122} stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round" />
      <line x1={20} y1={122} x2={220} y2={28} stroke={pal.sage} strokeWidth={3.5} strokeLinecap="round" />
      <motion.circle initial={{opacity:0.7}} cx={120} cy={75} r={6} fill={pal.sand}
        animate={{ scale: [1, 1.7, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 1.5, repeat: Infinity }} />
    </Frame>
  )
}

function VWavyCurve({ pal }) {
  const path = "M 20 100 C 65 15, 100 145, 145 55 S 205 95, 220 45"
  return (
    <Frame>
      {/* The faint whole shape stays under the drawing hand, so a still
          moment of the loop is never an empty box. */}
      <path d={path} fill="none" stroke={pal.warm} strokeOpacity={0.2} strokeWidth={4}
        strokeLinecap="round" strokeLinejoin="round"/>
      <motion.path d={path} fill="none" stroke={pal.warm} strokeWidth={4} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 2.4, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }} />
    </Frame>
  )
}

function VFunctionMachine({ pal }) {
  const boxX = 90, boxY = 40, boxW = 60, boxH = 68
  return (
    <Frame>
      <defs>
        <marker id="fmArrow" markerWidth={8} markerHeight={8} refX={6} refY={3} orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill={pal.ink2} />
        </marker>
      </defs>
      <line x1={18} y1={74} x2={boxX - 6} y2={74} stroke={pal.ink2} strokeWidth={2} markerEnd="url(#fmArrow)" />
      <line x1={boxX + boxW + 6} y1={74} x2={222} y2={74} stroke={pal.ink2} strokeWidth={2} markerEnd="url(#fmArrow)" />
      <rect x={boxX} y={boxY} width={boxW} height={boxH} rx={12} fill={pal.warm} opacity={0.88} />
      <text x={boxX + boxW / 2} y={boxY + boxH / 2 + 7} textAnchor="middle" fontSize={22} fill="#fff"
        fontFamily="'Fraunces',serif">f</text>
      <motion.circle initial={{cx:18,cy:74}} r={6} fill={pal.sand}
        animate={{ cx: [18, boxX - 6, boxX + boxW / 2, boxX + boxW + 6, 222], cy: 74 }}
        transition={{ duration: 2.6, repeat: Infinity, times: [0, 0.22, 0.5, 0.78, 1], ease: "easeInOut" }} />
    </Frame>
  )
}

// A mood picture for a sequence question, so it carries no numbers of any
// question. It used to be seven bare dots blinking in a row, which in a still
// moment (a screenshot, a reader who looks away and back) was three dots
// floating in an empty box and read as a picture that had failed to load.
// Now the row is always all there, each term with its index under it, and a
// hop travels along it term by term: one thing after another, by a rule.
function VSequenceDots({ pal }) {
  const n = 6, x0 = 28, gap = 34, y = 82
  const hop = i => {
    const a = x0 + i * gap + 9, b = x0 + (i + 1) * gap - 9
    return `M ${a} ${y - 6} Q ${(a + b) / 2} ${y - 34} ${b} ${y - 6}`
  }
  return (
    <Frame>
      <line x1={x0 - 14} y1={y + 22} x2={x0 + (n - 1) * gap + 14} y2={y + 22}
        stroke={pal.bdr} strokeWidth={1.2}/>
      {Array.from({ length: n - 1 }).map((_, i) => (
        <motion.path key={`h${i}`} d={hop(i)} fill="none" stroke={pal.sand} strokeWidth={2}
          strokeLinecap="round" strokeDasharray="3 4"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: [0, 1, 1], opacity: [0, 1, 0.35] }}
          transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.18, 1], delay: i * 0.6 }}/>
      ))}
      {Array.from({ length: n }).map((_, i) => (
        <g key={i}>
          <motion.circle cx={x0 + i * gap} cy={y} r={9 + i * 0.6}
            fill={i % 2 === 0 ? pal.warm : pal.sage}
            initial={{ scale: 1 }} animate={{ scale: [1, 1.18, 1] }}
            style={{ transformOrigin: `${x0 + i * gap}px ${y}px` }}
            transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.1, 0.22], delay: i * 0.6 }}/>
          <text x={x0 + i * gap} y={y + 40} textAnchor="middle" fontSize={12} fontWeight={700}
            fontFamily="'DM Mono',monospace" fill={pal.ink2}>
            {"a"}<tspan fontSize={8.5} dy={3}>{i + 1}</tspan>
          </text>
        </g>
      ))}
      <text x={x0 + (n - 1) * gap + 22} y={y + 4} fontSize={16} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={pal.ink2}>{"\u2026"}</text>
    </Frame>
  )
}

function VApproachingPoint({ pal }) {
  const cx = 20, cy = 118, sx = 9, sy = 62
  const fy = x => cy - (1 - 1 / (x + 1)) * sy
  const xs = []
  for (let i = 1; i <= 44; i++) xs.push(i * 0.5)
  const path = "M " + xs.map(x => `${cx + x * sx},${fy(x)}`).join(" L ")
  const samples = [1, 3, 6, 10, 15, 19]
  const dxs = samples.map(x => cx + x * sx)
  const dys = samples.map(fy)
  const targetX = cx + 19 * sx
  return (
    <Frame>
      <line x1={cx} y1={cy} x2={cx + 210} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <line x1={targetX} y1={8} x2={targetX} y2={cy} stroke={pal.warm} strokeDasharray="4 4" strokeWidth={1.5} opacity={0.55} />
      <path d={path} fill="none" stroke={pal.sage} strokeWidth={3} />
      <motion.circle initial={{cx:dxs,cy:dys}} r={5.5} fill={pal.warm}
        animate={{ cx: dxs, cy: dys }} transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }} />
      <circle cx={targetX} cy={dys[dys.length - 1]} r={4} fill={pal.sand} opacity={0.55} />
    </Frame>
  )
}

function VUnitCircle({ pal }) {
  const cx = 120, cy = 78, R = 54
  const steps = angleSteps(16)
  const xs = steps.map(a => cx + R * Math.cos(a))
  const ys = steps.map(a => cy - R * Math.sin(a))
  return (
    <Frame>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke={pal.bdr} strokeWidth={1.5} />
      <line x1={cx - R - 10} y1={cy} x2={cx + R + 10} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <line x1={cx} y1={cy - R - 10} x2={cx} y2={cy + R + 10} stroke={pal.bdr} strokeWidth={1} />
      <motion.line initial={{x1:xs,y1:ys,x2:xs,y2:Array(xs.length).fill(cy)}} stroke={pal.sage} strokeDasharray="3 3" strokeWidth={1.5}
        animate={{ x1: xs, y1: ys, x2: xs, y2: Array(xs.length).fill(cy) }}
        transition={{ duration: 7, repeat: Infinity, ease: "linear" }} />
      <motion.line initial={{x1:xs,y1:ys,x2:Array(xs.length).fill(cx),y2:ys}} stroke={pal.sand} strokeDasharray="3 3" strokeWidth={1.5}
        animate={{ x1: xs, y1: ys, x2: Array(xs.length).fill(cx), y2: ys }}
        transition={{ duration: 7, repeat: Infinity, ease: "linear" }} />
      <motion.line initial={{x2:xs,y2:ys}} x1={cx} y1={cy} stroke={pal.warm} strokeWidth={3}
        animate={{ x2: xs, y2: ys }} transition={{ duration: 7, repeat: Infinity, ease: "linear" }} />
      <motion.circle initial={{cx:xs,cy:ys}} r={5} fill={pal.warm}
        animate={{ cx: xs, cy: ys }} transition={{ duration: 7, repeat: Infinity, ease: "linear" }} />
    </Frame>
  )
}

function VCoordinatePlane({ pal }) {
  const cx = 120, cy = 78
  const ticks = [-3, -2, -1, 0, 1, 2, 3]
  const pts = [{ x: cx + 40, y: cy - 30 }, { x: cx - 55, y: cy + 20 }, { x: cx + 15, y: cy + 35 }]
  const colors = [pal.warm, pal.sage, pal.sand]
  return (
    <Frame>
      {ticks.map(i => (
        <g key={i}>
          <line x1={cx + i * 25} y1={10} x2={cx + i * 25} y2={140} stroke={pal.bdr} strokeWidth={1} />
          <line x1={10} y1={cy + i * 20} x2={230} y2={cy + i * 20} stroke={pal.bdr} strokeWidth={1} />
        </g>
      ))}
      <line x1={10} y1={cy} x2={230} y2={cy} stroke={pal.ink2} strokeWidth={2} />
      <line x1={cx} y1={10} x2={cx} y2={140} stroke={pal.ink2} strokeWidth={2} />
      {pts.map((p, i) => (
        <motion.circle key={i} cx={p.x} cy={p.y} r={6} fill={colors[i]}
          animate={{ scale: [1, 1.35, 1] }} transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.3 }} />
      ))}
    </Frame>
  )
}

function VLogCurve({ pal }) {
  const cx = 18, cy = 122, sx = 30, sy = 28
  const fx = x => cx + x * sx
  const fy = x => cy - Math.log(x) * sy
  const xs = []
  for (let i = 1; i <= 48; i++) xs.push(0.12 + (i / 48) * 6.4)
  const path = "M " + xs.map(x => `${fx(x)},${fy(x)}`).join(" L ")
  const samples = [0.2, 0.6, 1.2, 2, 3.2, 5, 6.4]
  const dxs = samples.map(fx), dys = samples.map(fy)
  return (
    <Frame>
      <line x1={cx} y1={cy} x2={cx + 205} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <line x1={cx} y1={10} x2={cx} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <path d={path} fill="none" stroke={pal.sage} strokeWidth={3} />
      <motion.circle initial={{cx:dxs,cy:dys}} r={5.5} fill={pal.warm}
        animate={{ cx: dxs, cy: dys }} transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }} />
    </Frame>
  )
}

function VGroupingDots({ pal, seed }) {
  const n = 9
  const scattered = Array.from({ length: n }, (_, i) => ({
    x: 30 + rnd(seed, i) * 180, y: 25 + rnd(seed, i + 50) * 95,
  }))
  const centers = [{ x: 72, y: 78 }, { x: 168, y: 78 }]
  const colors = [pal.warm, pal.sage, pal.sand]
  return (
    <Frame>
      {scattered.map((p, i) => {
        const c = centers[i % 2]
        const a = deg((360 / Math.ceil(n / 2)) * Math.floor(i / 2))
        const cxp = c.x + 16 * Math.cos(a), cyp = c.y + 16 * Math.sin(a)
        return (
          <motion.circle initial={{cx:p.x,cy:p.y}} key={i} r={6.5} fill={colors[i % 3]}
            animate={{ cx: [p.x, cxp, p.x], cy: [p.y, cyp, p.y] }}
            transition={{ duration: 5, repeat: Infinity, times: [0, 0.55, 1], ease: "easeInOut", delay: i * 0.06 }} />
        )
      })}
    </Frame>
  )
}

function VSpinner({ pal }) {
  const cx = 120, cy = 80, R = 54
  const colors = [pal.warm, pal.sage, pal.sand, pal.warm, pal.sage, pal.sand]
  const n = colors.length
  const slices = []
  for (let i = 0; i < n; i++) {
    const a0 = deg((360 / n) * i - 90), a1 = deg((360 / n) * (i + 1) - 90)
    const x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0)
    const x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1)
    slices.push(`M ${cx} ${cy} L ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1} Z`)
  }
  return (
    <Frame>
      <motion.g style={{ transformOrigin: `${cx}px ${cy}px` }}
        animate={{ rotate: [0, 360] }} transition={{ duration: 10, repeat: Infinity, ease: "linear" }}>
        {slices.map((d, i) => (
          <path key={i} d={d} fill={colors[i]} opacity={0.85} stroke={pal.card} strokeWidth={1.5} />
        ))}
      </motion.g>
      <circle cx={cx} cy={cy} r={6} fill={pal.ink} />
      <path d={`M ${cx} ${cy - R - 10} L ${cx - 7} ${cy - R + 5} L ${cx + 7} ${cy - R + 5} Z`} fill={pal.ink} />
    </Frame>
  )
}

function VComplexPlane({ pal }) {
  const cx = 120, cy = 80, R = 50
  const steps = angleSteps(10)
  const xs = steps.map(a => cx + R * Math.cos(a))
  const ys = steps.map(a => cy - R * Math.sin(a))
  return (
    <Frame>
      <line x1={20} y1={cy} x2={220} y2={cy} stroke={pal.ink2} strokeWidth={1.5} />
      <line x1={cx} y1={15} x2={cx} y2={145} stroke={pal.ink2} strokeWidth={1.5} />
      <text x={206} y={cy - 6} fontSize={11} fill={pal.ink2} fontFamily="'DM Mono',monospace">Re</text>
      <text x={cx + 6} y={24} fontSize={11} fill={pal.ink2} fontFamily="'DM Mono',monospace">Im</text>
      <motion.line initial={{x2:xs,y2:ys}} x1={cx} y1={cy} stroke={pal.warm} strokeWidth={3}
        animate={{ x2: xs, y2: ys }} transition={{ duration: 6, repeat: Infinity, ease: "linear" }} />
      <motion.circle initial={{cx:xs,cy:ys}} r={5.5} fill={pal.sand}
        animate={{ cx: xs, cy: ys }} transition={{ duration: 6, repeat: Infinity, ease: "linear" }} />
    </Frame>
  )
}

function VTriangleConstruction({ pal }) {
  const A = { x: 40, y: 120 }, B = { x: 190, y: 120 }, C = { x: 118, y: 26 }
  const path = `M ${A.x} ${A.y} L ${B.x} ${B.y} L ${C.x} ${C.y} Z`
  return (
    <Frame>
      {/* The faint whole shape stays under the drawing hand, so a still
          moment of the loop is never an empty box. */}
      <path d={path} fill="none" stroke={pal.warm} strokeOpacity={0.2} strokeWidth={3.5}
        strokeLinecap="round" strokeLinejoin="round"/>
      <motion.path d={path} fill="none" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 2.6, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }} />
      <motion.path initial={{opacity:0}} d={`M ${A.x + 24} ${A.y - 3} A 24 24 0 0 1 ${A.x + 12} ${A.y - 22}`}
        fill="none" stroke={pal.sage} strokeWidth={2.5}
        animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 2.6, repeat: Infinity, times: [0, 0.6, 0.9, 1] }} />
      <motion.path initial={{opacity:0}} d={`M ${B.x - 24} ${B.y - 3} A 24 24 0 0 0 ${B.x - 12} ${B.y - 22}`}
        fill="none" stroke={pal.sand} strokeWidth={2.5}
        animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 2.6, repeat: Infinity, times: [0, 0.6, 0.9, 1] }} />
    </Frame>
  )
}

function VNumberWheel({ pal }) {
  const cx = 120, cy = 78, R = 54, n = 8
  const angles = Array.from({ length: n }, (_, i) => deg(-90 + (360 / n) * i))
  const pts = angles.map(a => ({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }))
  const hx = pts.map(p => p.x); hx.push(pts[0].x)
  const hy = pts.map(p => p.y); hy.push(pts[0].y)
  const times = hx.map((_, i) => i / (hx.length - 1))
  return (
    <Frame>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke={pal.bdr} strokeWidth={1.5} />
      <motion.circle initial={{cx:hx,cy:hy}} r={13} fill={pal.warm} opacity={0.32}
        animate={{ cx: hx, cy: hy }} transition={{ duration: 6, repeat: Infinity, ease: "linear", times }} />
      {pts.map((p, i) => (
        <text key={i} x={p.x} y={p.y + 4} textAnchor="middle" fontSize={12}
          fontFamily="'DM Mono',monospace" fill={pal.ink2}>{i}</text>
      ))}
    </Frame>
  )
}

function VGrowthCurve({ pal }) {
  const cx = 15, cy = 132, sx = 9
  const fy = x => cy - Math.min(118, 4 * Math.pow(1.25, x))
  const xs = []
  for (let i = 0; i <= 22; i++) xs.push(i)
  const path = "M " + xs.map(x => `${cx + x * sx},${fy(x)}`).join(" L ")
  const samples = [0, 4, 8, 12, 16, 20]
  const dxs = samples.map(x => cx + x * sx), dys = samples.map(fy)
  return (
    <Frame>
      <line x1={cx} y1={cy} x2={cx + 205} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <line x1={cx} y1={8} x2={cx} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <path d={path} fill="none" stroke={pal.warm} strokeWidth={3} />
      <motion.circle initial={{cx:dxs,cy:dys}} r={5.5} fill={pal.sand}
        animate={{ cx: dxs, cy: dys }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }} />
    </Frame>
  )
}

function VTracingPoint({ pal }) {
  const cx = 120, cy = 78, ax = 82, ay = 54, n = 48
  const ts = Array.from({ length: n + 1 }, (_, i) => (i / n) * 2 * Math.PI)
  const xs = ts.map(t => cx + ax * Math.sin(2 * t))
  const ys = ts.map(t => cy + ay * Math.sin(3 * t))
  const path = "M " + xs.map((x, i) => `${x},${ys[i]}`).join(" L ") + " Z"
  return (
    <Frame>
      <path d={path} fill="none" stroke={pal.bdr} strokeWidth={1.5} />
      <motion.circle initial={{cx:xs,cy:ys}} r={6} fill={pal.warm}
        animate={{ cx: xs, cy: ys }} transition={{ duration: 6, repeat: Infinity, ease: "linear" }} />
    </Frame>
  )
}

function VCube3D({ pal }) {
  const size = 64, half = size / 2
  const face = (transform, bg) => ({
    position: "absolute", width: size, height: size, left: 0, top: 0,
    background: bg, opacity: 0.6, border: `1.5px solid ${pal.ink2}`, transform,
  })
  return (
    <div style={{ perspective: 480, width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <motion.div
        style={{ position: "relative", width: size, height: size, transformStyle: "preserve-3d" }}
        animate={{ rotateY: [0, 360] }}
        initial={{ rotateX: 18 }}
        transition={{ duration: 9, repeat: Infinity, ease: "linear" }}>
        <div style={{ ...face(`translateZ(${half}px)`, pal.warm), transform: `rotateX(18deg) translateZ(${half}px)` }} />
        <div style={face(`rotateX(18deg) rotateY(180deg) translateZ(${half}px)`, pal.warm)} />
        <div style={face(`rotateX(18deg) rotateY(90deg) translateZ(${half}px)`, pal.sage)} />
        <div style={face(`rotateX(18deg) rotateY(-90deg) translateZ(${half}px)`, pal.sage)} />
        <div style={face(`rotateX(108deg) translateZ(${half}px)`, pal.sand)} />
        <div style={face(`rotateX(-72deg) translateZ(${half}px)`, pal.sand)} />
      </motion.div>
    </div>
  )
}

function VProofChain({ pal }) {
  const n = 4, boxW = 42, gap = 13, startX = 16, y = 65
  return (
    <Frame>
      <defs>
        <marker id="pcArrow" markerWidth={8} markerHeight={8} refX={6} refY={3} orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill={pal.ink2} />
        </marker>
      </defs>
      {Array.from({ length: n - 1 }).map((_, i) => {
        const x1 = startX + i * (boxW + gap) + boxW
        const x2 = x1 + gap
        return <path key={i} d={`M ${x1} ${y} L ${x2} ${y}`} stroke={pal.ink2} strokeWidth={2} markerEnd="url(#pcArrow)" />
      })}
      {Array.from({ length: n }).map((_, i) => (
        <motion.rect initial={{fill:pal.bg2}} key={i} x={startX + i * (boxW + gap)} y={y - 17} width={boxW} height={34} rx={8}
          stroke={pal.sage} strokeWidth={2}
          animate={{ fill: [pal.bg2, pal.sage, pal.bg2] }}
          transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.5, times: [0, 0.5, 1] }} />
      ))}
    </Frame>
  )
}

function VTrophyGrid({ pal }) {
  const cols = 4, rows = 3, cell = 32, startX = 48, startY = 24
  const cells = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ r, c })
  const seqIdx = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11]
  const hx = seqIdx.map(i => startX + cells[i].c * cell)
  const hy = seqIdx.map(i => startY + cells[i].r * cell)
  return (
    <Frame>
      {cells.map((c, i) => (
        <rect key={i} x={startX + c.c * cell} y={startY + c.r * cell} width={cell} height={cell}
          fill={(c.r + c.c) % 2 === 0 ? pal.card : pal.bg2} stroke={pal.bdr} strokeWidth={1} />
      ))}
      <motion.rect width={cell} height={cell} fill={pal.warm} opacity={0.55} rx={5}
        animate={{ x: hx, y: hy }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} />
    </Frame>
  )
}

function VTangentLine({ pal }) {
  const cx = 15, cy = 95, sx = 32, sy = 26
  const fx = x => cx + x * sx
  const fy = x => cy - Math.sin(x) * sy
  const pts = []
  for (let i = 0; i <= 48; i++) { const x = (i / 48) * (2 * Math.PI); pts.push(`${fx(x)},${fy(x)}`) }
  const path = "M " + pts.join(" L ")

  const tVals = [0.3, 1.6, 3.2, 4.8, 6.0]
  const len = 44
  const x1s = [], y1s = [], x2s = [], y2s = []
  for (const t of tVals) {
    const slope = Math.cos(t) // real derivative of sin(x)
    const px = fx(t), py = fy(t)
    const dx = 1, dy = -slope * (sy / sx)
    const norm = Math.sqrt(dx * dx + dy * dy)
    const ux = (dx / norm) * len, uy = (dy / norm) * len
    x1s.push(px - ux); y1s.push(py - uy); x2s.push(px + ux); y2s.push(py + uy)
  }
  return (
    <Frame>
      <line x1={cx} y1={cy} x2={cx + 2 * Math.PI * sx + 8} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <path d={path} fill="none" stroke={pal.sage} strokeWidth={3} />
      <motion.line initial={{x1:x1s,y1:y1s,x2:x2s,y2:y2s}} stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
        animate={{ x1: x1s, y1: y1s, x2: x2s, y2: y2s }} transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }} />
      <motion.circle initial={{cx:tVals.map(fx),cy:tVals.map(fy)}} r={4.5} fill={pal.warm}
        animate={{ cx: tVals.map(fx), cy: tVals.map(fy) }} transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }} />
    </Frame>
  )
}

function VAreaUnderCurve({ pal }) {
  const cx = 20, cy = 120, sx = 62, sy = 76
  const xs = []
  for (let i = 0; i <= 24; i++) xs.push((i / 24) * Math.PI)
  const curvePts = xs.map(x => `${cx + x * sx},${cy - Math.sin(x) * sy}`)
  const curvePath = "M " + curvePts.join(" L ")
  const areaPath = curvePath + ` L ${cx + Math.PI * sx} ${cy} L ${cx} ${cy} Z`
  return (
    <Frame>
      <line x1={cx} y1={cy} x2={cx + Math.PI * sx + 12} y2={cy} stroke={pal.bdr} strokeWidth={1} />
      <motion.path initial={{opacity:0}} d={areaPath} fill={pal.sand}
        animate={{ opacity: [0, 0.42, 0.42, 0] }}
        transition={{ duration: 3.4, repeat: Infinity, times: [0, 0.4, 0.8, 1] }} />
      <path d={curvePath} fill="none" stroke={pal.sage} strokeWidth={3} />
    </Frame>
  )
}

function VGeneric({ pal }) {
  return (
    <Frame>
      <motion.circle cx={120} cy={76} r={38} fill="none" stroke={pal.sand} strokeWidth={3}
        animate={{ scale: [1, 1.08, 1], rotate: [0, 8, -8, 0] }} transition={{ duration: 3.4, repeat: Infinity }} />
      <text x={120} y={86} textAnchor="middle" fontSize={34} fontFamily="'Fraunces',serif" fill={pal.warm}>π</text>
    </Frame>
  )
}

const TAG_RENDERERS = {
  "parabola": VParabola,
  "numberline": VNumberline,
  "intersecting-lines": VIntersectingLines,
  "wavy-curve": VWavyCurve,
  "function-machine": VFunctionMachine,
  "sequence-dots": VSequenceDots,
  "approaching-point": VApproachingPoint,
  "unit-circle": VUnitCircle,
  "coordinate-plane": VCoordinatePlane,
  "log-curve": VLogCurve,
  "grouping-dots": VGroupingDots,
  "spinner": VSpinner,
  "complex-plane": VComplexPlane,
  "triangle-construction": VTriangleConstruction,
  "number-wheel": VNumberWheel,
  "growth-curve": VGrowthCurve,
  "tracing-point": VTracingPoint,
  "cube3d": VCube3D,
  "proof-chain": VProofChain,
  "trophy-grid": VTrophyGrid,
  "tangent-line": VTangentLine,
  "area-under-curve": VAreaUnderCurve,
}

// Colorful, gently animated, rendered ABOVE the question text. A `tag` that
// is missing or unrecognized (any of the 22 exact strings above) falls back
// to VGeneric rather than rendering nothing or crashing: a bad or absent tag
// must never be able to blank the practice screen.


// ═══════════════════════════════════════════════════════════════════════════
// THE VIZ ENGINE
// ═══════════════════════════════════════════════════════════════════════════
// The comment at the top of this file describes the older renderers, which
// were told never to plot a question's real numbers because parsing
// coefficients out of question TEXT would be fragile. That reasoning was
// sound and the conclusion was wrong. The answer to "parsing text is
// fragile" is not "draw something generic", it is "stop parsing": every
// question carries its own `viz` spec, written beside the question, and the
// picture is computed from that.
//
// So "Solve x²−9=0" draws y = x²−9, crossing at exactly −3 and 3, with its
// vertex at (0,−9), and "Discriminant of x²+2x+5=0" draws a parabola that
// visibly misses the axis, which IS the answer to that question. The diagram
// stops being decoration and becomes the thing being asked about.
//
// A spec is data, not a drawing, so it can be checked: every f is evaluated,
// every claimed root is verified to actually sit on the curve, and every
// mark is confirmed to be inside the window, offline, for every question in
// the bank. A hand-drawn SVG per question could not be checked by anything
// but eyes.
//
// `viz` is optional. A question without one falls back to its `visual` tag,
// so the migration can never leave a blank frame.

const PAD = { l: 24, r: 14, t: 14, b: 22 }
const W = 240, H = 150
// ── THE SIZE OF A WORD INSIDE A FIGURE ───────────────────────────────
// Measured on the real screen rather than read off the file: every figure
// here is drawn on a 240x150 viewBox scaled to the reading column, so a
// label set in viewBox units arrives at whatever that scale makes of it.
// Across fifteen practice figures at 360px, every one of eighty-three words
// rendered under this project's own 12.4px floor, median 9.6. Tick numbers
// on a graph and the word naming a point are not decoration; they are the
// part of the picture that says WHERE.
// Everything below is one step up, the same step for all of them, so the
// relative weights inside a figure are unchanged: 8.5 to 10.2 for a mark
// label, 7.5 to 9 for a tick, and the character-width constant with them,
// since it is this size times the monospaced advance.
const FS = 10.2  // the size a mark label is set in
// AND ONE MORE STEP FOR THE TICKS, measured at 320 rather than at 360. The
// figure is drawn on a 240-unit viewBox scaled to the column, so the same
// number renders at about 12.8px on a 430 phone and about 10.1 on a 320 one,
// which is under this project's 11.5 floor for text inside a figure. At 10.2
// the narrowest phone gets 11.4 and the ordinary one 14.5, and the tick is
// now the same size as the mark label it sits under rather than a step below
// it: on a 240-unit figure that difference was never legible anyway.
const TICK = 10.2 // the size an axis number is set in
const CW = FS * 0.6    // a monospaced advance at FS
const TCW = TICK * 0.6 // and at TICK
const LBL = 11   // how far the label clears the dot
const DOT = 4.6  // the radius of a mark, which a label beside it must clear

// Maps maths coordinates onto the 240×150 viewBox. Given only an x window it
// derives the y window from the function itself, so an author never has to
// guess a sensible height and can never cut the interesting part off.
function makeScale({ xmin, xmax, ymin, ymax }) {
  const px = (x) => PAD.l + ((x - xmin) / (xmax - xmin)) * (W - PAD.l - PAD.r)
  const py = (y) => H - PAD.b - ((y - ymin) / (ymax - ymin)) * (H - PAD.t - PAD.b)
  return { px, py, xmin, xmax, ymin, ymax }
}

// One unit the same length across as up. A circle drawn in a box 240 wide
// and 150 tall with the same span on both axes came out as an ellipse, under
// a question asking which equation is a circle. The short side of the window
// is widened around its centre until a unit measures the same both ways.
function equalWindow({ xmin, xmax, ymin, ymax }) {
  const pw = W - PAD.l - PAD.r, ph = H - PAD.t - PAD.b
  const ux = (xmax - xmin) / pw, uy = (ymax - ymin) / ph
  if (ux > uy) {
    const c = (ymin + ymax) / 2, half = (ux * ph) / 2
    return { xmin, xmax, ymin: c - half, ymax: c + half }
  }
  const c = (xmin + xmax) / 2, half = (uy * pw) / 2
  return { xmin: c - half, xmax: c + half, ymin, ymax }
}

function autoWindow(fns, xmin, xmax, extraY = []) {
  const ys = [...extraY]
  for (const f of fns) {
    if (typeof f !== "function") continue
    for (let i = 0; i <= 120; i++) {
      const y = f(xmin + ((xmax - xmin) * i) / 120)
      if (Number.isFinite(y) && Math.abs(y) < 1e6) ys.push(y)
    }
  }
  if (!ys.length) return { ymin: -1, ymax: 1 }
  let lo = Math.min(...ys), hi = Math.max(...ys)
  if (hi - lo < 1e-9) { lo -= 1; hi += 1 }
  const pad = (hi - lo) * 0.16
  return { ymin: lo - pad, ymax: hi + pad }
}

// Samples a function into an SVG path, breaking the path wherever the value
// leaves the window or stops being finite. Without the break, a vertical
// asymptote is drawn as a near-vertical LINE joining +∞ to −∞, which is the
// single most common way a plotted rational function tells a lie.
function samplePath(f, S, steps = 220) {
  let d = "", pen = false
  const span = S.ymax - S.ymin
  const ok = y => Number.isFinite(y) && y >= S.ymin - span && y <= S.ymax + span
  const put = (x, y) => {
    const X = S.px(x), Y = S.py(Math.max(S.ymin - 40, Math.min(S.ymax + 40, y)))
    d += (pen ? " L " : " M ") + X.toFixed(2) + " " + Y.toFixed(2)
    pen = true
  }
  // A real jump (a piecewise rule, a step) was drawn as a vertical stroke
  // joining the two pieces, which reads as part of the graph. Two samples
  // far apart in height are tested by halving the gap: if the heights are
  // still far apart when the gap is tiny, the function jumps there and the
  // pen is lifted. A steep but continuous curve closes up and is drawn.
  const jumps = (a, b) => {
    let ya = f(a), yb = f(b)
    for (let k = 0; k < 12; k++) {
      const m = (a + b) / 2, ym = f(m)
      if (!Number.isFinite(ym)) return true
      if (Math.abs(ym - ya) > Math.abs(yb - ym)) { b = m; yb = ym } else { a = m; ya = ym }
    }
    return Math.abs(yb - ya) > span * 0.12
  }
  // Where the function stops existing (a square root running out of road,
  // the two halves of a circle or a hyperbola) the last sample fell up to
  // one step short of the edge, so √(x+5) started a little right of −5 and
  // the halves of a circle did not meet. The edge is found by halving the
  // step and the curve is drawn to it, but only when the edge value agrees
  // with its neighbour: a hole like (1 − cos x)/x² at 0 is found too, and
  // there the arithmetic so close to 0 returns rubbish, which drew a spike.
  let px = null, py = null, pfin = false
  for (let i = 0; i <= steps; i++) {
    const x = S.xmin + ((S.xmax - S.xmin) * i) / steps
    const y = f(x), k = ok(y), fin = Number.isFinite(y)
    if (px !== null && fin !== pfin) {
      let a = px, b = x
      for (let j = 0; j < 14; j++) {
        const m = (a + b) / 2
        if (Number.isFinite(f(m)) === pfin) a = m; else b = m
      }
      const xe = pfin ? a : b, ye = f(xe), near = pfin ? py : y
      if (ok(ye) && Math.abs(ye - near) < span * 0.15) { if (!pfin) pen = false; put(xe, ye) }
    }
    if (k && pen && pfin && Math.abs(y - py) > span * 0.25 && jumps(px, x)) pen = false
    if (k) put(x, y); else pen = false
    px = x; py = y; pfin = fin
  }
  return d
}

function niceTicks(lo, hi, want = 5) {
  const span = hi - lo
  if (!(span > 0)) return []
  const raw = span / want
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(v => v >= raw) || mag * 10
  const out = []
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) {
    if (Math.abs(t) < step / 1000) t = 0
    out.push(Number(t.toFixed(6)))
  }
  return out
}

// An axis in the money chapter runs to a thousand million, and the digits of
// that written out are wider than the whole left margin: the number is drawn
// off the side of the plot and the reader sees it cut in half. Past ten
// thousand the magnitude is therefore carried by a suffix, which is how the
// amount would be written anywhere outside a spreadsheet anyway.
const SUFFIX = [[1e9, "B"], [1e6, "M"], [1e4, "k"]]
function fmt(v) {
  if (!Number.isFinite(v)) return ""
  if (Math.abs(v) < 1e-9) return "0"
  for (const [unit, tag] of SUFFIX) {
    if (Math.abs(v) >= unit) {
      const scaled = Math.round((v / unit) * 10) / 10
      return L((unit === 1e4 ? String(Math.round(v / 1e3)) : String(scaled)) + tag,
               (unit === 1e4 ? String(Math.round(v / 1e3)) : String(scaled).replace(".", ",")) + tag)
    }
  }
  const r = Math.round(v * 100) / 100
  // A true minus, not a hyphen. Every figure and every line of prose in the
  // chapters prints U+2212, and these axis numbers sat beside them printing
  // the shorter mark: on the complex plane in chapter 13 the ticks read "-5"
  // directly under options reading "−5". The character count is unchanged,
  // so the width estimate above still holds.
  // Italian writes the decimal comma, the way every option beside the
  // picture already does: an axis reading "2.5" under an option reading
  // "2,5" was the one place the two languages still mixed.
  return L(String(r), String(r).replace(".", ",")).replace("-", "\u2212")
}

// Where a mark's label actually lands, worked out once so that the axis can
// step out of its way and the mark can draw it in exactly the same place.
// The width is estimated from the character count rather than measured, which
// is what an SVG with no layout pass allows: the face is monospaced here, so a
// character count IS the width, and the constant is that face's advance at the
// size the labels are set in.
function labelBox(S, m, place) {
  const X = S.px(m.x), Y = S.py(m.y ?? 0)
  const w = String(m.label).length * CW + 2
  // A mark near the ceiling has nowhere above it: the label would be drawn
  // outside the plot and clipped, so it goes under the dot instead. `place`
  // overrides that when the caller has found a reason to send it the other
  // way, and the floor is checked as well so the override cannot push a label
  // off the bottom edge.
  const v = typeof place === "string" ? place : place && place.v
  const h = (place && typeof place === "object" && place.h) || "center"
  const below = v === "below" ? Y + LBL + FS < H - PAD.b : Y - LBL - FS < PAD.t
  // A mark sitting low in the box has no room under it, so above and below
  // collapse onto the same line and every place a label could take is the same
  // place. A second line, one label-height further out, is the way past that:
  // the vertex label of a parabola whose roots are a unit apart goes over the
  // two root labels rather than through them. It is offered only when it stays
  // inside the plot, and when it does not the candidate simply repeats the
  // first line and is scored no better than it.
  const lift = place && place.row ? FS + 4 : 0
  let ty = below ? Y + LBL + FS - 2 : Y - LBL
  if (lift) {
    const lifted = below ? ty + lift : ty - lift
    if (lifted - FS > PAD.t && lifted < H - PAD.b + 4) ty = lifted
  }
  // Above and below are only two of the places a label can go, and on a dot
  // that has another dot directly over it they are both spoken for. The third
  // and fourth are beside it: the label starts clear of the circle and runs
  // out to one side, which is room the other dot cannot be using.
  let anchor = h === "right" ? "start" : h === "left" ? "end" : "middle"
  let tx = h === "right" ? X + DOT + 1 : h === "left" ? X - DOT - 1 : X
  if (anchor === "middle") {
    if (X - w / 2 < PAD.l) { anchor = "start"; tx = PAD.l }
    else if (X + w / 2 > W - PAD.r) { anchor = "end"; tx = W - PAD.r }
  } else if (anchor === "start" && tx + w > W - PAD.r) {
    anchor = "end"; tx = Math.max(PAD.l + w, X - DOT - 1)
  } else if (anchor === "end" && tx - w < PAD.l) {
    anchor = "start"; tx = Math.min(W - PAD.r - w, X + DOT + 1)
  }
  const x1 = anchor === "start" ? tx : anchor === "end" ? tx - w : tx - w / 2
  return { tx, ty, anchor, below, x1, x2: x1 + w, y1: ty - FS + 1.5, y2: ty + 2.5 }
}

// A free-form note is whatever the question hands the figure, and a figure is
// 240 units wide whatever the sentence is. Measured after the type in these
// pictures went up a step: a note of thirty-nine characters at 9.4 is 220
// units and a longer one from a question's own spec ran out of the frame
// entirely. The monospaced advance makes the width a character count, so the
// string is cut to the frame rather than drawn past it.
// The same cut, but over two lines first: a caption of forty characters
// fits the frame comfortably once it is allowed to wrap, and cutting it to
// "6 pairings under heads, 6 und…" threw away the half that said what the
// picture was counting. Only a caption longer than two full lines is cut.
function wrapText(str, size, width = W - 8, max = 2) {
  const s = String(str ?? "")
  const per = Math.max(4, Math.floor(width / (size * 0.6)))
  if (s.length <= per) return [s]
  const words = s.split(/\s+/), lines = []
  let cur = ""
  for (const w of words) {
    const next = cur ? cur + " " + w : w
    if (next.length <= per || !cur) cur = next
    else { lines.push(cur); cur = w }
  }
  if (cur) lines.push(cur)
  if (lines.length <= max) return lines.map(l => fitText(l, size, width))
  const kept = lines.slice(0, max)
  kept[max - 1] = fitText(lines.slice(max - 1).join(" "), size, width)
  return kept.map((l, k) => k < max - 1 ? fitText(l, size, width) : l)
}
// Lines for a <text>: the block is centred on the y the caller gave.
function Lines({ lines, x, y, size }) {
  const lh = size * 1.25, top = y - ((lines.length - 1) * lh) / 2
  return lines.map((l, k) => <tspan key={k} x={x} y={top + k * lh}>{l}</tspan>)
}

function fitText(str, size, width = W - 8) {
  const s = String(str ?? "")
  const max = Math.max(4, Math.floor(width / (size * 0.6)))
  return s.length > max ? s.slice(0, max - 1) + "\u2026" : s
}

const hits = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2
// How badly two labels sit on each other, so that when every candidate place
// is taken the least bad one can be chosen instead of the first one tried.
const overlapArea = (a, b) =>
  Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) *
  Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1))
// The places a mark label may stand, in the order they are offered. The first
// is where a label goes when nothing is in the way, so a figure with no
// crowding draws exactly as it did before.
const PLACES = [
  { v: "above", h: "center" }, { v: "below", h: "center" },
  { v: "above", h: "right" }, { v: "above", h: "left" },
  { v: "below", h: "right" }, { v: "below", h: "left" },
  { v: "above", h: "center", row: 1 }, { v: "below", h: "center", row: 1 },
  { v: "above", h: "right", row: 1 }, { v: "above", h: "left", row: 1 },
]
function placeLabel(S, m, taken, lines = [], soft = []) {
  let best = null, bestCost = Infinity
  for (const p of PLACES) {
    const box = labelBox(S, m, p)
    let cost = 0
    for (const b of taken) cost += overlapArea(box, b)
    cost += 60 * crossings(box, lines) + 25 * crossings(box, soft)
    if (cost === 0) return box
    if (cost < bestCost) { bestCost = cost; best = box }
  }
  return best
}

// The drawn curves, as pixel polylines, so a label can be kept off them.
// "(2,1)" written above its own dot on a steep line was drawn straight
// across that line: the halo kept the glyphs readable, but the line looked
// cut and the label looked struck through. Each candidate place is now also
// charged for every stretch of curve that runs through it, so the label
// moves to the side of the dot the curve is not using whenever one exists.
function curveLines(fns, S, steps = 160) {
  return fns.filter(fn => typeof fn === "function").map(fn => {
    const pts = []
    for (let i = 0; i <= steps; i++) {
      const x = S.xmin + ((S.xmax - S.xmin) * i) / steps
      const y = fn(x)
      pts.push(Number.isFinite(y) && y >= S.ymin - 1e6 && y <= S.ymax + 1e6
        ? [S.px(x), S.py(Math.max(S.ymin - 40, Math.min(S.ymax + 40, y)))] : null)
    }
    return pts
  })
}
function crossings(box, lines) {
  let n = 0
  const b = { x1: box.x1 - 2, x2: box.x2 + 2, y1: box.y1 - 2, y2: box.y2 + 2 }
  for (const pts of lines) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i]
      if (!a || !c) continue
      if (Math.max(a[0], c[0]) < b.x1 || Math.min(a[0], c[0]) > b.x2 ||
          Math.max(a[1], c[1]) < b.y1 || Math.min(a[1], c[1]) > b.y2) continue
      const k = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 1.5))
      for (let j = 0; j <= k; j++) {
        const X = a[0] + ((c[0] - a[0]) * j) / k, Y = a[1] + ((c[1] - a[1]) * j) / k
        if (X >= b.x1 && X <= b.x2 && Y >= b.y1 && Y <= b.y2) { n++; break }
      }
    }
  }
  return n
}

// Every word a figure writes over its own drawing goes through here, and it
// does the two things a bare <text> cannot. It keeps the word inside the box:
// a label centred on a point near the right edge is otherwise drawn past it
// and cut off by the frame, which was happening to the long ones. And it
// paints the glyphs twice, once as a thick stroke in the surface colour and
// then as the fill, so a label that lands on a curve, a grid line or another
// label stays readable instead of merging into it.
function VLabel({ x, y, fill, pal, size = FS, weight = 700, anchor = "middle", children }) {
  const txt = Array.isArray(children) ? children.join("") : String(children ?? "")
  const w = txt.length * size * 0.6 + 2
  let tx = x, a = anchor
  if (a === "middle") {
    if (x - w / 2 < 2) { a = "start"; tx = 2 }
    else if (x + w / 2 > W - 2) { a = "end"; tx = W - 2 }
  } else if (a === "start" && x + w > W - 2) { a = "end"; tx = W - 2 }
  else if (a === "end" && x - w < 2) { a = "start"; tx = 2 }
  const ty = Math.max(size, Math.min(H - 3, y))
  return (
    <text x={tx} y={ty} textAnchor={a} fontSize={size} fontWeight={weight}
      fontFamily="'DM Mono',monospace" fill={fill} stroke={pal.card} strokeWidth={size * 0.3}
      strokeLinejoin="round" style={{ paintOrder: "stroke" }}>
      {children}
    </text>
  )
}

// ── Axes, drawn once and shared by every graph kind ─────────────────────────
// Numbered, because an unnumbered axis cannot say that a root is at 3 rather
// than at 2, and saying that is the entire job here.
// `hide` carries the boxes the caller's own mark labels are about to occupy.
// Without it a root at −5 gets a label from the mark AND a label from the axis
// tick underneath it, the same number twice, two lines apart, and a vertex
// label long enough to reach the vertical axis lands on top of whatever number
// the axis has written there. The tick steps aside for the mark, which is the
// one that belongs to the question.
// A TICK NUMBER THAT THE CURVE IS PAINTED OVER IS NOT A TICK NUMBER.
// The axes are drawn first, which is right for the grid and the two rules:
// a curve belongs on top of its own graph paper. It is wrong for the
// numbers. On "Solve x²−9=0" at phone width the parabola ran straight
// through the −2.5 and 2.5 labels and the decimal points disappeared under
// it, so the axis read "−2 5". The numbers are now drawn in a second pass
// after everything else, with the halo the y numbers already had, so they
// are always legible and nothing else moves. `part` is what splits the two
// passes; a picture with nothing painted over its axis still asks for both
// at once and is unchanged.
// xticks and yticks are usually true or false, but xticks also takes an
// ARRAY of the exact values to number. A sequence needs that: its x axis
// carries term numbers, and niceTicks, which is built for a real interval,
// prints 0.5 and 1.5 under a picture whose first and second terms are all
// there is. There is no term one and a half.
function Axes({ S, pal, xticks = true, yticks = true, hide = [], part = "all", xname = fmt }) {
  const y0 = S.ymin <= 0 && S.ymax >= 0 ? S.py(0) : null
  const x0 = S.xmin <= 0 && S.xmax >= 0 ? S.px(0) : null
  const tx = Array.isArray(xticks) ? xticks : xticks ? niceTicks(S.xmin, S.xmax, 5) : []
  const ty = yticks ? niceTicks(S.ymin, S.ymax, 4) : []
  const lines = part !== "labels", labels = part !== "lines"
  return (
    <g>
      {lines && tx.map(t => (
        <line key={`gx${t}`} x1={S.px(t)} y1={PAD.t} x2={S.px(t)} y2={H - PAD.b}
          stroke={pal.bdr} strokeWidth={0.7} opacity={0.55}/>
      ))}
      {lines && ty.map(t => (
        <line key={`gy${t}`} x1={PAD.l} y1={S.py(t)} x2={W - PAD.r} y2={S.py(t)}
          stroke={pal.bdr} strokeWidth={0.7} opacity={0.55}/>
      ))}
      {lines && y0 !== null && <line x1={PAD.l} y1={y0} x2={W - PAD.r} y2={y0} stroke={pal.ink2} strokeWidth={1.6}/>}
      {lines && x0 !== null && <line x1={x0} y1={PAD.t} x2={x0} y2={H - PAD.b} stroke={pal.ink2} strokeWidth={1.6}/>}
      {/* THE BOXES ARE EXACT AND THE GLYPHS ARE NOT. A mark label is painted
          with a halo of its own, stroke width 0.3 of the type size, so a word
          occupies about a pixel and a half more on each side than the box
          measured for it, and two of them whose boxes clear each other by a
          pixel still touch on screen. Probed across the practice figures no
          pair is currently overlapping either way, so this is slack and not
          a repair: two pixels, on the tick side only, so the mark label's own
          placement is scored exactly as it was and only the tick's stepping
          aside is made a little more willing. */}
      {labels && tx.filter(t => Math.abs(t) > 1e-9).map(t => {
        const X = S.px(t), Y = (y0 !== null ? y0 : H - PAD.b) + 10
        const w = xname(t).length * TCW + 2
        const box = { x1: X - w / 2 - 2, x2: X + w / 2 + 2, y1: Y - 7, y2: Y + 3.5 }
        if (hide.some(b => hits(box, b))) return null
        return (
          <text key={`lx${t}`} x={X} y={Y} textAnchor="middle"
            fontSize={TICK} fontFamily="'DM Mono',monospace" fill={pal.ink2}
            stroke={pal.card} strokeWidth={TICK * 0.3}
            strokeLinejoin="round" style={{ paintOrder: "stroke" }}>{xname(t)}</text>
        )
      })}
      {/* A Y NUMBER HAS TO FIT IN THE LEFT MARGIN, AND FOUR DIGITS NO LONGER
          DID. The margin is 24 units and the number is drawn ending four
          units inside it, so at the old type size "5000" measured 18 units
          and just fitted; one step up it measures 21.6 and the first digit
          was drawn outside the frame, where it is simply cut off. Rather
          than shrink the number or drop it, it slides right until it starts
          inside the box: at worst it ends a pixel or two over the axis, and
          every label here is painted with the panel's colour behind its
          glyphs for exactly that case. */}
      {labels && ty.filter(t => Math.abs(t) > 1e-9).map(t => {
        const X = (x0 !== null ? x0 : PAD.l) - 4, Y = S.py(t) + 2.6
        const w = fmt(t).length * TCW + 2
        const tight = X - w < 2
        const tx = tight ? 2 : X
        const box = tight
          ? { x1: tx - 2, x2: tx + w + 2, y1: Y - 7, y2: Y + 3.5 }
          : { x1: X - w - 2, x2: X + 2, y1: Y - 7, y2: Y + 3.5 }
        if (hide.some(b => hits(box, b))) return null
        return (
          <text key={`ly${t}`} x={tx} y={Y} textAnchor={tight ? "start" : "end"}
            fontSize={TICK} fontFamily="'DM Mono',monospace" fill={pal.ink2}
            stroke={pal.card} strokeWidth={TICK * 0.3}
            strokeLinejoin="round" style={{ paintOrder: "stroke" }}>{fmt(t)}</text>
        )
      })}
    </g>
  )
}

function Dot({ S, pal, m, i, box: given }) {
  // Held back with its label: the disc sits on the answer's coordinate and
  // the axis is ticked, so the position alone reads it out.
  if (m.hide) return null
  const col = m.color === "sage" ? pal.sage : m.color === "sand" ? pal.sand : pal.warm
  const X = S.px(m.x), Y = S.py(m.y ?? 0)
  const box = given || (m.label != null ? labelBox(S, m) : null)
  return (
    <g>
      <motion.circle cx={X} cy={Y} r={4.6} fill={m.open ? (pal.card) : col}
        stroke={col} strokeWidth={2}
        initial={{ scale: 0 }} animate={{ scale: [1, 1.28, 1] }}
        transition={{ duration: 1.8, repeat: Infinity, delay: 0.25 + i * 0.22 }}/>
      {box && (
        // The label is painted twice: once as a thick stroke in the surface
        // colour, then as the fill on top of it. A vertex label sits by
        // definition where the curve is flattest, which is to say on the
        // curve, and without the halo the two run through each other and
        // neither can be read.
        <text x={box.tx} y={box.ty} textAnchor={box.anchor} fontSize={FS} fontWeight={700}
          fontFamily="'DM Mono',monospace" fill={col} stroke={pal.card} strokeWidth={2.6}
          strokeLinejoin="round" style={{ paintOrder: "stroke" }}>
          {m.label}
        </text>
      )}
    </g>
  )
}

// ── plot ────────────────────────────────────────────────────────────────────
// The workhorse. One or two curves over a real window, with the points that
// matter marked and labelled, optional shading under or between them, and an
// optional tangent, which covers parabolas, cubics, rationals, exponentials,
// logs, trig, limits, derivatives and integrals without a kind each.
function VizPlot({ spec, pal, dark }) {
  const { f, g, xmin = -5, xmax = 5, marks = [], shade, area, tangentAt,
          vlines = [], hlines = [], dashG } = spec
  const fns = [f, g].filter(Boolean)
  const extra = [...marks.map(m => m.y).filter(Number.isFinite),
                 ...(Number.isFinite(spec.ymin) ? [spec.ymin] : []),
                 ...(Number.isFinite(spec.ymax) ? [spec.ymax] : []), 0]
  const auto = autoWindow(fns, xmin, xmax, extra)
  const win = { xmin, xmax,
    ymin: Number.isFinite(spec.ymin) ? spec.ymin : auto.ymin,
    ymax: Number.isFinite(spec.ymax) ? spec.ymax : auto.ymax }
  const S = makeScale(spec.equal ? equalWindow(win) : win)

  let areaD = ""
  const A = area || (shade ? { from: shade.from, to: shade.to } : null)
  if (A && typeof f === "function") {
    const a = Math.max(xmin, A.from), b = Math.min(xmax, A.to)
    const base = S.py(Math.max(S.ymin, Math.min(S.ymax, 0)))
    areaD = `M ${S.px(a).toFixed(2)} ${base.toFixed(2)}`
    for (let i = 0; i <= 90; i++) {
      const x = a + ((b - a) * i) / 90
      const y = Math.max(S.ymin, Math.min(S.ymax, f(x)))
      areaD += ` L ${S.px(x).toFixed(2)} ${S.py(y).toFixed(2)}`
    }
    areaD += ` L ${S.px(b).toFixed(2)} ${base.toFixed(2)} Z`
  }

  let tanD = ""
  if (Number.isFinite(tangentAt) && typeof f === "function") {
    const h = (xmax - xmin) / 4000
    const x0 = tangentAt, y0 = f(x0), m = (f(x0 + h) - f(x0 - h)) / (2 * h)
    if (Number.isFinite(y0) && Number.isFinite(m)) {
      tanD = `M ${S.px(xmin)} ${S.py(y0 + m * (xmin - x0))} L ${S.px(xmax)} ${S.py(y0 + m * (xmax - x0))}`
    }
  }

  // AND A DOT HIDES A TICK TOO. This said that only a labelled mark can
  // hide a tick, "an unlabelled dot is not competing for the same space",
  // and the screen says otherwise: an x tick number is printed ten units
  // under the axis and a root sits ON the axis, so the dot marking the root
  // is drawn straight through the number naming it. On "solve x squared
  // minus nine" the two roots covered the full stops of "-2.5" and "2.5"
  // and the axis read as if it were numbered in whole units. A dot is a
  // filled disc and it wins every time, so the number steps aside, the same
  // way it already does for a label.
  // Two marked points close together write their labels on the same line, and
  // on a box this size that line is often not long enough to carry both. So
  // the labels are laid out here rather than inside each mark: the first keeps
  // the place it asked for, and any later one that lands on an earlier box
  // tries the other five places around its own dot before settling.
  //
  // Trying only above and below was not enough. Three marks in a row, or two
  // marks one above the other, use up both and the third label was then drawn
  // straight through an earlier one: "centre 2.5" written across the roots at
  // 2 and 3, "4 by 6" and "5 by 5" welded into one word. With the two beside
  // positions added there is somewhere to go, and when every place really is
  // taken the least overlapping one is chosen rather than the first tried.
  const labelled = marks.filter(m => m.label != null && !m.hide && Number.isFinite(m.x))
  const labelBoxes = []
  const lines = curveLines([f, g], S)
  // The axes too, at a lower price than a curve: "(1,2)" written across the
  // y axis read as the axis's own numbering.
  const axesLines = []
  if (S.xmin < 0 && S.xmax > 0) axesLines.push([[S.px(0), PAD.t], [S.px(0), H - PAD.b]])
  if (S.ymin < 0 && S.ymax > 0) axesLines.push([[PAD.l, S.py(0)], [W - PAD.r, S.py(0)]])
  for (const m of labelled) labelBoxes.push(placeLabel(S, m, labelBoxes, lines, axesLines))
  const boxFor = new Map(labelled.map((m, i) => [m, labelBoxes[i]]))
  // The discs themselves, as boxes, so a tick under one of them is dropped.
  const dotBoxes = marks.filter(m => Number.isFinite(m.x) && !m.hide).map(m => {
    const X = S.px(m.x), Y = S.py(m.y ?? 0)
    return { x1: X - DOT - 1, x2: X + DOT + 1, y1: Y - DOT - 1, y2: Y + DOT + 1 }
  })
  // A curve with an asymptote runs to the clamp in samplePath, forty units
  // past the window, and the frame lets drawing spill so that labels near
  // the edge are not cut. The curves alone are held to the plot instead: on
  // "Domain of 1/(x−3)" the branch went straight up out of the picture and
  // across the question above it.
  // The id is made of the rectangle itself, not a counter: two plots on one
  // page that share an id also share the rectangle, so they cannot clip each
  // other wrongly, and no hook is needed in a kind that is called as a plain
  // function.
  const clipBox = { x: S.px(S.xmin) - 4, y: PAD.t - 6,
                    w: S.px(S.xmax) - S.px(S.xmin) + 8, h: H - PAD.b - PAD.t + 12 }
  const clip = "pc" + [clipBox.x, clipBox.y, clipBox.w, clipBox.h].map(v => Math.round(v * 10)).join("-")
  return (
    <Frame>
      <defs><clipPath id={clip}><rect x={clipBox.x} y={clipBox.y} width={clipBox.w} height={clipBox.h}/></clipPath></defs>
      <Axes S={S} pal={pal} hide={[...labelBoxes, ...dotBoxes]} part="lines"/>
      <g clipPath={`url(#${clip})`}>
      {areaD && <path d={areaD} fill={pal.sage} opacity={dark ? 0.26 : 0.18}/>}
      {vlines.map((x, i) => (
        <line key={`v${i}`} x1={S.px(x)} y1={PAD.t} x2={S.px(x)} y2={H - PAD.b}
          stroke={pal.sand} strokeWidth={1.6} strokeDasharray="4 3"/>
      ))}
      {hlines.map((y, i) => (
        <line key={`h${i}`} x1={PAD.l} y1={S.py(y)} x2={W - PAD.r} y2={S.py(y)}
          stroke={pal.sand} strokeWidth={1.6} strokeDasharray="4 3"/>
      ))}
      {tanD && <path d={tanD} fill="none" stroke={pal.sand} strokeWidth={2} strokeDasharray="5 3"/>}
      {typeof g === "function" && (
        <path d={samplePath(g, S)} fill="none" stroke={pal.sage} strokeWidth={2.6}
          strokeLinecap="round" strokeDasharray={dashG ? "6 4" : undefined}/>
      )}
      {typeof f === "function" && (
        <motion.path d={samplePath(f, S)} fill="none" stroke={pal.warm} strokeWidth={3.2}
          strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: "easeInOut" }}/>
      )}
      </g>
      <Axes S={S} pal={pal} hide={[...labelBoxes, ...dotBoxes]} part="labels"/>
      {marks.map((m, i) => <Dot key={`m${i}`} S={S} pal={pal} m={m} i={i} box={boxFor.get(m)}/>)}
    </Frame>
  )
}

// ── numberline ──────────────────────────────────────────────────────────────
// Inequalities, domains, absolute value: the answer to those questions IS an
// interval, so it is drawn as one, with open and closed ends distinguished
// because that distinction is usually the whole question.
function VizNumberline({ spec, pal }) {
  const { xmin = -6, xmax = 6, points = [], intervals = [] } = spec
  const S = makeScale({ xmin, xmax, ymin: -1, ymax: 1 })
  const y = S.py(0)
  const ticks = niceTicks(xmin, xmax, 6)
  return (
    <Frame>
      <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} stroke={pal.ink2} strokeWidth={2}/>
      {ticks.map(t => (
        <g key={`t${t}`}>
          <line x1={S.px(t)} y1={y - 5} x2={S.px(t)} y2={y + 5} stroke={pal.ink2} strokeWidth={1.4}/>
          <VLabel x={S.px(t)} y={y + 17} size={9.6} weight={400} fill={pal.ink2} pal={pal}>
            {fmt(t)}
          </VLabel>
        </g>
      ))}
      {intervals.map((iv, i) => {
        const a = Math.max(xmin, iv.from == null ? xmin : iv.from)
        const b = Math.min(xmax, iv.to == null ? xmax : iv.to)
        return (
          <motion.rect key={`iv${i}`} x={S.px(a)} y={y - 9} width={Math.max(0, S.px(b) - S.px(a))} height={18}
            rx={9} fill={pal.sage} opacity={0.3}
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} style={{ transformOrigin: `${S.px(a)}px ${y}px` }}
            transition={{ duration: 0.6, delay: 0.15 + i * 0.12 }}/>
        )
      })}
      {points.map((pt, i) => (
        <g key={`p${i}`}>
          <circle cx={S.px(pt.x)} cy={y} r={5.2}
            fill={pt.open ? pal.card : pal.warm} stroke={pal.warm} strokeWidth={2.2}/>
          {pt.label != null && (
            <VLabel x={S.px(pt.x)} y={y - 12} fill={pal.warm} pal={pal}>{pt.label}</VLabel>
          )}
        </g>
      ))}
    </Frame>
  )
}

// ── unitcircle ──────────────────────────────────────────────────────────────
function VizUnitCircle({ spec, pal }) {
  const { angle = 30, showSin = true, showCos = true, hideCoords = false, hideAngle = false } = spec
  const cx = 120, cy = 76, R = 52
  const a = deg(angle)
  const X = cx + R * Math.cos(a), Y = cy - R * Math.sin(a)
  return (
    <Frame>
      <line x1={cx - 70} y1={cy} x2={cx + 70} y2={cy} stroke={pal.bdr} strokeWidth={1.4}/>
      <line x1={cx} y1={cy - 70} x2={cx} y2={cy + 70} stroke={pal.bdr} strokeWidth={1.4}/>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke={pal.ink2} strokeWidth={1.8}/>
      {showCos && <line x1={cx} y1={Y} x2={X} y2={Y} stroke={pal.sage} strokeWidth={2.4}/>}
      {showSin && <line x1={X} y1={cy} x2={X} y2={Y} stroke={pal.sand} strokeWidth={2.4}/>}
      <motion.line x1={cx} y1={cy} x2={X} y2={Y} stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9 }}/>
      <circle cx={X} cy={Y} r={4.6} fill={pal.warm}/>
      {!hideAngle && (
        <VLabel x={cx + 14} y={cy - 6} anchor="start" fill={pal.warm} pal={pal}>{`${fmt(angle)}\u00b0`}</VLabel>
      )}
      {!hideCoords && (
        <VLabel x={X} y={Y - 9} size={9.6} weight={400} fill={pal.ink2} pal={pal}>
          {`(${fmt(Math.cos(a))}${L(", ", "; ")}${fmt(Math.sin(a))})`}
        </VLabel>
      )}
    </Frame>
  )
}

// ── complexplane ────────────────────────────────────────────────────────────
function complexName(p) {
  return `${fmt(p.re)}${p.im >= 0 ? "+" : "\u2212"}${fmt(Math.abs(p.im))}i`
}
function VizComplexPlane({ spec, pal }) {
  const { points = [], showModulus = false } = spec
  const all = points.flatMap(p => [Math.abs(p.re), Math.abs(p.im)])
  const R = Math.max(1, ...all) * 1.35
  const S = makeScale({ xmin: -R, xmax: R, ymin: -R, ymax: R })
  // Two numbers with the same real part write their labels in the same column,
  // and when their imaginary parts are close the two lines land on each other.
  // The layout is therefore worked out here, before anything is drawn: a label
  // that would land on an earlier one is sent under its own point instead, and
  // the finished boxes are handed to the axis so its own numbers step aside
  // for them the way they do on a plot.
  // A point with no label of its own is named by its value. A point whose
  // label the mask has taken away (null, not missing) is drawn bare: naming
  // it by value would print the very number the label was held back for.
  const text = p => p.label === null ? "" : (p.label ?? complexName(p))
  // The same layout the plot kind runs: every candidate place around the
  // point is scored against the labels already placed, the other points'
  // discs and the modulus lines, so "2+i" no longer lands on the disc of the
  // number next to it, and the axis numbers step aside for the discs too.
  const dots = points.map(p => {
    const X = S.px(p.re), Y = S.py(p.im)
    return { x1: X - 6, x2: X + 6, y1: Y - 6, y2: Y + 6 }
  })
  const lines = showModulus ? points.map(p => [[S.px(0), S.py(0)], [S.px(p.re), S.py(p.im)]]) : []
  const boxes = [], boxOf = new Map()
  points.forEach((p, i) => {
    const label = text(p)
    if (!label) return
    const others = dots.filter((_, j) => j !== i)
    const box = placeLabel(S, { x: p.re, y: p.im, label }, [...boxes, ...others], lines)
    boxes.push(box); boxOf.set(p, box)
  })
  return (
    <Frame>
      <Axes S={S} pal={pal} hide={[...boxes, ...dots]}/>
      {points.map((p, i) => (
        <g key={`z${i}`}>
          {showModulus && (
            <line x1={S.px(0)} y1={S.py(0)} x2={S.px(p.re)} y2={S.py(p.im)}
              stroke={pal.sand} strokeWidth={1.8} strokeDasharray="4 3"/>
          )}
          <motion.circle cx={S.px(p.re)} cy={S.py(p.im)} r={5} fill={pal.warm}
            initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15 + i * 0.15 }}/>
          {boxOf.has(p) && (
            <VLabel x={boxOf.get(p).tx} y={boxOf.get(p).ty} anchor={boxOf.get(p).anchor}
              fill={pal.warm} pal={pal}>{text(p)}</VLabel>
          )}
        </g>
      ))}
    </Frame>
  )
}

// ── sequence ────────────────────────────────────────────────────────────────
function VizSequence({ spec, pal }) {
  // `ns` names the terms when they are not the first n in a row: the
  // n² + n + 41 run shows n = 1 to 5 and then n = 40, and numbering that
  // last bar "6" put the counterexample at the wrong n.
  const { terms = [], highlight = [], ns = null } = spec
  const n = terms.length || 1
  const lo = Math.min(0, ...terms), hi = Math.max(0, ...terms)
  const S = makeScale({ xmin: 0.4, xmax: n + 0.6, ymin: lo - (hi - lo || 1) * 0.2, ymax: hi + (hi - lo || 1) * 0.2 })
  return (
    <Frame>
      <Axes S={S} pal={pal} yticks xticks={terms.map((_, i) => i + 1)}
        xname={ns ? (t => String(ns[Math.round(t) - 1] ?? fmt(t))) : fmt}/>
      {terms.map((v, i) => {
        const on = highlight.includes(i)
        return (
          <g key={`s${i}`}>
            <line x1={S.px(i + 1)} y1={S.py(0)} x2={S.px(i + 1)} y2={S.py(v)}
              stroke={on ? pal.warm : pal.bdr} strokeWidth={2}/>
            <motion.circle cx={S.px(i + 1)} cy={S.py(v)} r={on ? 5 : 3.6}
              fill={on ? pal.warm : pal.sage}
              initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.1 + i * 0.09 }}/>
            <VLabel x={S.px(i + 1)} y={S.py(v) - 8} size={9.6} weight={400}
              fill={on ? pal.warm : pal.ink2} pal={pal}>{fmt(v)}</VLabel>
          </g>
        )
      })}
    </Frame>
  )
}

// ── probability ─────────────────────────────────────────────────────────────
// Real proportions. A spinner whose sectors do not match the stated chances
// is a diagram that contradicts its own question.
function VizProbability({ spec, pal }) {
  const { outcomes = [] } = spec
  const total = outcomes.reduce((t, o) => t + (o.p || 0), 0) || 1
  // The legend has to hold whatever the question hands it, and the questions
  // hand it two extremes: a couple of outcomes with sentences for names, and a
  // dozen with single digits. Fixed rows at a fixed size served neither, so the
  // long names were drawn off the right edge and the twelfth row off the
  // bottom. Row height is therefore whatever divides the space there is, the
  // type is set to match it, and a name wider than the column it gets is cut
  // rather than drawn outside the figure.
  const n = Math.max(1, outcomes.length)
  const TOP = 20, BOT = H - 8, LX = 128
  // A name too long for its column gets a second line when there is room
  // for one (four outcomes or fewer), instead of being cut: "Ill, tests …"
  // and "Healthy, t…" were the whole of a medical-test question's legend.
  const roomFull = Math.floor((W - 4 - (LX + 13)) / (FS * 0.6))
  const pctOf = o => o.hidePct ? " ?" : ` ${Math.round(((o.p || 0) / total) * 100)}%`
  const wraps = n <= 4 && outcomes.some(o => (String(o.label ?? "") + pctOf(o)).length > roomFull)
  // Many outcomes with short names (the eleven totals of two dice) go in two
  // columns: one column of eleven set the type at 6.5, under half the size
  // of every other label in the figure.
  const twoCols = n > 7 && outcomes.every(o => String(o.label ?? "").length <= 3)
  const perCol = twoCols ? Math.ceil(n / 2) : n
  const colW = (W - 4 - LX) / 2
  const row = wraps ? Math.min(32, (BOT - TOP) / n) : Math.min(18, (BOT - TOP) / perCol)
  // The ceiling was 8.5, which is the size a mark label USED to be set in,
  // and it stayed behind when that moved to FS: on a two-outcome pie at 360px
  // "Heads 50%" rendered at 10.9 next to a chapter whose other figures had
  // gone to 12.6. It follows FS now, and `room` below is computed from it, so
  // a longer name is cut to the column rather than drawn past it.
  // AND THE LEADING WAS EATING THE TYPE. `row - 7` reserves seven units of
  // space around every line, which on a dice question with eleven outcomes
  // leaves 4.1 and the floor then prints the legend at 5.4: measured on a
  // 360px phone, "2 3%" rendered at 6.9 pixels. The rows are 11.1 units
  // apart and a glyph needs about nine of them, so three and a half is the
  // leading that is actually there. Two outcomes still take the full size.
  const fs = Math.max(6.5, Math.min(FS, row - 3.5))
  const room = Math.max(4, Math.floor((W - 4 - (LX + 13)) / (fs * 0.6)))
  const line = o => {
    const pct = o.hidePct ? " ?" : ` ${Math.round((o.p / total) * 100)}%`
    const name = String(o.label ?? "")
    const max = room - pct.length
    return (name.length > max ? name.slice(0, Math.max(1, max - 1)) + "\u2026" : name) + pct
  }
  const cx = 66, cy = 74, R = 46
  const cols = [pal.warm, pal.sage, pal.sand, pal.ink2]
  // The slice boundaries, worked out before the JSX rather than by a
  // counter mutated inside the map. The counter was correct, since the map
  // runs during this render and nothing else touches it, but a running
  // total hidden in a render callback is a thing to be read twice, and the
  // pair of angles each slice needs is a property of the slice.
  const edges = []
  outcomes.reduce((sum, o) => {
    const next = sum + (o.p || 0)
    edges.push([(sum / total) * Math.PI * 2 - Math.PI / 2,
                (next / total) * Math.PI * 2 - Math.PI / 2])
    return next
  }, 0)
  return (
    <Frame>
      {outcomes.map((o, i) => {
        const [a0, a1] = edges[i]
        const large = a1 - a0 > Math.PI ? 1 : 0
        const d = `M ${cx} ${cy} L ${cx + R * Math.cos(a0)} ${cy + R * Math.sin(a0)} ` +
                  `A ${R} ${R} 0 ${large} 1 ${cx + R * Math.cos(a1)} ${cy + R * Math.sin(a1)} Z`
        return (
          <motion.path key={`o${i}`} d={d} fill={cols[i % cols.length]} opacity={0.82}
            stroke={pal.card} strokeWidth={1.6}
            initial={{ opacity: 0 }} animate={{ opacity: 0.82 }} transition={{ delay: 0.1 + i * 0.12 }}/>
        )
      })}
      {outcomes.map((o, i) => {
        const top = wraps ? Math.max(TOP - 6, cy - (n * row) / 2) : TOP
        const col = twoCols && i >= perCol ? 1 : 0
        const y = top + (i - col * perCol) * row
        const LX = 128 + col * colW
        const lines = wraps
          ? wrapText(String(o.label ?? "") + pctOf(o), fs, W - 4 - (LX + 13), 2)
          : [line(o)]
        return (
          <g key={`lg${i}`}>
            <rect x={LX} y={y} width={Math.min(10, row - 3)} height={Math.min(10, row - 3)}
              rx={3} fill={cols[i % cols.length]}/>
            <text x={LX + 13} y={y + Math.min(9, row - 4)} fontSize={fs}
              fontFamily="'DM Mono',monospace" fill={pal.ink2}>
              {lines.map((l, k) => <tspan key={k} x={LX + 13} dy={k ? fs * 1.2 : 0}>{l}</tspan>)}
            </text>
          </g>
        )
      })}
    </Frame>
  )
}

// ── dots ────────────────────────────────────────────────────────────────────
// Counting problems, with the real n and the real k: choosing 3 from 7 shows
// seven dots and three of them picked out, not a generic cluster.
function VizDots({ spec, pal }) {
  const { n = 6, k = 0, chosen = null, label = null } = spec
  const N = Math.max(1, Math.min(24, n))
  const cols = Math.min(8, Math.max(4, Math.ceil(Math.sqrt(N * 1.6))))
  const rows = Math.ceil(N / cols)
  const pickSet = new Set(chosen || Array.from({ length: Math.min(k, N) }, (_, i) => i))
  const gx = 30, gy = 34, dx = Math.min(24, (W - 2 * gx) / Math.max(1, cols - 1) || 24), dy = 24
  return (
    <Frame>
      {Array.from({ length: N }).map((_, i) => {
        const r = Math.floor(i / cols), c = i % cols
        const on = pickSet.has(i)
        return (
          <motion.circle key={`d${i}`} cx={gx + c * dx} cy={gy + r * dy + (rows < 2 ? 22 : 0)} r={on ? 8 : 6.5}
            fill={on ? pal.warm : "none"} stroke={on ? pal.warm : pal.ink2} strokeWidth={2}
            initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.06 * i }}/>
        )
      })}
      {/* The caption is whatever the question's spec says, and VLabel can
          only slide a word that is narrower than the frame: "6 pairings
          under heads, 6 under tails" is thirty-seven characters, which at
          this size is 253 units in a box 240 wide, so it ran out of both
          ends. Cut to the frame first, slid second. */}
      {label && (
        wrapText(label, 11.4).map((l, k, all) => (
          <VLabel key={`c${k}`} x={W / 2} y={H - 16 + (k - (all.length - 1) / 2) * 14}
            size={11.4} fill={pal.ink2} pal={pal}>{l}</VLabel>
        ))
      )}
    </Frame>
  )
}

// ── triangle ────────────────────────────────────────────────────────────────
// Built from the real side lengths, so a 3-4-5 is drawn right-angled because
// it IS right-angled, not because the drawing was told to look that way.
function VizTriangle({ spec, pal }) {
  const { a = 3, b = 4, c = 5, labels = {} } = spec
  const Ax = 0, Ay = 0, Bx = c, By = 0
  const cosA = Math.max(-1, Math.min(1, (b * b + c * c - a * a) / (2 * b * c)))
  const Cx = b * cosA, Cy = b * Math.sin(Math.acos(cosA))
  const xs = [Ax, Bx, Cx], ys = [Ay, By, Cy]
  const lo = Math.min(...xs), hi = Math.max(...xs)
  const vlo = Math.min(...ys), vhi = Math.max(...ys)
  const spanX = Math.max(hi - lo, 1e-6), spanY = Math.max(vhi - vlo, 1e-6)
  const k = Math.min((W - PAD.l - PAD.r) / spanX, (H - PAD.t - PAD.b) / spanY) * 0.84
  const ox = PAD.l + ((W - PAD.l - PAD.r) - spanX * k) / 2
  const oy = H - PAD.b - ((H - PAD.t - PAD.b) - spanY * k) / 2
  const P2 = (x, y) => [ox + (x - lo) * k, oy - (y - vlo) * k]
  const [ax, ay] = P2(Ax, Ay), [bx, by] = P2(Bx, By), [cx2, cy2] = P2(Cx, Cy)
  // A side label belongs beside its own side, not on it, and the direction
  // that means is away from the middle of the triangle. Pushed out along the
  // line from the centroid, two labels that would have been written one on top
  // of the other separate, whatever shape the sides make.
  //
  // Whatever shape, but not whatever length. In a tall thin triangle the
  // vertical side and the hypotenuse have midpoints a few units apart while
  // their labels are twenty units wide, so pushing them apart sideways runs
  // them into the frame and they were clamped back on top of each other:
  // "13 = |v|" through "12 (z)", "|u|=√45" through "the part left over". A
  // label does not have to sit at the midpoint, though. It can slide along its
  // own side, which keeps it beside the side it names and moves it out of the
  // other label's line entirely. Each one is offered the midpoint first, so a
  // triangle with room to spare looks exactly as it did.
  const gx = (ax + bx + cx2) / 3, gy = (ay + by + cy2) / 3
  const outline = [[ax, ay], [bx, by], [cx2, cy2], [ax, ay]]
  const ALONG = [0.5, 0.34, 0.66, 0.24, 0.76]
  const sideLabel = (p, q, txt, taken) => {
    // Measured at the size the label is drawn in (10.8), not at 9: the
    // narrower estimate let "|u−v|=√41" and "|v|=√27" be judged clear of
    // each other while the drawn words overlapped.
    const w = String(txt).length * 10.8 * 0.6 + 2
    let best = null, bestCost = Infinity
    for (const t of ALONG) {
      const mx = p[0] + (q[0] - p[0]) * t, my = p[1] + (q[1] - p[1]) * t
      const dx = mx - gx, dy = my - gy, L = Math.hypot(dx, dy) || 1
      // Pushed out by enough to clear the side with the WHOLE label, not
      // only its centre: a label beside a vertical side needs half its own
      // width of room, and "2 m" was drawn across the pole it named.
      const off = 7 + Math.abs(dx / L) * (w / 2) + Math.abs(dy / L) * 6
      const x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, mx + (dx / L) * off))
      const y = Math.max(11, Math.min(H - 4, my + (dy / L) * off + 3))
      const box = { x1: x - w / 2, x2: x + w / 2, y1: y - 9, y2: y + 3 }
      let cost = 0
      for (const b of taken) cost += overlapArea(box, b)
      cost += 40 * crossings(box, [outline])
      if (cost === 0) { taken.push(box); return [x, y] }
      if (cost < bestCost) { bestCost = cost; best = [x, y, box] }
    }
    taken.push(best[2])
    return [best[0], best[1]]
  }
  const triTaken = []
  const sideLabels = [
    [[bx, by], [cx2, cy2], labels.a ?? a],
    [[ax, ay], [cx2, cy2], labels.b ?? b],
    [[ax, ay], [bx, by], labels.c ?? c],
  ].map(([p, q, txt]) => [sideLabel(p, q, txt, triTaken), txt])
  return (
    <Frame>
      <motion.polygon points={`${ax},${ay} ${bx},${by} ${cx2},${cy2}`}
        fill={pal.sage} fillOpacity={0.16} stroke={pal.warm} strokeWidth={3} strokeLinejoin="round"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}/>
      {/* A right angle is the whole point of half the questions that draw
          a triangle, and the figure showed it only by luck of proportion.
          When the sides say the corner at A is square, it gets the square. */}
      {Math.abs(a * a - (b * b + c * c)) < 1e-6 * Math.max(1, a * a) && (() => {
        const ux = (bx - ax), uy = (by - ay), vx = (cx2 - ax), vy = (cy2 - ay)
        const lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1, m = 11
        const p1 = [ax + ux / lu * m, ay + uy / lu * m], p3 = [ax + vx / lv * m, ay + vy / lv * m]
        const p2 = [p1[0] + vx / lv * m, p1[1] + vy / lv * m]
        return <path d={`M ${p1[0]} ${p1[1]} L ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]}`}
                     fill="none" stroke={pal.warm} strokeWidth={1.8}/>
      })()}
      {sideLabels.map(([pt, txt], i) => (
        <VLabel key={`tl${i}`} x={pt[0]} y={pt[1]} size={10.8} fill={pal.ink2} pal={pal}>
          {txt}
        </VLabel>
      ))}
    </Frame>
  )
}

// ── polygon ─────────────────────────────────────────────────────────────────
// A regular polygon, for the angle-sum questions, which were drawing a
// triangle under "the interior angles of a hexagon". `mark` puts an arc
// and a word at one corner, the angle being asked about.
function VizPolygon({ spec, pal }) {
  const { n = 6, mark = null } = spec
  const N = Math.max(3, Math.min(12, Math.round(n)))
  const cx = W / 2, cy = 72, R = 54
  const pts = Array.from({ length: N }, (_, i) => {
    const a = -Math.PI / 2 + Math.PI / N + (i * 2 * Math.PI) / N
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)]
  })
  const d = pts.map((p, i) => `${i ? "L" : "M"} ${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" ") + " Z"
  // the corner at the bottom left, so the arc opens into the shape
  const k = Math.floor(N / 2), P = pts[k], A = pts[(k + 1) % N], B = pts[(k - 1 + N) % N]
  const u = (Q) => { const dx = Q[0] - P[0], dy = Q[1] - P[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l] }
  const ua = u(A), ub = u(B), r = 15
  const arc = `M ${P[0] + ua[0] * r} ${P[1] + ua[1] * r} A ${r} ${r} 0 0 0 ${P[0] + ub[0] * r} ${P[1] + ub[1] * r}`
  const bis = [ua[0] + ub[0], ua[1] + ub[1]], bl = Math.hypot(bis[0], bis[1]) || 1
  return (
    <Frame>
      <motion.path d={d} fill={pal.sage} fillOpacity={0.14} stroke={pal.warm} strokeWidth={3}
        strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 1, ease: "easeInOut" }}/>
      {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={3.4} fill={pal.warm}/>)}
      {mark != null && (
        <g>
          <path d={arc} fill="none" stroke={pal.sand} strokeWidth={2.2}/>
          <VLabel x={P[0] + bis[0] / bl * 30} y={P[1] + bis[1] / bl * 30 + 4} fill={pal.ink2} pal={pal}>{mark}</VLabel>
        </g>
      )}
    </Frame>
  )
}

// ── transversal ─────────────────────────────────────────────────────────────
// Two parallel lines and a line crossing them, with the given angle marked
// at the top crossing and the asked one at the bottom, on the same side.
function VizTransversal({ spec, pal }) {
  const { angle = 110, ask = "?" } = spec
  const y1 = 46, y2 = 106, x0 = 20, x1 = W - 20
  const t = (angle * Math.PI) / 180
  // the crossing line's downward direction, chosen so that the angle between
  // the parallel's LEFT ray and it, at the top crossing, is the given one:
  // that angle sits inside the parallels, on the left of the crossing line,
  // and the asked one is its partner on the same side at the bottom.
  const ux = -Math.cos(t), uy = Math.sin(t)
  const X1 = W / 2 - 10 - (ux / uy) * 30, X2 = X1 + (ux / uy) * (y2 - y1)
  const ext = 40, r = 15
  return (
    <Frame>
      {[y1, y2].map(y => (
        <g key={y}>
          <line x1={x0} y1={y} x2={x1} y2={y} stroke={pal.ink2} strokeWidth={2}/>
          <path d={`M ${x1 - 26} ${y - 4} L ${x1 - 20} ${y} L ${x1 - 26} ${y + 4}`} fill="none" stroke={pal.ink2} strokeWidth={1.6}/>
        </g>
      ))}
      <motion.line x1={X1 - ux * ext} y1={y1 - uy * ext} x2={X2 + ux * ext} y2={y2 + uy * ext}
        stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }}/>
      <path d={`M ${X1 - r} ${y1} A ${r} ${r} 0 0 0 ${X1 + ux * r} ${y1 + uy * r}`}
        fill="none" stroke={pal.warm} strokeWidth={2.4}/>
      <VLabel x={X1 - 20} y={y1 + 22} anchor="end" fill={pal.warm} pal={pal}>{`${angle}\u00b0`}</VLabel>
      <path d={`M ${X2 - r} ${y2} A ${r} ${r} 0 0 1 ${X2 - ux * r} ${y2 - uy * r}`}
        fill="none" stroke={pal.sage} strokeWidth={2.4}/>
      <VLabel x={X2 - 20} y={y2 - 10} anchor="end" fill={pal.sage} pal={pal}>{ask}</VLabel>
    </Frame>
  )
}

// ── solid3d ─────────────────────────────────────────────────────────────────
function VizSolid({ spec, pal }) {
  const { shape = "cube", w = 3, d = 3, h = 3, label = null } = spec
  const k = 26 / Math.max(w, d, h, 1) * 1.5
  const W2 = w * k, D2 = d * k * 0.5, H2 = h * k
  const x = 120 - (W2 + D2) / 2, y = 96
  const body = shape === "cylinder" || shape === "sphere" || shape === "cone"
  return (
    <Frame>
      {body ? (
        shape === "sphere" ? (
          <circle cx={120} cy={74} r={Math.min(46, h * k / 2 + 14)} fill={pal.warm} fillOpacity={0.2}
            stroke={pal.warm} strokeWidth={3}/>
        ) : shape === "cone" ? (
          <polygon points={`120,${y - H2} ${120 - W2 / 2},${y} ${120 + W2 / 2},${y}`}
            fill={pal.warm} fillOpacity={0.2} stroke={pal.warm} strokeWidth={3}/>
        ) : (
          <g>
            <rect x={120 - W2 / 2} y={y - H2} width={W2} height={H2} fill={pal.warm} fillOpacity={0.18}
              stroke={pal.warm} strokeWidth={3}/>
            <ellipse cx={120} cy={y - H2} rx={W2 / 2} ry={D2 / 2} fill={pal.card}
              stroke={pal.warm} strokeWidth={3}/>
            <ellipse cx={120} cy={y} rx={W2 / 2} ry={D2 / 2} fill="none" stroke={pal.warm} strokeWidth={3}/>
          </g>
        )
      ) : (
        <g>
          <polygon points={`${x},${y} ${x + W2},${y} ${x + W2},${y - H2} ${x},${y - H2}`}
            fill={pal.warm} fillOpacity={0.2} stroke={pal.warm} strokeWidth={2.6}/>
          <polygon points={`${x},${y - H2} ${x + W2},${y - H2} ${x + W2 + D2},${y - H2 - D2} ${x + D2},${y - H2 - D2}`}
            fill={pal.sage} fillOpacity={0.22} stroke={pal.warm} strokeWidth={2.6}/>
          <polygon points={`${x + W2},${y} ${x + W2 + D2},${y - D2} ${x + W2 + D2},${y - H2 - D2} ${x + W2},${y - H2}`}
            fill={pal.sand} fillOpacity={0.22} stroke={pal.warm} strokeWidth={2.6}/>
        </g>
      )}
      {label && (
        wrapText(label, 11.4).map((l, k, all) => (
          <VLabel key={`c${k}`} x={120} y={H - 14 + (k - (all.length - 1) / 2) * 14}
            size={11.4} fill={pal.ink2} pal={pal}>{l}</VLabel>
        ))
      )}
    </Frame>
  )
}

// ── parametric ──────────────────────────────────────────────────────────────
function VizParametric({ spec, pal }) {
  const { x, y, tmin = 0, tmax = 6.283, marks = [] } = spec
  const pts = []
  for (let i = 0; i <= 260; i++) {
    const t = tmin + ((tmax - tmin) * i) / 260
    const X = x(t), Y = y(t)
    if (Number.isFinite(X) && Number.isFinite(Y)) pts.push([X, Y])
  }
  if (!pts.length) return <Frame/>
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  const padX = (Math.max(...xs) - Math.min(...xs) || 1) * 0.18
  const padY = (Math.max(...ys) - Math.min(...ys) || 1) * 0.18
  // A loop is a shape, and a shape is only itself at one scale: x=cos t,
  // y=sin t has to be drawn round under a question whose answer is "A circle".
  const S = makeScale(equalWindow({ xmin: Math.min(...xs) - padX, xmax: Math.max(...xs) + padX,
                        ymin: Math.min(...ys) - padY, ymax: Math.max(...ys) + padY }))
  const d = pts.map((p, i) => `${i ? "L" : "M"} ${S.px(p[0]).toFixed(2)} ${S.py(p[1]).toFixed(2)}`).join(" ")
  // Same layout pass the plot kind runs, for the same reason: two marks close
  // together on a loop write their labels on one line unless one of them is
  // sent to another place around its own dot.
  // The mask flags a held-back mark rather than dropping it, and the flag
  // has to survive this mapping or the parametric kind would keep drawing
  // the disc the plot kind now holds back.
  const pmarks = marks.map(t => ({
    x: x(typeof t === "number" ? t : t.t), y: y(typeof t === "number" ? t : t.t),
    label: typeof t === "number" ? null : t.label,
    hide: typeof t === "number" ? false : !!t.hide,
  }))
  const pboxes = new Map()
  const taken = []
  for (const m of pmarks) {
    if (m.label == null || !Number.isFinite(m.x)) continue
    const box = placeLabel(S, m, taken, [pts.map(p => [S.px(p[0]), S.py(p[1])])])
    taken.push(box); pboxes.set(m, box)
  }
  return (
    <Frame>
      <Axes S={S} pal={pal} hide={[...pboxes.values()]} part="lines"/>
      <motion.path d={d} fill="none" stroke={pal.warm} strokeWidth={3.2} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: "easeInOut" }}/>
      <Axes S={S} pal={pal} hide={[...pboxes.values()]} part="labels"/>
      {pmarks.map((m, i) => (
        <Dot key={`pm${i}`} S={S} pal={pal} i={i} m={m} box={pboxes.get(m)}/>
      ))}
    </Frame>
  )
}

// ── A picture for logic ──────────────────────────────────────────────────────
// Nothing else in the kit draws an implication, and bolting a parabola onto
// "if P then Q" would be decoration, which this file refuses to do. This is
// the one picture logic actually has. "If P then Q" is P sitting wholly
// inside Q, and once it is drawn that way four separate exam topics stop
// being separate. The contrapositive is the same picture read from outside
// in. The converse fails because Q has room that P does not fill. P is
// sufficient because landing in it lands in Q; Q is necessary because
// leaving it leaves P. And affirming the consequent is one dot, placed in Q
// outside P, which is the whole fallacy in one mark on a page.
//
// spec: { kind:"implication", p:"n even", q:"n² even",
//         iff:false,            // true draws them as one region, not nested
//         dot:"gap" | "p" | "outside" | null,
//         note:"..." }
function VizImplication({ spec, pal }) {
  const { p = "P", q = "Q", iff = false, dot = null, note = null } = spec
  const cx = W / 2, cy = 58
  const QRX = 76, QRY = 40
  const PRX = iff ? 70 : 34, PRY = iff ? 36 : 22
  const pcx = iff ? cx : cx - 20
  // fillOpacity, not opacity: framer animates opacity to 1 on entry and would
  // otherwise wipe out a flat opacity attribute and paint both regions solid.
  return (
    <Frame>
      <motion.ellipse cx={cx} cy={cy} rx={QRX} ry={QRY}
        fill={pal.sage} fillOpacity={0.15} stroke={pal.sage} strokeWidth={1.8}
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5 }} style={{ transformOrigin: `${cx}px ${cy}px` }}/>
      <motion.ellipse cx={pcx} cy={cy} rx={PRX} ry={PRY}
        fill={pal.warm} fillOpacity={0.2} stroke={pal.warm} strokeWidth={2}
        strokeDasharray={iff ? "5 3" : undefined}
        initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.18 }}
        style={{ transformOrigin: `${pcx}px ${cy}px` }}/>

      {/* the one dot that names the case being argued about: inside P, in the
          gap between P and Q, or outside Q altogether */}
      {dot && (
        <motion.circle
          cx={dot === "p" ? pcx : dot === "gap" ? cx + 46 : cx + QRX + 18}
          cy={dot === "outside" ? cy - QRY - 6 : cy}
          r={4.6} fill={pal.sand} stroke={pal.ink} strokeWidth={1.4}
          initial={{ scale: 0 }} animate={{ scale: 1 }}
          transition={{ delay: 0.55, type: "spring", stiffness: 340, damping: 16 }}/>
      )}

      {/* Legend under the shapes rather than labels inside them: the regions
          are small and tinted, and coloured text on its own tint is the one
          thing guaranteed to be unreadable. The two entries are measured:
          side by side and centred when they fit, one above the other when
          they do not. "not divisible by 6" in the second slot used to start
          at the middle of the frame and run off its right edge. */}
      {(() => {
        const fs = 10.1, cw = fs * 0.6
        const wOf = t => 16 + String(t).length * cw
        const wp = wOf(p), wq = wOf(q), gap = 18
        const one = wp + gap + wq <= W - 8
        const rows = one
          ? [[p, pal.warm, 0.35, cx - (wp + gap + wq) / 2, 120], [q, pal.sage, 0.3, cx - (wp + gap + wq) / 2 + wp + gap, 120]]
          : [[p, pal.warm, 0.35, cx - wp / 2, 112], [q, pal.sage, 0.3, cx - wq / 2, 126]]
        return (
          <g>
            {rows.map(([t, c, o, x, y], k) => (
              <g key={k}>
                <rect x={Math.max(2, x)} y={y - 8} width={11} height={9} rx={2.5}
                  fill={c} fillOpacity={o} stroke={c} strokeWidth={1.4}/>
                <text x={Math.max(2, x) + 16} y={y} fontSize={fs} fontWeight={700}
                  fontFamily="'DM Mono',monospace" fill={pal.ink}>{fitText(t, fs, W - 22)}</text>
              </g>
            ))}
          </g>
        )
      })()}

      {note && (
        <text x={cx} y={140} textAnchor="middle" fontSize={9.4}
          fontFamily="'DM Mono',monospace" fill={pal.ink2}><Lines lines={wrapText(note, 9.4)} x={cx} y={wrapText(note, 9.4).length > 1 ? 140.8 : 140} size={9.4}/></text>
      )}
    </Frame>
  )
}

// ── The shape of a proof by contradiction ────────────────────────────────────
// Not a Venn diagram: contradiction is not about regions, it is about one
// assumption being made to produce a statement and its own negation. So the
// picture is the structure itself. The opposite is assumed at the top,
// followed down, and it arrives at two boxes that cannot both be true. The
// ⊥ under them is where the assumption dies, and the only thing left
// standing is what was to be proved.
//
// spec: { kind:"contradiction", assume:"√2 = a/b in lowest terms",
//         left:"a is even", right:"b is even", note:"..." }
function VizContradiction({ spec, pal }) {
  const { assume = L("assume the opposite", "supponi il contrario"), left = "R", right = L("not R", "non R"), note = null } = spec
  const cx = W / 2
  const boxW = 88, boxH = 22
  const lx = cx - boxW - 6, rx = cx + 6
  const topY = 20, midY = 66
  // Every box is as wide as its words, up to the frame, and the words step
  // down in size only if the frame is still too narrow: the Italian
  // "√2 = a/b, ridotta ai minimi termini" ran out of both ends of a fixed
  // 184-unit box.
  const fitFs = (t, room) => Math.min(9.8, room / (Math.max(1, String(t).length) * 0.6))
  const fsTop = fitFs(assume, W - 20)
  const topW = Math.max(184, Math.min(W - 4, String(assume).length * fsTop * 0.6 + 18))
  return (
    <Frame>
      <motion.rect x={cx - topW / 2} y={topY} width={topW} height={boxH} rx={6}
        fill={pal.warm} fillOpacity={0.16} stroke={pal.warm} strokeWidth={1.8}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}/>
      <text x={cx} y={topY + 15} textAnchor="middle" fontSize={fsTop} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={pal.ink}>{assume}</text>

      {[[lx + boxW / 2, left], [rx + boxW / 2, right]].map(([x, label], i) => (
        <g key={i}>
          <motion.line x1={cx} y1={topY + boxH} x2={x} y2={midY} stroke={pal.ink2}
            strokeWidth={1.4} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, delay: 0.25 + i * 0.1 }}/>
          {/* opacity only: framer reads `y` on a motion element as a
              transform offset rather than the SVG attribute, so animating
              it here slid both boxes a whole midY down the frame and left
              their labels behind. */}
          <motion.rect x={x - boxW / 2} y={midY} width={boxW} height={boxH} rx={6}
            fill={pal.sage} fillOpacity={0.16} stroke={pal.sage} strokeWidth={1.6}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ duration: 0.35, delay: 0.45 + i * 0.1 }}/>
          <text x={x} y={midY + 15} textAnchor="middle" fontSize={fitFs(label, boxW - 8)} fontWeight={700}
            fontFamily="'DM Mono',monospace" fill={pal.ink}>{label}</text>
        </g>
      ))}

      <motion.text x={cx} y={midY + 46} textAnchor="middle" fontSize={17} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={pal.warm}
        initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.85, type: "spring", stiffness: 300, damping: 16 }}>⊥</motion.text>
      <text x={cx} y={midY + 62} textAnchor="middle" fontSize={9.1}
        fontFamily="'DM Mono',monospace" fill={pal.ink2}>
        <Lines lines={wrapText(note || L("both cannot hold, so the assumption goes", "non possono valere entrambe, quindi l'ipotesi cade"), 9.1)} x={cx} y={midY + 62} size={9.1}/>
      </text>
    </Frame>
  )
}

// ── Induction, as the thing everyone already pictures ────────────────────────
// A base case that does nothing on its own and a step that does nothing on
// its own: together they knock the whole row down. The first domino is
// tipped, the arrows are the step, and the greyed one at the end is the part
// nobody checks by hand and never has to.
// spec: { kind:"dominoes", n:6, note:"..." }
function VizDominoes({ spec, pal }) {
  const { n = 6, note = null } = spec
  const y = 44, h = 44, wBox = 11
  const gap = (W - PAD.l - PAD.r - wBox) / (n - 1)
  return (
    <Frame>
      {Array.from({ length: n }).map((_, i) => {
        const x = PAD.l + i * gap
        const last = i === n - 1
        return (
          <g key={i}>
            <motion.rect x={x} y={y} width={wBox} height={h} rx={2.5}
              fill={i === 0 ? pal.warm : pal.sage} fillOpacity={last ? 0.14 : 0.3}
              stroke={i === 0 ? pal.warm : pal.sage} strokeWidth={1.6}
              strokeDasharray={last ? "4 3" : undefined}
              initial={{ rotate: 0, opacity: 0 }}
              animate={{ rotate: i === 0 ? -22 : 0, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.1 + i * 0.07 }}
              style={{ transformOrigin: `${x + wBox}px ${y + h}px` }}/>
            {i < n - 1 && (
              <motion.line x1={x + wBox + 2} y1={y + h / 2} x2={x + gap - 2} y2={y + h / 2}
                stroke={pal.ink2} strokeWidth={1.2} strokeDasharray="3 2"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
                transition={{ duration: 0.3, delay: 0.3 + i * 0.07 }}/>
            )}
          </g>
        )
      })}
      <text x={PAD.l + 5} y={y - 8} fontSize={9.6} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={pal.warm}>{L("base case", "caso base")}</text>
      <text x={W - PAD.r} y={y - 8} textAnchor="end" fontSize={9.6} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={pal.ink2}>{L("never checked by hand", "mai verificate a mano")}</text>
      <text x={W / 2} y={y + h + 24} textAnchor="middle" fontSize={9.4}
        fontFamily="'DM Mono',monospace" fill={pal.ink2}>
        <Lines lines={wrapText(note || L("one push, plus each one tipping the next", "una spinta, e ognuna fa cadere la successiva"), 9.4)} x={W / 2} y={y + h + 24} size={9.4}/>
      </text>
    </Frame>
  )
}

const VIZ_KINDS = {
  plot: VizPlot,
  numberline: VizNumberline,
  unitcircle: VizUnitCircle,
  complexplane: VizComplexPlane,
  sequence: VizSequence,
  probability: VizProbability,
  dots: VizDots,
  triangle: VizTriangle,
  solid: VizSolid,
  parametric: VizParametric,
  implication: VizImplication,
  contradiction: VizContradiction,
  dominoes: VizDominoes,
  polygon: VizPolygon,
  transversal: VizTransversal,
}

export function renderViz(spec, pal, dark) {
  const R = VIZ_KINDS[spec && spec.kind]
  if (!R) return null
  return R({ spec, pal, dark })
}


// ── A PICTURE MUST NOT ANSWER THE QUESTION UNDER IT ─────────────────────
// The engine draws the real function, which is right: "Solve x²−9=0" should
// show the curve that crosses at ±3. What it must not do is print "3" beside
// the crossing, which is what 142 of the 603 mark labels in the bank did. On
// "Positive root:" the answer was legible above the options, and on "Sum of
// roots of x²−8x+7" both roots were printed, which is the addition the
// question is asking for.
//
// The rule is computed, not hand-maintained: a mark that shows a NUMBER THE
// QUESTION DID NOT GIVE YOU is held back until the reader has answered, and
// comes back with the explanation. So "The roots are x=−2 and x=3. Solution
// set:" keeps its labels, because the question gave them, while "Positive
// root:" loses them. Descriptive labels with no number in them ("vertex",
// "lowest point", "negative here") are reasoning rather than values read
// off, and always stay.
//
// TWO THINGS WERE WRONG WITH THE FIRST VERSION OF THIS RULE, AND A PROBE
// FOUND BOTH.
//
// It only looked at labels that were a BARE number, so "min at x=3" on "At
// what x does x²−6x have its minimum?", "DE = 15" on a similar-triangles
// question asking for DE, and "x ≈ 3.56" on "Solve 3^x = 50" were all
// printed above the options. Any number in the label is a number read off,
// whatever words surround it.
//
// And it held back the LABEL while leaving the DOT exactly where it was. On
// "Solve 3x²=12x. The complete solution set is:" the two discs sat on the
// axis at 0 and at 4, on an axis ticked −2, 2, 6, with the options reading
// "x=0 and x=4 / x=4 only / x=0 and x=−4". The label was gone and the answer
// was still legible from across the room. A mark that carries a value you
// were not given is not drawn at all until you have answered.
//
// Measured over the whole bank: 320 marks, of which 73 were held back before
// and 218 are now, 72 keep their labels because the question states those
// numbers itself, and 30 are wordy labels with no number in them.
//
// The mark is flagged rather than removed, because the plot sizes its own
// y-range from the marks: dropping them would move the axes between the
// question and the explanation, and the curve would jump as the answer
// arrives. `points` on a number line are deliberately NOT touched: there the
// critical points are the step the question is testing and the shading is
// the answer, which is handled separately below.
// Two fields in the bank carry labelled positions: `marks` (194 specs) and
// `points` (38, the number lines).
const LABELLED_FIELDS = ["marks", "points"]
// Whitespace, case and the two kinds of minus removed, so "AB = 5" in a
// label and "If AB = 5," in the question are the same string.
function tight(t) {
  return String(t == null ? "" : t).toLowerCase().replace(/[−–]/g, "-").replace(/\s+/g, "")
}
export function maskAnswerLabels(viz, qText, revealed, answerText) {
  if (!viz || revealed) return viz
  const q = tight(qText)
  const ans = tight(answerText)
  // A label earns its place by repeating something the question already
  // said. Anything else is an annotation the reader was not given, and the
  // disc under it points at a coordinate on a ticked axis, which is the
  // same information without the words. The second half closes the one
  // collision the first half cannot see: on "lim(x→2) (x²−4)/(x−2):" the
  // label "4" is in the question, inside x²−4, and it is also the answer.
  // Measured over the bank: 320 marks, 45 kept, 275 held back, and 5 of
  // those 275 are exactly that collision.
  const earned = label => {
    const t = tight(label)
    return !!t && q.includes(t) && t !== ans
  }
  let out = viz, touched = false
  // `marks` lose the label AND the disc; `points` lose only the label,
  // because a number line with no points on it is an empty line and finding
  // those points is what the question is asking for.
  for (const field of LABELLED_FIELDS) {
    if (!Array.isArray(viz[field])) continue
    const dropDot = field === "marks"
    let hit = false
    const next = viz[field].map(m => {
      // On the complex plane an unlabelled point still prints its value as
      // its name, so it is judged like any written label: "The conjugate of
      // 3−2i" drew its second point as "3+2i", the answer, by itself.
      if (m && m.label === undefined && viz.kind === "complexplane") {
        if (earned(complexName(m))) return m
        hit = true
        return { ...m, label: null }
      }
      if (m && m.label == null) {
        // An unlabelled disc is still a coordinate, and on a ticked axis a
        // coordinate is a value. Only `marks` carry these.
        if (!dropDot || m.hide) return m
        hit = true
        return { ...m, hide: true }
      }
      if (earned(m && m.label)) return m
      hit = true
      return dropDot ? { ...m, label: null, hide: true } : { ...m, label: null }
    })
    if (hit) { out = { ...out, [field]: next }; touched = true }
  }
  // AND THE SHADING ON A NUMBER LINE IS THE ANSWER ITSELF. Fifteen specs
  // shade the solution set of the inequality the question is asking for:
  // "Solution set of x²−4>0" drew the two rays the four options are choosing
  // between. The critical points stay, because finding them is the step the
  // question is really testing; the shading arrives with the explanation.
  if (Array.isArray(viz.intervals) && viz.intervals.length) {
    out = { ...out, intervals: [] }
    touched = true
  }
  // AND A PIE THAT PRINTS THE ANSWER AS A PERCENTAGE. "P(not rolling a 6)"
  // drew "Not a 6 83%" beside the pie, with 0.833333 among the options. The
  // slice that IS the answer keeps its size and its name and loses its
  // number until the explanation is open; the others are the data the
  // question gives, and they stay.
  if (viz.kind === "probability" && Array.isArray(viz.outcomes)) {
    const raw = String(answerText || "").replace(",", ".").trim()
    let v = Number(raw.replace(/%$/, ""))
    if (Number.isFinite(v) && /%$/.test(raw)) v = v / 100
    if (Number.isFinite(v) && v > 0 && v < 1) {
      const total = viz.outcomes.reduce((t, o) => t + (o.p || 0), 0) || 1
      let hit = false
      const next = viz.outcomes.map(o => {
        if (Math.abs((o.p || 0) / total - v) < 0.006) { hit = true; return { ...o, hidePct: true } }
        return o
      })
      if (hit) { out = { ...out, outcomes: next }; touched = true }
    }
  }
  // AND THE UNIT CIRCLE PRINTED THE POINT. "sin(30°) =" drew the point
  // with "(0.87, 0.5)" beside it, which is the answer written out, and on
  // "At θ=120°, cos(θ) =" the same label said −0.5. The point, the radius
  // and the two legs stay, because reading them is the skill; the numbers
  // come back with the explanation. The angle stays only when the question
  // itself gave it: 73.74° or 247.38° are steps of the working, not data.
  if (viz.kind === "unitcircle") {
    const deg = String(viz.angle ?? 30)
    out = { ...out, hideCoords: true, hideAngle: !q.includes(tight(deg)) }
    touched = true
  }
  // AND A TRIANGLE THAT WROTE ITS OWN ANSWER ON A SIDE. "Legs 6 and 8.
  // Hypotenuse:" labelled the long side "c = 10". A number in a side label
  // that is the answer, and that the question did not give, becomes "?".
  // The same for the caption under a set of dots: "GCD of 12 and 18" was
  // captioned "18 = 12 + 6".
  const av = numberOf(answerText)
  if (av != null && ((viz.kind === "triangle" && viz.labels) || (viz.kind === "dots" && viz.label))) {
    const given = new Set((String(qText || "").match(GIVEN_RE) || []).map(toNum))
    let hit = false
    const hide = str => String(str ?? "").replace(NUM_RE, t => {
      const n = toNum(t)
      if (Math.abs(n - av) < 1e-9 && !given.has(n)) { hit = true; return "?" }
      return t
    })
    if (viz.kind === "triangle") {
      const labels = {}
      for (const [k, v] of Object.entries(viz.labels)) labels[k] = hide(v)
      if (hit) { out = { ...out, labels }; touched = true }
    } else {
      const label = hide(viz.label)
      if (hit) { out = { ...out, label }; touched = true }
    }
  }
  return touched ? out : viz
}

const NUM_RE = /\d+(?:[.,]\d+)?/g
// A number the question GIVES: "3D" and "2x" are not the values 3 and 2.
const GIVEN_RE = /\d+(?:[.,]\d+)?(?![A-Za-z\d])/g
const toNum = t => Number(String(t).replace(",", "."))
function numberOf(text) {
  const m = String(text || "").match(/^\s*[−-]?\d+(?:[.,]\d+)?/)
  return m ? toNum(m[0].replace("−", "-")) : null
}

export default function PracticeVisual({ tag, viz, dark, seed, qText = "", revealed = false,
                                        answerText = "", bare = false, style, masked = false }) {
  const pal = P(dark)
  let content = null
  // `masked`: the caller has already held the labels back on the English
  // spec, before translating it. Judging an Italian label against the
  // English question would hold back every label that has words in it.
  if (!masked) viz = maskAnswerLabels(viz, qText, revealed, answerText)
  // A question's own spec wins. The topic tag stays as the fallback so a
  // question that has not been given a spec yet still shows something rather
  // than a hole, and so does a spec that throws.
  if (viz && VIZ_KINDS[viz.kind]) {
    try {
      content = renderViz(viz, pal, dark)
    } catch (e) {
      console.warn("PracticeVisual: viz spec failed, falling back to tag:", viz.kind, e)
      content = null
    }
  }
  if (!content) {
    const Renderer = TAG_RENDERERS[tag] || VGeneric
    try {
      // Called directly (not as `<Renderer/>`) so a thrown error is caught
      // right here, synchronously. Letting it flow through as a lazily
      // rendered JSX element would defer the throw into React's own render
      // phase, past this try/catch.
      content = Renderer({ pal, dark, seed })
    } catch (e) {
      console.warn("PracticeVisual render failed for tag:", tag, e)
      content = VGeneric({ pal, dark, seed })
    }
  }
  return (
    // A fixed pixel height across the full column letterboxes the picture:
    // every diagram here is drawn on a 240 by 150 viewBox, so on a wide
    // column the drawing shrinks to a fraction of its box and sits in a
    // field of empty background. The box is the shape of what it holds, and
    // it is centred.
    // `bare` is for the picture when it is already inside the question's own
    // card: a bordered box inside a bordered card is two frames around one
    // thing, so the panel keeps its tint and drops its edge and its shadow.
    <div style={{
      // THE BOX WAS A DIFFERENT SHAPE FROM THE DRAWING IN IT. Every figure
      // here is drawn on a 240 by 150 viewBox, which is 1.6, inside a box of
      // 1.74, and `meet` scales to whichever side runs out first: the height.
      // So the drawing was scaled by 1.23 rather than 1.34 on a 360px phone
      // and sat in two empty bands, and since every word in a figure is set
      // in viewBox units, that lost scale came straight off the type. Same
      // shape as its contents now: no bands, and nine per cent more figure.
      width: "100%", maxWidth: 620, aspectRatio: `${W} / ${H}`, margin: "0 auto 1.5rem",
      borderRadius: bare ? 14 : 18, overflow: "hidden",
      background: dark ? "linear-gradient(160deg,#1c1712,#161310)" : "linear-gradient(160deg,#fcf9f3,#f0eade)",
      border: bare ? "none" : `1.5px solid ${pal.bdr}`,
      boxShadow: bare ? "none" : (dark ? "none" : "0 4px 16px rgba(60,40,20,0.06)"),
      display: "flex", alignItems: "center", justifyContent: "center",
      ...style,
    }}>
      {content}
    </div>
  )
}
