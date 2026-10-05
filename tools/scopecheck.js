// scopecheck.js — finds identifiers referenced but not bound in any enclosing
// scope. This is the class of bug that compiles perfectly and throws at runtime,
// which is exactly what a big agent-driven rewrite produces.
const fs = require("fs")
const path = require("path")
const parser = require("@babel/parser")
const traverseMod = require("@babel/traverse")
const traverse = traverseMod.default || traverseMod

const GLOBALS = new Set([
  "window","document","console","Math","JSON","Object","Array","String","Number",
  "Boolean","Date","Promise","Set","Map","WeakMap","WeakSet","Symbol","RegExp",
  "Error","TypeError","parseInt","parseFloat","isNaN","isFinite","setTimeout",
  "clearTimeout","setInterval","clearInterval","requestAnimationFrame",
  "cancelAnimationFrame","fetch","URL","Blob","FileReader","localStorage",
  "sessionStorage","navigator","performance","undefined","NaN","Infinity",
  "React","globalThis","process","require","module","exports","structuredClone",
  "IntersectionObserver","ResizeObserver","MutationObserver","AbortController",
  "SpeechSynthesisUtterance","AudioContext","webkitAudioContext","Audio","Image",
  "customElements","HTMLElement","Event","CustomEvent","CSS","Intl","BigInt",
  "TextEncoder","TextDecoder","atob","btoa","queueMicrotask","Worker","URLSearchParams",
])

const files = process.argv.slice(2)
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
