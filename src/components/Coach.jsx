import { useState, useEffect, useRef, useId } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { carryOver } from "./kausStorage"

// ─────────────────────────────────────────────────────────────────────────────
// KOKORO TTS: a neural voice that runs entirely in the browser inside a
// Web Worker, with no API key, no server and no character limit. The model
// is large, roughly 82MB, so the worker is only started when something
// actually speaks; the browser caches the download after the first load.
//
// The worker script is loaded from `/KokoroWorker.js` in `public/`. If it is
// missing, fails to start, or never posts back `ready`, `_workerReady` stays
// false and every line falls through to the browser SpeechSynthesis path, so
// the voice keeps working without the model. The fallback is the reason the
// synth call is wrapped in a timeout rather than awaited indefinitely.
// ─────────────────────────────────────────────────────────────────────────────

// Playback speed per mood (controls pacing and energy)
const MOOD_SPEED = {
  correct:   1.10,  // sharp and energetic
  wrong:     0.84,  // deliberate, gives time to absorb
  celebrate: 1.18,  // fast and full
  challenge: 0.78,  // intense and slow
  thinking:  0.80,  // measured
  idle:      0.93,  // warm, unhurried
}

let _worker      = null
let _workerReady = false
let _pendingId   = 0
let _pending     = {}
let _currentSrc  = null
let _audioCtx    = null

let _userGestured = false
if (typeof window !== "undefined") {
  const _markGesture = () => { _userGestured = true }
  window.addEventListener("pointerdown", _markGesture, { once: false, passive: true })
  window.addEventListener("keydown", _markGesture, { once: false, passive: true })
}

function getAudioCtx() {
  if (!_userGestured) return null
  if (!_audioCtx || _audioCtx.state === "closed")
    _audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  return _audioCtx
}

function initWorker() {
  if (_worker) return
  try {
    _worker = new Worker("/KokoroWorker.js", { type: "module" })
    _worker.onmessage = ({ data }) => {
      if (data.type === "ready")  { _workerReady = true; return }
      if (data.type === "audio" && _pending[data.id]) {
        _pending[data.id].resolve({ audio: data.audio, sampleRate: data.sampleRate })
        delete _pending[data.id]
      }
      if (data.type === "error" && _pending[data.id]) {
        _pending[data.id].reject(new Error(data.message))
        delete _pending[data.id]
      }
    }
    _worker.onerror = e => console.warn("Kokoro worker error:", e?.message ?? "(no details)")
  } catch (e) {
    console.warn("Kokoro worker unavailable:", e.message)
  }
}

// Worker is initialised lazily on first piSpeak call, not at page load

async function synthesise(text) {
  if (!_worker) initWorker()
  if (!_worker) throw new Error("no worker")
  return new Promise((resolve, reject) => {
    const id = ++_pendingId
    _pending[id] = { resolve, reject }
    _worker.postMessage({ id, text, voice: "am_adam" })
    // The neural path gives up after 3s instead of waiting out a long
    // timeout. A worker that hangs produces dead air, and by the time a
    // slow one resolves the reader has moved on, which is indistinguishable
    // from a coach that never speaks. Failing fast drops through to the Web
    // Speech fallback while the line can still be heard.
    setTimeout(() => {
      if (_pending[id]) {
        delete _pending[id]
        console.warn("[Coach] Kokoro synth timed out, falling back to Web Speech")
        reject(new Error("timeout"))
      }
    }, 3000)
  })
}

async function playFloat32(float32, sampleRate, speed) {
  const ctx = getAudioCtx()
  if (!ctx) return
  if (ctx.state === "suspended") await ctx.resume()
  const buf = ctx.createBuffer(1, float32.length, sampleRate)
  buf.copyToChannel(float32, 0)
  if (_currentSrc) { try { _currentSrc.stop() } catch {} _currentSrc = null }
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = speed || 1
  src.connect(ctx.destination)
  _currentSrc = src
  return new Promise(resolve => {
    src.onended = () => { _currentSrc = null; resolve() }
    src.start()
  })
}

function getBestVoice(voices) {
  // Microsoft neural voices ship with Edge and are available to every
  // browser on Windows, so they head the list. The order runs from the
  // deepest and warmest male voices down to the generic ones.
  const priority = [
    "Microsoft Ryan Online (Natural) - English (United Kingdom)",
    "Microsoft Guy Online (Natural) - English (United States)",
    "Microsoft Ryan - English (United Kingdom)",
    "Microsoft Guy - English (United States)",
    "Microsoft George - English (United Kingdom)",
    "Microsoft David - English (United States)",
    "Microsoft Mark - English (United States)",
    "Daniel",              // macOS neural male
    "Alex",                // macOS male
    "Google UK English Male",
  ]
  for (const name of priority) {
    const v = voices.find(v => v.name === name)
    if (v) return v
  }
  // Avoid known female voices as fallback
  const female = ["Samantha","Karen","Moira","Tessa","Fiona","Victoria","Zira",
    "Hazel","Alice","Allison","Susan","Aria","Jenny","Sonia","Libby","Cortana",
    "Google UK English Female","Google US English Female"]
  return voices.find(v =>
    v.lang.startsWith("en") && !female.some(f => v.name.includes(f))
  ) || voices.find(v => v.lang.startsWith("en")) || voices[0]
}

