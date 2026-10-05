// ── checkNumeric ─────────────────────────────────────────────────────────────
// Grading runs in the browser. There is no server in this project, so a
// numeric answer is compared here and no network call is made to check it,
// which keeps the claim that what a learner does stays in their browser true
// of the code and not only of the running app.
//
// A match is within 0.01 absolute or 1 percent relative, and a plain fraction
// such as 3/4 is parsed before comparing.
export function checkNumeric(val, answer) {
  const pf = s => {
    const m = String(s).trim().match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/)
    if (m) { const n = parseFloat(m[1]), d = parseFloat(m[2]); if (d !== 0) return n / d }
    return parseFloat(s)
  }
  const uv = pf(String(val).replace(",", "."))
  const cv = pf(String(answer))
  return !isNaN(uv) && !isNaN(cv)
    && (Math.abs(uv - cv) < 0.01 || (Math.abs(cv) > 0 && Math.abs(uv - cv) / Math.abs(cv) < 0.01))
}
