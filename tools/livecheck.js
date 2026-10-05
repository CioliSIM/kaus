// livecheck.js — Round 21 (2026-09-19)
//
// Paste this into the browser console while Delta is running (or eval it from a
// browser-automation tool). It installs a diagnostic harness that inspects the
// LIVE page, which is the one class of defect no static analysis of the source
// can reach: what actually overflows, what is actually clipped, what colour a
// word actually ends up being once six nested translucent backgrounds have been
// composited under it.
//
// Built after a round where I diagnosed a layout bug from the source, shipped a
// fix, and made it worse. The real cause (a bottom bar with no max-height, taller
// than a short window) was visible in one measurement and invisible in the code.
//
// API once installed:
//   __scan()        -> findings for the visible slide (or pass an element)
//   __advance()     -> click through to the next slide, answering if gated
//   __sweep(n)      -> scan + advance, n times, returns the whole run
//   __enter(title)  -> from Home, open a module and start Learn
//
// WHAT IT CHECKS, and why each one is here:
//   ARTEFACT         "NaN", "undefined", "[object Object]", "(dark)=>" rendered
//                    as visible text. These are the runtime failures that compile
//                    perfectly (an explanation that became a function and was not
//                    unwrapped at one call site).
//   OFFSCREEN-X      anything whose box leaves the viewport horizontally.
//   CLIPPED-X/Y      a box with overflow:hidden whose content does not fit. The
//                    decorative blur blobs the project uses everywhere are
//                    excluded, otherwise every card reports one.
//   TINY-PROSE       a run of real prose below 14px. The slide-craft floor is
//                    1.15rem; small mono eyebrows are legitimate, long sentences
//                    at 13px are not.
//   TINY-SVG-TEXT    <text> below 11.5px. The floor for labels inside figures.
//   CONTRAST         text below WCAG AA against its REAL composited background.
//                    Compositing matters: reading rgba(200,96,42,0.05) as if it
//                    were solid orange invents a dozen failures that do not exist.
//   OVERLAY-STACK    more than one fixed overlay alive at once, which is how two
//                    coach bars end up talking over each other.
//   OVERLAY-TOO-TALL a fixed overlay taller than the window it is pinned to.

window.__errs = []
if (!window.__errHook) {
  window.__errHook = 1
  const oe = console.error, ow = console.warn
  console.error = function (...a) { window.__errs.push({ lvl: "error", m: a.map(String).join(" ").slice(0, 180) }); return oe.apply(this, a) }
  console.warn  = function (...a) { window.__errs.push({ lvl: "warn",  m: a.map(String).join(" ").slice(0, 180) }); return ow.apply(this, a) }
  addEventListener("error", e => window.__errs.push({ lvl: "uncaught", m: String(e.message).slice(0, 180) }))
}

window.__sleep = ms => new Promise(r => setTimeout(r, ms))
window.__label = () => { const m = (document.body.innerText || "").match(/(\d+)\s*\/\s*(\d+)/); return m ? m[0] : "?" }

// React 18 keeps a component's props on the DOM node under __reactProps$<hash>.
// That is how we find what is actually clickable: the cards are motion.divs with
// no cursor:pointer and no role, so there is nothing in the CSS to go on.
window.__propsOf    = el => { const k = Object.keys(el).find(k => k.startsWith("__reactProps$")); return k ? el[k] : null }
window.__clickableUp = el => { let n = el; for (let i = 0; i < 12 && n; i++) { const p = window.__propsOf(n); if (p && typeof p.onClick === "function") return n; n = n.parentElement } return null }

// The visible slide, not the whole page: every slide you have visited is still
// mounted (Round 16) and scanning all of them at once buries the real findings.
window.__slideRoot = function () {
  const h = [...document.querySelectorAll("div")].find(d =>
    getComputedStyle(d).maxWidth === "720px" && d.children.length > 0 && d.offsetParent !== null)
  if (!h) return null
  return [...h.children].find(c => getComputedStyle(c).display !== "none") || h
}

// ── colour ──────────────────────────────────────────────────────────────────
window.__rgba = c => { const m = (c || "").match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null }
window.__bgOf = function (el) {
  const stack = []; let n = el
  while (n && n !== document.documentElement) {
    const c = window.__rgba(getComputedStyle(n).backgroundColor)
    if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break }
    n = n.parentElement
  }
  stack.push([255, 255, 255, 1])
  let out = stack[stack.length - 1].slice(0, 3)
  for (let i = stack.length - 2; i >= 0; i--) { const f = stack[i], a = f[3]; out = [0, 1, 2].map(j => f[j] * a + out[j] * (1 - a)) }
  return "rgb(" + out.map(v => Math.round(v)).join(",") + ")"
}
window.__lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null
  const a = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) })
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2] }

// A blurred, absolutely positioned, text-free element is one of the project's
// corner glows. It is SUPPOSED to be clipped, and flagging it drowns everything.
window.__decorative = el => {
  const cs = getComputedStyle(el)
  return (cs.position === "absolute" || cs.position === "fixed") &&
         (cs.filter !== "none" || cs.pointerEvents === "none") &&
         !(el.innerText || "").trim()
}

