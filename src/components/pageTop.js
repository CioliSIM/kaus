// ── One scroll authority ─────────────────────────────────────────────────────
// Every place in this app that puts a new page in front of the reader calls
// this, and nothing else resets the scroll on its own. There used to be five
// systems doing it: a loop in App.jsx on screen change, a loop in Module.jsx
// on slide change, a per-slide effect inside thirteen of the twenty-two
// chapters, a reveal anchor that could outlive the slide it measured, and a
// hundred and fifty smooth scrolls that any other scroll cancelled in flight.
// They did not agree, and what a reader got was whichever one happened to run
// last.
//
// The 46 `setView` calls across the chapters were the gap nothing covered at
// all: a chapter changing between its landing screen, its slides and its
// practice is changing the page without changing the slide, so neither loop
// ever ran and the reader arrived at the new page still scrolled down the old
// one.
//
// WHY IT IS A LOOP AND NOT ONE scrollTo. A slide is still growing when it
// mounts: fonts land, images decode, framer-motion settles. A single
// scrollTo fires against a page that is a fraction of its final height and
// is then undone by the growth. So the hold watches the document height and
// lets go only once that height has been unchanged for eight frames.
//
// WHY IT HAS A FLOOR AS WELL AS A CEILING. Measured: the height can be
// stable for eight frames while a trackpad is still spending the inertia of
// the scroll that brought the reader down to the control they pressed. A
// loop that lets go in that gap leaves them wherever the tail put them, and
// there is nothing left running to correct it.
//
// WHY A WHEEL DOES NOT STOP IT IMMEDIATELY. That same tail is a wheel event.
// Cancelling on the first one handed the decision to inertia from before the
// press. What cancels is DISTANCE: inertia decays and rarely travels far
// inside the window, while a reader who means to scroll the new page passes
// the threshold in a single flick. A key or a finger going down is
// unambiguous and stops it at once.
// ── Only one hold runs at a time ─────────────────────────────────────────────
// A single slide change can call in here more than once: the Continue button
// calls it, and the chapter's own onSlideChange calls it a frame later. Both
// aim at the same place so they never disagreed, but each one armed its own
// wheel, touchstart and keydown listeners, and only its own stop() took them
// off again. Holds therefore stacked, and a cancel meant for the newest one
// was being spent on the oldest. A new hold now ends the one before it, so
// there is exactly one loop and exactly one set of listeners at any moment.
//
// AND A SLIDE CHANGE OUTRANKS A PANEL. The two holds were peers: whichever
// started last won. A slide that mounts anything calling scrollElementToTop
// therefore cancelled the arrival mid-flight and left the reader partway
// down a page they had never seen, with the title and the opening lines
// above them. Simone, on exactly that: "io entrando in questa slide dalla
// precedente non vedo le scritte iniziali, titolo e la prima intro". A page
// hold now holds the floor for its first 900ms and an element hold started
// inside that window does not run at all. The reverse is unchanged: a slide
// change always takes the scroll off a panel, because the panel belongs to
// the slide being left.
// ── One answer to "should this glide" ────────────────────────────────────────
// The holds above move the page with behavior:"instant", but eight other
// places in the app glide it: the home page's own anchors, the slide path,
// the part strip, onboarding, one chapter. A glide is the kind of motion
// prefers-reduced-motion exists for, and a long one across a tall page is
// worse for a reader who gets motion sick than any of the small transitions
// on the page. Each of those call sites asked for "smooth" unconditionally,
// so the setting did nothing for them. They all ask here now, and a reader
// who has asked their system for less motion is simply put where they were
// going.
export function glide() {
  try {
    if (typeof window !== "undefined" && window.matchMedia
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "instant"
  } catch {}
  return "smooth"
}

let activeHold = null
let activeKind = null
let activeBorn = 0

// ── Room to put the last stretch at the top ──────────────────────────────────
// A seam near the end of a slide CANNOT be scrolled to the top of the screen:
// the browser stops at the bottom of the document, and whatever is left over
// stays above the reader. On the end-behaviour slide that shortfall was 130px
// of the previous example sitting over the new one, which is what a reader
// reads as "it did not scroll". Simone: "non c'è alcuno scroll up, il che è
// fastidioso".
//
// Nothing about the seam can fix that; the page is simply not long enough. So
// the hold below measures the shortfall and lends the document exactly that
// many pixels of empty tail, no more, through one spacer kept at the end of
// the body. It is cleared whenever a new page arrives, so it never
// accumulates and a reader who scrolls to the bottom of a settled slide finds
// the same nothing they always did.
const TAIL_ID = "kaus-scroll-tail"
function tailEl(make) {
  if (typeof document === "undefined") return null
  let el = document.getElementById(TAIL_ID)
  if (!el && make) {
    el = document.createElement("div")
    el.id = TAIL_ID
    el.setAttribute("aria-hidden", "true")
    el.style.cssText = "height:0;pointer-events:none;flex-shrink:0"
    document.body.appendChild(el)
  }
  return el
}
function clearTail() {
  const el = tailEl(false)
  if (el) el.style.height = "0px"
}
// THE SCROLL TAIL IS GONE. It was a spacer appended to the body so a seam
// pressed near the foot of a short slide could still bring itself to the
// top of the screen. The cost only showed up when it was measured: the
// spacer stayed load-bearing after everything had settled, and the reader
// could scroll past the end of two Polynomials slides into 419px and 111px
// of nothing. scrollElementToTop now stops at the real end of the page
// instead, which on a short slide shows the reader exactly the same
// content. `clearTail` survives to take down a spacer left in the DOM by a
// build that still had one.

export function scrollPageToTop() {
  if (typeof window === "undefined") return
  let raf = 0, done = false, lastH = -1, stable = 0, wheeled = 0
  let onWheel = null
  const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
  const born = clock()
  const ceiling = born + 2500
  const stop = () => {
    if (done) return
    done = true
    if (activeHold === stop) { activeHold = null; activeKind = null }
    cancelAnimationFrame(raf)
    window.removeEventListener("wheel", onWheel)
    window.removeEventListener("touchstart", stop)
    window.removeEventListener("keydown", stop)
  }
  const put = () => {
    if (done) return
    // A new page owes nothing: whatever tail the last slide's seams needed
    // goes back before the height is measured.
    clearTail()
    try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }) }
    catch { window.scrollTo(0, 0) }
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0
    const h = document.documentElement.scrollHeight
    if (h === lastH) stable++
    else { lastH = h; stable = 0 }
    const settled = stable >= 8 && clock() - born > 450
    if (!settled && clock() < ceiling) raf = requestAnimationFrame(put)
    else stop()
  }
  // A GRACE WINDOW BEFORE A WHEEL COUNTS. The reader scrolled down to reach
  // the control they just pressed, and on a trackpad that scroll is still
  // spending its momentum when the press lands. Those events are the tail of
  // a gesture that finished, not a reader asking to stay where they are, and
  // 120px of tail is nothing on a trackpad. So nothing cancels on the wheel
  // for the first 300ms; after that the threshold is what it was, and a
  // reader who means to scroll passes it in one flick. A finger or a key
  // going down is unambiguous and still stops it at once.
  onWheel = (e) => {
    if (clock() - born < 300) return
    wheeled += Math.abs((e && e.deltaY) || 0)
    if (wheeled > 120) stop()
  }
  if (activeHold) activeHold()
  activeHold = stop
  activeKind = "page"
  activeBorn = born
  window.addEventListener("wheel", onWheel, { passive: true })
  window.addEventListener("touchstart", stop, { passive: true, once: true })
  window.addEventListener("keydown", stop, { once: true })
  put()
  return stop
}

