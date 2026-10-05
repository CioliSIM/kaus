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
const src = fs.readFileSync(C + "Module.jsx", "utf8")
const ast = P.parse(src, { ecmaVersion:"latest", sourceType:"module" })
let node=null
for (const n of ast.body) if (n.type==="VariableDeclaration" && n.declarations[0].id.name==="PRACTICE_QUESTIONS") { node=n.declarations[0].init; break }
const lit = s => { try { return JSON.parse(s) } catch { return null } }
const by = {}
for (const prop of node.properties) { const ch=Number(prop.key.value??prop.key.name)
  for (const el of prop.value.elements) {
    const gp = k => el.properties.find(p=>(p.key.value??p.key.name)===k)
    const g = k => { const p=gp(k); return p ? src.slice(p.value.start,p.value.end) : null }
    const wp = gp("why"); if (!wp) continue
    const o = lit((g("options")||"null").replace(/,(\s*\])/,"$1"))
    for (const p of wp.value.properties) {
      const k = p.key.type==="Literal"?p.key.value:p.key.name
      const id = lit(src.slice(p.value.start,p.value.end))
      ;(by[id] ||= []).push({ ch, q: lit(g("q")), ans: o?.[Number(g("correct"))], opt: k })
    }
  }
}
const order = Object.entries(by).sort((a,b)=>b[1].length-a[1].length)
const from = Number(process.argv[2]||0), to = Number(process.argv[3]||8)
for (const [id, rows] of order.slice(from, to)) {
  console.log(`\n══ ${id}  (${rows.length} options)`)
  console.log(`   you: ${MIS[id].you}`)
  for (const r of rows) console.log(`   ch${String(r.ch).padStart(2)} ${String(r.q).slice(0,62).padEnd(62)} ✓${JSON.stringify(r.ans).padEnd(18)} ✗${JSON.stringify(r.opt)}`)
}
console.log(`\n(${order.length} beliefs; showing ${from}..${to})`)
