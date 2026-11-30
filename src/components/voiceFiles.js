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
const FIRST_WAIT_MS = 4200
const WAIT_MS = 1800
let proved = false

// iOS WILL NOT PLAY AUDIO EITHER until the page has been touched, and the
// refusal arrives as a rejected promise rather than as an error. The silent
// unlock that Coach.jsx performs inside the first gesture calls this too, so
// one tap clears both channels at once.
let unlocked = false
export function unlockAudioFiles() {
  if (unlocked || typeof window === "undefined") return
  unlocked = true
  try {
    const a = new Audio()
    a.muted = true
    // A few bytes of nothing. The only purpose is to be a play() that
    // happens inside the gesture.
    a.src = "data:audio/mp4;base64,AAAAHGZ0eXBNNEEgAAAAAE00QSBtcDQyaXNvbQAAAAhmcmVl"
    const p = a.play()
    if (p && p.catch) p.catch(() => {})
    setTimeout(() => { try { a.pause(); a.removeAttribute("src"); a.load() } catch {} }, 400)
  } catch {}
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
  return { channelDead, netFails, proved, absentCount: absent.size }
}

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
export function playRecorded(spokenText, { onStart, isStale, volume = 0.92 } = {}) {
  return new Promise(resolve => {
    if (typeof window === "undefined" || typeof Audio === "undefined") return resolve(false)
    if (typeof fetch !== "function") return resolve(false)
    if (channelDead) return resolve(false)
    const key = voiceKey(spokenText)
    if (absent.has(key)) return resolve(false)

    let settled = false
    let endTimer = 0, watch = 0
    let own = null          // an object url this call created and must revoke
    let a = null
    const ctl = typeof AbortController === "function" ? new AbortController() : null

    const clean = () => {
      clearTimeout(giveUp); clearTimeout(endTimer); clearInterval(watch)
      try { ctl && ctl.abort() } catch {}
      if (a) {
        if (playing === a) playing = null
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
      a = new Audio()
      a.volume = volume
      playing = a
      a.addEventListener("ended", () => done(true))
      // ── 3. IT STARTS AND NEVER ENDS ─────────────────────────────────
      // A truncated file can play and then stop without an ended event, and
      // the queue would wait on this promise for the rest of the session:
      // Pi silent for good, and nothing anywhere saying why. The real
      // duration is known by now, so the line gets its own length and a
      // second and a half of grace.
      a.addEventListener("playing", () => {
        clearTimeout(giveUp)
        try { onStart?.() } catch {}
        const d = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 30
        clearTimeout(endTimer)
        endTimer = setTimeout(() => done(true), d * 1000 + 1500)
      })
      a.addEventListener("error", () => { absent.add(key); done(false) })
      a.src = url
      const pl = a.play()
      // A refusal here is the autoplay gate rather than a bad file, so the
      // line goes to the engine and the recording is not blamed for it.
      if (pl && pl.catch) pl.catch(() => done(false))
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
