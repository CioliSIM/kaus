// Round 92 — every arithmetic claim written in prose, evaluated.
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
const MIS = (await import(IMP("misconceptions.js"))).MISCONCEPTIONS

const texts = []   // { where, text }
for (const [id, m] of Object.entries(MIS)) {
  texts.push({ where: `belief ${id}.you`, text: m.you })
  texts.push({ where: `belief ${id}.but`, text: m.but })
  if (m.fix?.what) texts.push({ where: `belief ${id}.fix`, text: m.fix.what })
}
const src = fs.readFileSync(C + "Module.jsx", "utf8")
const ast = P.parse(src, { ecmaVersion: "latest", sourceType: "module" })
let node = null
for (const n of ast.body) if (n.type === "VariableDeclaration" && n.declarations[0].id.name === "PRACTICE_QUESTIONS") { node = n.declarations[0].init; break }
const lit = s => { try { return JSON.parse(s) } catch { return null } }
for (const prop of node.properties) {
  const ch = Number(prop.key.value ?? prop.key.name)
  for (const el of prop.value.elements) {
    const gp = k => el.properties.find(p => (p.key.value ?? p.key.name) === k)
    const line = src.slice(0, el.start).split("\n").length
    for (const k of ["explanation", "hint"]) {
      const p = gp(k); if (!p) continue
      const v = lit(src.slice(p.value.start, p.value.end)); if (v) texts.push({ where: `ch${ch} L${line} ${k}`, text: v })
    }
    const hp = gp("how")
    if (hp) { const raw = src.slice(hp.value.start, hp.value.end)
      for (const mm of raw.matchAll(/"((?:[^"\\]|\\.)*)"/g)) { const v = lit('"' + mm[1] + '"'); if (v && v.length > 12) texts.push({ where: `ch${ch} L${line} how`, text: v }) } }
  }
}

const clean = s => s.replace(/<[^>]+>/g, "").replace(/[−–]/g, "-").replace(/×/g, "*").replace(/÷/g, "/").replace(/·/g, "*").replace(/,(?=\d{3}\b)/g, "")
// A op B ( op C ... ) = R   with + - * / and factorials, no letters around
const EXPR = /(?<![\w.√^)])(-?(?:\d+(?:\.\d+)?!?)(?:\s*[-+*/]\s*(?:-?\d+(?:\.\d+)?!?)){1,5})\s*=\s*(-?\d+(?:\.\d+)?)(?![\w.%°/^²³])/g
const fact = n => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r }
const bad = []
let checked = 0
for (const { where, text } of texts) {
  const t = clean(String(text))
  for (const m of t.matchAll(EXPR)) {
    let e = m[1]
    if (/\d!/.test(e)) e = e.replace(/(\d+)!/g, (_, d) => String(fact(Number(d))))
    let v
    try { v = Function(`"use strict";return (${e})`)() } catch { continue }
    if (!Number.isFinite(v)) continue
    checked++
    const r = Number(m[2])
    const dec = (m[2].split(".")[1] || "").length
    const tol = dec ? 0.5 * Math.pow(10, -dec) + 1e-12 : 1e-9
    if (Math.abs(v - r) > tol && Math.abs(v - r) > Math.abs(r) * 1e-9) {
      bad.push(`${where}: "${m[0]}"  → ${e} is ${v}`)
    }
  }
}
console.log(`arithmetic claims checked: ${checked}`)
console.log(`claims that do not hold: ${bad.length}`)
bad.forEach(b => console.log("  " + b))
