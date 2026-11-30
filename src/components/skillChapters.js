// skillChapters.js: which chapter each skill tag belongs to.
//
// 178 skill tags exist across the 22 chapters, and a figure with one spoke
// per skill stops being readable somewhere around fifteen. The fix is not a
// smaller font, it is a second level: the shape carries one point per
// CHAPTER, and a chapter opens into its own skills, which is never more than
// thirteen. This file is what makes that grouping possible.
//
// The map is derived from `PRACTICE_QUESTIONS` in `Module.jsx`, where every
// skill tag is actually declared. Nine tags are asked in two different
// chapters (quadratic-formula in 1 and 2, slope in 9 and 17, and so on);
// each is filed under the chapter that asks it most often, lowest chapter
// number breaking a tie. Module.jsx warns in development about any question
// tag missing from this map, so a new question with a new tag cannot
// silently fall off.

// Category colour, same six the chapter grid on Home uses.
export const CAT_COLOR = {
  Algebra: "#c8602a", Analysis: "#2d5a4e", Geometry: "#7b6fb0",
  Discrete: "#a8893e", Applied: "#4a7a9b", Foundations: "#8b5e3c",
}

// name: what the chapter is called, everywhere there is room for it, and it
// is the same string the home page and the chapter itself use. short: a
// shorter form for the one place that cannot take the full name, the ring of
// labels around the figure.
//
// SHORT DOES NOT MEAN MADE UP. Three of these were not short forms of the
// subject at all: "Counting" for Combinatorics, "Euclid" for Euclidean
// Geometry and "Complex" for Complex Numbers, which is a surname and two
// adjectives. Simone: "hai fatto un po come ti pareva a te con i nomi". A
// short form has to still be the name of the thing.
export const CHAPTERS = {
  1: { short: "Quadratics", name: "Quadratic Equations", cat: "Algebra", icon: "\u26a1" },
  2: { short: "Inequalities", name: "Quadratic Inequalities", cat: "Algebra", icon: "\u2696\ufe0f" },
  3: { short: "Systems", name: "Systems of Equations", cat: "Algebra", icon: "\ud83d\udd17" },
  4: { short: "Polynomials", name: "Polynomials", cat: "Algebra", icon: "\ud83c\udf0a" },
  5: { short: "Functions", name: "Function Analysis", cat: "Analysis", icon: "\ud83d\udd0d" },
  6: { short: "Sequences", name: "Sequences", cat: "Analysis", icon: "\ud83d\udd01" },
  7: { short: "Limits", name: "Limits", cat: "Analysis", icon: "\ud83c\udfaf" },
  8: { short: "Trigonometry", name: "Trigonometry", cat: "Geometry", icon: "\ud83c\udf00" },
  9: { short: "Geometry 2D", name: "Analytic Geometry 2D", cat: "Geometry", icon: "\ud83d\udccd" },
  10: { short: "Logs & Exp", name: "Logarithms & Exp", cat: "Analysis", icon: "\ud83d\udcc9" },
  11: { short: "Combinatorics", name: "Combinatorics", cat: "Discrete", icon: "\ud83e\udde9" },
  12: { short: "Probability", name: "Probability", cat: "Discrete", icon: "\ud83c\udfb2" },
  13: { short: "Complex Numbers", name: "Complex Numbers", cat: "Algebra", icon: "\ud83c\udf0c" },
  14: { short: "Euclidean", name: "Euclidean Geometry", cat: "Geometry", icon: "\ud83d\udccf" },
  15: { short: "Number Theory", name: "Number Theory", cat: "Discrete", icon: "\ud83d\udd11" },
  16: { short: "Financial", name: "Financial Math", cat: "Applied", icon: "\ud83d\udcb5" },
  17: { short: "Parametric", name: "Parametric Equations", cat: "Geometry", icon: "\ud83c\udf10" },
  18: { short: "Geometry 3D", name: "Analytic Geometry 3D", cat: "Geometry", icon: "\ud83e\uddca" },
  19: { short: "Proofs", name: "Mathematical Proofs", cat: "Foundations", icon: "\ud83e\udde0" },
  20: { short: "Olympiad", name: "Olympiad Mathematics", cat: "Foundations", icon: "\ud83c\udfc6" },
  21: { short: "Derivatives", name: "Derivatives", cat: "Analysis", icon: "\ud83d\udcc8" },
  22: { short: "Integrals", name: "Integrals", cat: "Analysis", icon: "\ud83e\uddee" },
}

