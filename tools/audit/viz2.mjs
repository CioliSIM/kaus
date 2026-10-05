// Round 92 — the non-plot diagrams: does the picture agree with the answer?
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
const num = s => { const t = String(s).replace(/[−–]/g, "-").replace(/,(?=\d{3}\b)/g, "").trim(); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN }
const seqBad = [], nlBad = [], hlBad = [], other = []
for (const prop of node.properties) {
  const ch = Number(prop.key.value ?? prop.key.name)
  for (const el of prop.value.elements) {
    const gp = k => el.properties.find(p => (p.key.value ?? p.key.name) === k)
    const g = k => { const p = gp(k); return p ? src.slice(p.value.start, p.value.end) : null }
    const vp = gp("viz"); if (!vp) continue
    const line = src.slice(0, el.start).split("\n").length
    const raw = src.slice(vp.value.start, vp.value.end)
    let v; try { v = Function(`"use strict";return (${raw})`)() } catch { other.push(`ch${ch} L${line}: viz will not evaluate`); continue }
    const q = lit(g("q")) || ""
    const options = lit((g("options") || "null").replace(/,(\s*\])/, "$1"))
    const correct = Number(g("correct"))
    const ans = Array.isArray(options) && Number.isFinite(correct) ? options[correct] : null

    if (v.kind === "sequence") {
      const t = v.terms || []
      for (const h of v.highlight || []) if (!(h >= 0 && h < t.length)) hlBad.push(`ch${ch} L${line}: highlight ${h} outside ${t.length} terms`)
      // a single highlighted term is normally the answer the question asks for
      if ((v.highlight || []).length === 1 && ans != null) {
        const a = num(ans), h = t[v.highlight[0]]
        if (Number.isFinite(a) && typeof h === "number" && Math.abs(a - h) > 1e-9)
          seqBad.push(`ch${ch} L${line}: highlighted term ${h} but the answer is ${JSON.stringify(ans)} — "${q.slice(0,52)}"`)
      }
    }
    if (v.kind === "numberline") {
      const lo = v.xmin ?? -10, hi = v.xmax ?? 10
      for (const p of v.points || []) if (!(p.x >= lo && p.x <= hi)) nlBad.push(`ch${ch} L${line}: point x=${p.x} outside [${lo},${hi}]`)
      for (const iv of v.intervals || []) {
        if (iv.from != null && !(iv.from >= lo && iv.from <= hi)) nlBad.push(`ch${ch} L${line}: interval from ${iv.from} outside [${lo},${hi}]`)
        if (iv.to != null && !(iv.to >= lo && iv.to <= hi)) nlBad.push(`ch${ch} L${line}: interval to ${iv.to} outside [${lo},${hi}]`)
        if (iv.from != null && iv.to != null && iv.from > iv.to) nlBad.push(`ch${ch} L${line}: interval runs backwards ${iv.from} → ${iv.to}`)
      }
    }
    if (v.kind === "unitcircle" && typeof v.angle === "number" && !(v.angle >= -720 && v.angle <= 720)) other.push(`ch${ch} L${line}: unit-circle angle ${v.angle}`)
    if (v.kind === "probability") {
      const ps = [v.p, v.pA, v.pB].filter(x => typeof x === "number")
      for (const x of ps) if (!(x >= 0 && x <= 1)) other.push(`ch${ch} L${line}: probability ${x} outside [0,1]`)
    }
    if (v.kind === "triangle") {
      const S = [v.a, v.b, v.c].filter(x => typeof x === "number")
      if (S.length === 3) { const [x, y, z] = S.slice().sort((p, q) => p - q)
        if (x + y <= z + 1e-9) other.push(`ch${ch} L${line}: sides ${S.join(", ")} cannot close a triangle`) }
      const A = [v.angleA, v.angleB, v.angleC].filter(x => typeof x === "number")
      if (A.length === 3 && Math.abs(A[0]+A[1]+A[2] - 180) > 0.51) other.push(`ch${ch} L${line}: angles sum to ${A[0]+A[1]+A[2]}`)
    }
  }
}
const show = (t, a) => { console.log(`\n${t}: ${a.length}`); a.slice(0,30).forEach(x => console.log("  " + x)) }
show("sequence: highlighted term is not the answer", seqBad)
show("sequence: highlight index out of range", hlBad)
show("numberline: points or intervals outside the drawn line", nlBad)
show("other diagram checks", other)
