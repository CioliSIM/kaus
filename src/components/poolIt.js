// ── THE QUESTION BANK IN ITALIAN, LAID OVER THE ENGLISH ─────────────────────
//
// A question's English text is its identity: the reader's record, the
// freshness memory, the belief tags (keyed on the option texts) and every
// repair all key on it. So a translated chapter does not replace a single
// field of pool/chN.js. It sits beside it in pool-it/chN.js, and the places
// that SHOW a question ask here for the words in the reader's language. The
// logic underneath never sees an Italian string.
//
// pool-it/chN.js exports IT, line for line with pool/chN.js. Each entry
// carries `k`, the start of the English question, and an entry whose `k`
// does not match is ignored (the question stays English) rather than
// putting one question's words on another.

import { L, isIt, LANG_EVT } from "./lang"

const BY_Q = new Map()       // English question text -> Italian entry
const POINT = new Map()      // English point -> Italian point
const tried = new Map()      // chapter -> promise

async function fetchIt(k) {
  const m = await import(`./pool-it/ch${k}.js`)
  return (m && m.IT) || []
}

// Lays one chapter's Italian over its English. Called with the English list
// so each entry can be checked against the question it claims to be.
function register(en, it) {
  en.forEach((q, i) => {
    const t = it[i]
    if (!q || !t || !q.q || typeof t.k !== "string" || !q.q.startsWith(t.k)) {
      if (t && q && q.q && !String(q.q).startsWith(t.k)) console.warn("[poolIt] out of step at", i, t.k)
      return
    }
    const optMap = {}
    if (Array.isArray(t.options) && Array.isArray(q.options)) {
      q.options.forEach((o, j) => { if (t.options[j] != null) optMap[o] = t.options[j] })
    }
    BY_Q.set(q.q, { ...t, optMap })
    if (q.point && t.point) POINT.set(q.point, t.point)
  })
}

// Fetch a chapter's Italian if there is one. Never rejects: a chapter that
// has not been translated simply has nothing here.
export function ensureItalianPool(k, en) {
  const n = Number(k)
  if (tried.has(n)) return tried.get(n)
  const p = fetchIt(n).then(it => { if (en) register(en, it); return it }).catch(() => [])
  tried.set(n, p)
  return p
}
// The English list arrives after the Italian was asked for in some paths,
// so registration can also be asked for on its own.
export function registerItalianPool(k, en) {
  const p = tried.get(Number(k))
  return p ? p.then(it => register(en, it)) : Promise.resolve()
}

const entry = q => (isIt() && q && q.q) ? BY_Q.get(q.q) || null : null

// ── What the screens ask ────────────────────────────────────────────────────
export function hasItalian(q) { return !!(q && q.q && BY_Q.has(q.q)) }
export function tQ(q) { const e = entry(q); return e && e.q ? L(q.q, e.q) : q && q.q }
export function tQText(text) { const e = isIt() && BY_Q.get(text); return e && e.q ? L(text, e.q) : text }
// AN OPTION THAT IS A BARE NUMBER IS SHOWN THE WAY A PERSON WRITES IT.
// The bank stores a rounded decimal to six places ("0.833333"), which on a
// button reads as a calculator display. Six places or more are shown as
// four after an approximately-equals sign, every option of a question gets
// the same treatment so none stands out, and in Italian the point is a
// comma. Only the display changes: the stored text is still the identity.
const BARE_NUM = /^-?\d+(\.\d+)?$/
// A POINT IN ITALIAN IS WRITTEN WITH A SEMICOLON. With the decimal comma,
// "(1,5)" is one number, one and a half, in brackets; the point the English
// bank means is "(1; 5)". Options, picture labels and text all go through
// this when the page is in Italian.
const POINT_RE = /^\(\s*[−-]?\d+(?:\.\d+)?(?:\s*,\s*[−-]?\d+(?:\.\d+)?){1,2}\s*\)$/
export function pointShown(s) {
  if (!isIt() || typeof s !== "string" || !POINT_RE.test(s.trim())) return s
  return "(" + s.trim().slice(1, -1).split(",").map(x => x.trim().replace(".", ",")).join("; ") + ")"
}
// AND A THOUSAND IS WRITTEN WITH A DOT. "39,916,800" and "€8,954" are
// English groupings, and with the decimal comma "34,650" reads as thirty
// four and a bit. Options in that shape are written the Italian way, the
// euro after the amount as everywhere else in the Italian pages.
const GROUPED_RE = /^(€)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?$/
function groupedShown(s) {
  const m = GROUPED_RE.exec(s.trim())
  if (!m || (!m[1] && !m[2].includes(","))) return null
  const int = m[2].replace(/,/g, ".")
  const dec = m[3] ? "," + m[3].slice(1) : ""
  return m[1] ? `${int}${dec} €` : `${int}${dec}`
}
function numShown(s) {
  if (typeof s === "string" && POINT_RE.test(s.trim())) return pointShown(s)
  if (typeof s === "string" && isIt()) { const g = groupedShown(s); if (g) return g }
  if (typeof s !== "string" || !BARE_NUM.test(s)) return s
  const dec = s.split(".")[1] || ""
  let t = dec.length >= 6 ? "\u2248 " + String(Number(Number(s).toFixed(4))) : s
  if (isIt()) t = t.replace(".", ",")
  return t
}
export function tOpt(q, opt) {
  const e = entry(q)
  const v = e && e.optMap[opt]
  return v != null ? L(String(opt), numShown(v)) : numShown(opt)
}
export function tOptOf(qText, opt) {
  const e = isIt() && BY_Q.get(qText)
  const v = e && e.optMap[opt]
  return v != null ? L(String(opt), numShown(v)) : numShown(opt)
}
export function tField(q, f) {
  const e = entry(q)
  const v = e && e[f]
  return v != null && q[f] != null ? L(q[f], v) : q && q[f]
}
export function tFieldOf(qText, f, en) {
  const e = isIt() && BY_Q.get(qText)
  const v = e && e[f]
  return v != null && en != null ? L(en, v) : en
}
export function tPoint(text) {
  const v = isIt() && POINT.get(text)
  return v ? L(text, v) : text
}

