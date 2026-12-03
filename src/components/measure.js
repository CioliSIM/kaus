// ── What Kaus measures, and the whole of it ──────────────────────────────────
// The site had no measurement of any kind, which meant nobody could see where
// a reader stops: the landing, the first chapter, the first run of questions,
// or the day after. Without that, every decision about the site is a guess
// defended by taste.
//
// The arrangement here is the smallest one that answers that question and
// nothing else:
//
//   · nothing is sent anywhere until a destination is configured at build
//     time (VITE_MEASURE_URL). With no destination this file is dead weight
//     of a few hundred bytes and every call below returns immediately. That
//     is the default, so a build made from a fresh clone measures nothing.
//   · no identifier is ever created. No cookie, no stored id, no fingerprint,
//     nothing that survives a page load. Two visits by the same reader are
//     two unrelated rows, which is the price of not holding a person.
//   · the event vocabulary is CLOSED and written out below. A call with a
//     name that is not on the list is dropped rather than sent, so nobody can
//     add a field in passing and quietly start collecting something new.
//   · no free text, ever. The only values that travel are a chapter number
//     and a coarse band, because "which chapter" and "did the run go well"
//     are the questions, and a sentence a reader typed is not.
//   · Do Not Track and Global Privacy Control are honoured as the refusals
//     they are, and a reader can switch it off here as well.
//
// What a destination can still see, and what this file cannot hide, is the
// request itself: an IP address and a user agent reach whatever receives it,
// the same as any page load. That is why the note the reader is shown says
// so rather than claiming anonymity this cannot deliver.

const ENDPOINT = String(import.meta.env?.VITE_MEASURE_URL || "").trim()
const OFF_KEY = "kaus_measure_off_v1"

// The whole vocabulary. Adding a row here is the only way to measure
// anything new, which is the point: this list is the privacy note.
export const EVENTS = {
  landing_seen: "the opening screen was shown",
  landing_played: "the opening puzzle was touched",
  home_seen: "the home screen was shown",
  chapter_opened: "a chapter was opened",
  chapter_finished: "a chapter was read through",
  practice_started: "a run of questions began",
  practice_finished: "a run of questions ended",
  due_started: "a session built from what is due began",
  // THE ONE EVENT THAT IS A RESULT AND NOT A STEP. Every other row here is
  // a door opening or closing: it says that somebody arrived somewhere. A
  // fixture is ten questions with no help in them, asked for by the reader,
  // and whether anybody ever reaches that point is the single most
  // informative thing this site could know about itself. It carries the
  // chapter and the same coarse band every run carries, which is all a band
  // ever is: four words for how it went. No score, no duration, no
  // identifier, exactly like everything else in this table.
  fixture_played: "a fixture was played to the end",
  record_saved: "a copy of the record was written out",
}

// THE NOTE SAID "EIGHT THINGS" WHILE THIS TABLE HELD NINE. A row was added
// and the sentence beside it was not, on the one page where a reader is being
// asked to take the site's word for something. The count is read from the
// table now, so the two cannot part again.
const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six",
                      "seven", "eight", "nine", "ten", "eleven", "twelve"]
export const EVENT_COUNT = Object.keys(EVENTS).length
export const EVENT_COUNT_WORD = NUMBER_WORDS[EVENT_COUNT] || String(EVENT_COUNT)
// The same table and the same count, in Italian, for the record card.
export const EVENTS_IT = {
  landing_seen: "è stata mostrata la schermata d'apertura",
  landing_played: "è stato toccato il rompicapo d'apertura",
  home_seen: "è stata mostrata la home",
  chapter_opened: "è stato aperto un capitolo",
  chapter_finished: "un capitolo è stato letto fino in fondo",
  practice_started: "è cominciato un giro di domande",
  practice_finished: "è finito un giro di domande",
  due_started: "è cominciata una sessione costruita su ciò che è da rivedere",
  fixture_played: "una partita è stata giocata fino alla fine",
  record_saved: "è stata salvata una copia del registro",
}
const NUMBER_WORDS_IT = ["nessuna", "una", "due", "tre", "quattro", "cinque", "sei",
                         "sette", "otto", "nove", "dieci", "undici", "dodici"]
