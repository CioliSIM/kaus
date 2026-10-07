import { useState, useEffect, useRef } from "react"
import { motion } from "framer-motion"
import { getProgress, getPctForModule, getModuleStats, dismissOnboardingPrompt } from "./useProgress"
import { getRankProgress, getOverallRating, tierForRating, TIERS, getAllSkills } from "./useSkillRating"
import Coach, { getGreeting } from "./Coach"
import KausMark from "./KausMark"
import PracticeSession from "./PracticeSession"
import { getQuestionsForModules, getCaseQuestions, getTrapQuestions } from "./Module"
import { ModuleCard, textSafe } from "./PlayCard"
import { skillLabel } from "./SkillsPage"
import MindProfile from "./MindProfile"
import { TOTAL_SKILLS, groupByChapter, CHAPTER_SIZE, CHAPTERS, CAT_COLOR, chapterOf } from "./skillChapters"
import { getLiveBeliefs, dueBeliefs } from "./useMisconceptions"
import { getMisconception } from "./misconceptions"
import { ideaToResurface, markIdeaShown, ideaCount } from "./useEarnedIdeas"
import { CLAIM_IDS } from "./claims"
import BackPill from "./BackPill"

// The Formspree endpoint the feedback box at the bottom of the page posts
// to. Emptied out, the form still works: it tells the visitor it is not
// connected yet instead of silently losing the message.
const FEEDBACK_ENDPOINT = "https://formspree.io/f/mkjnwkbo"

// Darkens a hex colour by a fraction (0-1), to lift module-title contrast
// against the light card background. The Algebra, Geometry, Discrete and
// Foundations title colours (orange, purple, tan, brown) are too bright to
// read on a light card; Analysis and Applied already clear it and are left
// untouched. A plain RGB scale-down rather than a proper HSL step is enough
// here, because every module colour is a mid-tone and not near-black or
// near-white.
function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - amt)))
  const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - amt)))
  const b = Math.max(0, Math.round((n & 255) * (1 - amt)))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

const MODULES = [
  { n:1,  name:"Quadratic Equations",    cat:"Algebra",     color:"#c8602a", icon:"⚡",
    desc:"Parabolas, the discriminant, the quadratic formula. Where algebra meets geometry." },
  { n:2,  name:"Quadratic Inequalities", cat:"Algebra",     color:"#c8602a", icon:"⚖️",
    desc:"When does a parabola sit above zero? Sign charts and the logic of intervals." },
  { n:3,  name:"Systems of Equations",   cat:"Algebra",     color:"#c8602a", icon:"🔗",
    desc:"Two equations, two unknowns. Substitution, elimination, Cramer's rule." },
  { n:4,  name:"Polynomials",            cat:"Algebra",     color:"#c8602a", icon:"🌊",
    desc:"The factor theorem, roots, long division. How every smooth curve is secretly a polynomial." },
  { n:5,  name:"Function Analysis",      cat:"Analysis",    color:"#2d5a4e", icon:"🔍",
    desc:"Domain, range, symmetry, monotonicity, asymptotes. The anatomy of any function." },
  { n:6,  name:"Sequences",             cat:"Analysis",    color:"#2d5a4e", icon:"🔁",
    desc:"Arithmetic, geometric, Fibonacci. Convergence and the sum of infinite series." },
  { n:7,  name:"Limits",                cat:"Analysis",    color:"#2d5a4e", icon:"🎯",
    desc:"0/0 and what it hides. The foundation of all calculus: approached, never reached." },
  { n:8,  name:"Trigonometry",          cat:"Geometry",    color:"#7b6fb0", icon:"🌀",
    desc:"The unit circle, identities, Euler's formula. Why every wave is sin or cos." },
  { n:9,  name:"Analytic Geometry 2D",  cat:"Geometry",    color:"#7b6fb0", icon:"📍",
    desc:"Lines, circles, conics. Descartes's idea that turned geometry into algebra." },
  { n:10, name:"Logarithms & Exp",      cat:"Analysis",    color:"#2d5a4e", icon:"📉",
    desc:"Compound interest, radioactive decay, the number e. Exponential growth made precise." },
  { n:11, name:"Combinatorics",         cat:"Discrete",    color:"#a8893e", icon:"🧩",
    desc:"Permutations, combinations, arrangements. Binomial theorem, Tartaglia's triangle, and the wonders of counting." },
  { n:12, name:"Probability",           cat:"Discrete",    color:"#a8893e", icon:"🎲",
    desc:"Long-run frequency, conditional probability, Bayes' theorem, expected value, and three paradoxes that broke mathematicians." },
  { n:13, name:"Complex Numbers",       cat:"Algebra",     color:"#c8602a", icon:"🌌",
    desc:"√(−1) and why it's real. The complex plane, Euler's formula, De Moivre." },
  { n:14, name:"Euclidean Geometry",    cat:"Geometry",    color:"#7b6fb0", icon:"📏",
    desc:"Euclid's 5 axioms, triangle theorems, circle theorems. 2300 years of pure logic." },
  { n:15, name:"Number Theory",         cat:"Discrete",    color:"#a8893e", icon:"🔑",
    desc:"Primes, modular arithmetic, Fermat's Last Theorem. The oldest open problems in mathematics." },
  { n:16, name:"Financial Math",        cat:"Applied",     color:"#4a7a9b", icon:"💵",
    desc:"Compound interest, present value, the Rule of 72. Mathematics that affects every life." },
  { n:17, name:"Parametric Equations",  cat:"Geometry",    color:"#7b6fb0", icon:"🌐",
    desc:"Curves as moving points. The cycloid, Lissajous figures, and why parametric beats Cartesian." },
  { n:18, name:"Analytic Geometry 3D",  cat:"Geometry",    color:"#7b6fb0", icon:"🧊",
    desc:"Vectors, dot product, cross product, planes in space. Three dimensions, infinite directions." },
  { n:19, name:"Mathematical Proofs",   cat:"Foundations", color:"#8b5e3c", icon:"🧠",
    desc:"Direct, contradiction, contrapositive, induction. How to argue so clearly no one can doubt you." },
  { n:20, name:"Olympic Mathematics",   cat:"Foundations", color:"#8b5e3c", icon:"🏆",
    desc:"Invariants, pigeonhole, extremal principle. The techniques behind competition mathematics." },
  { n:21, name:"Derivatives",           cat:"Analysis",    color:"#2d5a4e", icon:"📈",
    desc:"Newton's plague-year insight. The slope at a point, the rules, the theorems, and eˣ." },
  { n:22, name:"Integrals",             cat:"Analysis",    color:"#2d5a4e", icon:"🧮",
    desc:"Area, accumulation, the Fundamental Theorem. And one integral with no antiderivative, yet exact." },
]

// ── Chapter hooks ────────────────────────────────────────────────────────────
// `desc` in MODULES names the subject the way a contents page would, which
// is correct and gives nobody a reason to tap the card. A HOOK goes into
// that slot on the card instead: one line naming the single most surprising
// thing waiting inside, or the thing the reader will actually do on the
// first screen, phrased so the only way to close the loop is to open the
// chapter. Keyed by module number, 1:1 with MODULES, so the module list
// itself does not change and `desc` stays exactly as it is.
//
// Each hook marks one load-bearing phrase, and `ModuleCard` paints that
// phrase in that module's own colour, so no two cards highlight the same
// words in the same hue. One highlight per hook, and it falls on the claim
// that surprises: the part that would not appear in an ordinary description
// of the topic, never the setup leading into it and never a trailing
// fragment. Read the highlighted words alone and they must still be a
// statement someone could disagree with, so the setup stays plain and the
// payoff is what gets painted.
const HOOKS = {
  1:  <>Drag one parabola until it just grazes the axis, and watch <strong>Δ land on exactly zero</strong>.</>,
  2:  <>Above zero here, below it there: <strong>a whole inequality solved without testing a single number</strong>.</>,
  3:  <>Two lines, one crossing point. Three ways to find it, and <strong>one of them never fails</strong>.</>,
  4:  <>Guess a single root, and <strong>the whole polynomial comes apart in your hands</strong>.</>,
  5:  <>Given nothing but a formula, <strong>sketch the curve before a computer could</strong>.</>,
  6:  <>Add infinitely many numbers and <strong>still land on a finite one</strong>. Here is exactly when that works.</>,
  7:  <>0/0 looks like a dead end. <strong>It is the door every bit of calculus walks through.</strong></>,
  8:  <>Every wave you have ever seen is <strong>one point going round one circle</strong>.</>,
  9:  <>Descartes turned shapes into equations, and here <strong>a whole circle becomes three numbers</strong>.</>,
  10: <>Savings, radioactivity and epidemics <strong>all bend along the same curve</strong>.</>,
  11: <>Shuffle a deck and you almost certainly made <strong>an order no human has ever seen</strong>.</>,
  12: <>Three puzzles that fooled professional mathematicians. <strong>You will get one wrong too.</strong></>,
  13: <>√(−1) sounds impossible, and <strong>it is running your phone's signal right now</strong>.</>,
  14: <>Five assumptions, written 2300 years ago. <strong>Everything else is proved from them.</strong></>,
  15: <>Primes look random, and <strong>every message you send hides behind them</strong>.</>,
  16: <>The rate they quoted you is not what you pay: <strong>a loan always costs more than its own number</strong>.</>,
  17: <>Some curves can never be y = f(x), so <strong>you stop drawing and let the point move</strong>.</>,
  18: <>Multiply two arrows in space and <strong>out comes a third one perpendicular to both</strong>.</>,
  19: <>Assume the opposite, watch it break, and <strong>you have proved the original</strong>.</>,
  20: <>Find the one thing that never changes, and <strong>the puzzle solves itself</strong>.</>,
  21: <>Newton asked for the slope at a single point: <strong>no width at all, and still a slope</strong>.</>,
  22: <>Slice a curve into infinitely thin strips and the area comes out <strong>exact, not approximate</strong>.</>,
}

// Every category carries an icon, a name and a one-sentence description of
// what it covers, so a thin category like Applied (one chapter) still reads
// as an intentional section rather than a mistake.
const CATS = [
  { name:"Algebra",     icon:"🔢", desc:"Equations, structures, and the rules that govern them." },
  { name:"Analysis",    icon:"📊", desc:"Functions, limits, and the mathematics of change." },
  { name:"Geometry",    icon:"📐", desc:"Shapes, space, and the logic of form." },
  { name:"Discrete",    icon:"➗", desc:"Counting, probability, and the mathematics of whole numbers." },
  { name:"Applied",     icon:"🌍", desc:"Where mathematics meets the real world." },
  { name:"Foundations", icon:"🧭", desc:"How to think and argue like a mathematician." },
]

// One hand-drawn diagram per module rather than one per category: a shared
// category motif plus a giant ghost emoji reads as arbitrary rather than
// meaningful. Each of the 22 modules gets a small line-art sketch of the
// idea it teaches, the classic textbook diagram for that topic rather than
// a generic decoration: Quadratic Equations draws its parabola and vertex,
// Limits the open-circle hole at the limit point, Trigonometry the unit
// circle with its wave, Number Theory a sieve with primes ringed. Keyed by
// module number so the mapping stays 1:1 and unambiguous as MODULES grows.
function ModuleMotif({ n, tint, fade }) {
  // The same 22 diagrams do double duty: full size and pale over the
  // header's colour gradient by default, or small, cropped and tinted in
  // the module's own colour for the emblem stamped into the content area
  // below. Passing `tint`/`fade` reuses this line art there instead of
  // needing a second icon set.
  const s = tint || "rgba(255,255,255,0.3)"
  const line = { fill:"none", stroke:s, strokeWidth:2.5, strokeLinecap:"round", strokeLinejoin:"round" }
  const dash = { fill:"none", stroke:s, strokeWidth:1.6, strokeDasharray:"4 5" }
  const wrap = { position:"absolute", inset:0, width:"100%", height:"100%", opacity: fade ?? 1 }
  const svg = (children) => (
    <svg viewBox="0 0 300 92" preserveAspectRatio="xMidYMid meet" style={wrap}>{children}</svg>
  )
  switch (n) {
    case 1: // Quadratic Equations: the parabola, its axis, its vertex
      return svg(<>
        <path d="M20,80 Q150,-14 280,80" {...line} />
        <line x1="150" y1="10" x2="150" y2="82" {...dash} />
        <circle cx="150" cy="35" r="4.5" fill={s} stroke="none" />
      </>)
    case 2: // Quadratic Inequalities: the same curve read as a sign chart
      return svg(<>
        <path d="M20,78 Q150,-16 280,78" {...line} />
        <line x1="10" y1="50" x2="290" y2="50" {...dash} />
        <text x="55" y="30" fontSize="20" fill={s} fontFamily="serif">+</text>
        <text x="150" y="72" fontSize="20" fill={s} fontFamily="serif">−</text>
        <text x="235" y="30" fontSize="20" fill={s} fontFamily="serif">+</text>
      </>)
    case 3: // Systems of Equations: two lines, one intersection
      return svg(<>
        <line x1="24" y1="24" x2="276" y2="72" stroke={s} strokeWidth="2.5" strokeLinecap="round" />
        <line x1="24" y1="72" x2="276" y2="24" stroke={s} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="150" cy="48" r="6" fill="none" stroke={s} strokeWidth="2.5" />
      </>)
    case 4: // Polynomials: a higher-degree curve with more than one bend
      return svg(<>
        <path d="M8,66 C55,10 92,10 138,50 C184,90 214,90 258,32 C272,14 282,10 292,8" {...line} />
      </>)
    case 5: // Function Analysis: a curve hugging two asymptotes
      return svg(<>
        <line x1="10" y1="18" x2="290" y2="18" {...dash} />
        <line x1="205" y1="8" x2="205" y2="88" {...dash} />
        <path d="M18,84 Q120,84 168,52 Q192,26 198,20" {...line} />
        <path d="M212,20 Q216,40 240,26 Q265,20 288,19" {...line} />
      </>)
    case 6: // Sequences: discrete terms, gaps shrinking as they converge
      return svg(<>
        {[26,64,96,122,142,157,168].map((x,i) => (
          <circle key={i} cx={x} cy="46" r={4.4 - i*0.25} fill={s} stroke="none" />
        ))}
        <circle cx="200" cy="46" r="12" fill="none" stroke={s} strokeWidth="1.6" strokeDasharray="3 4" />
      </>)
    case 7: // Limits: approached from both sides, hollow at the limit
      return svg(<>
        <line x1="178" y1="10" x2="178" y2="82" {...dash} />
        <path d="M20,78 Q95,18 172,44" {...line} />
        <path d="M184,44 Q255,18 280,78" {...line} />
        <circle cx="178" cy="44" r="5.5" fill="none" stroke={s} strokeWidth="2.5" />
      </>)
    case 8: // Trigonometry: the unit circle, a radius, and the wave it traces
      return svg(<>
        <circle cx="82" cy="46" r="30" {...line} />
        <line x1="82" y1="46" x2="105" y2="20" stroke={s} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M128,46 C144,18 160,74 176,46 C192,18 208,74 224,46 C240,18 256,74 272,46" stroke={s} strokeWidth="2" fill="none" />
      </>)
    case 9: // Analytic Geometry 2D: axes, with a line and a circle
      return svg(<>
        <line x1="20" y1="46" x2="280" y2="46" stroke={s} strokeWidth="1.6" />
        <line x1="150" y1="8" x2="150" y2="84" stroke={s} strokeWidth="1.6" />
        <circle cx="150" cy="46" r="26" {...line} />
        <line x1="66" y1="80" x2="234" y2="14" stroke={s} strokeWidth="2.5" strokeLinecap="round" />
      </>)
    case 10: // Logarithms & Exp: accelerating growth
      return svg(<>
        <path d="M20,80 Q120,78 178,54 Q234,30 280,8" {...line} />
        {[ [70,79],[160,63],[240,20] ].map(([x,y],i) => <circle key={i} cx={x} cy={y} r="3.6" fill={s} stroke="none" />)}
      </>)
    case 11: // Combinatorics: Pascal's triangle
      return svg(<>
        {[0,1,2,3].map(row => (
          Array.from({length:row+1}).map((_,col) => {
            const x = 150 + (col - row/2) * 34
            const y = 18 + row * 18
            return <circle key={`${row}-${col}`} cx={x} cy={y} r="4.6" fill={s} stroke="none" />
          })
        ))}
      </>)
    case 12: // Probability: the bell curve, plus the dice it starts from
      return svg(<>
        <path d="M18,80 C70,80 76,10 150,10 C224,10 230,80 282,80" {...line} />
        <rect x="24" y="62" width="20" height="20" rx="4" fill="none" stroke={s} strokeWidth="2" />
        <circle cx="34" cy="72" r="2.2" fill={s} stroke="none" />
      </>)
    case 13: // Complex Numbers: the Argand plane and a rotating vector
      return svg(<>
        <line x1="20" y1="46" x2="280" y2="46" stroke={s} strokeWidth="1.6" />
        <line x1="150" y1="8" x2="150" y2="84" stroke={s} strokeWidth="1.6" />
        <line x1="150" y1="46" x2="212" y2="18" stroke={s} strokeWidth="2.5" strokeLinecap="round" />
        <polygon points="212,18 200,22 206,30" fill={s} stroke="none" />
        <path d="M150,46 A40,40 0 0,1 190,20" fill="none" stroke={s} strokeWidth="1.4" strokeDasharray="3 4" />
      </>)
    case 14: // Euclidean Geometry: a triangle inscribed in its circumcircle
      return svg(<>
        <circle cx="150" cy="46" r="34" {...line} />
        <polygon points="150,14 184,64 116,64" fill="none" stroke={s} strokeWidth="2.5" strokeLinejoin="round" />
      </>)
    case 15: // Number Theory: a number grid with primes ringed (a sieve)
      return svg(<>
        {Array.from({length:4}).map((_,r) => Array.from({length:7}).map((_,c) => {
          const x = 30 + c*36, y = 24 + r*16
          const idx = r*7+c
          const isPrime = [1,2,4,6,10,12].includes(idx)
          return <circle key={`${r}-${c}`} cx={x} cy={y} r={isPrime ? 6.5 : 2.6}
            fill={isPrime ? "none" : s} stroke={isPrime ? s : "none"} strokeWidth={isPrime ? 2 : 0} />
        }))}
      </>)
    case 16: // Financial Math: compounding growth, marked at each step
      return svg(<>
        <path d="M20,80 Q120,78 180,55 Q236,32 280,10" {...line} />
        {[ [55,80],[130,68],[205,42],[268,15] ].map(([x,y],i) => (
          <circle key={i} cx={x} cy={y} r={4+i} fill="none" stroke={s} strokeWidth="2" />
        ))}
      </>)
    case 17: // Parametric Equations: a curve traced by a moving point
      return svg(<>
        <path d="M16,46 C50,-8 90,100 130,46 C170,-8 210,100 250,46 C270,20 280,10 288,4" {...line} />
        <circle cx="130" cy="46" r="5" fill={s} stroke="none" />
      </>)
    case 18: // Analytic Geometry 3D: three axes, with a cube ghosted in
      return svg(<>
        <line x1="150" y1="46" x2="150" y2="10" stroke={s} strokeWidth="2" />
        <line x1="150" y1="46" x2="248" y2="46" stroke={s} strokeWidth="2" />
        <line x1="150" y1="46" x2="92" y2="80" stroke={s} strokeWidth="2" />
        <polygon points="92,80 92,50 150,20 150,46" fill="none" stroke={s} strokeWidth="1.6" />
        <polygon points="150,46 150,20 208,50 208,76" fill="none" stroke={s} strokeWidth="1.6" />
      </>)
    case 19: // Mathematical Proofs: premises chained by logic to a conclusion
      return svg(<>
        {[54,132,210].map((x,i) => <circle key={i} cx={x} cy="46" r="16" fill="none" stroke={s} strokeWidth="2.2" />)}
        <line x1="70" y1="46" x2="116" y2="46" stroke={s} strokeWidth="2" markerEnd="none" />
        <line x1="148" y1="46" x2="194" y2="46" stroke={s} strokeWidth="2" />
        <path d="M244,38 L254,50 L272,28" fill="none" stroke={s} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </>)
    case 20: // Olympic Mathematics: the podium
      return svg(<>
        <rect x="40" y="46" width="54" height="34" fill={s} stroke="none" />
        <rect x="102" y="20" width="54" height="60" fill={s} stroke="none" />
        <rect x="164" y="56" width="54" height="24" fill={s} stroke="none" />
        <circle cx="129" cy="10" r="9" fill="none" stroke={s} strokeWidth="2.4" />
      </>)
    case 21: // Derivatives: the tangent line meeting the curve at one point
      return svg(<>
        <path d="M20,78 Q90,10 160,42 Q210,64 280,20" {...line} />
        <line x1="110" y1="80" x2="212" y2="6" stroke={s} strokeWidth="2" />
        <circle cx="161" cy="43" r="5" fill={s} stroke="none" />
      </>)
    case 22: // Integrals: area under the curve, built from thin strips
      return svg(<>
        <path d="M20,66 Q120,10 280,50" {...line} />
        {[50,84,118,152,186,220,254].map((x,i) => {
          const yTop = 66 - Math.sin((x-20)/300*Math.PI) * 58
          return <line key={i} x1={x} y1="80" x2={x} y2={yTop} stroke={s} strokeWidth="4" opacity="0.7" />
        })}
      </>)
    default:
      return null
  }
}

// ── "Up next" engine ─────────────────────────────────────────────────────────
function latestActivity(s) {
  return [s.lastSlideAt, s.lastPracticed, s.lastVisited].filter(Boolean).sort().pop() || null
}



function pickUpNext(modules) {
  let best = null, bestTime = null
  for (const m of modules) {
    const s = getModuleStats(m.n)
    if (s.learnCompleted || !s.introSeen) continue
    const t = latestActivity(s)
    if (!t) continue
    if (!bestTime || t > bestTime) { bestTime = t; best = { mod: m, stats: s } }
  }
  if (best) return { ...best, kind: "continue" }
  const next = modules.find(m => !getModuleStats(m.n).introSeen)
  if (next) return { mod: next, stats: getModuleStats(next.n), kind: "start" }
  return { kind: "mastered" }
}

