// Round 91 — every blindable question, typed correctly, must be graded correct.
// The matcher is lifted verbatim out of the shipped file so this cannot drift.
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
const ps = fs.readFileSync(C + "PracticeSession.jsx", "utf8")
const grab = name => {
  const L = ps.split("\n")
  const i = L.findIndex(l => l.startsWith("function " + name + "(") || l.startsWith("const " + name + " "))
  if (i < 0) throw new Error("could not lift " + name)
  if (L[i].startsWith("const ")) return L[i]
  let j = i
  while (j < L.length && L[j] !== "}") j++
  return L.slice(i, j + 1).join("\n")
}
const code = [grab("blindNormal"), grab("BLIND_UNIT"), grab("blindParts"), grab("blindable"),
              grab("blindValue"), grab("BLIND_TOL"), grab("blindMatch")].join("\n")
const mod = await import("data:text/javascript," + encodeURIComponent(code +
  "\nexport { blindNormal, blindParts, blindable, blindValue, blindMatch }"))

const src = fs.readFileSync(C + "Module.jsx", "utf8")
const ast = P.parse(src, { ecmaVersion: "latest", sourceType: "module" })
let node = null
for (const n of ast.body) if (n.type === "VariableDeclaration" && n.declarations[0].id.name === "PRACTICE_QUESTIONS") { node = n.declarations[0].init; break }
let blind = 0, bad = [], ambiguous = []
for (const prop of node.properties) {
  const ch = prop.key.value ?? prop.key.name
  for (const el of prop.value.elements) {
    const g = k => { const p = el.properties.find(p => (p.key.value ?? p.key.name) === k); return p ? src.slice(p.value.start, p.value.end) : null }
    const q = { type: "mcq", options: JSON.parse(g("options").replace(/,\s*\]/, "]")), correct: Number(g("correct")), q: JSON.parse(g("q")) }
    if (!mod.blindable(q)) continue
    blind++
    // typed exactly as printed
    if (mod.blindMatch(q, q.options[q.correct]) !== q.correct) bad.push({ ch, q: q.q.slice(0, 55), options: q.options })
    // every wrong option must resolve to itself too, so a trap typed out is still a trap
    for (let i = 0; i < q.options.length; i++) {
      if (mod.blindMatch(q, q.options[i]) !== i) ambiguous.push({ ch, opt: q.options[i], options: q.options })
    }
    // Round 92 — and the bare number, without the unit, must land on the same option
    for (let i = 0; i < q.options.length; i++) {
      const p = mod.blindParts(q.options[i])
      if (!p || !(p[1] || p[3])) continue
      if (mod.blindMatch(q, p[2]) !== i) ambiguous.push({ ch, opt: p[2] + " (bare)", options: q.options })
    }
  }
}
console.log("blindable questions:", blind)
console.log("correct answer misgraded when typed:", bad.length)
bad.slice(0, 5).forEach(x => console.log("   ", x.ch, JSON.stringify(x.options), x.q))
console.log("any option that does not resolve to itself:", ambiguous.length)
ambiguous.slice(0, 5).forEach(x => console.log("   ", x.ch, JSON.stringify(x.opt), JSON.stringify(x.options)))
console.log("\nparser spot checks:", JSON.stringify({
  "10,000": mod.blindValue("10,000"), "1,5": mod.blindValue("1,5"), "1e3": mod.blindValue("1e3"),
  "0x10": mod.blindValue("0x10"), "007": mod.blindValue("007"), " 24 ": mod.blindValue(" 24 "),
  "−16": mod.blindValue("−16"), "+5": mod.blindValue("+5"), "": mod.blindValue(""), " ": mod.blindValue(" "),
}))
process.exit(bad.length + ambiguous.length ? 1 : 0)
