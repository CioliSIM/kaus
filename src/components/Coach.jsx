import { useState, useEffect, useRef, useId } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { litText } from "./textSafe"
import { runningAudioCtx, chimedRecently } from "./audio"
import { voiceOn, writeVoicePref } from "./voicePref"
import { speakable, speakableIt } from "./speakable"
import { playRecorded, stopRecorded, unlockAudioFiles, unlockAudioFilesAgain, recordingsPresent, recordedChannelDead, recordedState } from "./voiceFiles"
import { sfxTap } from "./sfx"
import { isItalianLine, L as tr } from "./lang"

// ─────────────────────────────────────────────────────────────────────────────
// THE VOICE: the browser's own SpeechSynthesis, and nothing else. It costs no
// download, it works offline once the page is open, and no text leaves the
// page to reach it. A neural model running in a worker was tried instead and
// removed: the smallest build of it is 86MB over the wire before the first
// word, which is a price a reader pays without being asked.
//
// The engine is fragile in specific ways, and the code below exists to work
// around each of them rather than to drive it.
// ─────────────────────────────────────────────────────────────────────────────

// Playback speed per mood (controls pacing and energy)
const MOOD_SPEED = {
  correct:   1.10,  // sharp and energetic
  wrong:     0.84,  // deliberate, gives time to absorb
  celebrate: 1.18,  // fast and full
  challenge: 0.78,  // intense and slow
  thinking:  0.80,  // measured
  idle:      0.93,  // warm, unhurried
  // Pointing at something on the page. A shade quicker than idle, because
  // the line is getting out of the way of the thing it is pointing at.
  exploring: 1.00,
}


// Apple's phones and tablets run one speech engine with its own rules, and
// three separate repairs below need to know when they are on it. iPadOS
// reports itself as a Mac, so the touch test is part of the question.
const IS_IOS = typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent || "") ||
   (navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1))

let _userGestured = false
let _heldLine = null
// A LINE IS WAITING FOR THE FIRST TOUCH. Chrome refuses speechSynthesis
// before the page has been interacted with, and refuses it silently, so
// without something on screen the reader simply concludes the voice is
// broken. This flag lets the bubble say what is actually happening, and it
// clears itself the moment anything is pressed.
let _audioBlocked = false
const BLOCKED_EVT = "delta-audio-blocked"
function setAudioBlocked(v) {
  if (_audioBlocked === v) return
  _audioBlocked = v
  try { window.dispatchEvent(new Event(BLOCKED_EVT)) } catch {}
}
export function isAudioBlocked() { return _audioBlocked }

// ── HAS THE READER HEARD HIM YET ──────────────────────────────────────────
// True from the first moment a line actually makes a sound, recorded or
// spoken, and not before. Until then every speaker button on the page is a
// labelled "Hear Pi" pill rather than a small grey icon, because a reader on
// a phone whose browser is still holding the sound back has no other way to
// know there is a voice to be had. Simone: make it obvious that the volume
// can be pressed, otherwise nobody understands.
let _heardOnce = false
const HEARD_EVT = "kaus-heard-once"
function markHeard() {
  if (_heardOnce) return
  _heardOnce = true
  try { window.dispatchEvent(new Event(HEARD_EVT)) } catch {}
}
export function useHeardOnce() {
  const [h, setH] = useState(_heardOnce)
  useEffect(() => {
    if (h) return
    const f = () => setH(_heardOnce)
    window.addEventListener(HEARD_EVT, f)
    f()
    return () => window.removeEventListener(HEARD_EVT, f)
  }, [h])
  return h
}
export function useAudioBlocked() {
  const [b, setB] = useState(_audioBlocked)
  useEffect(() => {
    const f = () => setB(_audioBlocked)
    window.addEventListener(BLOCKED_EVT, f)
    f()
    return () => window.removeEventListener(BLOCKED_EVT, f)
  }, [])
  return b
}
const GESTURE_EVT = "delta-first-gesture"

// ── UNLOCKING THE ENGINE INSIDE THE GESTURE, WHICH IS THE ONLY MOMENT ─────
//
// Everything below this line assumes that once the page has been touched,
// speech works. On iOS that is not true. Safari accepts the FIRST
// speechSynthesis.speak() of a page only while a user gesture is still being
// handled: the same tick, not a second later. Every line Pi says arrives
// later than that, after a render, after a route change, after a delay
// measured in whole seconds, so on an iPhone the first line of a visit is
// handed to an engine that has never been unlocked and is dropped without
// an error, without an onstart, and without an onend.
//
// Reported exactly that way: "when a user enters for the first time the
// first coach message is not heard".
//
// The fix is one silent utterance, spoken synchronously in the listener for
// the very first press. It says nothing, at zero volume, and its only job is
// to be the speak() that happens inside the gesture. Everything Pi says
// after it is accepted normally.
//
// It runs on every browser rather than behind a user-agent test: elsewhere
// it is a single empty utterance that costs nothing, and a user-agent test
// is the thing that rots.
let _engineUnlocked = false
function unlockSpeech() {
  if (_engineUnlocked) return
  _engineUnlocked = true
  try {
    const synth = window.speechSynthesis
    if (!synth) return
    const u = new SpeechSynthesisUtterance(" ")
    u.volume = 0
    u.rate = 1
    // iOS picks the device's own default for an utterance with no language,
    // and on a phone set to Italian that default is an Italian voice. Even
    // this silent one is told what it is, so the engine warms up on the
    // right language.
    const v = chosenVoice()
    if (v) { u.voice = v; u.lang = v.lang || "en-GB" } else u.lang = "en-GB"
    synth.speak(u)
  } catch {}
  // The recordings are a second channel and iOS gates it separately, with a
  // rejected promise rather than an error. One tap clears both.
  try { unlockAudioFiles() } catch {}
}

// ── A TOUCH IS NOT ALWAYS A GESTURE ──────────────────────────────────────
// Simone: sometimes the coach's messages are not heard. One reason was
// here. The first finger on a phone screen is nearly always the start of a
// SCROLL, and a scroll is not what a browser counts as a gesture: Chrome
// and Safari only lift the autoplay gate on a tap, a click or a key. But
// touchstart flipped this flag, so from the first swipe the app believed
// it could speak, spent its one unlock attempt on a touch that did not
// count, and every recording after it was refused by the browser and shown
// in silence until the reader happened to tap something. Where the browser
// can be asked (navigator.userActivation) it is asked; elsewhere only a
// tap-shaped event counts. Nothing is marked, and nothing is spent, until
// the gesture is real.
function _realGesture(e) {
  try {
    const ua = navigator.userActivation
    if (ua) return !!(ua.isActive || ua.hasBeenActive)
  } catch {}
  return !e || e.type !== "touchstart"
}

if (typeof window !== "undefined") {
  const _markGesture = (e) => {
    if (!_realGesture(e)) return
    const first = !_userGestured
    _userGestured = true
    setAudioBlocked(false)
    // Synchronous, and before anything else: the unlock has to be the first
    // thing this handler does or it is no longer inside the gesture.
    unlockSpeech()
    if (first) { try { window.dispatchEvent(new Event(GESTURE_EVT)) } catch {} }
  }
  window.addEventListener("pointerdown", _markGesture, { once: false, passive: true })
  window.addEventListener("keydown", _markGesture, { once: false, passive: true })
  window.addEventListener("touchstart", _markGesture, { once: false, passive: true })
  // The events that do carry activation on a touch screen: the end of a
  // tap, and the click it becomes.
  window.addEventListener("touchend", _markGesture, { once: false, passive: true })
  window.addEventListener("pointerup", _markGesture, { once: false, passive: true })
  window.addEventListener("click", _markGesture, { once: false, passive: true })
  // ONE LINE KEPT FOR THE FIRST PRESS. A line that arrived before the
  // reader had touched anything, or that the browser refused, is not
  // thrown away any more: the latest one waits, and if it is still the
  // current line when the reader first taps, it is said then. Only one,
  // so a tap never releases a pile of sentences at once.
  window.addEventListener(GESTURE_EVT, () => {
    const h = _heldLine
    _heldLine = null
    if (!h || h.gen !== _speechGen || Date.now() - h.at > 20000) return
    setTimeout(() => { if (h.gen === _speechGen) piSpeak(h.text, h.mood) }, 250)
  })
}

// ASKING THE BROWSER, INSTEAD OF FINDING OUT BY LOSING A SENTENCE.
//
// Chrome will not play speech in a tab that has never been interacted with,
// and everything above this line is recovery after the fact: the line goes
// out, nothing is heard, it is parked and replayed on the first press. That
// is the best that can be done once a line has already been handed over,
// but it is not the best that can be done, because the browser will say so
// in advance. `navigator.userActivation.hasBeenActive` is false exactly
// while the refusal is in force, and the home page can use it to hold the
// greeting instead of spending it.
//
// Only Chrome and the browsers built on it implement this. Where it is
// missing the answer is false, which is right: Firefox and Safari speak
// without a gesture, so there is nothing to wait for.
export function audioNeedsGesture() {
  if (_userGestured) return false
  try {
    const ua = navigator.userActivation
    return !!ua && ua.hasBeenActive === false
  } catch { return false }
}

// The same question as a hook, so a component re-renders the moment the
// page is first pressed.
export function useAudioNeedsGesture() {
  const [need, setNeed] = useState(audioNeedsGesture)
  useEffect(() => {
    if (!need) return
    const f = () => setNeed(audioNeedsGesture())
    window.addEventListener(GESTURE_EVT, f)
    // A gesture the listeners above do not see (a form submit, a drag that
    // started outside the window) still flips the browser's own flag, so
    // the question is asked again on a slow pulse as well.
    const t = setInterval(f, 1000)
    f()
    return () => { window.removeEventListener(GESTURE_EVT, f); clearInterval(t) }
  }, [need])
  return need
}

// ── ONE VOICE, CHOSEN ONCE, AND NEVER LEFT TO THE SYSTEM ──────────────────
//
// Reported from an iPhone, and it was two faults wearing one coat: the voice
// changed in the middle of a session, and one of the voices was reading
// English with the wrong accent and the wrong sounds.
//
// Both come from the same place. buildUtterance used to call getVoices() and
// choose again for EVERY line. On iOS that list is not stable: it is empty
// for the first moments of a page, it can come back empty again later, and
// it is populated in more than one step. So one line was built while the
// list held the chosen voice and the next while it held nothing, and the
// guard `if (voices.length)` meant the second line went out with no voice
// set at all.
//
// An utterance with no voice is not read in a default English voice. It is
// read by whatever the DEVICE prefers, and on an Italian iPhone that is an
// Italian voice reading English words with Italian vowels. That is the
// "pronuncia male", and the male and female alternating is simply the engine
// handing back a different default from one line to the next.
//
// So: the name is chosen once from the first non-empty list and kept. Every
// utterance looks that name up in the CURRENT list, because iOS can refuse a
// voice object left over from an earlier call, and falls back to the last
// object that worked rather than to nothing. And utt.lang is always set, so
// that even in the worst case the engine is told which language this is.
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|pipe organ|princess|ralph|rocko|superstar|trinoids|whisper|wobble|zarvox|fred|grandma|grandpa|flo|eddy|reed|sandy|shelley|rocko)\b/i
const FEMALE = /(samantha|karen|moira|tessa|fiona|victoria|zira|hazel|alice|allison|susan|aria|jenny|sonia|libby|cortana|martha|nicky|catherine|serena|female)/i

function getBestVoice(voices) {
  // Microsoft neural voices ship with Edge and are available to every
  // browser on Windows, so they head the list. Then the Apple male voices,
  // which is what an iPhone and a Mac actually carry, then the generic ones.
  // GEORGE, OR THE NEAREST THING TO HIM. Simone chose Pi's voice: Microsoft
  // George, recorded through its modern equivalent en-GB-RyanNeural, and
  // every fixed line plays from those recordings. What reaches the browser
  // engine is only the handful of lines that carry the reader's own numbers,
  // so the engine is asked for the same man as nearly as the device has him:
  // British and male first, in the order closest to George, and an American
  // voice only on a device with no British one at all.
  const priority = [
    "Microsoft Ryan Online (Natural) - English (United Kingdom)",
    "Microsoft George - English (United Kingdom)",
    "Microsoft Ryan - English (United Kingdom)",
    "Microsoft Thomas Online (Natural) - English (United Kingdom)",
    "Daniel",              // iOS and macOS, en-GB, the one to want
    "Arthur",              // iOS, en-GB
    "Google UK English Male",
    "Oliver",              // iOS, en-GB
    "Microsoft Guy Online (Natural) - English (United States)",
    "Microsoft Guy - English (United States)",
    "Microsoft David - English (United States)",
    "Microsoft Mark - English (United States)",
    "Aaron",               // iOS, en-US
    "Alex",                // macOS male
    "Gordon",              // iOS, en-AU
    "Google US English",
  ]
  for (const name of priority) {
    const v = voices.find(v => v.name === name)
    if (v) return v
  }
  // Nothing by name. Take an English voice that is neither a novelty voice
  // nor a known female one, then any English voice. voices[0] is deliberately
  // NOT the last resort any more: on a device whose system language is not
  // English it is an Italian or a Spanish voice, which is worse than letting
  // the engine choose by lang alone.
  const en = voices.filter(v => (v.lang || "").toLowerCase().startsWith("en"))
  return en.find(v => !NOVELTY.test(v.name) && !FEMALE.test(v.name))
      || en.find(v => !NOVELTY.test(v.name))
      || en[0]
      || null
}

// The name chosen for this page, and the last object that was accepted.
let _voiceName = null
let _voiceObj = null
export function chosenVoice() {
  let list = []
  try { list = window.speechSynthesis.getVoices() || [] } catch {}
  if (!list.length) return _voiceObj        // keep whatever worked last time
  // A voice a reader picked before the choice was taken away is no longer
  // obeyed: there is one voice for Pi, and a stored name from the old
  // picker would make him two people on that one device.
  if (_voiceName) {
    const again = list.find(v => v.name === _voiceName)
    if (again) { _voiceObj = again; return again }
    // The engine dropped it. Choose again rather than fall back to the
    // device default, which is the fault this whole block exists to stop.
  }
  const v = getBestVoice(list)
  if (v) { _voiceName = v.name; _voiceObj = v }
  return v || _voiceObj
}

// ── PI IN ITALIAN ────────────────────────────────────────────────────────
// The recordings come first (public/voice/it, see tools/say.py). This is
// only what speaks an Italian line when there is no recording for it.
//
// Simone, on the PC: Pi's Italian voice "fa schifo, nemmeno sembra
// italiana". The old choice went by gender before quality: a male name
// first, and on Windows the one Italian male voice Chrome is handed is
// Microsoft Cosimo, a desktop voice from the Windows 8 era that reads
// Italian like a ticket machine. Elsa, the female voice beside it, is
// barely better, and Google's own "Google italiano", which Chrome carries on
// every desktop, is far better than both.
// So the order is quality first now. The neural voices (Edge's "Online
// (Natural)" ones, Diego first because he is the voice the recordings use),
// then Google's, then Apple's (Luca is male and good), and the old desktop
// voices only on a machine that has nothing else. Cosimo is last of all.
const IT_PRIORITY = [
  /^Microsoft Diego Online/i, /^Microsoft Giuseppe/i, /Diego/i,
  /Italian.*\(Natural\)|Online \(Natural\).*Ital/i,
  /^Google italiano/i,
  /^Luca\b/i, /^Alice\b/i, /^Federica\b/i, /^Paola\b/i,
  /^Microsoft Elsa/i,
]
let _itName = null
let _itObj = null
function chosenItalianVoice() {
  let list = []
  try { list = window.speechSynthesis.getVoices() || [] } catch {}
  if (!list.length) return _itObj
  if (_itName) {
    const again = list.find(v => v.name === _itName)
    if (again) { _itObj = again; return again }
  }
  const it = list.filter(v => /^it([-_]|$)/i.test(v.lang || ""))
  let pick = null
  for (const re of IT_PRIORITY) { pick = it.find(v => re.test(v.name)); if (pick) break }
  pick = pick
    || it.find(v => !/cosimo/i.test(v.name) && !NOVELTY.test(v.name))
    || it[0] || null
  if (pick) { _itName = pick.name; _itObj = pick }
  return pick || _itObj
}

// THE FIRST LINE OF A PAGE IS HANDED TO AN ENGINE THAT IS NOT AWAKE YET.
//
// Measured, not guessed: with a stub that drops a line while the voice list
// is still empty, Pi's first two sentences went out in silence and the
// third was the first one heard. That is exactly what was reported from
// Windows Chrome, and it is the same thing every time: `getVoices()` is
// empty for the first few hundred milliseconds of a page, an utterance
// handed over in that window can be swallowed without an error, without an
// onstart and without an onend, and the opening line of the home page is
// always inside it.
//
// So the first utterance of a page waits for the list. Once `voiceschanged`
// has fired, or the list is already there, nothing waits again: the promise
// below is built once and resolved for ever after. The wait is capped,
// because an engine with no voices at all (one synthetic voice, a locked
// down build) would otherwise hold the first line until the cap and then
// speak it anyway, which is what the cap is for.
const VOICE_LIST_WAIT_MS = 1500
let _voicesReady = null
export function voicesReady() {
  if (_voicesReady) return _voicesReady
  _voicesReady = new Promise((done) => {
    const synth = typeof window !== "undefined" && window.speechSynthesis
    if (!synth) { done(); return }
    let settled = false
    let timer = 0
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { synth.removeEventListener("voiceschanged", finish) } catch {}
      done()
    }
    try { if ((synth.getVoices() || []).length) { finish(); return } } catch { finish(); return }
    try { synth.addEventListener("voiceschanged", finish) } catch {}
    timer = setTimeout(finish, VOICE_LIST_WAIT_MS)
    // Asking for the list is what makes some builds populate it.
    try { synth.getVoices() } catch {}
  })
  return _voicesReady
}

// Set the first time any utterance anywhere produces a sign of life. Until
// then the engine has proved nothing, and the watchdog below does not give
// it the benefit of the doubt. See the grace period inside `attempt`.
let _everSpoke = false

// Every attempt builds a NEW utterance. Chrome can leave an utterance
// object in a state where speaking it again reproduces the same silent
// drop, so the retry in webSpeechFallback calls this a second time rather
// than reusing the object that already failed.
// WHAT THE ENGINE SAYS IS NOT ALWAYS WHAT IS WRITTEN. English spells the
// present and the past of "read" the same way, and every speech engine
// guesses the present, so "b and c are read straight off those two" came out
// of Pi as "are reed". Simone caught it on the Vieta slide and asked for it
// to be fixed properly.
//
// The rewrite happens HERE, on the way into the utterance, so the page keeps
// its spelling and only the voice changes. It fires only after an auxiliary,
// which is the one position where the word cannot be the present tense:
// "are read", "is read", "can be read", "has read". A bare "read" is left
// alone, because "read the next line" really is the present.
const SPOKEN_FIXES = [
  [/\b(are|is|was|were|been|be|being|has|have|had)(\s+)read\b/gi,
   (_m, aux, gap) => `${aux}${gap}red`],
]
function forSpeech(text) {
  let out = String(text || "")
  for (const [re, to] of SPOKEN_FIXES) out = out.replace(re, to)
  return out
}

function buildUtterance(text, mood) {
  if (isItalianLine(text)) {
    const u = new SpeechSynthesisUtterance(text)
    const r = MOOD_SPEED[mood] || 0.95
    u.rate = IS_IOS ? Math.min(1.08, Math.max(0.9, r)) : Math.max(0.92, r)
    u.pitch = 1.0
    u.volume = 0.92
    const iv = chosenItalianVoice()
    if (iv) { u.voice = iv; u.lang = iv.lang || "it-IT" } else u.lang = "it-IT"
    return u
  }
  const utt = new SpeechSynthesisUtterance(forSpeech(text))
  // iOS reads the rate on a different curve from the desktop engines: 0.78
  // there is not deliberate, it is slurred, and 1.18 clips the ends of
  // words. The moods keep their shape and lose their extremes.
  const rate = MOOD_SPEED[mood] || 0.95
  utt.rate   = IS_IOS ? Math.min(1.08, Math.max(0.88, rate)) : rate
  utt.pitch  = IS_IOS ? 1.0 : (mood === "celebrate" ? 1.15 : mood === "wrong" ? 0.88 : 1.0)
  utt.volume = 0.92
  const v = chosenVoice()
  if (v) { utt.voice = v; utt.lang = v.lang || "en-GB" }
  else utt.lang = "en-GB"
  return utt
}

// Three engine facts are baked into the browser speech path below.
//
// speechSynthesis reports speaking === true in Chrome even when no audio is
// being produced, so it cannot be used to decide whether to reset the
// engine: in the exact stuck state the watchdog exists to escape, that flag
// is true, and trusting it disables the only recovery path there is.
//
// Calling speak() in the same tick as cancel() is itself a trigger for the
// silent drop, so the real speak call is deferred one tick after cancel().
//
// Chrome stops feeding the engine after roughly fifteen seconds unless it is
// nudged with pause/resume, and a whole line rides on one utterance here and
// can easily run that long.
//
// The watchdog that decides "no audio came, retry" has to allow for the
// engine's preparation time, which grows with the length of the text.
// Measured in Chrome on this project: about 1312ms from speak() to first
// audio for a 196-character line, about 1486ms for a 281-character one. A
// flat allowance trips on every long line, cancels an utterance that was
// about to speak, and reports the line finished a second into something that
// then runs for another thirteen. Anything waiting on that signal acts on
// it, so the line really does stop.
const WATCHDOG_MS = (text) => Math.max(2500, 900 + (text || "").length * 5)

// CHROME WILL NOT SPEAK BEFORE THE PAGE HAS BEEN TOUCHED.
//
// speechSynthesis.speak() called before any user activation is refused, and
// refused silently: no error, no onstart, nothing in the console. On this
// site that is not an edge case, it is the first thing that happens. Pi
// arrives on the home page by himself, three seconds after the page loads
// and before the reader has clicked anything, so his opening line was being
// handed to an engine that was never going to play it. The watchdog retried
// once, gave up, and the line was gone for good: the reader scrolls, nothing
// is ever said, and the voice looks broken rather than blocked.
//
// So a line that produces no audio while the page has never been touched is
// not thrown away. It waits for the first press or keystroke and then plays,
// which in practice is a second or two later. The wait is capped, and it is
// abandoned the moment anything newer is queued, so a line can never arrive
// long after the bubble that carried it.
// Nine seconds, not fifteen. The line being held is now visibly held: the
// bubble says it is waiting for a press. Fifteen seconds of a held sentence
// with no press is a reader who is not going to press, and making them wait
// that long before Pi carries on reads as a hang rather than as patience.
const GESTURE_WAIT_MS = 9000
// A HELD LINE BELONGS TO THE SCREEN THAT WROTE IT.
//
// The first press on the page is very often the reader leaving: Pi's
// opening line on the home page is held for a gesture, and the gesture is
// the tap that opens a chapter. The held line then played into a screen it
// had nothing to do with and was cut a few hundred milliseconds later by
// that screen's own silence, so the reader saw a bubble, heard one word,
// and decided the voice was broken. Every hold registers its abandon here
// so that stopSpeaking(), which is what navigation calls, drops it instead
// of letting it surface somewhere else.
let _held = []
// ONE READER WHO DOES NOT PRESS IS ENOUGH TO KNOW.
//
// Every line held for a press costs nine seconds before it gives up, and a
// reader who let the first one expire is not going to press for the second
// either: the greeting then takes eleven seconds a sentence and reads as a
// hang. Once a hold has run out, the rest of the page stops holding and
// Pi simply carries on at reading pace. Nothing is lost by it: the gesture
// listener at the top of this file is still armed, so the first press at
// any point turns the voice back on for everything after it.
let _holdGaveUp = false
function dropHeldLines() {
  const all = _held
  _held = []
  for (const abandon of all) { try { abandon() } catch {} }
}
function onFirstGesture(fn, timeoutMs, onTimeout) {
  if (typeof window === "undefined") { onTimeout?.(); return }
  let done = false
  const cleanup = () => {
    clearTimeout(timer)
    window.removeEventListener("pointerdown", go)
    window.removeEventListener("keydown", go)
    _held = _held.filter(x => x !== abandon)
  }
  const go = () => { if (done) return; done = true; cleanup(); fn() }
  const abandon = () => { if (done) return; done = true; cleanup(); onTimeout?.() }
  const timer = setTimeout(() => { _holdGaveUp = true; abandon() }, timeoutMs)
  window.addEventListener("pointerdown", go, { passive: true })
  window.addEventListener("keydown", go, { passive: true })
  _held.push(abandon)
}

