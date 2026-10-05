import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { saveProfile } from "./useProgress"

const P = (dark) => ({
  ink:  dark ? "#e8e0d4" : "#1a1814",
  ink2: dark ? "#9e9080" : "#4a4540",
  bg2:  dark ? "#181510" : "#f2ede4",
  bdr:  dark ? "#2a2620" : "#ddd5c8",
  card: dark ? "#1a1714" : "#ffffff",
  warm: dark ? "#d4703a" : "#c8602a",
  sage: dark ? "#4a8070" : "#2d5a4e",
  sand: dark ? "#b89848" : "#a8893e",
})

const QUESTIONS = [
  {
    id: "level",
    q: "What is your current level in mathematics?",
    sub: "Be honest: we'll build the right path for you.",
    options: [
      { id: "arithmetic", label: "Arithmetic & basics", desc: "I know addition, fractions, percentages; algebra is still unclear" },
      { id: "algebra", label: "Algebra & equations", desc: "I can solve equations and work with functions" },
      { id: "precalculus", label: "Pre-calculus", desc: "I know trigonometry, logarithms, sequences" },
      { id: "calculus", label: "Calculus & beyond", desc: "I'm comfortable with derivatives, integrals, and proofs" },
    ]
  },
  {
    id: "goal",
    q: "What is your main goal?",
    sub: "This shapes how we sequence the material.",
    options: [
      { id: "understand", label: "Understand deeply", desc: "I want real intuition, not just formulas" },
      { id: "exam", label: "Prepare for an exam", desc: "I need to cover specific topics efficiently" },
      { id: "olympiad", label: "Train for competitions", desc: "I want to solve hard problems" },
      { id: "curious", label: "Pure curiosity", desc: "I find mathematics beautiful and want to explore" },
    ]
  },
  {
    id: "weak",
    q: "Which area feels hardest to you?",
    sub: "We will give it extra attention.",
    options: [
      { id: "algebra", label: "Algebra", desc: "Equations, polynomials, systems" },
      { id: "geometry", label: "Geometry", desc: "Shapes, proofs, coordinate geometry" },
      { id: "analysis", label: "Analysis", desc: "Limits, derivatives, integrals" },
      { id: "proofs", label: "Proof writing", desc: "I can compute but struggle to prove" },
    ]
  },
]

// Recommended paths based on profile
function getRecommendation(profile) {
  const { level, goal, weak } = profile

  if (goal === "olympiad") {
    return {
      title: "Competition track",
      desc: "Start with the algebraic foundations, then push toward Number Theory, Combinatorics, and Olympic Mathematics.",
      modules: [1, 2, 11, 12, 15, 19, 20],
    }
  }
  if (level === "arithmetic") {
    return {
      title: "Foundations track",
      desc: "We build everything from scratch, no assumptions. Each chapter unlocks the next.",
      modules: [1, 2, 3, 4, 5, 6, 8],
    }
  }
  if (level === "algebra") {
    return {
      title: "Algebra to Analysis track",
      desc: "You have the algebraic base. Now we build functions, sequences, limits: the bridge to calculus.",
      modules: [5, 6, 7, 8, 10, 11, 12],
    }
  }
  if (level === "calculus" || weak === "proofs") {
    return {
      title: "Advanced track",
      desc: "Derivatives, integrals, proof techniques, and olympiad-level thinking.",
      modules: [7, 19, 20, 21, 22, 15, 13],
    }
  }
  if (weak === "analysis") {
    return {
      title: "Analysis track",
      desc: "Limits, derivatives, integrals: the heart of calculus. Real intuition, not just technique.",
      modules: [5, 6, 7, 10, 21, 22],
    }
  }
  if (weak === "geometry") {
    return {
      title: "Geometry track",
      desc: "Euclidean geometry, analytic geometry in 2D and 3D, parametric equations.",
      modules: [8, 9, 14, 17, 18],
    }
  }
  return {
    title: "Balanced track",
    desc: "A complete curriculum: algebra, analysis, geometry, and discrete mathematics in a logical sequence.",
    modules: [1, 5, 7, 8, 11, 12, 21, 22],
  }
}

