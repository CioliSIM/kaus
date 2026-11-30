// moduleMotif.jsx: the twenty-two line drawings, in one place.
//
// WHY IT MOVED. This lived inside Home.jsx, which is three hundred and
// thirty kilobytes of home page, so the only way for anything else in the
// app to draw a chapter's own diagram was to import the home page. It is a
// pure drawing with no state and no dependencies, and it is wanted in two
// places now: the chapter cards on the home page, where it always was, and
// the chapter's opening page, where the three application cards used to run
// nine hundred pixels down a phone with nothing drawn anywhere in them.
//
// One hand-drawn diagram per module rather than one per category: a shared
// category motif plus a giant ghost emoji reads as arbitrary rather than
// meaningful. Each of the 22 modules gets a small line-art sketch of the
// idea it teaches, the classic textbook diagram for that topic rather than
// a generic decoration. Keyed by module number so the mapping stays 1:1 and
// unambiguous as MODULES grows.
//
// SECOND PASS, AND THE BRIEF WAS CORRECTNESS. Simone: "se le accentuassi e
// migliorassi ancora di piu, e rendessi ancora piu corrette ed esplicative
// per quei moduli faresti qualcosa di perfetto." Several of them drew the
// subject's general shape without drawing the thing the chapter is about: a
// parabola with no roots on it for a chapter about roots, a wavy line for
// parametric curves when the whole point is a curve that cannot be a
// function, a winner's podium for Olympiad, which says nothing
// mathematical at all. Several more were drawn by hand-fitting Bezier
// control points, so the parts did not actually meet: the integral strips
// were cut to a sine while the curve above them was a quadratic, and none
// of them reached it. Anything with a real shape is generated from the
// function itself now, so the roots sit where the curve crosses and the
// strips stop where the curve is.
export const MOTIF_W = 300, MOTIF_H = 92

// A polyline through f, sampled finely enough that the curve reads as drawn
// rather than as a chain of segments.
function motifPath(f, x0, x1, steps = 56) {
  const pts = []
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (x1 - x0) * (i / steps)
    pts.push(`${x.toFixed(1)},${f(x).toFixed(1)}`)
  }
  return pts.join(" ")
}

