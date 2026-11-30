// The hook half of resolve-ext.mjs. See that file for why this exists.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

export async function resolve(specifier, context, next) {
  const relative = specifier.startsWith('./') || specifier.startsWith('../')
  const hasExt = /\.[a-zA-Z0-9]+$/.test(specifier)
  if (relative && !hasExt && context.parentURL) {
    for (const ext of ['.js', '.jsx', '/index.js']) {
      const url = new URL(specifier + ext, context.parentURL)
      try {
        if (fs.existsSync(fileURLToPath(url))) return next(specifier + ext, context)
      } catch (e) { /* not a file URL; fall through */ }
    }
  }
  return next(specifier, context)
}