function webSpeechFallback(text, mood, onEnd, onStart, isStale = () => false) {
  if (!window.speechSynthesis) { onEnd?.(); return }
  const synth = window.speechSynthesis
  let finished = false
  let nudge = null
  let retrying = false
  // Set the moment the line is handed to the first press. The watchdog
  // below must not also fire on a parked line: it did, and the line was
  // then attempted twice more into the same refusal while the press was
  // still being waited for.
  let parked = false
  function finish() {
    if (finished) return
    finished = true
    if (nudge) { clearInterval(nudge); nudge = null }
    onEnd?.()
  }

  function attempt(isRetry) {
    const utt = buildUtterance(text, mood)
    // The voice list can still be empty on the first call of a page, in
    // which case this utterance plays with the browser default voice. The
    // one-shot voiceschanged listener has an empty handler and does nothing
    // with the voices; later utterances pick one up from getVoices.
    if (!utt.voice) {
      synth.addEventListener("voiceschanged", () => {}, { once: true })
    }
    let started = false
    // PROOF OF LIFE, NOT JUST PROOF OF START.
    //
    // Chrome does not always fire onstart, and the watchdog below treated a
    // missing onstart as a dead engine: it called cancel() on an utterance
    // that was halfway through a sentence and started it again from the
    // top. From the reader's side that is Pi stopping dead mid-word, which
    // is the reported "si blocca a metà di parlare". onboundary fires once
    // per word on every engine that is really producing audio, so a single
    // boundary event is enough to know the line is alive and leave it
    // alone.
    let progressed = false
    utt.onboundary = () => { progressed = true; _everSpoke = true }
    utt.onstart = () => {
      progressed = true
      _everSpoke = true
      if (!started) { try { onStart?.() } catch {} }
      started = true
      // Chrome stops feeding the engine after roughly fifteen seconds unless
      // it is nudged. Harmless on engines that never needed it.
      if (!nudge) {
        nudge = setInterval(() => {
          try {
            if (finished) return
            if (synth.speaking && !synth.paused) { synth.pause(); synth.resume() }
          } catch {}
        }, 8000)
      }
    }
    utt.onend   = finish
    // An interrupt caused by the watchdog's own retry is not the end of the
    // line. Calling finish() there resolves the promise and reports onEnd
    // while the retry is still on its way to the speakers, so everything
    // waiting on the end of speech acts a second into a line that is about
    // to run much longer. See WATCHDOG_MS above.
    utt.onerror = (e) => { if (retrying && e?.error === "interrupted") return; finish() }
    synth.speak(utt)
    // NOT EVERY BROWSER REFUSES, SO TRY, BUT FIND OUT FAST.
    //
    // Before the page has been touched, Chrome drops speak() on the floor
    // and says nothing; Firefox and Safari, and Chrome in a tab the reader
    // has already used, play it. Refusing to try would silence the home page
    // on the browsers that would have spoken, and waiting for the full
    // watchdog and a retry wastes five to seven seconds on the one that
    // will not, by which time the bubble has moved on and the reader hears
    // a line that no longer matches the screen. So the line goes out, and if
    // nothing has started by the time any normal engine would have started
    // (measured in this project: about 1312ms to first audio on a long
    // line), it is parked for the first press instead of being retried into
    // the same refusal. The press itself is then what you hear.
    if (!_userGestured) {
      setTimeout(() => {
        if (started || progressed || finished || _userGestured || parked) return
        // A hold has already run out on this page, so the engine is
        // refusing and nobody is pressing. Take the line back rather than
        // leave it in the engine, where it could surface a second later
        // on top of the sentence that replaced it.
        if (_holdGaveUp) { try { synth.cancel() } catch {} finish(); return }
        // Same rule as the watchdog below: a line nobody is waiting for
        // any more does not get to cancel the one that replaced it.
        if (isStale()) { finish(); return }
        synth.cancel()
        parked = true
        setAudioBlocked(true)
        onFirstGesture(() => {
          parked = false
          if (finished || isStale()) { finish(); return }
          retrying = false
          attempt(false)
        }, GESTURE_WAIT_MS, () => {
          // Nobody touched the page in fifteen seconds. Give the voice up
          // for this line and clear the flag, or the bubble waits for a
          // press that is never coming and Pi never says anything again.
          parked = false
          setAudioBlocked(false)
          finish()
        })
      }, 1600)
    }
    // One grace period before the watchdog is believed. An engine that is
    // speaking but silent about it (no onstart, no boundary) still reports
    // speaking === true; that flag alone is not trustworthy in the stuck
    // state, but combined with "we have not retried yet" it is worth one
    // more wait rather than a cut.
    let graced = false
    setTimeout(function check() {
      if (started || progressed || finished || parked) return
      // A SUPERSEDED LINE MUST NOT TOUCH THE ENGINE. This watchdog exists
      // because Chrome sometimes takes a line and plays nothing, and its
      // remedy is cancel() followed by a fresh attempt. It never asked
      // whether the line it is rescuing is still the line anybody wants.
      // The sequence that produced two voices: line A is handed over and
      // does not start; a priority line B interrupts, which bumps the
      // generation and calls cancel(); Chrome does not always fire
      // onerror for an utterance that never started, so A's `finished`
      // stays false; B begins speaking; A's watchdog then fires, decides
      // the engine is stuck, cancels B mid-word and speaks A again on top
      // of it. `isStale` is the generation check the drain already passes
      // in for exactly this, and from here on every branch that cancels
      // or re-speaks consults it first.
      if (isStale()) { finish(); return }
      // THE GRACE PERIOD IS EARNED, NOT GIVEN. It exists because Chrome
      // can be mid-sentence without ever firing onstart, and `speaking`
      // is the only hint there is. But `speaking` is also true in the
      // silent-drop state, and on the FIRST line of a page that is the
      // likelier of the two: nothing has been heard yet, so there is no
      // sentence this could be in the middle of. Waiting another full
      // watchdog there costs the opening line two and a half seconds it
      // does not have, which is how it used to be overtaken and lost.
      if (!graced && !isRetry && synth.speaking && _everSpoke) {
        graced = true
        setTimeout(check, WATCHDOG_MS(text))
        return
      }
      if (!isRetry) {
        // Stuck: hard reset and try once more with a brand new utterance.
        // Reusing the one that already failed reproduces the stuck state.
        retrying = true
        synth.cancel()
        setTimeout(() => {
          if (isStale() || finished) { retrying = false; finish(); return }
          attempt(true); retrying = false
        }, 60)
      } else if (!_userGestured && !isStale() && !_holdGaveUp) {
        // Nothing played, and nobody has touched the page yet: this is the
        // autoplay refusal described at GESTURE_WAIT_MS, not a broken
        // engine. Hold the line for the first press instead of losing it.
        parked = true
        setAudioBlocked(true)
        onFirstGesture(
          () => {
            parked = false
            if (isStale() || finished) { finish(); return }
            retrying = false
            attempt(false)
          },
          GESTURE_WAIT_MS,
          () => { parked = false; setAudioBlocked(false); finish() }
        )
      } else {
        // Retried once and still nothing: give up cleanly rather than
        // leave the queue hanging forever. The warning is logged so the
        // failure is visible in the console instead of being silent.
        console.warn("[Coach] speechSynthesis produced no audio after 2 attempts for:", text)
        finish()
      }
    }, WATCHDOG_MS(text))
  }

  synth.cancel()
  // The list first, then the line. Resolved instantly on every call after
  // the first of the page, so this costs one microtask and nothing else.
  //
  // Forty milliseconds is enough for the desktop engines to finish tearing
  // down what cancel() just stopped. It is not enough on iOS: there the
  // teardown is asynchronous and an utterance handed over inside that window
  // is dropped in the usual way, in silence, which on a phone is most of
  // Pi's lines because every one of them is preceded by a cancel.
  const CANCEL_SETTLE_MS = IS_IOS ? 180 : 40
  voicesReady().then(() => {
    setTimeout(() => { if (isStale()) { finish(); return } attempt(false) }, CANCEL_SETTLE_MS)
  })
}

// ── Speech queue: prevents messages talking over each other ──────────────────
let _speechQueue = []
let _isSpeaking  = false
let _speechGen   = 0   // bumped by stopSpeaking and by a priority
                        // line, so an in-flight sentence loop notices and
                        // bails instead of continuing to talk over whatever
                        // interrupted it.

// Every engine behind `_speakOne` simply DROPS characters it has no phoneme
// for, so a line written with real notation reaches the ear as a mangled
// fragment unless the notation is turned into words first.
//
// This runs on the way to the voice engine ONLY: the on-screen bubble still
// renders the real symbols, so nothing visual changes. Order matters below,
// multi-character forms first, then single symbols, then the digit-level
// subscripts and superscripts, so that a compound such as the inverse
// marker becomes one word rather than two.


// Every place that waits for a line to finish also needs a fallback for the
// case where speech never reports back (autoplay blocked, engine error), and
// a fallback timer with a cap fires while a long line is still playing,
// which cuts the line off mid-sentence. Short lines finish first, so only
// the long ones break. Two things keep a waiter honest:
//
//   estimateSpeechMs  one estimate, measured from this project's own
//                     timings, with a wide margin and deliberately NO cap.
//                     A 48-character line was measured at about 3.13s, some
//                     65ms per character; the estimate allows 110ms per
//                     character plus 2.5s, with a 3.5s floor.
//   the onStart hook  a real signal that audio began, passed through
//                     piSpeak, so a waiter does not have to infer it from a
//                     clock.
//
// With both, a waiter can keep a SHORT timer for "it never started" and a
// generous one for "it started and never came back", instead of one timer
// trying to be both.
export function estimateSpeechMs(text) {
  const chars = (text || "").length
  if (!chars) return 0
  return Math.max(3500, Math.round(chars * 110) + 2500)
}

async function _speakOne(text, mood, speed, onStart, isStale) {
  await new Promise(resolve => webSpeechFallback(text, mood, resolve, onStart, isStale))
}

// An interrupted drain must not clear `_isSpeaking` when a NEWER drain
// already holds it. A priority interrupt sets the flag false and starts the
// new loop, which sets it true again, and only then does the old loop's
// awaited sentence resolve and notice the generation changed. Writing false
// there leaves the next enqueued line looking at an idle engine, which
// starts a second playback on top of the first: two voices at once. Each
// drain takes an id and only releases the flag while it is still the drain
// holding it.
let _drainId = 0
async function _drainQueue() {
  if (_isSpeaking || _speechQueue.length === 0) return
  _isSpeaking = true
  const myDrain = ++_drainId
  const release = () => { if (_drainId === myDrain) _isSpeaking = false }
  const gen = _speechGen
  const { text, mood, onEnd, speed, onStart } = _speechQueue.shift()
  let announced = false
  const announce = () => { if (!announced) { announced = true; try { onStart?.() } catch {} } }
  // Math notation becomes words on the way to the voice engine only; the
  // on-screen bubble keeps the real symbols (see `speakable`).
  //
  // A line is spoken as ONE utterance. Chunking it hands a fragile engine a
  // fresh utterance every couple of seconds, and every one of those handoffs
  // is a chance for Chrome to swallow the rest of the line. It already pauses
  // correctly at the punctuation inside a line, so it gets the whole line and
  // is left alone until it finishes. The loop below survives from a second
  // engine that did want short chunks, and runs once.
  // An Italian line gets the Italian reading of its notation ("x al
  // quadrato", not "x squared") and looks for its recording in /voice/it/,
  // which say.py fills with an Italian voice. The two languages share the
  // rest of this path, including the rule that a build with recordings
  // never hands a line to a second voice.
  const italian = isItalianLine(text)
  const spoken = italian ? speakableIt(text) : speakable(text)
  const vdir = italian ? "it" : ""

  // ── NOTHING IS SPOKEN BEFORE THE READER HAS TOUCHED ANYTHING ─────────
  //
  // Simone, after the recordings went up: the first two coach messages on
  // arriving at the site are never heard. They were not: a browser refuses
  // to play audio in a tab nobody has interacted with, the recording came
  // back refused, and since a line with no sound now stays silent rather
  // than falling back to the engine, the first two sentences of the visit
  // went into the void. The engine path has waited for a press for months
  // (see onFirstGesture); the recorded path never did.
  //
  // It is not fixed by waiting either. Four lines parked on a first press
  // would all arrive at once the moment somebody taps, which is a worse
  // thing than silence. The arrival is WRITTEN now, and the voice starts
  // from the reader's first action, which is what Simone asked for in the
  // same breath: "il coach non farlo parlare appena entri nel sito, fallo
  // presentare con un messaggio".
  // So a line that arrives before any gesture is dropped from the queue, not
  // held: its words are on the screen, where they were always going to be,
  // and the reader has lost nothing they could have heard.
  if (!_userGestured) {
    _heldLine = { text, mood, gen, at: Date.now() }
    release()
    if (gen !== _speechGen) return
    onEnd?.()
    setTimeout(_drainQueue, 60)
    return
  }

  // ── A RECORDING FIRST, WHEN THERE IS ONE ──────────────────────────────
  // public/voice holds Pi read by a proper voice, one file per line, named
  // from the words themselves (see voiceFiles.js). When the file is there it
  // plays and the engine below is never asked; when it is not, nothing is
  // lost and the browser speaks the line as it always did. A reader never
  // hears both and never hears neither.
  const heard = await playRecorded(spoken, { dir: vdir, onStart: () => { markHeard(); announce() }, isStale: () => gen !== _speechGen })
  // REFUSED BY THE BROWSER is not the same as NOT RECORDED. The file is
  // there and the tab is not allowed to play it yet: the gate is closed
  // after all, so it is marked closed again and the line waits for the
  // first real press, exactly like a line that came before any gesture.
  if (heard === "blocked") {
    setAudioBlocked(true)
    _userGestured = false
    _engineUnlocked = false
    try { unlockAudioFilesAgain() } catch {}
    _heldLine = { text, mood, gen, at: Date.now() }
    release()
    if (gen !== _speechGen) return
    onEnd?.()
    setTimeout(_drainQueue, 60)
    return
  }
  if (heard) {
    release()
    if (gen !== _speechGen) return
    onEnd?.()
    setTimeout(_drainQueue, 120)
    return
  }

  // ── ONE VOICE, OR NONE ────────────────────────────────────────────────
  // There is no recording for this line. On a build that carries recordings
  // that is NOT a reason to hand it to the browser's engine: a reader who
  // has been listening to Pi would hear a stranger read one sentence and
  // then Pi again, which is what Simone met on opening Systems of Equations
  // and the single thing he said he could not stand about the voice.
  // The line is not lost: every word of it is on the screen, where it was
  // being read from. What it loses is the voice, and it keeps the TIME,
  // because the pacing of this app is built on how long a line takes to say
  // and the callbacks that advance beats and close bubbles hang off it. So
  // the queue holds for as long as the line would have taken and then
  // carries on, silently. estimateSpeechMs is the same clock the rest of
  // the file uses.
  // Two exits keep the engine: a build with no recordings in it at all, and
  // a session whose recordings have been taken away by the network. In both
  // of those nothing can mismatch, because there is nothing to mismatch
  // with.
  // AND ONE SAFETY UNDER ALL OF IT. The marker says this build carries
  // recordings; it cannot prove they were actually deployed. If three lines
  // have come back 404 and not one file has ever played, the folder did not
  // ship, and the choice stops being between two voices and becomes one
  // between a voice and none at all. Then the engine comes back.
  // Three and not six, because six was never reached: measured with every
  // file 404ing and the marker served, a whole session on the home page asks
  // for four lines and the reader sat in silence through all of them. And
  // three is safe on a real build precisely because the coverage was
  // measured: ux/voiceharvest.mjs walked 232 slides, the home, the questions
  // and three practice runs, and every one of the 243 lines it heard has a
  // recording. For this to trip there, a reader would have to meet three
  // brand new uncovered lines before a single recorded one.
  const rec = recordedState()
  const markerLies = !rec.proved && rec.absentCount >= 3
  if (!markerLies && !recordedChannelDead() && await recordingsPresent(vdir)) {
    announce()
    // READING TIME, NOT SPEAKING TIME. estimateSpeechMs is a generous upper
    // bound built to decide when an engine has stopped answering, 110ms a
    // character plus two and a half seconds, which on a ninety character
    // line is twelve seconds of nothing. A line nobody is reading aloud is
    // taken in by the eye instead, at something closer to twenty-two
    // characters a second, so the hold is 45ms a character between about
    // one and six seconds: long enough that the next line does not tread on
    // this one, short enough that the silence never feels like a hang.
    const wait = Math.min(6000, Math.max(1100, spoken.length * 45))
    await new Promise(r => setTimeout(r, wait))
    release()
    if (gen !== _speechGen) return
    onEnd?.()
    setTimeout(_drainQueue, 120)
    return
  }

  const sentences = [spoken]
  for (let i = 0; i < sentences.length; i++) {
    if (gen !== _speechGen) { release(); return } // interrupted mid-speech
    await _speakOne(sentences[i], mood, speed, () => { markHeard(); announce() }, () => gen !== _speechGen)
    if (gen !== _speechGen) { release(); return }
    if (i < sentences.length - 1) await new Promise(r => setTimeout(r, 240))
  }
  release()
  onEnd?.()
  setTimeout(_drainQueue, 120)
}

export async function piSpeak(text, mood = "idle", onEnd, priority = false, onStart = null) {
  const speed = MOOD_SPEED[mood] || 1.0
  if (priority) {
    // High priority (e.g. welcome): clear queue and interrupt
    _speechGen++
    _speechQueue = []
    if (window.speechSynthesis) window.speechSynthesis.cancel()
    _isSpeaking = false
  }
  _speechQueue.push({ text, mood, onEnd, speed, onStart })
  _drainQueue()
}

export function isSpeaking() { return _isSpeaking }

export function stopSpeaking() {
  _speechGen++               // tell any in-flight sentence loop to stop
  _speechQueue = []          // clear the queue, nothing else should play
  _isSpeaking = false
  dropHeldLines()            // and a line waiting for a press is not owed one
  stopRecorded()             // and a recording stops the same way a voice does
  if (window.speechSynthesis) window.speechSynthesis.cancel()
}

// Trigger voice list load for Web Speech fallback
if (typeof window !== "undefined") {
  setTimeout(() => window.speechSynthesis?.getVoices(), 200)
}

// THERE USED TO BE A SECOND NUDGE HERE, AND TWO ARE WORSE THAN ONE.
//
// Chrome stops feeding the engine after about fifteen seconds unless it is
// nudged with pause/resume, so the utterance in `attempt` above runs its
// own 8s nudge for as long as it is speaking and clears it the moment the
// line finishes. A second, module-wide interval on its own 8s phase added
// nothing (it also only acted while `speaking` was true, i.e. only while
// the first one was already running) and landed its pause() at an
// unrelated moment in the word, which is one more chance for Chrome to drop
// the rest of the line. The per-utterance nudge is the only one now.

// SOUND STINGS: played before speaking
// ─────────────────────────────────────────────────────────────────────────────
// The gesture gate stays here, because this file is the one that knows
// whether the reader has touched anything yet. The context itself is the
// application's, not Pi's: see audio.js.
function ac() {
  if (!_userGestured) return null
  return runningAudioCtx()
}
function tone(f,d,du,v,tp="sine") {
  const c=ac(); if(!c) return
  try {
    const o=c.createOscillator(),g=c.createGain()
    o.connect(g);g.connect(c.destination);o.frequency.value=f;o.type=tp
    const t=c.currentTime+d
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.03)
    g.gain.exponentialRampToValueAtTime(.001,t+du);o.start(t);o.stop(t+du+.04)
  } catch {}
}
export function piSound(mood) {
  // The practice card has just chimed for this answer: see markChime.
  if ((mood === "correct" || mood === "wrong") && chimedRecently()) return
  if(mood==="correct")  { tone(523,0,.14,.14);tone(659,.09,.14,.15);tone(784,.18,.14,.15);tone(1047,.30,.38,.19) }
  // Soft and curious rather than a harsh buzzer. A wrong answer is a
  // normal step in learning, not a penalty, so the sound does not scold.
  if(mood==="wrong")    { tone(330,0,.16,.09,"sine");tone(294,.14,.22,.08,"sine") }
  if(mood==="celebrate"){ [392,494,523,659,784,1047].forEach((f,i)=>tone(f,i*.10,.30,.16));tone(523,.75,.65,.13);tone(659,.75,.65,.13);tone(784,.75,.65,.13) }
  if(mood==="thinking") { tone(330,0,.08,.07);tone(380,.2,.08,.07) }
  if(mood==="challenge"){ [0,.08,.16].forEach(d=>tone(200,d,.07,.10,"sawtooth")) }
  if(mood==="idle")     { tone(440,0,.09,.06) }
  // Two notes rising: "have a look at this", not an announcement.
  if(mood==="exploring"){ tone(392,0,.08,.06);tone(523,.10,.10,.07) }
}

// ── Vocal exclamations: short human-like reactions ───
// Formant-shaped bursts mimicking "Yes!", "Hmm", "Argh", "Ooh"
function exclaim(freqs, durs, vols, type="sawtooth") {
  const c = ac(); if (!c) return
  try {
    const t0 = c.currentTime
    let cursor = 0
    freqs.forEach((f, i) => {
      const dur = durs[i]
      const o = c.createOscillator(), o2 = c.createOscillator()
      const g  = c.createGain(),       filt = c.createBiquadFilter()
      o.type = type; o.frequency.setValueAtTime(f, t0+cursor)
      o.frequency.exponentialRampToValueAtTime(f*0.92, t0+cursor+dur)
      o2.type = "triangle"; o2.frequency.value = f*2
      filt.type = "bandpass"; filt.frequency.value = f*2.5; filt.Q.value = 2
      o.connect(filt); o2.connect(filt); filt.connect(g); g.connect(c.destination)
      g.gain.setValueAtTime(0, t0+cursor)
      g.gain.linearRampToValueAtTime(vols[i], t0+cursor+0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t0+cursor+dur)
      o.start(t0+cursor); o.stop(t0+cursor+dur+0.03)
      o2.start(t0+cursor); o2.stop(t0+cursor+dur+0.03)
      cursor += dur * 0.85
    })
  } catch {}
}

export function piExclaim(mood) {
  if (mood === "correct")   exclaim([420, 520], [0.10, 0.16], [0.16, 0.18])              // "Yes!"
  if (mood === "celebrate") exclaim([400, 550, 700], [0.09, 0.10, 0.22], [0.15, 0.17, 0.20]) // "Yes-Ha!"
  if (mood === "wrong")     exclaim([340, 300], [0.13, 0.17], [0.09, 0.08])               // "Hm."
  if (mood === "challenge") exclaim([230, 260], [0.10, 0.14], [0.12, 0.13])               // "Hmf."
  if (mood === "thinking")  exclaim([300, 320], [0.18, 0.20], [0.07, 0.06])               // "Hmm…"
  if (mood === "exploring") exclaim([300, 390], [0.09, 0.13], [0.10, 0.12])               // "Oh?"
}