// THE ORDER THE CHAPTERS ARE SHOWN IN. Chapter numbers are historical and
// read as random in a flat list: Complex Numbers lands between Probability
// and Euclidean Geometry, and the two calculus chapters come after the
// olympiad one. Simone: "e poi anche l'ordine e completamente a caso.
// perche?" This is the home page's order, discipline by discipline and then
// by chapter number inside each, so the two screens agree and a list with no
// headings on it still reads as organised.
export const CAT_ORDER = ["Algebra", "Analysis", "Geometry", "Discrete", "Applied", "Foundations"]
export const CHAPTER_ORDER = CAT_ORDER.flatMap(cat =>
  Object.keys(CHAPTERS).map(Number).filter(n => CHAPTERS[n].cat === cat).sort((a, b) => a - b))

export const SKILL_CHAPTER = {
  "3d-distance": 18,
  "3d-midpoint": 18,
  "algebraic-manipulation": 20,
  "am-gm-inequality": 20,
  "annuity-future-value": 16,
  "arc-point": 17,
  "arithmetic-sequence": 6,
  "arithmetic-series": 6,
  "arrangements-with-repetition": 11,
  "basic-antiderivatives": 22,
  "basic-probability": 12,
  "binomial-theorem": 11,
  "chain-rule": 21,
  "circle-area": 14,
  "circle-equation": 9,
  "circle-parametrization": 17,
  "combinations": 11,
  "combinatorics-with-constraints": 11,
  "common-ratio": 6,
  "complement-rule": 12,
  "completing-the-square": 1,
  "complex-arithmetic": 13,
  "complex-division": 13,
  "complex-multiplication": 13,
  "composition": 5,
  "compound-interest": 16,
  "compound-vs-simple": 16,
  "conditional-probability": 12,
  "conic-sections": 9,
  "conjugate": 13,
  "continuity": 7,
  "contrapositive": 19,
  "converse": 19,
  "counterexample": 19,
  "critical-points": 21,
  "cross-product": 18,
  "cycloid": 17,
  "definite-integral": 22,
  "degree-identification": 4,
  "direct-proof": 19,
  "discriminant": 1,
  "discriminant-condition": 2,
  "distance-formula": 9,
  "divisibility-rules": 15,
  "domain": 5,
  "dot-product": 18,
  "double-angle": 8,
  "downward-parabola": 2,
  "eliminating-parameter": 17,
  "elimination": 3,
  "ellipse-parametrization": 17,
  "eulers-formula": 8,
  "even-odd-functions": 5,
  "exponential-derivatives": 21,
  "exponential-growth": 10,
  "exponential-integral": 22,
  "extremal-principle": 20,
  "factor-theorem": 4,
  "factorial": 11,
  "factoring": 1,
  "fundamental-theorem": 22,
  "gauss-sum": 20,
  "gcd": 15,
  "geometric-series": 6,
  "identity-simplification": 8,
  "imaginary-unit": 13,
  "implicit-differentiation": 21,
  "independent-events": 12,
  "infinite-geometric-series": 6,
  "inscribed-angle-theorem": 14,
  "integral-as-area": 22,
  "integration-by-parts": 22,
  "invariant-argument": 20,
  "inverse-functions": 5,
  "law-of-cosines": 8,
  "law-of-sines": 8,
  "lcm": 15,
  "lhopital-rule": 7,
  "limit-at-infinity": 7,
  "limit-by-factoring": 7,
  "limit-by-rationalizing": 7,
  "limits-definition": 7,
  "line-equation": 9,
  "log-change-of-base": 10,
  "log-evaluation": 10,
  "log-exp-inverse": 10,
  "log-integral": 22,
  "log-power-rule": 10,
  "log-product-rule": 10,
  "log-quotient-rule": 10,
  "log-scale-applications": 10,
  "log-solve-exponential": 10,
  "logical-fallacies": 19,
  "midpoint-formula": 9,
  "modular-arithmetic": 15,
  "modulus": 13,
  "mutually-exclusive": 12,
  "natural-log-solving": 10,
  "necessary-sufficient": 19,
  "no-real-solution": 2,
  "nonlinear-systems": 3,
  "one-sided-limits": 7,
  "optimization": 21,
  "parabola-vertex-form": 9,
  "parametric-basics": 17,
  "parametric-derivative": 17,
  "parametric-substitution": 17,
  "pattern-recognition": 6,
  "permutations": 11,
  "perpendicular-lines": 9,
  "piecewise-functions": 5,
  "piecewise-limits": 7,
  "pigeonhole-principle": 20,
  "plane-definition": 18,
  "point-slope-form": 9,
  "polar": 17,
  "polygon-angles": 14,
  "polynomial-division": 4,
  "polynomial-long-division": 4,
  "portfolio-risk": 16,
  "power-rule": 21,
  "power-rule-integration": 22,
  "powers-of-i": 13,
  "present-value": 16,
  "primality": 15,
  "prime-factorization": 15,
  "product-rule": 21,
  "projectile-motion-parametric": 17,
  "proof-by-contradiction": 19,
  "proof-by-induction": 19,
  "pythagorean-identity": 8,
  "pythagorean-theorem": 14,
  "quadratic-complex-roots": 13,
  "quadratic-formula": 1,
  "quadratic-inequality-basic": 2,
  "quadratic-inequality-discriminant": 2,
  "quadratic-inequality-double-root": 2,
  "range": 5,
  "rational-inequality": 2,
  "rational-root-theorem": 4,
  "recursive-sequence": 6,
  "remainder-theorem": 4,
  "rotations": 9,
  "rule-of-72": 16,
  "sampling-without-replacement": 12,
  "second-derivative": 21,
  "sequence-limits": 6,
  "series-convergence": 6,
  "sign-analysis": 2,
  "similar-triangles": 14,
  "similar-triangles-area-ratio": 14,
  "simple-interest": 16,
  "slope": 9,
  "solving-by-roots": 1,
  "special-angles": 8,
  "speed": 17,
  "standard-limits": 7,
  "substitution": 3,
  "synthetic-division": 4,
  "system-classification": 3,
  "tan-definition": 8,
  "taylor-series": 6,
  "three-variable-systems": 3,
  "triangle-angle-sum": 14,
  "triangle-area": 14,
  "triangle-area-coordinates": 9,
  "trig-derivatives": 21,
  "trig-equations": 8,
  "trig-graphs": 8,
  "trig-integral": 22,
  "u-substitution": 22,
  "unit-circle": 8,
  "units-digit-cycles": 20,
  "vector-magnitude": 18,
  "vertical-angles": 14,
  "vertical-line-test": 17,
  "vieta-formulas": 1,
  "word-problems": 1,
}