const MODULE_NAMES = {
  1:"Quadratic Equations",2:"Quadratic Inequalities",3:"Systems of Equations",
  4:"Polynomials",5:"Function Analysis",6:"Sequences",7:"Limits",8:"Trigonometry",
  9:"Analytic Geometry 2D",10:"Logarithms & Exp",11:"Combinatorics",12:"Probability",
  13:"Complex Numbers",14:"Euclidean Geometry",15:"Number Theory",16:"Financial Math",
  17:"Parametric Equations",18:"Analytic Geometry 3D",19:"Mathematical Proofs",
  20:"Olympic Mathematics",21:"Derivatives",22:"Integrals",
}

export default function Onboarding({ dark, onDone, onSkip }) {
  const pal = P(dark)
  const [step, setStep] = useState(0) // -1 = welcome, 0-3 = questions, 4 = result
  const [profile, setProfile] = useState({})
  const [showWelcome, setShowWelcome] = useState(true)

  function pick(id) {
    const q = QUESTIONS[step]
    const newProfile = { ...profile, [q.id]: id }
    setProfile(newProfile)
    if (step < QUESTIONS.length - 1) {
      setStep(s => s + 1)
    } else {
      setStep(QUESTIONS.length) // show result
    }
  }

  function finish() {
    saveProfile(profile)
    onDone(profile)
  }

  const rec = step === QUESTIONS.length ? getRecommendation(profile) : null

  if (showWelcome) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        style={{ maxWidth: 600, margin: "0 auto", padding: "3rem 2rem", textAlign: "center" }}>
        <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }}>
          <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.58rem", letterSpacing: "0.24em",
                        textTransform: "uppercase", color: pal.sand, marginBottom: "1.2rem" }}>
            Mathematics
          </div>
          <h1 style={{ fontFamily: "'Fraunces',serif", fontSize: "3rem", fontWeight: 400,
                       color: pal.ink, lineHeight: 1.1, margin: "0 0 1rem" }}>
            Every mathematician<br />
            <span style={{ color: pal.warm, fontStyle: "italic" }}>is an athlete.</span>
          </h1>
          <div style={{ width: 48, height: 2, background: pal.warm, margin: "1.2rem auto 1.5rem" }} />
          <p style={{ fontSize: "1.05rem", fontWeight: 300, color: pal.ink2, lineHeight: 1.8,
                      marginBottom: "0.8rem" }}>
            The brain is a muscle. It needs drills, repetition,<br />
            and matches where you don't know the answer before you start.
          </p>
          <p style={{ fontSize: "0.97rem", fontWeight: 300, color: pal.ink2, lineHeight: 1.8,
                      marginBottom: "2.5rem" }}>
            Before we begin: three quick questions.<br />
            We will build a path that fits you exactly.
          </p>
          <motion.button whileHover={{ scale: 1.04, y: -2 }} whileTap={{ scale: 0.97 }}
            onClick={() => setShowWelcome(false)}
            style={{ background: pal.warm, border: "none", borderRadius: 12,
                     padding: "1rem 2.5rem", color: "#fff", fontSize: "1.05rem",
                     fontWeight: 600, cursor: "pointer",
                     boxShadow: "0 6px 24px rgba(200,96,42,0.35)" }}>
            Let's go →
          </motion.button>
          {onSkip && (
            <div style={{ marginTop: "1.3rem" }}>
              <button onClick={onSkip}
                style={{ background: "none", border: "none", color: pal.ink2,
                         fontSize: "0.85rem", cursor: "pointer", textDecoration: "underline",
                         textUnderlineOffset: "3px", fontFamily: "inherit" }}>
                Maybe later, take me to the app
              </button>
            </div>
          )}
        </motion.div>
      </motion.div>
    )
  }

  // Result screen
  if (step === QUESTIONS.length) {
    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        style={{ maxWidth: 640, margin: "0 auto", padding: "2rem" }}>
        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.56rem", letterSpacing: "0.2em",
                      textTransform: "uppercase", color: pal.sand, marginBottom: "0.8rem" }}>
          Your recommended path
        </div>
        <h2 style={{ fontFamily: "'Fraunces',serif", fontSize: "2rem", fontWeight: 400,
                     color: pal.ink, marginBottom: "0.8rem" }}>{rec.title}</h2>
        <p style={{ fontSize: "0.97rem", fontWeight: 300, color: pal.ink2, lineHeight: 1.8,
                    marginBottom: "1.5rem" }}>{rec.desc}</p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "2rem" }}>
          {rec.modules.map((n, i) => (
            <motion.div key={n}
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.07 }}
              style={{ background: pal.bg2, border: `1px solid ${pal.bdr}`,
                       borderLeft: `3px solid ${pal.warm}`, borderRadius: "0 8px 8px 0",
                       padding: "0.45rem 0.9rem", fontSize: "0.85rem", color: pal.ink2 }}>
              <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.6rem",
                             color: pal.warm, marginRight: "0.4rem" }}>
                {String(n).padStart(2,"0")}
              </span>
              {MODULE_NAMES[n]}
            </motion.div>
          ))}
        </div>

        <p style={{ fontSize: "0.88rem", color: pal.ink2, marginBottom: "1.5rem" }}>
          You can always explore any chapter freely. This is just a starting suggestion.
        </p>

        <motion.button whileHover={{ scale: 1.03, y: -2 }} whileTap={{ scale: 0.97 }}
          onClick={finish}
          style={{ background: pal.warm, border: "none", borderRadius: 12,
                   padding: "0.95rem 2.2rem", color: "#fff", fontSize: "1rem",
                   fontWeight: 600, cursor: "pointer",
                   boxShadow: "0 6px 20px rgba(200,96,42,0.3)" }}>
          Start learning →
        </motion.button>
      </motion.div>
    )
  }

  const q = QUESTIONS[step]
  const pct = Math.round((step / QUESTIONS.length) * 100)

  return (
    <div style={{ maxWidth: 620, margin: "0 auto", padding: "2rem" }}>
      {/* Progress */}
      <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: onSkip ? "0.6rem" : "2.5rem" }}>
        <div style={{ flex: 1, height: 5, background: pal.bdr, borderRadius: 3, overflow: "hidden" }}>
          <motion.div animate={{ width: `${pct}%` }} transition={{ duration: 0.4 }}
            style={{ height: "100%", background: pal.warm, borderRadius: 3 }} />
        </div>
        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.6rem", color: pal.ink2 }}>
          {step + 1} / {QUESTIONS.length}
        </div>
      </div>
      {onSkip && (
        <div style={{ textAlign: "right", marginBottom: "1.9rem" }}>
          <button onClick={onSkip}
            style={{ background: "none", border: "none", color: pal.ink2,
                     fontSize: "0.78rem", cursor: "pointer", textDecoration: "underline",
                     textUnderlineOffset: "3px", fontFamily: "inherit" }}>
            Skip for now
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={step}
          initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
          <p style={{ fontFamily: "'Fraunces',serif", fontSize: "1.5rem", fontWeight: 400,
                      color: pal.ink, lineHeight: 1.5, marginBottom: "0.5rem" }}>
            {q.q}
          </p>
          <p style={{ fontSize: "0.9rem", color: pal.ink2, marginBottom: "1.5rem" }}>{q.sub}</p>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
            {q.options.map((opt, i) => (
              <motion.button key={opt.id}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07 }}
                whileHover={{ scale: 1.015, x: 5 }} whileTap={{ scale: 0.98 }}
                onClick={() => pick(opt.id)}
                style={{ background: pal.card, border: `1.5px solid ${pal.bdr}`,
                         borderRadius: 12, padding: "1rem 1.3rem",
                         textAlign: "left", cursor: "pointer",
                         display: "flex", alignItems: "center", gap: "1rem",
                         transition: "border-color 0.15s" }}>
                <div style={{ width: 36, height: 36, borderRadius: "50%",
                              background: pal.bg2, border: `1px solid ${pal.bdr}`,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              fontFamily: "'DM Mono',monospace", fontSize: "0.75rem",
                              color: pal.warm, flexShrink: 0, fontWeight: 600 }}>
                  {String.fromCharCode(65 + i)}
                </div>
                <div>
                  <div style={{ fontSize: "0.97rem", fontWeight: 500, color: pal.ink,
                                marginBottom: "0.15rem" }}>{opt.label}</div>
                  <div style={{ fontSize: "0.82rem", color: pal.ink2 }}>{opt.desc}</div>
                </div>
              </motion.button>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
