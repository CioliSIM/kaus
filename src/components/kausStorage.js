// ── kausStorage ───────────────────────────────────────────────────────────────
// Four browser storage keys carry a name the project no longer uses: the
// opening case, the earned ideas, the practice-run counter and the voice
// switch. One more, the flag recording that the reader has met the coach, is
// still read under its old name directly in Home.jsx and does not go through
// here.
//
// A storage key is not a variable. It is a contract with a browser that
// already has data under the old name, so renaming one by hand would silently
// reset whoever is already using the app: the opening essay would replay,
// every idea ever earned would disappear, the voice setting would flip back
// on. The rename therefore carries the value across on first read instead of
// replacing it.
//
// The old key stays where it is rather than being removed. A browser that
// still holds it costs a few bytes; a browser whose copy failed halfway
// through would otherwise have lost the only copy.
export function carryOver(oldKey, newKey) {
  try {
    if (localStorage.getItem(newKey) === null) {
      const prior = localStorage.getItem(oldKey)
      if (prior !== null) localStorage.setItem(newKey, prior)
    }
  } catch { /* private mode or blocked storage: the caller falls back */ }
  return newKey
}