// Every attempt builds a NEW utterance. Chrome can leave an utterance
// object in a state where speaking it again reproduces the same silent
// drop, so the retry in webSpeechFallback calls this a second time rather
// than reusing the object that already failed.
function buildUtterance(text, mood) {
  const utt = new SpeechSynthesisUtterance(text)
  utt.rate   = MOOD_SPEED[mood] || 0.95
  utt.pitch  = mood === "celebrate" ? 1.15 : mood === "wrong" ? 0.88 : 1.0
  utt.volume = 0.92
  const voices = window.speechSynthesis.getVoices()
  if (voices.length) {
    const v = getBestVoice(voices)
    if (v) utt.voice = v
  }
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

function webSpeechFallback(text, mood, onEnd, onStart) {
  if (!window.speechSynthesis) { onEnd?.(); return }
  const synth = window.speechSynthesis
  let finished = false
  let nudge = null
  let retrying = false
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
    utt.onstart = () => {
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
    setTimeout(() => {
      if (started || finished) return
      if (!isRetry) {
        // Stuck: hard reset and try once more with a brand new utterance.
        // Reusing the one that already failed reproduces the stuck state.
        retrying = true
        synth.cancel()
        setTimeout(() => { attempt(true); retrying = false }, 60)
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
  setTimeout(() => attempt(false), 40)
}

// ── Speech queue: prevents messages talking over each other ──────────────────
let _speechQueue = []
let _isSpeaking  = false
let _speechGen   = 0   // bumped by stopSpeaking and by a priority
                        // line, so an in-flight sentence loop notices and
                        // bails instead of continuing to talk over whatever
                        // interrupted it.

// Neither speech engine can be trusted to pause on sentence-final
// punctuation on its own, and running the periods together destroys the
// sense of a line. The neural path therefore splits on sentence boundaries
// here and a real pause is inserted between the pieces; the browser path
// does not split (see `_drainQueue`). The punctuation has to be followed by
// whitespace or the end of the string, so a decimal like "3.5" is not taken
// for a boundary.
function splitSentences(text) {
  if (!text) return []
  const parts = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [text]
  return parts.map(s => s.trim()).filter(Boolean)
}

// Every engine behind `_speakOne` simply DROPS characters it has no phoneme
// for, so a line written with real notation reaches the ear as a mangled
// fragment unless the notation is turned into words first.
//
// This runs on the way to the voice engine ONLY: the on-screen bubble still
// renders the real symbols, so nothing visual changes. Order matters below,
// multi-character forms first, then single symbols, then the digit-level
// subscripts and superscripts, so that a compound such as the inverse
// marker becomes one word rather than two.
const SPEECH_MAP = [
  // multi-character notation first
  [/⁻¹/g, " inverse "],
  [/\bb²\s*[−-]\s*4ac\b/g, " b squared minus four a c "],
  [/≠/g, " is not equal to "],
  [/≈/g, " is approximately "],
  [/≥/g, " is greater than or equal to "],
  [/≤/g, " is less than or equal to "],
  [/⇒/g, " implies "],
  [/→/g, " approaches "],
  [/(?<=[\w)\]])\s*>\s*(?=[\w(\[−+-])/g, " is greater than "],
  [/(?<=[\w)\]])\s*<\s*(?=[\w(\[−+-])/g, " is less than "],
  [/∞/g, " infinity "],
  [/√/g, " the square root of "],
  [/±/g, " plus or minus "],
  [/∑/g, " the sum of "],
  [/∫/g, " the integral of "],
  [/∂/g, " partial "],
  [/∈/g, " in "],
  [/∪/g, " union "],
  [/∩/g, " intersection "],
  [/∅/g, " the empty set "],
  [/∴/g, " therefore "],
  // greek letters the app actually uses
  [/Δ/g, " the discriminant "],
  [/δ/g, " delta "],
  [/π/g, " pi "],
  [/θ/g, " theta "],
  [/α/g, " alpha "], [/β/g, " beta "], [/γ/g, " gamma "],
  [/λ/g, " lambda "], [/μ/g, " mu "], [/σ/g, " sigma "],
  [/φ/g, " phi "], [/ω/g, " omega "], [/ε/g, " epsilon "],
  // superscripts
  [/²/g, " squared "],
  [/³/g, " cubed "],
  [/⁴/g, " to the fourth "],
  [/ⁿ/g, " to the n "],
  [/⁵/g, " to the fifth "], [/⁶/g, " to the sixth "],
  [/⁷/g, " to the seventh "], [/⁸/g, " to the eighth "], [/⁹/g, " to the ninth "],
  // subscripts read as plain numbers, so x₁ becomes "x one"
  [/₀/g, " zero "], [/₁/g, " one "], [/₂/g, " two "], [/₃/g, " three "],
  [/₄/g, " four "], [/₅/g, " five "], [/₆/g, " six "], [/₇/g, " seven "],
  [/₈/g, " eight "], [/₉/g, " nine "], [/ₙ/g, " n "],
  // operators, safe because these characters never appear in plain prose
  [/(?<=[\w)\]])\s*=\s*(?=[\w(\[−+-])/g, " equals "],
  [/(?<=[\w)\]])\s*\+\s*(?=[\w(\[])/g, " plus "],
  [/(?<=[\w)\]])\s*×\s*(?=[\w(\[])/g, " times "],
  [/(?<=[\w)\]])\s*·\s*(?=[\w(\[])/g, " times "],
  [/(?<=[\w)\]])\s*÷\s*(?=[\w(\[])/g, " divided by "],
  [/(?<=[\w)\]])\s*\/\s*(?=[\w(\[])/g, " over "],
  // the real minus sign, only where it is actually arithmetic
  [/−(?=\s*[\w(])/g, " minus "],
  [/(?<=[\w)\]])\s*-\s*(?=\d)/g, " minus "],
  [/°/g, " degrees "],
  [/(?<=\d)\s*%/g, " percent "],
  // an em-dash is a pause when spoken, not a word
  [/\s*—\s*/g, ", "],
]

function speakable(text) {
  if (!text) return ""
  let out = String(text)
  for (const [re, to] of SPEECH_MAP) out = out.replace(re, to)
  // collapse the whitespace all those insertions leave behind, and never let
  // a stray double punctuation mark survive into the voice
  return out.replace(/\s{2,}/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim()
}

// Starting the worker cannot be gated on `_workerReady`. That flag is only
// ever set by the worker's own "ready" message, so a worker that is never
// created can never set it, and the gate deadlocks with the browser fallback
// carrying every line. The kick is unconditional and happens the first time
// anything tries to speak.
function ensureWorkerStarted() {
  if (!_worker) initWorker()
}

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

async function _speakOne(text, mood, speed, onStart) {
  ensureWorkerStarted()
  if (_workerReady) {
    try {
      const { audio, sampleRate } = await synthesise(text)
      onStart?.()
      await playFloat32(audio, sampleRate, speed)
      return
    } catch (e) {
      console.warn("Kokoro failed, using Web Speech:", e.message)
    }
  }
  await new Promise(resolve => webSpeechFallback(text, mood, resolve, onStart))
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
  // The sentence split applies ONLY to the neural path. That engine
  // synthesises a buffer per call and does better on short chunks. The
  // browser's SpeechSynthesis does not: chunking hands a fragile engine a
  // fresh utterance every couple of seconds, and every one of those handoffs
  // is a chance for Chrome to swallow the rest of the line. It already
  // pauses correctly at the punctuation inside a line, so it gets the whole
  // line as ONE utterance and is left alone until it finishes.
  const spoken = speakable(text)
  const sentences = _workerReady ? splitSentences(spoken) : [spoken]
  for (let i = 0; i < sentences.length; i++) {
    if (gen !== _speechGen) { release(); return } // interrupted mid-speech
    await _speakOne(sentences[i], mood, speed, announce)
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
    if (_currentSrc) { try { _currentSrc.stop() } catch {} _currentSrc = null }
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
  if (_currentSrc) { try { _currentSrc.stop() } catch {} _currentSrc = null }
  if (window.speechSynthesis) window.speechSynthesis.cancel()
}

// Trigger voice list load for Web Speech fallback
if (typeof window !== "undefined") {
  setTimeout(() => window.speechSynthesis?.getVoices(), 200)
}

// Chrome and Edge stop firing utterances after the tab has been open a
// while: the engine looks paused forever and speak() calls go nowhere, with
// no error. A periodic pause/resume nudge keeps the queue alive. It is
// harmless when nothing is speaking, and it is what prevents that silent
// failure mid-session.
if (typeof window !== "undefined" && window.speechSynthesis) {
  setInterval(() => {
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause()
      window.speechSynthesis.resume()
    }
  }, 8000)
}

// SOUND STINGS: played before speaking
// ─────────────────────────────────────────────────────────────────────────────
let _ac = null
function ac() {
  if (!_userGestured) return null
  if (!_ac) try { _ac = new (window.AudioContext||window.webkitAudioContext)() } catch { return null }
  if (_ac?.state==="suspended") { _ac.resume().catch(()=>{}) }
  if (!_ac || _ac.state !== "running") return null
  return _ac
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
  if(mood==="correct")  { tone(523,0,.14,.14);tone(659,.09,.14,.15);tone(784,.18,.14,.15);tone(1047,.30,.38,.19) }
  // Soft and curious rather than a harsh buzzer. A wrong answer is a
  // normal step in learning, not a penalty, so the sound does not scold.
  if(mood==="wrong")    { tone(330,0,.16,.09,"sine");tone(294,.14,.22,.08,"sine") }
  if(mood==="celebrate"){ [392,494,523,659,784,1047].forEach((f,i)=>tone(f,i*.10,.30,.16));tone(523,.75,.65,.13);tone(659,.75,.65,.13);tone(784,.75,.65,.13) }
  if(mood==="thinking") { tone(330,0,.08,.07);tone(380,.2,.08,.07) }
  if(mood==="challenge"){ [0,.08,.16].forEach(d=>tone(200,d,.07,.10,"sawtooth")) }
  if(mood==="idle")     { tone(440,0,.09,.06) }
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
  if (mood === "thinking")  exclaim([300, 320], [0.18, 0.20], [0.07, 0.06])               // "Hmm..."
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
export const MESSAGES = {
  welcome: [
    "Hey, look who's back.",
    "Okay. You're here. Let's actually do something with that.",
    "Twice this week already. I noticed.",
    "Alright, let's pick up exactly where you left it.",
    "Nobody made you come back. That's the part that actually matters.",
    "Let's go make today count for something.",
    "Didn't expect you back this soon. Good surprise.",
    "No warm-up speech today. Let's just go.",
    "Was literally just thinking about that last problem you nailed. Perfect timing.",
    "You again. I like that about you, honestly.",
    "Okay, let's go, let's go. I've been sitting here.",
    "Round two. Let's see what actually sticks today.",
    "There you are. I was starting to wonder.",
    "Let's make this one count more than yesterday did.",
    "Alright, partner. Where were we.",
    "Back on your own, no reminder, no streak-panic. That's the good kind of back.",
  ],
  // Baseline correct and wrong reactions, used when there is no streak or
  // lives context to react to yet. Sentence length swings deliberately: a
  // two-word punch next to a full sentence with a joke in it, so no two
  // answers in a row land with the same rhythm even when the pool repeats.
  correct: [
    "Yes. That's exactly it.",
    "Oh, nice. Didn't even hesitate on that one.",
    "That's it.",
    "Clean.",
    "Okay, I'll admit it: I like watching you do that.",
    "Right on the money. Every time now, it feels like.",
    "Correct, and faster than I expected, if we're being honest.",
    "Got it. Onward, no need to dwell.",
    "See, you knew that. You just needed two seconds of trusting yourself.",
    "Exactly right. And now it's actually yours, not a guess that landed.",
    "Yes! Read the why below anyway, worth it even when you already had it.",
    "That's the move I'd have made too.",
    "Look at you, just casually doing that.",
    "Nailed it. No notes.",
    "Yeah. That's right. Same energy for the next one.",
    "Good instinct. Trust that voice more often, it's usually right.",
    "There it is.",
    "Exactly that. Nothing to add.",
  ],
  wrong: [
    "Not quite, but close. Take a look below.",
    "Hmm, no. Worth a second look though.",
    "Nope, but I get exactly why you went there.",
    "Not this one. Here's what's actually happening:",
    "Close. Not it, but close.",
    "Common one to trip on. You're in good company here.",
    "No, not quite. Give it a read, it'll click.",
    "Missed it. Happens to almost everyone right at this step.",
    "Not it, but you're thinking along the right lines. Genuinely.",
    "Here's the one piece that's missing. It's small.",
    "Wrong, but an instructive kind of wrong. Keep reading.",
    "Not quite there yet. Let's see what actually happened.",
    "Nope. But that's a very reasonable place to guess from.",
    "Not this time. Doesn't mean much: read the why and move.",
    "That's the trap almost everyone falls into on this exact question.",
  ],
  // Fired instead of `correct` when the answer extends a real streak. It
  // reacts to the streak itself, using data the app already tracks, rather
  // than handing back another random generic line.
  correctStreak3: [
    "Three in a row now. Finding a rhythm.",
    "Three straight. Something just clicked, didn't it.",
    "Three for three. Keep that going.",
    "Three in a row. Not an accident anymore.",
  ],
  correctStreak5: [
    "Five straight. Not even pausing to think now.",
    "Five in a row. This is what it looks like when it actually sticks.",
    "Five for five. Not gonna lie, that's good.",
    "Okay, five straight. You're cooking.",
    "Five. In. A row. I'm not even going to pretend I'm not impressed.",
  ],
  correctStreak8: [
    "Eight in a row. That's not luck, that's mastery.",
    "Eight straight. You could teach this one at this point.",
    "Eight for eight. Genuinely impressive.",
    "Eight in a row. I've got nothing left to add: you've clearly got this.",
    "Okay, dropping the coach act for a second: eight straight is a lot.",
  ],
  // Fired instead of `wrong` on the last life: still honest and never
  // scolding, but it acknowledges the stakes without adding pressure.
  wrongLastLife: [
    "Last life. No rush: read the explanation before the next one.",
    "Down to your last one. Take the extra breath.",
    "One life left. Slow down for this next one, it's worth it.",
    "Last shot this round. Make it count, but don't tense up over it.",
    "Last one standing. You've got everything you need, just slow down.",
  ],
  between: [
    "Go on.",
    "Next one.",
    "Keep going.",
    "Nice pace.",
    "Onward.",
    "Still good.",
    "Let's keep this up.",
    "Alright, next.",
    "You're on a roll here.",
    "Don't stop now.",
    "That's the rhythm. Hold it.",
  ],
  idle: [
    "Take your time, I'm not going anywhere.",
    "No rush. Think it through.",
    "Still here, whenever you're ready.",
    "Take a second. It's worth getting right.",
    "I'll wait. This one deserves a moment.",
    "No clock on this one.",
    "Go at your pace.",
    "Sit with it a bit. That's fine, honestly.",
    "Take your time, I've genuinely got nowhere else to be.",
  ],
  reading: [
    "Read that one twice: there's more in it than it looks.",
    "Take the whole thing in before you move.",
    "Something's tucked in there. Find it.",
    "Slow down on this one, it's worth it.",
    "Don't skim. Every word here is doing something.",
    "The setup is half the problem. Read it like it matters.",
  ],
  exploring: [
    "Go on, mess with it. You can't actually break anything here.",
    "Push it further, see what happens at the edges.",
    "Try something you think is wrong. See what happens anyway.",
    "Move things around. That's how this really sinks in.",
    "The interesting part is always at the extremes.",
    "Play with it a bit before you settle on an answer.",
    "Go on, poke it. That's what it's there for.",
  ],
  thinking_aloud: [
    "What do you actually know for sure here? Start there.",
    "What's the smallest step you could take right now?",
    "Break it down. Don't try to solve the whole thing at once.",
    "If you had to guess, what would you say? That guess knows something.",
    "One piece at a time.",
    "What's true no matter what? Start from that.",
  ],
  levelUp: [
    "Done, and it actually stuck. I can tell.",
    "Chapter closed. That's genuinely in you now.",
    "You got through it. Come back tomorrow, this stuff compounds.",
    "That took real focus. I noticed.",
    "Nice. There's more waiting, and you're ready for it.",
    "Complete. The next chapter's going to feel easier because of this one.",
    "That's a wrap on this one. Proud of that, honestly.",
    "Finished, and not just finished: understood.",
    "Okay, that's a real one. Not every chapter is, but that one was.",
  ],
  challenge: [
    "This one's hard. What do you actually know for certain?",
    "This is where most people bail. You're not most people.",
    "Tough one, but you've already got everything you need.",
    "Don't rush this. Smallest true step first.",
    "This is the kind that sticks once you get it. Worth the fight.",
    "Slow down. One true thing at a time.",
    "Harder than the last one, sure. You've handled harder.",
    "Alright, this is the real test. Let's see it.",
    "This is exactly the kind of problem that makes the easy ones feel easy later.",
  ],
  thinking: [
    "What do you know for sure? Start there.",
    "Slow down. What's the first thing you can actually pin down?",
    "Step by step. Don't jump ahead.",
    "What's the smallest true thing you can say right now?",
  ],
  celebrate: [
    "All of them. Exactly what I wanted to see.",
    "Perfect run, and that wasn't luck, that was skill.",
    "Every single one. Genuinely impressive.",
    "That's mastery. Not just done: actually mastered.",
    "Clean sweep. You earned that one.",
    "That's the level I was hoping to see from you.",
    "Okay, I'm not even going to play it cool: that was great.",
  ],
  // The off-script pool. The coach steps out of the reaction-to-a-question
  // frame for a line and just talks: an aside, a confession, a moment where
  // the persona visibly slips. Never fired on a wrong answer or on a hard
  // problem, see the BREAK_ELIGIBLE allowlist below. The odds are low
  // enough that it stays a surprise instead of becoming its own tic.
  breaks: [
    "Okay, off script for a second: you're actually getting good at this.",
    "Between us? Didn't expect you to get that one.",
    "I'm supposed to just say \"nice job\" here. Forget the script: that was sharp.",
    "Small confession: I was rooting for you on that one.",
    "Not gonna lie, I've said \"nice job\" about six times today. This one earned it.",
    "Dropping the coach voice for a second: that was good.",
    "I'll just say it: you're better at this than you think you are.",
    "Let the record show: that one wasn't even close for you.",
    "Real talk: most people quit around here. You didn't.",
    "Off the clock for a second: that's a genuinely good habit you just showed.",
    "I don't say this every day, but that was actually fun to watch.",
    "I'm not supposed to play favorites. That was a favorite kind of correct anyway.",
    "Quick aside: you've gotten noticeably faster at these. Have you noticed?",
    "Honestly? When you started this chapter I wasn't sure you'd stick with it.",
    "Forget the script for one second: I like this version of you, the one that keeps going.",
  ],
}

// Pools eligible for the occasional "off-script" substitution, kept to
// unambiguously positive or neutral moments on purpose. The wrong,
// wrongLastLife, challenge and thinking pools are excluded: a fourth-wall
// joke lands as mockery when someone has just missed a question.
const BREAK_ELIGIBLE = new Set([
  "correct", "between", "celebrate", "levelUp", "welcome", "idle",
  "correctStreak3", "correctStreak5", "correctStreak8",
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
    lines.push(`${completed} chapter${completed === 1 ? "" : "s"} down. You're actually building something here.`)
  }
  if (nextRankName && typeof rankPct === "number") {
    lines.push(`${rankPct}% of the way to ${nextRankName} now. Getting close.`)
  }
  if (rankName) {
    lines.push(`Still ${rankName}, but only until today's session says otherwise.`)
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
const GREET_CURIOS = [
  "Good to see you. One I like: shuffle a deck properly and that order has almost certainly never existed before, in anyone's hands, ever.",
  "Back again. Quick one before we start: fold a sheet of paper 42 times and it reaches the moon. That is just doubling, patiently.",
  "Hello again. Something that still gets me: pick 23 people at random and two of them probably share a birthday. Only 23.",
  "You made it back. A thing worth knowing: zero arrived thousands of years after addition did. People counted for a very long time without it.",
  "Right, where were we. Between us, the hard part of mathematics is almost never the calculation. It is working out what is actually being asked.",
  "Welcome back. A confession: I have been staring at the same parabola all morning and I still think it is a good one.",
  "Good, you're here. Fun fact I keep in my pocket: there are more ways to order a deck of cards than there are atoms in this galaxy.",
  "Back for more. Here is one: every wave you have ever seen, sound, light, all of it, is a point going round a circle. That is the whole of trigonometry.",
  "Hello. Small thing I enjoy: the word algebra comes from a book title about restoring what is missing from both sides. That is still exactly what we do.",
  "You're back. One to chew on: there are infinitely many primes, and Euclid proved it in about four lines, 2300 years ago.",
]
export function getGreeting(stats = {}) {
  const { firstMeeting, completed = 0, visited = 0, streak = 0,
          rankName, rankPct, nextRankName } = stats

  // Once ever: Pi actually introduces himself.
  if (firstMeeting) {
    return visited === 0 && completed === 0
      ? "I'm Pi. I sit next to you inside every chapter: I ask, you answer, and I tell you what your answer just showed about the idea. Open any chapter and you will see how it goes."
      : "Properly this time: I'm Pi. I ride along inside every chapter, asking the awkward question right after you think you have understood something. Good to finally say hello."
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

let _lastMsg = null
export function getMsg(type) {
  // Occasionally hand the mic to the off-script pool instead of the
  // expected one. See MESSAGES.breaks above for why and when.
  const useBreak = BREAK_ELIGIBLE.has(type) && MESSAGES.breaks?.length && Math.random() < BREAK_CHANCE
  const p = useBreak ? MESSAGES.breaks : (MESSAGES[type] || MESSAGES.idle)
  if (p.length === 1) return p[0]
  let idx, attempts = 0
  do {
    idx = Math.floor(Math.random() * p.length)
    attempts++
  } while (p[idx] === _lastMsg && attempts < 8)
  _lastMsg = p[idx]
  return p[idx]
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
export function schedulePresence(context, coachFn, delay = 3500) {
  clearPresence()
  const pool = context && MESSAGES[context] ? context : "reading"
  _presenceTimer = setTimeout(() => {
    coachFn(getMsg(pool))
    _presenceTimer = null
  }, delay)
  return clearPresence
}

// ─────────────────────────────────────────────────────────────────────────────
// FACE: Duolingo-level expressiveness, all features low on the head
// ─────────────────────────────────────────────────────────────────────────────
function Face({ mood, blinking, mouthLevel=0 }) {
  const INK="#1A0800"

  // Thick bezier eyebrows
  const BL={
    idle:      "M 28 48 Q 44 42 58 46",
    correct:   "M 28 44 Q 43 36 58 42",
    wrong:     "M 26 46 Q 42 52 58 62",
    thinking:  "M 30 59 Q 44 52 58 56",
    celebrate: "M 26 38 Q 42 28 58 36",
    challenge: "M 30 64 Q 43 52 58 58",
  }
  const BR={
    idle:      "M 62 46 Q 76 42 92 48",
    correct:   "M 62 42 Q 77 36 92 44",
    wrong:     "M 62 62 Q 78 52 94 46",
    thinking:  "M 62 54 Q 76 50 90 59",
    celebrate: "M 62 36 Q 78 28 94 38",
    challenge: "M 62 58 Q 77 52 90 64",
  }

  // Mouths
  const ML={
    idle:      "M 38 87 Q 60 96 82 87",
    correct:   "M 38 90 Q 60 112 82 90",
    wrong:     "M 40 96 Q 60 106 80 96",
    thinking:  "M 48 96 Q 60 99 72 96",
    celebrate: "M 30 84 Q 60 116 90 84",
    challenge: "M 43 97 Q 60 92 77 97",
  }

  const eT = mood==="celebrate"?"happy":mood==="wrong"?"x":mood==="thinking"?"half":"normal"

  return (
    <g>
      {/* Cheeks */}
      <motion.ellipse cx={24} cy={82} fill="#FF6644"
        initial={{ rx:8, ry:5, opacity:0.18 }}
        animate={{ rx:(!mood||mood==="correct"||mood==="celebrate")?15:8, ry:(!mood||mood==="correct"||mood==="celebrate")?10:5, opacity:mood==="correct"||mood==="celebrate"?.6:.18 }}
        transition={{type:"spring",stiffness:180}}/>
      <motion.ellipse cx={96} cy={82} fill="#FF6644"
        initial={{ rx:8, ry:5, opacity:0.18 }}
        animate={{ rx:(!mood||mood==="correct"||mood==="celebrate")?15:8, ry:(!mood||mood==="correct"||mood==="celebrate")?10:5, opacity:mood==="correct"||mood==="celebrate"?.6:.18 }}
        transition={{type:"spring",stiffness:180}}/>

      {/* Eyebrows: extra thick, very expressive */}
      <motion.path initial={{d:BL.idle}} animate={{d:BL[mood??'idle']||BL.idle}} transition={{type:"spring",stiffness:340,damping:16}}
        stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round"/>
      <motion.path initial={{d:BR.idle}} animate={{d:BR[mood??'idle']||BR.idle}} transition={{type:"spring",stiffness:340,damping:16}}
        stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round"/>

      {/* Eyes */}
      {eT==="happy"&&<>
        <path d="M 32 66 Q 46 50 60 66" stroke={INK} strokeWidth={5.5} fill="none" strokeLinecap="round"/>
        <path d="M 60 66 Q 74 50 88 66" stroke={INK} strokeWidth={5.5} fill="none" strokeLinecap="round"/>
        <path d="M 32 66 Q 46 72 60 66" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" opacity={.3}/>
        <path d="M 60 66 Q 74 72 88 66" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" opacity={.3}/>
      </>}
      {eT==="half"&&<>
        <ellipse cx={44} cy={66} rx={14} ry={16} fill="white"/>
        <ellipse cx={76} cy={66} rx={14} ry={16} fill="white"/>
        <rect x={30} y={56} width={28} height={13} rx={4} fill="#FFE098"/>
        <rect x={62} y={56} width={28} height={13} rx={4} fill="#FFE098"/>
        {blinking
          ?<><ellipse cx={44} cy={67} rx={14} ry={3} fill={INK}/><ellipse cx={76} cy={67} rx={14} ry={3} fill={INK}/></>
          :<g><circle cx={44} cy={69} r={10} fill={INK}/><circle cx={76} cy={69} r={10} fill={INK}/><circle cx={46.5} cy={65} r={4} fill="white" opacity={.95}/><circle cx={78.5} cy={65} r={4} fill="white" opacity={.95}/></g>}
      </>}
      {(eT==="normal"||eT==="x")&&<>
        {/* "x" mood uses narrowed normal eyes; the eyebrows carry it */}
        <ellipse cx={44} cy={66} rx={14} ry={!mood||mood==="idle"||mood==="challenge"?12:mood==="wrong"?10:16} fill="white"/>
        <ellipse cx={76} cy={66} rx={14} ry={!mood||mood==="idle"||mood==="challenge"?12:mood==="wrong"?10:16} fill="white"/>
        {blinking
          ?<><ellipse cx={44} cy={66} rx={14} ry={3} fill={INK}/><ellipse cx={76} cy={66} rx={14} ry={3} fill={INK}/></>
          :<g>
            <circle cx={44} cy={67} r={10} fill={INK}/>
            <circle cx={76} cy={67} r={10} fill={INK}/>
            <circle cx={46.5} cy={63} r={4} fill="white" opacity={.95}/>
            <circle cx={78.5} cy={63} r={4} fill="white" opacity={.95}/>
            <circle cx={50} cy={71} r={1.8} fill="white" opacity={.4}/>
            <circle cx={82} cy={71} r={1.8} fill="white" opacity={.4}/>
          </g>}
      </>}

      {/* Nose */}
      <ellipse cx={60} cy={80} rx={5} ry={3.5} fill={INK} opacity={.09}/>

      {/* Mouth: continuous smooth open and close from mouthLevel */}
      <path
        d={(() => {
          if (mouthLevel < 0.05) return ML[mood] || ML.idle
          const baseY = mood === "wrong" ? 100 : 92
          const openAmt = mouthLevel * (mood==="correct"||mood==="celebrate" ? 16 : 10)
          const w = mood==="correct"||mood==="celebrate" ? 22 : 16
          return `M ${60-w} ${baseY} Q 60 ${baseY+openAmt} ${60+w} ${baseY}`
        })()}
        stroke={INK} strokeWidth={5.5} strokeLinecap="round" fill="none"/>

      {/* Mood fx. The "wrong" mood reads as curious rather than upset: a
          raised eyebrow already carries "hmm, not quite" without an anger
          symbol on top of it, so there is no fx for it here. */}
      {mood==="celebrate"&&<>
        <motion.text x={92} y={28} fontSize={24}
          animate={{rotate:[0,30,-18,0],scale:[1,1.55,.88,1]}}
          style={{transformOrigin:"89px 14px"}}
          transition={{repeat:Infinity,duration:.58}}>⭐</motion.text>
        <motion.text x={-12} y={36} fontSize={20}
          animate={{rotate:[0,-22,14,0],y:[0,-6,0]}}
          transition={{repeat:Infinity,duration:.64,delay:.2}}>✨</motion.text>
      </>}
      {mood==="challenge"&&<g style={{animation:"coachRain 1.1s ease-in-out infinite"}}>
        <ellipse cx={98} cy={50} rx={6} ry={9} fill="#60AEFF"/>
        <circle cx={98} cy={42} r={4} fill="#60AEFF"/>
      </g>}
      {mood==="thinking"&&<text x={92} y={34} fontSize={22} style={{animation:"coachThink2 1.6s ease-in-out infinite"}}>🤔</text>}
    </g>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// PI BODY: iconic, harmonious, the symbol IS the character
// ─────────────────────────────────────────────────────────────────────────────
function PiBody({ mood, speaking, size }) {
  // SVG ids are document-global. Several Coach instances stay mounted at
  // once, because visited slides keep their DOM, so a fixed id collides and
  // every instance but one paints with a dead url(#...) reference, leaving a
  // transparent body. useId gives each instance ids of its own.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "")
  const ID = {
    gB:  `gB-${uid}`,  gF: `gF-${uid}`, gC: `gC-${uid}`,
    gHi: `gHi-${uid}`, sh: `sh-${uid}`, shS: `shS-${uid}`,
  }
  const [blink, setBlink] = useState(false)
  const [mouthLevel, setMouthLevel] = useState(0)  // 0 to 1, continuous

  useEffect(()=>{
    let on=true
    function go(){if(!on)return;setBlink(true);setTimeout(()=>setBlink(false),110);setTimeout(go,1800+Math.random()*2600)}
    const t=setTimeout(go,1200); return()=>{on=false;clearTimeout(t)}
  },[])

  useEffect(()=>{
    if(!speaking){ setMouthLevel(0); return }
    let on=true, raf
    const start = performance.now()
    function animate(now){
      if(!on)return
      const t = (now-start)/1000
      // Smooth organic wave: two sine waves combined for natural variation
      const wave = Math.abs(Math.sin(t*8)) * 0.6 + Math.abs(Math.sin(t*13+1)) * 0.4
      setMouthLevel(wave)
      raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)
    return()=>{on=false; cancelAnimationFrame(raf); setMouthLevel(0)}
  },[speaking])

  const BODY={
    idle:      {y:[0,-2,0,1,0],  r:0,            s:1,                  tr:{repeat:Infinity,duration:3.5,ease:"easeInOut"}},
    correct:   {y:[0,-16,4,-11,0],r:[0,6,-4,1,0], s:[1,1.06,.97,1.03,1],tr:{duration:.50,repeat:2}},
    wrong:     {x:[0,-10,10,-7,4,0],r:[0,-6,6,-4,0],s:1,               tr:{duration:.44}},
    thinking:  {y:[0,-2,0],      r:[-1.2,1.2,-1.2],s:1,                tr:{repeat:Infinity,duration:2.2}},
    celebrate: {y:[0,-20,5,-14,0],r:[0,8,-8,4,0], s:[1,1.08,.94,1.05,1],tr:{duration:.42,repeat:7}},
    challenge: {y:[0,-3,0],      r:[-2.5,2.5,-2.5],s:1,                tr:{repeat:Infinity,duration:.86}},
  }
  const HEAD={
    idle:      {r:[0,0,0],          tr:{repeat:Infinity,duration:5}},
    correct:   {r:[0,8,-6,0],       tr:{duration:.50,repeat:2}},
    wrong:     {r:[0,-6,6,-4,0],    tr:{duration:.44}},
    thinking:  {r:[-8,0,-8],        tr:{repeat:Infinity,duration:2.6}},
    celebrate: {r:[0,10,-10,0],     tr:{duration:.42,repeat:7}},
    challenge: {r:[-4,4,-4],        tr:{repeat:Infinity,duration:.86}},
  }

  const bd=BODY[mood]||BODY.idle, hd=HEAD[mood]||HEAD.idle

  // Palette: warm orange, military green, gold
  const W="#E85C14", WD="#952800", WL="#FF8844"
  const SG="#1A6038", SGD="#0A3018", SGL="#2A8050"
  const SK="#FFD080", SKD="#E8A030"
  const GOLD="#D4A010", INK="#1A0800"

  return (
    <svg width={size} height={size*2.2} viewBox="0 0 120 240"
         style={{overflow:"visible",display:"block"}}>
      <defs>
        {/* Main body: electric orange, the brand color */}
        <radialGradient id={ID.gB} cx="35%" cy="25%">
          <stop offset="0%" stopColor="#FF8040"/>
          <stop offset="55%" stopColor="#E85C14"/>
          <stop offset="100%" stopColor="#952800"/>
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

      {/* Ground shadow */}
      <ellipse cx={60} cy={234} rx={35} ry={7} fill="#1A0800" opacity={.14}/>

      {/* ══════════════════════════════════════════════════
          THE π BODY: simple, bold, unmistakable.
          ONE strong shape, BIG eyes, ONE signature detail.
          Minimal by design, so the silhouette carries it.
          ══════════════════════════════════════════════════ */}
      <g style={{
          transform: `translate(${bd.x||0}px, ${bd.y||0}px) rotate(${bd.r||0}deg) scale(${bd.s||1})`,
          transformOrigin: "60px 140px",
          transition: bd.tr ? `transform ${(bd.tr.duration||0.3)}s ease` : "transform 0.3s ease",
        }}>

        {/* ── SHOES: two bold rounded blocks ─── */}
        <ellipse cx={32} cy={228} rx={24} ry={11} fill="#1A0800" opacity={.92} filter={`url(#${ID.shS})`}/>
        <ellipse cx={26} cy={222} rx={10} ry={5} fill="white" opacity={.18}/>
        <ellipse cx={82} cy={228} rx={24} ry={11} fill="#1A0800" opacity={.92} filter={`url(#${ID.shS})`}/>
        <ellipse cx={76} cy={222} rx={10} ry={5} fill="white" opacity={.18}/>

        {/* ── π LEFT LEG: straight pillar ─── */}
        <rect x={18} y={130} width={28} height={100} rx={14} fill={`url(#${ID.gB})`} filter={`url(#${ID.sh})`}/>
        <rect x={18} y={130} width={28} height={100} rx={14} fill={`url(#${ID.gHi})`}/>

        {/* ── π RIGHT LEG: the iconic curve ─── */}
        <path d="M 102 130 L 102 178 Q 102 215 80 215 Q 62 215 62 198"
              stroke={`url(#${ID.gB})`} strokeWidth={28} strokeLinecap="round"
              fill="none" filter={`url(#${ID.sh})`}/>
        {/* Highlight on curved leg */}
        <path d="M 97 138 L 97 175 Q 97 205 80 207"
              stroke="white" strokeWidth={6} strokeLinecap="round"
              opacity={.18} fill="none"/>

        {/* ── π CROSSBAR: the iconic horizontal bar ───
             The core of the design: thick, confident, and
             dominating the silhouette. */}
        <rect x={4} y={108} width={112} height={34} rx={17} fill={`url(#${ID.gB})`} filter={`url(#${ID.sh})`}/>
        {/* Inner highlight: gives 3D roundness */}
        <rect x={4} y={108} width={112} height={34} rx={17} fill={`url(#${ID.gHi})`}/>
        {/* Military collar V */}
        <path d="M 24 108 L 60 128 L 96 108"
              stroke="#1A6038" strokeWidth={4} fill="none" strokeLinecap="round"/>

        {/* ── WHISTLE: THE signature element ───
             Simple and graphic, and it names the character. */}
        <path d="M 60 128 Q 34 138 30 154"
              stroke="#D4A010" strokeWidth={3.5} fill="none" strokeLinecap="round"/>
        {/* Whistle body */}
        <rect x={16} y={151} width={24} height={12} rx={6} fill="#D4A010" filter={`url(#${ID.shS})`}/>
        <ellipse cx={19} cy={157} rx={5} ry={3} fill="white" opacity={.28}/>
        {/* Whistle ball */}
        <circle cx={41} cy={157} r={10} fill="#D4A010" filter={`url(#${ID.shS})`}/>
        <circle cx={41} cy={157} r={4.5} fill="#952800" opacity={.6}/>
        <ellipse cx={38} cy={153} rx={3.5} ry={2.5} fill="white" opacity={.38}/>
        {/* Challenge: puff from whistle */}
        {mood==="challenge" && [0,1,2].map(i=>(
          <circle key={i} cx={12-i*8} cy={148-i*7} r={3+i}
            fill="white"
            style={{
              animation: `coachDot${i} 1.2s ease-in-out ${i*0.4}s infinite`,
              opacity: 0,
            }}/>
        ))}

        {/* ── NECK ── */}
        <rect x={52} y={92} width={16} height={20} rx={8} fill="#FFD070"/>

        {/* ══════════════════════════════════════════
            HEAD: the FACE IS EVERYTHING.
            Big and round, close to half the total height,
            with enormous eyes.
            ══════════════════════════════════════════ */}
        <g style={{transform:`rotate(${hd.r||0}deg)`, transformOrigin:'60px 60px', transition:hd.tr?`transform ${hd.tr.duration||0.2}s ease`:'transform 0.2s ease'}}>

          {/* Head base: perfectly round, generous */}
          <circle cx={60} cy={64} r={56} fill={`url(#${ID.gF})`} filter={`url(#${ID.sh})`}
                  stroke="#C88020" strokeWidth={2}/>
          {/* Head highlight */}
          <ellipse cx={38} cy={40} rx={22} ry={14} fill="white" opacity={.26}/>

          {/* ══ MILITARY CAP: flat-top, tall, authoritative ═══ */}
          {/* Crown */}
          <path d="M 14 38 Q 18 6 60 3 Q 102 6 106 38 Z"
                fill={`url(#${ID.gC})`} filter={`url(#${ID.sh})`}/>
          {/* Flat top surface */}
          <ellipse cx={60} cy={7} rx={42} ry={10} fill="#0A3018"/>
          <ellipse cx={60} cy={6} rx={38} ry={8} fill="#2E8050" opacity={.7}/>
          <ellipse cx={60} cy={4} rx={32} ry={4} fill="white" opacity={.14}/>
          {/* Band */}
          <rect x={10} y={35} width={100} height={16} rx={8} fill="#0A3018"/>
          {/* TWO gold stripes: military rank */}
          <rect x={12} y={37} width={96} height={5} rx={2.5} fill="#D4A010" opacity={.95}/>
          <rect x={12} y={45} width={96} height={2.5} rx={1.25} fill="#D4A010" opacity={.65}/>
          {/* Band highlight */}
          <rect x={14} y={37} width={36} height={3} rx={1.5} fill="white" opacity={.2}/>
          {/* Cap crown shine */}
          <ellipse cx={38} cy={18} rx={18} ry={9} fill="white" opacity={.16}/>

          {/* ══ π BADGE: dead center, the identity ═══ */}
          <circle cx={60} cy={23} r={18} fill="#0A3018"/>
          <circle cx={60} cy={23} r={16} fill="#1A6038" opacity={.65}/>
          <circle cx={60} cy={23} r={18} fill="none" stroke="#D4A010" strokeWidth={3.5}/>
          {/* Gold stars flanking */}
          <text x={36} y={28} fontSize={10} fill="#D4A010" opacity={.95}>★</text>
          <text x={78} y={28} fontSize={10} fill="#D4A010" opacity={.95}>★</text>
          {/* THE π: the whole identity in one glyph */}
          <text x={60} y={31} textAnchor="middle" fontSize={23}
                fontFamily="Georgia,serif" fill="white" fontWeight="bold"
                style={{filter:"drop-shadow(0 2px 3px rgba(0,0,0,.5))"}}>π</text>
          <ellipse cx={51} cy={16} rx={6} ry={4} fill="white" opacity={.24}/>

          {/* ══ FACE ══ */}
          <Face mood={mood} blinking={blink} mouthLevel={speaking ? mouthLevel : 0}/>

        </g>

        {/* ══ MOOD EFFECTS ══ */}
        {mood==="celebrate" && <>
          <text x={106} y={100} fontSize={32} style={{animation:'coachTrophy 0.68s ease-in-out infinite'}}>🏆</text>
          <text x={-22} y={120} fontSize={28} style={{animation:'coachStar 0.62s ease-in-out 0.2s infinite'}}>🌟</text>
        </>}
        {mood==="thinking" && <>
          {[{cx:108,cy:56,r:5},{cx:120,cy:42,r:7.5},{cx:134,cy:26,r:12}].map((b,i)=>(
            <circle key={i} cx={b.cx??0} cy={b.cy??0} r={b.r??4} fill='#8090A8' style={{animation:`coachBubble 1.1s ease-in-out ${(i||0)*.22}s infinite`, opacity:.5}}/>
          ))}
          <text x={134} y={32} textAnchor='middle' fontSize={13} fill='white' fontWeight='bold' style={{animation:'coachThink 1.1s ease-in-out 0.44s infinite'}}>?</text>
        </>}
        {/* "wrong" gets no burst fx: the eyebrows and mouth already read
            as "hmm, not quite", and Pi does not look angry at a wrong
            answer. A companion stays curious, not annoyed. */}

      </g>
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
const MOOD_ICON  = { correct:"✅", wrong:"🧭", celebrate:"🎉", challenge:"⚡", thinking:"🤔", idle:"💡" }
const MOOD_LABEL = { correct:"Nice", wrong:"Worth a look", celebrate:"Nailed it", challenge:"Heads up", thinking:"Thinking", idle:"Pi" }

function Bubble({ text, mood, dark }) {
  const card = dark?"#1C1408":"#FFFDF0"
  const bdr  = dark?"#382808":"#E8D070"
  const ink  = dark?"#F0E8D0":"#1A0800"
  const col  = {correct:"#1A6830",wrong:"#C03208",celebrate:"#A87808",
                challenge:"#7A3808",thinking:"#384878",idle:"#3A6018"}[mood]||"#3A6018"
  const icon = MOOD_ICON[mood] || MOOD_ICON.idle
  const label = MOOD_LABEL[mood] || MOOD_LABEL.idle

  return (
    <motion.div
      initial={{opacity:0,scale:.62,x:-24,y:12}}
      animate={{opacity:1,scale:1,x:0,y:0}}
      exit={{opacity:0,scale:.68,x:-16}}
      transition={{type:"spring",stiffness:360,damping:26}}
      style={{position:"relative",background:card,
              border:`1.5px solid ${bdr}`,
              borderLeft:`5px solid ${col}`,
              borderRadius:18,padding:"1rem 1.3rem",
              maxWidth:380,minWidth:190,
              boxShadow:dark?"0 10px 50px rgba(0,0,0,.75)":"0 10px 44px rgba(42,18,0,.20)"}}>
      <div style={{position:"absolute",left:-15,top:"40%",
                   borderTop:"11px solid transparent",borderBottom:"11px solid transparent",
                   borderRight:`15px solid ${bdr}`}}/>
      <div style={{position:"absolute",left:-11,top:"40%",
                   borderTop:"9px solid transparent",borderBottom:"9px solid transparent",
                   borderRight:`12px solid ${card}`}}/>
      <div style={{display:"flex",alignItems:"center",gap:".45rem",marginBottom:".4rem"}}>
        <span style={{fontSize:"1.05rem",lineHeight:1}}>{icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:".74rem",fontWeight:800,
                      letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>
          {label}
        </span>
      </div>
      <p style={{fontFamily:"'Fraunces',serif",fontSize:"1.14rem",
                 color:ink,lineHeight:1.55,margin:0,fontWeight:600}}>
        {text}
      </p>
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
export default function Coach({ mood="idle", message=null, dark=false, size=110, autoSpeak=true, showBubble=true, onSpeechEnd=null, onSpeechStart=null, speakOnVisible=false }) {
  const [speaking,  setSpeaking]  = useState(false)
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
  const pendingStop = useRef(null)

  // StrictMode runs every effect mount, unmount, mount in development, so a
  // cleanup with a real side effect has to be deferred a tick and cancelled
  // on the following commit, or it fires against a tree that is still alive.
  // main.jsx renders the app inside <StrictMode>, and the simulated unmount
  // is indistinguishable from a real one at this point: the cleanup sees
  // that it still owns the voice channel and calls stopSpeaking() a few
  // milliseconds after the line has started, the remount then hits the
  // "same text as last time" guard in the effect below and stays quiet, and
  // nothing is heard at all. Deferring the stop by a tick and cancelling it
  // on the next commit tells the two apart: a simulated unmount always
  // commits again, a real one never does.
  useEffect(() => {
    if (pendingStop.current) { clearTimeout(pendingStop.current); pendingStop.current = null }
    return () => {
      pendingStop.current = setTimeout(() => {
        // Only silence the channel if nobody else has claimed it since.
        if (myToken.current && myToken.current === _speakerToken) stopSpeaking()
      }, 0)
    }
  })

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
    // The bubble appears as soon as there is something to say. Speech is
    // gated separately below, because a `speakOnVisible` coach can sit on
    // screen silently for a while before it is actually scrolled to.
    if (text !== prevMsg.current) { prevMsg.current = text; setShown(text) }
    if (!autoSpeak || !inView) return
    // Skip if identical to what was just said (rapid-fire duplicate guard)
    if (spokenRef.current === text) return
    spokenRef.current = text
    try { piExclaim(mood) } catch {}
    try { piSound(mood) } catch {}
    setSpeaking(true)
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
    piSpeak(text, mood, () => {
      setTimeout(() => setSpeaking(false), 250)
      onEndRef.current?.()
    }, !speakOnVisible, () => { onStartRef.current?.() })
      .catch(() => { setSpeaking(false); onEndRef.current?.() })
  }, [mood, message, autoSpeak, inView, speakOnVisible])

  return (
    <div ref={rootRef} style={{display:"flex",alignItems:"center",gap:".6rem"}}>
      <motion.div style={{width:size,height:size*2.1,flexShrink:0}}
        whileHover={{scale:1.04}}
        transition={{type:"spring",stiffness:220}}>
        <PiBody mood={mood} speaking={speaking} size={size}/>
      </motion.div>
      <AnimatePresence mode="wait">
        {showBubble&&shown&&<Bubble key={shown} text={shown} mood={mood} dark={dark}/>}
      </AnimatePresence>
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
const VOICE_KEY = carryOver("delta_voice", "kaus_voice")
const VOICE_EVT = "delta-voice-change"

export function isVoiceOn() {
  try { return localStorage.getItem(VOICE_KEY) !== "0" } catch { return true }
}
export function setVoiceOn(v) {
  try { localStorage.setItem(VOICE_KEY, v ? "1" : "0") } catch {}
  if (!v) stopSpeaking()
  try { window.dispatchEvent(new Event(VOICE_EVT)) } catch {}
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
export function PiSays({ text, mood = "thinking", dark = false, size = 48,
  children, speakNow = false, id, mark = false, markCol, autoSpeak = true }) {
  const on = useVoiceOn()
  const ref = useRef(null)
  const said = useRef(null)
  const [busy, setBusy] = useState(false)

  const say = (force) => {
    const t = speakable(typeof text === "string" ? text : "")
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
    piSpeak(t, mood, () => setBusy(false), !!force, null).catch(() => setBusy(false))
    return true
  }

  // The same gate the modules use, for the same reason: a line spoken while
  // the reader is still four screens above it is a line nobody hears.
  useEffect(() => {
    if (!on || !text || !autoSpeak) return
    const key = `${id || ""}|${text}`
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
  }, [text, on, speakNow, id, autoSpeak])

  const ink = dark ? "#e8e0d4" : "#1a1814"
  const dim = dark ? "#9e9080" : "#4a4540"
  const mc = markCol || (dark ? "#d4703a" : "#c8602a")
  // The switch: a click replays the line, or turns the voice back on when
  // it is off, and a right-click toggles the voice preference.
  const speaker = (
    <button
      onClick={() => { if (on) { if (busy) stopSpeaking(); else say(true) } else setVoiceOn(true) }}
      onContextMenu={e => { e.preventDefault(); setVoiceOn(!on) }}
      title={on ? "Play this line again. Right-click to mute Pi everywhere."
                : "Pi is muted. Click to let him speak."}
      aria-label={on ? "Play this line again" : "Unmute Pi"}
      style={{ background: "none", border: "none", cursor: "pointer",
        padding: mark ? 2 : 3, lineHeight: 0, borderRadius: 7,
        opacity: on ? (busy ? 1 : 0.55) : 0.35, flexShrink: 0,
        display: "inline-flex", alignItems: "center",
        transition: "opacity 0.2s" }}>
      <SpeakerGlyph size={mark ? 17 : 19} state={!on ? "muted" : busy ? "speaking" : "idle"}
        col={busy ? mc : dim}/>
    </button>
  )

  // The mark mode. A full portrait of Pi inside a question card is a third
  // Pi on a screen that already has one in the hand-over bubble above and
  // one in the overlay below, so a card gets the pi glyph and the line
  // instead of an avatar. Same voice, same speaker button, one glyph in
  // place of a portrait.
  if (mark) {
    return (
      <div ref={ref} style={{ display: "flex", alignItems: "flex-start",
        gap: "0.6rem", minWidth: 0 }}>
        <span aria-hidden="true" style={{ flexShrink: 0, width: 24, height: 24,
          borderRadius: 8, display: "grid", placeItems: "center",
          fontFamily: "'DM Mono',monospace", fontSize: "0.98rem", fontWeight: 800,
          color: mc, background: dark ? `${mc}22` : `${mc}14`,
          border: `1px solid ${mc}44`, marginTop: "0.05rem" }}>
          {"\u03c0"}
        </span>
        <div style={{ color: ink, minWidth: 0, flex: 1 }}>{children}</div>
        {speaker}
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
export function CoachRead({ tip, dark = false, col, id, delay = 0 }) {
  if (!tip) return null
  const line = typeof tip === "string" ? tip : null
  const ink2 = dark ? "#9e9080" : "#4a4540"
  const c = col || (dark ? "#d4703a" : "#c8602a")
  return (
    <div style={{ marginTop: "0.85rem", paddingTop: "0.75rem",
      borderTop: `1px dashed ${c}44` }}>
      <PiSays id={id} text={line} mood="thinking" dark={dark} mark markCol={c}>
        <span style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.6,
          fontStyle: "italic" }}>{tip}</span>
      </PiSays>
    </div>
  )
}
