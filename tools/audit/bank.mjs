// Round 92 — the question bank itself: answer, copy and skill integrity.
import path from "path"
import { fileURLToPath, pathToFileURL } from "url"
// tools/audit/<this file> -> the project root is two levels up. Works on any
// machine and on Windows, where a bare path is not a module specifier.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const C = path.join(ROOT, "src", "components") + path.sep
const IMP = f => pathToFileURL(C + f).href
import fs from "fs"
import { createRequire } from "module"
const req = createRequire(pathToFileURL(path.join(ROOT, "package.json")).href)
const acorn = req("acorn"); const jsx = req("acorn-jsx")
const P = acorn.Parser.extend(jsx())
const src = fs.readFileSync(C + "Module.jsx", "utf8")
const ast = P.parse(src, { ecmaVersion: "latest", sourceType: "module" })
let node = null
for (const n of ast.body) if (n.type === "VariableDeclaration" && n.declarations[0].id.name === "PRACTICE_QUESTIONS") { node = n.declarations[0].init; break }
const lit = s => { try { return JSON.parse(s) } catch { return null } }
const strip = s => String(s).replace(/<[^>]+>/g, "")
const norm = s => strip(s).replace(/[−–]/g, "-").replace(/\s+/g, "").toLowerCase()

const SK = new Set()
try { const m = await import(IMP("skillChapters.js"))
  for (const v of Object.values(m)) {
    if (Array.isArray(v)) v.forEach(x => typeof x === "string" && SK.add(x))
    else if (v && typeof v === "object") for (const [k, w] of Object.entries(v)) { SK.add(k); if (Array.isArray(w)) w.forEach(y => typeof y === "string" && SK.add(y)); if (w && typeof w === "object" && w.skills) Object.keys(w.skills).forEach(y => SK.add(y)) }
  } } catch (e) { console.log("skillChapters: " + e.message) }

const qs = []
for (const prop of node.properties) {
  const ch = Number(prop.key.value ?? prop.key.name)
  for (const el of prop.value.elements) {
    const gp = k => el.properties.find(p => (p.key.value ?? p.key.name) === k)
    const g = k => { const p = gp(k); return p ? src.slice(p.value.start, p.value.end) : null }
    const line = src.slice(0, el.start).split("\n").length
    const hp = gp("how")
    qs.push({ ch, line,
      q: lit(g("q")), type: lit(g("type")),
      options: lit((g("options") || "null").replace(/,(\s*\])/, "$1")),
      correct: g("correct") == null ? null : Number(g("correct")),
      explanation: lit(g("explanation")), hint: lit(g("hint")), point: lit(g("point")),
      skill: lit(g("skill")), difficulty: g("difficulty") == null ? null : Number(g("difficulty")),
      how: hp ? src.slice(hp.value.start, hp.value.end) : null,
      viz: !!gp("viz"), why: !!gp("why") })
  }
}
const R = { correctRange: [], dupOpt: [], noExpl: [], noHint: [], noPoint: [], noHow: [], noSkill: [],
            unknownSkill: [], diff: [], boldMiss: [], hintGives: [], dash: [], bang: [], noViz: [], blankOpt: [] }
for (const q of qs) {
  const at = `ch${q.ch} L${q.line}`
  const head = (q.q || "").slice(0, 46)
  if (!Array.isArray(q.options)) { R.blankOpt.push(`${at}: no options — ${head}`); continue }
  if (!(q.correct >= 0 && q.correct < q.options.length)) R.correctRange.push(`${at}: correct=${q.correct} of ${q.options.length} — ${head}`)
  if (q.options.some(o => !String(o).trim())) R.blankOpt.push(`${at}: an option is blank — ${head}`)
  if (new Set(q.options.map(norm)).size !== q.options.length) R.dupOpt.push(`${at}: two options read the same — ${JSON.stringify(q.options)}`)
  if (!q.explanation) R.noExpl.push(`${at}: ${head}`)
  if (!q.hint) R.noHint.push(`${at}: ${head}`)
  if (!q.point) R.noPoint.push(`${at}: ${head}`)
  if (!q.how) R.noHow.push(`${at}: ${head}`)
  if (!q.skill) R.noSkill.push(`${at}: ${head}`)
  else if (SK.size && !SK.has(q.skill)) R.unknownSkill.push(`${at}: skill "${q.skill}" is not in the skills list`)
  if (!(q.difficulty >= 1 && q.difficulty <= 5)) R.diff.push(`${at}: difficulty ${q.difficulty}`)
  if (!q.viz) R.noViz.push(`${at}: no diagram — ${head}`)
  // the explanation should carry the answer, and it is the bold that carries it
  if (q.explanation && q.correct >= 0) {
    const ans = norm(q.options[q.correct])
    const bolds = [...q.explanation.matchAll(/<strong>(.*?)<\/strong>/g)].map(m => norm(m[1]))
    if (ans && ans.length <= 14 && bolds.length && !bolds.some(b => b === ans || b.includes(ans) || ans.includes(b)))
      R.boldMiss.push(`${at}: answer ${JSON.stringify(q.options[q.correct])} is in no bold of the explanation (bolds: ${bolds.slice(0,4).map(b=>JSON.stringify(b)).join(", ")}) — ${head}`)
  }
  // a hint that prints the answer is not a hint
  if (q.hint && q.correct >= 0) {
    const a = norm(q.options[q.correct])
    if (a && a.length >= 2 && norm(q.hint).includes(a) && !norm(q.q).includes(a)) R.hintGives.push(`${at}: the hint contains the answer ${JSON.stringify(q.options[q.correct])} — "${strip(q.hint).slice(0,70)}"`)
  }
  for (const [k, t] of Object.entries({ q: q.q, explanation: q.explanation, hint: q.hint, point: q.point })) {
    if (!t) continue
    if (/[—–]/.test(t)) R.dash.push(`${at} ${k}: dash — "${strip(t).slice(0,70)}"`)
    if (/!/.test(String(t).replace(/\d\s*!|[A-Za-z]\s*!/g, ""))) R.bang.push(`${at} ${k}: "${strip(t).slice(0,70)}"`)
  }
}
console.log(`questions ${qs.length} · skills known to skillChapters ${SK.size}`)
for (const [k, v] of Object.entries(R)) { console.log(`\n${k}: ${v.length}`); v.slice(0, 12).forEach(x => console.log("  " + x)) }
