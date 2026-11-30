// A resolver for running the src tests under plain Node.
//
// The source imports its neighbours without the extension, "./storageHealth"
// rather than "./storageHealth.js", which is what Vite resolves and what the
// whole tree is written in. Plain Node's ESM loader does not do that, so a
// test that imports anything out of src/components dies on ERR_MODULE_NOT_FOUND
// before it has asserted anything. That is how src/components/onboardingInvite
// .test.mjs came to be a file that looked like a passing test and had in fact
// not run for weeks.
//
// Rewriting every import in src to carry an extension would be dozens of edits
// to shipping code for the sake of the test runner, so the test runner adapts
// instead: thirty lines here, registered with --import, and nothing in src
// changes. Only relative specifiers with no extension are touched, and only
// when the file with ".js" or ".jsx" appended actually exists.
//
//   node --import ./tools/resolve-ext.mjs src/components/whatever.test.mjs
import { register } from 'node:module'
import { pathToFileURL } from 'node:url'
register('./resolve-ext-hooks.mjs', pathToFileURL('./tools/'))
