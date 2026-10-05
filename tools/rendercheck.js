// rendercheck.js — three runtime hazards a compiler will never see:
//   A) an explanation that is now a FUNCTION but is rendered/read without the
//      `typeof x === "function" ? x(dark) : x` unwrap  → React throws
//      "Functions are not valid as a React child"
//   B) an explanation that is now JSX/function but is fed to a template literal
//      or string API (speech, concatenation) → "[object Object]" or "(dark)=>..."
//   C) a palette key used in code that the module's palette object never defines
//      → `undefined` silently interpolated into a colour string
const fs = require("fs")
const path = require("path")
const parser = require("@babel/parser")
const traverseMod = require("@babel/traverse")
const traverse = traverseMod.default || traverseMod

const files = process.argv.slice(2)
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
