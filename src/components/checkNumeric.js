import { isIt } from "./lang"

// ── Reading a number a person typed ─────────────────────────────────────────
// Grading runs in the browser. There is no server in this project, so a
// numeric answer is compared here and no network call is made to check it,
// which keeps the claim that what a learner does stays in their browser true
// of the code and not only of the running app.
//
// THIS FILE IS THE ONE PLACE THAT DECIDES WHAT A TYPED NUMBER MEANS.
// There were two readers before: the one inside PracticeSession, written
// for the mode where the options are covered, which had been hardened
// against a thousands separator because a gate and a parser disagreeing on
// "10,000" marks the right answer wrong; and the one here, which had not.
// Measured on this one: "10,000" read as ten, "1,000,000" as one, a minus
// sign copied out of a question ("−3", U+2212, which is the character every
// question in this bank is written with) as nothing at all, and "1 000" as
// one. None of those are reachable with today's answers, which are all
// small positive numbers, so nothing was broken for a reader today. Two
// readers of the same thing that are allowed to drift is the defect, and it
// is the defect whether or not it has surfaced yet.
//
// A comma with exactly three digits behind it is a group separator and
// goes; any comma still standing is a decimal point, so "10,000" and "1,5"
// both read the way they were written. The three dashes a keyboard or a
// copy-paste can produce all read as a minus.
//
// AND IN ITALIAN THE COMMA IS THE DECIMAL POINT, ALWAYS. The rule above read
// "0,577", which is exactly how the Italian options print sin 60° to three
// places, as a thousands group: 577, and the right answer cost a life. In
// Italian a comma is never a group separator; the dot is, but only in the
// shape of one (1.250 or 12.500.000, with no leading zero), and any other
// dot is a decimal point typed on a keypad. In English a comma after a
// leading zero is never a group separator either: "0,577" is a decimal
// whichever language the page is in.
export function numeralText(text) {
  const s = String(text).replace(/[−–—]/g, "-").replace(/\s+/g, "")
  if (isIt()) {
    const grouped = /^[-+]?[$£€]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?[^\d.,]*$/.test(s)
    return (grouped ? s.replace(/\.(?=\d{3})/g, "") : s).replace(",", ".")
  }
  return s
    .replace(/(^|[^\d])0,(?=\d)/g, "$10.")
    .replace(/,(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".")
}

// A match is within 0.01 absolute or 1 percent relative, and a plain
// fraction such as 3/4 is parsed before comparing. parseFloat alone stops
// at the "/" and silently returns the numerator.
export function checkNumeric(val, answer) {
  const pf = s => {
    const t = numeralText(s)
    const m = t.match(/^(-?\d+(?:\.\d*)?|-?\.\d+)\/(-?\d+(?:\.\d*)?|-?\.\d+)$/)
    if (m) { const n = parseFloat(m[1]), d = parseFloat(m[2]); if (d !== 0) return n / d }
    return parseFloat(t)
  }
  const uv = pf(val)
  const cv = pf(answer)
  return !isNaN(uv) && !isNaN(cv)
    && (Math.abs(uv - cv) < 0.01 || (Math.abs(cv) > 0 && Math.abs(uv - cv) / Math.abs(cv) < 0.01))
}
