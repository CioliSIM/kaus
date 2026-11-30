// rendercheck.js — three runtime hazards a compiler will never see:
//   A) an explanation that is now a FUNCTION but is rendered/read without the
//      `typeof x === "function" ? x(dark) : x` unwrap  → React throws
//      "Functions are not valid as a React child"
//   B) an explanation that is now JSX/function but is fed to a template literal
//      or string API (speech, concatenation) → "[object Object]" or "(dark)=>..."
//   C) a palette key used in code that the module's palette object never defines
//      → `undefined` silently interpolated into a colour string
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

// Class A reads traced to their data and found safe: JSX or a plain string
// in the array they walk, with the function-valued namesake in the same file
// belonging to another component.
//   OlympicModule     s.body        → the four proof-move cards, JSX
//   PolynomialsModule s.explain     → stepData, JSX (the (dark)=> set is S8's)
//   QuadraticModule   cur.explanation → the rounds of QuadS3
//   QuadraticModule   st.why        → the completing-the-square steps, strings
//   IntegralsModule   p.body       → PIPES, three plain strings (the (dark)=>
//                                    set is the applications panel's)
const READ_BY_HAND = new Set([
  "OlympicModule.jsx s.body",
  "PolynomialsModule.jsx s.explain",
  "QuadraticModule.jsx cur.explanation",
  "QuadraticModule.jsx st.why",
  "IntegralsModule.jsx p.body",     // PIPES, three plain strings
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
let problems = 0

for (const f of files) {
  const base = path.basename(f)
  const code = fs.readFileSync(f, "utf8")
  let ast
  try {
    ast = parser.parse(code, { sourceType: "module", plugins: ["jsx","classProperties","optionalChaining","nullishCoalescingOperator","objectRestSpread"] })
  } catch (e) { console.log(`PARSE-FAIL ${base}`); problems++; continue }

  const out = []

  // ---- which object properties are function-valued explanations?
  const fnProps = new Set()
  traverse(ast, {
    ObjectProperty(p) {
      const k = p.node.key
      const name = k.type === "Identifier" ? k.name : (k.type === "StringLiteral" ? k.value : null)
      if (!name) return
      if (!/^(explanation|why|explain|takeaway|hint|body|note|intro)$/.test(name)) return
      const v = p.node.value
      if (v.type === "ArrowFunctionExpression" || v.type === "FunctionExpression") fnProps.add(name)
    },
  })

  // ---- A: member reads of those props that are NOT unwrapped
  traverse(ast, {
    MemberExpression(p) {
      const prop = p.node.property
      if (p.node.computed || prop.type !== "Identifier") return
      if (!fnProps.has(prop.name)) return
      // is it being CALLED?  x.explanation(dark)  -> fine
      if (p.parent.type === "CallExpression" && p.parent.callee === p.node) return
      // is it the test of a typeof guard, or inside one?
      let n = p.parentPath, guarded = false
      for (let i = 0; i < 6 && n; i++, n = n.parentPath) {
        const t = n.node
        if (t.type === "ConditionalExpression") {
          const test = t.test
          if (test.type === "BinaryExpression" &&
              test.left.type === "UnaryExpression" && test.left.operator === "typeof") { guarded = true; break }
        }
        if (t.type === "UnaryExpression" && t.operator === "typeof") { guarded = true; break }
        if (t.type === "LogicalExpression") continue
      }
      if (guarded) return
      // NOT document.body. Three of the eight class A hits in the first run
      // over the whole tree were `document.body.scrollTo(...)`, which is the
      // DOM's body and not a field of anybody's data. A checker whose list
      // is three parts noise gets read as noise.
      // The visitor is MemberExpression, so the thing being read is
      // p.node.object: `p.parent.object` is the member expression one level
      // out, which happened to catch document.body.scrollTo and nothing
      // else.
      const obj = p.node.object
      if (obj && obj.type === "Identifier" && obj.name === "document") return
      // AND NOT THE FIVE THAT WERE READ BY HAND. Class A asks whether a
      // property that is a FUNCTION anywhere in the file is read without the
      // unwrap, and it cannot tell which array a given `s.explain` walks. The
      // five below were traced to their data and every one of them is JSX or
      // a plain string in the array it comes from; the function-valued
      // namesake in the same file belongs to a different component. Keyed on
      // the variable and the property, so a new read of the same data is
      // covered and a read of anything else still reports.
      const objName = obj && obj.type === "Identifier" ? obj.name : ""
      if (READ_BY_HAND.has(`${path.basename(f)} ${objName}.${prop.name}`)) return
      // is it merely being assigned/passed around inside the data definition itself?
      out.push(`A) line ${p.node.loc.start.line}: reads .${prop.name} without a typeof unwrap`)
    },
  })

  // ---- B: those props fed to a template literal / String() / speech call
  traverse(ast, {
    TemplateLiteral(p) {
      for (const ex of p.node.expressions) {
        const src = code.slice(ex.start, ex.end)
        for (const name of fnProps) {
          if (new RegExp(`\\.${name}\\b`).test(src)) {
            out.push(`B) line ${ex.loc.start.line}: .${name} interpolated into a template literal -> "${name}" is a function now`)
          }
        }
      }
    },
  })

  // ---- C: palette keys
  // find `const P = (dark) => ({ ... })` or `function P(dark){ return {...} }`
  let paletteKeys = null
  traverse(ast, {
    VariableDeclarator(p) {
      if (paletteKeys) return
      if (p.node.id.type !== "Identifier" || p.node.id.name !== "P") return
      const init = p.node.init
      if (!init) return
      let obj = null
      if (init.type === "ArrowFunctionExpression") {
        if (init.body.type === "ObjectExpression") obj = init.body
        else if (init.body.type === "BlockStatement") {
          const ret = init.body.body.find(s => s.type === "ReturnStatement")
          if (ret && ret.argument && ret.argument.type === "ObjectExpression") obj = ret.argument
        }
      }
      if (obj) paletteKeys = new Set(obj.properties.filter(x => x.type === "ObjectProperty" && x.key.type === "Identifier").map(x => x.key.name))
    },
  })
  if (paletteKeys) {
    const used = new Set()
    traverse(ast, {
      MemberExpression(p) {
        if (p.node.computed) return
        const o = p.node.object, pr = p.node.property
        if (pr.type !== "Identifier") return
        const isPal = (o.type === "Identifier" && /^(pal|PAL)$/.test(o.name)) ||
                      (o.type === "CallExpression" && o.callee.type === "Identifier" && o.callee.name === "P")
        if (!isPal) return
        used.add(pr.name + "@" + p.node.loc.start.line)
      },
    })
    for (const u of used) {
      const [k, line] = u.split("@")
      if (!paletteKeys.has(k)) out.push(`C) line ${line}: pal.${k} is not a key of this module's palette (${[...paletteKeys].join(", ")})`)
    }
  }

  if (out.length) {
    console.log(`\n### ${base}`)
    for (const o of out.slice(0, 30)) console.log("   " + o)
    if (out.length > 30) console.log(`   ... ${out.length - 30} more`)
    problems += out.length
  }
}
console.log(`\nTOTAL RENDER/DATA HAZARDS: ${problems}`)
