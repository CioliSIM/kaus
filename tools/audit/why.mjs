// Round 92 — integrity of the belief map: every tag must be a real option of a
// real question, every id must exist, every entry must be reachable.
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

const MIS = (await import(IMP("misconceptions.js"))).MISCONCEPTIONS

const lit = s => { try { return JSON.parse(s) } catch { return null } }
const qs = []
for (const prop of node.properties) {
  const ch = Number(prop.key.value ?? prop.key.name)
  for (const el of prop.value.elements) {
    const gp = k => el.properties.find(p => (p.key.value ?? p.key.name) === k)
    const g = k => { const p = gp(k); return p ? src.slice(p.value.start, p.value.end) : null }
    const optsRaw = g("options")
    const options = optsRaw ? lit(optsRaw.replace(/,(\s*\])/, "$1")) : null
    const why = {}
    const wp = gp("why")
    if (wp) for (const p of wp.value.properties) {
      const k = p.key.type === "Literal" ? p.key.value : p.key.name
      why[k] = lit(src.slice(p.value.start, p.value.end))
    }
    qs.push({ ch, q: lit(g("q")) ?? (g("q") || "").slice(0, 60), options, correct: Number(g("correct")),
              why, hasWhy: !!wp, skill: lit(g("skill")), line: src.slice(0, el.start).split("\n").length })
  }
}

const P1 = [], P2 = [], P3 = [], P4 = []
const offered = new Set()
let wrongTotal = 0, tagged = 0, fullyTagged = 0
for (const q of qs) {
  if (!Array.isArray(q.options)) { P4.push(`ch${q.ch} L${q.line}: options unreadable — ${String(q.q).slice(0,50)}`); continue }
  const wrong = q.options.filter((_, i) => i !== q.correct)
  wrongTotal += wrong.length
  let t = 0
  for (const [k, v] of Object.entries(q.why)) {
    if (!q.options.includes(k)) P1.push(`ch${q.ch} L${q.line}: why key ${JSON.stringify(k)} is not an option of "${String(q.q).slice(0,45)}" — options ${JSON.stringify(q.options)}`)
    else if (q.options[q.correct] === k) P2.push(`ch${q.ch} L${q.line}: why key ${JSON.stringify(k)} IS the correct answer of "${String(q.q).slice(0,45)}"`)
    else t++
    if (typeof v !== "string" || !MIS[v]) P3.push(`ch${q.ch} L${q.line}: belief id ${JSON.stringify(v)} is not in the catalogue`)
    else offered.add(v)
  }
  tagged += t
  if (t === wrong.length && wrong.length) fullyTagged++
}

console.log(`questions ${qs.length} · wrong options ${wrongTotal} · tagged ${tagged} · fully tagged ${fullyTagged}`)
console.log(`catalogue entries ${Object.keys(MIS).length} · offered by ≥1 question ${offered.size}`)

const show = (title, arr) => { console.log(`\n${title}: ${arr.length}`); arr.slice(0, 40).forEach(x => console.log("  " + x)) }
show("A. why keys that match no option (the tag can never fire)", P1)
show("B. why keys that are the correct answer", P2)
show("C. belief ids not in the catalogue", P3)
show("D. questions whose options could not be read", P4)

const orphan = Object.keys(MIS).filter(id => !offered.has(id))
show("E. catalogue entries no question offers", orphan)

const shape = []
for (const [id, m] of Object.entries(MIS)) {
  for (const k of ["you", "but", "skill", "fix"]) if (!m[k]) shape.push(`${id}: missing ${k}`)
  if (m.fix) {
    if (!(m.fix.mod >= 1 && m.fix.mod <= 22)) shape.push(`${id}: fix.mod ${m.fix.mod} out of range`)
    if (typeof m.fix.slide !== "number") shape.push(`${id}: fix.slide is ${typeof m.fix.slide}`)
    if (!m.fix.what) shape.push(`${id}: fix.what empty`)
  }
  if (m.you && /^(weak|poor|bad|struggles)/i.test(m.you)) shape.push(`${id}: 'you' reads as a grade`)
  if (m.you && !/^[A-Z“"]/.test(m.you)) shape.push(`${id}: 'you' does not start with a capital`)
  if (m.but && !/[.?]$/.test(m.but.trim())) shape.push(`${id}: 'but' does not end in a full stop`)
  if (m.you && /—|–/.test(m.you + " " + m.but)) shape.push(`${id}: em or en dash in learner-facing copy`)
  if (m.you && /!/.test(m.you + " " + m.but)) shape.push(`${id}: exclamation mark in learner-facing copy`)
}
show("F. shape and voice problems in the catalogue", shape)

// the fix should point at a chapter that actually offers the belief
const byId = {}
for (const q of qs) for (const v of Object.values(q.why)) (byId[v] ||= new Set()).add(q.ch)
const farFix = []
for (const [id, chs] of Object.entries(byId)) {
  const m = MIS[id]; if (!m || !m.fix) continue
  if (!chs.has(m.fix.mod)) farFix.push(`${id}: offered in ch ${[...chs].join(",")} but fix points at ch ${m.fix.mod}`)
}
show("G. fix points at a chapter that never offers the belief", farFix)

const seen = new Map(), dup = []
for (const [id, m] of Object.entries(MIS)) {
  const k = (m.you || "").toLowerCase().replace(/[^a-z0-9]/g, "")
  if (seen.has(k)) dup.push(`${id} says the same as ${seen.get(k)}`); else seen.set(k, id)
}
show("H. two entries with the same sentence", dup)
