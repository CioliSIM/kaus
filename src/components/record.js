// record.js: the reader's record, written out and read back in.
//
// WHY THIS EXISTS AT ALL.
//
// Everything Kaus knows about a reader lives in this browser's
// localStorage and goes nowhere else. That is the honest arrangement for a
// site with no account and no server, and it is the one this project
// wants: nothing is collected, so nothing can be lost by anybody but the
// reader.
//
// It has one consequence the site was not owning. The training card says,
// in the present tense, "none of this was set by you, it is read off your
// answers", and the rating is built to be the work of months. A record
// that a cleared browser erases, and that does not follow anybody to a
// second device, cannot carry a promise of that size. That is not a
// missing feature, it is the site's own claim running out before the
// reader does.
//
// So: a copy out, and a copy back. No account, no upload, no server, the
// same arrangement as before, with the one thing added that makes the
// promise survivable.
//
// The export is a plain readable JSON file, not an encoded blob, because a
// reader who cannot open their own record does not really hold it.

// Our own keys, and only ours. RootBoundary writes the same test, and it
// imports it from here so the two can never drift: a copy made on the
// crash screen and a copy made from the home page are the same file.
import { markRecordSaved } from "./storageHealth"
import { track } from "./measure"

export const OURS = /^(kaus|mathtutor|delta)[._]/i

// A key with a byte or two in it is a flag, not a record. Everything that
// is actually a record, the progress, the ratings, the beliefs, is stored
// as JSON and is far longer than this.
export function hasRecord() {
  try {
    return Object.keys(localStorage).some(
      (k) => OURS.test(k) && String(localStorage.getItem(k) || "").length > 8
    )
  } catch { return false }
}

// How many of our keys hold something, which is the only number worth
// showing a reader before they overwrite what they have.
export function recordSize() {
  try {
    let n = 0
    for (const k of Object.keys(localStorage)) {
      if (OURS.test(k) && String(localStorage.getItem(k) || "").length > 8) n++
    }
    return n
  } catch { return 0 }
}

// A copy, never a move. localStorage is left exactly as it was. Blob and
// createObjectURL are both old enough to be everywhere, and the whole
// thing is inside a try because a browser in a locked-down mode can refuse
// a download without saying why.
export function saveRecord() {
  try {
    const keys = {}
    for (const k of Object.keys(localStorage)) {
      if (OURS.test(k)) keys[k] = localStorage.getItem(k)
    }
    if (!Object.keys(keys).length) return false
    const stamp = new Date().toISOString().slice(0, 10)
    const body = JSON.stringify(
      { app: "Kaus", version: 1, savedAt: new Date().toISOString(), keys },
      null, 2
    )
    const url = URL.createObjectURL(new Blob([body], { type: "application/json" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `kaus-record-${stamp}.json`
    a.rel = "noopener"
    document.body.appendChild(a)
    a.click()
    a.remove()
    // The date of the last copy, so the record card can tell a reader whose
    // browser may clear this that they have one and when they wrote it.
    markRecordSaved()
    track("record_saved")
    setTimeout(() => { try { URL.revokeObjectURL(url) } catch { /* already gone */ } }, 20000)
    return true
  } catch (err) {
    console.error("Kaus could not write the record out:", err)
    return false
  }
}

// What a file has to look like before anything is written. A reader can be
// handed a file by anybody, so this never trusts the shape: it checks the
// stamp, it checks that `keys` is a flat object of strings, and it writes
// ONLY keys that match OURS. A doctored file cannot reach any other key in
// this origin, whatever it claims to be.
export function readRecord(text) {
  let data
  try { data = JSON.parse(String(text)) }
  catch { return { ok: false, why: "That file is not readable as a record." } }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, why: "That file is not readable as a record." }
  }
  if (data.app !== "Kaus") {
    return { ok: false, why: "That file was not written by Kaus." }
  }
  const src = data.keys
  if (!src || typeof src !== "object" || Array.isArray(src)) {
    return { ok: false, why: "That record is empty." }
  }
  const keys = {}
  let skipped = 0
  for (const k of Object.keys(src)) {
    const v = src[k]
    if (typeof v !== "string") { skipped++; continue }
    if (!OURS.test(k)) { skipped++; continue }
    keys[k] = v
  }
  const n = Object.keys(keys).length
  if (!n) return { ok: false, why: "There is nothing in that file Kaus can use." }
  return { ok: true, keys, count: n, skipped, savedAt: data.savedAt || null,
           ...describe(keys) }
}

// WHAT IS IN THE FILE, IN THE WORDS A READER USES.
//
// "Three pieces of a record" is a count of localStorage keys, which is a
// fact about the storage and not about the person. What they want to know
// before they overwrite anything is how much of their own work is in the
// file: how many skills carry a rating, and how many chapters have been
// opened.
//
// It is read by looking inside the values rather than by importing the two
// modules that own those keys, because this file has to be able to read a
// record written by an older version of the site, where a key may have had
// a different name. Anything it cannot make sense of simply does not get
// counted, and the piece count is still there to fall back on.
function describe(keys) {
  let rated = 0, seen = 0
  for (const k of Object.keys(keys)) {
    let v
    try { v = JSON.parse(keys[k]) } catch { continue }
    if (!v || typeof v !== "object") continue
    if (/skill/i.test(k) && !Array.isArray(v)) {
      rated = Math.max(rated, Object.keys(v).length)
    }
    if (v.modules && typeof v.modules === "object") {
      seen = Math.max(seen, Object.keys(v.modules).length)
    }
  }
  return { rated, seen }
}

// REPLACE, NOT MERGE. Two records half mixed together is a third record
// that belongs to nobody: a rating from one browser sitting beside the
// beliefs of another would read as one history and be none. So every key
// this app owns goes, and the file's keys go in. Keys belonging to
// anything else in this origin are not touched.
//
// The caller asks first. This function does not: it is the hands, and the
// question belongs to the page that can show what is about to be lost.
export function writeRecord(keys) {
  try {
    for (const k of Object.keys(localStorage)) {
      if (OURS.test(k)) localStorage.removeItem(k)
    }
    for (const k of Object.keys(keys)) localStorage.setItem(k, keys[k])
    return true
  } catch (err) {
    console.error("Kaus could not put the record back:", err)
    return false
  }
}