window.__scan = function (root) {
  root = root || window.__slideRoot() || document.body
  const out = []
  const add = (kind, el, info) => out.push({ kind, tag: el.tagName,
    text: (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 70), ...info })
  const vw = innerWidth, txt = root.innerText || ""

  for (const bad of ["NaN", "undefined", "[object Object]", "(dark)=>", "=> {", "Infinity"]) {
    const i = txt.indexOf(bad)
    if (i >= 0) out.push({ kind: "ARTEFACT", token: bad, ctx: txt.slice(Math.max(0, i - 60), i + 60).replace(/\s+/g, " ") })
  }

  for (const el of root.querySelectorAll("*")) {
    const cs = getComputedStyle(el)
    if (cs.display === "none" || cs.visibility === "hidden") continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) continue
    if (!window.__decorative(el) && (r.right > vw + 2 || r.left < -2)) add("OFFSCREEN-X", el, { left: Math.round(r.left), right: Math.round(r.right), vw })
    if (cs.overflow === "hidden" || cs.overflowX === "hidden" || cs.overflowY === "hidden") {
      const kids = [...el.querySelectorAll("*")].filter(c => !window.__decorative(c))
      const pr = r
      const spill = kids.some(c => { const cr = c.getBoundingClientRect(); return cr.width > 0 && (cr.right > pr.right + 2 || cr.left < pr.left - 2) })
      if (spill && el.scrollWidth > el.clientWidth + 3) add("CLIPPED-X", el, { sw: el.scrollWidth, cw: el.clientWidth })
      if (el.scrollHeight > el.clientHeight + 4 && (el.innerText || "").trim() && cs.overflowY !== "auto" && cs.overflowY !== "scroll")
        add("CLIPPED-Y", el, { sh: el.scrollHeight, ch: el.clientHeight })
    }
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(" ").trim()
    if (own.length > 45) {
      const fs = parseFloat(cs.fontSize)
      if (fs < 14) add("TINY-PROSE", el, { px: Math.round(fs * 10) / 10 })
      const f = window.__lum(cs.color), b = window.__lum(window.__bgOf(el))
      if (f !== null && b !== null) {
        const cr = (Math.max(f, b) + 0.05) / (Math.min(f, b) + 0.05)
        if (cr < 4.5 && fs < 24) add("CONTRAST", el, { ratio: Math.round(cr * 100) / 100, px: Math.round(fs), color: cs.color, bg: window.__bgOf(el) })
      }
    }
  }

  for (const t of root.querySelectorAll("svg text")) {
    const fs = parseFloat(getComputedStyle(t).fontSize)
    if (fs < 11.5) out.push({ kind: "TINY-SVG-TEXT", text: (t.textContent || "").slice(0, 40), px: Math.round(fs * 10) / 10 })
  }

  const ov = [...document.querySelectorAll("div")].filter(e => {
    const c = getComputedStyle(e); return c.position === "fixed" && +c.zIndex >= 150 && e.getBoundingClientRect().height > 0 })
  if (ov.length > 1) out.push({ kind: "OVERLAY-STACK", count: ov.length })
  ov.forEach(e => { const r = e.getBoundingClientRect(); if (r.height > innerHeight - 8) out.push({ kind: "OVERLAY-TOO-TALL", h: Math.round(r.height), vh: innerHeight }) })

  const seen = new Set(), uniq = []
  for (const x of out) { const k = x.kind + "|" + (x.text || x.ctx || x.token || "") + "|" + (x.px || x.ratio || "")
    if (!seen.has(k)) { seen.add(k); uniq.push(x) } }
  return uniq
}

// ── driving the app ─────────────────────────────────────────────────────────
window.__BAD  = /back to modules|^back$|practice|^learn$|skills|home|start over|resume|dark|light|sound|mute/i
window.__NEXT = /^(continue|let'?s start|next|got it|begin|start|onward|keep going)\b|→\s*$/i

window.__advance = async function () {
  const root = window.__slideRoot(); if (!root) return null
  const before = window.__label()
  const vis = () => [...root.querySelectorAll("button")].filter(b =>
    b.offsetParent !== null && b.getBoundingClientRect().height > 0 && !window.__BAD.test((b.innerText || "").trim()))
  let b = vis().find(x => window.__NEXT.test((x.innerText || "").trim()))
  if (b) { b.scrollIntoView({ block: "center" }); await window.__sleep(200); b.click(); await window.__sleep(1000)
           if (window.__label() !== before) return "next" }
  // the slide gates Continue behind its question: answer it by trying the options
  for (const o of vis().slice(0, 16)) {
    if (window.__NEXT.test((o.innerText || "").trim())) continue
    o.scrollIntoView({ block: "center" }); await window.__sleep(110); o.click(); await window.__sleep(400)
    b = vis().find(x => window.__NEXT.test((x.innerText || "").trim()))
    if (b) { b.scrollIntoView({ block: "center" }); await window.__sleep(200); b.click(); await window.__sleep(1000)
             if (window.__label() !== before) return "answered" }
  }
  return null
}

window.__sweep = async function (max) {
  const res = []
  for (let k = 0; k < (max || 12); k++) {
    await window.__sleep(850)
    const label = window.__label(), f = window.__scan()
    res.push({ slide: label, n: f.length, f: f.slice(0, 10) })
    if (!(await window.__advance())) { res.push({ slide: label, STUCK: true }); break }
  }
  return res
}

"livecheck installed"
