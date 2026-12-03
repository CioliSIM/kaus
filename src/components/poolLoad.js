import { isIt } from "./lang"
import { ensureItalianPool, watchCachedChapters } from "./poolIt"
// ── Fetching one chapter of the question bank ────────────────────────────────
// The bank used to be one module. Opening any chapter downloaded all
// twenty-two of them, 572 KB, to deal sixteen questions out of one: the
// single heaviest thing the app asks a phone to do, and 95% of it was for
// chapters the reader was not in.
//
// Each chapter is its own file now (src/components/pool/chN.js) and this is
// the only thing that fetches them. The cache is a module-level Map, so a
// chapter is fetched once per page load however many sessions are started
// out of it, and two callers asking at the same time share one request
// rather than racing.
//
// The import below is written as a template with a fixed prefix and suffix
// on purpose: that is the form the bundler can see through, so it emits one
// chunk per chapter instead of giving up and inlining the lot.

const cache = new Map()
const inflight = new Map()
watchCachedChapters(() => [...cache.entries()])

// The chapter's questions if they are already here, and null if they are
// not. Synchronous, for the places that have to answer during a render.
export function loadedChapter(n) {
  const k = Number(n)
  return cache.has(k) ? cache.get(k) : null
}

// A FAILED FETCH IS NOT AN EMPTY CHAPTER. The first version of this caught
// the error, cached an empty array and carried on, which turned one dropped
// connection into a chapter that reported itself as having no questions in
// it: a practice session dealt from nothing, and a caller with no way to
// tell the difference between a file that would not come and a chapter with
// nothing to offer. It rejects now, and caches nothing, so loadedChapter
// stays silent rather than confident and Module.jsx can say what happened.
//
// The second attempt is kept for the same reason lazyRetry.js keeps one and
// with the same honesty about it: a browser that has written a failed module
// fetch into its module map will not ask the network again, so this is a
// no-op there. Measured in Chromium with the chunk blocked: one request, not
// two. It costs four tenths of a second on a failure and it covers the
// browsers and the failures where it does help.
async function fetchChapter(k) {
  try {
    const m = await import(`./pool/ch${k}.js`)
    return (m && m.Q) || []
  } catch (first) {
    await new Promise(r => setTimeout(r, 450))
    const m = await import(`./pool/ch${k}.js`)
    return (m && m.Q) || []
  }
}

// In Italian a chapter is not ready until its Italian has had its chance to
// arrive too (poolIt.js), so the first question of a session is never shown
// in English and then swapped. A chapter with no Italian costs one failed
// lookup, once.
function withItalian(k, qs) {
  return isIt() ? ensureItalianPool(k, qs).then(() => qs) : Promise.resolve(qs)
}

export function loadChapter(n) {
  const k = Number(n)
  if (cache.has(k)) return withItalian(k, cache.get(k))
  if (inflight.has(k)) return inflight.get(k)
  const p = fetchChapter(k)
    .then(qs => withItalian(k, qs))
    .then(qs => { cache.set(k, qs); inflight.delete(k); return qs })
    .catch(e => {
      inflight.delete(k)
      console.warn(`[pool] chapter ${k} did not arrive`, e)
      throw e
    })
  inflight.set(k, p)
  return p
}

// Several chapters at once, where ONE that does not arrive must not take the
// others with it: a six-question run across three chapters is better served
// by the two that came than by nothing at all. A caller that needs to know
// whether a particular chapter is here asks loadedChapter() afterwards.
export function loadChapters(ns) {
  const want = [...new Set((ns || []).map(Number))].filter(n => Number.isFinite(n))
  return Promise.all(want.map(n => loadChapter(n).catch(() => [])))
}

// Only for a check or a test that wants to start from nothing.
export function resetChapterCache() {
  cache.clear()
  inflight.clear()
}
