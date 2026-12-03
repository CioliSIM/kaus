import { useEffect, useState } from "react"
import { L } from "./lang"
import { motion, AnimatePresence } from "framer-motion"

// ── WayOut ───────────────────────────────────────────────────────────────────
// The second exit.
//
// Measured, nothing in this app was fixed or sticky: every page put its way
// out in a pill at the very top and nowhere else. That is fine on a short
// page and a tax on a long one, and several of these are long. The home page
// runs past twelve thousand pixels, the map past six thousand, the longest
// chapter slide past four. A reader who gets to the bottom of one of those has
// to scroll the whole thing back up to leave, which charges them for having
// read to the end.
//
// It is deliberately not a navigation bar. A strip pinned across the top of a
// page whose whole design is one quiet column of reading would cost a band of
// every screen on every scroll, on a phone most of all. This appears only once
// the header is gone, carries the two moves a reader actually wants down
// there, and sits on the LEFT, because the coach overlay is pinned to the
// right and the two must never meet.
//
// `backLabel` is the same word the page's own pill uses, so the second exit is
// recognisably the same door rather than a new one. With no `onBack` it is
// just the way up, which is what the home page needs.
const MONO = { fontFamily: "'DM Mono',monospace" }
// The corner this pill occupies, as offsets from the bottom left, in the same
// numbers the style below uses. Kept here because the cover test has to ask
// about that corner even while nothing is drawn in it. Four points rather than
// one: measured on a phone, the coach's figure comes down over the pill's top
// edge and stops two pixels above its middle, so a single probe at the centre
// reported the corner clear while a reader could see the overlap.
const PROBES = [[26, 58], [76, 58], [26, 26], [76, 26]]