// ─────────────────────────────────────────────────────────────────────────────
// MESSAGES
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// VOICE. Every pool is written so that sentence LENGTH varies hard inside
// the pool: a three-word line sits next to one with a mid-sentence swerve
// and next to one with a joke. Uniform cadence is what reads as robotic,
// more than word choice ever does. Lines address the reader directly rather
// than describing the event in third person.
//
// The `breaks` pool holds lines where the coach persona visibly slips for a
// sentence: an aside, a confession, a moment outside the frame. getMsg()
// below pulls from it at random, at low odds, ONLY for positive and neutral
// moods. A break-character joke on a missed answer reads as mockery and not
// as warmth, which is why wrong and challenge are excluded.
//
// See getPersonalizedLine below for the layer that reacts to a reader's
// actual numbers rather than to the current event.
// ─────────────────────────────────────────────────────────────────────────────
// ── WHAT PI SAYS, EVERYWHERE ─────────────────────────────────────────────────
// These pools were written in a different voice from the character: an
// American-casual cheerleader. "Nailed it. No notes." "Okay, five straight.
// You're cooking." "Real talk: most people quit around here." "Not gonna
// lie, that’s good." Flattery, hype, and a register that belongs to no
// other sentence in this application.
//
// Pi is a coach, which is not a cheerleader. He stands beside you and
// watches you work, he has seen everybody make the same mistakes, and so
// nothing you do surprises him and nothing you do disappoints him. The
// rewrite holds to five rules:
//
//   SHORT. These are spoken aloud beside a question. Eight words beat
//     twenty, and a two-word line next to a longer one keeps the rhythm
//     from flattening.
//   NEVER FLATTER. "That is it" and "you are clever" are not the same
//     sentence. He says the first and never the second, because praise for
//     a right answer teaches nothing and wears out in a week.
//   SAY WHY, NOT WELL DONE. Where there is a reason, the reason is the
//     line.
//   DRY AND WARM. Understated. No exclamations, no "okay", "alright" or
//     "gonna", because nothing else in this app talks that way.
//   HONEST ABOUT A MISS. Curious, never consoling. A wrong answer is
//     information and he treats it as information.
//   POINT AT THE MATHEMATICS, NOT AT THE READER. Added in the voice pass,
//     and it outranks the other five: a line about how well somebody is
//     doing is spent the moment it is read, and a line about the subject
//     is still worth something tomorrow. See VOICE.md.
// THE VOICE, REWRITTEN. See VOICE.md at the root of the project.
//
// What was here was dry, quick and funny, and it was cold. Every line
// reacted to the READER: correct, quickly, not guessing, careful, right
// reason. A pool of eighteen ways of grading somebody is eighteen lines
// that leave nothing behind, because a compliment dies on contact and the
// subject is still there tomorrow. Simone, and he is right: if the words
// are not loaded with passion they will never pass any on, and a teacher
// without it leaves you exactly where you were standing.
//
// So each line now points at the mathematics rather than at the person.
// The deadpan stays, because passion is not volume and an enthusiasm with
// nothing under it is worse than coldness: it can be heard. What changes
// is what Pi chooses to point at, and the fact that he keeps finding
// things worth pointing at.
//
// These pools fire ANYWHERE in the app, so no line may claim anything
// about the question it landed on. A line may wonder, name something
// general and true, or ask. The sentence that knows what actually
// happened is the per-question note, and it is the only thing allowed to
// diagnose.
// FIVE OF THE BREAKS WERE FACTS THE HOME ALREADY TELLS. This pool fires
// inside a chapter and inside practice; WONDER, PI_HOOKS, GREET_CURIOS,
// QUIPS and AFTERTHOUGHTS fire on the home. Measured across all of them, the
// deck of cards appeared four times, the paper fold three, zero arriving
// late three, Euclid's proof three, a wave as a point on a circle three. A
// reader who spends an afternoon here meets the whole repertoire twice. Each
// fact now has one home: the chaptered pools keep the ones that belong to a
// chapter, the home keeps the ones a reader meets before opening anything,
// and this pool holds what belongs to no chapter at all.
export const MESSAGES = {
  welcome: [
    "There you are. I was halfway through something and it can wait.",
    "Right. Where were we.",
    "Back. Whatever you forgot since last time, you did not forget how to think.",
    "You came back without being asked. That is the part that counts.",
    "Twice this week. I keep count, it is one of my few hobbies.",
    "Good. Sit down, there is something in here I want you to see.",
    "Sooner than I expected. No complaints.",
    "No speech today. Straight in, there is a good one waiting.",
    "I have been thinking about that last question you got. The timing of it.",
    "You again. I like that about you.",
    "Let us pick it up where you dropped it. It kept.",
    "Round two. The version of you that stopped yesterday would find today easier than it expects.",
    "Right, partner.",
    "No streak panic, no reminder, you just came. That is the good kind.",
    "Come in. All of this has been sitting here perfectly still, waiting for somebody to look at it.",
  ],
  // Baseline reactions, used where there is no streak or lives context to
  // react to. Sentence length swings on purpose: a two-word answer next to
  // a full one, so no two in a row land with the same rhythm. What none of
  // them does any more is award marks.
  correct: [
    "Yes. And it was the reading that did it rather than the arithmetic. It usually is.",
    "Right, and for the right reason, which is the rarer of the two.",
    "Clean. Not a wasted step in it.",
    "There it is. That is a tool now and not a fact. You can carry it out of here.",
    "Yes. Read the why anyway. The answer is the small half.",
    "Got it, with one idea rather than three. That is what understanding looks like from the outside.",
    "Right. You checked something before you answered. I saw that.",
    "Yes. That one has caught better people than either of us.",
    "Correct. The next one is the same idea wearing a hat.",
    "Good. The careful answer rather than the fast one, and careful turns into fast by itself.",
    "Yes. Somebody worked for years so that step could feel ordinary to you just now.",
    "Right. Look at how little you actually had to know to get there.",
    "That is the move I would have made.",
    "Yes, and you did not take the bait.",
    "Correct. Keep how you did it, not only what you got.",
    "There. The thing you just used works the same way in every chapter after this one.",
    "Right. Most of what you did without thinking there took somebody a lifetime to find.",
    "Correct. Nothing to add, which from me is the whole speech.",
  ],
  wrong: [
    "No, and this is the useful kind of no. The reason is a line below.",
    "Not that one. I can see exactly where it came from, and in a second so will you.",
    "Missed, and nearly everybody misses it here. There is a reason it is built that way.",
    "Not quite. One step turned somewhere, and the explanation says which one.",
    "No. You were reasoning rather than guessing, and reasoning is the part worth repairing.",
    "Wrong, and usefully wrong. Those are the ones that change something.",
    "Not this time. The idea underneath is one line long.",
    "No. In fairness to you, the trap on that one is beautifully built.",
    "Not it. Something small went sideways, and small is good news.",
    "No. Look at what the answer you picked actually claims, out loud if you can.",
    "Missed. Nothing to feel about, something to read.",
    "No. Most people arrive at exactly that the first time, including the ones who end up good at this.",
    "Wrong, and you can see the shape of it. Keep reading.",
    "No. A wrong answer with a reason under it is worth more than a right one without.",
    "Not that one. Somewhere in there is a rule you are applying beautifully to the wrong thing.",
  ],
  // Fired instead of `correct` when the answer extends a real streak, off
  // data the app already tracks. The joke is that he keeps insisting he is
  // not impressed, and at eight he gives up insisting.
  correctStreak3: [
    "Three. A rhythm, possibly.",
    "Three in a row. Not an accident any more.",
    "Three straight. Something has clicked, and it stays clicked.",
    "Three. I am watching, and I am saying nothing.",
  ],
  correctStreak5: [
    "Five. You are not even pausing.",
    "Five in a row. This is what it looks like when it stops being effort.",
    "Five straight. I am not going to make a fuss.",
    "Five. Still not making a fuss.",
    "Five for five. Fine. I noticed.",
  ],
  correctStreak8: [
    "Eight. That is not luck any more.",
    "Eight in a row. You could take this apart for somebody else now, which is the real test.",
    "Eight straight. I give up, I am making a fuss.",
    "Eight. I have nothing to add, which is my highest compliment.",
    "Eight. Somebody has been doing the reps.",
  ],
  // Fired instead of `wrong` on the last life: honest, never scolding, and
  // it acknowledges the stakes without adding any.
  wrongLastLife: [
    "Last life. No rush, and no rush is not a kindness here, it is the method.",
    "Down to one. Take the extra breath.",
    "One left. Slow down for this one, it is worth the time.",
    "Last of them. Make it count, and do not tense up about it.",
    "One standing. You already have everything this one needs.",
  ],
  // A beat between two questions. Twelve ways of saying "carry on" is
  // twelve lines that say nothing: the reader is already carrying on, the
  // next question is already on screen, and being told to do the thing you
  // are doing is the emptiest sentence a companion can produce. Each line
  // here pays for its place with one observation about the shape of the
  // practice instead.
  between: [
    "The next one is not harder. It is the same idea from a worse angle, which is how you find out you own it.",
    "Keep going while it is still easy. That is when the habit forms, not later.",
    "On you go. The ones you get quickly are worth as much as the ones you fight.",
    "Straight on. Stopping to admire a right answer is how you forget the next one.",
    "Again. Repetition is doing something here even when it does not feel like it.",
    "Carry on. Nothing in this set is a trick, which means nothing in it is safe either.",
  ],
  // Pi during a silence. "No rush" five times over is five lines of
  // nothing, so each of these carries a reason to take the time rather
  // than merely permission to.
  idle: [
    "Take your time. Everybody who ever got anywhere with this sat exactly where you are, not knowing, for longer than they expected.",
    "No clock on this one, and there never will be. Speed is a side effect of understanding, never a route to it.",
    "Still here. Sitting with a question you cannot do yet is most of the work.",
    "Worth getting right rather than fast. Fast turns up on its own afterwards.",
    "Think it through. The answer you reason your way to is the one still standing next week.",
    "Sit with it. The uncomfortable part, where you can nearly see it, is the part that teaches.",
  ],
  reading: [
    "Read that twice. Half of what you need is already written down, which nobody believes until they check.",
    "Read to the end before you decide what kind of question it is.",
    "Something is tucked in there. Find it.",
    "Read it as if somebody chose every word, because somebody did.",
    "Do not skim. Every word in there is doing a job.",
    "The setup is half the problem. Read it like it matters.",
  ],
  // THE POOL THE READER HEARS MOST. piPresence("exploring") is armed 142
  // times across the twenty-two chapters, against 16 for reading and 6 for
  // thinking aloud, so these seven lines carry more of Pi's ambient voice
  // than anything else in this file. Two of them used to be a third one
  // said again: the edges line and "the interesting part is always at the
  // extremes" are the same sentence, and "play with it before you settle"
  // asked for something without saying why. Seven lines, seven reasons to
  // put a hand on the thing.
  exploring: [
    "Go on, move it about. There is nothing here you can break.",
    "Push it to the edges. The edges are where a rule tells you what it actually says.",
    "Try something you are sure is wrong. Watch what happens anyway.",
    "Drag it around. Seeing a thing move is worth three paragraphs about it.",
    "Move it and watch what refuses to change. That is usually the part worth knowing.",
    "Nobody ever understood one of these by looking at it.",
    "Go on, poke it. That is what it is for.",
  ],
  thinking_aloud: [
    "What do you know for certain here. Start there.",
    "What is the smallest step you could take right now.",
    "Break it up. Nobody does all of it at once, they only look like they do.",
    "If you had to guess, what would you say. That guess knows something.",
    "You are allowed to not know yet. That is what this part is for.",
    "What is true no matter what. Start from that.",
  ],
  // THE NAME IS WRONG AND THE LINES BELIEVED IT. This pool has exactly one
  // caller, PracticeSession's completion screen at 70% or better, so it is
  // what Pi says at the end of a GOOD RUN of sixteen questions. Three of its
  // nine lines were congratulating the reader on finishing a CHAPTER:
  // "Chapter closed", "the next chapter leans on this one", "not every
  // chapter is". Score 80% on your first run in a chapter you have not read
  // a word of and that is what you were told, which is not true and the
  // reader knows it is not true. A hundred per cent goes to `celebrate`
  // instead, so every line here can assume there were misses.
  levelUp: [
    "Done, and it stuck. I can tell the difference.",
    "A good run, and the ones you missed are the ones worth reading twice.",
    "Through it. Come back tomorrow, this sort of thing compounds.",
    "That took real attention. I noticed.",
    "Good. There is more waiting and you are ready for it.",
    "Strong. The next run deals a different sixteen out of the same bank, so none of that was memory.",
    "That is a wrap. Worth being quietly pleased about.",
    "Finished, and not only finished. Understood.",
    "That was a real run. Most of it held, and what did not is a short list.",
  ],
  challenge: [
    "This one is hard. What are you certain of. Start from that.",
    "This is where most people stop. You are not obliged to.",
    "Tough, and you already have everything it needs.",
    "Do not rush. Smallest true step first.",
    "This is the kind that stays once you have it.",
    "Hard ones are not bigger. They are the same size with the signpost taken down.",
    "Harder than the last. You have handled harder.",
    "Right. This is the real one.",
    "This is the problem that makes the easy ones feel easy later.",
  ],
  thinking: [
    "The hard part is rarely the step you cannot do. It is the one you have not written down yet.",
    "Slow down. What is the first thing you can pin down.",
    "Step by step. Nothing here needs a leap.",
    "Nothing in here is waiting for you to be clever.",
  ],
  celebrate: [
    "All of them. That is what I wanted to see.",
    "A clean run, and that was not luck.",
    "Every one.",
    "Not just finished. Held.",
    "Clean sweep. You earned that.",
    "That is the level I was hoping for.",
    "I am not going to play it down. That was good.",
  ],
  // The off-script pool, and the one place the old voice was already warm,
  // which is why it is the model for everything above. Pi stops reacting
  // and simply talks: something he finds good, offered for no reason. A
  // fact costs the reader nothing to be told and is worth having; being
  // graded again is not. Every one of these is checked.
  breaks: [
    "Between us, I did not expect you to get that one.",
    "Off the clock for a second: that was a good habit and not a good guess. The difference shows up three chapters later.",
    "Quick aside. A solid ball can be cut into five pieces and the five put back together as two balls the same size as the first. The pieces come out so ragged that volume stops meaning anything for them, which is the whole price of the trick.",
    "Unrelated, but one straight cut can halve a sandwich, the ham and both slices of bread at once, however the three are thrown on the plate. There is always such a cut and the proof does not tell you where it is.",
    "While we are here: a treatment can beat another in every group of patients it was tried on and lose to it across all the groups at once. Nobody disputes the arithmetic, only what you are allowed to conclude from it.",
    "Something I keep coming back to: the Pythagorean theorem has hundreds of separate proofs, and one of them was worked out by a sitting member of the United States Congress, five years before he became president.",
    "Off script. Measure a coastline with a shorter ruler and you get a longer coastline, and it keeps happening the shorter you go. The question how long is it has no answer waiting at the end.",
    "A thing I like: two drums can be built in different shapes and ring with exactly the same set of tones. You cannot always hear the shape of a thing, and it took decades to find out.",
    "Aside. Almost every number is irrational, and almost every number you have ever written down is not. Both of those are true at once.",
    "While you are here: a shape can have a finite volume and an infinite surface. You could fill it with paint and never finish painting it.",
    "Not a hint, just a fact. The shortest route between two cities on a globe looks bent on every flat map ever drawn, and it is the map that is wrong.",
    "Off script for a second. Nobody has ever found an odd perfect number and nobody has shown there is none. That has been open for two thousand years.",
    "Something nobody arranged: heat spreading through a metal bar and a drop of ink spreading through water are the same equation, written once.",
    "Aside. There are more ways to order twenty books on a shelf than there have been seconds since the universe began.",
    "While we are here: the circle is not the only shape of constant width. There are curves that roll a plank perfectly level and are not round at all.",
  ],
}

// ── The chapter's own wonder ───────────────────────────────────────
// The generic breaks pool above talks about mathematics in general. These
// talk about the subject the reader is standing in right now, so a session
// on logarithms gets Napier and a session on cycloids gets Bernoulli's
// challenge rather than a fact about shuffling cards. Two per chapter: one
// piece of history or consequence, one thing that is simply good. Pi is not
// teaching here and not grading, he is leaning over and saying look at this.
// Every claim is checked, and none of them repeats the generic pool.
export const CHAPTER_BREAKS = {
  1: [
    "Quick aside. Throw anything at all where there is no air and the path is a parabola exactly, not nearly. The air is the only reason your experience says otherwise.",
    "A thing I like about this chapter: a satellite dish and a thrown ball have nothing to do with each other, and they are the same curve. Nobody arranged that.",
  ],
  2: [
    "Aside. Every speed limit, every dose on a label and every load rating in a lift is an inequality somebody solved and then printed as a single number.",
    "While we are here: the whole of linear programming, which routes aircraft and fills shipping containers, is inequalities and nothing else.",
  ],
  3: [
    "Not a hint, just a fact. You can tell whether a system has an answer before you go looking for one, which is unusual: most of mathematics makes you find out the hard way.",
    "Something worth having: the oldest surviving method for solving a system by elimination sits in a Chinese text about two thousand years old, and it is the one you just used.",
  ],
  4: [
    "Something nobody arranged: nudge a coefficient out in the far decimal places and the roots can move visibly. Coefficients and roots hold the same information, and one of the two is much more fragile.",
    "Aside. A scratched disc still plays. The music was written down as the values of a polynomial at many more points than the polynomial needs, so the ones that survive still name it exactly.",
  ],
  5: [
    "Quick aside. The word function is about three hundred and fifty years old, and mathematicians spent decades arguing over whether a curve drawn freehand counted as one.",
    "While you are here: Euler wrote f(x) for the first time in 1734, and the notation turned out to be so useful it outlived every argument about what a function actually is.",
  ],
  6: [
    "Between us, Ramanujan filled notebooks with results and almost never with proofs, and a century later people are still working out why the results are right.",
    "A thing that should unsettle you slightly: add infinitely many numbers and you can still land somewhere finite. Half, then a quarter, then an eighth, for ever, and you arrive at one.",
  ],
  7: [
    "Off script. Calculus worked for about a hundred and fifty years before anybody could say precisely what a limit was. The results came first and the foundations came to catch up.",
    "Something worth knowing: a limit never asks what happens at the point. It only reads the neighbours, which is why a hole in the graph costs it nothing.",
  ],
  8: [
    "Something nobody arranged: your calculator does not look sine up in a table anywhere. It adds a handful of terms until the error falls off the bottom of the screen.",
    "Something worth having: the Greeks built these ratios to predict eclipses, and the same six of them now carry your voice down a phone line.",
  ],
  9: [
    "Quick aside. Descartes published all of this in 1637 as an appendix to a book about how to think clearly, almost as an afterthought.",
    "A thing I like: every shape a computer has ever drawn is numbers in a table. There is no other way for a machine to hold a shape at all.",
  ],
  10: [
    "Off script for a second. Napier spent twenty years building tables so that nobody would ever have to do a long multiplication again, and for three centuries nobody did.",
    "Something I keep coming back to: there are around ten to the eightieth atoms in the observable universe, and the logarithm of that number is eighty. Everything there is, written in two digits.",
  ],
  11: [
    "Not a hint, just a fact. A Rubik’s cube has about forty-three quintillion positions, and every one of them is at most twenty moves from solved. It took decades to prove that twenty was enough.",
    "Something that cannot fail: take any six people at all, and either three of them all know each other or three of them are complete strangers. There is no arrangement that escapes it.",
  ],
  12: [
    "While you are here: twenty-three people are enough for a shared birthday because you are not counting people, you are counting pairs, and twenty-three of them make two hundred and fifty-three pairs.",
    "A thing I keep coming back to: every symbol in this chapter exists because somebody was badly surprised by chance and refused to let it go at that.",
  ],
  13: [
    "Aside. What kept it alive was that it cancelled. It would turn up halfway through a calculation about perfectly ordinary numbers, go away again before the end, and leave an answer that was right.",
    "A thing I like: Gauss argued for calling them lateral numbers rather than imaginary, and thought the bad name had held the subject back by a century. He was probably right.",
  ],
  14: [
    "Between us, Euclid gets through twenty-eight propositions before he uses the fifth assumption, and those twenty-eight hold in every geometry there is, flat or curved. It reads like a man avoiding something.",
    "Something worth having: Euclid never measured anything. Not one length, not one angle, in the whole of the Elements.",
  ],
  15: [
    "While we are here: the primes thin out for ever and never run out. However far along the number line you walk, there is always another one ahead of you.",
    "Something nobody arranged: people worked on primes for two thousand years with no use in mind at all, and now every card payment you make leans on them.",
  ],
  16: [
    "Off script. Divide seventy-two by the rate and you have the doubling time. That rule is older than calculus and still close enough to argue with a banker.",
    "A thing worth having: compound interest was called usury and banned outright for most of European history. The argument was that charging for time was charging for something God owns.",
  ],
  17: [
    "Quick aside. Bernoulli asked in 1696 for the fastest slope to slide down, as a public challenge to the best minds in Europe. The answer is not the straight line.",
    "Something I like: a Spirograph draws hypotrochoids, and the gear teeth are there for one reason only, to hold the two rotations in a fixed ratio so the curve closes.",
  ],
  18: [
    "Off script for a second. Hamilton spent years trying to multiply triples of numbers and could not, then realised one morning on a bridge in Dublin that it works in four. He carved the rule into the stonework.",
    "While you are here: every bit of shading on every surface in every game you have played is a dot product somebody wrote down once.",
  ],
  19: [
    "Between us, the four colour theorem was settled in 1976 by a computer checking almost two thousand cases, and mathematicians argued for years about whether that counted as a proof at all.",
    "A thing I like: this is the only subject where a thing can actually be finished. Everywhere else you gather evidence and wait.",
  ],
  20: [
    "Not a hint, just a fact. The International Mathematical Olympiad began in 1959 with seven countries, all of them in Eastern Europe. It now runs past a hundred, on the same six problems in every language.",
    "Something worth having: the move is never to compute harder. It is to find the thing that cannot change, whatever you do to the rest.",
  ],
  21: [
    "Aside. Newton wrote a derivative as a dot over the letter and Leibniz wrote dy/dx. The quarrel went one way and the notation went the other: every line in this chapter is written Leibniz’s way.",
    "Something I keep coming back to: Fermat was finding maxima by setting a difference to zero decades before Newton or Leibniz, and never quite managed to say what he was doing.",
  ],
  22: [
    "Off script. Archimedes was doing this nearly two thousand years before anybody had the notation, and he got the volume of a sphere out of it.",
    "A thing I like: the integral sign is a long letter S, for summa. Leibniz drew it that way one afternoon in 1675 and nobody has changed it since.",
  ],
}