// ── Training snapshot ────────────────────────────────────────────────────────
// A compact dashboard beside the hero text: rank, streak and the count of
// tracked skills, at the top of the fold, so the page reads as a training
// app from the first screen rather than putting anything resembling a
// dashboard six paragraphs down.
function TrainingSnapshot({ ink, ink2, bdr, card, warm, sand, darkMode, onStartTraining,
                            showOnboardingInvite, onAcceptOnboarding, onDismissOnboarding }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode)
  const { rank, next, pct, into, span } = getRankProgress()
  const prog = getProgress()
  // The count of skills being watched, not the overall rating: the mind card
  // below already shows that number at the centre of the shape it is the
  // average of, so printing it here too would be one fact stated twice.
  const skillCount = Object.keys(getAllSkills()).length
  return (
    <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.15 }}
      style={{ position:"relative", overflow:"hidden",
               background: darkMode
                 ? `linear-gradient(160deg, ${rank.color}22, ${card} 65%)`
                 : `linear-gradient(160deg, ${rank.color}16, ${card} 65%)`,
               border:`1.5px solid ${rank.color}38`, borderRadius:20, padding:"1.5rem 1.6rem",
               width:"100%", maxWidth:340, boxShadow:`0 14px 38px ${rank.color}26` }}>
      {/* Large faint watermark of the current rank's own icon, decorative
          and aria-hidden. The same oversized-glyph trick used on the
          about note (the translucent quote mark), so this card picks up
          some of the scenic quality of the hero text beside it instead of
          reading as a flat stats widget. */}
      <div aria-hidden="true" style={{ position:"absolute", top:"-1.4rem", right:"-0.6rem",
                    fontSize:"7rem", lineHeight:1, opacity:darkMode?0.09:0.07,
                    pointerEvents:"none", userSelect:"none" }}>
        {rank.icon}
      </div>

      {/* Three named zones with a rule between them, each answering one
          question: who you are right now (rank), how far to the next one
          (progress, with its own labelled row rather than a grey caption),
          and what you have going (streak and skills tracked, in two
          different colours). An undivided stack of title, explainer, badge,
          bar, caption, tiles and button says nothing about where one thing
          ends and the next begins. */}
      <div style={{ position:"relative", fontFamily:"'DM Mono',monospace", fontSize:"0.88rem",
                    letterSpacing:"0.18em", textTransform:"uppercase", color:rank.color,
                    fontWeight:800, marginBottom:"0.5rem" }}>
        Your training card
      </div>
      {/* One line saying what this card is. A rank badge with two numbers
          under it explains nothing on its own. */}
      <div style={{ position:"relative", fontSize:"1.08rem", color:ink2, lineHeight:1.55,
                    marginBottom:"1.15rem" }}>
        {/* Names the three things actually on the card: the rank, the
            streak, and the count of tracked skills. */}
        Your rank, your streak, and how many skills Kaus is keeping a number on.{" "}
        <strong style={{ color:ink }}>None of it is anything you set yourself.</strong>
      </div>

      {/* Zone 1: who you are right now. */}
      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.95rem",
                    marginBottom:"1rem" }}>
        <div style={{ position:"relative", width:62, height:62, flexShrink:0 }}>
          <motion.div aria-hidden="true"
            animate={{ scale:[1, 1.16, 1], opacity:[0.5, 0, 0.5] }}
            transition={{ duration:2.6, repeat:Infinity, ease:"easeInOut" }}
            style={{ position:"absolute", inset:0, borderRadius:"50%",
                     border:`1.5px solid ${rank.color}` }}/>
          <div style={{ width:62, height:62, borderRadius:"50%", background:`${rank.color}1c`,
                        border:`1.5px solid ${rank.color}45`, display:"flex", alignItems:"center",
                        justifyContent:"center", fontSize:"1.9rem", lineHeight:1 }}>
            {rank.icon}
          </div>
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.76rem", letterSpacing:"0.14em",
                        textTransform:"uppercase", color:ink2, fontWeight:700,
                        marginBottom:"0.15rem" }}>
            Current rank
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.6rem", fontWeight:700, color:ink,
                        lineHeight:1.15, letterSpacing:"-0.01em" }}>
            {rank.name}
          </div>
        </div>
      </div>
      <div style={{ position:"relative", fontFamily:"'Fraunces',serif", fontStyle:"italic",
                    fontSize:"1.04rem", color:ink2, lineHeight:1.45, marginBottom:"1.1rem" }}>
        {rank.blurb}
      </div>

      {/* Zone 2: how far to the next rank. The bar arrives already labelled
          on both ends, so the number underneath reads as a gauge rather
          than as a loose grey sentence. */}
      {next ? (
        <div style={{ position:"relative", padding:"0.85rem 0.9rem", borderRadius:14,
                      border:`1.5px solid ${rank.color}3d`, background:`${rank.color}0d`,
                      marginBottom:"0.9rem" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline",
                        gap:"0.6rem", marginBottom:"0.5rem" }}>
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.76rem", letterSpacing:"0.12em",
                           textTransform:"uppercase", color:ink2, fontWeight:700 }}>
              Next rank
            </span>
            <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.08rem", fontWeight:700,
                           color:rank.color, lineHeight:1.1 }}>
              {next.name}
            </span>
          </div>
          <div style={{ height:9, background:bdr, borderRadius:5, overflow:"hidden" }}>
            <motion.div initial={{ width:0 }} animate={{ width:`${pct}%` }}
              transition={{ duration:0.9, ease:"easeOut", delay:0.5 }}
              style={{ height:"100%", borderRadius:5,
                       background:`linear-gradient(90deg, ${rank.color}8c, ${rank.color})` }}/>
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline",
                        fontFamily:"'DM Mono',monospace", fontSize:"0.88rem", color:ink2,
                        marginTop:"0.45rem" }}>
            <span><strong style={{ color:ink }}>{into}</strong> of {span} points</span>
            <span style={{ color:rank.color, fontWeight:800 }}>{pct}%</span>
          </div>
        </div>
      ) : (
        <div style={{ position:"relative", fontFamily:"'DM Mono',monospace", fontSize:"0.92rem",
                      color:rank.color, fontWeight:700, marginBottom:"0.9rem" }}>
          Highest rank reached
        </div>
      )}

      {/* Zone 3: what you have going. Two stats in two colours; identical
          grey twins read as one thing split in half rather than as two
          different facts. */}
      <div style={{ position:"relative", display:"flex", gap:"0.7rem" }}>
        {[
          { icon:"🔥", col:warm, val: prog.streak || 0, label:"days in a row",
            pulse: prog.streak >= 3 },
          { icon:"🧠", col:sand, val: skillCount, label:"skills tracked", pulse:false },
        ].map(({ icon, col, val, label, pulse }) => (
          <div key={label} style={{ flex:1, minWidth:0, borderRadius:14, textAlign:"center",
                                    border:`1.5px solid ${col}45`, background:`${col}12`,
                                    padding:"0.8rem 0.6rem 0.85rem" }}>
            <motion.div
              animate={pulse ? { scale:[1,1.14,1] } : {}}
              transition={{ duration:1.6, repeat:Infinity, ease:"easeInOut" }}
              style={{ fontSize:"1.35rem", lineHeight:1 }}>{icon}</motion.div>
            <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.75rem", fontWeight:800,
                          color:col, marginTop:"0.3rem", lineHeight:1.05 }}>
              {val}
            </div>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.8rem", color:ink2,
                          letterSpacing:"0.05em", textTransform:"uppercase", marginTop:"0.25rem",
                          lineHeight:1.3 }}>
              {label}
            </div>
          </div>
        ))}
      </div>

      {onStartTraining && (
        <motion.button whileHover={{ y:-2, scale:1.02, boxShadow:`0 14px 32px ${warm}5e` }}
          whileTap={{ scale:0.98 }} onClick={onStartTraining}
          style={{ position:"relative", overflow:"hidden", width:"100%", marginTop:"1.1rem",
                   display:"flex", alignItems:"center", gap:"0.75rem", textAlign:"left",
                   background:`linear-gradient(135deg, ${warm}, ${warm}cc)`,
                   border:`1.5px solid ${warm}`, borderRadius:14, padding:"0.9rem 1.1rem",
                   color:"#fff", fontFamily:"inherit", cursor:"pointer",
                   boxShadow:`0 10px 24px ${warm}45` }}>
          <motion.span aria-hidden="true"
            animate={{ x:["-130%","230%"] }}
            transition={{ duration:2.8, repeat:Infinity, repeatDelay:2.6, ease:"easeInOut" }}
            style={{ position:"absolute", top:0, bottom:0, width:"45%",
                     background:"linear-gradient(100deg, transparent, rgba(255,255,255,0.3), transparent)",
                     pointerEvents:"none" }}/>
          <span style={{ width:38, height:38, flexShrink:0, borderRadius:12, position:"relative",
                         background:"rgba(255,255,255,0.22)",
                         border:"1.5px solid rgba(255,255,255,0.45)",
                         display:"flex", alignItems:"center", justifyContent:"center",
                         fontSize:"1.2rem", lineHeight:1 }}>
            🏋️
          </span>
          <span style={{ position:"relative", minWidth:0 }}>
            <span style={{ display:"block", fontSize:"1.15rem", fontWeight:800, lineHeight:1.15 }}>
              Start your training →
            </span>
            <span style={{ display:"block", fontFamily:"'DM Mono',monospace", fontSize:"0.8rem",
                           lineHeight:1.35, marginTop:"0.15rem", color:"rgba(255,255,255,0.86)" }}>
              Straight to the chapters
            </span>
          </span>
        </motion.button>
      )}

      {/* Optional, low-pressure invite to the onboarding questions. A new
          visitor sees this card and the rest of Home first, rather than
          being made to answer questions before either. "Not now" remembers
          the choice through dismissOnboardingPrompt in useProgress instead
          of asking again on every visit. */}
      {showOnboardingInvite && onAcceptOnboarding && (
        <div style={{ position:"relative", marginTop:"0.9rem", borderTop:`1px dashed ${bdr}`,
                      paddingTop:"0.85rem", textAlign:"center" }}>
          <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontSize:"1.05rem",
                        color:ink2, lineHeight:1.45, marginBottom:"0.6rem" }}>
            Three quick questions and Kaus picks your starting chapters for you.
          </div>
          <div style={{ display:"flex", gap:"0.9rem", justifyContent:"center", alignItems:"center" }}>
            <button onClick={onAcceptOnboarding}
              style={{ background:"none", border:"none", color:warmT, fontWeight:700,
                       fontSize:"1rem", cursor:"pointer", fontFamily:"inherit" }}>
              Answer them →
            </button>
            <button onClick={onDismissOnboarding}
              style={{ background:"none", border:"none", color:ink2, fontSize:"0.95rem",
                       cursor:"pointer", textDecoration:"underline", textUnderlineOffset:"3px",
                       fontFamily:"inherit" }}>
              Not now
            </button>
          </div>
        </div>
      )}
    </motion.div>
  )
}

// ── Hurdle track ──────────────────────────────────────────────────────────
// The training metaphor drawn rather than described: a brain running a
// hurdle course where every hurdle is a mathematical symbol. Inline SVG
// plus framer motion, no external assets, built as plain coordinate arrays
// so the jumps land exactly on each hurdle and the "cleared" ring pulses in
// step. Runner and rings share the SAME keyframe and `times` arrays, so
// nothing can drift out of sync with anything else.
//
// Three things the lap says, and each one is a claim Kaus also makes in
// words elsewhere:
//
//   1. THE COURSE RISES. The four hurdles are not the same height. They
//      climb from 28 to 50, so the jump at the end is not the jump at the
//      start. That is the rating, drawn.
//   2. ONE IS CLIPPED. At the third hurdle the brain comes up short, hits
//      the bar, is knocked back, sits on the floor for a beat, takes it
//      again from further out with a deeper crouch, and clears it higher
//      than any of the others. The failed attempt is the most interesting
//      thing in the lap rather than an interruption of it.
//   3. WHAT IS CLEARED IS KEPT. Each symbol lifts off its own crossbar the
//      moment it is cleared and rises to a shelf along the top, where it
//      stays for the rest of the lap, leaving the hurdle bare. By the flag
//      the empty sky has become the four symbols, and they pulse together
//      at the crossing, so the lap closes on the collection and not on the
//      flag.
function buildRunPath(hurdles, trackStart, trackEnd, groundY, gap, missIndex) {
  const xs = [], ys = [], rotate = [], scaleX = [], scaleY = [], weight = []
  // Effort is the through-line of the lap rather than one event at the
  // third hurdle, written into the numbers rather than into more things on
  // the screen. Two quantities do all of it, both read off the hurdle's own
  // height: the CROUCH deepens and lasts longer the taller the bar, so the
  // gathering before an expensive jump is visibly longer; the LANDING holds
  // longer after a tall one, because the beat is needed. `grow` is the
  // picture in one number: the runner is 16% bigger at the flag than at the
  // line, and the only thing that made it bigger is what it cleared. The
  // course rises and so does the runner.
  let grow = 1
  const push = (x, y, r, sx, sy, w) => {
    xs.push(x); ys.push(y); rotate.push(r)
    scaleX.push(sx * grow); scaleY.push(sy * grow); weight.push(w)
  }
  // A forward-only lap. These two held keyframes, one at the start line and
  // one at the flag, are where the loop happens: the runner fades in on the
  // first and out on the second, so a lap never restarts in the middle of a
  // sprint.
  push(trackStart, groundY, 0, 1, 1, 0)
  push(trackStart, groundY, 0, 1, 1, 0.45)
  const clearIdx = [], takeoffIdx = []
  let missAt = null, recoverAt = null
  hurdles.forEach((h, i) => {
    // 0 at the shortest hurdle, 1 at the tallest: everything about how much
    // this jump costs is scaled by it.
    const cost = Math.min(1, Math.max(0, (h.height - 28) / 22))
    // Clearance is measured from THIS hurdle's own bar, so a taller hurdle
    // genuinely demands a higher jump rather than being flown over by a
    // trajectory that was already high enough for all of them.
    const apexY = groundY - h.height - 22
    // A neutral running frame between every jump. Without it the runner
    // eases straight from the landing squash into the next crouch and
    // spends the whole lap flattened, which reads as a brain being dragged
    // rather than a brain running.
    push(h.x - gap - 24, groundY - 2, 0, 1, 1, 0.62 - cost * 0.14)
    const crouchY = 0.90 - cost * 0.07          // lower over the knees
    const crouchW = 0.42 + cost * 0.30          // and there for longer
    const lean    = -(17 + cost * 7)            // leaning further into it
    const landW   = 0.42 + cost * 0.26          // and needing the beat after
    if (i === missIndex) {
      push(h.x - gap,      groundY,                 -8,  1.10, crouchY, crouchW)
      push(h.x - 6,        groundY - h.height + 8,  -10, 0.98, 1.02,    0.62)  // short: into the bar
      missAt = xs.length - 1
      push(h.x - gap - 16, groundY,                  30, 1.18, 0.82,    0.40)  // knocked back
      push(h.x - gap - 16, groundY,                  0,  1.00, 1.00,    0.95)  // a beat on the floor
      takeoffIdx.push(xs.length)
      push(h.x - gap - 2,  groundY,                 -12, 1.18, crouchY - 0.05, crouchW + 0.12)
      push(h.x,            apexY - 12,          lean - 6, 0.90, 1.14,   0.95)  // higher than any other
      clearIdx.push(xs.length - 1); recoverAt = xs.length - 1
      grow += 0.04
      push(h.x + gap,      groundY,                  6,  1.14, 0.86,    landW)
    } else {
      takeoffIdx.push(xs.length)
      push(h.x - gap, groundY, -8,   1.10, crouchY, crouchW)
      push(h.x,       apexY,   lean, 0.92, 1.12,    0.90)
      clearIdx.push(xs.length - 1)
      grow += 0.04
      push(h.x + gap, groundY, 6,    1.14, 0.86,    landW)
    }
    push(h.x + gap + 18, groundY - 2, 0, 1, 1, 0.40 + cost * 0.22)
  })
  push(trackEnd, groundY, 0, 1, 1, 1.05)
  push(trackEnd, groundY, 0, 1, 1, 0.55)
  // Weighted `times` rather than one frame per equal slice: the beat on the
  // floor after the clip has to LAST, or the recovery reads as a stumble in
  // the rendering rather than as a decision to go again.
  const total = weight.reduce((a, b) => a + b, 0)
  let acc = 0
  const times = weight.map(w => { acc += w; return Math.min(1, acc / total) })
  return { xs, ys, rotate, scaleX, scaleY, times, clearIdx, takeoffIdx, missAt, recoverAt }
}

const TRACK_START = 18, TRACK_END = 362, GROUND_Y = 134, GAP = 22
const SHELF_Y = 26          // where a cleared symbol goes to live
const MISS_INDEX = 2        // the hurdle not cleared first time
const HURDLES = [
  { x:68,  symbol:"√", height:28 },
  { x:152, symbol:"Σ", height:36 },
  { x:236, symbol:"π", height:44 },
  { x:320, symbol:"∞", height:50 },
]

// Legend naming what each piece of the illustration stands for, set in real
// readable prose (Fraunces, not a monospace micro-caption) so each line
// lands as an idea rather than a decorative label. A legend has one job:
// point at a thing in the picture and say what it stands for, so each row
// is a named thing plus what it means, and the three meanings are three
// different ideas rather than one idea and two echoes of the card's own
// title and caption. The middle one carries the argument the project rests
// on: the hurdle is not the obstacle to the training, it IS the training.
// The picture draws the same three claims, the clip at the third hurdle and
// the shelf filling up along the top among them.
const LEGEND = [
  { icon:"🧠", term:"You",        label:"Not watching. Running.",              accent:"warm" },
  { icon:"√",  term:"A hurdle",   label:"Not in the way of the work. It is the work.", accent:"sage" },
  { icon:"🏁", term:"The flag",   label:"What you clear stays cleared.",       accent:"sand" },
]

