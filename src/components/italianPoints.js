// ── A POINT IN ITALIAN IS WRITTEN WITH A SEMICOLON ──────────────────────────
// The chapters were written in English, where "(2, 1)" is a point, and
// translated sentence by sentence. In Italian the comma is the decimal
// mark, so "(2,1)" reads as two point one in brackets and the school
// writes a point as (2; 1). The coordinates sit in a hundred places across
// the slides, inside figures, sliders and sentences, many of them shared by
// both languages, so they are rewritten where they are shown instead: in
// Italian, inside a chapter slide, a bracket holding two or three whole
// numbers and nothing else is written with semicolons.
//
// Left alone: anything right after a letter, a digit or a mark that makes
// it an argument rather than a point ("f(2, 3)", "C(5,2)", "mcd(12, 18)",
// "x^(1,2)"), right after a bracket or a times sign, where "(0,6)" is a
// factor and the comma is a decimal ("2(0,6)(0,8)"), and a sentence that is
// talking about the comma itself.

const RE = /(^|[^A-Za-z0-9_^/()\]·×\u00c0-\u024f'’])\((\s*[−-]?\d+)\s*,\s*([−-]?\d+)(?:\s*,\s*([−-]?\d+))?\s*\)(?![⁰¹²³⁴⁵⁶⁷⁸⁹])/g

export function italianPoint(text) {
  if (!text || text.indexOf("(") < 0 || text.indexOf(",") < 0) return text
  if (/virgola/i.test(text)) return text
  // "(0,001)²" and "((1,00583)" are decimals: a power right after the
  // bracket, a bracket right before it, or a part with a leading zero
  // ("001") is never a coordinate.
  return text.replace(RE, (m, pre, a, b, c) =>
    /^[−-]?0\d/.test(b) || (c && /^[−-]?0\d/.test(c)) ? m
      : `${pre}(${a.trim()}; ${b}${c ? `; ${c}` : ""})`)
}

// ── AND A THOUSAND IS WRITTEN WITH A DOT ────────────────────────────────────
// "8! = 40,320" is forty thousand in English and forty point three two in
// Italian. A grouping is rewritten only where it cannot be an Italian
// decimal: two or more groups ("3,628,800") or a euro sign in front
// ("€7,612", "€1,000.00"). One group alone ("2,718", "40,320") is what an
// Italian decimal looks like too, so those are fixed where they are
// written, and a number inside a list ("32,64,128") is left alone.
const GROUP_RE = /(^|[^0-9.,])(€?)([1-9]\d{0,2}(?:,\d{3})+)(\.\d+)?(?![0-9]|,\d)/g
export function italianNumber(text) {
  if (!text || text.indexOf(",") < 0) return text
  return text.replace(GROUP_RE, (m, pre, eur, int, dec) => {
    const groups = int.split(",")
    if (!eur && groups.length === 2) return m
    return `${pre}${eur}${groups.join(".")}${dec ? "," + dec.slice(1) : ""}`
  })
}

// ── AND A DECIMAL IS WRITTEN WITH A COMMA ───────────────────────────────────
// Readouts computed on the page ("0.5", "x = −1.1", "Periodo = 2.00") are
// English decimals. They become "0,5". Three decimals after a lead that is
// not zero ("1.250") is left alone, because in Italian that is how a
// thousand is grouped, and a number after a letter or inside a dotted run
// ("1.2.3", "v1.5") is not a decimal.
const DEC_RE = /(^|[^0-9.,A-Za-z_\u00c0-\u024f])([−-]?\d+)\.(\d+)(?![0-9]|[.,]\d)/g
export function italianDecimal(text) {
  if (!text || text.indexOf(".") < 0) return text
  return text.replace(DEC_RE, (m, pre, int, dec) => {
    if (dec.length === 3 && !/^[−-]?0$/.test(int)) return m
    return `${pre}${int},${dec}`
  })
}

// A point whose coordinates were decimals: "(2.4, 3.2)" has just become
// "(2,4, 3,2)", which is unreadable. The separator between the two becomes
// the semicolon.
const DECPT_RE = /(^|[^A-Za-z0-9_^/)\]·×\u00c0-\u024f'’])\(([−-]?\d+(?:,\d+)?), ([−-]?\d+(?:,\d+)?)(?:, ([−-]?\d+(?:,\d+)?))?\)/g
// A run of decimals in a sentence is separated the same way: "0,9, 0,99,
// 0,999" reads as nonsense, "0,9; 0,99; 0,999" does not.
const DECRUN_RE = /(\d,\d+), (?=[−-]?\d+,\d|…)/g
export function decimalPoint(text) {
  if (!text || text.indexOf(", ") < 0) return text
  text = text.replace(DECRUN_RE, "$1; ")
  return text.replace(DECPT_RE, (m, pre, a, b, c) =>
    (a + b + (c || "")).includes(",") ? `${pre}(${a}; ${b}${c ? `; ${c}` : ""})` : m)
}

function fix(node) {
  const v = node.nodeValue
  const w = decimalPoint(italianDecimal(italianNumber(italianPoint(v))))
  if (w !== v) node.nodeValue = w
}

function walk(root) {
  const it = document.createTreeWalker(root, 4)   // 4 is NodeFilter.SHOW_TEXT
  let n
  while ((n = it.nextNode())) fix(n)
}

// Watches every chapter slide on the page while the page is in Italian.
// Returns the function that stops it.
export function installItalianPoints() {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {}
  const inSlide = n => {
    const el = n.nodeType === 1 ? n : n.parentElement
    return !!(el && el.closest && el.closest(".kaus-slide"))
  }
  const obs = new MutationObserver(list => {
    for (const m of list) {
      if (m.type === "characterData") { if (inSlide(m.target)) fix(m.target) }
      else for (const n of m.addedNodes) {
        if (n.nodeType === 3) { if (inSlide(n)) fix(n) }
        else if (n.nodeType === 1 && (inSlide(n) || n.querySelector?.(".kaus-slide"))) walk(n)
      }
    }
  })
  obs.observe(document.body, { subtree: true, childList: true, characterData: true })
  document.querySelectorAll(".kaus-slide").forEach(walk)
  return () => obs.disconnect()
}
