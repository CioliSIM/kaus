// scopecheck.js — finds identifiers referenced but not bound in any enclosing
// scope. This is the class of bug that compiles perfectly and throws at runtime,
// which is exactly what a big agent-driven rewrite produces.
// ESM, NOT CommonJS. This file is .js in a package that declares
// "type": "module", so `require` is not defined in it and the whole check
// threw on its first line. It had been dead since the project became a
// module, which is the worst way for a checker to fail: silently, and only
// when somebody goes looking for it. Same four lines in rendercheck.js.
import fs from "fs"
import path from "path"
import parser from "@babel/parser"
import traverseMod from "@babel/traverse"
const traverse = traverseMod.default || traverseMod

const GLOBALS = new Set([
  "window","document","console","Math","JSON","Object","Array","String","Number",
  "Boolean","Date","Promise","Set","Map","WeakMap","WeakSet","Symbol","RegExp",
  "Error","TypeError","parseInt","parseFloat","isNaN","isFinite","setTimeout",
  "clearTimeout","setInterval","clearInterval","requestAnimationFrame",
  "cancelAnimationFrame","fetch","URL","Blob","ArrayBuffer","DataView","FileReader","localStorage",
  "sessionStorage","navigator","performance","undefined","NaN","Infinity",
  "React","globalThis","process","require","module","exports","structuredClone",
  "IntersectionObserver","ResizeObserver","MutationObserver","AbortController",
  "SpeechSynthesisUtterance","AudioContext","webkitAudioContext","Audio","Image",
  "customElements","HTMLElement","Event","CustomEvent","CSS","Intl","BigInt",
  "TextEncoder","TextDecoder","atob","btoa","queueMicrotask","Worker","URLSearchParams",
  // Found the first time this file was run over the whole tree rather than
  // over an empty argument list. All eight are browser globals the project
  // uses legitimately; the list had simply never met them.
  "location","File","Node","PointerEvent","MouseEvent","WheelEvent","FormData",
  "getComputedStyle","matchMedia","history","screen","alert","confirm","prompt",
  "DOMParser","XMLSerializer","Response","Request","Headers","FontFace","Notification",
])


// WITH NO ARGUMENTS IT CHECKED NOTHING AND SAID SO AS A PASS. This file
// takes its files from the command line, and every round of this project
// ran it as a bare `node tools/scopecheck.js`, which handed it an empty
// list: it walked zero files and printed "TOTAL UNBOUND REFERENCES: 0",
// which reads exactly like a clean sweep. It had been doing that for
// weeks, and in that time AnalyticGeom2DModule grew a slide calling
// `pi.clearWrong()` with no `pi` in scope, which threw a ReferenceError on
// every press of four buttons and was found by eslint instead. A checker
// that cannot tell "nothing to report" from "nothing looked at" is worse
// than no checker, so with no arguments it now walks the whole of src.
function allSources(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { out.push(...allSources(p)); continue }
    if (/\.(js|jsx)$/.test(e.name)) out.push(p)
  }
  return out
}
const argv = process.argv.slice(2)
const files = argv.length ? argv : allSources("src")
if (!argv.length) console.log(`(no files named, so every .js and .jsx under src/: ${files.length} of them)`)
let total = 0
for (const f of files) {
  const code = fs.readFileSync(f, "utf8")
  let ast
  try {
    ast = parser.parse(code, {
      sourceType: "module",
      plugins: ["jsx", "classProperties", "optionalChaining", "nullishCoalescingOperator",
                "objectRestSpread", "dynamicImport", "topLevelAwait"],
    })
  } catch (e) {
    console.log(`PARSE-FAIL ${path.basename(f)}: ${e.message}`)
    total++
    continue
  }
  const bad = []
  traverse(ast, {
    Identifier(p) {
      if (!p.isReferencedIdentifier()) return
      const name = p.node.name
      if (GLOBALS.has(name)) return
      // object property keys, member expression properties, JSX attribute names
      const parent = p.parent
      if (parent.type === "MemberExpression" && parent.property === p.node && !parent.computed) return
      if (parent.type === "OptionalMemberExpression" && parent.property === p.node && !parent.computed) return
      if (parent.type === "ObjectProperty" && parent.key === p.node && !parent.computed) return
      if (parent.type === "JSXAttribute") return
      if (p.scope.hasBinding(name, true)) return
      bad.push({ name, line: p.node.loc.start.line })
    },
    JSXIdentifier(p) {
      // component names only: <Foo/> where Foo is capitalised
      if (p.parent.type !== "JSXOpeningElement" && p.parent.type !== "JSXClosingElement") return
      if (p.parent.name !== p.node) return
      const name = p.node.name
      if (!/^[A-Z]/.test(name)) return
      if (p.scope.hasBinding(name, true)) return
      bad.push({ name: `<${name}>`, line: p.node.loc.start.line })
    },
  })
  // dedupe by name+line
  const seen = new Set()
  const uniq = bad.filter(b => {
    const k = b.name + ":" + b.line
    if (seen.has(k)) return false
    seen.add(k); return true
  })
  if (uniq.length) {
    console.log(`\n### ${path.basename(f)} — ${uniq.length} unbound reference(s)`)
    for (const b of uniq.slice(0, 40)) console.log(`   line ${b.line}: ${b.name}`)
    if (uniq.length > 40) console.log(`   ... and ${uniq.length - 40} more`)
    total += uniq.length
  }
}
console.log(`\nTOTAL UNBOUND REFERENCES: ${total}`)