function HurdleTrack({ ink, ink2, bdr, card, warm, sage, sand, darkMode }) {
  const warmT = textSafe(warm, darkMode)
  const { xs, ys, rotate, scaleX, scaleY, times, clearIdx, takeoffIdx, missAt, recoverAt } =
    buildRunPath(HURDLES, TRACK_START, TRACK_END, GROUND_Y, GAP, MISS_INDEX)
  const hurdleColors = [warm, sage, sand, warm]
  const N = xs.length
  // `ease` given as a STRING is applied by framer as a single curve across
  // the WHOLE keyframe track for some value types rather than per segment,
  // which slides every event off its own entry in `times`. Measured in the
  // browser with a string ease: the apex over the first hurdle fell at
  // 13.8% of the lap, exactly where `times` puts it, while that hurdle's
  // burst, sparkle and glow fired at 25.9%, a full second later with the
  // runner already halfway to the next hurdle, so every reward celebrated
  // the jump before it. An ease ARRAY, one entry per segment, is the
  // per-segment path, and all four bursts then land on their own apex to
  // within a frame. The duration is long because the lap carries a fall and
  // a second attempt; the running itself keeps its pace.
  const EASE = times.slice(1).map(() => "easeInOut")
  const RUN_TRANSITION = { duration:9.4, times, ease:EASE, repeat:Infinity, repeatType:"loop" }
  // Invisible on the two held frames, which is the whole trick: the runner
  // arrives at the flag, fades, and the next lap fades in at the start line.
  const runnerOpacity = times.map((_, i) => (i === 0 || i === N - 1) ? 0 : 1)
  // Fires on arrival, one frame before the hold.
  const finishPulse = times.map((_, i) => i === N - 2 ? 1 : 0)
  // How much of the lane is behind the runner at each keyframe, 0 to 1. The
  // fill is drawn at full length and revealed with pathLength rather than by
  // animating the line's x2: pathLength is a first-class motion value, so it
  // does not depend on framer choosing to drive a raw SVG attribute.
  const LANE_X0 = TRACK_START - 4, LANE_X1 = TRACK_END
  const laneRun = xs.map(x => Math.min(1, Math.max(0, (x - LANE_X0) / (LANE_X1 - LANE_X0))))
  // Everything the lap accumulates lets go during the final held beat, at the
  // same moment the runner fades. Without this the loop would snap the whole
  // scene back to empty in a single frame, which reads as a glitch rather
  // than as a new lap.
  const LANE_ALPHA = darkMode ? 0.92 : 0.85
  const laneFade = times.map((_, i) => i === N - 1 ? 0 : LANE_ALPHA)
  // Contact shadow under the runner, derived straight from the same `ys`
  // keyframes so there is nothing new to keep in sync: big and dark at
  // ground contact, small and faint at the apex. The cheap trick that sells
  // height and weight in a flat 2D jump. The ceiling is measured rather
  // than a constant, because the hurdles are not all the same height and
  // the highest jump of the lap is the recovery one.
  const TOP_Y = Math.min(...ys)
  const shadowT = ys.map(y => (y - TOP_Y) / (GROUND_Y - TOP_Y))
  const shadowRx = shadowT.map(t => 7 + t * 8)
  const shadowOpacity = shadowT.map(t => (darkMode ? 0.16 : 0.22) * (0.3 + t * 0.7))
  // The shelf appears with the first symbol that reaches it and holds to the
  // end of the lap, so it reads as something the run built rather than as a
  // rule that was always drawn there.
  const shelfOn = times.map((_, i) => (i > clearIdx[0] && i < N - 1) ? (darkMode ? 0.3 : 0.22) : 0)

  return (
    <motion.div initial={{ opacity:0, y:18 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.4 }}
      style={{ position:"relative", overflow:"hidden", width:"100%", maxWidth:400,
               background: darkMode
                 ? `linear-gradient(160deg, ${warm}14, ${card} 65%)`
                 : `linear-gradient(160deg, ${warm}0c, ${card} 65%)`,
               border:`1.5px solid ${warm}30`, borderRadius:22,
               padding:"1.3rem 1.2rem 1rem", boxShadow:`0 12px 32px ${warm}20` }}>
      {/* Soft colour wash echoing the two blurred blobs behind the hero
          text on the left, so this card reads as part of the same scene
          rather than a plain boxed widget dropped beside it. */}
      <div aria-hidden="true" style={{ position:"absolute", top:-70, right:-70, width:180, height:180,
                    borderRadius:"50%", background:sage, opacity:darkMode?0.16:0.09,
                    filter:"blur(50px)", pointerEvents:"none" }}/>

      {/* Eyebrow header matching the icon-plus-title pattern every other
          card on this page uses (TrainingSnapshot's own label, the
          medallion on the about note, the one on the feedback card), so
          this illustration does not start cold with the SVG. */}
      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.65rem", marginBottom:"0.9rem" }}>
        <div style={{ width:34, height:34, borderRadius:"50%", background:`${warm}22`,
                      border:`1.5px solid ${warm}55`, display:"flex", alignItems:"center",
                      justifyContent:"center", fontSize:"1.05rem", flexShrink:0 }}>
          🧠
        </div>
        {/* The title is set at full weight and in a text-safe accent, not
            as the smallest and palest thing on a card whose whole point is
            to catch the eye. */}
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.88rem", letterSpacing:"0.16em",
                      fontWeight:800, textTransform:"uppercase", color:warmT }}>
          Mind, in motion
        </div>
      </div>
      <svg viewBox="0 0 380 180" style={{ position:"relative", width:"100%", height:"auto", display:"block" }}>
        <defs>
          {/* A soft "stage light" pooling under the track, plus a gloss
              gradient reused on every hurdle's crossbar: two small touches
              that give the scene depth instead of flat shapes on a flat
              background. */}
          <radialGradient id="hurdleStageGlow" cx="50%" cy="80%" r="65%">
            <stop offset="0%" stopColor={warm} stopOpacity={darkMode ? 0.18 : 0.10} />
            <stop offset="100%" stopColor={warm} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hurdleBarGloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          {/* The colour the run leaves on the lane behind it. */}
          <linearGradient id="hurdleLaneRun" gradientUnits="userSpaceOnUse"
            x1={TRACK_START} y1="0" x2={TRACK_END} y2="0">
            <stop offset="0%"   stopColor={warm} />
            <stop offset="52%"  stopColor={sage} />
            <stop offset="100%" stopColor={sand} />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="380" height="180" fill="url(#hurdleStageGlow)" />

        {/* The shelf the cleared symbols settle onto. */}
        <motion.line x1="34" y1={SHELF_Y + 8} x2="346" y2={SHELF_Y + 8}
          stroke={ink2} strokeWidth="1.2" strokeDasharray="2 7" strokeLinecap="round"
          initial={{ opacity:0 }} animate={{ opacity:shelfOn }} transition={RUN_TRANSITION}/>

        {/* Track: a solid lane plus a lighter dashed centre guide rather
            than one thin dashed rule, so the ground reads as a surface with
            some weight to it. */}
        <line x1={TRACK_START - 4} y1={GROUND_Y + 3} x2={TRACK_END + 20} y2={GROUND_Y + 3}
          stroke={bdr} strokeWidth="5" strokeLinecap="round" opacity={darkMode ? 0.5 : 0.75}/>
        <line x1={TRACK_START - 4} y1={GROUND_Y + 3} x2={TRACK_END + 20} y2={GROUND_Y + 3}
          stroke={card} strokeWidth="1.4" strokeDasharray="1 9" strokeLinecap="round"/>

        {/* Ground already covered. Drawn from the same xs keyframes the
            runner uses, so it cannot drift out of sync by a frame. It also
            runs BACKWARDS during the knock-back, which is the honest thing
            for it to do and the only moment in the lap where it does. */}
        <motion.line x1={LANE_X0} y1={GROUND_Y + 3} x2={LANE_X1} y2={GROUND_Y + 3}
          initial={{ pathLength: laneRun[0], opacity: laneFade[0] }}
          animate={{ pathLength: laneRun, opacity: laneFade }} transition={RUN_TRANSITION}
          stroke="url(#hurdleLaneRun)" strokeWidth="5" strokeLinecap="round"/>

        {/* Runner's contact shadow: shrinks and lightens as the brain
            gets higher, grows back dark on landing. Keyed to the exact
            same times as the runner, so it cannot drift loose. */}
        <motion.ellipse initial={{ cx:xs[0], rx:shadowRx[0], opacity:shadowOpacity[0] }}
          cy={GROUND_Y + 5} ry="4" fill="#000"
          animate={{ cx:xs, rx:shadowRx, opacity:shadowOpacity }}
          transition={RUN_TRANSITION}/>

        {HURDLES.map((h, i) => {
          const apexIdx = clearIdx[i]
          const pulse = times.map((_, ti) => ti === apexIdx ? 1 : 0)
          // The kick at takeoff: the only thing on the lane that shows effort
          // rather than result, and it is bigger the taller the bar.
          const puff = times.map((_, ti) => ti === takeoffIdx[i] ? 1 : 0)
          // Stays on from the moment it is cleared until the lap ends, so the
          // scene fills up as the run goes rather than flashing once and
          // forgetting. This is the picture of what is cleared staying
          // cleared.
          const lit = times.map((_, ti) => (ti >= apexIdx && ti < N - 1) ? 1 : 0)
          const color = hurdleColors[i % hurdleColors.length]
          const isMiss = i === MISS_INDEX
          // The clipped hurdle takes the hit: it shakes on contact and its
          // colour flashes, so the miss reads as an event in the story rather
          // than as the animation going wrong.
          const hitShake = times.map((_, ti) =>
            missAt != null && (ti === missAt) ? 6 : (missAt != null && ti === missAt + 1) ? -3.5 : 0)
          const hitFlash = times.map((_, ti) => (missAt != null && ti === missAt) ? 1 : 0)
          // The symbol lifts off the bar the instant the hurdle is cleared
          // and flies to the shelf, where it stays. The bar is left bare.
          const symY  = times.map((_, ti) => ti <= apexIdx ? GROUND_Y - h.height - 11 : SHELF_Y)
          // They all swell together on the frame the runner crosses the
          // line: the lap closes on the collection, not on the flag.
          const symSc = times.map((_, ti) =>
            ti === N - 2 ? 1.02 : ti <= apexIdx ? 1 : 0.82)
          const symOp = times.map((_, ti) =>
            ti < apexIdx ? 0.3 : ti === apexIdx ? 1 : ti === N - 1 ? 0 : 0.95)
          return (
            <g key={h.x}>
              {/* Grounded footprint, static, just enough to keep the hurdle
                  from looking like it is floating on the lane. */}
              <ellipse cx={h.x} cy={GROUND_Y + 4} rx="17" ry="3.2" fill="#000"
                opacity={darkMode ? 0.3 : 0.15}/>
              {/* A cleared hurdle keeps a pool of its colour under it. */}
              <motion.ellipse cx={h.x} cy={GROUND_Y + 4} rx="20" ry="4.2" fill={color}
                initial={{ opacity: 0 }}
                animate={{ opacity: lit.map(v => v * 0.5) }} transition={RUN_TRANSITION}/>

              {/* Dust off the takeoff. */}
              <motion.ellipse cx={h.x - GAP - 6} cy={GROUND_Y + 3} ry="3.4" fill={ink2}
                initial={{ rx:3, opacity:0 }}
                animate={{ rx: puff.map(v => 3 + v * (9 + h.height * 0.3)),
                           opacity: puff.map(v => v * (darkMode ? 0.34 : 0.26)) }}
                transition={RUN_TRANSITION}/>

              {/* "Cleared" burst: a double ring plus a tiny sparkle, timed
                  to the instant the runner is at the apex of THIS hurdle.
                  The one taken twice gets a third, wider ring, because it
                  is the moment in the lap that cost something. */}
              <motion.circle cx={h.x} cy={GROUND_Y} r="20" fill="none" stroke={color} strokeWidth="2.5"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: pulse, opacity: pulse.map(v => v * 0.55) }}
                transition={RUN_TRANSITION}/>
              <motion.circle cx={h.x} cy={GROUND_Y} r="28" fill="none" stroke={color} strokeWidth="1.4"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: pulse, opacity: pulse.map(v => v * 0.28) }}
                transition={RUN_TRANSITION}/>
              {isMiss && (
                <motion.circle cx={h.x} cy={GROUND_Y} r="38" fill="none" stroke={color} strokeWidth="1.2"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: pulse, opacity: pulse.map(v => v * 0.2) }}
                  transition={RUN_TRANSITION}/>
              )}
              <motion.text x={h.x + 22} y={GROUND_Y - h.height - 20} textAnchor="middle" fontSize="14"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: pulse, scale: pulse.map(v => 0.6 + v * 0.6) }}
                transition={RUN_TRANSITION}>
                ✨
              </motion.text>

              {/* The hurdle itself. Its height comes from the data, because
                  the four of them climb. */}
              <motion.g initial={{ x: 0 }} animate={{ x: hitShake }} transition={RUN_TRANSITION}>
                <rect x={h.x - 15} y={GROUND_Y - 3} width="6" height="7" rx="1.5" fill={color}/>
                <rect x={h.x + 9}  y={GROUND_Y - 3} width="6" height="7" rx="1.5" fill={color}/>
                <line x1={h.x - 12} y1={GROUND_Y} x2={h.x - 12} y2={GROUND_Y - h.height - 2}
                  stroke={color} strokeWidth="3.4" strokeLinecap="round"/>
                <line x1={h.x + 12} y1={GROUND_Y} x2={h.x + 12} y2={GROUND_Y - h.height - 2}
                  stroke={color} strokeWidth="3.4" strokeLinecap="round"/>
                <rect x={h.x - 16} y={GROUND_Y - h.height} width="32" height="6" rx="3" fill={color}/>
                <rect x={h.x - 16} y={GROUND_Y - h.height} width="32" height="6" rx="3" fill="url(#hurdleBarGloss)"/>
                {isMiss && (
                  <motion.rect x={h.x - 18} y={GROUND_Y - h.height - 2} width="36" height="10" rx="4"
                    fill="#fff" initial={{ opacity: 0 }}
                    animate={{ opacity: hitFlash.map(v => v * 0.8) }}
                    transition={RUN_TRANSITION}/>
                )}
              </motion.g>
              {/* Impact at the bar. Without it the clip is just a brain
                  that happens to be low for one frame, which reads as the
                  animation going wrong rather than as the runner coming
                  up short, and coming up short is the point of the lap. */}
              {isMiss && [-42, -8, 30].map((deg, k) => {
                const rad = (deg - 90) * Math.PI / 180
                const bx = h.x - 6, by = GROUND_Y - h.height + 1
                return (
                  <motion.line key={`clip-${k}`} x1={bx} y1={by}
                    x2={bx + Math.cos(rad) * 15} y2={by + Math.sin(rad) * 15}
                    stroke={color} strokeWidth="2.4" strokeLinecap="round"
                    initial={{ opacity:0 }}
                    animate={{ opacity: hitFlash.map(v => v * 0.9) }}
                    transition={RUN_TRANSITION}/>
                )
              })}

              {/* The symbol, which is what the lap is actually after: dim
                  while it is still the hurdle's, bright for the instant it
                  is taken, and then up on the shelf for the rest of the lap
                  wearing its own hurdle's colour. */}
              <motion.text textAnchor="middle" fontFamily="'DM Mono',monospace"
                fontSize="20" fontWeight="800" fill={textSafe(color, darkMode)}
                x={h.x}
                initial={{ y: symY[0], opacity: symOp[0], scale: symSc[0] }}
                animate={{ y: symY, opacity: symOp, scale: symSc }}
                transition={RUN_TRANSITION}
                style={{ transformBox:"fill-box", transformOrigin:"center" }}>
                {h.symbol}
              </motion.text>
            </g>
          )
        })}

        {/* Finish line: a small drawn checkered flag on a pole rather than
            a pulsing emoji, with a column-by-column ripple so it reads as
            fluttering rather than blinking. Sized and placed to stay inside
            the 380-wide viewBox, since a root <svg> clips to its own
            viewport by default. */}
        {/* The lap ends on something, not just on the runner stopping. */}
        <motion.circle cx={TRACK_END + 4} cy={GROUND_Y} r="24" fill="none" stroke={sand} strokeWidth="2.5"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: finishPulse, opacity: finishPulse.map(v => v * 0.6) }}
          transition={RUN_TRANSITION}/>
        <line x1={TRACK_END + 4} y1={GROUND_Y + 6} x2={TRACK_END + 4} y2={GROUND_Y - 46}
          stroke={ink2} strokeWidth="2.2" strokeLinecap="round"/>
        <rect x={TRACK_END + 4} y={GROUND_Y - 46} width="12" height="12" fill={card}
          stroke={ink2} strokeWidth="1"/>
        {[0,1,2].flatMap(r => [0,1,2].map(c => (
          (r + c) % 2 === 0 ? (
            <motion.rect initial={{opacity:1}} key={`flag-${r}-${c}`} x={TRACK_END + 4 + c * 4} y={GROUND_Y - 46 + r * 4}
              width="4" height="4" fill={ink}
              animate={{ opacity:[1, 0.5, 1] }}
              transition={{ duration:1.8, repeat:Infinity, ease:"easeInOut", delay:c * 0.12 }}/>
          ) : null
        )))}

        <motion.g initial={{ x:xs[0], y:ys[0], rotate:rotate[0], scaleX:scaleX[0], scaleY:scaleY[0], opacity:0 }}
          animate={{ x:xs, y:ys, rotate, scaleX, scaleY, opacity:runnerOpacity }} transition={RUN_TRANSITION}
          style={{ filter:`drop-shadow(0 4px 6px ${warm}55)` }}>
          <text x="0" y="0" textAnchor="middle" dominantBaseline="middle" fontSize="34">🧠</text>
        </motion.g>
      </svg>

      <div style={{ position:"relative", fontFamily:"'Fraunces',serif", fontStyle:"italic", fontWeight:500,
                    fontSize:"1.24rem", color:ink, textAlign:"center", lineHeight:1.45, margin:"0.9rem 0.4rem 1.2rem" }}>
        Every hurdle is a problem. Every landing, a rep.
      </div>

      {/* Legend: a small stack of icon chips, a mini medallion per concept
          in its own accent colour paired with its line of prose, rather
          than three flat colour bars with nothing to them. Same
          rounded-pill-plus-badge language already used for the rank icon
          and the info-card icons elsewhere on this page. */}
      <div style={{ position:"relative", display:"flex", flexDirection:"column", gap:"0.55rem",
                    borderTop:`1px solid ${bdr}`, paddingTop:"1.1rem" }}>
        {LEGEND.map((item, i) => {
          const accentColor = { warm, sage, sand }[item.accent]
          return (
            <motion.div key={item.term}
              initial={{ opacity:0, x:-10 }} animate={{ opacity:1, x:0 }}
              whileHover={{ x:3, boxShadow:`0 6px 16px ${accentColor}30` }}
              transition={{ delay:0.7 + i * 0.12, duration:0.4 }}
              style={{ display:"flex", alignItems:"center", gap:"0.75rem", cursor:"default",
                       background: darkMode ? `${accentColor}16` : `${accentColor}0d`,
                       border:`1.5px solid ${accentColor}40`, borderRadius:14,
                       padding:"0.5rem 0.9rem 0.5rem 0.5rem" }}>
              <motion.div whileHover={{ scale:1.14, rotate:-6 }}
                style={{ width:34, height:34, borderRadius:"50%", flexShrink:0,
                         background:accentColor, color:"#fff", fontFamily:"'DM Mono',monospace",
                         fontWeight:700, display:"flex", alignItems:"center", justifyContent:"center",
                         fontSize:"1.05rem", lineHeight:1, boxShadow:`0 3px 10px ${accentColor}55` }}>
                {item.icon}
              </motion.div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.78rem", fontWeight:800,
                              letterSpacing:"0.12em", textTransform:"uppercase", lineHeight:1.2,
                              color:textSafe(accentColor, darkMode), marginBottom:"0.12rem" }}>
                  {item.term}
                </div>
                <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic",
                              fontWeight:500, fontSize:"1.05rem", color:ink, lineHeight:1.38 }}>
                  {item.label}
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </motion.div>
  )
}

// ── "How training works" ─────────────────────────────────────────────────────
// Three systems, one card each, in plain readable prose rather than tiny
// captions. Each card carries an accent rail down its left edge, a ringed
// icon tile, a one-line ANSWER set larger than the body and marked off with
// a rail of its own so it reads as the answer rather than as the first line
// of the paragraph, and the paragraph underneath as support. `n` is a
// label, not a count: three systems that run at the same time are not an
// order, so a numeral in the corner would be decoration wearing the costume
// of information.
function InfoCard({ icon, accent, title, lead, children, card, bdr, ink, ink2, extra, n,
                    dark = false, delay = 0 }) {
  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }} transition={{ delay }}
      whileHover={{ y:-3 }}
      style={{ position:"relative", overflow:"hidden", flex:"1 1 300px",
               background:`linear-gradient(160deg, ${accent}14, ${card} 60%)`,
               border:`1.5px solid ${accent}40`, borderLeft:`5px solid ${accent}`,
               borderRadius:18, padding:"1.25rem 1.4rem 1.4rem" }}>
      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.8rem",
                    paddingBottom:"0.75rem", marginBottom:"0.85rem",
                    borderBottom:`1px solid ${accent}33` }}>
        <div style={{ width:50, height:50, borderRadius:15, background:`${accent}22`,
                      border:`1.5px solid ${accent}55`, display:"flex", alignItems:"center",
                      justifyContent:"center", fontSize:"1.5rem", flexShrink:0, lineHeight:1,
                      boxShadow:`inset 0 0 0 3px ${accent}12` }}>
          {icon}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.78rem", letterSpacing:"0.14em",
                        textTransform:"uppercase", color:accent, fontWeight:800,
                        marginBottom:"0.14rem" }}>
            {n}
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.44rem", fontWeight:700, color:ink,
                        lineHeight:1.14, letterSpacing:"-0.012em" }}>
            {title}
          </div>
        </div>
      </div>
      {lead && (
        <div style={{ position:"relative", display:"flex", gap:"0.6rem", alignItems:"flex-start",
                      marginBottom:"0.5rem" }}>
          <span aria-hidden="true" style={{ flexShrink:0, width:3.5, alignSelf:"stretch",
            borderRadius:2, background:accent, marginTop:"0.28rem", minHeight:"1.2rem" }} />
          <div style={{ fontSize:"1.26rem", color:ink, lineHeight:1.38 }}>{lead}</div>
        </div>
      )}
      <div style={{ position:"relative", fontSize:"1.06rem", color:ink2, lineHeight:1.6 }}>
        {children}
      </div>
      {extra}
    </motion.div>
  )
}

function HowItWorks({ darkMode, ink, ink2, bdr, card, warm, sand }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode)
  const { rank, next, into, span } = getRankProgress()

  return (
    <div style={{ marginBottom:"3rem" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", letterSpacing:"0.18em",
                    textTransform:"uppercase", color:sandT, fontWeight:800, marginBottom:"0.55rem" }}>
        Under the hood
      </div>
      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.9rem,5.4vw,2.15rem)",
                    fontWeight:700, color:ink, letterSpacing:"-0.018em", lineHeight:1.1,
                    marginBottom:"0.6rem" }}>
        How training works
      </div>
      <div style={{ fontSize:"1.18rem", color:ink2, marginBottom:"1.6rem", maxWidth:700, lineHeight:1.65 }}>
        <strong style={{ color:ink }}>Three things run behind every chapter you open</strong>: a coach,
        a rank, and a single rating. Here is what each one does.
      </div>
      <div style={{ display:"flex", gap:"1.1rem", flexWrap:"wrap" }}>
        <InfoCard icon="🎓" accent={warm} n="The coach" title="Pi, your coach" dark={darkMode} card={card} bdr={bdr} ink={ink} ink2={ink2}
          lead={<>A companion, <strong style={{ color:warmT }}>not a marker</strong>.</>}>
          Pi sits with you inside every chapter: a hint when you stall, a worked explanation when
          you ask for one, silence when you're flowing. Never grades you, never lectures, and is
          not above telling you when you have made the same mistake three times.
        </InfoCard>

        {/* This card is the same shape as the other two: one icon, one
            title, one paragraph, and no progress ring of its own. An icon,
            a donut and prose fighting for one 300px card is what made the
            figure read as badly placed, and the ring then repeated itself
            in the prose underneath. Progress towards the next rank is
            stated here once, as points banked.
            Rank is driven by the same per-skill rating shown everywhere
            else rather than by a separate career-points total that only
            ever climbed, so it is genuinely one system and, like a real
            rating, it can dip on a rough day rather than only climb. */}
        <InfoCard icon={rank.icon} accent={rank.color} n="Your rank" title={rank.name} dark={darkMode} card={card} bdr={bdr} ink={ink} ink2={ink2} delay={0.06}
          lead={next
            ? <><strong style={{ color:rank.color }}>Nine ranks</strong>, First Principles up to
              Grandmaster.</>
            : <><strong style={{ color:rank.color }}>Grandmaster</strong>, the top of the scale.</>}>
          {next
            ? <>Each one is a threshold on the same rating number below, so a rank is never a
                separate score. You're a <strong style={{ color:ink }}>{rank.name}</strong> right now,
                with <strong style={{ color:ink }}>{into}</strong> of{" "}
                <strong style={{ color:ink }}>{span}</strong> points banked towards{" "}
                <strong style={{ color:ink }}>{next.name}</strong>.</>
            : <>It sits on the same rating scale every skill card uses. There is no tenth rank.</>}
        </InfoCard>

        <InfoCard icon="🎯" accent={sand} n="Your rating" title="One rating per skill" dark={darkMode} card={card} bdr={bdr} ink={ink} ink2={ink2} delay={0.12}
          lead={<>It goes <strong style={{ color:sandT }}>down as well as up</strong>.</>}>
          {/* The swing is not a flat +32 either way. It depends on the
              question's own rating and on how many answers the skill
              already has, and a symmetric move only happens when the two
              ratings are level, so the copy below describes the match
              rather than quoting a fixed number. */}
          Every skill starts at <strong style={{ color:ink }}>1000</strong>, and every Practice
          question carries a rating of its own, so answering one is a match against it. Beat
          something above your level and the number{" "}
          <strong style={{ color:ink }}>jumps</strong>; lose to something below it and it falls
          just as hard. The other two cases barely move it, because beating something you were
          always going to beat proves very little either way. And every move shrinks as a skill
          collects answers, because by then the number knows you.
        </InfoCard>
      </div>
    </div>
  )
}

// ── one sentence already earned ──────────────────────────────────────────────
// Every practice question carries a `point`: the one line saying what the
// question is about, written as a claim rather than a procedure. A run
// keeps the ones answered correctly, and this puts one of them back in
// front of the reader days later. It is not a test and it has no button:
// asking "do you still know this" collects a self-report, which is exactly
// the weak evidence the belief model refuses on principle, and it turns a
// pleasant reminder into a small exam standing between somebody and what
// they came here to do. One line, the day it was earned, nothing asked.
function EarnedIdeaLine({ ink, ink2, bdr, card, sage }) {
  const [idea] = useState(() => { try { return ideaToResurface({ minDays: 3 }) } catch { return null } })
  const [total] = useState(() => { try { return ideaCount() } catch { return 0 } })
  const ref = useRef(null)
  // The idea is marked as shown when it is actually on screen rather than
  // on mount: Home unmounts every time a chapter, the room or the skills
  // page is opened, so marking on mount spends a sentence nobody scrolled
  // to and then suppresses it for twenty hours.
  //
  // `total` is frozen alongside `idea` for the same reason the sentence is:
  // a count that moved while the sentence stayed put made the two halves of
  // one card disagree about the same store.
  useEffect(() => {
    if (!idea || !ref.current) return
    if (typeof IntersectionObserver !== "function") {
      try { markIdeaShown(idea.point) } catch {}
      return
    }
    const el = ref.current
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        try { markIdeaShown(idea.point) } catch {}
        io.disconnect()
      }
    }, { threshold: 0.6 })
    io.observe(el)
    return () => io.disconnect()
  }, [idea])
  if (!idea) return null
  const when = (() => {
    const d = Math.floor((Date.now() - new Date(idea.at)) / 86400000)
    if (d < 7) return `${d} days ago`
    if (d < 14) return "last week"
    if (d < 40) return `${Math.round(d / 7)} weeks ago`
    return `${Math.round(d / 30)} months ago`
  })()
  return (
    <motion.div ref={ref} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.08 }}
      style={{ background: card, border: `1.5px solid ${bdr}`,
               borderLeft: `6px solid ${sage}`, borderRadius: 18,
               padding: "1.15rem 1.35rem 1.2rem", marginBottom: "1.6rem" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "0.65rem",
                    flexWrap: "wrap", marginBottom: "0.55rem" }}>
        <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.9rem", fontWeight: 800,
                       letterSpacing: "0.14em", textTransform: "uppercase", color: sage }}>
          you worked this out {when}
        </span>
        {total > 1 && (
          <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.95rem", color: ink2 }}>
            {total} ideas kept
          </span>
        )}
      </div>
      <div style={{ fontFamily: "'Fraunces',serif", fontSize: "clamp(1.14rem,3.8vw,1.32rem)",
                    fontWeight: 700, color: ink, lineHeight: 1.5 }}>
        {idea.point}
      </div>
    </motion.div>
  )
}

// ── The confrontation ────────────────────────────────────────────────────────
// The home card shows no evidence: no question out of the bank, no wrong
// option, no verdict set beside the right one. Showing somebody a mistake
// is the right move at the wrong address, so it happens in Repair.jsx,
// which is the room built for it. What is left on this page is the hook.

// What this card is for, and why it took four tries to get right.
//
// It used to show no evidence at all: no question, no wrong option, nothing a
// cause actually says. The reasoning was that showing somebody a mistake is
// the right move at the wrong address and belongs in Repair. The result was a
// panel made entirely of commentary on a record the reader had never been
// shown: "three causes", "the cluster is the cheap part", "one chapter takes
// two off the file". Every word of that is meaningless until you know what a
// cause IS, and nothing on the page said. Read start to finish it did not
// explain what it was for.
//
// So the card now leads with one, quoted, under a label that makes it explain
// itself: you answered as if this were true. One sentence and the reader knows
// what the file holds, why there is a file, and what the numbers beside it are
// counting. The commentary survives as a single clause at the end, where it is
// a fact about a thing already on screen rather than a riddle about a thing
// that is not.
const COUNT_WORD = { 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six",
                     7: "Seven", 8: "Eight" }
const countWord = k => COUNT_WORD[k] || String(k)
const agoWord = d => (d <= 0 ? "today" : d === 1 ? "yesterday"
  : d < 90 ? `${d} days ago` : "a while back")
const timesWord = k => (k === 1 ? "caught once" : k === 2 ? "caught twice" : `caught ${k} times`)

function fileHook(live, ink) {
  const n = live.length
  const hits = live.reduce((a, b) => a + (b.hits || 1), 0)
  const topHits = live.reduce((a, b) => Math.max(a, b.hits || 1), 1)

  const byChapter = new Map()
  for (const b of live) {
    const m = getMisconception(b.id)
    const ch = m && m.fix && m.fix.mod
    if (ch) byChapter.set(ch, (byChapter.get(ch) || 0) + 1)
  }
  const chapters = byChapter.size || 1
  let densest = null
  for (const [ch, k] of byChapter) if (!densest || k > densest.k) densest = { ch, k }
  const denseName = densest && CHAPTERS[densest.ch] ? CHAPTERS[densest.ch].short : null
  const dense = densest && densest.k >= 2 && denseName ? densest : null

  const ages = live.map(b => (b.lastHit
    ? Math.floor((Date.now() - new Date(b.lastHit)) / 86400000) : 99))
  const newest = ages.reduce((a, d) => Math.min(a, d), 99)
  const oldest = ages.reduce((a, d) => Math.max(a, d), 0)

  // Four facts, none of them the one already printed across the top of the
  // panel. "Open 3" sat directly under a header reading "3 causes" and "caught
  // 3" beside it, so two of the four were the same number twice.
  const stat = [
    ["times caught", String(hits)],
    ["chapters", String(chapters)],
    ["last one", agoWord(newest)],
    ["longest open", oldest === newest ? "same day" : agoWord(oldest)],
  ]

  // One clause, about rows the reader can already see. Ordered so the most
  // specific true thing wins.
  if (n === 1) return { stat,
    shape: <>Closing it takes <b style={{ color: ink }}>three clean answers on three separate
      days</b>, so the only slow part is the waiting.</> }

  if (topHits >= 3) return { stat,
    shape: <>One of them has caught you <b style={{ color: ink }}>{topHits} times</b>, which is
      no longer something that happens to you.</> }

  if (n === 2) return { stat,
    shape: <>Closing either one <b style={{ color: ink }}>halves the file</b>.</> }

  if (dense && dense.k === n) return { stat, denseSaid: true,
    shape: <>All {countWord(n).toLowerCase()} sit in{" "}
      <b style={{ color: ink }}>{denseName}</b>, so one chapter closes the file.</> }

  if (dense && dense.k * 2 >= n) return { stat, denseSaid: true,
    shape: <><b style={{ color: ink }}>{countWord(dense.k)} of the {countWord(n).toLowerCase()}</b>{" "}
      sit in {denseName}, so one chapter takes most of it.</> }

  return { stat,
    shape: <>No two sit in the same chapter, which is what an idea looks like when{" "}
      <b style={{ color: ink }}>it is not about the chapter</b>.</> }
}