export const EVENT_COUNT_WORD_IT = NUMBER_WORDS_IT[EVENT_COUNT] || String(EVENT_COUNT)

function refused() {
  try {
    if (navigator.globalPrivacyControl === true) return true
    const dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack
    if (dnt === "1" || dnt === 1 || dnt === "yes") return true
    if (localStorage.getItem(OFF_KEY) === "1") return true
  } catch { /* a browser that will not answer is not a browser that consented */ }
  return false
}

export const MEASURING = !!ENDPOINT

export function measurementOff() {
  try { return localStorage.getItem(OFF_KEY) === "1" } catch { return false }
}

export function setMeasurementOff(off) {
  try {
    if (off) localStorage.setItem(OFF_KEY, "1")
    else localStorage.removeItem(OFF_KEY)
  } catch {}
}

// Events are held and sent together when the page is being put away, so a
// reader's connection is not woken eight times in a session. `sendBeacon` is
// the one transport browsers promise to finish after a page is gone.
let queue = []
let flushing = false

function flush() {
  if (flushing || !queue.length || !ENDPOINT || refused()) { queue = []; return }
  flushing = true
  const body = JSON.stringify({ v: 1, events: queue })
  queue = []
  try {
    // text/plain, not application/json, and that is not a detail: a beacon
    // with a JSON content type is not a simple request, so the browser sends
    // a CORS preflight first and drops the beacon when the endpoint does not
    // answer OPTIONS. The body is still JSON; only the label changes, which
    // is what every analytics endpoint expects to receive.
    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain;charset=UTF-8" }))
    } else {
      fetch(ENDPOINT, { method: "POST", body, keepalive: true,
        headers: { "Content-Type": "text/plain;charset=UTF-8" }, mode: "no-cors" }).catch(() => {})
    }
  } catch { /* measurement must never be the thing that breaks a page */ }
  flushing = false
}

let listening = false
function listen() {
  if (listening || typeof document === "undefined") return
  listening = true
  // pagehide covers the phone case that visibilitychange alone misses, and
  // both are cheap enough to carry.
  try {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush() })
    window.addEventListener("pagehide", flush)
  } catch {}
}

// `at` is a chapter number and `band` is one of a handful of words. Anything
// else is dropped: see the note at the top.
const BANDS = new Set(["low", "middling", "high", "complete"])

export function track(name, { at = null, band = null } = {}) {
  if (!ENDPOINT) {
    // WITH NO DESTINATION, THE FUNNEL IS STILL WORTH SEEING. In development
    // the call is printed instead of sent, so the counters can be read
    // off the console while clicking through the site and anybody can check
    // that this file says what it does. Nothing leaves the machine either
    // way: there is nowhere for it to go.
    if (import.meta.env?.DEV && Object.prototype.hasOwnProperty.call(EVENTS, name)) {
      try { console.info(`[measure, not sent] ${name}`, { at, band }) } catch {}
    }
    return
  }
  if (!Object.prototype.hasOwnProperty.call(EVENTS, name)) return
  if (refused()) return
  listen()
  const row = { e: name, t: Date.now() }
  if (Number.isFinite(at)) row.at = Number(at)
  if (band && BANDS.has(band)) row.band = band
  queue.push(row)
  // A queue that grows without bound on a long session is a memory leak and
  // a request nobody wants at the end of it.
  if (queue.length >= 12) flush()
}

// A score read as one of four words rather than a number, because the
// question is whether a run went well and the number is the reader's.
export function bandFor(score, total) {
  if (!total) return null
  const pct = score / total
  if (pct >= 0.99) return "complete"
  if (pct >= 0.7) return "high"
  if (pct >= 0.4) return "middling"
  return "low"
}
