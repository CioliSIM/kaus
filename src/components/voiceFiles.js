// ── PI, RECORDED ─────────────────────────────────────────────────────────
//
// The browser's own voices are the only ones a web page may use, and on a
// phone they are compact system voices that read mathematics like a parking
// meter. iOS will not hand a page anything better: the Enhanced packs a
// reader can download belong to the operating system and are never exposed
// to a browser, and every browser on iOS is the same engine underneath.
//
// So the good voice is not chosen at runtime, it is chosen ONCE, somewhere
// else, and the result shipped: tools/voicelines.mjs lists every line Pi can
// say and tools/say.py speaks each one into public/voice/<key>.mp3.
//
// THE KEY IS THE WORDS. Not an index, because inserting a line above another
// would silently shift every file after it onto the wrong sentence. The same
// hash runs here and in the tool, over the text AFTER speakable() has turned
// the notation into words, so a line finds its own recording or it finds
// nothing. Rewording a line costs it its recording and the browser's voice
// takes over for that one sentence: the failure direction is always quiet
// and always safe, and no reader is ever left in silence.
//
// ── THE RULE THIS FILE IS WRITTEN AGAINST ────────────────────────────────
// A reader must never hear nothing. Every branch below ends either in a
// recording that played to its end, or in false, which hands the line
// straight to the engine. There is no path that ends in silence, and the
// watchdogs exist because the audio element has three ways of going quiet
// without telling anybody: it 404s, it stalls, and it starts and never ends.
export function voiceKey(spokenText) {
  let h1 = 0x811c9dc5, h2 = 0x01000193
  const s = String(spokenText)
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0
    h2 = Math.imul(h2 + c, 2246822519) >>> 0
  }
  return (h1.toString(36) + h2.toString(36)).slice(0, 12)
}

// A line with no recording is asked for once and never again. Without this
// every repeat of the same sentence costs another 404, and the pools repeat
// by design.
const absent = new Set()
let playing = null

// ── A LINE HEARD TWICE IS FETCHED ONCE ───────────────────────────────────
// The pools repeat on purpose: an opener comes round again, a verdict after
// a right answer is one of a handful. Probed, the same line was going back
// to the network on every repeat, and even served from the browser's cache
// that is a round trip before Pi opens his mouth. The decoded blob is kept
// instead, so the second time a line is said it starts at once.
//
// Bounded, and oldest out first. Forty lines of speech is on the order of
// two megabytes, which is less than one of this site's own chapter bundles,
// and an unbounded one would grow all evening on a long session.
const KEEP = 40
const held = new Map()
function remember(key, url) {
  held.set(key, url)
  while (held.size > KEEP) {
    const oldest = held.keys().next().value
    const u = held.get(oldest)
    held.delete(oldest)
    try { URL.revokeObjectURL(u) } catch {}
  }
}

// ── WHEN TO STOP TRUSTING THE CHANNEL AT ALL ─────────────────────────────
// On a bad connection every single line would cost its full wait before the
// engine was asked, so Pi would answer a second and a half late, all
// evening. Three network failures in a row and the recordings are given up
// for this page: the reader gets the plain voice immediately instead of a
// pause before every sentence. A file that simply is not there does not
// count towards this, because that is not the channel failing.
const GIVE_UP_AFTER = 3
let netFails = 0
let channelDead = false

// The first request of a page pays for the connection as well as the file,
// so it is given room. Once one has played the channel has proved itself
// and the wait comes down to something a reader would not notice.
// MORE ROOM THAN IT HAD. 1.8 seconds was measured on a desktop line; on a
// phone on a train the same small file can take longer, and a file that
// came back late was counted as a line with no recording and shown in
// silence. A sentence a second late is better than a sentence never heard.
const FIRST_WAIT_MS = 7000
const WAIT_MS = 4500
let proved = false