function BeliefCard({ openSkills, onStartCase, onPutToWork, onOpenRepair, rustyCount = 0, ink, ink2, bdr, card, warm, sage, darkMode }) {
  let due = [], withRechecks = []
  try { due = dueBeliefs() } catch {}
  try { withRechecks = dueBeliefs({ includeRechecks: true }) } catch {}
  // A belief whose id has since been renamed or dropped from the catalogue
  // has no sentence to quote. Filtering here stops the card counting it in
  // the CAUSES badge and then falling through to the empty state, which
  // announced open causes and said nothing was open directly underneath.
  const live = due.filter(b => getMisconception(b.id))
  // A belief closed weeks ago is not something currently believed, so it is
  // never quoted under this heading. It is still a reason to train, so it
  // can still start a run.
  const rechecks = withRechecks.filter(b => b.status === "retired" && getMisconception(b.id))
  // The first open belief that has a trial written for it, or nothing.
  const testable = live.map(b => b.id).find(id => CLAIM_IDS.includes(id)) || null
  const top = live.length ? getMisconception(live[0].id) : null
  const col = live.length ? warm : sage
  const hook = top ? fileHook(live, ink) : null

  // The one that gets quoted: the belief caught most often, because the file
  // opening on the thing that keeps happening is the file opening on its own
  // point. Ties keep the order the record already had.
  const starRec = live.length
    ? live.reduce((a, b) => ((b.hits || 1) > (a.hits || 1) ? b : a), live[0]) : null
  const star = starRec ? getMisconception(starRec.id) : null
  const starHits = starRec ? Math.max(1, starRec.hits || 1) : 0
  const starDays = starRec && starRec.lastHit
    ? Math.floor((Date.now() - new Date(starRec.lastHit)) / 86400000) : 99
  const starChapter = star && star.fix ? CHAPTERS[star.fix.mod] || null : null

  // Severity, as a colour. One slip is a note, two is a pattern, three is a
  // habit, and the tiles below say which without saying what.
  const sand = darkMode ? "#c9a227" : "#a8893e"
  const bad = darkMode ? "#cf6a5e" : "#a3362c"
  const heat = h => (h >= 3 ? bad : h === 2 ? warm : sand)

  // The three doors, held as a value because the card's two states put them
  // in different places: beside the voice in the open file, and under the
  // paragraph when there is nothing on file yet.
  const actions = (
    <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", alignItems: "center" }}>
      {/* The one door that leads to the whole thing: every cause, why it
          caught the reader, the machine that takes it apart, and the retest. */}
      {onOpenRepair && (live.length > 0 || rechecks.length > 0) && (
        <motion.button whileHover={{ y: -3, boxShadow: `0 16px 38px ${col}66` }}
          whileTap={{ scale: 0.97 }} onClick={() => onOpenRepair(null)}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.75rem",
                   background: `linear-gradient(135deg, ${col}, ${col}d0)`, border: "none",
                   borderRadius: 14, padding: "0.95rem 1.6rem", color: "#fff", fontWeight: 800,
                   fontSize: "clamp(1.14rem,3.4vw,1.26rem)", cursor: "pointer",
                   fontFamily: "'Fraunces',serif", letterSpacing: "-0.01em",
                   boxShadow: `0 8px 26px ${col}55`, minHeight: 56 }}>
          Open the file
          <motion.span aria-hidden="true" animate={{ x: [0, 4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
            style={{ fontFamily: "'DM Mono',monospace", fontSize: "1.1rem" }}>&rarr;</motion.span>
        </motion.button>
      )}
      {/* Three doors were drawn as one filled button and two outlines of
          identical weight, so the eye had to read all three labels to find
          out that they are not three equal choices. They are a door, a
          shortcut and a side road, and they are now drawn that way: filled,
          outlined, and plain text. The long third label was also the only
          one without an arrow, which is what pushed it onto a line of its
          own and left the card looking unfinished. */}
      {(live.length > 0 || rechecks.length > 0 || rustyCount > 0) && onStartCase && (
        <button onClick={onStartCase}
          style={{ background: "none", border: `1.5px solid ${col}77`, borderRadius: 12,
                   padding: "0.7rem 1.15rem", color: textSafe(col, darkMode), fontWeight: 700,
                   fontSize: "1.02rem", cursor: "pointer", fontFamily: "inherit",
                   minHeight: 46, whiteSpace: "nowrap" }}>
          {live.length > 0 ? "Six questions instead \u2192"
            : rechecks.length > 0 ? "Six questions, one is a recheck \u2192"
            : "Six questions, on what has gone quiet \u2192"}
        </button>
      )}
      {/* The map had a button here and two more in the card directly above
          this one, which is how a third door ends up leading somewhere the
          reader can already reach without leaving the screen. It is gone from
          the open file. It stays in the empty state, where there is no file to
          open and the map is the only thing left to look at. */}
      {!live.length && (
        <button onClick={openSkills}
          style={{ background: "none", border: `1.5px solid ${col}77`, borderRadius: 12,
                   padding: "0.7rem 1.15rem", color: textSafe(col, darkMode), fontWeight: 700,
                   fontSize: "1.02rem", cursor: "pointer", fontFamily: "inherit",
                   minHeight: 46, whiteSpace: "nowrap" }}>
          {(rechecks.length || rustyCount) ? "Open the map \u2192" : "See how the map works \u2192"}
        </button>
      )}
    </div>
  )

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      style={{ position: "relative", overflow: "hidden",
               // A file that opens by saying the reader has been coasting
               // cannot be the palest thing on the page, and the old wash
               // had reached paper white by the time it was two thirds
               // across. It now holds colour the whole way, with the two
               // blurred lights below adding the depth a flat ramp has no
               // way to carry. Ruled paper was tried here and rejected: at
               // this width the lines read as grey banding over white, which
               // is the opposite of the problem being fixed.
               background: top
                 ? (darkMode
                     ? `linear-gradient(140deg, ${col}3c 0%, ${sand}24 48%, ${card} 100%)`
                     : `linear-gradient(140deg, ${col}30 0%, ${sand}1c 48%, ${card} 100%)`)
                 : card,
               border: `1.5px solid ${top ? `${col}55` : bdr}`,
               borderLeft: `${top ? 8 : 6}px solid ${col}`, borderRadius: 22,
               padding: top ? "clamp(1.3rem,3.4vw,1.9rem) clamp(1.3rem,3.4vw,1.9rem) clamp(1.4rem,3.4vw,1.8rem)"
                            : "1.3rem 1.4rem 1.35rem",
               marginBottom: "1.6rem",
               boxShadow: top && !darkMode ? `0 16px 44px ${col}1f` : "none" }}>

      <style>{`
        .bc-split { display:grid; grid-template-columns:1fr; gap:1.6rem; align-items:start; }
        @media (min-width:880px) { .bc-split { grid-template-columns:1fr 376px; gap:2.1rem; } }
        @media (min-width:1180px) { .bc-split { grid-template-columns:1fr 410px; } }
      `}</style>

      {top && (
        <>
          {/* Decorative, aria-hidden, and the same device the opening of
              this page uses behind the name. Two lights under the surface
              are what keep a large tinted panel from reading as one flat
              swatch of colour. */}
          <div aria-hidden="true" style={{ position: "absolute", top: -90, left: -70,
            width: 300, height: 300, borderRadius: "50%", background: col,
            opacity: darkMode ? 0.20 : 0.16, filter: "blur(78px)", pointerEvents: "none" }}/>
          <div aria-hidden="true" style={{ position: "absolute", bottom: -120, right: -80,
            width: 340, height: 340, borderRadius: "50%", background: sand,
            opacity: darkMode ? 0.16 : 0.13, filter: "blur(92px)", pointerEvents: "none" }}/>
        </>
      )}

      {top && star ? (
        // ── the open file ──────────────────────────────────────────────────
        // One column of stacked paragraphs is what this was, and a stack of
        // paragraphs has no object in it: nothing on the card was a THING,
        // so nothing could carry weight, colour or a number. It is two
        // columns now. The left one is the voice, which is all this page is
        // allowed to say before the reader walks through the door. The right
        // one is the file itself, drawn as a file: a tab, a saturated header
        // with the count in it, one ruled row per cause in the colour of the
        // part of mathematics it came out of, and the four facts underneath
        // as numbers rather than as a sentence with separators in it.
        <div className="bc-split">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.7rem",
                          flexWrap: "wrap", marginBottom: "0.85rem" }}>
              {/* Three identical dots said nothing. Edges of paper say how
                  thick the file is, and they grow with it. */}
              <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "flex-end",
                                                gap: 3, height: 16 }}>
                {[0, 1, 2, 3].map(k => (
                  <span key={k} style={{ width: 4, borderRadius: 2, background: col,
                    height: 6 + k * 3,
                    opacity: k < Math.min(4, live.length) ? 0.95 : 0.22 }} />
                ))}
              </span>
              {/* It used to say whose file this is. Naming the keeper turns the
                  card into somebody's remark about the reader, which is the one
                  reading it does not want: the sentences below are harder when
                  they are simply what the record says. Pi still reads the line
                  aloud and is still the hand behind all of this; he just stops
                  introducing himself first. */}
              <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.9rem",
                             fontWeight: 800, letterSpacing: "0.18em",
                             textTransform: "uppercase", color: textSafe(col, darkMode) }}>
                the file on you
              </span>
              <span aria-hidden="true" style={{ flex: 1, height: 1, minWidth: 14,
                background: `linear-gradient(90deg, ${col}55, ${col}00)` }}/>
            </div>

            {/* The label does the work the whole card was failing to do. A
                quoted sentence on its own is ambiguous: it could be a tip, a
                definition, a thing somebody said. Prefixed by what the reader
                DID with it, it needs no explaining at all, and everything
                underneath finally has something to refer to. */}
            {/* Set as a second line of small uppercase mono it read as a
                second eyebrow and floated free of the sentence under it. It is
                the same filled pill the belief cards put over the same kind of
                quote, which both binds it to the quote and says, without a
                word, that the thing below is one of those. */}
            <span style={{ display: "inline-block", background: col, color: "#fff",
                           fontFamily: "'DM Mono',monospace", fontSize: "0.73rem",
                           fontWeight: 800, letterSpacing: "0.14em",
                           textTransform: "uppercase", borderRadius: 999,
                           padding: "0.3rem 0.72rem", marginBottom: "0.7rem" }}>
              you answered as if this were true
            </span>

            <div style={{ fontFamily: "'Fraunces',serif",
                          fontSize: star.you.length > 104 ? "clamp(1.26rem,3.4vw,1.6rem)"
                                                          : "clamp(1.42rem,4vw,1.92rem)",
                          fontWeight: 700, color: ink, lineHeight: 1.19,
                          letterSpacing: "-0.018em", marginBottom: "0.9rem",
                          maxWidth: "34ch" }}>
              <span style={{ color: col }}>&ldquo;</span>{star.you}<span style={{ color: col }}>&rdquo;</span>
            </div>

            {/* Where it was caught, how often, and when. Three facts that turn
                the quote from a sentence into a record of something that
                happened. */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem",
                          marginBottom: "1.15rem" }}>
              {[starChapter && `${starChapter.icon || ""} ${starChapter.short}`.trim(),
                timesWord(starHits), agoWord(starDays)].filter(Boolean).map(t => (
                <span key={t} style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.82rem",
                  fontWeight: 700, color: textSafe(col, darkMode),
                  background: darkMode ? `${col}1e` : `${col}12`,
                  border: `1px solid ${col}3a`, borderRadius: 999,
                  padding: "0.26rem 0.62rem" }}>
                  {t}
                </span>
              ))}
            </div>

            {/* What the thing above actually is, said once, plainly. Without
                this sentence a reader who has never picked a wrong option has
                no way to know that the quote is their own reasoning rather
                than a rule the app is teaching. */}
            <div style={{ fontSize: "clamp(1rem,2.7vw,1.08rem)", color: ink2,
                          lineHeight: 1.64, marginBottom: "1.5rem", maxWidth: "50ch" }}>
              Every wrong option in Kaus is a named idea, so picking one records{" "}
              <b style={{ color: ink }}>what you were thinking</b> and not just that you were
              wrong. {live.length === 1 ? "This is the one that is open."
                : `${countWord(live.length)} are open.`}{" "}
              {hook.shape}
            </div>

            {actions}

            {/* "Open the file" and "Six questions instead" are both decent
                names and neither says what is behind it, so the reader had to
                click to find out what clicking did. Captions under each button
                were tried first and came out as two ragged mono columns of
                different widths. One line under the pair says what each leads
                to and, more usefully, how they differ: one is reading, one is
                answering. */}
            <div style={{ marginTop: "0.85rem", fontSize: "0.95rem", color: ink2,
                          opacity: 0.92, lineHeight: 1.55, maxWidth: "50ch" }}>
              The file takes each cause apart and gives it a retest that closes it. The six
              questions are a short run built from this same list.
            </div>
          </div>

          <Dossier live={live} hook={hook} col={col} heat={heat} ink={ink} ink2={ink2}
            bdr={bdr} card={card} sand={sand} darkMode={darkMode}
            starId={starRec ? starRec.id : null} onOpenRepair={onOpenRepair} />
        </div>
      ) : (
        <>
          {/* The heading tells the two empty states apart instead of
              restating the card's status, which printed the same sentence
              twice: once as a heading and again as the first clause of
              every branch below it, and read as a report on a file that
              does not exist yet. Each branch starts at the consequence. */}
          <div style={{ fontFamily: "'Fraunces',serif", fontSize: "clamp(1.3rem,4.4vw,1.55rem)",
                        fontWeight: 700, color: ink, letterSpacing: "-0.01em",
                        marginBottom: "0.7rem" }}>
            {rechecks.length > 0 ? "No open causes" : "Nothing has landed here yet"}
          </div>
          <div style={{ fontSize: "1.12rem", color: ink2, lineHeight: 1.7,
                        marginBottom: "1rem" }}>
            {/* "Nothing has landed here yet" is the wrong sentence for
                somebody who landed several and closed all of them, which is
                the opposite situation and a better one. The branches below
                tell the two apart. */}
            {rechecks.length === 0 && rustyCount > 0 ? (
              <>What has gone quiet is on the other side of the model:{" "}
                {rustyCount === 1 ? "a skill that" : `${rustyCount} skills that`}{" "}
                nothing has asked in a while, and a rating nobody tests is a rating that
                slowly stops being about you.</>
            ) : rechecks.length > 0 ? (
              <>{rechecks.length === 1
                ? "One thing you closed has been closed a while"
                : `${rechecks.length} things you closed have been closed a while`}, and a map
                that only ever closes things is the kind that quietly overclaims. Worth
                putting back on the table to see whether it stayed shut.</>
            ) : (
              <>Every wrong option in Kaus is a named mistake rather than a plausible-looking
                number, so picking one says what you were thinking and not just that you were
                wrong. That is the only way a cause lands here, and an empty card is the
                honest state rather than a compliment.</>
            )}
          </div>
        </>
      )}

      {!top && actions}
    </motion.div>
  )
}


// ── Dossier ──────────────────────────────────────────────────────────────────
// The file, drawn as a file. Everything in it is already known to the card
// above; what it adds is that the reader can SEE it: a tab, a saturated
// header with the count in it, one ruled row per cause, and the four numbers
// underneath. Each row wears the colour of the part of mathematics its cause
// came out of, which is the only honest way to colour a row here, since
// nothing on this panel is allowed to say what any cause actually claims.
function Dossier({ live, hook, col, heat, ink, ink2, bdr, card, sand, darkMode, starId,
                   onOpenRepair }) {
  const rows = live.slice(0, 5)
  const byChapter = new Map()
  for (const b of live) {
    const m = getMisconception(b.id)
    const ch = m && m.fix && m.fix.mod
    if (!ch) continue
    byChapter.set(ch, (byChapter.get(ch) || 0) + 1)
  }
  let dense = null
  for (const [ch, k] of byChapter) if (k > 1 && (!dense || k > dense.k)) dense = { ch, k }
  const denseName = dense && CHAPTERS[dense.ch] ? CHAPTERS[dense.ch].short : null

  const hits = live.reduce((a, b) => a + (b.hits || 1), 0)

  return (
    // minWidth 0, because a grid item is sized by its min-content and a row
    // whose sentence is set on one line has a min-content the width of the
    // whole sentence. Without this the panel quietly widened the column to
    // around 850px on a phone and took the paragraph beside it along.
    <div style={{ alignSelf: "start", minWidth: 0 }}>
      {/* the tab, which is the whole reason a file in a drawer can be found */}
      <div aria-hidden="true" style={{ width: 76, height: 15, marginLeft: 20,
        borderRadius: "9px 9px 0 0", background: col }}/>
      <div style={{ background: card, border: `1.5px solid ${col}44`, borderRadius: 15,
                    overflow: "hidden",
                    boxShadow: darkMode ? "none" : `0 12px 30px ${col}24` }}>

        <div style={{ background: col, color: "#fff", padding: "0.62rem 0.9rem",
                      display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.8rem", fontWeight: 800,
                         letterSpacing: "0.17em", textTransform: "uppercase", opacity: 0.9 }}>
            case file
          </span>
          <span style={{ fontFamily: "'Fraunces',serif", fontSize: "1.55rem", fontWeight: 700,
                         lineHeight: 1, marginLeft: "auto" }}>
            {live.length}
          </span>
          <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.76rem", opacity: 0.85 }}>
            {live.length === 1 ? "cause" : "causes"}
          </span>
        </div>

        {/* "CASE FILE / 3 causes" over a list of sentences told the reader
            nothing about what the list was or that it could be used. One line
            says both, which is cheaper than any amount of styling. */}
        <div style={{ padding: "0.5rem 0.9rem", background: darkMode ? `${col}16` : `${col}0e`,
                      borderBottom: `1px solid ${bdr}`, fontSize: "0.88rem",
                      color: ink2, lineHeight: 1.45 }}>
          {live.length === 1 ? "The idea still open" : "Every idea still open"}, in your own
          words. <b style={{ color: ink }}>Open any one</b> to see what it costs you and how
          to close it.
        </div>

        {/* A row used to print its chapter and nothing else, so a file with
            two causes in Quadratics showed two rows reading "Quadratics" and
            there was no way to tell them apart or to care which was which. A
            row now leads with the skill the cause attacks, which is the thing
            that differs, and carries its own age underneath, which is what
            made the four-box grid of dates below redundant.
            And it opens. The id was always there and the card was always one
            click from the room that takes a cause apart; the panel just was
            not wired to it, so an index of five causes was a picture of an
            index. */}
        {rows.map((b, k) => {
          const m = getMisconception(b.id)
          const ch = m && m.fix && m.fix.mod
          const chapter = CHAPTERS[ch] || null
          const chName = (chapter && chapter.short) || "a chapter"
          const c0 = (chapter && CAT_COLOR[chapter.cat]) || sand
          const h = Math.max(1, b.hits || 1)
          const hc = heat(h)
          const isStar = starId && b.id === starId
          const d = b.lastHit
            ? Math.floor((Date.now() - new Date(b.lastHit)) / 86400000) : 99
          const open = onOpenRepair ? () => onOpenRepair(b.id) : undefined
          return (
            <motion.button key={b.id} type="button" onClick={open} disabled={!open}
              initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.14 + k * 0.08 }}
              whileHover={open ? { backgroundColor: darkMode ? `${col}24` : `${col}14` } : undefined}
              style={{ display: "block", width: "100%", textAlign: "left",
                       font: "inherit", cursor: open ? "pointer" : "default",
                       padding: "0.6rem 0.78rem 0.62rem 0.66rem",
                       borderLeft: `4px solid ${c0}`, borderRight: "none", borderBottom: "none",
                       borderTop: k ? `1px solid ${bdr}` : "none",
                       background: isStar ? (darkMode ? `${col}1e` : `${col}12`) : "transparent" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "0.52rem" }}>
                <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.72rem",
                               fontWeight: 800, color: textSafe(c0, darkMode), opacity: 0.7,
                               flexShrink: 0 }}>
                  {String(k + 1).padStart(2, "0")}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  {/* The skill was tried here first and two rows came back
                      reading "Discriminant", because a skill is attacked by
                      more than one belief. A cause's own sentence is the only
                      field that is unique across the whole catalogue, so the
                      row leads with it, cut to one line. */}
                  {/* One line cut most causes mid-clause, which left a row
                      that could be told apart from its neighbour but still
                      not read. Two lines carry almost all of them whole, and
                      wrapping text has none of the min-width trouble that a
                      single nowrap line caused. */}
                  <span style={{ display: "-webkit-box", WebkitLineClamp: 2,
                                 WebkitBoxOrient: "vertical", overflow: "hidden",
                                 fontFamily: "'Fraunces',serif", fontSize: "0.97rem",
                                 fontWeight: 700, color: ink, lineHeight: 1.32 }}>
                    {(m && m.you) || skillLabel(m && m.skill)}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.32rem",
                                 marginTop: "0.1rem", fontFamily: "'DM Mono',monospace",
                                 fontSize: "0.74rem", color: ink2, opacity: 0.88,
                                 whiteSpace: "nowrap", overflow: "hidden" }}>
                    {chapter && chapter.icon && <span aria-hidden="true">{chapter.icon}</span>}
                    <span>{chName}</span>
                    <span aria-hidden="true" style={{ opacity: 0.5 }}>&middot;</span>
                    <span>{agoWord(d)}</span>
                    {/* On the top line this pill stole the width the line
                        under it needed and cut "today" in half on a phone.
                        Down here it has the slack the meta line always has. */}
                    {isStar && (
                      <span style={{ fontSize: "0.64rem", fontWeight: 800,
                        letterSpacing: "0.1em", textTransform: "uppercase", color: "#fff",
                        background: col, borderRadius: 999, flexShrink: 0,
                        padding: "0.1rem 0.4rem", marginLeft: "0.3rem" }}>
                        quoted
                      </span>
                    )}
                  </span>
                </span>
                {/* The three dashes and the count said the same thing twice.
                    One chip, coloured by how often, says it once. */}
                <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.8rem",
                               fontWeight: 800, color: textSafe(hc, darkMode), flexShrink: 0,
                               background: darkMode ? `${hc}26` : `${hc}16`,
                               border: `1px solid ${hc}44`, borderRadius: 7,
                               padding: "0.04rem 0.32rem" }}>
                  &times;{h}
                </span>
                {open && (
                  <span aria-hidden="true" style={{ flexShrink: 0, fontFamily: "'DM Mono',monospace",
                    fontWeight: 800, color: textSafe(col, darkMode), opacity: 0.75 }}>
                    &rarr;
                  </span>
                )}
              </span>
            </motion.button>
          )
        })}

        {live.length > rows.length && (
          <div style={{ borderTop: `1px solid ${bdr}`, padding: "0.5rem 0.8rem",
                        fontFamily: "'DM Mono',monospace", fontSize: "0.84rem",
                        fontWeight: 700, color: textSafe(col, darkMode) }}>
            +{live.length - rows.length} more in the file
          </div>
        )}

        {/* The heading on the left names the cluster whenever there is one to
            name, so printing it again here was the same sentence twice on one
            card. It stays for the files whose heading had something else to
            say. */}
        {denseName && !hook.denseSaid && (
          <div style={{ borderTop: `1px solid ${bdr}`, padding: "0.55rem 0.85rem",
                        background: darkMode ? `${col}14` : `${col}0c`,
                        fontSize: "0.92rem", color: ink2, lineHeight: 1.45 }}>
            {countWord(dense.k)} of them live in{" "}
            <b style={{ color: ink }}>{denseName}</b>.
          </div>
        )}

        {/* Two aggregates on one line. It was a two-by-two grid of four, and
            two of the four were dates that every row now carries itself. */}
        <div style={{ borderTop: `1px solid ${bdr}`, padding: "0.6rem 0.85rem",
                      display: "flex", alignItems: "baseline", gap: "0.45rem",
                      fontFamily: "'DM Mono',monospace", fontSize: "0.82rem",
                      color: ink2 }}>
          <b style={{ fontFamily: "'Fraunces',serif", fontSize: "1.05rem",
                      color: ink }}>{hits}</b>
          <span>{hits === 1 ? "time caught" : "times caught"}</span>
          <span aria-hidden="true" style={{ opacity: 0.45 }}>&middot;</span>
          <b style={{ fontFamily: "'Fraunces',serif", fontSize: "1.05rem",
                      color: ink }}>{byChapter.size || 1}</b>
          <span>{(byChapter.size || 1) === 1 ? "chapter" : "chapters"}</span>
        </div>
      </div>
    </div>
  )
}