// ── PI'S POOLS IN ITALIAN ─────────────────────────────────────────────────
// Line for line with MESSAGES and CHAPTER_BREAKS above, same keys, same
// order. getMsg draws the English line exactly as before (so the memory of
// what was said stays one memory) and hands back its Italian twin when the
// reader has chosen Italian. A pool missing here simply stays English.
const MESSAGES_IT = {
  welcome: [
    "Eccoti. Ero a metà di una cosa, e può aspettare.",
    "Bene. Dove eravamo rimasti.",
    "Di nuovo qui. Qualunque cosa tu abbia dimenticato dall'ultima volta, non hai dimenticato come si ragiona.",
    "Sei tornato senza che nessuno te lo chiedesse. È questa la parte che conta.",
    "Due volte questa settimana. Tengo il conto, è uno dei miei pochi hobby.",
    "Bene. Siediti, qui dentro c'è una cosa che voglio farti vedere.",
    "Prima di quanto pensassi. Nessuna lamentela.",
    "Niente discorsi oggi. Dritti dentro, c'è una bella domanda che ci aspetta.",
    "Stavo ripensando all'ultima domanda che hai azzeccato. Al momento in cui l'hai azzeccata.",
    "Ancora tu. Mi piace questa cosa di te.",
    "Riprendiamo da dove l'avevi lasciata. Ti ha aspettato.",
    "Secondo giro. La versione di te che si è fermata ieri troverebbe oggi più facile di quanto si aspetta.",
    "Bene, socio.",
    "Nessuna ansia da serie, nessun promemoria, sei venuto e basta. È il tipo giusto.",
    "Entra. Tutto questo è rimasto qui perfettamente fermo, ad aspettare che qualcuno lo guardasse.",
  ],
  correct: [
    "Sì. Ed è stata la lettura a farlo, non l'aritmetica. Di solito è così.",
    "Giusto, e per il motivo giusto, che è la più rara delle due cose.",
    "Pulito. Neanche un passaggio sprecato.",
    "Eccolo. Adesso è uno strumento e non un fatto. Puoi portarlo fuori da qui.",
    "Sì. Leggi comunque il perché. La risposta è la metà piccola.",
    "Esatto, con un'idea sola invece di tre. È così che si presenta il capire, visto da fuori.",
    "Giusto. Hai controllato qualcosa prima di rispondere. L'ho visto.",
    "Sì. Quella ha fregato gente più brava di noi due.",
    "Esatto. La prossima è la stessa idea, travestita.",
    "Bene. La risposta attenta invece di quella veloce, e l'attenzione diventa velocità da sola.",
    "Sì. Qualcuno ha lavorato per anni perché quel passaggio ti sembrasse normale proprio adesso.",
    "Giusto. Guarda quanto poco ti serviva sapere davvero per arrivarci.",
    "È la mossa che avrei fatto io.",
    "Sì, e non hai abboccato.",
    "Esatto. Tieni a mente come l'hai fatto, non solo cosa hai ottenuto.",
    "Ecco. Quello che hai appena usato funziona allo stesso modo in ogni capitolo dopo questo.",
    "Giusto. Quasi tutto quello che hai fatto lì senza pensarci è costato a qualcuno una vita per trovarlo.",
    "Esatto. Niente da aggiungere, che detto da me è tutto il discorso.",
  ],
  wrong: [
    "No, ed è il tipo di no che serve. Il motivo è una riga più sotto.",
    "Non quella. Vedo esattamente da dove viene, e tra un attimo lo vedrai anche tu.",
    "Sbagliata, e qui la sbagliano quasi tutti. C'è un motivo se è costruita così.",
    "Non proprio. Un passaggio ha preso un'altra strada, e la spiegazione dice quale.",
    "No. Stavi ragionando, non tirando a indovinare, e il ragionamento è la parte che vale la pena aggiustare.",
    "Sbagliata, e sbagliata in modo utile. Sono quelle che cambiano qualcosa.",
    "Non questa volta. L'idea che c'è sotto è lunga una riga.",
    "No. A tua difesa, la trappola di quella è costruita benissimo.",
    "Non è quella. Qualcosa di piccolo è andato storto, e piccolo è una buona notizia.",
    "No. Guarda cosa afferma davvero la risposta che hai scelto, ad alta voce se puoi.",
    "Sbagliata. Niente di cui dispiacersi, qualcosa da leggere.",
    "No. Quasi tutti arrivano esattamente lì la prima volta, compresi quelli che poi diventano bravi.",
    "Sbagliata, e se ne vede la forma. Continua a leggere.",
    "No. Una risposta sbagliata con una ragione sotto vale più di una giusta senza.",
    "Non quella. Da qualche parte lì dentro c'è una regola che stai applicando benissimo alla cosa sbagliata.",
  ],
  correctStreak3: [
    "Tre. Forse un ritmo.",
    "Tre di fila. Non è più un caso.",
    "Tre di seguito. Qualcosa è scattato, e resta scattato.",
    "Tre. Sto guardando, e non dico niente.",
  ],
  correctStreak5: [
    "Cinque. Non ti fermi neanche.",
    "Cinque di fila. È così che ci si sente quando smette di essere fatica.",
    "Cinque di seguito. Non farò scene.",
    "Cinque. Ancora niente scene.",
    "Cinque su cinque. Va bene. L'ho notato.",
  ],
  correctStreak8: [
    "Otto. Non è più fortuna.",
    "Otto di fila. Adesso potresti smontarla per qualcun altro, che è la vera prova.",
    "Otto di seguito. Mi arrendo, faccio una scena.",
    "Otto. Non ho niente da aggiungere, che è il mio complimento più alto.",
    "Otto. Qualcuno si è allenato.",
  ],
  wrongLastLife: [
    "Ultima vita. Nessuna fretta, e qui nessuna fretta non è una gentilezza, è il metodo.",
    "Ne resta una. Prendi il respiro in più.",
    "Ne resta una. Rallenta per questa, ne vale la pena.",
    "L'ultima. Falla contare, e senza irrigidirti.",
    "Ne resta una sola. Hai già tutto quello che serve per questa.",
  ],
  between: [
    "La prossima non è più difficile. È la stessa idea vista da un angolo peggiore, ed è così che scopri che è tua.",
    "Continua finché è ancora facile. È lì che si forma l'abitudine, non dopo.",
    "Avanti. Quelle che prendi subito valgono quanto quelle che combatti.",
    "Dritto avanti. Fermarsi ad ammirare una risposta giusta è il modo di dimenticare la prossima.",
    "Ancora. La ripetizione sta facendo qualcosa anche quando non sembra.",
    "Vai avanti. Niente in questa serie è un trucco, il che vuol dire che niente è al sicuro.",
  ],
  idle: [
    "Prenditi il tuo tempo. Chiunque sia arrivato da qualche parte con questa roba si è seduto esattamente dove sei tu, senza sapere, più a lungo di quanto pensasse.",
    "Nessun cronometro su questa, e non ci sarà mai. La velocità è un effetto del capire, mai una strada per arrivarci.",
    "Ancora qui. Stare con una domanda che non sai ancora fare è quasi tutto il lavoro.",
    "Meglio giusta che veloce. La velocità arriva da sola, dopo.",
    "Ragionaci. La risposta a cui arrivi ragionando è quella che regge ancora la settimana prossima.",
    "Restaci. La parte scomoda, quando quasi la vedi, è la parte che insegna.",
  ],
  reading: [
    "Leggila due volte. Metà di quello che ti serve è già scritto, e nessuno ci crede finché non controlla.",
    "Leggi fino in fondo prima di decidere che tipo di domanda è.",
    "Lì dentro c'è qualcosa di nascosto. Trovalo.",
    "Leggila come se ogni parola fosse stata scelta, perché lo è stata.",
    "Non scorrere. Ogni parola lì dentro ha un compito.",
    "L'impostazione è metà del problema. Leggila come se contasse.",
  ],
  exploring: [
    "Dai, muovilo. Qui non c'è niente che puoi rompere.",
    "Spingilo ai bordi. È ai bordi che una regola ti dice cosa dice davvero.",
    "Prova qualcosa che sei sicuro sia sbagliato. Guarda cosa succede comunque.",
    "Trascinalo in giro. Vedere una cosa muoversi vale tre paragrafi su di lei.",
    "Muovilo e guarda cosa si rifiuta di cambiare. Di solito è la parte che vale la pena sapere.",
    "Nessuno ha mai capito una di queste guardandola e basta.",
    "Dai, stuzzicalo. È fatto per questo.",
  ],
  thinking_aloud: [
    "Cosa sai di sicuro qui. Parti da lì.",
    "Qual è il passo più piccolo che potresti fare adesso.",
    "Spezzalo. Nessuno lo fa tutto in una volta, sembra solo che lo facciano.",
    "Se dovessi tirare a indovinare, cosa diresti. Quell'intuizione sa qualcosa.",
    "Hai il diritto di non saperlo ancora. Questa parte serve a quello.",
    "Cosa è vero comunque vada. Parti da quello.",
  ],
  levelUp: [
    "Fatto, ed è rimasto. Sento la differenza.",
    "Un bel giro, e quelle che hai mancato sono quelle da rileggere due volte.",
    "Superato. Torna domani, questo genere di cose si accumula.",
    "Ci voleva vera attenzione. L'ho notato.",
    "Bene. C'è altro che ti aspetta e sei pronto.",
    "Forte. Il prossimo giro pesca sedici domande diverse dalla stessa riserva, quindi niente di tutto questo era memoria.",
    "E chiudiamo. Vale la pena esserne contenti, in silenzio.",
    "Finito, e non solo finito. Capito.",
    "Quello era un giro vero. Quasi tutto ha retto, e quello che non ha retto è una lista corta.",
  ],
  challenge: [
    "Questa è difficile. Di cosa sei certo. Parti da lì.",
    "È qui che quasi tutti si fermano. Tu non sei obbligato.",
    "Tosta, e hai già tutto quello che le serve.",
    "Non avere fretta. Prima il passo vero più piccolo.",
    "È il tipo che resta, una volta che ce l'hai.",
    "Quelle difficili non sono più grandi. Sono della stessa misura, ma senza il cartello.",
    "Più dura dell'ultima. Hai gestito di peggio.",
    "Bene. Questa è quella vera.",
    "È il problema che dopo fa sembrare facili quelle facili.",
  ],
  thinking: [
    "La parte difficile raramente è il passaggio che non sai fare. È quello che non hai ancora scritto.",
    "Rallenta. Qual è la prima cosa che puoi fissare.",
    "Un passo alla volta. Qui niente richiede un salto.",
    "Niente qui dentro sta aspettando che tu sia geniale.",
  ],
  celebrate: [
    "Tutte. È quello che volevo vedere.",
    "Un giro pulito, e non era fortuna.",
    "Ognuna.",
    "Non solo finito. Tenuto.",
    "Percorso netto. Te lo sei guadagnato.",
    "È il livello che speravo.",
    "Non lo sminuirò. È stato bello.",
  ],
  breaks: [
    "Tra noi, non pensavo che l'avresti presa.",
    "Fuori onda per un secondo: quella era una buona abitudine, non un buon tiro a indovinare. La differenza si vede tre capitoli dopo.",
    "Una parentesi. Una palla piena si può tagliare in cinque pezzi e rimettere insieme come due palle grandi quanto la prima. I pezzi vengono così frastagliati che per loro il volume smette di avere senso, ed è tutto il prezzo del trucco.",
    "Non c'entra, ma un solo taglio dritto può dividere a metà un panino, il prosciutto e tutte e due le fette di pane insieme, comunque siano buttati sul piatto. Un taglio così esiste sempre, e la dimostrazione non ti dice dove sia.",
    "Già che ci siamo: una cura può battere un'altra in ogni gruppo di pazienti su cui è stata provata e perdere contro di lei su tutti i gruppi messi insieme. Nessuno contesta l'aritmetica, solo cosa ti è permesso concluderne.",
    "Una cosa a cui torno sempre: il teorema di Pitagora ha centinaia di dimostrazioni diverse, e una è stata trovata da un membro in carica del Congresso degli Stati Uniti, cinque anni prima che diventasse presidente.",
    "Fuori copione. Misura una costa con un righello più corto e ottieni una costa più lunga, e più accorci il righello più succede. La domanda quanto è lunga non ha una risposta che ti aspetta in fondo.",
    "Una cosa che mi piace: si possono costruire due tamburi di forme diverse che suonano esattamente le stesse note. Non sempre si sente la forma di una cosa, e ci sono voluti decenni per scoprirlo.",
    "Parentesi. Quasi tutti i numeri sono irrazionali, e quasi nessun numero che tu abbia mai scritto lo è. Le due cose sono vere insieme.",
    "Già che sei qui: una figura può avere volume finito e superficie infinita. Potresti riempirla di vernice e non finire mai di verniciarla.",
    "Non è un suggerimento, solo un fatto. La rotta più breve tra due città su un mappamondo sembra curva su ogni mappa piatta mai disegnata, ed è la mappa a sbagliare.",
    "Fuori copione per un secondo. Nessuno ha mai trovato un numero perfetto dispari e nessuno ha dimostrato che non esiste. È una domanda aperta da duemila anni.",
    "Una cosa che nessuno ha organizzato: il calore che si diffonde in una sbarra di metallo e una goccia d'inchiostro che si diffonde nell'acqua sono la stessa equazione, scritta una volta sola.",
    "Parentesi. Ci sono più modi di ordinare venti libri su uno scaffale di quanti secondi siano passati dall'inizio dell'universo.",
    "Già che ci siamo: il cerchio non è l'unica forma a larghezza costante. Ci sono curve che fanno rotolare un'asse perfettamente in piano e non sono affatto rotonde.",
  ],
}
const CHAPTER_BREAKS_IT = {
  1: [
    "Una parentesi. Lancia qualsiasi cosa dove non c'è aria e la traiettoria è una parabola esatta, non quasi. L'aria è l'unico motivo per cui la tua esperienza dice altro.",
    "Una cosa che mi piace di questo capitolo: un'antenna parabolica e una palla lanciata non hanno niente a che fare tra loro, e sono la stessa curva. Nessuno l'ha organizzato.",
  ],
  2: [
    "Parentesi. Ogni limite di velocità, ogni dose su un'etichetta e ogni portata di un ascensore è una disequazione che qualcuno ha risolto e poi stampato come un solo numero.",
    "Già che ci siamo: tutta la programmazione lineare, che sceglie le rotte degli aerei e riempie i container, è fatta di disequazioni e nient'altro.",
  ],
  3: [
    "Non è un suggerimento, solo un fatto. Puoi sapere se un sistema ha una soluzione prima di andarla a cercare, il che è raro: quasi tutta la matematica te lo fa scoprire nel modo difficile.",
    "Una cosa che vale la pena sapere: il metodo più antico che ci resta per risolvere un sistema per eliminazione sta in un testo cinese di circa duemila anni fa, ed è quello che hai appena usato.",
  ],
  4: [
    "Una cosa che nessuno ha organizzato: sposta un coefficiente nelle cifre decimali più lontane e le radici possono muoversi a vista. Coefficienti e radici contengono la stessa informazione, e uno dei due è molto più fragile.",
    "Parentesi. Un disco graffiato suona ancora. La musica è stata scritta come i valori di un polinomio in molti più punti di quelli che servono al polinomio, così quelli che sopravvivono lo indicano ancora esattamente.",
  ],
  5: [
    "Una parentesi. La parola funzione ha circa trecentocinquant'anni, e i matematici hanno discusso per decenni se una curva disegnata a mano libera contasse come funzione.",
    "Già che sei qui: Eulero scrisse f(x) per la prima volta nel 1734, e la notazione si rivelò così utile da sopravvivere a ogni discussione su cosa sia davvero una funzione.",
  ],
  6: [
    "Tra noi, Ramanujan riempiva quaderni di risultati e quasi mai di dimostrazioni, e un secolo dopo si sta ancora capendo perché i risultati sono giusti.",
    "Una cosa che dovrebbe inquietarti un po': somma infiniti numeri e puoi comunque arrivare a qualcosa di finito. Un mezzo, poi un quarto, poi un ottavo, per sempre, e arrivi a uno.",
  ],
  7: [
    "Fuori copione. L'analisi ha funzionato per circa centocinquant'anni prima che qualcuno sapesse dire con precisione cosa fosse un limite. Prima sono arrivati i risultati, poi le fondamenta a rincorrerli.",
    "Una cosa che vale la pena sapere: un limite non chiede mai cosa succede nel punto. Legge solo i vicini, ed è per questo che un buco nel grafico non gli costa niente.",
  ],
  8: [
    "Una cosa che nessuno ha organizzato: la tua calcolatrice non cerca il seno in nessuna tabella. Somma qualche termine finché l'errore non cade fuori dal fondo dello schermo.",
    "Una cosa che vale la pena sapere: i Greci costruirono questi rapporti per prevedere le eclissi, e gli stessi sei oggi portano la tua voce lungo una linea telefonica.",
  ],
  9: [
    "Una parentesi. Cartesio pubblicò tutto questo nel 1637 come appendice a un libro su come pensare con chiarezza, quasi come un ripensamento.",
    "Una cosa che mi piace: ogni forma che un computer abbia mai disegnato è numeri in una tabella. Non c'è nessun altro modo in cui una macchina possa tenere una forma.",
  ],
  10: [
    "Fuori copione per un secondo. Nepero passò vent'anni a costruire tavole perché nessuno dovesse mai più fare una moltiplicazione lunga, e per tre secoli nessuno la fece.",
    "Una cosa a cui torno sempre: nell'universo osservabile ci sono circa dieci alla ottanta atomi, e il logaritmo di quel numero è ottanta. Tutto quello che esiste, scritto in due cifre.",
  ],
  11: [
    "Non è un suggerimento, solo un fatto. Un cubo di Rubik ha circa quarantatré miliardi di miliardi di posizioni, e ognuna è al massimo a venti mosse dalla soluzione. Ci sono voluti decenni per dimostrare che venti bastano.",
    "Una cosa che non può fallire: prendi sei persone qualsiasi, e o tre di loro si conoscono tutte tra loro o tre sono perfetti sconosciuti. Non c'è disposizione che sfugga.",
  ],
  12: [
    "Già che sei qui: ventitré persone bastano per un compleanno in comune perché non stai contando persone, stai contando coppie, e ventitré persone fanno duecentocinquantatré coppie.",
    "Una cosa a cui torno sempre: ogni simbolo di questo capitolo esiste perché qualcuno è stato colto di sorpresa dal caso e si è rifiutato di lasciar perdere.",
  ],
  13: [
    "Parentesi. Quello che li tenne in vita è che si cancellavano. Comparivano a metà di un calcolo su numeri del tutto normali, sparivano di nuovo prima della fine, e lasciavano una risposta giusta.",
    "Una cosa che mi piace: Gauss propose di chiamarli numeri laterali invece che immaginari, e pensava che il brutto nome avesse rallentato la materia di un secolo. Probabilmente aveva ragione.",
  ],
  14: [
    "Tra noi, Euclide arriva a ventotto proposizioni prima di usare il quinto postulato, e quelle ventotto valgono in ogni geometria che esista, piatta o curva. Sembra un uomo che evita qualcosa.",
    "Una cosa che vale la pena sapere: Euclide non ha mai misurato niente. Non una lunghezza, non un angolo, in tutti gli Elementi.",
  ],
  15: [
    "Già che ci siamo: i primi si diradano per sempre e non finiscono mai. Per quanto lontano tu cammini sulla retta dei numeri, ce n'è sempre un altro davanti a te.",
    "Una cosa che nessuno ha organizzato: si è lavorato sui primi per duemila anni senza nessuno scopo in mente, e adesso ogni pagamento con carta che fai si appoggia su di loro.",
  ],
  16: [
    "Fuori copione. Dividi settantadue per il tasso e hai il tempo di raddoppio. Quella regola è più antica dell'analisi e ancora abbastanza precisa per discutere con un banchiere.",
    "Una cosa che vale la pena sapere: l'interesse composto era chiamato usura e vietato del tutto per gran parte della storia europea. L'argomento era che far pagare il tempo voleva dire far pagare qualcosa che appartiene a Dio.",
  ],
  17: [
    "Una parentesi. Nel 1696 Bernoulli chiese quale fosse la discesa più veloce, come sfida pubblica alle menti migliori d'Europa. La risposta non è la linea retta.",
    "Una cosa che mi piace: lo Spirografo disegna ipotrocoidi, e i denti degli ingranaggi ci sono per un solo motivo, tenere le due rotazioni in un rapporto fisso perché la curva si chiuda.",
  ],
  18: [
    "Fuori copione per un secondo. Hamilton passò anni a cercare di moltiplicare terne di numeri senza riuscirci, poi una mattina su un ponte di Dublino capì che funziona in quattro. Incise la regola sulla pietra.",
    "Già che sei qui: ogni sfumatura su ogni superficie di ogni videogioco a cui hai giocato è un prodotto scalare che qualcuno ha scritto una volta.",
  ],
  19: [
    "Tra noi, il teorema dei quattro colori fu chiuso nel 1976 da un computer che controllò quasi duemila casi, e i matematici discussero per anni se contasse davvero come dimostrazione.",
    "Una cosa che mi piace: questa è l'unica materia in cui una cosa può essere davvero finita. Ovunque altrove raccogli prove e aspetti.",
  ],
  20: [
    "Non è un suggerimento, solo un fatto. Le Olimpiadi Internazionali di Matematica iniziarono nel 1959 con sette paesi, tutti dell'Europa dell'Est. Oggi sono più di cento, con gli stessi sei problemi in ogni lingua.",
    "Una cosa che vale la pena sapere: la mossa non è mai calcolare di più. È trovare la cosa che non può cambiare, qualunque cosa tu faccia al resto.",
  ],
  21: [
    "Parentesi. Newton scriveva una derivata con un punto sopra la lettera e Leibniz scriveva dy/dx. La disputa andò in un senso e la notazione nell'altro: ogni riga di questo capitolo è scritta alla maniera di Leibniz.",
    "Una cosa a cui torno sempre: Fermat trovava i massimi ponendo una differenza uguale a zero decenni prima di Newton e Leibniz, e non riuscì mai davvero a dire cosa stesse facendo.",
  ],
  22: [
    "Fuori copione. Archimede faceva questo quasi duemila anni prima che qualcuno avesse la notazione, e ne ricavò il volume della sfera.",
    "Una cosa che mi piace: il segno di integrale è una S allungata, per summa. Leibniz lo disegnò così un pomeriggio del 1675 e nessuno l'ha più cambiato.",
  ],
}
const IT_OF = new Map()
for (const [k, pool] of Object.entries(MESSAGES)) (MESSAGES_IT[k] || []).forEach((t, i) => pool[i] && IT_OF.set(pool[i], t))
for (const [k, pool] of Object.entries(CHAPTER_BREAKS)) (CHAPTER_BREAKS_IT[k] || []).forEach((t, i) => pool[i] && IT_OF.set(pool[i], t))
// The Italian of any line from the pools above, or the line itself.
export function inItalian(line) { return tr(line, IT_OF.get(line)) }

// Set by whatever surface is running, so a break can come from the chapter
// the reader is actually in. Null means the generic pool, which is correct
// for mixed practice and for anywhere outside a chapter.
let _chapterForBreaks = null
export function setCoachChapter(n) {
  _chapterForBreaks = CHAPTER_BREAKS[n] ? n : null
}

// Pools eligible for the occasional "off-script" substitution, kept to
// unambiguously positive or neutral moments on purpose. The wrong,
// wrongLastLife, challenge and thinking pools are excluded: a fourth-wall
// joke lands as mockery when someone has just missed a question.
// AN ASIDE IS NOT A VERDICT, AND IT WAS BEING USED AS ONE.
//
// Every one of these pools is a REACTION to an answer: correct, celebrate,
// and the three streaks. Fifteen percent of the time the aside pool took
// their place, so about one right answer in seven came back with the badge
// reading RIGHT, in green, over a sentence about the number of ways to
// shuffle a deck of cards. The reader did something and was answered with
// a fact about something else, under a tick.
//
// The asides belong in the GAPS, which is the only place a remark offered
// for no reason reads as company rather than as a non sequitur: between two
// questions, during a silence, on arriving, on closing a chapter. A verdict
// is now always a verdict.
const BREAK_ELIGIBLE = new Set([
  "between", "levelUp", "welcome", "idle",
])
const BREAK_CHANCE = 0.15 // often enough to feel alive, rare enough to land

// ── Personalized lines ─────────────────────────────────────────────
// Reacts to a reader's real current numbers (chapters finished, rank, how
// close to the next one) instead of another random generic pick. Returns
// null when there is not enough data yet, so a caller always needs a
// generic fallback. Exported for a genuine callback moment, arriving on
// Home or finishing a chapter, rather than for every idle beat, or the
// personalization becomes the new repetitive tic. Nothing calls it at
// present.
//
// The pick is random, so the result has to be chosen once and held in
// state. A `message` prop computed inline is a new string on every render,
// and Coach treats a new message as a new thing to say, which cuts the
// line off and restarts it.
export function getPersonalizedLine(stats) {
  if (!stats) return null
  const { completed = 0, rankName, rankPct, nextRankName } = stats
  const lines = []
  if (completed >= 1) {
    lines.push(`${completed} chapter${completed === 1 ? "" : "s"} finished. That is a thing `
      + `that exists now, whatever happens next.`)
  }
  if (nextRankName && typeof rankPct === "number") {
    lines.push(`${rankPct}% of the way to ${nextRankName}. Close enough that today could do it.`)
  }
  if (rankName) {
    lines.push(`Still ${rankName}, and that is a statement about yesterday.`)
  }
  if (!lines.length) return null
  return lines[Math.floor(Math.random() * lines.length)]
}

// ── The greeting behind the "Greet Coach Pi" button ──────────────────────────
// Two separate questions decide what the greeting says:
//
//   has the reader MET Pi?    decides introduction or not. Persisted,
//                             because meeting someone is a once-ever event.
//   has the reader TRAINED?   decides which returning line makes sense.
//
// Keying the introduction off "has this reader opened anything yet"
// conflates the two, so anyone with a single chapter behind them never gets
// introduced and gets a flat recital of their own rank instead, every time.
// The first press ever is therefore an actual introduction, in Pi's own
// voice, and every press after it pulls from a pool worth hearing twice.
// Half of that pool is a genuine piece of mathematics, because this is a
// maths app and "interesting" should mean interesting, not flattering.
// ONE FACT EACH, AND NOT ONE PIECE OF ADVICE ABOUT THINKING.
// This list had a line in it about the hard part never being the
// calculation, which is the kind of sentence that sounds wise and hands a
// reader nothing: it is true of everything, so it is about nothing. See the
// note on WONDER in Home.jsx. Every line here now carries something
// checkable, which is the only kind of remark that survives being said to
// somebody who did not ask for it.
const GREET_CURIOS = [
  // AND NOT ONE OF THEM MAY BE A FACT THE HOME ALREADY TELLS. Counted across
  // the five pools that speak on this screen, WONDER and PI_HOOKS in
  // Home.jsx and GREET_CURIOS, QUIPS and AFTERTHOUGHTS here and in
  // PiArrival.jsx: eighty five lines, and nine of this pool's ten repeated
  // one of the others. The deck of cards was told four separate ways, the
  // paper fold twice, the birthday problem twice, zero arriving late twice,
  // the word algebra twice, a wave as a point on a circle twice. A character
  // whose whole effect is that you cannot guess what he will say next was
  // saying the same six things in rotation, and the greeting is where it
  // showed worst, because the greeting is the one a reader presses on
  // purpose. These nine are facts that appear nowhere else in the project,
  // and every one is checkable.
  "One I like: drop a needle on a floor of evenly spaced boards and count how often it lands across a line. The answer has pi in it, and there is no circle anywhere in the room.",
  "Hello again. Something that still gets me: a clock’s hands cross twenty-two times a day, not twenty-four. The crossing you expect in the eleven o’clock hour never arrives, because the hands meet at twelve instead.",
  "You made it back. A thing worth knowing: Euler was handed a puzzle about seven bridges in one town, threw away the map, kept which bank joins which, and that throwing away is where graph theory starts.",
  "Right, where were we. One I like: lay a rope round the equator, add a single metre to it, and the whole rope lifts about sixteen centimetres off the ground. Do it round a football and it lifts the same sixteen.",
  "Welcome back. A confession: I have been staring at the same parabola all morning and I still think it is a good one.",
  "Good, you are here. One I keep in my pocket: in real tables of real numbers the leading digit is a 1 about thirty times in a hundred, not eleven. Auditors use that to catch people who invent figures.",
  "Back for more. Here is one: there are two people in London with exactly the same number of hairs on their heads, and you can prove it without going outside or counting anything.",
  "Hello. Small thing I enjoy: the Greeks found a length that no fraction can write down, the diagonal of a square they had drawn themselves, and it broke something they believed about number.",
  "You are back. One to chew on: the thirteenth of the month falls on a Friday more often than on any other day. The calendar repeats every four hundred years and the count comes out uneven.",
]
export function getGreeting(stats = {}) {
  const { firstMeeting, completed = 0, visited = 0, streak = 0,
          rankName, rankPct, nextRankName } = stats

  // Once ever: Pi actually introduces himself.
  if (firstMeeting) {
    return visited === 0 && completed === 0
      ? "I’m Pi. I sit next to you inside every chapter: I ask, you answer, and I tell you what your answer just showed about the idea. Open any chapter and you will see how it goes."
      : "Properly this time: I’m Pi. I ride along inside every chapter, asking the awkward question right after you think you have understood something. Good to finally say hello."
  }

  // Every time after that: something worth hearing. Personal callbacks are
  // mixed INTO the curiosity pool rather than replacing it, so Pi never turns
  // into a progress read-out.
  const pool = [...GREET_CURIOS]
  if (streak >= 2) {
    pool.push(`${streak} days running now. Whatever you are doing to keep that going, keep doing it.`)
  }
  if (completed >= 1) {
    pool.push(`${completed} chapter${completed === 1 ? "" : "s"} finished. That is not nothing, and I was there for all of it.`)
  }
  if (nextRankName && typeof rankPct === "number" && rankPct >= 40) {
    pool.push(`${rankPct}% of the way to ${nextRankName}. Close enough that today could do it.`)
  }
  if (rankName) {
    pool.push(`Still ${rankName}, but that is a statement about yesterday, not about today.`)
  }
  return pool[Math.floor(Math.random() * pool.length)]
}

// ONE LINE OF MEMORY WAS NOT ENOUGH, AND A PLAYED SESSION IS WHAT SHOWED IT.
// This used to hold the single most recent line ACROSS ALL POOLS. A practice
// run alternates pools by the only thing that matters, whether the answer was
// right, so the line drawn before any `wrong` is almost never the previous
// `wrong` line and the guard had nothing to compare against. Driven through
// chapter 1 in a browser, answering to miss: "You were reasoning rather than
// guessing" came back on the second wrong answer of the run, and "Somebody
// worked for years" two correct answers after itself. Sixteen questions is
// long enough for a reader to notice, and the pools are 15 and 18 lines, so
// the repetition was the draw and not a shortage of writing.
// The memory is per pool now, and it is long enough that a line cannot return
// until most of the others have been spent, while the draw stays random over
// whatever is still free. Simulated over 20,000 runs of eight draws: a repeat
// inside one session went from 83.5% to 0 on `wrong` and from 76.1% to 0 on
// `correct`. A pool of five cannot avoid one over eight draws, and does not
// need to: what it avoids now is a short gap. Same pools, same words, same
// single-line shortcut; only the index changes.
let _lastMsg = null
const _recent = new Map()

// HOW LONG THE MEMORY IS. Half the pool for a pool with room for it, and
// everything but two for a small one: five lines remembered two apart still
// came back on the fourth draw, and the five-line tag pools in
// CoachMessage.jsx are drawn from once per answer. Two choices always stay
// free, so this stays a random draw and never becomes a fixed cycle.
function keepFor(n) { return Math.max(1, n <= 6 ? n - 2 : Math.floor(n / 2)) }

// The same draw, for any pool outside this file. CoachMessage's two tag
// pools use it, so the skill clause beside a verdict obeys the rule the
// verdict itself obeys.
export function pickFresh(pool, key) {
  if (!Array.isArray(pool) || pool.length === 0) return null
  if (pool.length === 1) return pool[0]
  const keep = Math.min(pool.length - 1, keepFor(pool.length))
  const seen = _recent.get(key) || []
  const fresh = pool.filter(m => !seen.includes(m))
  const from = fresh.length ? fresh : pool
  const msg = from[Math.floor(Math.random() * from.length)]
  _recent.set(key, [...seen, msg].slice(-keep))
  return msg
}

export function getMsg(type) {
  // Occasionally hand the mic to the off-script pool instead of the
  // expected one. See MESSAGES.breaks above for why and when.
  const useBreak = BREAK_ELIGIBLE.has(type) && MESSAGES.breaks?.length && Math.random() < BREAK_CHANCE
  // When a break fires inside a chapter, it is usually that chapter's own
  // wonder rather than a general one. Not always: the general pool keeps
  // the voice from narrowing to a single subject over a long session.
  const local = useBreak && _chapterForBreaks ? CHAPTER_BREAKS[_chapterForBreaks] : null
  const p = useBreak
    ? (local && Math.random() < 0.6 ? local : MESSAGES.breaks)
    : (MESSAGES[type] || MESSAGES.idle)
  if (p.length === 1) { _lastMsg = p[0]; return inItalian(p[0]) }
  // Keyed on the pool that was actually drawn from, so a chapter's own
  // break lines and the general ones keep separate memories.
  const key = useBreak
    ? (p === MESSAGES.breaks ? "breaks" : `breaks:${_chapterForBreaks}`)
    : (MESSAGES[type] ? type : "idle")
  const msg = pickFresh(p, key)
  _lastMsg = msg
  return inItalian(msg)
}

// ── PRESENCE SYSTEM ──────────────────────────────────────────────────────────
// Pi speaks during silence: reading, exploring and thinking moments. A
// slide calls piPresence(context) in CoachOverlay, which wraps
// schedulePresence below, to get one natural comment after a delay.
// context: "reading" | "exploring" | "thinking_aloud" | null (= idle)
//
// Deliberately single-shot. Chaining a second, unrelated line a few seconds
// after the first gives a reader who is simply sitting still two
// disconnected remarks back to back with nothing having happened in
// between, which reads as noise rather than as company. A slide that wants
// Pi to check in again re-triggers piPresence itself, on a genuine state
// change such as the next slide.

let _presenceTimer = null
export function clearPresence() {
  if (_presenceTimer) { clearTimeout(_presenceTimer); _presenceTimer = null }
}

// Returns a cleanup function. coachFn = (msg) => void
//
// AN AMBIENT LINE NEVER TALKS OVER AN ANSWER.
//
// These are the quiet asides Pi makes while the reader is reading. The lines
// that MATTER are the other channel: the verdict on an answer, the reaction
// to a move. Reported from the app: a reader was being told "Exactly, you
// did not need the formula" when the corner figure slid in and cut the
// sentence off halfway with a throwaway remark.
//
// The timer is armed long before anything is speaking, so checking at
// schedule time proves nothing. It is checked at FIRE time, and if a line is
// still being spoken the aside waits for the floor rather than taking it.
// Waiting, not queueing: it re-arms once, and if the floor is still busy the
// aside is dropped, because a remark about what is on screen is worth
// nothing a paragraph later.
export function schedulePresence(context, coachFn, delay = 3500) {
  clearPresence()
  const pool = context && MESSAGES[context] ? context : "reading"
  let waited = 0
  const fire = () => {
    _presenceTimer = null
    if (isSpeaking()) {
      if (waited >= 3) return          // the floor stayed busy; let it go
      waited += 1
      _presenceTimer = setTimeout(fire, 1200)
      return
    }
    coachFn(getMsg(pool))
  }
  _presenceTimer = setTimeout(fire, delay)
  return clearPresence
}

// ─────────────────────────────────────────────────────────────────────────────
// WHERE THE POINTER IS
// ─────────────────────────────────────────────────────────────────────────────
// One listener for the whole page, not one per Pi. Up to forty Coach
// instances stay mounted at once, because every visited slide keeps its DOM,
// and forty pointermove listeners each measuring their own box every frame is
// a scroll stutter nobody would connect to a drawing. The tracker fires at
// most every sixtieth of a second, and a subscriber whose own node is not on
// screen drops out before it measures anything.
let _ptrSubs = new Set(), _ptrBound = false, _ptrLast = 0
function _ptrMove(e) {
  const now = performance.now()
  if (now - _ptrLast < 60) return
  _ptrLast = now
  _ptrSubs.forEach(fn => { try { fn(e.clientX, e.clientY) } catch {} })
}
function subscribePointer(fn) {
  if (typeof window === "undefined") return () => {}
  _ptrSubs.add(fn)
  if (!_ptrBound) { window.addEventListener("pointermove", _ptrMove, { passive: true }); _ptrBound = true }
  return () => { _ptrSubs.delete(fn) }
}