// iOS WILL NOT PLAY AUDIO EITHER until the page has been touched, and the
// refusal arrives as a rejected promise rather than as an error. The silent
// unlock that Coach.jsx performs inside the first gesture calls this too, so
// one tap clears both channels at once.
let unlocked = false
// After a refusal the unlock has to be allowed to run again on the next
// real press: the first attempt may have been spent on a touch that did
// not count.
export function unlockAudioFilesAgain() { unlocked = false }

// ── ONE PLAYER, BLESSED ONCE ─────────────────────────────────────────────
// Simone, on his phone: Pi's lines are not heard unless you tap Pi first.
// That is iPhone Safari's rule for <audio>, and it is per ELEMENT, not per
// page: an audio element may only start making sound if play() was first
// called on it inside a tap. Every line used to get a brand new Audio(),
// created seconds after any tap, so every one was refused, and the only
// line that ever played was the one started by pressing Pi's own speaker,
// because that press WAS the tap. Android lets any element play once the
// page has been tapped, which is why it worked there.
// So there is one player for the whole page. The first real tap anywhere
// (see the gesture listeners in Coach.jsx) plays a fraction of a second of
// silence on it, which is what blesses it, and every line after that is
// played on the same element by swapping its source: allowed for as long as
// the page is open, tap or no tap.
let shared = null
let silentUrl = null
function silence() {
  if (silentUrl) return silentUrl
  // 0.05s of 8 kHz, 8-bit mono silence as a WAV: built here rather than
  // inlined as base64 so there is no doubt it decodes everywhere.
  const n = 400, buf = new ArrayBuffer(44 + n), v = new DataView(buf)
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)) }
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt ")
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true)
  w(36, "data"); v.setUint32(40, n, true)
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128)
  silentUrl = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }))
  return silentUrl
}
export function sharedPlayer() { return shared }

export function unlockAudioFiles() {
  if (unlocked || typeof window === "undefined" || typeof Audio === "undefined") return
  unlocked = true
  try {
    if (!shared) shared = new Audio()
    // Not muted: a muted play does not count as permission to make sound.
    // The clip is silence, so nothing is heard either way.
    if (!playing) {
      shared.src = silence()
      const p = shared.play()
      if (p && p.catch) p.catch(() => { unlocked = false })
    }
  } catch { unlocked = false }
}

export function stopRecorded() {
  if (!playing) return
  const a = playing
  playing = null
  try { a.pause(); a.removeAttribute("src"); a.load() } catch {}
}

// For a probe, and for a reader who wants to know whether they are hearing
// the recording or the browser.
export function recordedState() {
  return { channelDead, netFails, proved, absentCount: absent.size, present }
}

// ── DOES THIS BUILD CARRY RECORDINGS AT ALL ──────────────────────────────
//
// Simone opened Systems of Equations: the first coach line he met was read
// by the browser's engine in a stranger's voice, and the next one came back
// in Pi's. Two voices in one chapter is worse than either voice on its own,
// and it is the one thing about the whole channel he said he could not
// stand. Covering more lines helps and will never be enough: a line built
// around the reader's own numbers is a different sentence every time and
// cannot be recorded at all.
//
// So the fallback stops being a voice and becomes silence, on one
// condition: that this build HAS recordings. A page served without them, a
// local checkout where nobody has run say.py, has to keep the engine or Pi
// goes mute everywhere, and a mute coach is a worse bug than a mismatched
// one.
//
// The question is answered once, by one request for a marker file that
// ships beside the audio, and the answer is cached for the session. It is
// not answered by "has a file played yet": the first line of a session can
// be an uncovered one, which is exactly the case Simone hit, and by then it
// is too late to ask.
//
// The marker is WRITTEN BY tools/say.py, at the end of a run that made
// audio, and not kept in the repository by hand. That is the whole point of
// it: a checkout where nobody has run say.py has no mp3s, and a marker
// committed by hand would tell this code they were there and leave Pi mute
// on every line. Made by the thing that makes the audio, shipped with it,
// gone when it is.
// ONE MARKER PER LANGUAGE. The Italian recordings live in /voice/it/ with a
// marker of their own, written by the same run of say.py that makes them, so
// a build can carry the English set without the Italian one (or the other
// way round) and each language decides for itself whether it has a voice.
const presentByDir = new Map()   // dir -> true/false once answered
const probeByDir = new Map()
let present = null               // the English answer, kept for recordedState()
export function recordingsPresent(dir = "") {
  if (presentByDir.has(dir)) return Promise.resolve(presentByDir.get(dir))
  if (!probeByDir.has(dir)) {
    // THE STATUS IS NOT ENOUGH, AND A DEV SERVER PROVED IT. Vite answers a
    // request for a file it does not have with index.html and a 200, which
    // is the right thing for a single page app and a lie to this question:
    // the marker "existed", so every uncovered line went silent instead of
    // falling back to the engine, in the one build where the engine is all
    // there is. A host that serves a catch-all page would do the same to a
    // reader. So the BODY has to look like the marker say.py writes, which
    // no catch-all page can imitate.
    probeByDir.set(dir, fetch(`/voice/${dir ? dir + "/" : ""}present.txt`, { cache: "force-cache" })
      .then(r => r.ok ? r.text() : "")
      .catch(() => "")
      .then(t => {
        const yes = /^\s*\d+\s+recordings/.test(t)
        presentByDir.set(dir, yes)
        if (!dir) present = yes
        return yes
      }))
  }
  return probeByDir.get(dir)
}