// ── readTheShape ─────────────────────────────────────────────────────────────
// What the figure on the home page is saying, in two chapter names. A
// chapter's number is the mean of its skills weighted by how many answers
// each one rests on, so one lucky answer in a fresh skill cannot make a
// chapter look strong, and a chapter with fewer than four answers in total
// is not reported at all rather than reported with a shrug.
function readTheShape(skills, ids) {
  const byCh = new Map()
  for (const id of ids) {
    const ch = chapterOf(id)
    if (!ch) continue
    const s = skills[id]
    const a = s.attempts || 0
    if (!a) continue
    const e = byCh.get(ch) || { w: 0, sum: 0, answers: 0 }
    e.w += a; e.sum += (s.rating || 1000) * a; e.answers += a
    byCh.set(ch, e)
  }
  const rows = [...byCh.entries()]
    .filter(([, e]) => e.answers >= 4)
    .map(([ch, e]) => ({ ch, rating: Math.round(e.sum / e.w), answers: e.answers,
                         name: (CHAPTERS[ch] && CHAPTERS[ch].short) || `Chapter ${ch}` }))
    .sort((a, b) => b.rating - a.rating)
  return { best: rows[0] || null, worst: rows.length > 1 ? rows[rows.length - 1] : null }
}

function MindCard({ openSkills, ink, ink2, bdr, card, warm, sage, sand, darkMode }) {
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode)
  const sageT = textSafe(sage, darkMode)
  const skills = getAllSkills()
  const ids = Object.keys(skills)
  const overall = getOverallRating()
  const tier = tierForRating(overall)
  const tierT = textSafe(tier.color, darkMode)
  const attempts = ids.reduce((n, id) => n + (skills[id].attempts || 0), 0)
  const empty = ids.length === 0
  // Naming the single skill that is holding the rest back is the deficit
  // framing the skills page has stopped using, and for the same reason:
  // with 193 skill tags the lowest number is nearly always the one with a
  // single answer behind it. This card reports coverage and the
  // chapter-level readings instead, which is the honest headline and also
  // the one that makes somebody want to open it.
  const groups = groupByChapter(ids)
  const chapters = [...groups.keys()].filter(n => n > 0).length
  // The same three bands the chapter panel uses, so the card shows how much
  // of this is actually known rather than only how much exists. A single
  // answer moves a rating furthest while a skill has fewer than four behind
  // it, so under four a number is a coin toss, and eight is the point at
  // which the skills page will believe one.
  const band = { real: 0, half: 0, thin: 0 }
  ids.forEach(id => {
    const n = skills[id].attempts || 0
    if (n >= 8) band.real++; else if (n >= 4) band.half++; else band.thin++
  })
  const reach = [...groups.keys()].filter(n => n > 0)
    .reduce((a, n) => a + (CHAPTER_SIZE[n] || 0), 0)

  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ duration:0.55 }}
      style={{ position:"relative", overflow:"hidden", borderRadius:24,
               border:`1px solid ${bdr}`, marginBottom:"2.8rem", maxWidth:1020,
               background:darkMode ? `linear-gradient(120deg, ${warm}14, ${sage}0c)`
                                   : `linear-gradient(120deg, ${warm}0e, ${sage}08)` }}>
      <style>{`
        .dmind { display:grid; grid-template-columns:1fr; gap:0; align-items:center; }
        @media (min-width:780px) { .dmind { grid-template-columns:1fr 1.05fr; } }
      `}</style>
      <div className="dmind">
        <div style={{ padding:"1.7rem 1.7rem 1.5rem" }}>
          {/* This column is the reading rather than an explanation of how
              the figure works: where the reader is strongest, where
              thinnest, and how much of the map is still dark. Three
              paragraphs about the mechanic with no chapter ever named
              leaves the shape beside it as decoration, so the mechanic is
              one line. */}
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem",
                        letterSpacing:"0.13em", textTransform:"uppercase", color:sandT,
                        fontWeight:800, marginBottom:"0.85rem" }}>
            {empty ? "Nothing measured yet" : "Your analysis · redrawn on every answer"}
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.62rem,5.3vw,2.3rem)",
                        fontWeight:400, color:ink, lineHeight:1.14, letterSpacing:"-0.02em",
                        marginBottom:"0.9rem" }}>
            {empty ? <>Your mathematical mind<br/>
              <span style={{ color:warmT, fontStyle:"italic" }}>has no shape yet.</span></>
              : <>Your mathematical mind<br/>
                <span style={{ color:warmT, fontStyle:"italic" }}>
                  has a shape, and this is it.</span></>}
          </div>
          {empty ? (
            <div style={{ fontSize:"1.12rem", fontWeight:500, color:ink, lineHeight:1.7,
                          marginBottom:"1.2rem" }}>
              One rating per chapter, and one line across the whole of it that moves every
              time you answer anything. Right now{" "}
              <strong style={{ color:ink, fontWeight:700 }}>there is no line, because a line
              needs two answers</strong>, and that is what nothing looks like.
            </div>
          ) : (() => {
            const read = readTheShape(skills, ids)
            const untouched = Math.max(0, 22 - chapters)
            // `c` is the fill and `t` the same hue deepened for the words on
            // top of it: warm set as small uppercase on its own tint measures
            // under the contrast bar, and the row label is the smallest type
            // on the card.
            const ROWS = [
              read.best && { c: sage, t: sageT, k: "Strongest",
                v: read.best.name, n: read.best.rating,
                why: `${read.best.answers} answers behind it, which is what makes it the one worth calling strongest.` },
              read.worst && read.worst.ch !== read.best?.ch && { c: warm, t: warmT,
                k: "Thinnest of the measured",
                v: read.worst.name, n: read.worst.rating,
                why: `${read.best.rating - read.worst.rating} points below your strongest, on ${read.worst.answers} answers.` },
              untouched > 0 && { c: sand, t: sandT, k: "Never opened",
                v: `${untouched} chapter${untouched === 1 ? "" : "s"}`, n: null,
                why: "Nothing in them has been asked, so they have no rating at all rather than a low one." },
            ].filter(Boolean)
            return (
              <div style={{ marginBottom:"1.25rem" }}>
                <div style={{ fontSize:"1.16rem", color:ink2, lineHeight:1.65,
                              marginBottom:"1rem" }}>
                  {/* Two of the three rows below only exist when there is
                      something for them to say, so the sentence counts them
                      rather than promising three and showing two. */}
                  The line beside this is your overall rating, redrawn after every single
                  answer.{" "}
                  {ROWS.length === 1
                    ? "The reading under it is what it is made of."
                    : `These ${ROWS.length === 2 ? "two" : "three"} readings are what it is made of.`}
                </div>
                <div style={{ display:"grid", gap:"0.7rem" }}>
                  {ROWS.map(r => (
                    <div key={r.k} style={{ display:"flex", gap:"0.7rem", alignItems:"flex-start",
                                            padding:"0.8rem 1rem", borderRadius:14,
                                            background: darkMode
                                              ? `linear-gradient(135deg, ${r.c}26, ${card} 72%)`
                                              : `linear-gradient(135deg, ${r.c}1e, ${card} 72%)`,
                                            border:`1px solid ${r.c}33`,
                                            borderLeft:`5px solid ${r.c}` }}>
                      <div style={{ minWidth:0, flex:1 }}>
                        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.84rem",
                                      fontWeight:800, letterSpacing:"0.13em",
                                      textTransform:"uppercase", color:r.t }}>{r.k}</div>
                        <div style={{ display:"flex", alignItems:"baseline", gap:"0.5rem",
                                      flexWrap:"wrap", marginTop:"0.1rem" }}>
                          <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.34rem",
                                         fontWeight:800, color:ink }}>{r.v}</span>
                          {r.n != null && (
                            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.12rem",
                                           fontWeight:800, color:r.t }}>{r.n}</span>
                          )}
                        </div>
                        {/* The bar puts the number on the same fixed window
                            every row uses, which is what makes "strongest"
                            and "thinnest" visibly different rather than
                            only labelled. Without it the number is a figure
                            rather than a position. */}
                        {r.n != null && (
                          <div style={{ position:"relative", height:7, borderRadius:999,
                                        marginTop:"0.45rem",
                                        background: darkMode ? `${r.c}2e` : `${r.c}22` }}>
                            <motion.div initial={{ width:0 }}
                              animate={{ width:`${Math.max(4, Math.min(100,
                                ((r.n - 850) / (1600 - 850)) * 100))}%` }}
                              transition={{ duration:0.8, ease:"easeOut" }}
                              style={{ position:"absolute", left:0, top:0, bottom:0,
                                       borderRadius:999, background:r.c }} />
                          </div>
                        )}
                        <div style={{ fontSize:"1.08rem", color:ink2, lineHeight:1.52,
                                      marginTop:"0.45rem" }}>{r.why}</div>
                      </div>
                    </div>
                  ))}
                </div>
                {/* The three coverage bands as one honest line, rather than
                    a legend grid of small print under what it describes. */}
                <div style={{ fontSize:"1.08rem", color:ink2, lineHeight:1.62,
                              marginTop:"1rem" }}>
                  A rating is only as honest as the answers under it:{" "}
                  <b style={{ color:sage }}>{band.real}</b> of your skills are settled,{" "}
                  <b style={{ color:sand }}>{band.half}</b> are getting there and{" "}
                  <b style={{ color:warmT }}>{band.thin}</b> still rest on fewer than four answers.
                </div>
              </div>
            )
          })()}
          <motion.button whileHover={{ y:-2, scale:1.02 }} whileTap={{ scale:0.97 }}
            onClick={openSkills}
            style={{ background:warm, border:"none", borderRadius:14,
                     padding:"0.95rem 1.8rem", color:"#fff",
                     fontFamily:"'Fraunces',serif", fontSize:"1.15rem", fontWeight:800,
                     cursor:"pointer", boxShadow:`0 8px 22px ${warm}44` }}>
            {empty ? "See how it works →" : "Open the full analysis →"}
          </motion.button>
        </div>

        <motion.div whileHover={{ scale:1.02 }}
          transition={{ type:"spring", stiffness:260, damping:22 }}
          onClick={openSkills}
          style={{ padding:"0 1.4rem 1.6rem", cursor:"pointer" }}>
          {empty ? (
            <div style={{ textAlign:"center", padding:"1.5rem 0" }}>
              <div style={{ fontSize:"3rem", lineHeight:1 }}>🧠</div>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.8rem", color:ink2,
                            marginTop:"0.7rem" }}>nothing to draw yet</div>
            </div>
          ) : (
            <>
              {/* A chart of what has already been answered is a chart of
                  work already done. What belongs on a front page is
                  something that can be compared with itself a week later,
                  which is what MindProfile draws. */}
              {/* Not a wireframe polygon over the answered skills, and not
                  a ring of every skill tag: neither can show movement, and
                  movement is the only thing worth putting here. */}
              {/* MindProfile draws the overall rating replayed answer by
                  answer with the tier lines across it. A picture of how
                  much of the app exists is a fact about Kaus rather than
                  about the reader, and it cannot be compared with itself a
                  week later. This one changes shape when the reader trains,
                  and it keeps the change. */}
              {/* The two captions are the panel's own footer rather than
                  loose page text, so the figure and the two things it
                  cannot say are one object. */}
              <div style={{ borderRadius:20, border:`1.5px solid ${bdr}`,
                            overflow:"hidden",
                            background:darkMode ? "rgba(255,255,255,0.025)"
                                                : "rgba(255,255,255,0.62)",
                            boxShadow:darkMode ? "none" : "0 14px 34px rgba(26,24,20,0.08)" }}>
                <div style={{ padding:"1.1rem 1.15rem 0.9rem" }}>
                  <MindProfile dark={darkMode} compact />
                </div>
                <div style={{ display:"flex", justifyContent:"space-between",
                  alignItems:"center", gap:"0.6rem", flexWrap:"wrap",
                  padding:"0.75rem 1.15rem 0.8rem",
                  borderTop:`1px solid ${bdr}`,
                  background:darkMode ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.018)" }}>
                  <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem",
                    color:ink2, letterSpacing:"0.04em" }}>
                    reaching into <b style={{ color:ink }}>{chapters}</b> of 22 chapters
                  </span>
                  <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem",
                    color:ink2, letterSpacing:"0.04em" }}>
                    every answer moves this line
                  </span>
                </div>
              </div>
            </>
          )}
        </motion.div>
      </div>
    </motion.div>
  )
}

// ── the skills that have gone quiet ──────────────────────────────────────────
// "Lowest point on your shape" and "was better at this three weeks ago" are
// two different complaints, and only the second one is news. The rating
// engine already decays an unpractised skill toward a resting value and
// already keeps the best each skill ever reached, so the drop between the
// two is computable.
//
// The thresholds are deliberately conservative: four answers before the
// number is worth quoting at all, a fortnight of silence before silence
// means anything, and a drop big enough to be a real gap rather than
// rounding.
function rustySkills({ min = 4, minDrop = 25, minIdleDays = 14 } = {}) {
  const sk = getAllSkills()
  const now = Date.now()
  const out = []
  for (const id of Object.keys(sk)) {
    const s = sk[id]
    if ((s.attempts || 0) < min) continue
    const best = s.bestRating || s.rating
    const drop = best - s.rating
    if (drop < minDrop) continue
    // `lastPracticed` is an ISO STRING (useSkillRating writes
    // new Date().toISOString()), and subtracting it from a number gives
    // NaN. NaN fails every comparison, so an unparsed value would let every
    // skill straight through the fortnight-of-silence gate this function is
    // built around. The guard is written so that a date that cannot be read
    // excludes the skill rather than admitting it.
    const t = s.lastPracticed ? new Date(s.lastPracticed).getTime() : NaN
    const idle = Number.isFinite(t) ? (now - t) / 86400000 : null
    if (idle == null || !(idle >= minIdleDays)) continue
    out.push({ skillId: id, rating: Math.round(s.rating), best: Math.round(best),
               drop: Math.round(drop), idleDays: Math.round(idle) })
  }
  out.sort((a, b) => b.drop - a.drop)
  return out
}

// A skill is only worth naming as the weak one if there are enough answers
// behind its number to mean anything. With 193 skill tags the plain minimum
// is nearly always a skill answered once, and sending a reader to grind
// that is sending them to chase a coin toss. Four answers is the same floor
// the skills page uses before it ranks anything.
function weakestReal(min = 4) {
  const sk = getAllSkills()
  const ids = Object.keys(sk).filter(id => (sk[id].attempts || 0) >= min)
  if (!ids.length) return null
  const id = ids.reduce((a, b) => (sk[b].rating < sk[a].rating ? b : a))
  return { skillId: id, rating: sk[id].rating, attempts: sk[id].attempts || 0 }
}



// ── About the project ────────────────────────────────────────────────────────
// A short, honest note on why this exists. The copy below is deliberately
// first person throughout: this is the one place the app talks about
// itself, and naming "Kaus" in the third person here would read like a
// company. No mission-statement bravado, just the real reason. It sits
// immediately before the feedback ask, so the two read as one thought.
function AboutSection({ ink, ink2, bdr, card, warm, sage, darkMode }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const warmT = textSafe(warm, darkMode), sageT = textSafe(sage, darkMode)
  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ delay:0.1 }}
      style={{ position:"relative", overflow:"hidden",
               background:`linear-gradient(150deg, ${warm}10, ${card} 65%)`,
               border:`1px solid ${bdr}`, borderRadius:22, padding:"2.3rem 2.5rem",
               marginBottom:"1.6rem" }}>
      {/* Large translucent quote mark, purely decorative and aria-hidden.
          It gives this personal note some graphic weight instead of another
          block of paragraph text on the page. */}
      <div aria-hidden="true" style={{ position:"absolute", top:"-1.2rem", right:"1.6rem",
                    fontFamily:"'Fraunces',serif", fontSize:"7rem", lineHeight:1, fontWeight:700,
                    color:warmT, opacity:darkMode ? 0.1 : 0.07, userSelect:"none", pointerEvents:"none" }}>
        “
      </div>

      <div style={{ display:"flex", alignItems:"center", gap:"1rem", marginBottom:"1.4rem" }}>
        <div style={{ width:56, height:56, borderRadius:"50%", background:`${warm}1c`,
                      border:`1.5px solid ${warm}45`, display:"flex", alignItems:"center",
                      justifyContent:"center", fontSize:"1.6rem", flexShrink:0 }}>
          🧠
        </div>
        <div>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.86rem", letterSpacing:"0.18em",
                        textTransform:"uppercase", color:sageT, fontWeight:800, marginBottom:"0.25rem" }}>
            The idea behind it
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.85rem", color:ink, fontWeight:600,
                        lineHeight:1.15, letterSpacing:"-0.01em" }}>
            Why I built this
          </div>
        </div>
      </div>

      <p style={{ fontSize:"1.15rem", color:ink2, lineHeight:1.75, maxWidth:700, margin:"0 0 1.2rem" }}>
        I've loved math since I was a kid, not because it looks nice on a blackboard, but
        because of what it does to your head. When you're actually working through something,{" "}
        <strong style={{ color:ink, fontWeight:700 }}>your mind is so locked onto the reasoning
        that it can't wander anywhere else</strong>. It clears your head the way sport does,
        maybe more. It's one of the only places I've ever felt completely, fully present.
      </p>
      <p style={{ fontSize:"1.15rem", color:ink2, lineHeight:1.75, maxWidth:700, margin:"0 0 1.2rem" }}>
        School never taught it that way. It hands you formulas to memorize, aimed at nothing
        more than the exercises on that one topic and the test at the end of it, so nothing
        really sticks, because nothing was ever asked to mean anything. I got closer to the
        real thing through <strong style={{ color:warmT, fontWeight:700 }}>math olympiads</strong>,
        where math is in its purest, most alive form. And that's exactly where I hit a wall
        that genuinely frustrated me. I'd sit in front of a problem I could feel was beautiful,
        get close enough to almost taste it, and then fail anyway, not because I wasn't
        capable and not because I hadn't put in the hours, but because{" "}
        <strong style={{ color:ink, fontWeight:700 }}>no one had ever actually taught me how to
        think through a real proof, how to sit with not knowing</strong>. That was a specific,
        gutting kind of frustration, being stopped by something that had nothing to do with
        how much I cared. It took me a while to even say that out loud. Once I had, I knew I
        wanted to warn people before they got there, so they wouldn't have to go through what
        I went through.
      </p>
      <p style={{ fontSize:"1.15rem", color:ink2, lineHeight:1.75, maxWidth:700, margin:"0 0 1.2rem" }}>
        But that's not even the main reason I built this. More than anything, I want people to
        see math for what it actually is, not the hard, boring subject school makes it look
        like, but{" "}
        <strong style={{ color:warmT, fontWeight:700 }}>something fun, simple and clear once
        it's actually explained well</strong>, and above all useful, because it describes
        literally every phenomenon that happens in the universe. If you're in control of math,{" "}
        <strong style={{ color:ink, fontWeight:700 }}>you're in control of, and have mastery
        over, the laws that run the world</strong>. That's what I want this to give people
        first.
      </p>
      <p style={{ fontSize:"1.15rem", color:ink2, lineHeight:1.75, maxWidth:700, margin:0 }}>
        So I built this for that gap: <strong style={{ color:sageT, fontWeight:700 }}>22
        chapters</strong> across algebra, geometry, analysis and more, each one starting with
        you trying something and getting it wrong, before you're ever handed the name or the
        formula for what you just discovered, because that's the only way it ever really
        stuck for me, and I wish someone had built it for me back then. There's a coach who
        nudges instead of lectures, practice that adapts to whatever you're actually weak at,
        streaks and ranks that make showing up daily feel like training instead of homework,
        and Cross-Training sessions once you're ready to stop thinking in silos and mix
        chapters together. It's for anyone who wants to actually get better, not just survive
        the next test, and fix the fundamentals nobody stopped to build properly the first
        time, so the next person who falls in love with this the way I did doesn't have to
        hit the same wall to find that out.
      </p>
    </motion.div>
  )
}

// ── Feedback ──────────────────────────────────────────────────────────────────
// A low-pressure ask for honest feedback, last on the page on purpose,
// right after the "why this exists" note, so the two read as one thought.
// No backend of its own: it posts straight to FEEDBACK_ENDPOINT near the
// top of this file via a plain fetch (POST, FormData, and an Accept header
// of application/json so Formspree replies with JSON instead of redirecting
// the page). If that constant is ever emptied, the form still works and
// shows a clear "not connected yet" message instead of silently losing what
// somebody typed.
//
// REACTIONS is the no-typing path for anyone who agrees with the ask but
// does not feel like writing a sentence, split across a few honest
// sentiment levels rather than a single "like" button, which says nothing.
// Each one sends its own tagged message through the same endpoint as the
// textarea, so nothing needs a second backend.
const REACTIONS = [
  { emoji:"🌱", label:"Still rough, lots to improve" },
  { emoji:"🙂", label:"Good idea, could be better" },
  { emoji:"🤩", label:"Love it, genuinely impressed" },
]