// The how block: arrays by position, objects by key, strings replaced. The
// formula stays as written, mathematics reads the same in both languages.
function lay(en, it) {
  if (it == null) return en
  if (typeof en === "string") return typeof it === "string" ? L(en, it) : en
  if (Array.isArray(en)) return en.map((x, i) => lay(x, Array.isArray(it) ? it[i] : null))
  if (en && typeof en === "object") {
    const out = { ...en }
    for (const key of Object.keys(en)) if (it[key] != null && key !== "formula" && key !== "color") out[key] = lay(en[key], it[key])
    return out
  }
  return en
}
export function tHow(q) {
  const e = entry(q)
  return e && e.how && q.how ? lay(q.how, e.how) : q && q.how
}
// The picture's labels, matched by their English text.
export function tViz(q) {
  const e = entry(q)
  if (!q || !q.viz) return q && q.viz
  if (!e || !e.marks) return isIt() ? pointLabels(q.viz) : q.viz
  const out = { ...q.viz }
  const M = e.marks
  for (const [k, v] of Object.entries(q.viz)) {
    if (Array.isArray(v)) out[k] = v.map(m => (m && typeof m === "object" && m.label && M[m.label]) ? { ...m, label: M[m.label] } : m)
    // A picture's own words that are not in a list: a note under it, the two
    // regions of an implication, the boxes of a contradiction, and a small
    // table of side labels. `kind` and `dot` are switches, never words.
    else if (typeof v === "string" && k !== "kind" && k !== "dot" && M[v]) out[k] = M[v]
    else if (v && typeof v === "object") {
      const o = { ...v }; let hit = false
      for (const [kk, vv] of Object.entries(v)) if (typeof vv === "string" && M[vv]) { o[kk] = M[vv]; hit = true }
      if (hit) out[k] = o
    }
  }
  return pointLabels(out)
}
// Every label in a picture's lists that is a bare point, written the
// Italian way. A label the marks table already translated is left alone.
function pointLabels(viz) {
  let out = viz
  for (const [k, v] of Object.entries(viz)) {
    if (!Array.isArray(v)) continue
    let hit = false
    const next = v.map(m => {
      if (m && typeof m === "object" && typeof m.label === "string") {
        const p = pointShown(m.label)
        if (p !== m.label) { hit = true; return { ...m, label: p } }
      }
      return m
    })
    if (hit) { if (out === viz) out = { ...viz }; out[k] = next }
  }
  return out
}

// Switching to Italian with chapters already in memory: fetch their Italian
// too. poolLoad hands its cache over through this hook.
let cachedChapters = () => []
export function watchCachedChapters(fn) { cachedChapters = fn }
try {
  window.addEventListener(LANG_EVT, () => {
    if (!isIt()) return
    for (const [k, en] of cachedChapters()) ensureItalianPool(k, en)
  })
} catch { /* no window in a test */ }
