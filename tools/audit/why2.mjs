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
    const why = {}; const wp = gp("why")
    if (wp) for (const p of wp.value.properties) { const k = p.key.type === "Literal" ? p.key.value : p.key.name; why[k] = lit(src.slice(p.value.start, p.value.end)) }
    qs.push({ ch, q: lit(g("q")), why, skill: lit(g("skill")), line: src.slice(0, el.start).split("\n").length })
  }
}
// I. the belief's skill vs the question's skill
const mismatch = new Map()
for (const q of qs) for (const [opt, id] of Object.entries(q.why)) {
  const m = MIS[id]; if (!m) continue
  if (m.skill !== q.skill) {
    const k = `${id} (skill ${m.skill})  ←  ch${q.ch} question skill ${q.skill}`
    mismatch.set(k, (mismatch.get(k) || 0) + 1)
  }
}
console.log(`I. belief skill differs from the question's skill: ${mismatch.size} distinct pairs`)
;[...mismatch].sort().forEach(([k, n]) => console.log(`  ${k}  ×${n}`))
// J. the same belief tagged on two options of one question
let same = 0
for (const q of qs) { const v = Object.values(q.why); const s = new Set(v); if (s.size < v.length) { same++; console.log(`J. ch${q.ch} L${q.line}: same belief on two options — ${q.q.slice(0,50)}`) } }
console.log(`J. questions tagging one belief twice: ${same}`)