function FeedbackCard({ ink, ink2, bdr, card, warm, sand, sage, darkMode }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode), sageT = textSafe(sage, darkMode)
  const [text, setText] = useState("")
  const [status, setStatus] = useState("idle") // idle | sending | sent | error | unconfigured
  const [focused, setFocused] = useState(false)
  const [pickedReaction, setPickedReaction] = useState(null)
  // One optional field, so a message can carry a sender. That is not the
  // same as requiring an account: leave it blank and the message stays
  // anonymous exactly as before. Only the written-feedback form has it,
  // because the quick reactions stay one-tap and anonymous on purpose.
  const [contactInfo, setContactInfo] = useState("")
  const [contactFocused, setContactFocused] = useState(false)
  // `reactionSent` only ever swaps out the reaction row itself for its own
  // small confirmation; the divider and the form below stay mounted and
  // usable either way, because a quick reaction and a written comment are
  // not mutually exclusive and tapping one should not swallow the textarea.
  // `textSent` is the one that closes the whole card, and only the text
  // form's own submission sets it.
  const [reactionSent, setReactionSent] = useState(false)
  const [textSent, setTextSent] = useState(false)

  // Returns true on a successful send, so each caller can decide what
  // success means for its own flow: close the card, or just confirm.
  // `contact` is optional and only ever passed by the text form, sent as an
  // "email" field when it looks like one, so that a reply can go straight
  // from the notification mail, and otherwise as "name", so it still shows
  // up clearly in the inbox without pretending to be an address it is not.
  async function sendMessage(message, contact) {
    if (!FEEDBACK_ENDPOINT) { setStatus("unconfigured"); return false }
    setStatus("sending")
    try {
      const fd = new FormData()
      const trimmedContact = (contact || "").trim()
      if (trimmedContact) {
        fd.append(/\S+@\S+\.\S+/.test(trimmedContact) ? "email" : "name", trimmedContact)
      }
      fd.append("message", message)
      const res = await fetch(FEEDBACK_ENDPOINT, { method:"POST", headers:{ Accept:"application/json" }, body:fd })
      if (res.ok) { setStatus("sent"); return true }
      setStatus("error"); return false
    } catch {
      setStatus("error"); return false
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!text.trim()) return
    const ok = await sendMessage(text, contactInfo)
    if (ok) {
      setText("")
      setContactInfo("")
      setPickedReaction(null)
      setReactionSent(false)
      setTextSent(true)
    }
  }

  async function handleReaction(r) {
    if (status === "sending") return
    const ok = await sendMessage(`Quick reaction: ${r.emoji} ${r.label}`)
    if (ok) {
      setPickedReaction(r)
      setReactionSent(true)
    }
  }

  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ delay:0.16 }}
      style={{ background:`linear-gradient(150deg, ${sand}12, ${card} 65%)`,
               border:`1px solid ${bdr}`, borderRadius:22, padding:"2.3rem 2.5rem",
               marginBottom:"3rem" }}>
      {/* The ask is not buried. A tiny eyebrow over a light title, followed
          by six lines of unbroken grey prose, is the last thing anyone
          reads at the bottom of a long page, so the title carries real
          weight and the request below it is set at full size in ink. */}
      <div style={{ display:"flex", alignItems:"center", gap:"1rem", marginBottom:"1.2rem" }}>
        <div style={{ width:60, height:60, borderRadius:18, background:`${sand}1c`,
                      border:`1.5px solid ${sand}55`, display:"flex", alignItems:"center",
                      justifyContent:"center", fontSize:"1.7rem", flexShrink:0, lineHeight:1 }}>
          💬
        </div>
        <div>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem", letterSpacing:"0.18em",
                        textTransform:"uppercase", color:sandT, fontWeight:800, marginBottom:"0.25rem" }}>
            Before you go
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"2.1rem", color:ink, fontWeight:700,
                        lineHeight:1.1, letterSpacing:"-0.015em" }}>
            Tell me the truth
          </div>
        </div>
      </div>

      {/* One block, one voice, unbroken. Everywhere else on this page a
          wall of prose is broken into zones, but here the prose IS the
          message, and cutting it into a pull-quote and a follow-up makes it
          read like copy that went through an editor rather than something
          somebody wrote. What carries it instead of dividers is the
          setting: a hanging quote mark, a wider measure, and generous line
          height. */}
      <div style={{ position:"relative", maxWidth:660, marginBottom:"1.5rem",
                    paddingLeft:"2.1rem" }}>
        <div aria-hidden="true" style={{ position:"absolute", left:0, top:"-0.85rem",
                      fontFamily:"'Fraunces',serif", fontSize:"3.6rem", lineHeight:1,
                      color:sandT, opacity:darkMode ? 0.28 : 0.22, userSelect:"none",
                      pointerEvents:"none" }}>
          “
        </div>
        <p style={{ margin:0, fontSize:"1.2rem", color:ink, lineHeight:1.8 }}>
          I'm one person building this in whatever time I can find: no design team, no QA, just me
          staring at the same screens for months, which means there may well be things in here that
          are confusing, clumsy or outright broken that I can no longer see for myself. If something
          felt off while you were using this, or you have any thought at all about it, I would be
          truly grateful if you took a moment to share it with me. I read every single message
          myself, and it genuinely shapes what I fix next.
        </p>
      </div>

      {textSent ? (
        <div style={{ display:"flex", alignItems:"center", gap:"0.7rem" }}>
          <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontSize:"1.05rem", color:sageT }}>
            Got it. Thank you, truly.
          </div>
        </div>
      ) : (
        <>
          {/* Tapping a reaction does not cost the chance to also write
              something: only this row swaps for its own small confirmation,
              and the divider and form below always stay. */}
          {reactionSent ? (
            <div style={{ display:"flex", alignItems:"center", gap:"0.7rem", marginBottom:"1.4rem" }}>
              <div style={{ fontSize:"1.6rem", lineHeight:1 }}>{pickedReaction?.emoji}</div>
              <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontSize:"1.05rem", color:sageT }}>
                Got it, and thank you for the two seconds.
              </div>
            </div>
          ) : (
            <>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", letterSpacing:"0.08em",
                            textTransform:"uppercase", color:ink, fontWeight:700,
                            marginBottom:"0.15rem" }}>
                No time to type?
              </div>
              <div style={{ fontSize:"1.05rem", color:ink2, lineHeight:1.5, marginBottom:"0.8rem" }}>
                Tap one. It sends straight to me, and it takes two seconds.
              </div>
              {/* Each reaction gets its own colour, so the row reads as a
                  scale from rough to great rather than as three identical
                  grey boxes. */}
              <div style={{ display:"flex", gap:"0.7rem", flexWrap:"wrap", marginBottom:"1.5rem" }}>
                {REACTIONS.map((r, ri) => {
                  const rc = [sage, sand, warm][ri] || sand
                  return (
                    <motion.button key={r.label} type="button" onClick={() => handleReaction(r)}
                      disabled={status === "sending"}
                      whileHover={{ y:-3, scale:1.02, boxShadow:`0 10px 24px ${rc}3d` }}
                      whileTap={{ scale:0.96 }}
                      style={{ flex:"1 1 160px", background:`${rc}10`, border:`1.5px solid ${rc}4d`,
                               borderRadius:16, padding:"1rem 0.9rem",
                               cursor: status === "sending" ? "default" : "pointer",
                               textAlign:"center", fontFamily:"inherit",
                               opacity: status === "sending" ? 0.6 : 1 }}>
                      <div style={{ fontSize:"1.85rem", lineHeight:1, marginBottom:"0.5rem" }}>{r.emoji}</div>
                      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.12rem", fontWeight:700,
                                    color:rc, lineHeight:1.3 }}>
                        {r.label}
                      </div>
                    </motion.button>
                  )
                })}
              </div>
            </>
          )}

          <div style={{ display:"flex", alignItems:"center", gap:"0.8rem", margin:"0 0 1.2rem" }}>
            <div style={{ flex:1, height:1, background:bdr }}/>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.88rem", letterSpacing:"0.08em",
                          textTransform:"uppercase", color:ink2 }}>
              or write it out
            </div>
            <div style={{ flex:1, height:1, background:bdr }}/>
          </div>

          <form onSubmit={handleSubmit}>
            <input type="text" value={contactInfo} onChange={e => setContactInfo(e.target.value)}
              onFocus={() => setContactFocused(true)} onBlur={() => setContactFocused(false)}
              placeholder="Your name or email (optional)"
              style={{ width:"100%", boxSizing:"border-box", fontFamily:"inherit", fontSize:"1.02rem",
                       color:ink, background:card, border:`1.5px solid ${contactFocused ? warm : bdr}`, borderRadius:12,
                       padding:"0.7rem 1rem", marginBottom:"0.7rem", outline:"none",
                       boxShadow: contactFocused ? `0 0 0 3px ${warm}1c` : "none", transition:"border-color 0.15s, box-shadow 0.15s" }}/>
            <textarea value={text} onChange={e => setText(e.target.value)}
              onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
              placeholder="What's working, what isn't, what you wish existed..."
              rows={4}
              style={{ width:"100%", boxSizing:"border-box", fontFamily:"inherit", fontSize:"1.15rem",
                       color:ink, background:card, border:`1.5px solid ${focused ? warm : bdr}`, borderRadius:14,
                       padding:"1rem 1.1rem", resize:"vertical", marginBottom:"1rem", outline:"none",
                       boxShadow: focused ? `0 0 0 3px ${warm}1c` : "none", transition:"border-color 0.15s, box-shadow 0.15s" }}/>
            <div style={{ display:"flex", alignItems:"center", gap:"1.1rem", flexWrap:"wrap" }}>
              <motion.button type="submit" whileHover={text.trim() ? { scale:1.03 } : {}}
                whileTap={text.trim() ? { scale:0.97 } : {}}
                disabled={!text.trim() || status === "sending"}
                style={{ background: text.trim() ? warm : bdr, border:"none", borderRadius:12,
                         padding:"0.85rem 1.9rem", color: text.trim() ? "#fff" : ink2, fontSize:"0.98rem",
                         fontWeight:700, cursor: text.trim() ? "pointer" : "not-allowed",
                         boxShadow: text.trim() ? `0 8px 22px ${warm}38` : "none" }}>
                {/* The reader does not know whose inbox this is, and the
                    paragraph above already says the message comes straight
                    through. A submit button only has to name the act. */}
                {status === "sending" ? "Sending..." : "Send it →"}
              </motion.button>
              {status === "unconfigured" && (
                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", color:ink2 }}>
                  Feedback form isn't connected yet: see FEEDBACK_ENDPOINT in Home.jsx.
                </div>
              )}
              {status === "error" && (
                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", color:warmT }}>
                  Something went wrong sending that. Try again in a bit.
                </div>
              )}
            </div>
          </form>
        </>
      )}
    </motion.div>
  )
}

// ── The Kaus headline ───────────────────────────────────────────
// Each sense of the entry is a panel tinted in its own colour and opened by
// a drawn badge: a cause running into a result, a pair of scales, and the
// mark itself. Three small pictures carry the index that three numerals
// would, so the entry does not read as a list however good the sentences
// are, and the eye gets something to land on before the reading starts.
//
// The two notes sit under the entry as a matched pair, each with a picture
// band on top and two lines beneath: the word losing its ending on warm
// ground, and the bow on a night one.
//
// The etymology is not a dictionary fact. Nobody is moved by being told
// which living language still carries the full word; everybody is moved by
// being told the sound has been in their mouth their whole life, which is
// true, because the k sits inside BECAUSE where nobody ever looks.
// The name, and only the name. What the word MEANS is a separate section far
// down the page: a reader who has just arrived has no reason to care about the
// etymology of a word they met four seconds ago, and a lexicon entry in front
// of the first screen answers "what does this name mean" before anything has
// answered "what is this". The name opens the page, the entry waits until the
// page has earned the question.
function KausName({ warm, sage, darkMode }) {
  const warmT = textSafe(warm, darkMode), sageT = textSafe(sage, darkMode)
  return (
    <motion.h1
      initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ duration:0.55, ease:[0.22,0.61,0.36,1] }}
      style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(3.6rem,13vw,6rem)",
               fontWeight:600, margin:"0 0 1.15rem", lineHeight:1,
               letterSpacing:"-0.03em", display:"flex", alignItems:"baseline",
               gap:"0.17em", flexWrap:"wrap" }}>
      <span style={{ color:sageT }}>Kaus</span>
      <KausMark color={warmT} size={0.44} draw style={{ transform:"translateY(-0.3em)" }} />
    </motion.h1>
  )
}

function KausLexicon({ ink, ink2, card, warm, sand, sage, darkMode }) {
  const SERIF = "'Fraunces',serif"
  const MONO  = "'DM Mono',monospace"
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode),
        sageT = textSafe(sage, darkMode)
  const SHEET = darkMode ? card : "#fdfbf6"

  const LABEL = { fontFamily:MONO, fontSize:"0.73rem", fontWeight:700,
                  letterSpacing:"0.15em", textTransform:"uppercase" }

  const rise = (d) => ({
    initial:{ opacity:0, y:16 }, animate:{ opacity:1, y:0 },
    transition:{ duration:0.55, delay:d, ease:[0.22,0.61,0.36,1] },
  })

  // ── the three badges ───────────────────────────────────
  // Two of these are not invented at all. ∵ is the sign mathematics uses
  // for BECAUSE and ∴ is the sign it uses for THEREFORE, and they are the
  // same three dots turned over, so the first sense and the third are
  // labelled by the two halves of one mark that already mean exactly what
  // those senses say. The middle one is a pair of scales, which is how a
  // Roman case was decided and the one symbol nobody has to be taught. The
  // third entry's gloss closes the loop out loud, so the pairing is a fact
  // the reader is given rather than one they have to spot. An invented
  // pictogram is a riddle, which is why there is none here.
  const GlyphScales = ({ c }) => (
    <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true">
      <path d="M12 5.4 V 19.4 M6.6 19.4 H 17.4 M4.2 8 H 19.8" stroke={c} strokeWidth="1.8"
            strokeLinecap="round" />
      <path d="M4.2 8 L 1.5 13.6 H 6.9 Z M19.8 8 L 17.1 13.6 H 22.5 Z" fill="none"
            stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="4.6" r="1.7" fill={c} />
    </svg>
  )

  // The senses are about the reader. Defining a Latin noun in the abstract,
  // the reason A THING happened or the case YOU WOULD build, does not reach
  // somebody who has neither a thing nor a case, only an answer they got
  // wrong. Sense one names what a kaus is in their own week, and does it by
  // contrast, which is the definition that sticks: not the mistake, the
  // rule under it. Sense two stops being a note on Roman procedure and
  // earns its place by saying why this app collects evidence at all.
  const SENSES = [
    { col:warmT, tint:warm,
      glyph:<KausMark color={warmT} size={1.3} style={{ transform:"rotate(180deg)" }} />,
      head:<>the reason behind what you did</>,
      gloss:<>not the mistake.{" "}
        <b style={{ color:ink, fontWeight:700 }}>the rule you were following when you made
        it.</b></>,
      ex:<>you did not slip twice. you had a kaus.</> },
    { col:sandT, tint:sand, glyph:<GlyphScales c={sandT} />,
      head:<>the trial that proves it</>,
      gloss:<>Rome used one word for both, and they were right:{" "}
        <b style={{ color:ink, fontWeight:700 }}>a reason nobody can prove is only an
        opinion.</b></>,
      ex:<>no kaus, no conviction.</> },
    { col:sageT, tint:sage, glyph:<KausMark color={sageT} size={1.3} />,
      head:<>therefore</>,
      gloss:<>the sign mathematics puts in front of the line that everything above has
        just proved. <b style={{ color:sageT, fontWeight:700 }}>Turn it over and it means{" "}
        <i style={{ fontStyle:"italic" }}>because</i>.</b> That is the badge on the first
        entry.</>,
      ex:<span style={{ display:"flex", alignItems:"center", gap:"0.45rem",
                        flexWrap:"wrap" }}>
            a kaus <KausMark color={sageT} size={1.05} /> an answer.
          </span> },
  ]

  return (
    <div style={{ position:"relative", textAlign:"left", marginBottom:"2.7rem",
                  width:"100%", minWidth:0 }}>

      {/* ── 2 · the entry ──────────────────────────────────── */}
      {/* A lexicon entry announces that a word is being defined; it does
          not announce WHICH word, to somebody who has just read that same
          word at 6rem and may not have joined the two. Three headings in
          one voice do it: what the name means, where it comes from, and the
          star. The card below then answers a question asked out loud. */}
      <motion.div {...rise(0.08)}
        style={{ fontFamily:SERIF, fontWeight:700, color:warmT, maxWidth:780,
                 fontSize:"clamp(1.34rem,4.2vw,1.56rem)", lineHeight:1.2,
                 letterSpacing:"-0.018em", marginBottom:"0.7rem" }}>
        What the name means
      </motion.div>

      <motion.div {...rise(0.14)}
        style={{ position:"relative", maxWidth:780, borderRadius:20, background:SHEET,
                 border:`1.5px solid ${warmT}33`, overflow:"hidden",
                 boxShadow: darkMode ? "none" : `0 14px 38px ${warm}12` }}>

        <div aria-hidden="true" style={{ height:4, display:"flex" }}>
          <span style={{ flex:1, background:warm }} />
          <span style={{ flex:1, background:sand }} />
          <span style={{ flex:1, background:sage }} />
        </div>

        <div style={{ padding:"1.25rem 1.3rem 1.35rem" }}>
          <div style={{ display:"flex", alignItems:"baseline", flexWrap:"wrap",
                        gap:"0.3rem 0.75rem", marginBottom:"1.1rem",
                        paddingLeft:"0.2rem" }}>
            <span style={{ fontFamily:SERIF, fontWeight:700, color:ink,
                           fontSize:"clamp(1.95rem,6vw,2.4rem)", lineHeight:1.05,
                           letterSpacing:"-0.025em" }}>
              kaus
            </span>
            <span style={{ fontFamily:MONO, fontSize:"clamp(0.95rem,2.9vw,1.04rem)",
                           color:warmT }}>|kaʊs|</span>
            <span style={{ fontFamily:SERIF, fontStyle:"italic", color:ink2,
                           fontSize:"clamp(1rem,3vw,1.1rem)" }}>noun</span>
          </div>

          <div style={{ display:"grid", gap:"0.8rem" }}>
            {SENSES.map((x, i) => (
              <div key={i}
                style={{ display:"flex", gap:"0.9rem", borderRadius:15,
                         padding:"0.95rem 1.05rem 1rem",
                         border:`1.5px solid ${x.col}2b`,
                         background: darkMode ? `${x.tint}14` : `${x.tint}0d` }}>
                <span style={{ flexShrink:0, width:44, height:44, borderRadius:13,
                               display:"grid", placeItems:"center",
                               border:`1.5px solid ${x.col}3d`,
                               background: darkMode ? `${x.tint}20` : `${x.tint}16` }}>
                  {x.glyph}
                </span>
                <div style={{ minWidth:0, flex:1 }}>
                  <div style={{ fontFamily:SERIF, fontWeight:700, color:ink,
                                letterSpacing:"-0.02em", lineHeight:1.2,
                                fontSize:"clamp(1.24rem,4vw,1.5rem)" }}>
                    {x.head}
                  </div>
                  <div style={{ fontSize:"clamp(0.99rem,3vw,1.06rem)", color:ink2,
                                lineHeight:1.5, marginTop:"0.2rem" }}>
                    {x.gloss}
                  </div>
                  <div style={{ fontFamily:SERIF, fontStyle:"italic", fontWeight:500,
                                color:x.col, lineHeight:1.4, marginTop:"0.45rem",
                                paddingTop:"0.45rem",
                                borderTop:`1px solid ${x.col}33`,
                                fontSize:"clamp(1.02rem,3.1vw,1.12rem)" }}>
                    {x.ex}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* ── 3 · the pair ───────────────────────────────────── */}
      <motion.div {...rise(0.24)}
        // minmax(min(290px, 100%), 1fr), not minmax(290px, 1fr). The second
        // form gives the grid a min-content width of two whole columns, and
        // because this block sits inside a flex item whose min-width is
        // auto, the column cannot shrink below 596px on a phone and the
        // card is cut off by an ancestor's overflow. Nothing shows up in
        // scrollWidth, which is why a probe does not catch it.
        style={{ maxWidth:780, width:"100%", minWidth:0, marginTop:"1rem",
                 display:"grid", gap:"1rem",
                 gridTemplateColumns:"repeat(auto-fit, minmax(min(290px, 100%), 1fr))" }}>

        {/* Card one: the etymology, on warm ground. */}
        <div style={{ borderRadius:18, overflow:"hidden", background:SHEET,
                      border:`1.5px solid ${warmT}2e`,
                      boxShadow: darkMode ? "none" : `0 10px 28px ${warm}0f` }}>
          <div style={{ height:96, display:"grid", placeItems:"center",
                        background: darkMode
                          ? `linear-gradient(140deg, ${warm}26, ${warm}12)`
                          : `linear-gradient(140deg, ${warm}1f, ${warm}0b)` }}>
            <div style={{ display:"flex", alignItems:"baseline", gap:"0.6rem",
                          fontFamily:SERIF, lineHeight:1,
                          fontSize:"clamp(1.75rem,5.4vw,2.15rem)" }}>
              <span style={{ color:ink2, fontWeight:500, opacity:0.6, fontStyle:"italic",
                             display:"flex", alignItems:"baseline" }}>
                caus
                <span style={{ position:"relative", display:"inline-block",
                               fontStyle:"normal" }}>
                  a
                  <span aria-hidden="true" style={{ position:"absolute", left:"-18%",
                    right:"-18%", top:"50%", height:3, borderRadius:2, background:warmT }} />
                </span>
              </span>
              <span aria-hidden="true" style={{ fontFamily:MONO, fontSize:"0.9rem",
                                                color:ink2, opacity:0.5 }}>&rarr;</span>
              <span style={{ color:ink, fontWeight:600, letterSpacing:"-0.02em" }}>
                <span style={{ color:warmT }}>K</span>aus
              </span>
            </div>
          </div>
          <div style={{ padding:"1rem 1.2rem 1.15rem" }}>
            <div style={{ fontFamily:SERIF, fontWeight:700, color:warmT,
                          fontSize:"clamp(1.2rem,3.8vw,1.38rem)", lineHeight:1.2,
                          letterSpacing:"-0.015em", marginBottom:"0.4rem" }}>
              Where it comes from
            </div>
            {/* The payoff is shown as well as said: "because" is set with
                its second half in the accent, so the reader can SEE the
                word hiding there as the sentence claims it is. */}
            <div style={{ fontSize:"clamp(1.02rem,3vw,1.1rem)", color:ink2,
                          lineHeight:1.52 }}>
              The <b style={{ color:ink, fontWeight:700 }}>‑a</b> was grammar, not word.
              Take it off and what is left is a sound you say out loud every day without
              hearing it, because it hides in the middle of{" "}
              <span style={{ fontFamily:SERIF, fontWeight:700, fontStyle:"italic",
                             fontSize:"1.1em", whiteSpace:"nowrap" }}>
                <span style={{ color:ink2, opacity:0.65 }}>be</span>
                <span style={{ color:warmT }}>cause</span>
              </span>.
            </div>
          </div>
        </div>

        {/* Card two: the star, on a night sky. */}
        <div style={{ borderRadius:18, overflow:"hidden", background:SHEET,
                      border:`1.5px solid ${sageT}2e`,
                      boxShadow: darkMode ? "none" : `0 10px 28px ${sage}0f` }}>
          <div style={{ height:96, position:"relative",
                        background:"linear-gradient(160deg,#1d2733,#121a24 72%,#0d131b)" }}>
            <svg viewBox="0 0 300 96" aria-hidden="true" preserveAspectRatio="xMidYMid slice"
                 style={{ position:"absolute", inset:0, width:"100%", height:"100%" }}>
              {/* Star charts join a constellation with straight segments
                  rather than a drawn curve: a curve sits under the three
                  halos and comes out as two unexplained diagonals. The
                  stars ARE the bow, so the line only has to connect them. */}
              <path d="M144 30 L 158 48 L 144 66" fill="none" stroke="#6fbb9c"
                    strokeOpacity="0.5" strokeWidth="1.4" strokeLinecap="round"
                    strokeLinejoin="round" />
              {[[144,30,3.1],[158,48,3.9],[144,66,2.9]].map(([cx,cy,r],i) => (
                <g key={i}>
                  <circle cx={cx} cy={cy} r={r * 3.4} fill="#e8833f" opacity="0.19" />
                  <circle cx={cx} cy={cy} r={r * 1.8} fill="#e8833f" opacity="0.26" />
                  <circle cx={cx} cy={cy} r={r} fill="#fbf6ee" />
                </g>
              ))}
              {[[48,30,1],[244,26,1.1],[256,68,0.9],[62,70,1],[212,50,0.8],[90,50,0.75],
                [186,74,0.7],[30,52,0.8]].map(([cx,cy,r],i) => (
                <circle key={`d${i}`} cx={cx} cy={cy} r={r} fill="#fbf6ee" opacity="0.4" />
              ))}
            </svg>
          </div>
          <div style={{ padding:"1rem 1.2rem 1.15rem" }}>
            <div style={{ fontFamily:SERIF, fontWeight:700, color:sageT,
                          fontSize:"clamp(1.2rem,3.8vw,1.38rem)", lineHeight:1.2,
                          letterSpacing:"-0.015em", marginBottom:"0.4rem" }}>
              It is also a star
            </div>
            <div style={{ fontSize:"clamp(1.02rem,3vw,1.1rem)", color:ink2,
                          lineHeight:1.52 }}>
              Three of them draw the archer’s bow in Sagittarius, and{" "}
              <b style={{ color:ink, fontWeight:700 }}>all three are named Kaus</b>.
              Three stars, three dots. Nobody arranged that.
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── 4 · the consequence ─────────────────────────────── */}
      <motion.div {...rise(0.34)}
        style={{ position:"relative", maxWidth:780, overflow:"hidden", marginTop:"1.4rem",
                 padding:"1.35rem 1.6rem 1.4rem 1.5rem",
                 borderRadius:"0 20px 20px 0", borderLeft:`4px solid ${sage}`,
                 background: darkMode
                   ? `linear-gradient(130deg, ${sage}1e, ${warm}12 55%, transparent)`
                   : `linear-gradient(130deg, ${sage}16, ${warm}0d 55%, transparent)` }}>
        <div style={{ display:"flex", gap:"0.85rem", alignItems:"flex-start" }}>
          <KausMark color={sageT} size={1.35} style={{ marginTop:"0.42rem" }} />
          <div style={{ fontFamily:SERIF, fontStyle:"italic", fontWeight:500, color:ink,
                        fontSize:"clamp(1.32rem,4.4vw,1.72rem)", lineHeight:1.38 }}>
            From here you stop asking{" "}
            <span style={{ color:warmT, fontWeight:700, fontStyle:"normal" }}>what you got
            wrong</span>. You start asking{" "}
            <span style={{ color:sageT, fontWeight:700, fontStyle:"normal" }}>what the kaus
            was</span>.
          </div>
        </div>
      </motion.div>
    </div>
  )
}

// The page ends on a quiet ownership line rather than a navigation block.
// There is nowhere else to go from the bottom of the landing page, so the
// only thing worth saying there is who the work belongs to. The mark is the
// same geometry as the one beside the name at the top, at the smallest size
// it still reads at, and the rule above it is a hairline so the line closes
// the page without competing with the feedback card it follows.
// ── Underline ────────────────────────────────────────────────────────────────
// One stroke, drawn under whatever it is placed inside. The path is deliberately
// uneven: a straight rule reads as a border and gets ignored, while a line with
// a hand in it reads as somebody having marked the page. Sized in em so it
// follows the type it underlines and never needs a second number when the
// heading is re-tuned, and aria-hidden because it says nothing a reader of the
// sentence does not already have.
function Underline({ color, dark }) {
  const reduce = typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  return (
    <svg aria-hidden="true" viewBox="0 0 200 12" preserveAspectRatio="none"
      style={{ position:"absolute", left:"-0.02em", right:"-0.02em", bottom:"-0.10em",
               width:"100%", height:"0.22em", overflow:"visible", pointerEvents:"none" }}>
      <motion.path d="M2 7.5 C 38 2.6, 74 10.4, 112 5.2 S 176 3.4, 198 6.6"
        fill="none" stroke={color} strokeWidth={4} strokeLinecap="round"
        opacity={dark ? 0.85 : 0.72}
        initial={reduce ? false : { pathLength:0 }}
        animate={reduce ? false : { pathLength:1 }}
        transition={{ duration:0.8, delay:0.5, ease:[0.22,0.61,0.36,1] }}/>
    </svg>
  )
}

