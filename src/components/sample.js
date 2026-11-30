// sample.js — somebody else's record, for the reader who has none yet.
//
// WHY THIS EXISTS.
//
// The three screens this site is proudest of are the map, the evidence and
// the beliefs, and every one of them is EMPTY on arrival, because all three
// are made out of what the reader has answered. A visitor with two minutes
// sees "0 of 22 rated", a hatched grid and two blank panels, and leaves
// without ever meeting the one thing here nothing else does: a named cause
// with its hits, its clears and its repair.
//
// So there is a record on the shelf, and it can be put on. It is not written
// by hand: it was PLAYED, six chapters of real practice sessions answered
// the way somebody learning actually answers, and what came out is what
// loads. Nineteen causes are on file, six of them hit more than once, and
// several carry clears against them, which is the arc the evidence screen
// exists to draw.
//
// THREE RULES IT KEEPS.
//   1. It says what it is, on every screen it touches, until it is cleared.
//   2. It is offered only to a reader with nothing of their own, and the
//      offer disappears the moment there is something to lose.
//   3. One press puts it back the way it was.
import { readRecord, writeRecord, hasRecord, OURS } from "./record"

export const SAMPLE_KEY = "kaus.sample.v1"
// BASE_URL rather than a leading slash: a build deployed under a path
// (a project page, a preview URL with a prefix) serves public/ from that
// prefix, and "/sample-record.json" would ask the domain root for a file
// that is not there. Vite fills this in at build time and it is "/" here.
const SAMPLE_URL = `${import.meta.env?.BASE_URL || "/"}sample-record.json`.replace(/\/{2,}/g, "/")

export function isSample() {
  try { return localStorage.getItem(SAMPLE_KEY) === "1" } catch { return false }
}

// Offered only when there is genuinely nothing here. A reader who has
// answered anything at all is never shown a button that would replace it.
export function sampleOffered() {
  try { return !isSample() && !hasRecord() } catch { return false }
}

// The file goes through readRecord, the same gate a file a reader picks off
// their own disk goes through, so a sample that ever stopped being a valid
// record fails in the one place that already knows how to say so.
export async function loadSample() {
  try {
    const res = await fetch(SAMPLE_URL, { cache: "no-store" })
    if (!res.ok) return false
    const got = readRecord(await res.text())
    if (!got.ok) return false
    return writeRecord(got.keys)
  } catch (err) {
    console.error("Kaus could not load the sample record:", err)
    return false
  }
}

// Everything the sample wrote, and nothing else: the same key test the
// export and the crash screen use.
export function clearSample() {
  try {
    for (const k of Object.keys(localStorage)) if (OURS.test(k)) localStorage.removeItem(k)
    return true
  } catch (err) {
    console.error("Kaus could not clear the sample record:", err)
    return false
  }
}
