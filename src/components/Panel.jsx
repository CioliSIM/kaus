import { textSafe } from "./PlayCard"
import { whiteOn } from "./textSafe"

// ── Panel ────────────────────────────────────────────────────────────────────
// The block every page built on top of the chapters is made of.
//
// What these pages had instead was a white box with a caption floating above
// it, repeated down the column. Three of those in a row is not a page: the
// reader has to read all of it before learning which part is the wrong idea,
// which is the true one and which is the thing they are being asked to do.
//
// A panel carries its heading INSIDE itself, in the colour of what the panel
// is for, with a mark beside it, a rail down its edge and a wash under it. The
// role of a block is then legible before a word of it is read, which is the
// one thing a caption on bare paper can never do. It is the shape the chapter
// slides are built out of, lifted here so that the file, the drill and the
// retest are built out of the same one rather than each inventing its own box.
const MONO = { fontFamily: "'DM Mono',monospace" }

export default function Panel({ label, col, mark, right, card, dark, flush = false,
                                style, children }) {
  const t = textSafe(col, dark)
  return (
    <div style={{ marginBottom: flush ? 0 : "1.5rem", borderRadius: 18, overflow: "hidden",
                  borderTop: `1.5px solid ${col}3a`, borderRight: `1.5px solid ${col}3a`, borderBottom: `1.5px solid ${col}3a`, borderLeft: `5px solid ${col}`,
                  background: dark ? `linear-gradient(152deg, ${col}20, ${card} 56%)`
                                   : `linear-gradient(152deg, ${col}16, ${card} 56%)`,
                  boxShadow: dark ? "none" : `0 6px 20px ${col}14`, ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap",
                    padding: "0.85rem 1.2rem 0" }}>
        {mark != null && (
          <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 8,
            // The mark chip is a SURFACE CARRYING WHITE TYPE, and the
            // accents in this project are a few tenths too light for that:
            // white on the warm is 4.07:1 and on the sand 3.33:1. whiteOn
            // walks the fill down until white clears the bar and leaves a
            // fill that already passes exactly where it was.
            flexShrink: 0, background: whiteOn(col), color: "#fff", display: "grid",
            placeItems: "center", ...MONO, fontSize: "max(12.4px, 0.86rem)", fontWeight: 800 }}>
            {mark}
          </span>
        )}
        <span style={{ ...MONO, fontSize: "0.92rem", fontWeight: 800, letterSpacing: "0.15em",
                       textTransform: "uppercase", color: t }}>
          {label}
        </span>
        {right && <span style={{ marginLeft: "auto" }}>{right}</span>}
      </div>
      <div style={{ padding: "0.9rem 1.25rem 1.2rem" }}>{children}</div>
    </div>
  )
}

// Pull the maths out of a sentence and set it on its own chip. Same rule the
// beliefs panel uses: nothing is rewritten, the expressions just stop hiding
// inside the prose.
// An expression may open on a coefficient (3x⁴), not only on a bare
// letter, and any superscript digit may sit on a term. Measured over the
// question bank this takes 905 chips to 958 and repairs 48 decapitated
// equations ("y = 7" that were really "2x + y = 7"), with no prose chipped.
const MATHY = /((?:\([^()]{1,26}\)|\b\d+(?:\.\d+)?[a-z]|\b[a-z])(?:[²³¹⁰⁴⁵⁶⁷⁸⁹ⁿ]|\^\d)?(?:\s*(?:[−+\-±×⋅=≠<>≤≥]|\/)\s*(?:\([^()]{1,26}\)|[−+]?\d+(?:\.\d+)?[a-z]*|[a-z]+)(?:[²³¹⁰⁴⁵⁶⁷⁸⁹ⁿ]|\^\d)?)+|\([^()]{1,26}\)(?:[²³¹⁰⁴⁵⁶⁷⁸⁹ⁿ]|\^\d)?)/g
// What counts as an expression, and what is only wearing brackets.
//
// The old test accepted a fragment if it contained a bracket and a bracket,
// which is to say it accepted every parenthesis in the question bank: measured
// over the 350 questions, "(numerator)", "(to the nearest cent)" and two dozen
// other pieces of plain English were being set in mono on a chip, inside a
// sentence, which is most of why a question could read as shredded. A fragment
// now has to carry a number, a superscript, an operator or a function name,
// and a parenthesised English word is ruled out even when it does.
const FN = /\b(sin|cos|tan|cot|sec|csc|log|ln|lim|max|min|exp|det|mod|gcd|lcm)\b/i
const WORDY = /^\(\s*[a-z]{2,}[a-z, ']*\)$/i
// "x-axis" is a compound word; the hyphen in it is not a minus sign.
const HYPHEN = /^[a-z]+-[a-z]+$/i
const SUP = /[\d\u2070-\u209F\u00b2\u00b3\u207f]/
const OPR = /[\u2212+\-=\u00d7\u22c5\u2218\/\u2264\u2265<>\u2192]/
const isMath = m => !HYPHEN.test(m) && (FN.test(m) || !WORDY.test(m))
  && (SUP.test(m) || OPR.test(m) || FN.test(m))
export function chipMaths(txt, col, dark) {
  if (typeof txt !== "string") return txt
  const out = []
  let last = 0, mm
  MATHY.lastIndex = 0
  while ((mm = MATHY.exec(txt)) !== null) {
    if (!isMath(mm[0])) continue
    if (mm.index > last) out.push(txt.slice(last, mm.index))
    out.push(
      <span key={mm.index} style={{ display: "inline-block", ...MONO, fontWeight: 800, color: col,
        whiteSpace: "nowrap", background: dark ? `${col}24` : `${col}14`,
        border: `1px solid ${col}55`, borderRadius: 7, padding: "0.04em 0.4em",
        margin: "0 0.08em", lineHeight: 1.35 }}>{mm[0]}</span>)
    last = mm.index + mm[0].length
  }
  if (last < txt.length) out.push(txt.slice(last))
  return out.length ? out : txt
}