function PageFooter({ ink2, bdr, warm, darkMode }) {
  const warmT = darkMode ? "#d4703a" : "#c8602a"
  return (
    <footer style={{ maxWidth: 1100, margin: "3.5rem auto 0", padding: "0 1.2rem 2.6rem",
                     display: "flex", flexDirection: "column", alignItems: "center",
                     gap: "0.85rem" }}>
      <div aria-hidden="true"
           style={{ width: "100%", maxWidth: 420, height: 1, background: bdr, opacity: 0.7 }} />
      <KausMark color={warmT} size={0.9} />
      <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.74rem",
                    letterSpacing: "0.06em", color: ink2, opacity: 0.8,
                    textAlign: "center", lineHeight: 1.6 }}>
        &copy; 2026 Simone Urciuoli. All rights reserved.
      </div>
    </footer>
  )
}

export default function Home({ darkMode, setDarkMode, profile, openModule, scrollToModule, openOnboarding, openSkills, onPutToWork, onOpenRepair }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const card = darkMode ? "#161410" : "#ffffff"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sand = darkMode ? "#b89848" : "#a8893e"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  // The same three colours, deepened only where they land on WORDS. Fills,
  // borders, chips and curves keep the values above untouched; measured
  // live, warm reads 4.0:1 and sand 3.3:1 as text, under the 4.5:1 bar.
  const warmT = textSafe(warm, darkMode)
  const sandT = textSafe(sand, darkMode)
  const sageT = textSafe(sage, darkMode)
  // Holds the greeting TEXT, not a boolean: chosen once when the button
  // is pressed, so the `message` prop handed to <Coach> never changes
  // underneath it.
  const [greeting, setGreeting] = useState(null)
  // Onboarding is offered rather than forced (see App.jsx). This local flag
  // lets "Not now" hide the invite immediately, without waiting for a
  // re-render triggered some other way once the dismissal is saved.
  const [onboardingPromptHidden, setOnboardingPromptHidden] = useState(false)

  // Cross-Training: a session that shuffles questions from WHICHEVER
  // chapters are picked (one, a whole discipline, several at once) rather
  // than always being scoped to a single chapter, the way an athlete mixes
  // drills across disciplines instead of only ever training one move.
  // `ctCats` holds the selected discipline names; starting a session pulls
  // every module in those disciplines via getQuestionsForModules
  // (Module.jsx), which also tags each question with its home module, so
  // results still land on the right chapter when the session ends.
  const [ctCats, setCtCats]       = useState([])
  const [ctSession, setCtSession] = useState(null)
  function toggleCtCat(cat) {
    setCtCats(cs => cs.includes(cat) ? cs.filter(c => c !== cat) : [...cs, cat])
  }
  function endCrossTraining() { setCtSession(null); setCtCats([]) }
  // The same machinery as Cross-Training, pointed at the belief queue
  // instead of at a set of chapters. It is the only session in the project
  // assembled from sentences rather than from topics.
  const [caseSession, setCaseSession] = useState(null)
  function startCase() {
    let ids = []
    // Rechecks are included in the SESSION and never in the card above it:
    // a belief closed three weeks ago is worth meeting again, and it is not
    // something currently believed, so printing it under that heading would
    // be a lie the card cannot recover from.
    try { ids = dueBeliefs({ includeRechecks: true }).map(b => b.id) } catch {}
    let rusty = []
    try { rusty = rustySkills().map(r => r.skillId) } catch {}
    if (!ids.length && !rusty.length) return
    const qs = getCaseQuestions(ids, { n: 6, skills: rusty })
    if (qs.length) setCaseSession(qs)
  }
  function startCrossTraining() {
    const modNs = MODULES.filter(m => ctCats.includes(m.cat)).map(m => m.n)
    const qs = getQuestionsForModules(modNs)
    if (qs.length) setCtSession(qs)
  }

  const prog = getProgress()
  const showOnboardingInvite = !prog.onboardingDone && !prog.onboardingPromptDismissed && !onboardingPromptHidden
  const visited   = MODULES.filter(m => getModuleStats(m.n).visited).length
  const completed = MODULES.filter(m => getModuleStats(m.n).learnCompleted).length
  const upNext = pickUpNext(MODULES)
  const upNextModN = upNext.kind !== "mastered" ? upNext.mod.n : null
  const goToChapters = () => document.getElementById("chapters")?.scrollIntoView({ behavior:"smooth" })
  const ctModCount = MODULES.filter(m => ctCats.includes(m.cat)).length

  // Pi's greeting is not a hardcoded string. getGreeting in Coach.jsx
  // separates the two questions (has Pi been met, versus has any training
  // happened) and keys the introduction off a persisted first-meeting flag
  // rather than off progress.
  //
  // The greeting is chosen exactly once, at the moment the button is
  // pressed, and held in state. Computed inline on every render it changes
  // on any re-render of Home (a hover, a streak animation, a resize),
  // because getPersonalizedLine picks at random, and <Coach> treats a new
  // `message` prop as a new thing to say, so it cuts itself off mid-sentence
  // and restarts.
  //
  // `piObservation` is what Pi has noticed, in order of how much it is
  // worth saying. Every branch is read off state this page already holds,
  // so none of it is a greeting dressed up as an observation.
  const piObservation = (() => {
    const sk = getAllSkills()
    const skIds = Object.keys(sk)
    const weak = skIds.length >= 3 ? weakestReal() : null
    if (skIds.length === 0 && visited === 0) {
      return <>Nothing opened yet, which is the right amount to have opened. Start with the
        chapter whose name annoys you the most: that reaction is information.</>
    }
    // Before the weakest skill, the nearest belief. A rating a few dozen
    // points below its best is a number moving about; a belief one clean
    // answer from closing is a thing that can actually be finished today,
    // and one that has caught the same person repeatedly is the most
    // expensive thing on the board. Neither of those is visible in a
    // rating, which is why this line would otherwise go straight to the
    // lowest point on the shape and say nothing about either.
    //
    // Nothing else in this field schedules at this level: every adaptive
    // engine picks the next TOPIC. This picks the next SENTENCE.
    let beliefs = []
    try { beliefs = getLiveBeliefs() } catch {}
    const nearlyDone = beliefs.find(b =>
      b.status === "fading" && b.progress && (b.progress.needs.more || 0) <= 1)
    const stubborn = beliefs.find(b => (b.hits || 0) >= 3)
    if (nearlyDone) {
      const m = getMisconception(nearlyDone.id)
      if (m) {
        return <>One thing on your map is a single clean answer from closing:{" "}
          <b style={{ color:ink }}>{m.you}</b> That is the cheapest thing on the board to
          finish today, and it has been open since{" "}
          {nearlyDone.hits === 1 ? "a single slip" : `${nearlyDone.hits} separate slips`}.</>
      }
    }
    if (stubborn) {
      const m = getMisconception(stubborn.id)
      if (m) {
        return <>The same idea has caught you <b style={{ color:ink }}>{stubborn.hits} times</b>:{" "}
          {m.you} I am not calling that a slip any more. If you think I have it wrong,
          the map will let you argue and settle it in one question.</>
      }
    }
    const rusty = (() => { try { return rustySkills() } catch { return [] } })()
    if (rusty.length) {
      const r = rusty[0]
      const when = r.idleDays < 21 ? `${r.idleDays} days`
        : r.idleDays < 60 ? `${Math.round(r.idleDays / 7)} weeks`
        : `${Math.round(r.idleDays / 30)} months`
      return <>You were better at <b style={{ color:ink }}>{skillLabel(r.skillId)}</b> than
        you are now: <b style={{ color:ink }}>{r.best}</b> at its best, {r.rating} today,
        and nothing has asked it in {when}. That gap is not something you lost, it is
        something nobody put in front of you.</>
    }
    if (weak) {
      return <>Of the points on your shape with enough answers to be believed, the lowest is{" "}
        <b style={{ color:ink }}>{skillLabel(weak.skillId)}</b>, on {weak.attempts} answers.
        I am not going to pretend the others matter more today.</>
    }
    if (visited > 0 && completed === 0) {
      return <>{visited} chapter{visited === 1 ? "" : "s"} opened, none finished. Not a
        criticism: finishing one is worth more than opening four, and you already know which
        one you would finish.</>
    }
    if ((prog?.streak || 0) >= 3) {
      return <>{prog.streak} days running. The streak is not the point, but it is the reason
        the numbers on this page have started meaning something.</>
    }
    return <>Not enough answers yet for me to tell you anything you did not already know.
      Give me a dozen and that changes.</>
  })()

  const buildGreeting = () => {
    let firstMeeting = true
    try { firstMeeting = !localStorage.getItem("delta.piMet") } catch {}
    try { localStorage.setItem("delta.piMet", "1") } catch {}
    const { rank, next, pct } = getRankProgress()
    return getGreeting({
      firstMeeting, completed, visited, streak: prog?.streak || 0,
      rankName: rank?.name, rankPct: pct, nextRankName: next?.name,
    })
  }

  // "Back to Modules" from inside a chapter (Module.jsx) returns to the
  // training ground scrolled to the category the chapter belongs to, rather
  // than dumping the reader back at the hero section to re-scroll past
  // everything above it. App.jsx keeps passing the last-open module number
  // even after leaving it, so this only fires on a genuine return from a
  // chapter and not on the first visit of a session, where scrollToModule
  // is null.
  useEffect(() => {
    // Everything else arrives at the top of this page. Measured: it did not.
    // The case runs past three thousand pixels, and when it handed over, the
    // window kept the scroll position it already had, so a first-time visitor
    // who pressed "Come in" at the foot of that page landed in the middle of
    // the training ground, below the one screen that says what this is. Any
    // mount with nowhere particular to go starts at the top.
    if (!scrollToModule) {
      try {
        window.scrollTo({ top: 0, behavior: "instant" })
        document.documentElement.scrollTo({ top: 0, behavior: "instant" })
      } catch { window.scrollTo(0, 0) }
      return
    }
    const mod = MODULES.find(m => m.n === scrollToModule)
    if (!mod) return
    const t = setTimeout(() => {
      document.getElementById(`cat-${mod.cat}`)?.scrollIntoView({ behavior:"smooth", block:"start" })
    }, 120)
    return () => clearTimeout(t)
  }, [])

  // Cross-Training takeover: the same page chrome (max width, padding) as
  // the rest of Home, with the shared PracticeSession in place of the
  // normal dashboard, exactly as Module.jsx does for a single chapter's
  // practice. It touches none of App.jsx's routing, being local state
  // inside Home, which is the simplest way to add a second kind of session
  // without a new top-level screen. The way out of a run is the one solid
  // button on the screen before the options appear, because a 1px grey
  // outline on cream is the styling this project uses for things meant to
  // be ignored.
  if (caseSession) {
    return (
      <div style={{ maxWidth:1180, margin:"0 auto", padding:"2rem 2rem 6rem" }}>
        <BackPill onClick={() => setCaseSession(null)}
          style={{ marginBottom:"1.8rem" }} hue={warm} dark={darkMode}>
          Back to training ground
        </BackPill>
        <PracticeSession questions={caseSession} dark={darkMode}
          onDone={() => setCaseSession(null)} doneLabel="Back to training ground"/>
      </div>
    )
  }

  if (ctSession) {
    return (
      <div style={{ maxWidth:1180, margin:"0 auto", padding:"2rem 2rem 6rem" }}>
        <BackPill onClick={endCrossTraining}
          style={{ marginBottom:"1.8rem" }} hue={warm} dark={darkMode}>
          Back to training ground
        </BackPill>
        <PracticeSession questions={ctSession} dark={darkMode}
          onDone={endCrossTraining} doneLabel="Back to training ground"/>
      </div>
    )
  }

  return (
    <div style={{ maxWidth:1180, margin:"0 auto", padding:"2rem 2rem 6rem" }}>

      {/* Top bar: the streak, and nothing else. */}
      <div style={{ display:"flex", justifyContent:"flex-end", alignItems:"center", marginBottom:"2rem" }}>
        <div style={{ display:"flex", gap:"1rem", alignItems:"center" }}>
          {prog.streak > 0 && (
            <motion.div
              animate={prog.streak >= 3 ? { scale:[1,1.08,1] } : {}}
              transition={{ duration:1.6, repeat:Infinity, ease:"easeInOut" }}
              style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", color:sandT,
                       fontWeight:700 }}>
              🔥 {prog.streak} day streak
            </motion.div>
          )}
          {/* No rating in this corner. The overall rating appears exactly
              once on this page, in the middle of the shape it is the
              average of, and a printing here would carry no scale and no
              context. */}
        </div>
      </div>

      {/* Hero: text on the left, a compact training card on the right, so
          the training-as-sport idea shows up in the STRUCTURE of the very
          first screen and not only in the paragraph copy, and there is
          something to look at besides scrolling through text. */}
      <div style={{ position:"relative", overflow:"hidden", marginBottom:"2.8rem" }}>
        {/* Soft glow blobs, decorative and aria-hidden, the same device
            other cards on this page use. The name mounts straight
            inside this relative container and shares this exact background,
            so it has no card of its own. */}
        <div aria-hidden="true" style={{
          position:"absolute", top:-140, left:-120, width:420, height:420, borderRadius:"50%",
          background:warm, opacity:darkMode?0.16:0.10, filter:"blur(90px)", pointerEvents:"none" }}/>
        <div aria-hidden="true" style={{
          position:"absolute", top:-60, right:-160, width:380, height:380, borderRadius:"50%",
          background:sage, opacity:darkMode?0.14:0.08, filter:"blur(100px)", pointerEvents:"none" }}/>

        <div style={{ position:"relative", display:"flex", gap:"2.6rem", flexWrap:"wrap",
                      alignItems:"flex-start" }}>
          <motion.div initial={{ opacity:0, y:24 }} animate={{ opacity:1, y:0 }}
                      transition={{ duration:0.5 }} style={{ flex:"2 1 480px", maxWidth:680 }}>
            {/* The name is the literal opening line of this column, left
                aligned with everything under it, rather than a centred
                banner sitting above both columns. */}
            <KausName warm={warm} sage={sage} darkMode={darkMode}/>

            {/* The promise, directly under the name, before anything else is
                claimed. It is built as a contrast, so it is set as one: the
                first half is what every other app already does and sits in
                the quieter ink, the second half is the only sentence here
                that nothing else says and carries the colour. The same
                device labels the two halves of the line on the share image,
                so a reader arriving from a pasted link meets the shape
                twice. Set below the display heading that follows it, since
                two statements competing at the same size is neither. */}
            {/* The line stood on bare paper, which is the one place on this
                page where nothing is behind anything: every other statement
                here sits on a card, a tint or a rule. So it gets the lightest
                possible one. The wash runs warm to sage across it because the
                sentence itself runs warm to sage, and the rule down the left
                edge carries the same two in the same order, which is the
                whole shape of the claim drawn once more at one pixel wide. */}
            <motion.div
              initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }}
              transition={{ duration:0.55, delay:0.12, ease:[0.22,0.61,0.36,1] }}
              style={{ position:"relative", overflow:"hidden", maxWidth:620,
                       borderRadius:18, border:`1px solid ${warm}2e`,
                       background: darkMode
                         ? `linear-gradient(118deg, ${warm}22, ${sand}12 46%, ${sage}16)`
                         : `linear-gradient(118deg, ${warm}1a, ${sand}0c 46%, ${sage}12)`,
                       padding:"1.05rem 1.3rem 1.1rem 1.5rem",
                       margin:"0 0 1.6rem" }}>
              <span aria-hidden="true" style={{ position:"absolute", left:0, top:0, bottom:0,
                       width:4, background:`linear-gradient(180deg, ${warm}, ${sage})` }}/>
              <p style={{ fontFamily:"'Fraunces',serif", fontWeight:500,
                          fontSize:"clamp(1.24rem,3.8vw,1.58rem)", lineHeight:1.42,
                          letterSpacing:"-0.012em", color:ink2, margin:0 }}>
                Most math apps tell you{" "}
                <span style={{ color:warmT, fontWeight:700 }}>what you got wrong</span>.
                <br/>
                <span style={{ color:ink }}>This one tells you{" "}
                  <span style={{ color:sageT, fontWeight:700 }}>what in your reasoning
                  made that answer look right</span>.</span>
              </p>
            </motion.div>

            {/* Nothing leads this eyebrow: an accent rule in front of it
                reads worse than the line on its own. */}
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.82rem", letterSpacing:"0.2em",
                          textTransform:"uppercase", color:sandT, marginBottom:"0.9rem" }}>
              22 chapters · train your mind
            </div>
            {/* A display serif at this size needs negative tracking, which
                the wordmark above and every section title on this page
                already carry. clamp keeps the desktop setting identical and
                lets it down gracefully: a fixed 3.3rem overflows its own
                column on a phone and clips "Every mathematician". */}
            {/* h2, not h1. Two h1 elements on one page make a screen reader
                announce two page titles and read as a flat outline to
                anything that parses the document. The name is the title;
                this is the first section under it. Nothing visual changes,
                because the type is set inline here and not by the tag. */}
            <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(2.15rem,8.2vw,3.3rem)",
                         fontWeight:400, letterSpacing:"-0.02em",
                         color:ink, lineHeight:1.05, margin:"0 0 1.3rem" }}>
              Every mathematician<br/>
              {/* The claim is the one sentence on this page a reader is meant
                  to disagree with before they are convinced, and a flat
                  italic asks for no reaction at all. The stroke under it is
                  drawn rather than typeset, the way somebody marks the line
                  they mean in a book, and it is drawn ON MOUNT so the page
                  arrives doing something instead of having already finished. */}
              <span style={{ position:"relative", display:"inline-block",
                             color:warmT, fontStyle:"italic" }}>
                is an athlete.
                <Underline color={warm} dark={darkMode}/>
              </span>
            </h2>
            <motion.p initial={{ opacity:0, y:12, x:-8 }} animate={{ opacity:1, y:0, x:0 }}
              transition={{ duration:0.5, delay:0.45, ease:"easeOut" }}
              style={{ fontSize:"1.22rem", fontWeight:500, color:ink, lineHeight:1.7, marginBottom:"0.9rem" }}>
              Football players train every day: sprints, technique, tactics.
              Tennis players hit a thousand forehands before they ever play a point that counts.{" "}
              <strong style={{ color:ink, fontWeight:700 }}>Mathematicians are no different.</strong>
            </motion.p>

            {/* Treated as a pull-quote: the slight rotation and offset
                border break the paragraph rhythm on purpose, so this is the
                sentence the eye actually stops on. */}
            <motion.div initial={{ opacity:0, y:14, x:10, rotate:-1.1 }}
              animate={{ opacity:1, y:0, x:0, rotate:-0.6 }}
              whileHover={{ scale:1.015, rotate:0 }}
              transition={{ duration:0.55, delay:0.62, ease:"easeOut" }}
              // The rail and the tint a step stronger and the type a step
              // larger, so the explanation carries a little more weight.
              // Same block, same place, same words.
              style={{ borderLeft:`4px solid ${warm}`, paddingLeft:"1.2rem", margin:"1.1rem 0 1.1rem -0.15rem",
                       background:darkMode ? "rgba(200,96,42,0.10)" : "rgba(200,96,42,0.07)",
                       borderRadius:"0 10px 10px 0", padding:"0.9rem 1.15rem 0.9rem 1.2rem", cursor:"default" }}>
              <p style={{ fontSize:"1.32rem", fontWeight:500, color:ink, lineHeight:1.62, margin:0 }}>
                Somewhere along the way, mathematics stopped being explained and started being
                issued: a formula to memorize, and directly beneath it the exercise built so that
                formula drops straight in. You can fill a whole page that way and still not know
                where the formula came from, or when it stops working.
                No wonder it sounds abstract, distant, technical.{" "}
                <em style={{ fontStyle:"italic", fontWeight:700 }}>It isn't.</em>{" "}
                It's <strong style={{ color:warmT, fontWeight:700 }}>
                  the language the universe actually speaks
                </strong>: the same logic behind a bridge that holds, a planet's orbit, the
                interest compounding in your bank account. Learn to read it, and the world
                stops being a black box.
              </p>
            </motion.div>

            <motion.p initial={{ opacity:0, y:12, x:8 }} animate={{ opacity:1, y:0, x:0 }}
              transition={{ duration:0.5, delay:0.78, ease:"easeOut" }}
              style={{ fontSize:"1.22rem", fontWeight:500, color:ink, lineHeight:1.7,
                       marginBottom:"0.9rem", marginLeft:"0.9rem" }}>
              Nobody ever got stronger watching someone else lift. It takes drills, repetition,
              and the part school always skips:{" "}
              <strong style={{ color:ink, fontWeight:700 }}>
                real matches, where you don't know the answer before you start.
              </strong>
            </motion.p>
            <motion.p initial={{ opacity:0, y:12, x:-8 }} animate={{ opacity:1, y:0, x:0 }}
              transition={{ duration:0.5, delay:0.92, ease:"easeOut" }}
              style={{ fontSize:"1.22rem", fontWeight:500, color:ink, lineHeight:1.7, margin:0 }}>
              So that is what <strong style={{ color:warmT, fontWeight:700 }}>Kaus</strong> is.
              Every chapter opens with <strong style={{ color:ink, fontWeight:700 }}>Learn</strong>, where you
              work the idea out yourself before anyone hands you the formula, then{" "}
              <strong style={{ color:sageT, fontWeight:700 }}>Practice</strong>, where every answer moves your
              rating. Wrong options are named mistakes, not plausible-looking numbers, so a miss tells Kaus{" "}
              <strong style={{ color:ink, fontWeight:700 }}>what you were thinking</strong>, not just that you
              were wrong. When something is actually wrong, six questions go straight at it: the causes
              still open, and the skills nothing has asked in a while. And when you want the real thing,{" "}
              <strong style={{ color:ink, fontWeight:700 }}>Cross-Training</strong> shuffles all 22 chapters
              together and tells you nothing about which one you are in.
            </motion.p>

          </motion.div>

          {/* The running brain sits above the stats card in this column. It
              is the one thing on this page that states the whole thesis
              without a sentence, and here it lands level with "Every
              mathematician is an athlete", so the claim and the picture of
              the claim are read together. It stays inside the column rather
              than becoming a full-width band, because lifting it out leaves
              a hole beside the text column. */}
          <div style={{ flex:"1 1 300px", display:"flex", flexDirection:"column", gap:"1.2rem", alignItems:"center" }}>
            <HurdleTrack ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sage={sage} sand={sand} darkMode={darkMode}/>
            <TrainingSnapshot ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sand={sand} darkMode={darkMode}
              onStartTraining={goToChapters}
              showOnboardingInvite={showOnboardingInvite}
              onAcceptOnboarding={openOnboarding}
              onDismissOnboarding={() => { dismissOnboardingPrompt(); setOnboardingPromptHidden(true) }}/>
          </div>
        </div>
      </div>

      {/* Coach intro in its own full-width strip rather than in the cramped
          hero column. Pi stays quiet until greeted: the button on the right
          triggers the message, so meeting Pi is an actual interaction
          instead of a paragraph of text that was already there. */}
      <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
        transition={{ delay:1.05, duration:0.55 }} style={{ marginBottom:"2.8rem" }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.78rem", letterSpacing:"0.2em",
                      textTransform:"uppercase", color:sandT, marginBottom:"1rem", fontWeight:700 }}>
          Your coach
        </div>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:"1.7rem",
                      flexWrap:"wrap",
                      background:darkMode ? `linear-gradient(120deg, ${warm}16, ${sage}0e)`
                                          : `linear-gradient(120deg, ${warm}0f, ${sage}09)`,
                      border:`1px solid ${bdr}`, borderRadius:24, padding:"1.7rem 2rem" }}>
          <div style={{ flex:"1 1 260px" }}>
            {greeting ? (
              // Mounted fresh only now, with a real message from the very
              // first render. Coach auto-narrates whatever it is first
              // given, so mounting it earlier with an empty message lets it
              // fire one of its own random quips and then the real greeting
              // on top: two utterances back to back read as rushed. One
              // clean mount, one message.
              <Coach mood="idle" dark={darkMode} size={92}
                message={greeting}/>
            ) : (
              /* Pi opens with whatever is actually true of this reader right
                 now, in writing. A card about a companion that says nothing
                 until a button is pressed is the deadest thing on the page,
                 and the point of having a companion is that something has
                 already been noticed. The button is still there and still
                 makes Pi speak, but nothing here is ever silent. */
              <div style={{ display:"flex", alignItems:"center", gap:"1rem" }}>
                <div style={{ width:64, height:64, borderRadius:"50%", background:`${warm}1c`,
                              border:`2px solid ${warm}50`, display:"flex", alignItems:"center",
                              justifyContent:"center", fontSize:"1.8rem", color:warmT, fontWeight:700,
                              fontFamily:"Georgia,serif", flexShrink:0 }}>
                  π
                </div>
                <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontSize:"1.16rem",
                              color:ink2, lineHeight:1.55, maxWidth:470 }}>
                  {piObservation}
                </div>
              </div>
            )}
          </div>
          {!greeting && (
            <motion.button onClick={() => setGreeting(buildGreeting())}
              whileHover={{ scale:1.04 }} whileTap={{ scale:0.97 }}
              style={{ flexShrink:0, background:`linear-gradient(120deg, ${warm}, ${sand})`,
                       color:"#fff9f2", border:"none", borderRadius:999, padding:"0.85rem 1.5rem",
                       fontFamily:"'Fraunces',serif", fontSize:"1rem", fontWeight:600, cursor:"pointer",
                       boxShadow:`0 8px 22px ${warm}40`, whiteSpace:"nowrap" }}>
              👋 Greet Coach Pi
            </motion.button>
          )}
        </div>
      </motion.div>

      {/* The three systems behind every chapter. */}
      <HowItWorks darkMode={darkMode} ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sand={sand}/>

      {/* Stats: full-width tiles with an icon each, rather than a narrow
          fit-content strip of bare numbers, so this reads as a proper
          dashboard section instead of a leftover row. */}
      {/* The overall rating is not a tile here. The mind card above already
          puts that number in the middle of the shape it is the average of,
          so printing it again two hundred pixels below makes one
          measurement look like two. This strip keeps only the job the card
          does not do, which is the chapters. */}
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", letterSpacing:"0.18em",
                    textTransform:"uppercase", color:sandT, marginBottom:"0.55rem", fontWeight:800 }}>
        Your way through the chapters
      </div>
      {/* This line reads the three numbers underneath it and says what they
          mean. A line that says the same thing whatever they are leaves a
          fresh account with a heading, a sentence and two zeroes, and
          nothing tying them together. */}
      <div style={{ fontSize:"1.18rem", color:ink2, marginBottom:"1.1rem", maxWidth:720, lineHeight:1.65 }}>
        {visited === 0
          ? <>You have not been inside any of the <strong style={{ color:ink }}>22</strong> yet.
            Nothing here needs you to start at chapter one.</>
          : completed === 0
            ? <><strong style={{ color:ink }}>{visited}</strong> opened, none finished. The
              distance between those two numbers is the only one on this page worth closing.</>
            : <><strong style={{ color:ink }}>{visited}</strong> of the{" "}
              <strong style={{ color:ink }}>22</strong> opened,{" "}
              <strong style={{ color:ink }}>{completed}</strong> seen all the way through.</>}
      </div>
      {/* Each tile says what its number MEANS underneath it. Bare counts
          side by side leave the reader to work out why they are being
          shown, and "opened" and "finished" are easy to read as the same
          fact twice. */}
      <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
                  transition={{ delay:0.2 }}
                  style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",
                           gap:"0.9rem", marginBottom:"2.8rem" }}>
        {/* The sub-line under each number says something the number on its
            own does not, rather than restating the label, and the two that
            can be zero say something different when they are. */}
        {[
          { v: MODULES.length, l:"Chapters in all",   c:ink,  icon:"📖",
            sub:"six disciplines, and not in difficulty order" },
          { v: visited,        l:"Chapters opened",   c:sage, icon:"👣",
            sub: visited === 0 ? "none of them, yet"
              : `${MODULES.length - visited} you have never looked at` },
          { v: completed,      l:"Chapters finished", c:warm, icon:"✅",
            sub: completed === 0 ? "opening is easy, this is the one that counts"
              : completed === 1 ? "one all the way through"
              : "seen all the way through" },
        ].map(({ v, l, c, icon, sub }) => (
          <div key={l} style={{ background:`linear-gradient(160deg, ${c}14, ${card} 60%)`,
                                border:`1.5px solid ${c}3d`, borderRadius:16,
                                padding:"1.05rem 1.2rem 1.15rem" }}>
            <div style={{ display:"flex", alignItems:"center", gap:"0.7rem" }}>
              <span style={{ width:34, height:34, flexShrink:0, borderRadius:11,
                             background:`${c}1f`, border:`1px solid ${c}45`,
                             display:"flex", alignItems:"center", justifyContent:"center",
                             fontSize:"1.05rem", lineHeight:1 }}>{icon}</span>
              <div style={{ fontFamily:"'Fraunces',serif", fontSize:"2.15rem", fontWeight:800,
                            color:c, lineHeight:1 }}>{v}</div>
            </div>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.86rem", letterSpacing:"0.08em",
                          textTransform:"uppercase", color:ink, fontWeight:700, marginTop:"0.6rem",
                          lineHeight:1.3 }}>{l}</div>
            <div style={{ fontSize:"0.95rem", color:ink2, lineHeight:1.4, marginTop:"0.2rem" }}>
              {sub}
            </div>
          </div>
        ))}
      </motion.div>

      {/* The reader's own shape, live. */}
      {/* The thing itself rather than an explanation of it: the shape,
          live, drawn by the same component the skills page uses, with the
          thinnest measured chapter named underneath and one way in. Nothing
          on this card is a number anybody has to be told how to read, so
          there is no scoreboard, no tier ladder and no explainer panel. */}
      <MindCard openSkills={openSkills} ink={ink} ink2={ink2} bdr={bdr} card={card}
        warm={warm} sage={sage} sand={sand} darkMode={darkMode}/>

      {/* The shape above says how far each chapter has come. This says the
          one thing a shape cannot: a sentence, in the reader's own voice,
          that they can disagree with. */}
      <BeliefCard onPutToWork={onPutToWork} openSkills={openSkills} onStartCase={startCase}
        onOpenRepair={onOpenRepair}
        rustyCount={(() => { try { return rustySkills().length } catch { return 0 } })()}
        ink={ink} ink2={ink2}
        bdr={bdr} card={card} warm={warm} sage={sage} darkMode={darkMode}/>

      {/* The card above is about what is still wrong. This one is about
          something that went right, said back weeks later in the words the
          reader met it in. It renders nothing at all until there is
          something old enough to be worth resurfacing. */}
      <EarnedIdeaLine ink={ink} ink2={ink2} bdr={bdr} card={card} sage={sage}/>

      {/* No door card and no room card on this page. */}
      {/* The door and the room are not rendered here. TheCase.jsx argues
          that the notation outlives every instrument ever built to use it,
          and the room is where that claim gets paid off, ten times, on
          objects nobody would defend as mathematical. If either comes back
          it belongs above the chapter grid, because somebody who is not yet
          sure they like mathematics will not scroll past twenty-two
          chapters to find the argument for it. A card built as a paragraph
          with a button is the one shape that cannot show what is on the
          other side of it; the room drawn from the same component the room
          page uses can. The reasoning is kept in DELTA_POSITION.md. */}
      {/* A third surface, a valley walked into, was built here and taken
          out again. A pretty simulation competes with PhET, Mathigon and
          Desmos on their own ground with a fraction of their design, while
          the one thing this project has that none of them has is the belief
          map, and a valley fed neither it nor the ratings. Written out in
          DELTA_POSITION.md so the lesson is kept and the surface is not. */}


      {/* The training ground: a module grid of PhET-style cards, each with
          a big coloured thumbnail band carrying the topic icon, a bold
          title, and the status badge overlapping the thumbnail edge like a
          medal. The picture, not the paragraph, is what earns the tap.
          Category shelves rather than a single-file journey, and every
          section opens with a real banner: icon, description, count. */}
      {/* The two halves of a chapter are two things, so they are two cards
          a reader can see are two things, each in its own colour, with the
          count and the invitation framing them above and below. */}
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", letterSpacing:"0.2em",
                    textTransform:"uppercase", color:sandT, marginBottom:"0.6rem", fontWeight:800 }}>
        22 chapters · six disciplines
      </div>
      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"2.1rem", fontWeight:700, color:ink,
                    marginBottom:"0.9rem", letterSpacing:"-0.015em" }}>
        Your training ground
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",
                    gap:"0.8rem", marginBottom:"1rem", maxWidth:820 }}>
        {[
          { tag:"Learn", icon:"📐", col:warm,
            body:<>You work the idea out yourself, <strong style={{ color:warmT }}>before</strong> anyone
              hands you the formula.</> },
          { tag:"Practice", icon:"⚡", col:sage,
            body:<>Every answer <strong style={{ color:sageT }}>moves your rating</strong>, question by
              question.</> },
        ].map(({ tag, icon, col, body }) => (
          <div key={tag} style={{ borderRadius:16, padding:"1rem 1.15rem",
                                  border:`2px solid ${col}`, background:`${col}0d` }}>
            {/* The icon and the label lead the card. At 1.02rem against a
                1.18rem body the name of each half was the smallest thing in
                its own card. The tracking is eased off a little, because
                mono uppercase at this size spreads on its own. */}
            <div style={{ display:"flex", alignItems:"center", gap:"0.6rem", marginBottom:"0.55rem" }}>
              <span style={{ fontSize:"1.65rem", lineHeight:1 }}>{icon}</span>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.32rem", fontWeight:800,
                             letterSpacing:"0.07em", textTransform:"uppercase", color:col }}>{tag}</span>
            </div>
            <div style={{ fontSize:"1.18rem", color:ink, lineHeight:1.6 }}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize:"1.22rem", color:ink, marginBottom:"1.6rem", maxWidth:700,
                    lineHeight:1.6, fontWeight:600 }}>
        Every chapter has both. Open the one that makes you curious.
      </div>
      <div id="chapters"/>
      {CATS.map(({ name:cat, icon:catIcon, desc:catDesc }) => {
        const mods = MODULES.filter(m => m.cat === cat)
        const catColor = mods[0]?.color || "#c8602a"
        return (
          <div key={cat} id={`cat-${cat}`} style={{ marginBottom:"3rem", scrollMarginTop:"1.5rem" }}>
            {/* Category banner: a bigger icon medallion and title, with a
                solid-colour icon backing (the same move as the module
                cards' band) rather than a pale tint, so the category reads
                as clearly as the chapters inside it, plus a soft colour
                glow on the banner's own edge. Restrained on purpose: no
                full-width colour fill, just size and one strong accent. */}
            <div style={{ display:"flex", alignItems:"center", gap:"1.3rem", flexWrap:"wrap",
                          background:`linear-gradient(120deg, ${catColor}1c, transparent 75%)`,
                          border:`1px solid ${bdr}`, borderLeft:`6px solid ${catColor}`,
                          borderRadius:16, padding:"1.4rem 1.7rem", marginBottom:"1.4rem",
                          boxShadow:`0 6px 20px ${catColor}14` }}>
              <div style={{ width:60, height:60, borderRadius:"50%", background:catColor,
                            border:`2px solid ${catColor}`, display:"flex", alignItems:"center",
                            justifyContent:"center", fontSize:"1.7rem", flexShrink:0,
                            boxShadow:`0 4px 14px ${catColor}45` }}>
                {catIcon}
              </div>
              <div style={{ flex:1, minWidth:180 }}>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.68rem", color:ink, fontWeight:700 }}>
                  {cat}
                </div>
                <div style={{ fontSize:"1.15rem", color:ink2, marginTop:"0.3rem", lineHeight:1.5 }}>
                  {catDesc}
                </div>
              </div>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem", fontWeight:700,
                            color:catColor, background:`${catColor}18`, padding:"0.42rem 1rem",
                            borderRadius:20, whiteSpace:"nowrap" }}>
                {mods.length} chapter{mods.length !== 1 ? "s" : ""}
              </div>
            </div>
            {/* minmax(290px, 1fr) is the long-standing value, restored
                after several passes that took the cards to 270, 250, 340
                and 430px and back. Titles are allowed to wrap onto two
                lines at this width (see the title style below) rather than
                being forced onto one by an oversized card. */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(290px, 1fr))", gap:"1.1rem" }}>
              {mods.map((mod, i) => {
                const stats     = getModuleStats(mod.n)
                const pctScore  = getPctForModule(mod.n)
                const pctColor  = pctScore !== null ? (pctScore >= 70 ? sage : warm) : null
                const isDone    = stats.learnCompleted
                const isCurrent = mod.n === upNextModN
                // Analysis and Applied titles sit fine directly in the
                // module colour; everything else needs the darkened variant
                // for contrast on a light card. Computed here, where
                // `darken` already lives, and handed to ModuleCard as a
                // prop rather than duplicating the helper in PlayCard.jsx.
                const titleColor = (mod.cat === "Analysis" || mod.cat === "Applied")
                  ? mod.color : darken(mod.color, 0.22)

                // `mod` goes in with its HOOK in the desc slot: the card is
                // the one place that has to earn a tap, so it gets the open
                // loop, while `mod.desc` itself stays exactly as it is in
                // MODULES and still reads as the plain subject line
                // everywhere else.
                return (
                  <ModuleCard key={mod.n} mod={{ ...mod, desc: HOOKS[mod.n] || mod.desc }} index={i}
                    isDone={isDone} isCurrent={isCurrent}
                    pctScore={pctScore} pctColor={pctColor}
                    titleColor={titleColor} onOpen={() => openModule(mod.n)}
                    ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
                    motif={<ModuleMotif n={mod.n} tint="rgba(255,255,255,0.42)" fade={1} />}/>
                )
              })}
            </div>
          </div>
        )
      })}

      {/* Cross-Training sits below the training ground: it is the final
          form of training, the thing to graduate to once the individual
          chapters have been worked through, not something to offer before
          them. Instead of always drilling one discipline in isolation it
          mixes disciplines in the same session, so nothing goes rusty. Pick
          any combination of disciplines and get back one shuffled session
          pulling from all of it. */}
      <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
        transition={{ delay:0.22 }}
        style={{ position:"relative", overflow:"hidden",
                 background:`linear-gradient(135deg, ${sage}14, ${card} 65%)`,
                 border:`1px solid ${bdr}`, borderRadius:22, padding:"2.2rem 2.4rem",
                 marginBottom:"3rem" }}>
        {/* Soft glow, the same device the hero uses, so this card has the
            same depth instead of being a flat tinted rectangle. */}
        <div aria-hidden="true" style={{ position:"absolute", top:-90, right:-90, width:280, height:280,
          borderRadius:"50%", background:sage, opacity:darkMode?0.16:0.10, filter:"blur(80px)",
          pointerEvents:"none" }}/>

        <div style={{ position:"relative" }}>
          {/* The section is staged rather than spoken at one pitch: the
              setup line, the turn as its own struck block, the payoff on a
              sand strip, and the three steps as three colour-coded cards
              with a header rail each. A tiny eyebrow over a five-line grey
              paragraph carrying setup, mechanics and payoff at one weight,
              then three identical grey boxes, is one pitch. */}
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", letterSpacing:"0.18em",
                        textTransform:"uppercase", color:sandT, marginBottom:"0.75rem", fontWeight:800 }}>
            The one nothing prepares you for
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:"1rem", marginBottom:"1.2rem" }}>
            <div style={{ width:64, height:64, borderRadius:"50%", background:`${sage}22`,
                          border:`1.5px solid ${sage}55`, display:"flex", alignItems:"center",
                          justifyContent:"center", fontSize:"2rem", flexShrink:0 }}>
              🔀
            </div>
            <div style={{ fontFamily:"'Fraunces',serif", fontSize:"2.4rem", color:ink, fontWeight:700,
                          letterSpacing:"-0.015em", lineHeight:1.1 }}>
              Cross-Training
            </div>
          </div>

          {/* The setup: inside a chapter the method is already known. */}
          <div style={{ fontSize:"1.32rem", color:ink, lineHeight:1.6, maxWidth:700,
                        marginBottom:"0.9rem" }}>
            Inside a chapter you always know which method the question wants.{" "}
            <strong style={{ color:ink }}>The chapter just taught it to you.</strong>
          </div>

          {/* the turn, given its own block so the reversal actually lands */}
          <div style={{ maxWidth:700, marginBottom:"1rem", padding:"0.95rem 1.15rem",
                        borderLeft:`4px solid ${sage}`, borderRadius:"0 14px 14px 0",
                        background:`${sage}14` }}>
            <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.45rem", fontWeight:700,
                          color:sageT, lineHeight:1.25, marginBottom:"0.35rem" }}>
              Cross-Training takes that away.
            </div>
            <div style={{ fontSize:"1.08rem", color:ink2, lineHeight:1.6 }}>
              Pick any disciplines below and Kaus shuffles questions from every chapter inside them
              into one session, <strong style={{ color:ink }}>in no order, with no warning</strong>.
            </div>
          </div>

          {/* The payoff, on its own sand strip. */}
          <div style={{ maxWidth:700, marginBottom:"1.6rem", padding:"0.85rem 1.1rem",
                        borderRadius:14, border:`1.5px solid ${sand}4d`, background:`${sand}12`,
                        display:"flex", gap:"0.7rem", alignItems:"flex-start" }}>
            <span style={{ fontSize:"1.2rem", lineHeight:1.4, flexShrink:0 }}>🎯</span>
            <div style={{ fontSize:"1.12rem", color:ink, lineHeight:1.6 }}>
              Working out <em>which</em> tool a problem needs is{" "}
              <strong style={{ color:sandT }}>the skill nothing else here trains</strong>, and it is the
              one every exam and every real problem actually tests.
            </div>
          </div>

          {/* Three beats, so nobody has to guess what tapping a chip
              will do. */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(218px,1fr))",
                        gap:"0.8rem", marginBottom:"1.8rem" }}>
            {[
              { n:"1", t:"Pick your mix", col:warm,
                d:<>One discipline, two, or <strong style={{ color:warmT }}>all six</strong>.</> },
              { n:"2", t:"Get one shuffled set", col:sage,
                d:<>Questions drawn from <strong style={{ color:sageT }}>every chapter you picked</strong>,
                  in no order.</> },
              { n:"3", t:"It all still counts", col:sand,
                d:<>Each answer lands on{" "}
                  <strong style={{ color:sandT }}>its own chapter's rating</strong>, exactly as it would
                  inside that chapter.</> },
            ].map(({ n, t, d, col }) => (
              <div key={n} style={{ background:card, border:`1.5px solid ${col}4d`, borderRadius:15,
                                    padding:"0.95rem 1.05rem 1.05rem" }}>
                <div style={{ display:"flex", alignItems:"center", gap:"0.55rem",
                              paddingBottom:"0.6rem", marginBottom:"0.65rem",
                              borderBottom:`1px solid ${col}33` }}>
                  <span style={{ width:28, height:28, borderRadius:9, flexShrink:0,
                                 background:`${col}22`, border:`1.5px solid ${col}59`, color:col,
                                 fontFamily:"'DM Mono',monospace", fontWeight:800, fontSize:"0.92rem",
                                 display:"flex", alignItems:"center", justifyContent:"center" }}>{n}</span>
                  <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.24rem", fontWeight:700,
                                color:ink, lineHeight:1.2 }}>{t}</div>
                </div>
                <div style={{ fontSize:"1.04rem", color:ink2, lineHeight:1.55 }}>{d}</div>
              </div>
            ))}
          </div>

          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem", letterSpacing:"0.14em",
                        textTransform:"uppercase", color:ink2, fontWeight:800,
                        marginBottom:"0.8rem" }}>
            Choose your terrain
          </div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:"0.7rem", marginBottom:"1.7rem" }}>
            {CATS.map(({ name:cat, icon:catIcon }) => {
              const active = ctCats.includes(cat)
              const catColor = MODULES.find(m => m.cat === cat)?.color || sage
              const catCount = MODULES.filter(m => m.cat === cat).length
              return (
                <button key={cat} onClick={() => toggleCtCat(cat)}
                  style={{ display:"flex", alignItems:"center", gap:"0.65rem",
                           fontFamily:"'DM Mono',monospace", fontSize:"0.98rem", fontWeight:700,
                           padding:"0.55rem 1.2rem 0.55rem 0.55rem", borderRadius:26, cursor:"pointer",
                           border:`1.5px solid ${active ? catColor : bdr}`,
                           background: active ? `${catColor}20` : card,
                           color: active ? catColor : ink2,
                           boxShadow: active ? `0 4px 14px ${catColor}30` : "none",
                           transition:"all 0.15s" }}>
                  <span style={{ width:32, height:32, borderRadius:"50%", flexShrink:0,
                                 background: active ? `${catColor}2a` : `${bdr}80`,
                                 display:"flex", alignItems:"center", justifyContent:"center",
                                 fontSize:"1.05rem" }}>
                    {catIcon}
                  </span>
                  <span>{cat}</span>
                  <span style={{ opacity:0.7, fontSize:"0.85rem" }}>· {catCount}</span>
                </button>
              )
            })}
          </div>
          {/* The status line rides inside the button as a second line
              rather than sitting beside it as loose grey text, so the
              button states its own readiness instead of delegating that to
              a caption. */}
          <div style={{ display:"flex", alignItems:"center", gap:"1.2rem", flexWrap:"wrap" }}>
            <motion.button whileHover={ctModCount ? { y:-3, scale:1.02, boxShadow:`0 16px 34px ${sage}5e` } : {}}
              whileTap={ctModCount ? { scale:0.975 } : {}}
              onClick={startCrossTraining} disabled={ctModCount === 0}
              style={{ position:"relative", overflow:"hidden", textAlign:"left",
                       display:"flex", alignItems:"center", gap:"0.9rem",
                       background: ctModCount ? `linear-gradient(135deg, ${sage}, ${sage}cc)` : bdr,
                       border: ctModCount ? `1.5px solid ${sage}` : `1.5px solid ${bdr}`,
                       borderRadius:16, padding:"1.05rem 1.6rem",
                       color: ctModCount ? "#fff" : ink2, fontFamily:"inherit",
                       cursor: ctModCount ? "pointer" : "not-allowed",
                       boxShadow: ctModCount ? `0 10px 26px ${sage}45` : "none" }}>
              {ctModCount > 0 && (
                <motion.span aria-hidden="true"
                  animate={{ x:["-130%","230%"] }}
                  transition={{ duration:2.8, repeat:Infinity, repeatDelay:2.4, ease:"easeInOut" }}
                  style={{ position:"absolute", top:0, bottom:0, width:"45%",
                           background:"linear-gradient(100deg, transparent, rgba(255,255,255,0.3), transparent)",
                           pointerEvents:"none" }}/>
              )}
              <span style={{ width:44, height:44, flexShrink:0, borderRadius:14, position:"relative",
                             background: ctModCount ? "rgba(255,255,255,0.22)" : "transparent",
                             border: ctModCount ? "1.5px solid rgba(255,255,255,0.45)" : `1.5px solid ${ink2}33`,
                             display:"flex", alignItems:"center", justifyContent:"center",
                             fontSize:"1.4rem", lineHeight:1, opacity: ctModCount ? 1 : 0.5 }}>
                🔀
              </span>
              <span style={{ position:"relative", minWidth:0 }}>
                <span style={{ display:"block", fontSize:"1.35rem", fontWeight:800,
                               lineHeight:1.15, letterSpacing:"-0.01em" }}>
                  Start Cross-Training →
                </span>
                <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
                               fontSize:"0.88rem", lineHeight:1.4, marginTop:"0.2rem",
                               color: ctModCount ? "rgba(255,255,255,0.86)" : ink2 }}>
                  {ctModCount === 0
                    ? "Pick at least one discipline above"
                    : `${ctModCount} chapter${ctModCount!==1?"s":""} in the mix`}
                </span>
              </span>
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Why this exists, then an honest ask for feedback, deliberately the
          last two things on the page and in that order: explain the why
          first, then invite the reader to help shape what comes next. */}
      <KausLexicon ink={ink} ink2={ink2} card={card} warm={warm} sand={sand} sage={sage} darkMode={darkMode}/>
      <AboutSection ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sage={sage} darkMode={darkMode}/>
      <FeedbackCard ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sand={sand} sage={sage} darkMode={darkMode}/>
      <PageFooter ink2={ink2} bdr={bdr} warm={warm} darkMode={darkMode}/>
    </div>
  )
}