export default function WayOut({ backLabel = null, onBack = null, dark = false }) {
  const [show, setShow] = useState(false)
  // Measured on a phone: when the coach stops the lesson it puts a bar across
  // the whole bottom of the window, and its figure stands exactly where this
  // pill is. On a wide screen the bar is a centred column and the two never
  // meet, so hiding on every coach appearance would be wrong. The test is
  // therefore the real one rather than a guess about layout: ask the document
  // what is actually drawn at this pill's own centre, and stand down whenever
  // the answer is anything other than this pill. It costs one hit test, and it
  // holds for whatever else is ever pinned to the bottom of a screen.
  const [clear, setClear] = useState(true)

  useEffect(() => {
    // ── WHEN IT IS THERE, AND WHY IT IS NOT THERE WHILE YOU READ ──────────
    // It used to be on screen for the whole of every long page, and on a
    // phone the reading column is the full width of the window, so a 48px
    // disc pinned to the bottom left sits on the START of a line of prose:
    // the one place the eye comes back to. Reported as exactly that, a pill
    // covering a word while reading.
    //
    // There is no gutter to move it into on a phone, so the answer is not
    // where it sits but when. Scrolling DOWN is reading, and a reader who is
    // reading has not asked for the way out: the pill is gone. Scrolling UP
    // is looking for something, which on a long page is usually the way
    // back, so it comes straight in. And at the foot of the page it stays
    // put whichever way the last flick went, because the whole reason this
    // exists is the reader who got to the end and would otherwise have to
    // scroll the lot back up to leave.
    //
    // Six pixels of slack before a direction counts, so the small bounce at
    // the end of a flick does not read as a change of mind.
    let last = typeof window !== "undefined" ? window.scrollY : 0
    let up = false
    const read = () => {
      const y = window.scrollY
      if (y - last > 6) { up = false; last = y }
      else if (last - y > 6) { up = true; last = y }
      else if (Math.abs(y - last) > 6) { last = y }
      const doc = document.documentElement
      const atFoot = y + window.innerHeight > doc.scrollHeight - 90
      // One screen and a bit: far enough that the page's own pill has gone,
      // near enough that it is there the moment the reader has actually
      // left it.
      setShow(y > 560 && (up || atFoot))
    }
    read()
    window.addEventListener("scroll", read, { passive: true })
    window.addEventListener("resize", read)
    return () => {
      window.removeEventListener("scroll", read)
      window.removeEventListener("resize", read)
    }
  }, [])

  useEffect(() => {
    // The point is the corner this pill lives in, not the pill's own box: it
    // has to keep answering while the pill is down, and an unmounted element
    // has no box, which is how a first attempt at this got stuck hidden for
    // good. Ordinary page content behind the corner is not a reason to stand
    // down, since the pill is drawn over it anyway, so only a fixed or sticky
    // ancestor counts as cover.
    const check = () => {
      let covered = false
      for (const [dx, dy] of PROBES) {
        let n = document.elementFromPoint(dx, window.innerHeight - dy)
        while (n && n !== document.body) {
          if (n.dataset && n.dataset.wayout) break
          const pos = getComputedStyle(n).position
          if (pos === "fixed" || pos === "sticky") { covered = true; break }
          n = n.parentElement
        }
        if (covered) break
      }
      setClear(!covered)
    }
    check()
    // Polled as well as scrolled, because what covers this corner arrives on
    // its own schedule rather than on the reader's.
    const id = setInterval(check, 400)
    window.addEventListener("scroll", check, { passive: true })
    return () => { clearInterval(id); window.removeEventListener("scroll", check) }
  }, [])

  const reduce = typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches

  const ink2 = dark ? "#9e9080" : "#4a4540"
  const card = dark ? "#1a1714" : "#ffffff"
  // Two values of the same colour: the fill, which the border and the halo
  // are drawn in, and the deepened one the words are set in, because warm at
  // full strength does not clear the contrast bar as small text on paper.
  const warm = dark ? "#d4703a" : "#c8602a"
  const warmT = dark ? "#e4844a" : "#a84f20"
  const solo = !onBack

  const toTop = () => {
    try { window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }) }
    catch { window.scrollTo(0, 0) }
  }

  // How this is made noticeable, and how it is not. It is NOT a block of
  // colour: a solid warm lozenge in the corner of a page already built out of
  // warm cards is a stain on the reading rather than a control, and it was
  // tried and rejected on exactly those grounds. What makes a quiet thing
  // noticeable is movement, so the colour lives in the EDGE and the edge is
  // alive: a ring that opens out of the border and fades, every few seconds,
  // the way a thing taps you on the shoulder rather than shouting. The pill
  // itself stays the colour of the page's own cards, which is what lets the
  // text inside it stay readable.
  //
  // Nothing moves at all under prefers-reduced-motion: there the border is
  // simply thicker and the halo steady, which is the same message said once
  // instead of repeatedly.
  const ring = reduce ? null : (
    <motion.span aria-hidden="true"
      style={{ position: "absolute", inset: -2, borderRadius: 999,
               border: `2px solid ${warm}`, pointerEvents: "none" }}
      initial={{ opacity: 0.5, scale: 1 }}
      animate={{ opacity: [0.5, 0.5, 0, 0], scale: [1, 1.13, 1.2, 1] }}
      transition={{ duration: 3.2, times: [0, 0.35, 0.62, 1], repeat: Infinity,
                    ease: "easeOut" }}/>
  )

  return (
    <AnimatePresence>
      {show && clear && (
        <motion.div
          data-wayout="1"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.94 }}
          whileHover={reduce ? {} : { y: -2 }}
          transition={{ duration: 0.24, ease: [0.22, 0.61, 0.36, 1] }}
          style={{ position: "fixed", left: 16, zIndex: 140,
                   bottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}>
          <div style={{ position: "relative" }}>
            {ring}
            <motion.div
              animate={reduce ? {} : {
                boxShadow: [
                  `0 8px 22px rgba(26,24,20,0.14), 0 0 0 0 ${warm}00`,
                  `0 8px 22px rgba(26,24,20,0.14), 0 0 16px 2px ${warm}59`,
                  `0 8px 22px rgba(26,24,20,0.14), 0 0 0 0 ${warm}00`,
                ],
              }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
              style={{ display: "flex", alignItems: "stretch", overflow: "hidden",
                       // Not flat white inside: the same wash every card in
                       // this app carries, so the pill belongs to the page it
                       // is floating over rather than sitting on it.
                       background: dark ? `linear-gradient(145deg, ${warm}2a, ${card} 66%)`
                                        : `linear-gradient(145deg, ${warm}1c, ${card} 66%)`,
                       border: `2px solid ${warm}`, borderRadius: 999,
                       boxShadow: `0 8px 22px rgba(26,24,20,0.14), 0 0 14px 1px ${warm}40` }}>
              {onBack && (
                <motion.button onClick={onBack} whileTap={reduce ? {} : { scale: 0.97 }}
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.55rem",
                           background: "none", border: "none", cursor: "pointer",
                           color: warmT, fontFamily: "'Fraunces',serif", fontWeight: 800,
                           fontSize: "1.04rem", letterSpacing: "-0.01em",
                           padding: "0 1.25rem", minHeight: 48 }}>
                  <span aria-hidden="true" style={{ ...MONO, fontSize: "0.95rem" }}>&larr;</span>
                  {backLabel}
                </motion.button>
              )}
              <motion.button onClick={toTop} aria-label={L("Back to the top of the page", "Torna in cima alla pagina")}
                whileTap={reduce ? {} : { scale: 0.94 }}
                style={{ cursor: "pointer", minHeight: 48, width: solo ? 48 : 46,
                         display: "grid", placeItems: "center", background: "none",
                         borderTop: "none", borderRight: "none", borderBottom: "none", color: warmT,
                         borderLeft: solo ? "none" : `1.5px solid ${warm}44` }}>
                <span aria-hidden="true" style={{ fontSize: "1.2rem", lineHeight: 1,
                                                  fontWeight: 700 }}>&uarr;</span>
              </motion.button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
