// ── ENGLISH OR ITALIAN, BY THE READER'S CHOICE ──────────────────────────────
//
// Simone: a lot of the people trying the site translate the page into
// Italian with the browser, so let us make that comfortable and do it
// ourselves, with one button; and when it is on, Pi speaks with the
// browser's Italian male voice, always the same one. He chose to have it
// translated by hand, a stage at a time, rather than by a machine: the
// way in first (the intro, the three questions, the home page, Pi's own
// lines), then the chapters one by one.
//
// How it works. Every translated string is written where it is used, in
// both languages, as L("English", "Italiano"). L reads the current choice,
// so a screen is translated by wrapping its strings and nothing else; a
// string nobody has translated yet simply stays English. The choice lives
// in localStorage and on <html lang>, and changing it fires an event the
// app re-renders on.
//
// Pi's voice. An Italian line plays its Italian recording (public/voice/it,
// made by tools/say.py) or, with none, the browser's Italian voice; it is
// recognised as Italian when, and only when, it is an Italian line. L remembers every Italian string it hands out, and
// Coach asks isItalianLine() before deciding how to say something. A line
// that is still English inside an Italian session (a chapter not yet
// translated) keeps Pi's own recorded voice rather than being read with an
// Italian accent.

import { speakable, speakableIt } from "./speakable"

const KEY = "kaus_lang"
export const LANG_EVT = "kaus-lang"

let current = (() => {
  try { return localStorage.getItem(KEY) === "it" ? "it" : "en" } catch { return "en" }
})()

const said = new Set()

function applyHtml() {
  try { document.documentElement.lang = current } catch {}
}
applyHtml()

export function getLang() { return current }
export const isIt = () => current === "it"

export function setLang(l) {
  const next = l === "it" ? "it" : "en"
  if (next === current) return
  current = next
  try { localStorage.setItem(KEY, next) } catch {}
  applyHtml()
  try { window.dispatchEvent(new Event(LANG_EVT)) } catch {}
}

// The one function every translated string goes through. The Italian may
// be a string or, for a sentence with something in the middle of it, any
// React node; only strings are remembered as speakable.
export function L(en, it) {
  if (current !== "it" || it == null) return en
  if (typeof it === "string") remember(it)
  return it
}

const norm = t => String(t || "").replace(/\s+/g, " ").trim()

// Is this a sentence Pi should say in Italian? Registered by L, or marked
// explicitly by a caller that builds the sentence itself.
// Both the written form and the form Coach hands the engine are kept, since
// some callers pass the sentence through speakable() first.
function remember(t) {
  const a = norm(t)
  if (!a) return
  said.add(a)
  try { said.add(norm(speakable(a))) } catch {}
  // and the Italian reading, which is what the drain hands the engine
  try { said.add(norm(speakableIt(a))) } catch {}
}
export function markItalian(t) { remember(t); return t }
export function isItalianLine(t) {
  if (current !== "it") return false
  const a = norm(t)
  if (!a) return false
  if (said.has(a)) return true
  // A long line is sometimes shortened to its first sentence and its
  // question before it is spoken (spokenHook in Coach.jsx), so a piece of a
  // known Italian line counts as Italian too.
  const head = a.slice(0, 48)
  for (const x of said) if (x.includes(head)) return true
  return false
}

// Did the reader's browser arrive asking for Italian? Used only to make
// the switch easier to see, never to switch on its own.
export function prefersItalian() {
  try {
    const ls = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]
    return ls.some(x => /^it\b/i.test(String(x || "")))
  } catch { return false }
}

// ── THE CHAPTERS' NAMES IN ITALIAN ───────────────────────────────────────
// Used by the screens that are translated. A screen that is still English
// keeps the English names, so a sentence is never half one language.
const CH_IT = {
  1: ["Equazioni di secondo grado", "Secondo grado"],
  2: ["Disequazioni di secondo grado", "Disequazioni"],
  3: ["Sistemi di equazioni", "Sistemi"],
  4: ["Polinomi", "Polinomi"],
  5: ["Studio di funzione", "Funzioni"],
  6: ["Successioni", "Successioni"],
  7: ["Limiti", "Limiti"],
  8: ["Trigonometria", "Trigonometria"],
  9: ["Geometria analitica 2D", "Geometria 2D"],
  10: ["Logaritmi ed esponenziali", "Log ed esp"],
  11: ["Calcolo combinatorio", "Combinatoria"],
  12: ["Probabilità", "Probabilità"],
  13: ["Numeri complessi", "Numeri complessi"],
  14: ["Geometria euclidea", "Euclidea"],
  15: ["Teoria dei numeri", "Teoria dei numeri"],
  16: ["Matematica finanziaria", "Finanziaria"],
  17: ["Equazioni parametriche", "Parametriche"],
  18: ["Geometria analitica 3D", "Geometria 3D"],
  19: ["Dimostrazioni", "Dimostrazioni"],
  20: ["Matematica olimpica", "Olimpiadi"],
  21: ["Derivate", "Derivate"],
  22: ["Integrali", "Integrali"],
}
const CAT_IT = { Algebra: "Algebra", Analysis: "Analisi", Geometry: "Geometria",
                 Discrete: "Discreta", Applied: "Applicata", Foundations: "Fondamenti" }
export function chName(meta, n, short = false) {
  const en = meta ? (short ? meta.short || meta.name : meta.name) : ""
  if (current !== "it" || !CH_IT[n]) return en
  return CH_IT[n][short ? 1 : 0]
}
export function catName(cat) {
  return current === "it" && CAT_IT[cat] ? CAT_IT[cat] : cat
}

// ── HOW FAR EACH CHAPTER HAS COME ────────────────────────────────────────
// What is translated, chapter by chapter, so a screen can say so honestly:
// `practice` the questions and the beliefs, `learn` all the slides, and
// `slides` how many of the slides from the start are done while `learn` is
// still false. A chapter missing here is still English inside.
export const IT_READY = {
  1: { practice: true, learn: true },
  2: { practice: true, learn: true },
  3: { practice: true, learn: true },
  4: { practice: true, learn: true },
  5: { practice: true, learn: true },
  6: { practice: true, learn: true },
  7: { practice: true, learn: true },
  8: { practice: true, learn: true },
  9: { practice: true, learn: true },
  10: { practice: true, learn: true },
  11: { practice: true, learn: true },
  12: { practice: true, learn: true },
  13: { practice: true, learn: true },
  14: { practice: true, learn: true },
  15: { practice: true, learn: true },
  16: { practice: true, learn: true },
  17: { practice: true, learn: true },
  18: { practice: true, learn: true },
  19: { practice: true, learn: true },
  20: { practice: true, learn: true },
  21: { practice: true, learn: true },
  22: { practice: true, learn: true },
}
export function chapterItalian(n) { return IT_READY[n] || { practice: false, learn: false } }