// Every tag that exists, so the page can say how much of the whole there is
// rather than only how much of it you have touched.
export const TOTAL_SKILLS = Object.keys(SKILL_CHAPTER).length

export function chapterOf(id) { return SKILL_CHAPTER[id] || 0 }

export function chapterMeta(n) {
  return CHAPTERS[n] || { short: "Elsewhere", name: "Elsewhere", cat: "Foundations", icon: "•" }
}

export function chapterColor(n) {
  return CAT_COLOR[chapterMeta(n).cat] || "#8b5e3c"
}

// How many skill tags a chapter has in total, so a chapter point can say
// "4 of 13 touched" instead of pretending four is the whole chapter.
export const CHAPTER_SIZE = (() => {
  const m = {}
  for (const id of Object.keys(SKILL_CHAPTER)) {
    const n = SKILL_CHAPTER[id]
    m[n] = (m[n] || 0) + 1
  }
  return m
})()

// ids grouped by chapter, chapters in reading order. Used by the figure and
// by the index underneath it.
export function groupByChapter(ids) {
  const m = new Map()
  for (const id of ids) {
    const n = chapterOf(id)
    if (!m.has(n)) m.set(n, [])
    m.get(n).push(id)
  }
  return new Map([...m.entries()].sort((a, b) => a[0] - b[0])
    .map(([n, list]) => [n, list.slice().sort()]))
}
