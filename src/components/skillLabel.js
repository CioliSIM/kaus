// ── A skill tag, written out for a reader ───────────────────────────────────
// "quadratic-formula" is how a skill is stored; "Quadratic Formula" is how it
// is read. This lived in SkillsPage.jsx, and Home imported it from there,
// which pulled the whole skills page (72 KB of the entry bundle, plus the
// beliefs panel and the mistake reader hanging off it) into the first load
// for the sake of one string function.
const SMALL = new Set(["of", "by", "the", "at", "as", "with", "in", "to", "for",
  "and", "vs", "on", "from"])
// `i` is here to keep the imaginary unit lowercase, which is how it is
// written in every line of the chapter that teaches it, and `ln` for the
// same reason. Without them the word would be capitalised like any other
// and the skill would read "Powers Of I".
const CAPS = { gcd: "GCD", lcm: "LCM", "2d": "2D", "3d": "3D", i: "i", ln: "ln" }
// Three ids are names rather than words, and splitting them on the hyphen
// mangles all three: the skills page, the home and the mistake reader read
// "Am Gm Inequality", "Lhopital Rule" and "Eulers Formula" until r414.
// CoachMessage.jsx carries the same three in its own sentence-case table,
// and onelabel.mjs holds the two tables to the same set of ids, so a name
// added to one has to be added to the other.
const WHOLE = {
  "am-gm-inequality": "AM-GM Inequality",
  "lhopital-rule": "L\u2019H\u00f4pital\u2019s Rule",
  "eulers-formula": "Euler\u2019s Formula",
}
export function skillLabel(id) {
  if (!id) return "Unknown skill"
  if (WHOLE[id]) return WHOLE[id]
  return id.split("-").map((w, i) => CAPS[w]
    || (i > 0 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ")
}
export const WHOLE_LABELS = WHOLE
