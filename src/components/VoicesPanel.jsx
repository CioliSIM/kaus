// VoicesPanel.jsx: the quotes panel, which does not exist until there is
// something true to put in it. See voices.js for the rule.
//
// A site with no users has two options: invent a testimonial, or say
// nothing. This takes the second, and it takes it structurally rather than
// by anybody remembering: the component returns null while the list is
// empty, so there is no placeholder, no "be the first to review", and no
// panel sitting there announcing that nobody has said anything.
//
// ── WHY IT IS NOT CALLED Voices.jsx ─────────────────────────────────────────
// It was, and that broke the whole site on Windows while leaving every test
// on Linux green.
//
// The data file beside it is voices.js. Windows and macOS do not distinguish
// Voices from voices, and a bundler resolving `import Voices from "./Voices"`
// tries the extensions in order: .mjs, then .js, then .jsx. On a
// case-insensitive disk the SECOND of those hits, because voices.js is
// sitting right there answering to the name Voices.js. So the import handed
// back the data module, whose default export does not exist, React was asked
// to render undefined as a component, and the whole home page threw into the
// root boundary. Every reload did it again, because nothing about it was
// transient.
//
// The panel and its data therefore may not share a name that differs only in
// case. The suffix follows MisconceptionsPanel.jsx, which is the same
// arrangement one folder over: a data file in lower case, a panel named for
// what it is. tools/casecheck.py fails the build on any pair like it.
import { motion } from "framer-motion"
import { textSafe } from "./PlayCard"
import { VOICES } from "./voices"

const SERIF = "'Fraunces',serif"
const MONO = "'DM Mono',monospace"

export default function VoicesPanel({ ink, ink2, bdr, card, warm, sand, darkMode }) {
  if (!Array.isArray(VOICES) || !VOICES.length) return null
  const warmT = textSafe(warm, darkMode)
  const sandT = textSafe(sand, darkMode)

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.5 }}
      aria-label="What people have said"
      style={{ margin: "0 0 1.6rem" }}>
      <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.88rem)", fontWeight: 700,
        letterSpacing: "0.14em", textTransform: "uppercase", color: sandT,
        marginBottom: "0.9rem" }}>
        What people have said
      </div>
      <div style={{ display: "grid", gap: "0.9rem",
        gridTemplateColumns: VOICES.length > 1
          ? "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" : "1fr" }}>
        {VOICES.map((v, i) => (
          <figure key={i} style={{ margin: 0, borderRadius: 18, background: card,
            border: `1.5px solid ${bdr}`, padding: "clamp(1rem, 3.2vw, 1.35rem)",
            borderLeft: `4px solid ${warm}` }}>
            <blockquote style={{ margin: 0, fontFamily: SERIF, fontStyle: "italic",
              fontWeight: 500, fontSize: "clamp(1.1rem, 3.6vw, 1.26rem)", color: ink,
              lineHeight: 1.55 }}>
              {v.words}
            </blockquote>
            <figcaption style={{ marginTop: "0.7rem", fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)",
              letterSpacing: "0.06em", color: ink2 }}>
              {v.who ? v.who : "anonymous"}
              {v.role ? `, ${v.role}` : ""}
              {v.when ? ` · ${v.when}` : ""}
            </figcaption>
          </figure>
        ))}
      </div>
      <p style={{ marginTop: "0.8rem", fontFamily: MONO, fontSize: "max(12.4px, 0.78rem)",
        color: ink2, lineHeight: 1.6 }}>
        {VOICES.length === 1 ? "That one came" : "Those came"} through the box at the
        bottom of this page, printed only because the sender ticked the line that allows
        it, and{" "}
        <strong style={{ color: warmT, fontWeight: 700 }}>not edited</strong>.
      </p>
    </motion.section>
  )
}