// Somebody who has asked their operating system to stop animations has asked
// this drawing too. Pi keeps his expressions, which carry meaning, and loses
// the loops, which are decoration.
function useCalmMotion() {
  const [calm, setCalm] = useState(false)
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setCalm(!!mq.matches)
    on()
    mq.addEventListener ? mq.addEventListener("change", on) : mq.addListener(on)
    return () => { mq.removeEventListener ? mq.removeEventListener("change", on) : mq.removeListener(on) }
  }, [])
  return calm
}

// ─────────────────────────────────────────────────────────────────────────────
// FACE: Duolingo-level expressiveness, all features low on the head
// ─────────────────────────────────────────────────────────────────────────────
function Face({ mood, blinking, mouthLevel=0, quietFx=false, look=0, gaze=null }) {
  // Two colours, both warm. Pure near-black on a golden face is what made
  // this read as a printed mask rather than as a face: the features were
  // harder than anything else in the drawing and the eye went straight to
  // them. Dark brown sits in the same family as the body.
  const INK  = "#2A1403"
  const BROW = "#4A2A0C"

  // LAYOUT, measured against the head (a circle from y=8 to y=120 with the
  // cap band ending at y=43):
  //   eyebrows, when they are there .... y 45 to 56
  //   eyes, centre ..................... y 73, radius 15
  //   mouth ............................ y 92 to 108
  //   chin ............................. y 120
  //
  // The eyes moved apart, from 32 pixels between centres to 40. Set close
  // together on a head this round they bunched in the middle and the face
  // read as pinched. Wide eyes on a round head is most of what makes a
  // drawn character look friendly rather than suspicious.
  const EX = 40, EX2 = 80, EY = 69

  // THE EYEBROWS ARE NOT ALWAYS THERE.
  //
  // They were, and at six pixels of near-black, twenty-four long, sitting
  // three pixels above the eyes, the pair ran together into one bar across
  // the face. Resting, Pi looked like he was about to tell you off.
  //
  // A face at rest does not need eyebrows drawn at all: two big eyes and a
  // smile are a whole expression, and the ones in the moods below then
  // arrive as an event rather than as furniture. So idle has none, and
  // every other mood fades its pair in. They are also thinner, shorter, and
  // brown rather than black.
  const BROWS = {
    idle:      { l: "M 28 52.5 Q 40 49.5 52 51.5", r: "M 68 51.5 Q 80 49.5 92 52.5", o: 0 },
    // Both arched, high and surprised-pleased.
    correct:   { l: "M 28 52.5 Q 40 47 52 50.5",   r: "M 68 50.5 Q 80 47 92 52.5",   o: 0.8 },
    celebrate: { l: "M 28 53 Q 40 46.5 52 50", r: "M 68 50 Q 80 46.5 92 53", o: 0.8 },
    // One up, one level: the face of somebody who has just heard something
    // interesting rather than something annoying. Pi is never cross at a
    // wrong answer.
    // THREE OF THESE WENT TOO FAR, AND THEY ARE THE THREE BELOW.
    // An expression is a small departure from a resting face. Past a
    // certain travel it stops reading as a feeling and starts reading as a
    // grimace, and a grimace on a companion is unpleasant to sit with. The
    // arches here are two to three units shallower than they were and the
    // asymmetries are narrower, which keeps the meaning and loses the
    // face-pulling.
    //
    // One up, one level: somebody who has just heard something interesting
    // rather than something annoying. Pi is never cross at a wrong answer.
    wrong:     { l: "M 28 52 Q 40 48.5 52 50.5",   r: "M 68 53.5 Q 80 53 92 54.2",   o: 0.85 },
    // The other way round, and lower: pondering.
    thinking:  { l: "M 28 55 Q 40 54 52 54.5",     r: "M 68 52.5 Q 80 50 92 51.5",   o: 0.85 },
    // Angled in and down, but only just. At six and a half units of drop
    // across the pair this was a hard V and read as angry, and Pi is never
    // angry. Determined is the whole of it, and determined is three units.
    challenge: { l: "M 28 50.5 Q 40 52 52 53.5",   r: "M 68 53.5 Q 80 52 92 50.5",   o: 0.88 },
  }
  const bw = BROWS[mood] || BROWS.idle

  // Eye openness, and where the pupils are pointed. A pupil that moves is
  // most of the difference between a drawing of a face and somebody
  // looking at you: away and up while he thinks, straight at you the rest
  // of the time.
  // A PUPIL IS NOT ONE SIZE. It opens when somebody is pleased or surprised
  // and closes when they are concentrating, and on a face built out of two
  // big eyes that single number carries as much of the mood as the brows do.
  // `pr` is the fraction of the eye the pupil fills.
  // Two of these were squeezed too hard as well. Thinking at nine was a
  // squint rather than a thought, and challenge at twelve with the pupils
  // dropped and shrunk was a glare. Both come back up: a character whose
  // eyes stay large stays likeable, and the mood is carried by where the
  // pupils point, not by how far the eyes close.
  const EYES = {
    idle:      { ry: 15,   px: 0,   py: 0,    pr: 0.70 },
    correct:   { ry: 15,   px: 0,   py: -0.5, pr: 0.75 },
    wrong:     { ry: 14.5, px: 1.2, py: -0.8, pr: 0.70 },
    thinking:  { ry: 11.5, px: -2,  py: -1.1, pr: 0.74 },
    celebrate: { ry: 15,   px: 0,   py: 0,    pr: 0.76 },
    challenge: { ry: 13.5, px: 0,   py: 0.5,  pr: 0.69 },
    // Wide, pupils down and large: he is looking at the thing on the page
    // below him rather than at the reader. The opposite of `thinking`,
    // which looks away and up.
    exploring: { ry: 16.5, px: 0,   py: 1.4,  pr: 0.78 },
  }
  const base = EYES[mood] || EYES.idle
  // `look` turns the eyes without turning the head: -1 is his left, which
  // on the home page is where the speech bubble is. A character who talks
  // while staring straight past the words he is saying is a sprite with a
  // caption attached; one who glances at them is somebody speaking.
  // Three things aim the eyes, and they add up. The mood points them (away
  // and up while he thinks). `look` turns them toward whatever he is saying,
  // which on the home page is the bubble on his left. The pointer does the
  // rest: a character whose eyes follow your cursor is the cheapest and the
  // largest difference between a sprite and somebody in the room with you.
  const gx = gaze ? gaze.x : 0, gy = gaze ? gaze.y : 0
  const ey = { ...base, px: base.px + look * 4.5 + gx * 4, py: base.py + gy * 3 }
  const closed = mood === "celebrate"

  // Mouths as points, so a mouth OPENS while it speaks instead of being
  // swapped for a generic arc. Every one of them is wider and deeper than
  // it was: at 16 pixels across and almost flat, the resting mouth was a
  // dash, and a dash under two big eyes is not a smile.
  const ML = {
    idle:      { x1:44, y1:91,  cx:60, cy:105, x2:76, y2:91  },
    correct:   { x1:38, y1:90,  cx:60, cy:115, x2:82, y2:90  },
    celebrate: { x1:34, y1:88,  cx:60, cy:120, x2:86, y2:88  },
    // Slightly off level, which is what a real face does when it is not
    // sure about something.
    wrong:     { x1:45, y1:100, cx:60, cy:104, x2:75, y2:91  },
    thinking:  { x1:50, y1:98,  cx:60, cy:101, x2:70, y2:97  },
    // Level and set, not turned down. At cy 94 against lips at 99 this was
    // a frown, and with the old brows on top of it the whole face read as
    // displeased with the reader.
    // Level and set was still a flat line, and a flat line under lowered
    // brows is a man about to say something unpleasant. Eight units of
    // smile against the resting fourteen: set, not sour.
    challenge: { x1:45, y1:95,  cx:60, cy:103, x2:75, y2:95  },
    // A small lopsided half-smile. Interest, not delight: the corner that
    // lifts is the one nearer the thing he is pointing at.
    exploring: { x1:46, y1:93,  cx:60, cy:104, x2:74, y2:88  },
  }
  const m = ML[mood] || ML.idle
  // A MOUTH THAT STRETCHES, NOT A MOUTH THAT OPENS.
  //
  // Three attempts got here. A deeper curve was tried first and read as the
  // smile growing. Then two lips with the dark of the mouth between them,
  // which is what a drawn character does when it talks, and which on this
  // face read as a hole cut out of it: the interior was the same near-black
  // as the outline, so every syllable punched a black shape through the
  // middle of him. Softening the colour and halving the travel helped and
  // still left a cavity opening and closing eleven times a second in the
  // corner of the screen.
  //
  // So there is no cavity at all. While he speaks the mouth LINE stretches
  // downward and thickens slightly, and that is the whole effect. It says
  // "he is talking" at a glance, it cannot be frightening because nothing
  // dark ever appears inside the face, and it leaves the sentence he is
  // saying as the thing the eye goes to. Nobody has ever watched a coach to
  // study his lips.
  // How far it stretches. Measured against the resting mouth: at 5.4 the
  // curve moved about one unit and nothing read as speech at all, so the
  // travel is back near where it started. It can be, now that the dip is
  // the whole effect: what made the old version unpleasant was the cavity,
  // not the distance. The two wide smiles get less, because a mouth already
  // drawn at its widest does not need another eight units of it.
  const stretch = mouthLevel < 0.05 ? 0
    : mouthLevel * (mood === "correct" || mood === "celebrate" ? 7 : 11)
  const mouth = `M ${m.x1} ${m.y1} Q ${m.cx} ${m.cy + stretch} ${m.x2} ${m.y2}`
  // The line gains a little weight as it stretches, the way a stroke does
  // when a mouth rounds, so the movement is not only vertical.
  const mouthW = 6 + stretch * 0.16

  const blush = mood === "correct" || mood === "celebrate"

  const Eye = ({ cx }) => (
    <g>
      <motion.ellipse cx={cx} cy={EY} rx={15} fill="white"
        initial={{ ry: 15 }} animate={{ ry: ey.ry }}
        transition={{ type: "tween", duration: 0.2, ease: [0.22, 1, 0.36, 1] }}/>
      {blinking
        ? <ellipse cx={cx} cy={EY} rx={15} ry={2.6} fill={INK}/>
        : <g>
            <motion.g animate={{ x: ey.px, y: ey.py }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}>
              <circle cx={cx} cy={EY + 0.5} r={Math.min(10.5, (ey.ry - 0.5) * ((ey.pr ?? 0.7) / 0.7))} fill={INK}/>
              <circle cx={cx - 3.6} cy={EY - 4} r={Math.min(4.4, ey.ry * 0.42)}
                fill="white" opacity={.95}/>
              <circle cx={cx + 3.4} cy={EY + 4.2} r={Math.min(2, ey.ry * 0.17)}
                fill="white" opacity={.45}/>
            </motion.g>
          </g>}
    </g>
  )

  return (
    <g>
      {/* Cheeks, tucked under the eyes rather than out by the ears. They
          were at the very edge of the head, where they read as two loose
          orange marks instead of as a face going pink. */}
      <motion.ellipse cx={30} cy={82} fill="#FF7A4A"
        initial={{ rx: 8, ry: 5, opacity: 0.2 }}
        animate={{ rx: blush ? 14 : 8.5, ry: blush ? 9 : 5.5, opacity: blush ? .55 : .2 }}
        transition={{ type: "tween", duration: 0.28, ease: "easeOut" }}/>
      <motion.ellipse cx={90} cy={82} fill="#FF7A4A"
        initial={{ rx: 8, ry: 5, opacity: 0.2 }}
        animate={{ rx: blush ? 14 : 8.5, ry: blush ? 9 : 5.5, opacity: blush ? .55 : .2 }}
        transition={{ type: "tween", duration: 0.28, ease: "easeOut" }}/>

      {/* Eyebrows. Every path is "M _ _ Q _ _ _ _", the same three points in
          the same order, so framer-motion interpolates between two moods
          instead of snapping, and the opacity fades them in and out with
          the shape. */}
      <motion.path initial={{ d: BROWS.idle.l, opacity: 0 }}
        animate={{ d: bw.l, opacity: bw.o }}
        transition={{ type: "spring", stiffness: 300, damping: 18 }}
        stroke={BROW} strokeWidth={4.1} fill="none" strokeLinecap="round"/>
      <motion.path initial={{ d: BROWS.idle.r, opacity: 0 }}
        animate={{ d: bw.r, opacity: bw.o }}
        transition={{ type: "spring", stiffness: 300, damping: 18 }}
        stroke={BROW} strokeWidth={4.1} fill="none" strokeLinecap="round"/>

      {/* Eyes. Closed-and-happy is two arcs; everything else is the same
          pair of eyes at a different openness, which is what lets them
          spring between moods instead of cutting. */}
      {closed
        ? <>
            <path d="M 28 74 Q 40 58 52 74" stroke={INK} strokeWidth={5.5}
              fill="none" strokeLinecap="round"/>
            <path d="M 68 74 Q 80 58 92 74" stroke={INK} strokeWidth={5.5}
              fill="none" strokeLinecap="round"/>
          </>
        : <><Eye cx={EX}/><Eye cx={EX2}/></>}

      {/* Mouth. Brown, round-capped, and a step heavier than the eyebrows,
          because on a face this simple the mouth is the expression and the
          brows are the adverb. */}
      <path d={mouth} stroke={INK} strokeWidth={mouthW} strokeLinecap="round" fill="none"/>

      {/* Mood fx, drawn rather than typed: an emoji inside a vector drawing
          renders in whatever face the operating system supplies, at a size
          and a baseline the drawing does not control, which is why the old
          ones read as something that had come loose. */}
      {mood === "celebrate" && !quietFx && <>
        <motion.path d="M 108 46 l 3.2 7.4 7.8 .7 -6 5.2 1.8 7.7 -6.8-4.2 -6.8 4.2 1.8-7.7 -6-5.2 7.8-.7 z"
          fill="#FFC53D" stroke="#C98A00" strokeWidth={1.2} strokeLinejoin="round"
          animate={{ rotate: [0, 22, -14, 0], scale: [1, 1.25, .92, 1] }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
          transition={{ repeat: Infinity, duration: .95, ease: "easeInOut" }}/>
        <motion.path d="M 8 54 l 2.2 5 5.3 .5 -4 3.6 1.2 5.2 -4.7-2.9 -4.7 2.9 1.2-5.2 -4-3.6 5.3-.5 z"
          fill="#FFD76A" stroke="#C98A00" strokeWidth={1} strokeLinejoin="round"
          animate={{ rotate: [0, -26, 16, 0], y: [0, -5, 0] }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
          transition={{ repeat: Infinity, duration: 1.1, delay: .2, ease: "easeInOut" }}/>
      </>}
    </g>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// PI BODY: iconic, harmonious, the symbol IS the character
// ─────────────────────────────────────────────────────────────────────────────
function PiBody({ mood, speaking, size, quietFx=false, look=0, dark=false }) {
  // SVG ids are document-global. Several Coach instances stay mounted at
  // once, because visited slides keep their DOM, so a fixed id collides and
  // every instance but one paints with a dead url(#...) reference, leaving a
  // transparent body. useId gives each instance ids of its own.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "")
  const ID = {
    gB:  `gB-${uid}`,  gF: `gF-${uid}`, gC: `gC-${uid}`,
    gHi: `gHi-${uid}`, sh: `sh-${uid}`, shS: `shS-${uid}`,
  }
  const wrapRef = useRef(null)
  const calm = useCalmMotion()
  const [blink, setBlink] = useState(false)
  const [mouthLevel, setMouthLevel] = useState(0)  // 0 to 1, continuous
  const [gaze, setGaze] = useState({ x:0, y:0 })

  // BLINKING, WITH A RHYTHM. One blink every two to five seconds, and every
  // so often two in a row, because that is what an eye does and because a
  // perfectly regular blink is a metronome.
  useEffect(()=>{
    if (calm) { setBlink(false); return }
    let on = true, timers = []
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t }
    function once(then) {
      if (!on) return
      setBlink(true)
      later(() => { setBlink(false); then && then() }, 108)
    }
    function go() {
      if (!on) return
      const double = Math.random() < 0.22
      once(double ? () => later(() => once(), 150) : null)
      later(go, 2000 + Math.random() * 3200 + (double ? 400 : 0))
    }
    later(go, 1200)
    return () => { on = false; timers.forEach(clearTimeout) }
  },[calm])

  // THE EYES FOLLOW THE POINTER. Clamped to a small range, eased by the
  // spring inside Face, and off for a reader who asked for calm. An instance
  // on a slide that is mounted but hidden has no offsetParent and never does
  // the arithmetic.
  useEffect(()=>{
    if (calm) return
    return subscribePointer((px, py) => {
      const el = wrapRef.current
      if (!el || el.getClientRects().length === 0) return
      const r = el.getBoundingClientRect()
      if (!r.width) return
      const cx = r.left + r.width * 0.5
      const cy = r.top + r.height * 0.32      // where his eyes are in the box
      const nx = Math.max(-1, Math.min(1, (px - cx) / Math.max(260, r.width * 5)))
      const ny = Math.max(-1, Math.min(1, (py - cy) / Math.max(220, r.height * 1.6)))
      setGaze(g => (Math.abs(g.x-nx) < 0.02 && Math.abs(g.y-ny) < 0.02) ? g : { x:nx, y:ny })
    })
  },[calm])

  useEffect(()=>{
    if(!speaking){ setMouthLevel(0); return }
    let on=true, raf
    const start = performance.now()
    function animate(now){
      if(!on)return
      const t = (now-start)/1000
      // Smooth organic wave: two sines combined, so the movement varies
      // instead of ticking.
      //
      // SLOWER AND SMALLER THAN IT WAS. At 8 and 13 hertz with the full
      // amplitude this was a flap, and a flapping mouth is the only thing
      // on the screen the eye can look at. Nobody is watching a coach to
      // study his lips: the movement only has to say "he is talking", and
      // it says that better at five and nine hertz with three quarters of
      // the travel. It is still there, it just stops competing with the
      // sentence it is supposed to be delivering.
      const wave = Math.abs(Math.sin(t*5.2)) * 0.6 + Math.abs(Math.sin(t*8.7+1)) * 0.4
      setMouthLevel(wave * 0.72)
      raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)
    return()=>{on=false; cancelAnimationFrame(raf); setMouthLevel(0)}
  },[speaking])

  // ── HOW HE MOVES ──────────────────────────────────────────────────────
  // Three things were missing, and they are the three that make a drawing
  // look alive rather than nudged from outside.
  //
  //   ANTICIPATION. Nothing jumps straight up. A body dips first, and the
  //     dip is what tells the eye that a jump is coming.
  //   SQUASH AND STRETCH. Going up he is taller and narrower, landing he is
  //     shorter and wider, and the volume stays roughly constant. Without it
  //     a hop is a sprite being translated upward.
  //   OVERSHOOT AND SETTLE. He comes down past his resting height and
  //     returns to it instead of stopping dead on the ground.
  //
  // `times` puts each keyframe on its own beat, so the rise is slow, the
  // landing is fast and the settle is slow again. Nothing about the drawing
  // changes: these are the same six moods, moving properly.
  const BODY={
    idle:      {y:[0,-2.4,0,1.1,0], sx:[1,.996,1,1.004,1], sy:[1,1.008,1,.995,1], r:0,
                tr:{repeat:Infinity,duration:4.2,ease:"easeInOut"}},
    correct:   {y:[0,4,-20,-3,-8,0], sx:[1,1.08,.93,1.06,.98,1], sy:[1,.92,1.08,.94,1.02,1],
                r:[0,0,5,-3,1,0],
                tr:{duration:.82,times:[0,.13,.42,.6,.78,1],ease:"easeOut"}},
    wrong:     {x:[0,-9,8,-6,4,-2,0], r:[0,-5,5,-3,2,-1,0], sx:1, sy:1,
                tr:{duration:.66,ease:"easeOut"}},
    thinking:  {y:[0,-1.6,0], r:[-1.4,1.4,-1.4], sx:1, sy:1,
                tr:{repeat:Infinity,duration:3.4,ease:"easeInOut"}},
    celebrate: {y:[0,5,-26,-4,-17,-1,-9,0],
                sx:[1,1.1,.9,1.09,.93,1.06,.97,1], sy:[1,.9,1.1,.92,1.07,.95,1.02,1],
                r:[0,0,7,-5,5,-3,1,0],
                tr:{duration:1.45,repeat:3,times:[0,.08,.3,.46,.62,.76,.9,1],ease:"easeOut"}},
    challenge: {y:[0,-3,0], r:[-2,2,-2], sx:1, sy:1,
                tr:{repeat:Infinity,duration:1.5,ease:"easeInOut"}},
  }
  // The head turns on the neck, a beat behind the body, and it also turns a
  // little toward whatever he is looking at. It used to swing ten degrees in
  // four hundred milliseconds, which is a twitch rather than a character.
  const HEAD={
    idle:      {r:[0,-1.4,0,1.4,0], tr:{repeat:Infinity,duration:7.5,ease:"easeInOut"}},
    correct:   {r:[0,-2,5,-3,1,0],  tr:{duration:.82,times:[0,.13,.42,.6,.78,1],ease:"easeOut"}},
    wrong:     {r:[0,-5,5,-3,2,0],  tr:{duration:.66,ease:"easeOut"}},
    thinking:  {r:[-6,-1,-6],       tr:{repeat:Infinity,duration:3.6,ease:"easeInOut"}},
    celebrate: {r:[0,-2,6,-5,4,-2,0], tr:{duration:1.45,repeat:3,ease:"easeOut"}},
    challenge: {r:[-3,3,-3],        tr:{repeat:Infinity,duration:1.5,ease:"easeInOut"}},
  }

  const bd=BODY[mood]||BODY.idle, hd=HEAD[mood]||HEAD.idle
  // Under prefers-reduced-motion the poses hold still: the expression is the
  // information, the bobbing is not.
  const anim = (v, rest) => calm ? rest : v
  const headTurn = look * 2.4 + gaze.x * 1.6
  // A keyframe ARRAY plus a number is a STRING in javascript, and framer
  // hands that string to the transform where the browser throws the whole
  // declaration away: the head would simply stop turning. Every keyframe
  // takes the turn on its own.
  const addTurn = (r, t) => Array.isArray(r) ? r.map(v => v + t) : (r ?? 0) + t

  // Palette: warm orange, military green, gold
  const W="#E85C14", WD="#952800", WL="#FF8844"
  // Leather, and it is not the same leather on both pages.
  const SHOE = dark ? "#4B2E18" : "#2A1403"
  const SG="#1A6038", SGD="#0A3018", SGL="#2A8050"
  const SK="#FFD080", SKD="#E8A030"
  const GOLD="#D4A010", INK="#1A0800"

  return (
    // Pi is the one drawing in this project that carries no information at
    // all. Every line it says is real text in the bubble beside it, the
    // bubble names the speaker, and the mood is the same verdict the feedback
    // under it already gives in words. Named for a screen reader it would be
    // 215 interruptions saying "image" between a question and its answer;
    // described, it would be 215 copies of a sentence about an orange pi with
    // a face. Hidden is the honest reading, and it is the only figure in the
    // app this is true of.
    <svg ref={wrapRef} width={size} height={size*2.2} viewBox="0 0 120 240"
         aria-hidden="true" focusable="false"
         style={{overflow:"visible",display:"block"}}>
      <defs>
        {/* Main body: electric orange, the brand color */}
        <radialGradient id={ID.gB} cx="35%" cy="25%">
          <stop offset="0%" stopColor="#FF9455"/>
          <stop offset="55%" stopColor="#EC6218"/>
          <stop offset="100%" stopColor="#B23C06"/>
        </radialGradient>
        {/* Face: warm golden */}
        <radialGradient id={ID.gF} cx="38%" cy="30%">
          <stop offset="0%" stopColor="#FFF4C0"/>
          <stop offset="100%" stopColor="#FFD870"/>
        </radialGradient>
        {/* Cap: deep military green */}
        <linearGradient id={ID.gC} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2E8050"/>
          <stop offset="100%" stopColor="#0A3018"/>
        </linearGradient>
        {/* Subtle inner glow */}
        <radialGradient id={ID.gHi} cx="30%" cy="20%">
          <stop offset="0%" stopColor="white" stopOpacity=".28"/>
          <stop offset="100%" stopColor="white" stopOpacity="0"/>
        </radialGradient>
        <filter id={ID.sh}>
          <feDropShadow dx="0" dy="4" stdDeviation="5" floodOpacity=".25"/>
        </filter>
        <filter id={ID.shS}>
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity=".18"/>
        </filter>
      <style>{`
        @keyframes coachDot0 { 0%,100%{opacity:0;transform:translate(0,0)} 50%{opacity:.5;transform:translate(-10px,-8px)} }
        @keyframes coachDot1 { 0%,100%{opacity:0;transform:translate(0,0)} 50%{opacity:.5;transform:translate(-10px,-8px)} }
        @keyframes coachDot2 { 0%,100%{opacity:0;transform:translate(0,0)} 50%{opacity:.5;transform:translate(-10px,-8px)} }
        @keyframes coachTrophy { 0%,100%{transform:translateY(-6px) rotate(0deg)} 50%{transform:translateY(14px) rotate(25deg)} }
        @keyframes coachStar { 0%,100%{transform:translateY(0) rotate(0deg)} 50%{transform:translateY(-12px) rotate(-28deg)} }
        @keyframes coachBubble0 { 0%,100%{opacity:.35;transform:scale(1)} 50%{opacity:.82;transform:scale(1.22)} }
        @keyframes coachBubble1 { 0%,100%{opacity:.35;transform:scale(1)} 50%{opacity:.82;transform:scale(1.22)} }
        @keyframes coachBubble2 { 0%,100%{opacity:.35;transform:scale(1)} 50%{opacity:.82;transform:scale(1.22)} }
        @keyframes coachThink { 0%,100%{opacity:.35} 50%{opacity:1} }
        @keyframes coachWrong { 0%{opacity:0;transform:scale(.7) rotate(-10deg)} 50%{opacity:1;transform:scale(1.4) rotate(10deg)} 100%{opacity:0;transform:scale(.7) rotate(-10deg)} }
        @keyframes coachRain { 0%,100%{transform:translateY(0)} 50%{transform:translateY(6px)} }
        @keyframes coachThink2 { 0%,100%{opacity:.5;transform:rotate(-6deg)} 50%{opacity:1;transform:rotate(6deg)} }
        @keyframes coachBubble { 0%,100%{opacity:.35;transform:scale(1)} 50%{opacity:.82;transform:scale(1.22)} }
      `}</style>
</defs>

      {/* HE HAD NO FEET IN THE DARK. The shoes and the shadow under them
          were #1A0800 on a page that is #14110d, which is the same colour,
          so the figure ended at the ankles and floated. Shadow and leather
          both take their value from the background they sit on. */}
      <ellipse cx={60} cy={234} rx={35} ry={7}
               fill={dark ? "#FFC98A" : "#1A0800"} opacity={dark ? .07 : .14}/>

      {/* ══════════════════════════════════════════════════
          THE π BODY: simple, bold, unmistakable.
          ONE strong shape, BIG eyes, ONE signature detail.
          Minimal by design, so the silhouette carries it.
          ══════════════════════════════════════════════════ */}
      {/* Pi has never moved.
          BODY and HEAD below hold keyframe ARRAYS, written for
          framer-motion: y:[0,-2,0,1,0] is a bob, r:[0,6,-4,1,0] is a
          wobble. They were being interpolated into a plain CSS transform
          string, where an array stringifies to "0,-2,0,1,0" and produces
          `translate(0px, 0,-2,0,1,0px)`. That is not a valid transform, so
          the browser threw the whole declaration away: measured live, the
          computed transform on this group is `none` in all six moods. The
          figure has been a statue since it was drawn, with a blinking face
          and a flapping mouth on a body that does not breathe, which is
          exactly the thing that reads as a glitch. A motion.g animates the
          keyframes as keyframes. */}
      <motion.g
        animate={{ x: anim(bd.x ?? 0, 0), y: anim(bd.y ?? 0, 0),
                   rotate: anim(bd.r ?? 0, 0),
                   scaleX: anim(bd.sx ?? 1, 1), scaleY: anim(bd.sy ?? 1, 1) }}
        transition={calm ? { duration:0 } : bd.tr}
        style={{ transformBox: "fill-box", transformOrigin: "50% 92%" }}>

        {/* The pivot anchor. transform-box:fill-box measures the group's own
            bounding box, and that box changes with the mood: the thought
            bubbles add a corner above the head, the confetti adds some at the
            sides, and the figure would turn and squash about a different
            point in every mood. This invisible rectangle is the viewBox, so
            the box is the same in all six and the pivot stays on the ground
            under his feet. */}
        <rect x={0} y={0} width={120} height={240} fill="none"/>

        {/* ── SHOES: two bold rounded blocks ─── */}
        <ellipse cx={32} cy={228} rx={23} ry={10.5} fill={SHOE} filter={`url(#${ID.shS})`}/>
        <ellipse cx={27} cy={222.5} rx={10} ry={4.6} fill="white" opacity={dark ? .13 : .17}/>
        <ellipse cx={82} cy={228} rx={23} ry={10.5} fill={SHOE} filter={`url(#${ID.shS})`}/>
        <ellipse cx={77} cy={222.5} rx={10} ry={4.6} fill="white" opacity={dark ? .13 : .17}/>

        {/* ONE SHADOW FOR THE WHOLE GLYPH, NOT ONE PER PIECE. Each of these
            three carried its own feDropShadow, and a shadow is cast on
            whatever is behind it: the crossbar threw one onto both legs and
            the legs threw one onto each other, so a dark seam ran across the
            figure exactly where it is supposed to be continuous. Grouped,
            the three cast a single shadow behind all of them and the
            silhouette is whole again. Nothing is redrawn. */}
        <g filter={`url(#${ID.sh})`}>
          {/* ── π LEFT LEG: straight pillar ─── */}
          <rect x={18} y={130} width={28} height={100} rx={14} fill={`url(#${ID.gB})`}/>
          <rect x={18} y={130} width={28} height={100} rx={14} fill={`url(#${ID.gHi})`}/>

          {/* ── π RIGHT LEG: the iconic curve ─── */}
          <path d="M 102 130 L 102 178 Q 102 215 80 215 Q 62 215 62 198"
                stroke={`url(#${ID.gB})`} strokeWidth={28} strokeLinecap="round"
                fill="none"/>
          {/* Highlight on curved leg */}
          <path d="M 97 138 L 97 175 Q 97 205 80 207"
                stroke="white" strokeWidth={6} strokeLinecap="round"
                opacity={.18} fill="none"/>

          {/* ── π CROSSBAR: the iconic horizontal bar ─── */}
          <rect x={4} y={108} width={112} height={34} rx={17} fill={`url(#${ID.gB})`}/>
          {/* Inner highlight: gives 3D roundness */}
          <rect x={4} y={108} width={112} height={34} rx={17} fill={`url(#${ID.gHi})`}/>
        </g>
        {/* Military collar V. Two strokes rather than one: a dark line with
            a lighter one riding inside it reads as a folded collar, where a
            single 4px line read as two green marks laid on the shoulders. */}
        <path d="M 23 107 L 60 129 L 97 107"
              stroke="#0E4526" strokeWidth={5.5} fill="none"
              strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M 27 107.5 L 60 127 L 93 107.5"
              stroke="#3E9566" strokeWidth={1.8} fill="none" opacity={.75}
              strokeLinecap="round" strokeLinejoin="round"/>

        {/* ── WHISTLE ───
             IT WAS LYING ACROSS THE GLYPH. The cord ran down to the left and
             the whistle, twenty-four units of gold with a dark hole in it,
             came to rest on top of the left leg exactly where the crossbar
             meets it. On the body of a character whose whole silhouette is
             one letter, that is a gold blob cutting the letter in half: at
             the 44px the corner figure is drawn at, the π stopped being
             legible as a π at all.
             A π has a hole in the middle of it, under the bar and between
             the legs, and nothing is ever drawn there. The whistle hangs in
             it now, straight down from the collar, centred, clear of both
             legs. The glyph is whole, the whistle is the only thing in that
             space so it reads at any size, and a whistle hanging on a cord
             from a collar is where a whistle actually hangs. */}
        {/* Gold on orange is two warm colours of nearly the same value, so
            the whistle needs a line round it or it dissolves into the leg
            behind it. One dark contour, drawn once around the pair. */}
        <path d="M 60 125 Q 62 139 60.5 149"
              stroke="#5E3406" strokeWidth={4.4} fill="none" strokeLinecap="round" opacity={.55}/>
        <path d="M 60 125 Q 62 139 60.5 149"
              stroke="#E8B52C" strokeWidth={2.6} fill="none" strokeLinecap="round"/>
        <g stroke="#6B3C06" strokeWidth={1.6}>
          <rect x={45} y={148} width={24} height={13} rx={6.5} fill="#EFBE34" filter={`url(#${ID.shS})`}/>
          <circle cx={70} cy={154.5} r={8.6} fill="#EFBE34" filter={`url(#${ID.shS})`}/>
        </g>
        <rect x={48.5} y={150.6} width={12} height={2.8} rx={1.4} fill="white" opacity={.42}/>
        <circle cx={70} cy={154.5} r={3.3} fill="#6B3C06" opacity={.7}/>
        <ellipse cx={67} cy={151} rx={2.8} ry={2} fill="white" opacity={.45}/>
        {/* The three puffs that used to come out of it are gone. They were
            white at half opacity on orange, which is three pale smudges on
            the figure rather than a sound, and `challenge` already says
            what it has to say with the face. */}

        {/* ── NECK ── */}
        <rect x={52} y={92} width={16} height={20} rx={8} fill="#FFD070"/>

        {/* ══════════════════════════════════════════
            HEAD: the FACE IS EVERYTHING.
            Big and round, close to half the total height,
            with enormous eyes.
            ══════════════════════════════════════════ */}
        {/* Same fault, same fix: the head tilt was `rotate(-8,0,-8deg)`. */}
        {/* A head turns at the NECK. Pivoted three quarters of the way
            down its own box, which includes the cap, the crown swung much
            further than the chin and the hat looked as though it were
            sliding off on every celebration. */}
        <motion.g animate={{ rotate: anim(addTurn(hd.r, headTurn), headTurn), x: gaze.x * 1.2 }}
          transition={calm ? { type:"spring", stiffness:120, damping:18 } : hd.tr}
          style={{ transformBox: "fill-box", transformOrigin: "50% 93%" }}>
          {/* the head's own pivot anchor, so the mood marks do not move it */}
          <rect x={4} y={0} width={112} height={118} fill="none"/>

          {/* Head base: perfectly round, generous */}
          {/* THE HEAD SITS INSIDE THE CAP, IT IS NOT A BALL WITH A CAP ON IT.
              Drawn as a circle of radius 56 it ran from x=4 to x=116 while
              the band runs from 11 to 109 and the crown from 16 to 104, so
              a crescent of face appeared outside the hat on both sides,
              exactly at the height where the band is supposed to be holding
              the head. The silhouette read as a cap perched on something
              wider than itself. An ellipse the same height and six units
              narrower on each side tucks the skull under the band: the head
              is widest just below the band, which is where a head is widest
              anyway, and the crown now covers the whole top of it.
              It is 50 by 52 and not 50 by 56: at 56 the same narrowing that
              tucked it under the band also stretched it, and a head that is
              six units taller than it is wide reads as a long face rather
              than as the round one this character has always had. Round
              again, and no bigger than it was. */}
          {/* 52 to 51. One unit rounder and no more: the width stays at 50,
              which is what keeps the head inside the cap band (11 to 109),
              and the chin stays clear of the collar. The two old faults were
              a circle at r56 spilling out past the cap and a 50 by 56 oval
              that read as stretched, and neither can come back from a change
              to ry alone in this direction. */}
          <ellipse cx={60} cy={60} rx={50} ry={51} fill={`url(#${ID.gF})`} filter={`url(#${ID.sh})`}
                  stroke="#C88020" strokeWidth={2}/>
          {/* Head highlight */}
          <ellipse cx={40} cy={36} rx={20} ry={13} fill="white" opacity={.26}/>

          {/* ══ MILITARY CAP ═══
              The band used to end at y=51 on a head that runs from 8 to
              120, which left 69 pixels of face for eyebrows, eyes, a nose
              and a mouth, and the eyebrows lost. Everything here is two
              thirds of a centimetre higher so the band ends at 43. The cap
              is still the first thing you see; it is just no longer wearing
              the face. */}
          {/* THE CAP LAGS. A hat is not welded to a head: on a fast turn it
              arrives a moment late and then catches up, and that one beat of
              delay is most of what separates an animated character from a
              rotated picture. The counter-rotation is a third of the head's
              and runs a touch slower, so the two are never quite in step. */}
          <motion.g
            animate={{ rotate: anim(Array.isArray(hd.r) ? hd.r.map(v => -v * 0.3) : 0, 0) }}
            transition={calm ? { duration:0 } : { ...hd.tr, duration:(hd.tr.duration || 1) * 1.18 }}
            style={{ transformBox:"fill-box", transformOrigin:"50% 92%" }}>
          {/* Crown */}
          <path d="M 16 32 Q 20 5 60 2 Q 100 5 104 32 Z"
                fill={`url(#${ID.gC})`} filter={`url(#${ID.sh})`}/>
          {/* Flat top surface. Three stacked ellipses were two rings of
              green around a white one, and at the size the corner figure is
              drawn at that is a bullseye on his hat. Two. */}
          <ellipse cx={60} cy={8} rx={34} ry={7.2} fill="#0A3018"/>
          <ellipse cx={60} cy={6.8} rx={28} ry={5.2} fill="#2E8050" opacity={.6}/>
          {/* Band */}
          <rect x={11} y={29} width={98} height={14} rx={7} fill="#0A3018"/>
          {/* TWO gold stripes: military rank */}
          <rect x={13} y={31} width={94} height={4.5} rx={2.25} fill="#D4A010" opacity={.95}/>
          <rect x={13} y={38} width={94} height={2.2} rx={1.1} fill="#D4A010" opacity={.65}/>
          {/* Band highlight */}
          <rect x={15} y={31} width={34} height={2.6} rx={1.3} fill="white" opacity={.2}/>
          {/* Cap crown shine */}
          <ellipse cx={38} cy={15} rx={17} ry={8} fill="white" opacity={.16}/>

          {/* ══ π BADGE: dead center, the identity ═══ */}
          <circle cx={60} cy={19} r={15} fill="#0A3018"/>
          <circle cx={60} cy={19} r={13} fill="#1A6038" opacity={.65}/>
          <circle cx={60} cy={19} r={15} fill="none" stroke="#D4A010" strokeWidth={3}/>
          {/* THE TWO FLANKING STARS ARE GONE. Nine units across, on a band
              fourteen tall that already carries two gold stripes and a
              bordered badge, they were the fifth and sixth gold things in
              one centimetre of hat. At 110px they were decoration; at the
              44px of the corner figure the whole band turned to gold mud
              and the badge, which is the one mark that says who he is,
              stopped being findable in it. Band, stripes, badge. */}
          {/* THE π: the whole identity in one glyph */}
          <text x={60} y={26} textAnchor="middle" fontSize={20}
                fontFamily="Georgia,serif" fill="white" fontWeight="bold"
                style={{filter:"drop-shadow(0 2px 3px rgba(0,0,0,.5))"}}>π</text>
          <ellipse cx={51} cy={12} rx={5} ry={3.5} fill="white" opacity={.24}/>

          </motion.g>

          {/* ══ FACE ══ */}
          <Face mood={mood} blinking={blink} mouthLevel={speaking ? mouthLevel : 0}
            quietFx={quietFx} look={look} gaze={gaze}/>

        </motion.g>

        {/* ══ MOOD EFFECTS ══ */}
        {/* The trophy and the big star were emoji characters sitting at
            x=106 and x=-22, outside the viewBox, in whatever face the
            operating system supplies. They landed on top of the whistle on
            one machine and half off the drawing on another. Confetti,
            drawn, thrown from behind the figure: it belongs to the picture
            and it scales with it. */}
        {mood==="celebrate" && !quietFx && [
          { x:3,   y:96,  c:"#E85C14", d:0,    rot:-24 },
          { x:107, y:88,  c:"#2D7A4E", d:0.12, rot:18  },
          { x:6,   y:150, c:"#D4A010", d:0.24, rot:40  },
          { x:105, y:142, c:"#7B6FB0", d:0.36, rot:-12 },
        ].map((f,i)=>(
          <motion.rect key={i} x={f.x} y={f.y} width={9} height={14} rx={2.5} fill={f.c}
            initial={{ opacity:0, y:0, rotate:0 }}
            animate={{ opacity:[0,1,1,0], y:[0,-26,-14,34], rotate:[0,f.rot*3,f.rot*6] }}
            style={{ transformBox:"fill-box", transformOrigin:"center" }}
            transition={{ repeat:Infinity, duration:1.5, delay:f.d, ease:"easeOut" }}/>
        ))}
        {mood==="thinking" && !quietFx && <>
          {/* A CSS `transform: scale()` on an SVG child is measured against
              the viewBox origin, not the shape, so these three grew out of
              the top left corner of the drawing and slid across the page.
              Framer animates the shape itself, and the biggest one is no
              longer drawn at x=126, outside a box 120 wide. */}
          {[{cx:98,cy:54,r:4.6},{cx:105,cy:42,r:6.6},{cx:111,cy:28,r:9.6}].map((b,i)=>(
            <motion.circle key={i} cx={b.cx} cy={b.cy} r={b.r} fill="#8090A8"
              initial={{ opacity:.35, scale:1 }}
              animate={ calm ? { opacity:.6, scale:1 } : { opacity:[.35,.82,.35], scale:[1,1.16,1] }}
              style={{ transformBox:"fill-box", transformOrigin:"center" }}
              transition={ calm ? { duration:0 }
                : { repeat:Infinity, duration:1.5, delay:i*.22, ease:"easeInOut" }}/>
          ))}
          <motion.text x={111} y={33} textAnchor="middle" fontSize={12} fill="#3c4757" fontWeight="bold"
            initial={{ opacity:.4 }}
            animate={ calm ? { opacity:1 } : { opacity:[.4,1,.4] }}
            transition={ calm ? { duration:0 } : { repeat:Infinity, duration:1.5, delay:.44, ease:"easeInOut" }}>?</motion.text>
        </>}

        {/* "wrong" gets no burst fx: the eyebrows and mouth already read
            as "hmm, not quite", and Pi does not look angry at a wrong
            answer. A companion stays curious, not annoyed. */}

      </motion.g>
    </svg>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SPEECH BUBBLE: styled, clean
// ─────────────────────────────────────────────────────────────────────────────
// The bubble is a card rather than a text balloon: a mood icon and an
// eyebrow tag sit above the line, in the same footprint as the plain
// pointer-triangle card. Purely visual, with no behaviour change, so every
// module that already calls coachSay() picks it up automatically.
// THE TWO THAT ARE SEEN CONSTANTLY ARE DRAWN, NOT EMOJI. A green tick
// emoji inside a green badge is the same thing said twice in two different
// drawing styles, and the compass said nothing about the line beside it.
// The tick is the one the rest of the project uses; the question mark is
// what "worth a look" actually means. The others are rare enough that the
// emoji still earns its place.
// AND THE ONES THAT CARRY NO VERDICT GET THE PROJECT'S OWN MARK, NOT
// CLIPART. A lightbulb, a magnifier and a thinking face were three
// different drawing styles in three different panels, all of them saying
// the same nothing: that somebody is talking, which the figure standing
// beside the panel has already said. Simone, on the lot of them: "tutti
// questi messaggi del coach esteticamente non sono il massimo, li puoi
// fare molto meglio". The pi glyph is the mark this project uses for Pi
// everywhere else, so a line with nothing to report wears that, and the
// three that DO report something keep their own sign.
const MOOD_ICON  = { correct:"✓", wrong:"?", celebrate:"🎉", challenge:"π", thinking:"π", idle:"π", exploring:"π" }
// The eyebrow over a bubble used to be the name of Pi's mood, and a mood name
// is a fact about Pi rather than about what the reader is being told. Three of
// the six carry real information after an answer: Nice, Worth a look, Nailed
// it. The other three were filler, and "Heads up" was the worst of them,
// sitting over every line that arrives before a question and warning of
// nothing. A caller that knows what its line is for passes `label`; a caller
// that does not gets no eyebrow at all, which is better than a word chosen to
// fill the space.
// "All of them" was a CLAIM, and it was printed over runs where it was not
// true. The celebrate mood is used from 70% upward and at the end of a
// chapter, so a reader who got fourteen of sixteen was told, in the one word
// at the top of the bubble, that they had got every one. The line inside the
// bubble is chosen per band and was always right; only this eyebrow lied.
// The other two labels say what KIND of moment it is rather than what the
// score was, and this one does the same now.
const MOOD_LABEL = { correct:"Got it", wrong:"Worth a look", celebrate:"Good run" }
const MOOD_LABEL_IT = { correct:"Risposta giusta", wrong:"Da guardare", celebrate:"Bel giro" }

const MOOD_COL = { correct:"#1A6830", wrong:"#C03208", celebrate:"#A87808",
                   challenge:"#7A3808", thinking:"#384878", idle:"#3A6018" }
function moodCol(mood, accent) { return accent || MOOD_COL[mood] || "#3A6018" }

function Bubble({ text, mood, dark, icon: iconProp, label: labelProp, maxWidth = 380,
                 minWidth = 190, accent = null, chip = null, solid = false, bare = false }) {
  const ink = dark ? "#e8e0d4" : "#1a1814"
  // A mood owns a colour because a reaction is about how the answer went.
  // A read of the question is not: it belongs to the slide it sits inside,
  // so a caller that passes an accent gets the slide's own colour and the
  // only blue in a warm palette stays out of the question card.
  const col = moodCol(mood, accent)
  const icon = iconProp || MOOD_ICON[mood] || MOOD_ICON.idle
  const label = labelProp !== undefined ? labelProp : tr(MOOD_LABEL[mood], MOOD_LABEL_IT[mood])

  // A cream speech balloon with a tail, a drop shadow and a spring entrance
  // is a comic-strip device: it announces itself before it is read, it
  // cannot sit quietly inside a card that already has a border of its own,
  // and at this size it takes over whatever is around it. The voice is the
  // same voice; what changes is that it is now set as a note rather than
  // shouted. A panel tinted in the speaker's colour, a bar down the edge it
  // speaks from, the mark or the mood in a small chip, and the words in ink.
  // Pi himself stands beside it, small, so the reader can see who is
  // talking without the page being handed over to him.
  const Mark = ({ top = 0 }) => chip
    // The chip is a pale wash of the hue with the hue written on it, and a
    // fill colour written as type does not clear the floor. The wash keeps
    // the hue; the mark takes its text-safe partner.
    ? <span aria-hidden="true" style={{flexShrink:0,width:25,height:25,borderRadius:8,
        display:"grid",placeItems:"center",fontFamily:"'DM Mono',monospace",
        fontSize:".95rem",fontWeight:800,color:litText(col, dark)||col,marginTop:top,
        background:dark?`${col}26`:`${col}16`,border:`1px solid ${col}44`}}>{chip}</span>
    // THE MOOD GLYPH GETS THE BADGE TOO. It used to sit loose beside the
    // label, one emoji at 1.08rem against a mono eyebrow, which reads as
    // something dropped on the panel rather than as part of it. Same
    // rounded square the chip wears, so both forms of this mark are the
    // same object.
    : <span aria-hidden="true" style={{flexShrink:0,width:25,height:25,borderRadius:8,
        display:"grid",placeItems:"center",fontSize:"0.92rem",fontWeight:800,lineHeight:1,
        marginTop:top,color:litText(col, dark)||col,
        background:dark?`${col}22`:`${col}14`,border:`1px solid ${col}3a`}}>{icon}</span>

  const Body = () => (
    <p style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",color:ink,
               lineHeight:1.58,margin:0,fontWeight:500,minWidth:0}}>{text}</p>
  )

  return (
    <motion.div
      initial={{opacity:0,y:7}}
      animate={{opacity:1,y:0}}
      exit={{opacity:0,y:-4}}
      transition={{duration:.26,ease:[0.22,0.61,0.36,1]}}
      // A FLAT TINTED RECTANGLE WITH A HAIRLINE ROUND IT IS A BOX, NOT A
      // VOICE. Simone, on this: it is a green rectangle, make it nicer. The
      // bar down the speaking edge stays, because that is what says the
      // words come from the figure beside it. What changes is everything
      // else: the fill is a wash that fades out across the panel instead of
      // a slab of one tint, the outline drops to a single hairline so the
      // bar is the only strong edge, the corners open up, and in light mode
      // the panel lifts off the paper by a few pixels of coloured shadow.
      style={{position:"relative",
              // READ LEFT, ALWAYS. The completion screen centres everything
              // inside it, so the coach's four lines came out centred inside
              // a panel with a bar down one side, which is a ragged column
              // of text in a frame that says it starts on the left.
              textAlign:"left",
              border: bare ? "none" : `1px solid ${col}1f`,
              borderLeft: bare ? "none" : `3px solid ${col}`,
              borderRadius: bare ? 0 : "4px 16px 16px 4px",
              // A WASH IS TRANSPARENT, AND IN THE CORNER OF THE SCREEN
              // THAT IS A PANEL WITH THE PAGE SHOWING THROUGH IT. Inside a
              // slide the panel sits on the card's own paper and the wash is
              // exactly right. The floating figure in the bottom right
              // corner is over the article, so the sentence Pi is saying and
              // the sentence he is standing on arrive in the same place, at
              // the same weight, in two different typefaces. `solid` keeps
              // the identical wash and puts an opaque sheet of paper under
              // it, and lifts the panel off the page with a real shadow
              // rather than a tint of one.
              background: bare ? "none" : (dark
                ? `linear-gradient(104deg, ${col}26, ${col}0c 72%)${solid ? ", #221d17" : ""}`
                : `linear-gradient(104deg, ${col}18, ${col}06 72%)${solid ? ", #FDFBF6" : ""}`),
              boxShadow: bare ? "none" : (solid
                ? (dark ? "0 10px 30px rgba(0,0,0,.55), 0 2px 6px rgba(0,0,0,.4)"
                        : "0 10px 28px rgba(60,40,20,.17), 0 2px 6px rgba(60,40,20,.09)")
                : (dark ? "none" : `0 3px 12px ${col}14`)),
              padding: bare ? 0 : "0.9rem 1.15rem 0.95rem",
              // A FLOOR, BUT NEVER WIDER THAN THE SPACE THERE IS. 190px is
              // the narrowest this card reads well at, so it was set as a
              // hard minimum. Inside a question card on a 360px phone the
              // row it sits in is about 183px wide once the padding and
              // the figure beside it are taken off, and a hard minimum
              // there is not a floor, it is 56px of the sentence cut off
              // the right-hand edge. Measured on the wrong-answer bubble
              // of the first Quadratics slide. The floor now yields to
              // the container, which is the one case where it must.
              maxWidth,
              minWidth: typeof minWidth === "number" ? `min(${minWidth}px, 100%)` : minWidth,
              flex:"1 1 auto"}}>
      {label
        ? <>
            <div style={{display:"flex",alignItems:"center",gap:".45rem",marginBottom:".38rem"}}>
              <Mark/>
              {/* 11.5px for a label somebody actually reads. The mood word
                  is the one place the bubble says outright whether the
                  answer landed, so it sits at the same size as every other
                  eyebrow on the panel beside it. */}
              {/* The hue as TYPE, not as the surface it also paints. The
                  bar down the edge and the border are this colour and
                  should be; the word is 14px at weight 800 on a 7% wash of
                  the same hue, and on the wrong-answer bubble that
                  measured 4.04:1. Same treatment the chip beside it
                  already had. */}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, .88rem)",fontWeight:800,
                            letterSpacing:"0.12em",textTransform:"uppercase",
                            color:litText(col, dark)||col}}>
                {label}
              </span>
            </div>
            <Body/>
          </>
        : <div className="pi-markrow"
               style={{display:"flex",alignItems:"flex-start",gap:".65rem",minWidth:0}}>
            <Mark top=".1rem"/>
            <Body/>
          </div>}
    </motion.div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────────────────────────────────────
// The voice has to keep pace with what is on screen. Two leaks break that:
//   1. a line that is ENQUEUED (`piSpeak` without priority) waits politely
//      behind a stale one instead of replacing it;
//   2. audio that is not stopped when a Coach unmounts keeps playing after
//      its bubble has left the page.
// `_speakerToken` separates "this instance still owns the voice" from
// "another instance has taken it over since". A shared channel needs an
// OWNERSHIP token and not merely a visibility flag: only the current owner
// may cut the audio on its way out, or a disappearing coach silences the
// one that just replaced it.
let _speakerToken = 0

// `speakOnVisible` exists because every visited slide stays mounted, hidden,
// so that stepping back preserves the answers already given. EVERY challenge
// coach in a module is therefore alive at once, and a coach that speaks on
// mount claims the channel ahead of the slide's own intro line.
//
// Speech is tied to being looked at rather than to being mounted. A coach
// with this flag says nothing until its own DOM node is actually on screen,
// and then enqueues rather than interrupts. A hidden slide has no layout
// box, so its rect has zero height, and that is how it is told apart. An
// IntersectionObserver cannot make the distinction on its own, because it
// also reports a coach that is merely scrolled away as not visible. The
// intro at the top of a slide always gets the channel first, because the
// challenge further down is not in view yet.
// ── WHAT PI SAYS OUT LOUD WHEN NOBODY PRESSED ANYTHING ─────────────────
//
// Two complaints, three weeks apart, and both of them right.
//
// First: "ce la hai davanti agli occhi ma lo legge piu lentamente il coach e
// non ti sta dicendo niente di piu di quello che stai leggendo, cosi e
// inutile". So the automatic voice was switched off across the whole app.
//
// Then: "bisogna cliccare il tasto del volume per farlo parlare altrimenti
// rimane zitto, e una cavolata clamorosa". Also right, and worse: a coach
// who waits to be asked is not a coach, he is a tooltip. Both complaints
// have one cause, which is that the voice was reading the WHOLE of a block
// that is already printed at reading size.
//
// So Pi speaks on arrival again, and what he speaks is the HOOK: the line
// that makes you look, plus the question at the end if there is one. The
// rest is on the page, where it is faster to read than to hear, and the
// speaker beside it plays the whole thing for anybody who would rather
// listen. A caller who knows better passes `say` and this is not used.
function spokenHook(text) {
  if (typeof text !== "string") return text
  const t = text.replace(/\s+/g, " ").trim()
  // 200, measured against the lines this app actually has: every one of the
  // home page's twenty-two hooks and every slide-bar beat comes in under it
  // and is spoken whole, and what it catches is the module question sprites,
  // which run from three hundred to six hundred characters.
  if (t.length <= 200) return t
  const parts = t.match(/[^.!?]+[.!?]+|[^.!?]+$/g)
  if (!parts || parts.length < 2) return t.slice(0, 240)
  const first = parts[0].trim()
  // The ask is the one sentence that must survive, because a question the
  // reader cannot hear is a question they will not answer. It is not always
  // last: "The whole of calculus balances on one awkward question. Where is
  // this heading, if it never gets there? Nobody could answer that until the
  // 1800s" keeps its middle sentence and drops the date.
  const ask = parts.slice(1).map(x => x.trim()).find(x => /\?$/.test(x))
  const out = ask ? `${first} ${ask}` : first
  return out.length > 300 ? first : out
}

export default function Coach({ mood="idle", message=null, say=null, dark=false, size=110, autoSpeak=true, showBubble=true, onSpeechEnd=null, onSpeechStart=null, speakOnVisible=false, bubbleIcon=null, bubbleLabel=undefined, bubbleWidth=380, bubbleMin=190, bubbleAccent=null, bubbleChip=null, rowGap=".6rem", mouthing=false, quietFx=false, look=0, bubbleSolid=false, shell=false, announce=null }) {
  // `quietFx` keeps the face and drops the things that float AROUND it:
  // the thought bubbles beside a thinking head, the confetti, the
  // sparkles. They are drawn outside the figure's own box on purpose, so
  // anywhere Pi is pinned to an edge of the screen they hang off it or
  // land under something. The expression carries the mood perfectly well
  // without them.
  // ── A VERDICT HAS TO BE SAID, NOT JUST DRAWN ────────────────────────────
  // Pi's bubble IS the answer to an in-slide question: it appears under the
  // options the moment one is pressed, in the colour of the verdict, with
  // the line that says what happened. A reader who cannot see it was told
  // nothing at all, because the bubble is painted into the page rather than
  // announced, and 119 question cards across the twenty-two chapters are
  // built this way. The two moods that carry a verdict make the bubble's
  // container a polite status region, which is read the moment it fills and
  // interrupts nothing. `announce` can override it either way: the practice
  // reveal passes false, because there the whole panel is a dialog whose
  // own name is the verdict and a second reading would double it.
  const announceOn = announce == null ? (mood === "correct" || mood === "wrong") : !!announce
  const [speaking,  setSpeaking]  = useState(false)
  const voiceOn = useVoiceOn()
  const [shown,     setShown]     = useState(null)
  const [inView,    setInView]    = useState(!speakOnVisible)
  const rootRef   = useRef(null)
  const spokenRef = useRef(null)
  const prevMood = useRef(null)
  const prevMsg  = useRef(null)
  const myToken  = useRef(0)
  const onEndRef = useRef(onSpeechEnd)
  onEndRef.current = onSpeechEnd
  const onStartRef = useRef(onSpeechStart)
  onStartRef.current = onSpeechStart

  // THERE USED TO BE AN UNMOUNT THAT KILLED THE VOICE, AND IT KILLED LINES
  // THE READER WAS LISTENING TO.
  //
  // This component re-renders constantly: a slider moving, a timer ticking,
  // a parent's state changing. The guard here ran on every one of those,
  // deferring a stopSpeaking() by a tick and cancelling it on the next
  // commit. Whenever a commit did not follow, which is any render where
  // this particular coach stops being rendered while its sentence is still
  // in the air, the stop went through and the engine was cancelled about
  // two hundred milliseconds into the line. From the reader's side that is
  // Pi saying one word and then going quiet, and because the queue was
  // cleared with it, quiet for good.
  //
  // Nothing is lost by taking it out. Leaving a slide, leaving a chapter
  // and muting the voice all call stopSpeaking() themselves, at the moment
  // the reader actually asked for silence, and a new line interrupts the
  // old one on its own. A coach that disappears mid-sentence has still said
  // something worth hearing, and cutting it was never the kinder choice.

  // The arrival of a slide is not the moment to open the speech gate. A
  // module scrolls back to the top shortly after a slide change and the
  // smooth scroll takes a few hundred milliseconds more; during it, a coach
  // sitting near the bottom of the new slide genuinely is inside the
  // viewport. A gate that latches on the first callback and disconnects for
  // good therefore opens while the page is still where the PREVIOUS slide
  // left it, and the line then speaks from a part of the page nobody has
  // reached yet.
  //
  // Two conditions are required, both about the reader rather than about one
  // frame: the arrival settle is over, and the coach has been genuinely on
  // screen for a continuous moment. Scrolling past it cancels the timer
  // instead of arming it.
  useEffect(() => {
    if (!speakOnVisible) return
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === "undefined") { setInView(true); return }
    // A fixed delay would not do it: the smooth scroll back to the top can
    // take longer than any number worth hard-coding, and while it runs the
    // coach is "visible" for a moment on its way past. So the gate waits for
    // the page to actually STOP: on screen, and the scroll position
    // unchanged for three consecutive ticks. The observer decides when to
    // bother checking, so the polling only ever runs for a coach that is
    // currently in frame.
    const SETTLE = 800, TICK = 150, STABLE = 3
    const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
    const mountedAt = now()
    let timer = null, lastY = null, steady = 0, live = true
    const stop = () => { if (timer != null) { clearInterval(timer); timer = null } lastY = null; steady = 0 }
    const start = () => {
      if (timer != null || !live) return
      timer = setInterval(() => {
        if (!live) return
        const y = window.scrollY || window.pageYOffset || 0
        const r = el.getBoundingClientRect()
        const vh = window.innerHeight || document.documentElement.clientHeight
        const onScreen = r.height > 0 && r.top < vh * 0.88 && r.bottom > vh * 0.12
        if (now() - mountedAt >= SETTLE && onScreen && lastY !== null && Math.abs(y - lastY) < 2) steady++
        else steady = 0
        lastY = y
        if (steady >= STABLE) { stop(); setInView(true); io.disconnect() }
      }, TICK)
    }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) start()
      else stop()
    }, { threshold: 0.5 })
    io.observe(el)
    return () => { live = false; stop(); io.disconnect() }
  }, [speakOnVisible])

  useEffect(()=>{
    const moodChanged = mood !== prevMood.current
    prevMood.current  = mood
    const text = message || (moodChanged ? getMsg(mood) : null)
    if (!text) return
    // ── WHAT IS SAID CAN BE MORE THAN WHAT IS DRAWN IN THE BUBBLE ─────────
    // Not different: more. The bubble holds the verdict, and the panel
    // around it holds the diagnosis in its own block, so a reader who
    // cannot hear has lost nothing. What `say` buys is that the VOICE gets
    // to carry both in one breath, which is what a person sitting beside
    // you would do, and it is the one thing a page cannot do by itself.
    // `say` wins when a caller has written a spoken line of its own. With no
    // such line, the voice gets the hook rather than the whole block: see
    // spokenHook above. This does NOT depend on showBubble, because half the
    // module question sprites pass showBubble={false} and then draw the same
    // sentence in their own bubble markup, so that test let exactly the
    // longest blocks in the project be read out whole.
    // `say` MAY BE A LIST, AND AFTER A WRONG ANSWER IT IS.
    // The line Pi says at the moment of a miss is three sentences from three
    // different places: the verdict, a fixed connector, and the reader's own
    // belief read back to them. Joined into one string it could never match
    // a recording, because the join exists only at that moment, so it is
    // handed over as three and each one is looked up and spoken on its own.
    // The queue plays them in order with its usual gap, which is also how
    // somebody would actually say them. See the `say` array in CoachMessage.
    const sayParts = Array.isArray(say) ? say.filter(x => typeof x === "string" && x.trim()) : null
    const spoken = sayParts ? sayParts.join(" ") : (say || spokenHook(text))
    // The bubble appears as soon as there is something to say. Speech is
    // gated separately below, because a `speakOnVisible` coach can sit on
    // screen silently for a while before it is actually scrolled to.
    if (text !== prevMsg.current) { prevMsg.current = text; setShown(text) }
    if (!autoSpeak || !inView) return
    // A COACH ON A SLIDE THAT IS NOT ON SCREEN DOES NOT SPEAK. Since the
    // round that stopped unmounting visited slides, every slide the reader
    // has been through is still in the DOM with display:none, so up to forty
    // of these effects are alive at once. `getClientRects()` is empty for a
    // hidden element and not empty for a fixed-position one, which
    // `offsetParent` gets wrong: the guide bar is portalled and fixed, and
    // an offsetParent test would have silenced exactly the coach that is
    // talking to the reader.
    const node = rootRef.current
    if (node && node.getClientRects().length === 0) return
    // The mute preference is checked HERE as well as in PiSays. It was
    // only checked there, so right-clicking a speaker to "mute Pi
    // everywhere", which is what the control says it does, silenced the
    // lines that go through PiSays and left every line that goes through
    // <Coach autoSpeak> talking. A switch that silences some of a voice is
    // worse than no switch.
    // Read from the hook, not from the function, so that turning the voice
    // back ON re-runs this effect and says the line that is on screen. It
    // used to read the preference once per run: a reader who unmuted sat in
    // front of a bubble that never got read out, and had to wait for the
    // next line to find out the switch had worked.
    if (!voiceOn) return
    // Skip if identical to what was just said (rapid-fire duplicate guard)
    if (spokenRef.current === spoken) return
    spokenRef.current = spoken
    try { piExclaim(mood) } catch {}
    try { piSound(mood) } catch {}
    // THE MOUTH USED TO START MOVING HERE, which is one to one and a half
    // seconds before any sound comes out: measured in this project, Chrome
    // takes about 1312ms from speak() to first audio on a 196-character
    // line. Pi mouthed the opening of every line in silence and then kept
    // going a quarter of a second after the voice had stopped. The mouth now
    // opens on the engine's own onstart and closes on its onend, so it moves
    // only while there is something to hear.
    // `priority` interrupts whatever is still playing instead of queueing
    // behind it, so the voice always matches the bubble on screen. A coach
    // that waits to be seen is the exception: it has no business cutting off
    // whatever is being said when the reader scrolls to it, so it lines up
    // behind it instead.
    //
    // A `message` prop containing Math.random() can never be computed
    // inline: every re-render hands this effect a new string, a new string
    // is a new thing to say, and the line in progress is interrupted and
    // restarted. Such a line is picked once and held in state by the caller.
    myToken.current = ++_speakerToken
    const parts = sayParts && sayParts.length ? sayParts : [spoken]
    parts.forEach((part, i) => {
      const last = i === parts.length - 1
      piSpeak(part, mood, last ? () => { setSpeaking(false); onEndRef.current?.() } : undefined,
              !speakOnVisible && i === 0,
              i === 0 ? () => { setSpeaking(true); onStartRef.current?.() } : null)
        .catch(() => { setSpeaking(false); onEndRef.current?.() })
    })
  }, [mood, message, say, autoSpeak, inView, speakOnVisible, voiceOn])

  // THE FLOATING COACH WAS A FIGURE STANDING ON THE ARTICLE WITH A CARD
  // NEXT TO HIM. Everywhere else in the app Pi is inside something: a
  // question card, a slide, an arena, and the paper he stands on is that
  // card's paper. In the bottom right corner there is no card, so the page
  // ran underneath him: a 40px character with body text through his legs,
  // and beside him a separate panel with a border of its own. Two objects,
  // neither of them sitting on anything.
  // `shell` makes the pair one object. The paper, the hairline, the rail in
  // the mood's colour and the shadow move out of the bubble and around the
  // whole row, so Pi stands ON the panel he is speaking from. It is the
  // same card the rest of the app uses, with the figure inside it.
  const shellOn = shell && showBubble && !!shown
  const scol = moodCol(mood, bubbleAccent)
  const shellStyle = shellOn ? {
    background: dark ? "#221d17" : "#FDFBF6",
    border: `1px solid ${scol}${dark ? "33" : "22"}`,
    borderLeft: `3px solid ${scol}`,
    borderRadius: "6px 18px 18px 6px",
    boxShadow: dark ? "0 10px 30px rgba(0,0,0,.55), 0 2px 6px rgba(0,0,0,.4)"
                    : "0 10px 28px rgba(60,40,20,.17), 0 2px 6px rgba(60,40,20,.09)",
    padding: "0.62rem 1rem 0.62rem 0.7rem",
    boxSizing: "border-box",
    maxWidth: "100%",
  } : null

  return (
    <div ref={rootRef}
         className={`pi-row${shellOn ? " pi-shell" : ""}${showBubble ? "" : " pi-solo"}`}
         style={{display:"flex",alignItems:"center",gap:rowGap,minWidth:0,
                 "--pi-fw":`${size}px`, "--pi-fh":`${size*2.2}px`,
                 ...(shellStyle || {})}}>
      {/* Pi beside its bubble is the right arrangement when there is room for
          it. Inside a question card, inside an arena, inside a slide card,
          there is not: on a phone the sprite and the gap take a third of what
          is left and the bubble ends up about 120px wide, which is two or
          three words a line and reads as a column of rubble. Below 560px Pi
          stands above what it is saying and the bubble takes the full width.
          A media query cannot be written in an inline style, so the row
          carries a class. */}
      {/* THE SELECTORS WERE OFF BY ONE CHILD, AND IT COST PI HIS BODY ON A
          PHONE. This <style> element is itself the row's first child, so
          `:first-child` dressed the stylesheet and `:last-child` landed on
          the figure whenever no bubble stood beside it. The figure then
          inherited the rules written for a text panel, `max-width:100%` and
          `box-sizing:border-box` reached the svg through `> *`, and a drawing
          46 units wide measured fifteen on screen: a speck in the middle of a
          hundred-pixel hole, in the practice card and on the skills page.
          Both rules now name what they dress. */}
      {/* AND IT STILL STACKED, WHICH IS WHY PI KEPT STANDING ABOVE HIS OWN
          SENTENCE. Under 560px the row turned into a column, so on every
          phone the figure took a line of its own and the bubble took the
          next: about seventy wasted pixels each time, and a character who
          looks like he is standing next to a poster rather than saying the
          thing. The figure is 30px wide here, which leaves well over three
          hundred for the bubble on the narrowest screen this app is built
          for, so there was never a width reason to stack. It stays a row,
          and the two are aligned at the top so a bubble of any height hangs
          off Pi's shoulder. */}
      <style>{`
        @media (max-width:560px) {
          .pi-row { flex-wrap:wrap !important; align-items:flex-start !important; gap:0.5rem !important; }
          .pi-row > .pi-figure { width:30px !important; height:66px !important; }
          .pi-row > .pi-figure > svg { width:30px !important; height:66px !important; max-width:none !important; }
          .pi-row > .pi-said { min-width:0; flex:1 1 210px; max-width:100%; box-sizing:border-box; }
          .pi-row > .pi-said > * { max-width:100%; box-sizing:border-box; }
          /* THE 30px RULE IS ABOUT A BUBBLE, AND IT WAS BEING APPLIED TO
             ROWS THAT HAVE NO BUBBLE. It exists so that a sentence set
             beside Pi inside a question card on a phone is not squeezed
             into a column of two-word lines. Where there is no bubble there
             is nothing to protect, and the rule simply shrank the figure:
             the guide bar at the foot of every chapter asks for Pi at 62px
             on a phone, works out that number from the window width in its
             own code, and then got a 30px figure standing at the very edge
             of the screen beside a panel four times its height. Measured on
             the first Quadratics slide at 390px: Coach asked for 62, the
             figure rendered 30. Same for the takeover sheet at 62 and the
             shelled corner figure.
             A row with no bubble, and a row that is its own card, keep the
             size they were given. */
          .pi-row.pi-shell > .pi-figure, .pi-row.pi-solo > .pi-figure,
          .pi-row.pi-shell > .pi-figure > svg, .pi-row.pi-solo > .pi-figure > svg {
            width:var(--pi-fw) !important; height:var(--pi-fh) !important;
            max-width:none !important; }
        }
      `}</style>
      <motion.div className="pi-figure" style={{width:size,height:size*2.2,flexShrink:0}}
        whileHover={{scale:1.04}}
        transition={{type:"spring",stiffness:220}}>
        {/* `mouthing` moves the mouth without any audio. The mouth was
            tied to the speech engine alone, so a Pi whose line is arriving
            as TEXT, which is how the home page greets somebody before they
            have agreed to be talked at, sat there with his mouth shut
            while words came out of the bubble beside him. A character who
            does not move his mouth while he is talking is a poster. */}
        <PiBody mood={mood} speaking={speaking || mouthing} size={size} quietFx={quietFx}
          look={look} dark={dark}/>
      </motion.div>
      <div className="pi-said"
        role={announceOn ? "status" : undefined}
        aria-live={announceOn ? "polite" : undefined}
        style={{minWidth:0,display:showBubble?undefined:"contents"}}>
        <AnimatePresence mode="wait">
          {showBubble&&shown&&<Bubble key={shown} text={shown} mood={mood} dark={dark}
            icon={bubbleIcon} label={bubbleLabel} maxWidth={bubbleWidth} minWidth={bubbleMin}
            accent={bubbleAccent} chip={bubbleChip} solid={bubbleSolid}
            bare={shellOn}/>}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// PiSays is Pi, a line, and the line SPOKEN: once, when the reader has
// actually scrolled to it and the page has stopped moving, so a voice never
// arrives from a part of the page nobody has reached. The line on screen and
// the line in the ear are the same line.
//
// A Coach rendered with `showBubble={false} autoSpeak={false}` is a picture
// of Pi with the sound switch off, which is what the room and the skills
// page carried before this existed. A speaker button sits beside the line:
// clicking replays it, and right-clicking turns the voice preference off,
// which silences Pi everywhere at once, because a voice that cannot be
// turned off is not a feature.
const VOICE_EVT = "delta-voice-change"

export function isVoiceOn() { return voiceOn() }
export function setVoiceOn(v) {
  writeVoicePref(v)
  if (!v) stopSpeaking()
  try { window.dispatchEvent(new Event(VOICE_EVT)) } catch {}
}
// ── how wide the screen is, asked once and kept current ──────────────────
// PiSays lays Pi out beside his line, which is right on a laptop and wrong
// on a phone: a 48px portrait and a 44px speaker either side of a column
// 358px wide leave the sentence 248 of them, and the practice opener
// arrived as nine lines of a narrow gutter before the first question was
// anywhere near the screen. Under 600px the portrait and the speaker go up
// onto a label row of their own and the words get the whole width.
function usePiNarrow(px = 600) {
  const [narrow, setNarrow] = useState(() => {
    try { return window.matchMedia(`(max-width:${px}px)`).matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia(`(max-width:${px}px)`) } catch { return }
    const on = e => setNarrow(e.matches)
    setNarrow(mq.matches)
    try { mq.addEventListener("change", on) } catch { mq.addListener(on) }
    return () => { try { mq.removeEventListener("change", on) } catch { mq.removeListener(on) } }
  }, [px])
  return narrow
}

export function useVoiceOn() {
  const [on, setOn] = useState(isVoiceOn)
  useEffect(() => {
    const f = () => setOn(isVoiceOn())
    window.addEventListener(VOICE_EVT, f)
    return () => window.removeEventListener(VOICE_EVT, f)
  }, [])
  return on
}


// ── PI'S OWN MARK, NOT A SETTING IN THE CHROME ──────────────────────────
//
// There WAS a plain mute button up in the chapter's header, beside Learn
// and Practice, and it was the wrong thing twice over. It read as a product
// setting, sitting among the chapter's own controls and inviting the reader
// to switch Pi off before he had said anything worth keeping, and a chapter
// with Pi switched off is a book. Simone: "se lo zittisci diventa un libro".
//
// What a page that speaks on its own DOES owe the reader is a way to stop
// the sound it started, which is why this is not simply gone. So the mark
// belongs to Pi rather than to the chapter, and it is only there when it
// has something to do:
//
//   while he is speaking   a click stops THIS line, which is the mechanism
//                          the reader needs and the one they usually want
//   held, or right-clicked the voice goes off everywhere, the way it always
//                          has from the speaker beside a line
//   when the voice is off  the mark stays, crossed through, because getting
//                          him back has to be one tap and not a hunt
//
// Nothing advertises silence; nothing traps the reader in it either.
export function useSpeaking() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let live = true
    const t = setInterval(() => { if (live) setOn(isSpeaking()) }, 250)
    return () => { live = false; clearInterval(t) }
  }, [])
  return on
}