// A dead channel is weather, not a verdict on the build: if the network has
// taken the recordings away mid-session the engine is the right fallback
// again, because the alternative is a reader in silence for a reason that
// has nothing to do with them.
export function recordedChannelDead() { return channelDead }

// ── WHY THE BYTES ARE FETCHED AND NOT STREAMED ───────────────────────────
//
// The first version handed the URL to an <audio> element and watched its
// events. Probed with the network failing under it, every line was marked as
// having no recording at all, because Chrome reports the SAME error code for
// a file that is missing and a request that was cut: in both cases it has
// nothing it can decode, and the element never sees the HTTP status.
//
// That is the difference between "this line has no recording, never ask
// again" and "the network blinked, try again later", and getting it wrong
// costs a reader the good voice for the rest of their session over one bad
// second. So the file is fetched first, where the status is visible, and
// only then played from memory. A 404 is a fact. Anything else is weather.
//
// The cost is that playback starts once the whole file has arrived rather
// than part way through. These are forty to sixty kilobyte files, so that is
// imperceptible on anything but a dreadful connection, and on a dreadful
// connection the give-up below has already handed the line to the engine.
// `dir` picks the language's folder: "" for English, "it" for Italian. The
// key is the same hash of the words either way, and the folder is part of
// what is remembered as absent or held, so an Italian line and an English
// one can never answer for each other.
export function playRecorded(spokenText, { onStart, isStale, volume = 0.92, dir = "" } = {}) {
  return new Promise(resolve => {
    if (typeof window === "undefined" || typeof Audio === "undefined") return resolve(false)
    if (typeof fetch !== "function") return resolve(false)
    if (channelDead) return resolve(false)
    const key = (dir ? dir + "/" : "") + voiceKey(spokenText)
    if (absent.has(key)) return resolve(false)

    let settled = false
    let endTimer = 0, watch = 0
    let own = null          // an object url this call created and must revoke
    let a = null
    const me = {}           // this call's token on the shared player
    const ctl = typeof AbortController === "function" ? new AbortController() : null

    const clean = () => {
      clearTimeout(giveUp); clearTimeout(endTimer); clearInterval(watch)
      try { ctl && ctl.abort() } catch {}
      // The shared player is touched only while this call still owns it: a
      // line that was overtaken must not stop the line that overtook it.
      if (a && a._kausOwner === me) {
        if (playing === a) playing = null
        a._kausOwner = null
        a.onended = a.onplaying = a.onerror = null
        try { a.pause(); a.removeAttribute("src"); a.load() } catch {}
      }
      // Only a url this call owns, never one the cache is holding for later.
      if (own) { try { URL.revokeObjectURL(own) } catch {} ; own = null }
    }
    const done = (v) => { if (settled) return; settled = true; clean(); resolve(v) }

    // ── 1. IT TAKES TOO LONG ────────────────────────────────────────────
    // The reader is looking at a bubble with no voice behind it, which is the
    // one thing this file exists to prevent. The fetch is abandoned and the
    // engine gets the line. The first request of a page also pays for the
    // connection, so it is given room; once one has played, the wait comes
    // down to something nobody notices.
    const giveUp = setTimeout(() => {
      netFails++
      if (netFails >= GIVE_UP_AFTER) channelDead = true
      done(false)
    }, proved ? WAIT_MS : FIRST_WAIT_MS)

    // ── 4. SOMETHING NEWER ARRIVES ──────────────────────────────────────
    // A line that has been overtaken stops rather than playing on under the
    // new one, and reports back as handled so the caller does not then speak
    // the same words a second time on top of the new ones.
    watch = setInterval(() => { if (isStale && isStale()) done(true) }, 120)

    // The playing half, shared by the fetched case and the remembered one.
    const play = (url, borrowed) => {
      if (settled) return
      if (!borrowed) own = url
      a = shared || new Audio()
      if (playing && playing !== a) { try { playing.pause() } catch {} }
      a._kausOwner = me
      a.onended = a.onplaying = a.onerror = null
      a.volume = volume
      playing = a
      a.onended = () => { if (a._kausOwner === me) done(true) }
      // ── 3. IT STARTS AND NEVER ENDS ─────────────────────────────────
      // A truncated file can play and then stop without an ended event, and
      // the queue would wait on this promise for the rest of the session:
      // Pi silent for good, and nothing anywhere saying why. The real
      // duration is known by now, so the line gets its own length and a
      // second and a half of grace.
      a.onplaying = () => {
        if (a._kausOwner !== me) return
        clearTimeout(giveUp)
        try { onStart?.() } catch {}
        const d = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 30
        clearTimeout(endTimer)
        endTimer = setTimeout(() => done(true), d * 1000 + 1500)
      }
      a.onerror = () => { if (a._kausOwner !== me || a.src !== url) return; absent.add(key); done(false) }
      a.src = url
      const pl = a.play()
      // A refusal here is the autoplay gate rather than a bad file, so the
      // line goes to the engine and the recording is not blamed for it.
      // NotAllowedError is the autoplay gate, not a missing file: said as
      // "blocked" so the caller can keep the line for the first tap instead
      // of treating it as a line with no recording.
      if (pl && pl.catch) pl.catch(e => done(e && e.name === "NotAllowedError" ? "blocked" : false))
    }

    // Already in hand from an earlier time this line was said.
    const kept = held.get(key)
    if (kept) { play(kept, true); return }

    fetch(`/voice/${key}.mp3`, ctl ? { signal: ctl.signal } : undefined)
      .then(res => {
        if (settled) return null
        // ── 2. IT IS NOT THERE ──────────────────────────────────────────
        // A status, not a guess. This line has no recording and must never
        // be asked for again, and it is NOT the channel's fault.
        if (res.status === 404 || res.status === 403) { absent.add(key); done(false); return null }
        if (!res.ok) { netFails++; if (netFails >= GIVE_UP_AFTER) channelDead = true; done(false); return null }
        return res.blob()
      })
      .then(blob => {
        if (settled || !blob) return
        if (blob.size < 500) { absent.add(key); done(false); return }
        proved = true
        netFails = 0
        const url = URL.createObjectURL(blob)
        remember(key, url)
        play(url, true)      // the cache owns it now
      })
      .catch(() => {
        if (settled) return
        // An abort is our own give-up, already handled by done(). Anything
        // else is the network, and three in a row retire the channel.
        netFails++
        if (netFails >= GIVE_UP_AFTER) channelDead = true
        done(false)
      })
  })
}