export function ModuleMotif({ n, tint, fade }) {
  // The same 22 diagrams do double duty: full size and pale over the
  // header's colour gradient by default, or small, cropped and tinted in
  // the module's own colour for the emblem stamped into the content area
  // below. Passing `tint`/`fade` reuses this line art there instead of
  // needing a second icon set.
  const s = tint || "rgba(255,255,255,0.3)"
  const line = { fill:"none", stroke:s, strokeWidth:2.6, strokeLinecap:"round", strokeLinejoin:"round" }
  const thin = { fill:"none", stroke:s, strokeWidth:1.5, strokeLinecap:"round" }
  const dash = { fill:"none", stroke:s, strokeWidth:1.5, strokeDasharray:"4 5" }
  const wrap = { position:"absolute", inset:0, width:"100%", height:"100%", opacity: fade ?? 1 }
  const svg = (children) => (
    <svg viewBox={`0 0 ${MOTIF_W} ${MOTIF_H}`} preserveAspectRatio="xMidYMid meet" style={wrap}
      aria-hidden="true" focusable="false">{children}</svg>
  )
  // A root, a hole, a value the curve does not take: always an open ring.
  const ring = (x, y, r = 5.5, key) => (
    <circle key={key} cx={x} cy={y} r={r} fill="none" stroke={s} strokeWidth="2.4" />
  )
  const dot = (x, y, r = 4, key) => <circle key={key} cx={x} cy={y} r={r} fill={s} stroke="none" />
  // An arrowhead pointing along (dx,dy), drawn as a small solid wedge so it
  // survives being 30% white over a gradient.
  const head = (x, y, dx, dy, k = 7, key) => {
    const L = Math.hypot(dx, dy) || 1
    const ux = dx / L, uy = dy / L, px = -uy, py = ux
    return <polygon key={key} fill={s} stroke="none"
      points={`${x},${y} ${x - ux*k + px*k*0.5},${y - uy*k + py*k*0.5} ${x - ux*k - px*k*0.5},${y - uy*k - py*k*0.5}`} />
  }

  switch (n) {
    // ── Algebra ───────────────────────────────────────────────────────
    case 1: {
      // Quadratic Equations: a parabola WITH ITS ROOTS on the axis. The
      // chapter is about where it meets the line; the old drawing had no
      // line on it to meet. Bezier M40,10 Q150,150 260,10 crosses y=44 at
      // x = 71.1 and x = 228.9, which is where the two rings sit.
      return svg(<>
        <line x1="12" y1="44" x2="288" y2="44" {...thin} />
        <path d="M40,10 Q150,150 260,10" {...line} />
        <line x1="150" y1="16" x2="150" y2="84" {...dash} />
        {ring(71.1, 44, 5.5, "r1")}
        {ring(228.9, 44, 5.5, "r2")}
        {dot(150, 80, 4, "v")}
      </>)
    }
    case 2: {
      // Quadratic Inequalities: the same curve read as a sign chart, and
      // the answer drawn as what it is, a stretch of the line between the
      // two roots rather than a point on it.
      return svg(<>
        <line x1="12" y1="44" x2="288" y2="44" {...thin} />
        <line x1="71.1" y1="44" x2="228.9" y2="44" stroke={s} strokeWidth="6" strokeLinecap="butt" opacity="0.85" />
        <path d="M40,10 Q150,150 260,10" {...line} />
        {ring(71.1, 44, 5.5, "r1")}
        {ring(228.9, 44, 5.5, "r2")}
        <text x="38" y="32" fontSize="26" fontWeight="700" fill={s} fontFamily="serif">+</text>
        <text x="150" y="76" fontSize="26" fontWeight="700" fill={s} fontFamily="serif" textAnchor="middle">−</text>
        <text x="248" y="32" fontSize="26" fontWeight="700" fill={s} fontFamily="serif">+</text>
      </>)
    }
    case 3: {
      // Systems of Equations: two lines, one crossing, and the crossing
      // read off both axes. A pair of lines alone is a pair of lines; the
      // dropped coordinates are what makes it a solution.
      return svg(<>
        <line x1="30" y1="10" x2="30" y2="80" {...thin} />
        <line x1="30" y1="80" x2="290" y2="80" {...thin} />
        <line x1="42" y1="20" x2="282" y2="70" {...line} />
        <line x1="42" y1="74" x2="282" y2="16" {...line} />
        <line x1="160" y1="45" x2="160" y2="80" {...dash} />
        <line x1="30" y1="45" x2="160" y2="45" {...dash} />
        {ring(160, 45, 7, "x")}
        {dot(160, 45, 2.8, "xd")}
      </>)
    }
    case 4: {
      // Polynomials: a cubic generated from its own roots, so the three
      // rings sit exactly where the curve crosses. p(u) = (u−0.18)(u−0.5)(u−0.82).
      const px = u => 14 + 272 * u
      const f = x => { const u = (x - 14) / 272; return 50 - 460 * (u - 0.18) * (u - 0.5) * (u - 0.82) }
      return svg(<>
        <line x1="12" y1="50" x2="288" y2="50" {...thin} />
        <polyline points={motifPath(f, 14, 286)} {...line} />
        {[0.18, 0.5, 0.82].map((u, i) => ring(px(u), 50, 5, `r${i}`))}
      </>)
    }

    // ── Analysis ──────────────────────────────────────────────────────
    case 5: {
      // Function Analysis: both branches of a hyperbola against the two
      // asymptotes they never reach. The old pair of arcs did not share a
      // curve and the right-hand one drifted away from the asymptote.
      const f = x => 48 + 520 / (x - 150)
      return svg(<>
        <line x1="10" y1="48" x2="290" y2="48" {...dash} />
        <line x1="150" y1="6" x2="150" y2="86" {...dash} />
        <polyline points={motifPath(f, 164, 290, 40)} {...line} />
        <polyline points={motifPath(f, 10, 136, 40)} {...line} />
      </>)
    }
    case 6: {
      // Sequences: terms on a number line, each gap half the last, closing
      // on a limit the sequence never reaches. Drawn on a line, because a
      // row of shrinking dots in empty space shows the shrinking and not
      // the converging.
      const L = 244, x0 = 26
      const terms = [0,1,2,3,4,5,6].map(i => L - (L - x0) * Math.pow(0.5, i))
      return svg(<>
        <line x1="12" y1="58" x2="288" y2="58" {...thin} />
        <line x1={L} y1="20" x2={L} y2="80" {...dash} />
        {terms.map((x, i) => dot(x, 58, 4.4 - i * 0.3, `t${i}`))}
        {ring(L, 58, 6, "L")}
      </>)
    }
    case 7: {
      // Limits: approached from both sides, and the arrowheads say so. The
      // value at the point is the one value the function does not take, so
      // it is the only thing on the picture left hollow.
      return svg(<>
        <line x1="150" y1="8" x2="150" y2="84" {...dash} />
        <path d="M18,80 Q92,20 140,40" {...line} />
        <path d="M160,40 Q208,20 282,80" {...line} />
        {head(142, 39.6, 48, -20, 8, "a1")}
        {head(158, 39.6, -48, -20, 8, "a2")}
        {ring(150, 36, 6, "hole")}
      </>)
    }
    case 10: {
      // Logarithms & Exp: the two curves of the chapter's own name, each
      // the other read backwards, mirrored in the dashed diagonal. One
      // rising curve on its own said "exp" and left the logarithm out of a
      // chapter called Logarithms.
      const X0 = 96, X1 = 284, Y0 = 86, Y1 = 8
      const K = Math.E ** 2.2 - 1
      const ex = u => (Math.E ** (2.2 * u) - 1) / K
      const fx = x => Y0 + (Y1 - Y0) * ex((x - X0) / (X1 - X0))
      // the logarithm is the same curve reflected in y = x, so it is
      // sampled in v and plotted (x,y) swapped
      const logPts = []
      for (let i = 0; i <= 48; i++) {
        const v = i / 48
        const u = ex(v)
        logPts.push(`${(X0 + (X1 - X0) * u).toFixed(1)},${(Y0 + (Y1 - Y0) * v).toFixed(1)}`)
      }
      return svg(<>
        <line x1={X0} y1={Y0} x2={X1} y2={Y1} {...dash} />
        <polyline points={motifPath(fx, X0, X1, 48)} {...line} />
        <polyline points={logPts.join(" ")} stroke={s} strokeWidth="2.6" fill="none"
          strokeLinecap="round" opacity="0.72" />
      </>)
    }
    case 21: {
      // Derivatives: the tangent at one point, and the slope triangle that
      // says what a tangent is for. A tangent line with nothing measured on
      // it is a line that happens to touch.
      const f = x => 80 - 0.0009 * (x - 20) * (x - 20)
      const X = 160, Y = f(X), M = -0.0018 * (X - 20)
      const tx0 = 102, tx1 = 232
      const RX = 216
      return svg(<>
        <polyline points={motifPath(f, 20, 284, 48)} {...line} />
        <line x1={tx0} y1={(Y + M * (tx0 - X)).toFixed(1)} x2={tx1} y2={(Y + M * (tx1 - X)).toFixed(1)} {...thin} />
        <line x1={X} y1={Y.toFixed(1)} x2={RX} y2={Y.toFixed(1)} {...dash} />
        <line x1={RX} y1={Y.toFixed(1)} x2={RX} y2={(Y + M * (RX - X)).toFixed(1)} {...dash} />
        {dot(X, Y, 4.4, "p")}
      </>)
    }
    case 22: {
      // Integrals: the strips stop at the curve. They used to be cut to a
      // sine while the curve above them was a quadratic, so not one of
      // them reached it, which is the only thing the picture had to say.
      const f = x => 76 - 56 * Math.sin(Math.PI * (x - 20) / 270)
      const base = 84
      return svg(<>
        <line x1="14" y1={base} x2="290" y2={base} {...thin} />
        {[38,66,94,122,150,178,206,234,262].map((x, i) => (
          <line key={i} x1={x} y1={base} x2={x} y2={f(x).toFixed(1)}
            stroke={s} strokeWidth="9" opacity="0.4" strokeLinecap="butt" />
        ))}
        <polyline points={motifPath(f, 20, 290, 48)} {...line} />
      </>)
    }

    // ── Geometry ──────────────────────────────────────────────────────
    case 8: {
      // Trigonometry: the circle, the radius at an angle, and the dashed
      // carry across to the wave it is drawing. Without the carry the
      // circle and the wave are two pictures side by side rather than one
      // statement about where a sine comes from.
      const CX = 58, CY = 46, R = 30, A = 50 * Math.PI / 180
      const PX = CX + R * Math.cos(A), PY = CY - R * Math.sin(A)
      const WX0 = 104, WX1 = 288
      const f = x => CY - R * Math.sin(A + (x - WX0) * (300 * Math.PI / 180) / (WX1 - WX0))
      return svg(<>
        <circle cx={CX} cy={CY} r={R} {...line} />
        <line x1={CX} y1={CY} x2={PX.toFixed(1)} y2={PY.toFixed(1)} {...line} />
        <line x1="26" y1={CY} x2="288" y2={CY} {...thin} opacity="0.55" />
        <line x1={PX.toFixed(1)} y1={PY.toFixed(1)} x2={WX0} y2={PY.toFixed(1)} {...dash} />
        <polyline points={motifPath(f, WX0, WX1, 60)} {...line} />
        {dot(PX, PY, 3.6, "p")}
      </>)
    }
    case 9: {
      // Analytic Geometry 2D: a circle reduced to the three numbers that
      // fix it, its centre dropped onto both axes and its radius drawn.
      return svg(<>
        <line x1="34" y1="8" x2="34" y2="80" {...thin} />
        <line x1="34" y1="80" x2="290" y2="80" {...thin} />
        <circle cx="178" cy="42" r="26" {...line} />
        <line x1="178" y1="42" x2="178" y2="80" {...dash} />
        <line x1="34" y1="42" x2="178" y2="42" {...dash} />
        <line x1="178" y1="42" x2="196.4" y2="23.6" stroke={s} strokeWidth="2.2" strokeLinecap="round" />
        {dot(178, 42, 3.4, "c")}
      </>)
    }
    case 14: {
      // Euclidean Geometry: a triangle and the circle through all three of
      // its corners, with the three radii ticked equal. The equality is
      // the claim; a triangle inside a circle on its own is a decoration.
      const C = [150, 46], R = 34
      const vs = [90, 210, 330].map(d => {
        const a = d * Math.PI / 180
        return [C[0] + R * Math.cos(a), C[1] - R * Math.sin(a)]
      })
      return svg(<>
        <circle cx={C[0]} cy={C[1]} r={R} {...line} />
        <polygon points={vs.map(v => `${v[0].toFixed(1)},${v[1].toFixed(1)}`).join(" ")}
          fill="none" stroke={s} strokeWidth="2.6" strokeLinejoin="round" />
        {vs.map((v, i) => {
          const mx = (C[0] + v[0]) / 2, my = (C[1] + v[1]) / 2
          const dx = v[0] - C[0], dy = v[1] - C[1], L = Math.hypot(dx, dy)
          const px = -dy / L * 4, py = dx / L * 4
          return (
            <g key={i}>
              <line x1={C[0]} y1={C[1]} x2={v[0].toFixed(1)} y2={v[1].toFixed(1)} {...thin} opacity="0.6" />
              <line x1={(mx + px).toFixed(1)} y1={(my + py).toFixed(1)}
                x2={(mx - px).toFixed(1)} y2={(my - py).toFixed(1)} stroke={s} strokeWidth="2" strokeLinecap="round" />
            </g>
          )
        })}
        {dot(C[0], C[1], 3, "o")}
      </>)
    }
    case 17: {
      // Parametric Equations: a curve that fails the vertical line test,
      // which is the one thing y = f(x) can never do and therefore the
      // whole reason the chapter exists. The dashed vertical meets it
      // twice, and both meetings are marked.
      const pts = []
      for (let i = 0; i <= 120; i++) {
        const t = (i / 120) * 2 * Math.PI
        const d = 1 + Math.sin(t) * Math.sin(t)
        pts.push(`${(150 + 124 * Math.cos(t) / d).toFixed(1)},${(46 + 40 * Math.sin(t) * Math.cos(t) / d).toFixed(1)}`)
      }
      // the vertical at x = 212 crosses the right lobe twice, symmetrically
      const XV = 212
      const hits = []
      for (let i = 0; i <= 600; i++) {
        const t = (i / 600) * 2 * Math.PI
        const d = 1 + Math.sin(t) * Math.sin(t)
        const x = 150 + 124 * Math.cos(t) / d
        if (Math.abs(x - XV) < 0.7) hits.push(46 + 40 * Math.sin(t) * Math.cos(t) / d)
      }
      const ys = [Math.min(...hits), Math.max(...hits)]
      return svg(<>
        <polyline points={pts.join(" ")} {...line} />
        <line x1={XV} y1="6" x2={XV} y2="86" {...dash} />
        {ys.map((y, i) => ring(XV, y, 4.6, `h${i}`))}
      </>)
    }
    case 18: {
      // Analytic Geometry 3D: the cross product, which is what the chapter
      // promises on the card ("multiply two arrows and out comes a third
      // one perpendicular to both"). Three axes with a ghost cube said
      // "3D" and nothing more.
      const O = [122, 64]
      return svg(<>
        <polygon points={`${O[0]},${O[1]} 222,76 262,52 162,40`} fill={s} opacity="0.13" stroke="none" />
        <line x1={O[0]} y1={O[1]} x2="222" y2="76" {...line} />
        {head(222, 76, 100, 12, 8, "ha")}
        <line x1={O[0]} y1={O[1]} x2="162" y2="40" {...line} />
        {head(162, 40, 40, -24, 8, "hb")}
        <line x1={O[0]} y1={O[1]} x2={O[0]} y2="12" {...line} />
        {head(O[0], 12, 0, -40, 8, "hc")}
        <polyline points={`${O[0]+13},${O[1]-3} ${O[0]+13},${O[1]-16} ${O[0]},${O[1]-16}`} {...thin} />
      </>)
    }

    // ── Discrete ──────────────────────────────────────────────────────
    case 11: {
      // Combinatorics: Pascal's triangle with the two parents of every
      // entry drawn in. A triangle of loose dots is a triangle of loose
      // dots; the lines are the rule.
      const rows = 5, dy = 17, dx = 30, y0 = 12
      const pos = (r, c) => [150 + (c - r / 2) * dx, y0 + r * dy]
      const links = []
      for (let r = 0; r < rows - 1; r++) for (let c = 0; c <= r; c++) {
        const a = pos(r, c)
        for (const b of [pos(r + 1, c), pos(r + 1, c + 1)]) {
          links.push(<line key={`${r}-${c}-${b[0]}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}
            stroke={s} strokeWidth="1.3" opacity="0.55" />)
        }
      }
      const dots = []
      for (let r = 0; r < rows; r++) for (let c = 0; c <= r; c++) {
        const [x, y] = pos(r, c)
        dots.push(dot(x, y, 4.2, `d${r}-${c}`))
      }
      return svg(<>{links}{dots}</>)
    }
    case 12: {
      // Probability: the bell, and the band under it drawn as the thing
      // that is actually being asked for, an area. A die alone says
      // "chance"; the shaded middle says "how much".
      const MU = 172, SD = 40, TOP = 14, BASE = 84
      const f = x => BASE - (BASE - TOP) * Math.exp(-((x - MU) / SD) * ((x - MU) / SD))
      return svg(<>
        <line x1="76" y1={BASE} x2="290" y2={BASE} {...thin} />
        {[-1, -0.5, 0, 0.5, 1].map((k, i) => {
          const x = MU + k * SD
          return <line key={i} x1={x} y1={BASE} x2={x} y2={f(x).toFixed(1)}
            stroke={s} strokeWidth="8" opacity="0.28" strokeLinecap="butt" />
        })}
        <polyline points={motifPath(f, 78, 288, 54)} {...line} />
        <rect x="14" y="50" width="32" height="32" rx="6" fill="none" stroke={s} strokeWidth="2.2" />
        {dot(22, 58, 2.4, "p1")}{dot(30, 66, 2.4, "p2")}{dot(38, 74, 2.4, "p3")}
      </>)
    }
    case 15: {
      // Number Theory: the sieve, with every prime up to 28 ringed rather
      // than the first six. A sieve that stops ringing primes halfway is a
      // sieve with the wrong answer printed on it.
      const PRIMES = new Set([2,3,5,7,11,13,17,19,23])
      return svg(<>
        {Array.from({ length: 4 }).map((_, r) => Array.from({ length: 7 }).map((_, c) => {
          const x = 30 + c * 40, y = 20 + r * 18
          const v = r * 7 + c + 1
          const isPrime = PRIMES.has(v)
          return <circle key={`${r}-${c}`} cx={x} cy={y} r={isPrime ? 6.6 : 2.6}
            fill={isPrime ? "none" : s} stroke={isPrime ? s : "none"}
            strokeWidth={isPrime ? 2.2 : 0} opacity={isPrime ? 1 : 0.6} />
        }))}
      </>)
    }

    // ── Applied ───────────────────────────────────────────────────────
    case 16: {
      // Financial Math: compound growth drawn against the straight line it
      // beats, because the curve on its own is just a curve going up. The
      // gap between them, marked at the end, is the whole subject.
      const X0 = 24, X1 = 282, Y0 = 80, Y1 = 12
      const K = Math.E ** 2.3 - 1
      const comp = x => Y0 + (Y1 - Y0) * ((Math.E ** (2.3 * (x - X0) / (X1 - X0)) - 1) / K)
      const simple = x => Y0 + (46 - Y0) * ((x - X0) / (X1 - X0))
      const GX = 258
      return svg(<>
        <line x1="14" y1="86" x2="290" y2="86" {...thin} opacity="0.5" />
        <line x1={X0} y1={Y0} x2={X1} y2="46" {...dash} />
        <polyline points={motifPath(comp, X0, X1, 48)} {...line} />
        <line x1={GX} y1={comp(GX).toFixed(1)} x2={GX} y2={simple(GX).toFixed(1)}
          stroke={s} strokeWidth="2" opacity="0.85" />
        {head(GX, comp(GX), 0, -14, 6, "g1")}
        {head(GX, simple(GX), 0, 14, 6, "g2")}
      </>)
    }

    // ── Foundations ───────────────────────────────────────────────────
    case 19: {
      // Mathematical Proofs: the chain, with arrowheads that point and a
      // filled QED square at the end. The old one drew three circles, two
      // plain line segments and a tick, so nothing in it ran one way.
      const xs = [50, 128, 206]
      return svg(<>
        {xs.map((x, i) => <circle key={i} cx={x} cy="46" r="16" fill="none" stroke={s} strokeWidth="2.4" />)}
        {[0, 1].map(i => (
          <g key={i}>
            <line x1={xs[i] + 18} y1="46" x2={xs[i] + 56} y2="46" {...thin} />
            {head(xs[i] + 60, 46, 20, 0, 8, `h${i}`)}
          </g>
        ))}
        <line x1="224" y1="46" x2="248" y2="46" {...thin} />
        <rect x="252" y="38" width="16" height="16" fill={s} stroke="none" />
      </>)
    }
    case 20: {
      // Olympiad Mathematics: the pigeonhole. It was a winner's podium,
      // which says "competition" and nothing about mathematics, on the one
      // chapter whose point is that a single observation can settle a
      // problem no amount of calculation will. Five dots, four boxes, and
      // the argument is already finished.
      const boxes = [26, 92, 158, 224]
      return svg(<>
        {boxes.map((x, i) => (
          <rect key={i} x={x} y="44" width="50" height="30" rx="5" fill="none"
            stroke={s} strokeWidth={i === 1 ? 2.8 : 1.8} opacity={i === 1 ? 1 : 0.65} />
        ))}
        {dot(51, 59, 5, "p0")}
        {dot(105, 59, 5, "p1a")}{dot(130, 59, 5, "p1b")}
        {dot(183, 59, 5, "p2")}
        {dot(249, 59, 5, "p3")}
        {[51, 105, 129, 183, 249].map((x, i) => (
          <line key={i} x1={x} y1="16" x2={x} y2="34" {...dash} opacity="0.5" />
        ))}
        {dot(51, 12, 3.4, "q0")}{dot(105, 12, 3.4, "q1")}{dot(129, 12, 3.4, "q2")}
        {dot(183, 12, 3.4, "q3")}{dot(249, 12, 3.4, "q4")}
      </>)
    }

    // ── Algebra, continued ────────────────────────────────────────────
    case 13: {
      // Complex Numbers: the Argand plane with a + bi read off it. A
      // rotating vector shows rotation; the two dropped components show
      // what the plane is for.
      const O = [118, 58], P = [204, 24]
      return svg(<>
        <line x1="14" y1={O[1]} x2="288" y2={O[1]} {...thin} />
        <line x1={O[0]} y1="8" x2={O[0]} y2="86" {...thin} />
        <line x1={O[0]} y1={O[1]} x2={P[0]} y2={P[1]} {...line} />
        {head(P[0], P[1], 86, -34, 8, "v")}
        <line x1={P[0]} y1={P[1]} x2={P[0]} y2={O[1]} {...dash} />
        <line x1={P[0]} y1={P[1]} x2={O[0]} y2={P[1]} {...dash} />
        <path d={`M${O[0] + 34},${O[1]} A34,34 0 0,0 ${(O[0] + 34 * Math.cos(0.376)).toFixed(1)},${(O[1] - 34 * Math.sin(0.376)).toFixed(1)}`}
          fill="none" stroke={s} strokeWidth="1.6" />
      </>)
    }
    default:
      return null
  }
}