// ── NOTHING GOES QUIET BY ACCIDENT ──────────────────────────────────────
// The mute used to hang off a long press, which on a phone is what a tap
// becomes when a finger hesitates, and off a right-click, which a trackpad
// fires by itself often enough. Simone: "uno puo rischiare di zittirlo per
// sbaglio". A reader whose finger lingered would lose Pi for the rest of
// the sitting without ever learning what they had pressed.
//
// So no gesture mutes. Pressing the mark stops the line that is playing,
// which is what the reader almost always wants, and only then does this
// appear beside it, for a few seconds, saying in words what it does. Two
// deliberate presses, the second one labelled. There is no way to arrive
// at silence without having read the word for it.
export function QuietOffer({ dark, onQuiet }) {
  const ink = dark ? "#e8e0d4" : "#1a1814"
  const line = dark ? "#4a4038" : "#d8cfc0"
  return (
    <button
      onClick={e => { e.stopPropagation(); onQuiet() }}
      aria-label={tr("Quiet Pi for the rest of this sitting", "Silenzia Pi per questa sessione")}
      style={{ background: dark ? "#221d17" : "#fffdf8", border: `1px solid ${line}`,
        borderRadius: 999, cursor: "pointer", color: ink, flexShrink: 0,
        fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, 0.7rem)", fontWeight: 700,
        letterSpacing: "0.08em", textTransform: "uppercase",
        // A thumb tall, like every other control in a chapter: this one is
        // pressed in the middle of reading, often on a phone.
        padding: "0 0.7rem", minHeight: 44, whiteSpace: "nowrap" }}>
      {tr("Quiet for now", "Silenzio per ora")}
    </button>
  )
}

