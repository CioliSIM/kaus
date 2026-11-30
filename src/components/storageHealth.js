// ── Whether this browser is actually keeping the record ──────────────────────
// Everything Kaus knows about a reader is in this browser's localStorage, and
// until now the app never looked at whether that was going well. Every writer
// in the project ends in `catch {}`, which is the right thing to do in the
// moment (a failed save must not take the session down) and the wrong thing
// to leave at that: a reader in a private window, or on a browser whose
// storage is full, can answer questions for an hour while nothing at all is
// written, and the site goes on telling them their rating is the work of
// months.
//
// Two jobs, both small:
//
//   1. notice a failed write and let the record card say so, once, calmly;
//   2. ask the browser to treat the record as worth keeping, which is what
//      navigator.storage.persist() is for, and ask it at the moment the
//      reader has something to lose rather than on arrival.
//
// What this CANNOT do is promised nowhere. Safari grants persistence to no
// ordinary page and clears script storage after seven idle days whatever
// anybody asks, so the honest remedy there is the copy the record card
// already writes. The line this module drives points at that button and says
// nothing a browser cannot keep.

const SAVED_KEY = "kaus_record_saved_v1"
const ASKED_KEY = "kaus_persist_asked_v1"

let trouble = null        // { key, at } of the most recent failed write
let persisted = null      // true, false, or null for "not asked yet"
let askedThisLoad = false
const listeners = new Set()

function announce() {
  for (const fn of listeners) { try { fn() } catch { /* a listener must not break a save */ } }
}

export function onStorageChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// Called from the catch of a real write. The key is named because "something
// failed to save" is not worth showing anybody, while "your answers are not
// being saved" is.
export function noteWriteFailure(key, err) {
  trouble = { key: String(key || "unknown"), at: Date.now() }
  try { console.warn(`[kaus] could not write ${key}:`, err) } catch {}
  announce()
}

// A write that works clears the complaint: a browser that was full and has
// been emptied is working again, and a warning that outlives its cause is a
// warning nobody reads the next time.
export function noteWriteSuccess() {
  if (!trouble) return
  trouble = null
  announce()
}

export function storageTrouble() { return trouble }

// ── persistence ──────────────────────────────────────────────────────────────
// Asked once per page load, and only when there is a record worth keeping.
// Chrome decides silently on how much the reader has used the site, Firefox
// may ask them, Safari says no. All three are fine: this never blocks and
// never reports more than it got.
export async function considerPersist() {
  if (askedThisLoad) return persisted
  askedThisLoad = true
  try {
    if (!navigator.storage || !navigator.storage.persist) { persisted = false; return persisted }
    if (await navigator.storage.persisted()) { persisted = true; return persisted }
    // Asking twice in two sessions is not rude, but asking on every load of
    // every page is, and Firefox shows a prompt. Once a browser has said no,
    // it is asked again only after a week.
    let last = 0
    try { last = Number(localStorage.getItem(ASKED_KEY) || 0) } catch {}
    if (last && Date.now() - last < 7 * 86400000) { persisted = false; return persisted }
    try { localStorage.setItem(ASKED_KEY, String(Date.now())) } catch {}
    persisted = await navigator.storage.persist()
  } catch { persisted = false }
  announce()
  return persisted
}

export function persistedNow() { return persisted }

// Reading is free and silent; it is ASKING that can put a prompt on the
// screen. So a screen that wants to say something true about durability
// reads, and only a reader who has finished a run is ever asked.
export async function readPersisted() {
  try {
    if (!navigator.storage || !navigator.storage.persisted) return null
    persisted = await navigator.storage.persisted()
  } catch { persisted = null }
  return persisted
}

// ── the copy the reader holds ────────────────────────────────────────────────
export function markRecordSaved() {
  try { localStorage.setItem(SAVED_KEY, new Date().toISOString()) } catch {}
  announce()
}

export function recordSavedAt() {
  try { return localStorage.getItem(SAVED_KEY) || null } catch { return null }
}

// How many days since the reader last wrote a copy out, or null if never.
export function daysSinceSaved() {
  const at = recordSavedAt()
  if (!at) return null
  const t = new Date(at).getTime()
  if (!Number.isFinite(t)) return null
  return Math.floor((Date.now() - t) / 86400000)
}
