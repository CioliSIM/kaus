// lazyRetry.js: a lazy import that does not turn one failed fetch into a
// dead screen.
//
// WHY THIS FILE EXISTS. Every screen and every chapter in this app arrives
// through a dynamic import, and a dynamic import fails for reasons that have
// nothing to do with the code: a phone changes cell between the press and
// the fetch, a train goes into a tunnel, or a new version of the site is
// published while the tab is open, so the piece being asked for no longer
// exists at the address the old page knows.
//
// Plain React.lazy makes any one of those permanent for the life of the
// page. It holds on to the promise it was handed, and if that promise
// rejected it holds on to the REJECTION: drawing the same screen again,
// from anywhere, re-throws the same error without touching the network. So
// no in-page retry can work, and the reader is left on the error page.
//
// WHAT THIS DOES INSTEAD, in order:
//
//   1. Tries again once, after a short pause, inside the same promise, so
//      React never sees a rejection and never caches one. Some browsers
//      remember a failed module fetch for the life of the page, which makes
//      this attempt a no-op there; it costs about four tenths of a second
//      and it covers the browsers and the failures where it does help.
//   2. If the tab is offline, waits for the connection to come back before
//      deciding anything, because reloading with no network replaces the app
//      with the browser's own error page, which is worse than waiting.
//   3. If it still cannot get the file, reloads the page once by itself. A
//      reload is the only cure for the published-a-new-version case, since
//      it is the old index.html that has to go, and it is the only way to
//      clear a module fetch the browser has written off.
//   4. At most one automatic reload every ten minutes, remembered in
//      sessionStorage, and none at all if that store cannot be read. A page
//      that reloads itself in a loop is worse than a page that says what
//      went wrong, so when the budget is spent the error is thrown and
//      RootBoundary explains it.
import { lazy } from "react"

const FLAG = "kaus.chunk_reload_at"
const COOLDOWN = 10 * 60 * 1000
const RETRY_DELAY = 420
const OFFLINE_WAIT = 10000

// Belt as well as braces: two screens can fail in the same instant, and one
// reload is enough for both.
let reloading = false

function sleep(ms) {
  return new Promise((done) => { setTimeout(done, ms) })
}

// Resolves at once when the tab is online, or has no way of telling. When it
// is offline, resolves on the connection coming back, or after the wait
// above, whichever is first.
function connected(ms) {
  let off = false
  try { off = navigator.onLine === false } catch { off = false }
  if (!off) return Promise.resolve()
  return new Promise((done) => {
    let timer = 0
    const finish = () => {
      clearTimeout(timer)
      try { window.removeEventListener("online", finish) } catch {}
      done()
    }
    timer = setTimeout(finish, ms)
    try { window.addEventListener("online", finish) } catch { finish() }
  })
}

// A reload is allowed only when this page can prove it has not just done
// one. If sessionStorage is unavailable, nothing can be proved, so the
// answer is no: a reader with storage blocked gets the message rather than
// a tab that reloads for ever.
//
// Exported because RootBoundary spends from the same budget: a failed chunk
// that reaches the error page should be able to reload once, and the two of
// them counting separately would mean two reloads for one failure.
export function requestChunkReload() {
  if (reloading) return false
  try {
    const at = Number(sessionStorage.getItem(FLAG) || 0)
    if (at > 0 && Date.now() - at < COOLDOWN) return false
    sessionStorage.setItem(FLAG, String(Date.now()))
    return true
  } catch { return false }
}

export default function lazyRetry(load) {
  return lazy(() =>
    load().catch(async (first) => {
      await connected(OFFLINE_WAIT)
      await sleep(RETRY_DELAY)
      try {
        return await load()
      } catch (second) {
        if (!requestChunkReload()) throw second || first
        reloading = true
        try { window.location.reload() } catch { throw second || first }
        // The reload is not instant: the page keeps running until the
        // browser replaces it. A promise that never settles keeps Suspense
        // on the loading panel for those few hundred milliseconds instead
        // of flashing an error page on the way out the door.
        return new Promise(() => {})
      }
    })
  )
}