// ── PI'S OWN MARK, NOT A SETTING IN THE CHROME ──────────────────────────
//
// There WAS a plain mute button up in the chapter's header, beside Learn
// and Practice, and it was the wrong thing twice over. It read as a product
// setting, sitting among the chapter's own controls and inviting the reader
// to switch Pi off before he had said anything worth keeping, and a chapter
// with Pi switched off is a book. Simone: "se lo zittisci diventa un libro".
//
// What a page that speaks on its own DOES owe the reader is a way to stop
// the sound it started, which is why this is not simply gone. The mark
// belongs to Pi rather than to the chapter, and it is only there when it
// has something to do:
//
//   while he is speaking   a press stops THIS line, and offers the quiet
//                          switch beside it for a few seconds
//   when the voice is off  the mark stays, crossed through, because getting
//                          him back has to be one tap and not a hunt
//
// Nothing advertises silence; nothing arrives at it by accident either.
export function VoiceMark({ dark = false, col, size = 18, style }) {
  const on = useVoiceOn()
  const speaking = useSpeaking()
  const [offer, setOffer] = useState(false)
  const offerTimer = useRef(null)
  useEffect(() => () => clearTimeout(offerTimer.current), [])
  // The offer belongs to the press that stopped a line, not to the page. It
  // goes when it is used, when the voice comes back, and on its own after a
  // few seconds, so it never becomes another standing button.
  useEffect(() => { if (!on) setOffer(false) }, [on])
  // A line can sit in the queue with the engine refusing to play it until
  // the reader touches the page, and `isSpeaking` is true for the whole of
  // that wait. A mark offering to stop a sound nobody has heard is the
  // permanent button all over again, so it waits for a real gesture too.
  if (on && !offer && (!speaking || !_userGestured)) return null
  const c = col || (dark ? "#e8e0d4" : "#1a1814")
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem",
                   ...(style || {}) }}>
      <button
        onClick={() => {
          if (on) {
            stopSpeaking()
            setOffer(true)
            clearTimeout(offerTimer.current)
            offerTimer.current = setTimeout(() => setOffer(false), 6000)
            return
          }
          setVoiceOn(true)
          try { sfxTap() } catch {} 
        }}
        title={on ? tr("Stop this line.", "Ferma questa frase.") : tr("Pi is muted. Click to let him speak.", "Pi è muto. Clicca per farlo parlare.")}
        aria-label={on ? tr("Stop this line", "Ferma questa frase") : tr("Let Pi speak", "Fai parlare Pi")}
        style={{ background: "none", border: "none", cursor: "pointer",
          width: 44, height: 44, padding: 0, lineHeight: 0, borderRadius: 999,
          flexShrink: 0, opacity: on ? 0.75 : 0.4, transition: "opacity 0.2s",
          display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
        <SpeakerGlyph size={size} state={on ? "speaking" : "muted"} col={c}/>
      </button>
      {/* THE VOICE IS NOT A CHOICE ANY MORE. "His voice" stood beside the
          offer to stop, and opened a list of every English voice the device
          had. Simone has chosen Pi's voice, George, and every fixed line is
          recorded in it; he asked for the choice to go. What stays is the
          offer to stop, which is not a choice of voice but a reader who
          cannot have sound right now. */}
      {on && offer && (
        <QuietOffer dark={dark} onQuiet={() => { setOffer(false); setVoiceOn(false) }}/>
      )}
    </span>
  )
}

