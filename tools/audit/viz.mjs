// Round 92 — every marked point on a plotted curve must actually sit on it.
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
let plots = 0, marks = 0, off = [], rng = [], kinds = new Map()
for (const prop of node.properties) {
  const ch = Number(prop.key.value ?? prop.key.name)
  for (const el of prop.value.elements) {
    const vp = el.properties.find(p => (p.key.value ?? p.key.name) === "viz")
    const line = src.slice(0, el.start).split("\n").length
    if (!vp) continue
    const raw = src.slice(vp.value.start, vp.value.end)
    const kd = raw.match(/kind:\s*"([^"]+)"/)
    kinds.set(kd ? kd[1] : "?", (kinds.get(kd ? kd[1] : "?") || 0) + 1)
    if (!kd || kd[1] !== "plot") continue
    let v
    try { v = Function(`"use strict";return (${raw})`)() } catch (e) { off.push(`ch${ch} L${line}: viz will not evaluate — ${String(e).slice(0,60)}`); continue }
    plots++
    const xmin = v.xmin ?? -10, xmax = v.xmax ?? 10
    for (const m of v.marks || []) {
      marks++
      if (!(m.x >= xmin - 1e-9 && m.x <= xmax + 1e-9)) rng.push(`ch${ch} L${line}: mark x=${m.x} outside [${xmin},${xmax}]`)
      // an `open` mark is a hole or a centre: it is drawn deliberately off the curve
      if (typeof m.y !== "number" || m.open) continue
      const cands = [v.f, v.g].filter(Boolean).map(fn => { try { return fn(m.x) } catch { return NaN } })
      // the written y is often the rounded one the label prints
      const dec = (String(m.y).split(".")[1] || "").length
      const tol = Math.max(0.5 * Math.pow(10, -dec), 1e-9 * Math.abs(m.y)) + 1e-9
      const hit = cands.some(y => Number.isFinite(y) && Math.abs(y - m.y) <= tol)
      if (!hit && cands.some(Number.isFinite))
        off.push(`ch${ch} L${line}: mark (${m.x}, ${m.y})${m.label ? ' "' + m.label + '"' : ""} but the curve gives ${cands.map(y => Number.isFinite(y) ? +y.toFixed(6) : "NaN").join(" / ")}`)
    }
    if (v.tangentAt != null && !(v.tangentAt >= xmin && v.tangentAt <= xmax)) rng.push(`ch${ch} L${line}: tangentAt ${v.tangentAt} outside [${xmin},${xmax}]`)
  }
}
console.log("viz kinds:", [...kinds].sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${k}:${n}`).join("  "))
console.log(`\nplots ${plots} · marked points ${marks}`)
console.log(`\nmarks that are not on the curve: ${off.length}`); off.forEach(x => console.log("  " + x))
console.log(`\nmarks or tangents outside the drawn window: ${rng.length}`); rng.forEach(x => console.log("  " + x))
