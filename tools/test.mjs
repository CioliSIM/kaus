// Every test file in the tree, run in one go, with a verdict at the end.
//
// There were two of these sitting in src/components and neither of them had
// been run in weeks, because running one meant remembering its path and the
// loader flag it needs. Both had rotted in the meantime: one died on a module
// it could not resolve, the other on a string slice of a file whose contents
// had moved to another module. A test nobody runs is not a test, so they are
// collected here and `npm test` is the whole command.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const ROOT = path.resolve(import.meta.dirname, '..')
const files = []
const walk = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p)
    else if (/\.test\.mjs$/.test(e.name)) files.push(p)
  }
}
walk(path.join(ROOT, 'src'))
files.sort()

let failed = 0
for (const f of files) {
  const rel = path.relative(ROOT, f)
  console.log('\n── ' + rel + ' ' + '─'.repeat(Math.max(0, 68 - rel.length)))
  const r = spawnSync(process.execPath,
    ['--import', path.join(ROOT, 'tools/resolve-ext.mjs'), f],
    { cwd: ROOT, stdio: 'inherit' })
  if (r.status !== 0) failed++
}

console.log('\n' + files.length + ' test file' + (files.length === 1 ? '' : 's') +
  ', ' + (failed ? failed + ' FAILED' : 'all passed'))
process.exit(failed ? 1 : 0)
