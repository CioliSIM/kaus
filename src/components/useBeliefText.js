// ── Waiting for a belief's sentences, in one line ────────────────────────────
// The catalogue's spine is resident and its SENTENCES arrive one chapter at a
// time (see misconceptions.js). Every screen that prints a belief therefore
// has the same two lines to write: fetch the chapters these ids belong to,
// and redraw when they land. This is those two lines.
//
// It returns whether the sentences are here, for a screen that would rather
// hold a frame than draw an empty list, but most callers can ignore the
// return: `getMisconception` gives null until the text arrives, and every
// belief card in this project already treats a missing belief as nothing to
// draw.
import { useEffect, useState } from "react"
import { ensureBeliefs, onBeliefsLoaded, beliefsReady } from "./misconceptions"

export function useBeliefText(ids) {
  const list = Array.isArray(ids) ? ids.filter(Boolean) : []
  // The ids are the dependency, not the array: a new array of the same ids
  // on every render would refetch on every render.
  const key = list.join("|")
  const [, bump] = useState(0)
  useEffect(() => {
    let alive = true
    const off = onBeliefsLoaded(() => { if (alive) bump(n => n + 1) })
    ensureBeliefs(key ? key.split("|") : []).catch(() => {})
    return () => { alive = false; off() }
  }, [key])
  return beliefsReady(list)
}