// ── THE VOICE SWITCH, ALWAYS THERE AND SAYING WHAT IT IS ─────────────────
//
// Decided 7 Dec 2026, after a reader on Reddit said Pi's voice annoyed him
// and he could not find how to turn it off. The two-step mark above (press
// the speaker while he talks, then "Quiet for now" within six seconds) kept
// anyone from silencing Pi by accident, and it also kept most people from
// silencing him on purpose. Simone chose a switch that is always visible
// and labelled in words, so it is never pressed by a hesitating finger and
// never has to be hunted for.
//
// The silence still lasts the sitting (SILENCE_LASTS in voicePref.js):
// close the tab, come back tomorrow, and Pi speaks again. Turning the
// voice off stops whatever line is playing.
export function VoiceSwitch({ dark = false, col, compact = false, style }) {
  const on = useVoiceOn()
  const speaking = useSpeaking()
  // Under 360px the chapter header has room beside Learn and Practice for
  // a thumb-sized glyph and not for the words, and the words on a line of
  // their own pushed the whole chapter down. So there the switch is the
  // glyph alone, crossed through when off; the label stays in aria-label.
  const tiny = usePiNarrow(359)
  const c = col || (dark ? "#e8e0d4" : "#1a1814")
  const line = dark ? "#4a4038" : "#d8cfc0"
  return (
    <button type="button"
      onClick={e => {
        e.stopPropagation()
        if (on) { setVoiceOn(false); return }
        setVoiceOn(true)
        try { sfxTap() } catch {}
      }}
      aria-pressed={on}
      aria-label={on ? tr("Pi's voice is on. Turn it off", "La voce di Pi è attiva. Disattivala")
                     : tr("Pi's voice is off. Turn it on", "La voce di Pi è disattivata. Attivala")}
      title={on ? tr("Turn Pi's voice off", "Disattiva la voce di Pi") : tr("Turn Pi's voice on", "Attiva la voce di Pi")}
      style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", flexShrink: 0,
        background: dark ? "#221d17" : "#fffdf8", border: `1px solid ${line}`, borderRadius: 999,
        cursor: "pointer", color: c, opacity: on ? 0.9 : 0.7,
        fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.7rem)", fontWeight: 700,
        letterSpacing: "0.08em", textTransform: "uppercase", whiteSpace: "nowrap",
        // A thumb tall, like every other control in a chapter.
        padding: tiny ? 0 : compact ? "0 0.55rem" : "0 0.75rem", minHeight: 44, minWidth: 44,
        justifyContent: "center", ...(style || {}) }}>
      <SpeakerGlyph size={16} state={!on ? "muted" : speaking ? "speaking" : "idle"} col={c}/>
      {!tiny && (on ? tr("Voice on", "Voce sì") : tr("Voice off", "Voce no"))}
    </button>
  )
}

// ── ONE LINE, OUT LOUD, IF THE READER WANTS IT ──────────────────────────
// The slide bar is written and not spoken (see GUIDE_SPEAKS in
// CoachCompanion). This is the way back in for anyone who would rather
// hear it: a speaker beside the line, no bigger than the eyebrow it sits
// in. It is there only while the voice is on, because an unmuted-looking
// speaker that does nothing is worse than no speaker at all.
export function SpeakThis({ text, mood = "idle", dark = false, col, size = 16, style }) {
  const on = useVoiceOn()
  const speaking = useSpeaking()
  const heard = useHeardOnce()
  const blocked = useAudioBlocked()
  if (!on || !text) return null
  const c = col || (dark ? "#e8e0d4" : "#1a1814")
  // UNTIL HE HAS BEEN HEARD, THE BUTTON SAYS WHAT IT IS. A labelled pill
  // that breathes, in the line's own colour; once a line has made a sound
  // anywhere on the page it settles back into the small speaker.
  if ((!heard || blocked) && !speaking) {
    return (
      <motion.button type="button"
        onClick={e => { e.stopPropagation(); piSpeak(String(text), mood, null, true).catch(() => {}) }}
        aria-label={tr("Hear Pi say this line", "Senti Pi dire questa frase")}
        animate={{ boxShadow: [`0 0 0 0 ${c}40`, `0 0 0 6px ${c}00`] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
        style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", flexShrink: 0,
          minHeight: 32, padding: "0 0.7rem 0 0.55rem", borderRadius: 999, cursor: "pointer",
          background: `${c}14`, border: `1.5px solid ${c}66`, color: c,
          fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.78rem)", fontWeight: 800,
          letterSpacing: "0.06em", lineHeight: 1, whiteSpace: "nowrap", verticalAlign: "middle",
          ...(style || {}), margin: 0, width: "auto", height: "auto" }}>
        <SpeakerGlyph size={15} state="idle" col={c}/>
        {tr("Hear Pi", "Senti Pi")}
      </motion.button>
    )
  }
  return (
    <button
      onClick={e => {
        e.stopPropagation()
        if (speaking) { stopSpeaking(); return }
        piSpeak(String(text), mood, null, true).catch(() => {})
      }}
      title={speaking ? tr("Stop", "Ferma") : tr("Hear this line", "Ascolta questa frase")}
      aria-label={speaking ? tr("Stop this line", "Ferma questa frase") : tr("Hear this line", "Ascolta questa frase")}
      // 34x34 WAS UNDER THE 44px FLOOR, on every slide of every chapter:
      // this speaker sits in the bar line that each slide opens with, so
      // the probe reported the same miss 196 times. The glyph keeps its
      // size; the box around it grows to 44 and the negative margin grows
      // with it, so the bar it sits in is laid out exactly as before (the
      // painted footprint stays 22 x 18) and the finger gets the full
      // target. Same fix the bubble's own speaker already had.
      style={{ background: "none", border: "none", cursor: "pointer",
        width: 44, height: 44, margin: "-13px -11px", padding: 0, lineHeight: 0,
        borderRadius: 999, flexShrink: 0, opacity: speaking ? 1 : 0.55,
        transition: "opacity 0.2s",
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        ...(style || {}) }}>
      <SpeakerGlyph size={size} state={speaking ? "speaking" : "idle"} col={c}/>
    </button>
  )
}

// ── SpeakerGlyph ─────────────────────────────────────────────────────────────
// The control is drawn, not typed. An emoji speaker with block characters
// for the speaking state turns into two black rectangles the moment speech
// starts, which on most machines is exactly what a missing glyph looks like,
// and emoji render at whatever size and weight the font chooses, so the
// control also changes shape between its states.
//
// It is an SVG in three states, at whatever size it is given: a cone with
// two arcs when idle, a cone with a live equaliser while Pi is speaking, and
// a cone with a cross when Pi is muted. Nothing here depends on a font.
function SpeakerGlyph({ state, col, size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
      style={{ display: "block", overflow: "visible" }}>
      <path d="M3.6 9.4h3.1L11.4 5.4a0.6 0.6 0 0 1 1 0.46v12.3a0.6 0.6 0 0 1-1 0.46L6.7 14.6H3.6a0.9 0.9 0 0 1-0.9-0.9v-3.4a0.9 0.9 0 0 1 0.9-0.9z"
        fill={col}/>
      {state === "muted" ? (
        <g stroke={col} strokeWidth="2" strokeLinecap="round">
          <path d="M15.8 9.6l5 4.8"/><path d="M20.8 9.6l-5 4.8"/>
        </g>
      ) : state === "speaking" ? (
        <g>
          {[0, 1, 2].map(i => (
            <motion.rect key={i} x={15.1 + i * 3.1} width="2" rx="1" fill={col}
              initial={{ height: 5, y: 9.5 }}
              animate={{ height: [5, 12, 7, 14, 5], y: [9.5, 6, 8.5, 5, 9.5] }}
              transition={{ duration: 0.95, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}/>
          ))}
        </g>
      ) : (
        <g stroke={col} strokeWidth="1.9" strokeLinecap="round" fill="none">
          <path d="M15.6 9.3a3.9 3.9 0 0 1 0 5.4"/>
          <path d="M18.4 6.9a7.6 7.6 0 0 1 0 10.2"/>
        </g>
      )}
    </svg>
  )
}

// `autoSpeak`. Pi takes the channel on a first-come basis: a line that
// arrives while another is playing is dropped, not queued. A standing line
// at the top of a page (a thesis, a heading, anything that is always the
// same) would otherwise speak itself on every visit and swallow the line
// underneath it, which is the one actually written for this reader today.
// Turning this off keeps the speaker button, so the line can still be asked
// for, and gives up the automatic turn.
// `then` IS A SECOND SENTENCE, NOT A LONGER ONE.
// A caller that wanted Pi to say two lines used to hand him one string with
// the two joined by a space, which reads the same out loud and is a
// different thing entirely to the recorded channel: the file name is
// derived from the words, so "A B" has no recording even when A and B both
// have one. Measured on the practice opener, which is exactly that shape:
// the one line a reader hears first in a session was the one line that
// always fell through to the browser engine.
// So the two sentences travel as two. Each is spoken, and looked up, on its
// own, the queue plays them in order with its usual gap, and both can be
// recordings. It is also the truer reading: they are two sentences.
export function PiSays({ text, then = null, mood = "thinking", dark = false, size = 48,
  children, speakNow = false, id, mark = false, markCol, autoSpeak = true,
  glyph = true, bubble = false }) {
  const on = useVoiceOn()
  const narrow = usePiNarrow()
  const heardOnce = useHeardOnce()
  const blockedNow = useAudioBlocked()
  const ref = useRef(null)
  const said = useRef(null)
  const [busy, setBusy] = useState(false)
  // THE SPEAKER DOES NOT MUTE, AND NO GESTURE ON IT DOES EITHER.
  //
  // It used to: a right-click turned the voice off everywhere, and for one
  // round a long press did the same, so that a phone could reach it. Both
  // are gestures a reader makes by accident, and the cost of the accident
  // was losing Pi without knowing what had been pressed. Stopping a line
  // offers the quiet switch in words instead, exactly as the mark in a
  // chapter header does. See QuietOffer.
  const [offer, setOffer] = useState(false)
  const offerTimer = useRef(null)
  useEffect(() => () => clearTimeout(offerTimer.current), [])
  useEffect(() => { if (!on) setOffer(false) }, [on])

  const say = (force) => {
    const parts = [text, then]
      // An Italian line is left as written here: the drain gives it the
      // Italian reading, and the English pass would turn "x²" into "x squared".
      .map(x => typeof x !== "string" ? "" : isItalianLine(x) ? x : speakable(x))
      .filter(Boolean)
    const t = parts[0]
    if (!t) return
    // A page can hold several of these: one per belief card on the skills
    // page, one per question on a module slide. Scrolling briskly past four
    // of them would queue four lines and deliver a monologue about things
    // the reader has already gone past, so a line that arrives while Pi is
    // still talking is discarded at the source rather than queued: it was
    // triggered by scrolling, not by reading. Pressing the speaker passes
    // force, which interrupts and plays, because that is a person asking.
    if (!force && isSpeaking()) return false
    setBusy(true)
    // Only the LAST part clears the busy flag, and only the FIRST may
    // interrupt: a priority call empties the queue, so passing force on the
    // second part would throw away the first one a moment after queueing it.
    parts.forEach((part, i) => {
      const last = i === parts.length - 1
      piSpeak(part, mood, last ? () => setBusy(false) : undefined, !!force && i === 0, null)
        .catch(() => setBusy(false))
    })
    return true
  }

  // The same gate the modules use, for the same reason: a line spoken while
  // the reader is still four screens above it is a line nobody hears.
  useEffect(() => {
    if (!on || !text || !autoSpeak) return
    const key = `${id || ""}|${text}|${then || ""}`
    if (said.current === key) return
    const el = ref.current
    if (!el) return
    if (speakNow) { said.current = key; say(true); return }
    if (typeof IntersectionObserver === "undefined") { said.current = key; say(false); return }
    let live = true, timer = null, lastY = null, steady = 0
    const stop = () => { if (timer != null) { clearInterval(timer); timer = null } lastY = null; steady = 0 }
    const start = () => {
      if (timer != null || !live) return
      timer = setInterval(() => {
        if (!live) return
        const y = window.scrollY || 0
        const r = el.getBoundingClientRect()
        const vh = window.innerHeight || 800
        const onScreen = r.height > 0 && r.top < vh * 0.9 && r.bottom > vh * 0.1
        if (onScreen && lastY !== null && Math.abs(y - lastY) < 2) steady++
        else steady = 0
        lastY = y
        // The check belongs here, at fire time, and not at schedule time:
        // only a line that actually got the channel counts as said, and one
        // dropped because Pi was mid-sentence leaves the gate armed, so it
        // still gets its turn if the reader is sitting on it
        if (steady >= 3) {
          if (say(false)) { stop(); io.disconnect(); said.current = key }
          else steady = 0
        }
      }, 150)
    }
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) start(); else stop()
    }, { threshold: 0.4 })
    io.observe(el)
    return () => { live = false; stop(); io.disconnect() }
  }, [text, then, on, speakNow, id, autoSpeak])

  const ink = dark ? "#e8e0d4" : "#1a1814"
  const dim = dark ? "#9e9080" : "#4a4540"
  const mc = markCol || (dark ? "#d4703a" : "#c8602a")
  // The switch: a click replays the line, or turns the voice back on when
  // it is off, and a right-click toggles the voice preference.
  const speakerIcon = (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
    <button
      onClick={() => { if (on) {
                         if (busy) {
                           stopSpeaking()
                           setOffer(true)
                           clearTimeout(offerTimer.current)
                           offerTimer.current = setTimeout(() => setOffer(false), 6000)
                         } else say(true)
                       } else { setVoiceOn(true); setTimeout(() => say(true), 40) } }}
      title={on ? (busy ? tr("Stop this line.", "Ferma questa frase.") : tr("Play this line again.", "Riascolta questa frase."))
                : tr("Pi is muted. Click to let him speak.", "Pi è muto. Clicca per farlo parlare.")}
      aria-label={on ? (busy ? tr("Stop this line", "Ferma questa frase") : tr("Play this line again", "Riascolta questa frase")) : tr("Unmute Pi", "Riattiva la voce di Pi")}
      // A 19px glyph with 3px of padding is a 25px target, and the floor is
      // 44. The glyph stays the size it was; the box around it grows, and a
      // negative margin keeps every header this sits in the height it
      // already had. Same treatment as the mute and dismiss controls on the
      // home page's bubble.
      style={{ background: "none", border: "none", cursor: "pointer",
        width: 44, height: 44, margin: mark ? "-12px -11px" : "-11px -10px",
        padding: 0, lineHeight: 0, borderRadius: 999,
        opacity: on ? (busy ? 1 : 0.55) : 0.35, flexShrink: 0,
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        transition: "opacity 0.2s" }}>
      <SpeakerGlyph size={mark ? 17 : 19} state={!on ? "muted" : busy ? "speaking" : "idle"}
        col={busy ? mc : dim}/>
    </button>
    {on && offer && (
      <QuietOffer dark={dark} onQuiet={() => { setOffer(false); setVoiceOn(false) }}/>
    )}
    </span>
  )
  // Until a line has been heard on this page, the speaker is a labelled
  // pill (see SpeakThis): a small grey icon is not something a reader on a
  // phone knows to press.
  const mcPill = mc
  const speaker = (on && (!heardOnce || blockedNow) && !busy) ? (
    <motion.button type="button" onClick={() => say(true)} aria-label={tr("Hear Pi say this line", "Senti Pi dire questa frase")}
      animate={{ boxShadow: [`0 0 0 0 ${mcPill}40`, `0 0 0 6px ${mcPill}00`] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
      style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", flexShrink: 0,
        minHeight: 32, padding: "0 0.7rem 0 0.55rem", borderRadius: 999, cursor: "pointer",
        background: `${mcPill}14`, border: `1.5px solid ${mcPill}66`, color: mcPill,
        fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.78rem)", fontWeight: 800,
        letterSpacing: "0.06em", lineHeight: 1, whiteSpace: "nowrap" }}>
      <SpeakerGlyph size={15} state="idle" col={mcPill}/>
      {tr("Hear Pi", "Senti Pi")}
    </motion.button>
  ) : speakerIcon

  // The mark mode. A full portrait of Pi inside a question card is a third
  // Pi on a screen that already has one in the hand-over bubble above and
  // one in the overlay below, so a card gets the pi glyph and the line
  // instead of an avatar. Same voice, same speaker button, one glyph in
  // place of a portrait.
  // `glyph={false}` keeps the voice and drops the badge, for the one place
  // where the line should not arrive as a quoted remark. Pi still reads it,
  // and the speaker is still there to replay it; what goes is the little
  // portrait that turns a sentence into somebody saying a sentence.
  //
  // Without the badge the row has one thing in it, and a flex row of one
  // thing leaves the speaker stranded at the far right of a ragged
  // paragraph, pointing at nothing. It goes inline instead, directly after
  // the last full stop, where a replay control reads as belonging to the
  // passage it replays.
  if (mark && !glyph) {
    return (
      <div ref={ref} style={{ color: ink, minWidth: 0 }}>
        {children}
        <span style={{ display: "inline-flex", verticalAlign: "-0.2em",
          marginLeft: "0.45rem" }}>{speaker}</span>
      </div>
    )
  }

  if (mark) {
    return (
      <div ref={ref} style={{ display: "flex", alignItems: "flex-start",
        gap: glyph ? "0.6rem" : "0.9rem", minWidth: 0 }}>
        {glyph && <span aria-hidden="true" style={{ flexShrink: 0, width: 24, height: 24,
          borderRadius: 8, display: "grid", placeItems: "center",
          fontFamily: "'DM Mono',monospace", fontSize: "0.98rem", fontWeight: 800,
          color: mc, background: dark ? `${mc}22` : `${mc}14`,
          border: `1px solid ${mc}44`, marginTop: "0.05rem" }}>
          {"\u03c0"}
        </span>}
        <div style={{ color: ink, minWidth: 0, flex: 1 }}>{children}</div>
        {speaker}
      </div>
    )
  }

  // ── THE PHONE: PI ON A LABEL ROW, THE WORDS UNDERNEATH ───────────────
  // Same furniture, stacked. Measured on the practice opener at 390px: the
  // line went from a 248px column to the full 358, which is nine lines down
  // to six, and the first question up onto the screen the reader lands on.
  // The small portrait is still a portrait and not a glyph, because this is
  // the same Pi who is about to talk, and the speaker keeps its 44px target
  // at the end of the row where a reader's thumb can find it.
  // ── THE BUBBLE: PI SPEAKING, THE SAME WAY EVERYWHERE ─────────────────
  // The three questions settled how Pi talks to a reader: his figure on a
  // small stage of its own and the line in a bubble that points at him,
  // with his name and the speaker on the bubble's top row. Simone: we have
  // found the line, now carry it everywhere. `bubble` is that shape, for
  // every place a whole line of his stands on its own (the opener of a
  // practice run, a hint), so a reader meets one Pi and not four.
  if (bubble) {
    const paper = dark ? "#1a1714" : "#ffffff"
    // On a phone the bubble takes the width and Pi sits on its top row,
    // the same as the questions screen: beside a stage of his own the line
    // had too narrow a measure to read as speech.
    if (narrow) return (
      <div ref={ref} style={{ position: "relative", minWidth: 0,
        background: `linear-gradient(135deg, ${mc}17 0%, ${mc}07 55%, ${mc}00 100%), ${paper}`,
        border: `1px solid ${mc}36`, borderRadius: 18, padding: "0.7rem 0.95rem 0.85rem",
        boxShadow: `0 8px 22px ${mc}12` }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.35rem" }}>
          <span aria-hidden="true" style={{ width: 36, height: 42, borderRadius: 11, flexShrink: 0,
            display: "grid", placeItems: "end center", paddingBottom: 2, boxSizing: "border-box",
            background: `radial-gradient(circle at 50% 30%, ${mc}2b, ${mc}0d 72%)`,
            border: `1px solid ${mc}38` }}>
            <Coach mood={busy ? "challenge" : mood} size={17} showBubble={false}
              autoSpeak={false} dark={dark} />
          </span>
          <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.8rem)",
            letterSpacing: "0.17em", textTransform: "uppercase", color: mc,
            fontWeight: 800 }}>Pi</span>
          <span style={{ marginLeft: "auto" }}>{speaker}</span>
        </div>
        <div style={{ color: ink, minWidth: 0 }}>{children}</div>
      </div>
    )
    return (
      <div ref={ref} style={{ display: "flex", gap: narrow ? "0.7rem" : "1rem",
        alignItems: "flex-start", minWidth: 0 }}>
        <span aria-hidden="true" style={{ flexShrink: 0, width: narrow ? 48 : 60,
          height: narrow ? 56 : 70, borderRadius: 17, display: "grid",
          placeItems: "end center", paddingBottom: 4, boxSizing: "border-box",
          background: `radial-gradient(circle at 50% 30%, ${mc}2b, ${mc}0d 72%)`,
          border: `1.5px solid ${mc}38`, boxShadow: `0 6px 16px ${mc}1c` }}>
          <Coach mood={busy ? "challenge" : mood} size={narrow ? 28 : 36}
            showBubble={false} autoSpeak={false} dark={dark} />
        </span>
        <div style={{ position: "relative", flex: 1, minWidth: 0, marginTop: 6,
          background: `linear-gradient(135deg, ${mc}17 0%, ${mc}07 55%, ${mc}00 100%), ${paper}`,
          border: `1px solid ${mc}36`, borderRadius: "6px 20px 20px 20px",
          padding: narrow ? "0.75rem 0.95rem 0.9rem" : "0.95rem 1.25rem 1.1rem",
          boxShadow: `0 8px 22px ${mc}12` }}>
          <span aria-hidden="true" style={{ position: "absolute", left: -7, top: 16,
            width: 12, height: 12, background: `linear-gradient(${mc}17, ${mc}17), ${paper}`,
            borderLeft: `1px solid ${mc}36`, borderBottom: `1px solid ${mc}36`,
            transform: "rotate(45deg)" }}/>
          <div style={{ display: "flex", alignItems: "center", marginBottom: "0.35rem" }}>
            <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.8rem)",
              letterSpacing: "0.17em", textTransform: "uppercase", color: mc,
              fontWeight: 800 }}>Pi</span>
            <span style={{ marginLeft: "auto" }}>{speaker}</span>
          </div>
          <div style={{ color: ink, minWidth: 0 }}>{children}</div>
        </div>
      </div>
    )
  }

  if (narrow) {
    return (
      <div ref={ref} style={{ display: "flex", flexDirection: "column",
        gap: "0.5rem", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Coach mood={busy ? "challenge" : mood} size={22} showBubble={false}
            autoSpeak={false} dark={dark} />
          <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.72rem)",
            letterSpacing: "0.14em", textTransform: "uppercase", color: dim,
            fontWeight: 700 }}>Pi</span>
          <span style={{ marginLeft: "auto" }}>{speaker}</span>
        </div>
        <div style={{ color: ink, minWidth: 0 }}>{children}</div>
      </div>
    )
  }

  return (
    <div ref={ref} style={{ display: "flex", alignItems: "flex-start", gap: "1.1rem",
      minWidth: 0 }}>
      {/* The sprite draws its thought dots outside its own box, so with a
          plain flex gap the first word of the line lands under them. The
          sprite gets a column of its own width and the text starts clear
          of it. */}
      <div style={{ flexShrink: 0, width: size, display: "flex",
        justifyContent: "center" }}>
        <Coach mood={busy ? "challenge" : mood} size={size} showBubble={false}
          autoSpeak={false} dark={dark} />
      </div>
      <div style={{ color: ink, minWidth: 0, flex: 1 }}>{children}</div>
      {speaker}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// The read of the question. `coachTip` is Pi's read of the question the
// reader is looking at: the law that applies, the trap, what to look at
// first. There are 185 of them across the modules, written one per question
// and passed three components deep. They are rendered here, in one place,
// so the render cannot go missing from the question-card components again.
// Since it is Pi talking, the line is spoken as well as shown.
// `answered` retires the read. The line is advice for before the pick is
// made; once it has been made, the reaction and the explanation below are
// what the reader is reading, and leaving the read in the card above them
// puts two Pi utterances on one screen for no gain.
export function CoachRead({ tip, dark = false, col, id, answered = false, delay = 0 }) {
  if (!tip) return null
  const line = typeof tip === "string" ? tip : null
  const c = col || (dark ? "#d4703a" : "#c8602a")
  // ONCE ANSWERED IT SETTLES, IT DOES NOT LEAVE.
  //
  // This used to return null the moment a pick was made, for a good
  // reason: two of Pi's bubbles on one screen, this one and the reaction
  // below, is one voice too many. But deleting the text is the wrong way
  // to have one voice. Pi's read of the question is the sentence that told
  // the reader what to look at, and the explanation underneath argues
  // against it or confirms it; taking it off the page mid-argument leaves
  // the reader holding one half of a conversation. Measured across the
  // chapters: Sequences dropped twelve such lines, three times what
  // Combinatorics drops.
  //
  // So the sprite and the bubble retire and the words stay, demoted to a
  // quiet indented note in the question's own colour. One voice on screen,
  // nothing lost from the page.
  if (answered) {
    return (
      <div style={{ marginTop: "0.9rem", paddingLeft: "0.85rem",
        borderLeft: `3px solid ${c}55`, minWidth: 0 }}>
        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.86rem)",
          fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase",
          color: dark ? "#9e9080" : "#4a4540", marginBottom: "0.25rem", opacity: 0.85 }}>
          {tr("what you were told to look at", "che cosa ti era stato detto di guardare")}
        </div>
        <div style={{ fontSize: "1.18rem", lineHeight: 1.65,
          color: dark ? "#9e9080" : "#4a4540" }}>{line || tip}</div>
      </div>
    )
  }
  // Pi is a character, and a character that speaks ought to be in the room
  // when it does. A mark beside a block of text is a citation; it tells the
  // reader WHO without showing them anyone, so the line reads as a note
  // printed on the card rather than as somebody saying something. Every
  // other place Pi talks, the sprite is there with its bubble, and a reader
  // who meets the bubble after the answer and a bare paragraph before it has
  // no reason to think the two are the same voice.
  //
  // So this is the sprite and the bubble, the same pair as everywhere else,
  // sized down to live inside the question card rather than beside the page.
  // It retires the moment the pick is made (see `answered`), which is what
  // keeps it from sharing a screen with the reaction bubble below.
  return (
    <div style={{ marginTop: "1rem", minWidth: 0 }}>
      <Coach mood="thinking" message={line || tip} size={36} showBubble autoSpeak
        speakOnVisible bubbleChip={"\u03c0"} bubbleLabel={null}
        bubbleWidth={820} bubbleMin={0} bubbleAccent={c} rowGap="1.35rem" dark={dark}/>
    </div>
  )
}