// ── Hold one panel at the top of the screen ──────────────────────────────────
// A SECOND KIND OF NEW PAGE. Some presses hand the reader a new task without
// leaving the slide: the next deal of the shading game, the next interval to
// build. scrollPageToTop is wrong for those, because it drags the reader up
// through the chapter header and a page they read five minutes ago. Simone,
// on "Next interval": "non va bene che appena premo next interval tu mi fai
// uno scroll up completo fino a sopra la pagina, la pagina la avevo già
// vista, non ha senso rivederla".
//
// What they want is the new task at the top of the screen and nothing above
// it. Same machinery as scrollPageToTop, for the same reason: the panel is
// still growing when the press lands, so one scrollTo against a half-built
// figure puts the reader in the wrong place and nothing is left running to
// correct it. The loop re-reads the element's own position each frame and
// lets go once the document height has been still for eight frames.
export function scrollElementToTop(el, gap = 12) {
  if (typeof window === "undefined" || !el) return
  // A page hold that has just started is an arrival at a slide the reader
  // has not seen. Nothing inside that slide gets to move them off its first
  // line while it is still landing.
  const now = (typeof performance !== "undefined" ? performance.now() : Date.now())
  if (activeKind === "page" && now - activeBorn < 900) return () => {}
  let raf = 0, done = false, lastH = -1, stable = 0, wheeled = 0
  let onWheel = null
  const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
  const born = clock()
  const ceiling = born + 2000
  const stop = () => {
    if (done) return
    done = true
    if (activeHold === stop) { activeHold = null; activeKind = null }
    cancelAnimationFrame(raf)
    window.removeEventListener("wheel", onWheel)
    window.removeEventListener("touchstart", stop)
    window.removeEventListener("keydown", stop)
  }
  const put = () => {
    if (done) return
    if (!el.isConnected) { stop(); return }
    const want = el.getBoundingClientRect().top + window.scrollY - gap
    // NO MORE BORROWING. The page used to be extended with an invisible
    // spacer whenever a seam could not reach the top of the screen, so
    // that it always could. Measured afterwards: on two Polynomials
    // slides the spacer was still load-bearing once everything had
    // settled, which means the reader could scroll to the bottom and find
    // 419px and 111px of nothing under the last thing on the slide, with
    // the chapter apparently continuing into a blank band.
    //
    // The premise was wrong. A seam that cannot reach the top is a seam
    // near the foot of a short page, and on a short page everything below
    // the seam is already on screen: there is nothing the extra scroll
    // would reveal. Going as far as the real page allows shows exactly
    // the same thing and invents no empty space to fall into.
    const reach = document.documentElement.scrollHeight - window.innerHeight
    const top = Math.max(0, Math.min(want, reach))
    try { window.scrollTo({ top, left: 0, behavior: "instant" }) }
    catch { window.scrollTo(0, top) }
    const h = document.documentElement.scrollHeight
    if (h === lastH) stable++
    else { lastH = h; stable = 0 }
    const settled = stable >= 8 && clock() - born > 280
    if (!settled && clock() < ceiling) raf = requestAnimationFrame(put)
    else stop()
  }
  // A GRACE WINDOW BEFORE A WHEEL COUNTS. The reader scrolled down to reach
  // the control they just pressed, and on a trackpad that scroll is still
  // spending its momentum when the press lands. Those events are the tail of
  // a gesture that finished, not a reader asking to stay where they are, and
  // 120px of tail is nothing on a trackpad. So nothing cancels on the wheel
  // for the first 300ms; after that the threshold is what it was, and a
  // reader who means to scroll passes it in one flick. A finger or a key
  // going down is unambiguous and still stops it at once.
  onWheel = (e) => {
    if (clock() - born < 300) return
    wheeled += Math.abs((e && e.deltaY) || 0)
    if (wheeled > 120) stop()
  }
  if (activeHold) activeHold()
  activeHold = stop
  activeKind = "element"
  activeBorn = born
  window.addEventListener("wheel", onWheel, { passive: true })
  window.addEventListener("touchstart", stop, { passive: true, once: true })
  window.addEventListener("keydown", stop, { once: true })
  put()
  return stop
}

// `scrollToNewContent` lived here: a two-stage anchor that photographed the
// page at the moment of a press and, two frames later, put the reader on the
// first element that had not been there before. It existed for the Continue
// buttons that opened the next stretch of a slide. Those buttons are gone:
// a slide is one page that grows downward now, and the only press that
// changes the page is the one that changes the slide, which belongs to
// scrollPageToTop.
