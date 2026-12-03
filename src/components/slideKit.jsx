// ── slideKit ────────────────────────────────────────────────────────────────
// The visual vocabulary the later chapters invented and the early ones never
// got. Combinatorics, Probability and Number Theory grew a handful of shapes
// that make a slide feel alive, and each one was written out by hand where it
// was needed. Quadratics, Inequalities and the rest were built before those
// shapes existed, so they are the same mathematics dressed as a document:
// grey instruction boxes, plain-text names, one accent used sparingly.
//
// Copying the markup across would spread it; naming it makes it a system any
// chapter can adopt with one import. Every shape in here earns its place for
// a reason that is about reading, not decoration, and one of them was
// removed for failing that test: see the note above Upshot.
import { L } from "./lang"
import { useRef, useState, useEffect } from "react"
import { motion } from "framer-motion"
import { litText, whiteOn } from "./textSafe"
import { scrollElementToTop } from "./pageTop"

// The accent as TEXT. A hue that works as a fill can measure under 4.5:1 as
// type, and which ones do depends on the theme, so the shared table answers
// it and the raw hue is the fallback for anything it does not know.
const TXT = (c, dark) => litText(c, dark) || c

// ── Stage ───────────────────────────────────────────────────────────────────
// A playground with a solid coloured bar across its head. The bar does one
// job that a border cannot: it says, before the reader has read anything,
// that what is inside is a thing to USE rather than a thing to read, and the
// label on it says which step they are on. A card with the same background
// as the page announces nothing.
export function Stage({ accent, dark, label, right, children, style }) {
  return (
    <div style={{ borderRadius: 16, overflow: "hidden", marginBottom: "0.9rem",
      border: `2px solid ${accent}55`,
      boxShadow: dark ? `0 8px 32px ${accent}22` : `0 6px 24px ${accent}12`,
      ...style }}>
      <div style={{ background: dark
          ? `linear-gradient(135deg, ${accent}44, ${accent}88)`
          : `linear-gradient(135deg, ${accent}, ${accent}cc)`,
        padding: "0.65rem 1.2rem", display: "flex",
        justifyContent: "space-between", alignItems: "center", gap: "0.8rem" }}>
        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.95rem",
          color: "rgba(255,255,255,0.78)" }}>{label}</div>
        {right != null && (
          <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "1.05rem",
            fontWeight: 700, color: "rgba(255,255,255,0.92)" }}>{right}</div>
        )}
      </div>
      <div style={{ padding: "1rem 1.2rem 1.1rem" }}>{children}</div>
    </div>
  )
}

// ── Chip ────────────────────────────────────────────────────────────────────
// A named thing, in its own colour, with its initial in a filled disc. The
// point is not that it is pretty: once a thing has a colour it can be
// referred to by that colour everywhere else on the slide, in the diagram and
// in the prose, and the reader stops having to hold a mapping in their head.
// The disc carries white type, so the fill is taken to a weight that can
// carry it rather than used raw.
export function Chip({ color, badge, label, dark, dim = false, onClick, selected = false }) {
  const Box = onClick ? motion.button : "div"
  const extra = onClick ? { whileHover: { y: -2 }, whileTap: { scale: 0.97 }, onClick } : {}
  return (
    <Box {...extra} style={{
      display: "flex", alignItems: "center", gap: "0.35rem",
      padding: "0.35rem 0.7rem", borderRadius: 8,
      background: dim ? "transparent" : (dark ? `${color}20` : `${color}14`),
      border: `${selected ? 2 : 1.5}px solid ${color}${selected ? "" : "55"}`,
      opacity: dim ? 0.45 : 1,
      cursor: onClick ? "pointer" : "default", font: "inherit", textAlign: "left" }}>
      {badge != null && (
        <div style={{ width: 24, height: 24, borderRadius: "50%", flexShrink: 0,
          background: whiteOn(color), display: "flex", alignItems: "center",
          justifyContent: "center", fontFamily: "'DM Mono',monospace",
          fontSize: "max(12.4px, 0.85rem)", color: "#fff", fontWeight: 700 }}>{badge}</div>
      )}
      <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.95rem",
        color: TXT(color, dark), fontWeight: 700 }}>{label}</span>
    </Box>
  )
}

export function ChipRow({ children, style }) {
  return <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap",
    marginBottom: "0.9rem", ...style }}>{children}</div>
}

// ── TwoTone ─────────────────────────────────────────────────────────────────
// A headline in two voices: the setup in ink, the turn in the accent. One
// long line in one colour is read as a label and skimmed. Split at the point
// where the sentence changes direction and the second half is read, because
// the colour change is a beat.
export function TwoTone({ first, second, dark, accent, ink, size = "1.9rem", style }) {
  return (
    <div style={{ fontFamily: "'Fraunces',serif", fontSize: size, fontWeight: 800,
      lineHeight: 1.22, letterSpacing: "-0.015em", marginBottom: "0.7rem", ...style }}>
      <span style={{ color: ink }}>{first}</span>
      {second != null && <><br/><span style={{ color: TXT(accent, dark) }}>{second}</span></>}
    </div>
  )
}

// ── Tinted ──────────────────────────────────────────────────────────────────
// The instruction box, in the accent's own tint rather than in grey. A grey
// panel beside coloured work reads as a disclaimer; the same panel tinted
// reads as part of the same thought. The left rule stays, because it is what
// marks it as an aside rather than the body.
export function Tinted({ accent, dark, children, style, kicker }) {
  return (
    <div style={{ borderRadius: 12, padding: "0.85rem 1.05rem",
      background: dark ? `${accent}14` : `${accent}0b`,
      borderLeft: `4px solid ${accent}`, marginBottom: "0.9rem", ...style }}>
      {kicker && (
        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.8rem)", fontWeight: 800,
          letterSpacing: "0.12em", textTransform: "uppercase",
          color: TXT(accent, dark), marginBottom: "0.35rem" }}>{kicker}</div>
      )}
      {children}
    </div>
  )
}

// ── StatRow ─────────────────────────────────────────────────────────────────
// The single biggest difference between a chapter that feels alive and one
// that does not is whether the numbers are ON the slide or described in a
// sentence. Measured across the app: the chapters that read as designed carry
// about 5.8 display numerals a slide, the early ones about 1.7, and the gap is
// almost entirely this shape. A fact gets a box, a symbol, the number itself
// at a size you cannot skim past, and a caption under it in small type. The
// caption is allowed to be quiet BECAUSE the number above it is loud: that is
// the one place muted text is doing its job rather than hiding a payoff.
export function StatRow({ items, accent, dark, cols, style }) {
  const n = cols || (items.length <= 2 ? items.length : 2)
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${n}, 1fr)`,
      gap: "0.55rem", marginBottom: "0.95rem", ...style }}>
      {items.map((it, i) => (
        <div key={i} style={{ borderRadius: 12, padding: "0.7rem 0.6rem",
          textAlign: "center", background: dark ? `${it.color || accent}1e` : `${it.color || accent}14`,
          border: `1.5px solid ${it.color || accent}5e` }}>
          {it.icon && <div style={{ fontSize: "1.15rem", lineHeight: 1,
            marginBottom: "0.3rem" }}>{it.icon}</div>}
          <div style={{ fontFamily: "'DM Mono',monospace", fontSize: it.small ? "1.25rem" : "1.6rem",
            fontWeight: 800, lineHeight: 1.1, color: TXT(it.color || accent, dark) }}>{it.value}</div>
          {/* 1.03rem, not 0.86rem. These labels are not micro-labels: they
              are short sentences saying what the number above them is
              ("c, the number your hand is moving"), and at 13.8px they were
              the smallest prose anywhere in a chapter. The uppercase mono
              eyebrows elsewhere can be small because they are two words and
              all caps; this is neither. */}
          <div style={{ fontSize: "1.03rem", lineHeight: 1.35, marginTop: "0.25rem",
            color: dark ? "rgba(255,255,255,0.62)" : "#4a4540" }}>{it.label}</div>
        </div>
      ))}
    </div>
  )
}

// ── Upshot ── ──────────────────────────────────────────────────────────────
// THERE USED TO BE A COMPONENT HERE CALLED `Proves`: three columns printed
// ABOVE a playground reading "Change", "Watch" and "It proves". It was
// written as guidance and it read as a manual. Being told what to change
// before you have seen what there is to change does not help, it replaces
// the discovery with a summary of the discovery, and the third column in
// particular handed over the one idea the toy existed to produce, so by the
// time the reader touched anything there was nothing left to find.
//
// This is what replaces it, and the difference is not only the markup. It
// sits UNDER the playground, it arrives when the reader scrolls past rather
// than being there from the start, and it is written in the past tense, as
// a thing that just happened. The reader plays first and is explained to
// afterwards.
//
// One load-bearing phrase per upshot is marked with <Hi>, so the sentence
// has a place for the eye to land instead of being an even wall of serif.
export function Upshot({ accent, dark, ink, label, children, style }) {
  if (label == null) label = L("so that is what just happened", "ecco cosa è appena successo")
  const col = accent || "#6030c0"
  const fg = ink || (dark ? "#e8e0d4" : "#1a1814")
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }} transition={{ duration: 0.45, ease: "easeOut" }}
      style={{ position: "relative", marginBottom: "1rem", borderRadius: 16, overflow: "hidden",
        background: dark ? `${col}1c` : `${col}0f`,
        border: `1.5px solid ${col}3d`,
        boxShadow: dark ? `0 10px 30px ${col}1f` : `0 8px 24px ${col}14`,
        ...style }}>
      {/* The accent bar is the only fully saturated thing in the block: it
          marks the whole passage as one voice without tinting the type. */}
      <div aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0,
        width: 5, background: col }}/>
      <div style={{ padding: "0.9rem 1.15rem 1.05rem 1.5rem" }}>
        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.9rem", fontWeight: 800,
          letterSpacing: "0.13em", textTransform: "uppercase", color: TXT(col, dark),
          marginBottom: "0.45rem" }}>{label}</div>
        <div style={{ fontFamily: "'Fraunces',serif", fontSize: "clamp(1.24rem,4.1vw,1.42rem)",
          fontWeight: 600, color: fg, lineHeight: 1.58 }}>{children}</div>
      </div>
    </motion.div>
  )
}

// ── Hi ── ──────────────────────────────────────────────────────────────────
// The marked phrase inside an Upshot.
//
// WHAT WAS WRONG WITH IT. The tint was painted as a 0.36em band positioned
// at 86% down the line, which is to say a stripe lying across the bottom of
// the words and the descenders. Simone: "è come fosse evidenziata ma male".
// He is right: at that height it is neither an underline nor a highlight,
// it reads as a smudge the text happens to be sitting in, and the lower
// half of a g or a p disappears into it.
//
// A highlight either covers the line or it does not exist. This one covers
// the whole line box at a lighter tint, sits on a rule in the accent that
// gives it an edge to be deliberate about, and carries a little horizontal
// padding so the first and last letters are not flush against the colour.
// Still painted as a background rather than an absolutely positioned bar,
// because a phrase that wraps has to carry its own highlight on both lines,
// and `box-decoration-break: clone` is what makes the padding and the rule
// repeat on the second one instead of being drawn once around the pair.
export function Hi({ accent, dark, children }) {
  const col = accent || "#6030c0"
  const tint = dark ? `${col}2e` : `${col}1c`
  return (
    <span style={{ fontWeight: 800, color: TXT(col, dark),
      background: tint,
      borderBottom: `2px solid ${col}`,
      padding: "0.06em 0.26em", borderRadius: "4px 4px 2px 2px",
      WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone" }}>{children}</span>
  )
}

// ── FormulaCard ─────────────────────────────────────────────────────────────
// The result, parked. A formula written inline in a paragraph is read as part
// of the sentence and forgotten with it; the same formula on its own ground,
// at size, in the accent, with one bold line saying what it means, is the
// thing the reader comes back to when they scroll up. `reach` is the second
// paragraph: when to actually use it, which is the part a textbook omits.
export function FormulaCard({ formula, says, reach, accent, dark, ink, style }) {
  return (
    <div style={{ borderRadius: 14, padding: "1.1rem 1.2rem", textAlign: "center",
      background: dark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
      marginBottom: "0.9rem", ...style }}>
      <div style={{ fontFamily: "'Fraunces',serif", fontSize: "1.95rem", fontWeight: 700,
        lineHeight: 1.25, color: TXT(accent, dark), marginBottom: "0.5rem" }}>{formula}</div>
      {says && <div style={{ fontSize: "1.1rem", fontWeight: 600, lineHeight: 1.5,
        color: ink, marginBottom: reach ? "0.75rem" : 0 }}>{says}</div>}
      {reach && <div style={{ fontSize: "1.02rem", lineHeight: 1.65, color: ink }}>{reach}</div>}
    </div>
  )
}

// ── Seam ────────────────────────────────────────────────────────────────────
// THE JOIN BETWEEN THE PARTS OF A SLIDE, and the thing that decides where the
// reader's eye is when the next part arrives. It replaces a small pill that
// did neither job well. Simone, on that pill: "ci sono cose molto migliori
// rispetto a questi piccoli tasti", and on pressing one: "mi ha portato nel
// punto più basso di questa slide, non c'è stato il minimo scroll up".
//
// Two things were wrong and they are the same thing. The pill was a chip the
// width of its own words, so a page eight thousand pixels long was joined by
// something smaller than a sentence; and pressing it moved nothing, which is
// correct only if the new part opens inside the screen the reader is already
// looking at. It does not: the part that opens is usually taller than the
// viewport, so a reader who presses at the bottom of the page stays at the
// bottom of the page with the new material entirely below them.
//
// So the seam is now a band the full width of the column, with a spine, a
// kicker saying what is coming and an arrow that asks to be pressed, and the
// press puts the band itself at the top of the screen. The reader lands on
// the join, with everything that just opened laid out beneath it. Pressed,
// the band becomes a milestone: a filled check, the name of the part that is
// now behind them, and a thread running on down the page, so a long slide
// reads as a route with marked stages rather than as one undivided scroll.
export function Seam({ dark, accent, label, kicker, done, onClick,
                       step, of, style }) {
  const col = accent || "#c8602a"
  const ink = dark ? "#e8e0d4" : "#1a1814"
  const ink2 = dark ? "#9e9080" : "#4a4540"
  const ref = useRef(null)
  if (kicker == null) kicker = L("Next up", "Poi")

  if (done) return (
    <div ref={ref} data-seam="done" style={{ display:"flex", alignItems:"center", gap:"0.7rem",
      margin:"1.45rem 0 1rem", ...style }}>
      <span aria-hidden="true" style={{ flexShrink:0, width:26, height:26,
        borderRadius:26, display:"inline-flex", alignItems:"center",
        justifyContent:"center", background:col, color:"#fff",
        fontSize:"0.9rem", fontWeight:800, lineHeight:1 }}>✓</span>
      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem",
        fontWeight:800, letterSpacing:"0.1em", textTransform:"uppercase",
        color:ink2, lineHeight:1.3, minWidth:0 }}>{label}</span>
      <span aria-hidden="true" style={{ flex:1, height:1.5, borderRadius:1,
        background: dark ? `${col}33` : `${col}2a` }}/>
    </div>
  )

  return (
    /* data-seam marks THIS control as a staging band and nothing else.
       `data-hold` cannot do that job: it means "do not move the page on
       this press" and is worn by degree chips, slider handles and reveal
       buttons all over the project, so a probe looking for the stages of a
       slide through data-hold reads a row of x¹ x² x³ x⁴ chips as four
       stages offered at once. */
    <motion.button ref={ref} data-hold="" data-seam="" type="button"
      initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }}
      whileHover={{ y:-2, boxShadow:`0 10px 30px ${col}3d` }} whileTap={{ scale:0.985 }}
      onClick={() => {
        if (onClick) onClick()
        // After the press, not before: the block that opens has to exist
        // before anything can be measured. scrollElementToTop keeps
        // re-reading this band's position until the document height stops
        // changing, which is what makes it land correctly on a part that
        // mounts a graph or an animation.
        //
        // ref.current is read INSIDE the second frame, never captured here.
        // The press turns this band into its done state, which is a
        // different element: a reference taken now points at the button
        // React is about to unmount, and scrollElementToTop drops a
        // disconnected element on its first tick. Two frames is React's
        // commit plus the browser's layout, after which the ref holds the
        // milestone that replaced it.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const el = ref.current
          if (el) scrollElementToTop(el, 12)
        }))
      }}
      style={{ display:"flex", alignItems:"center", gap:"0.9rem", width:"100%",
        textAlign:"left", cursor:"pointer", margin:"1.45rem 0 0.4rem",
        padding:"0.95rem 1.05rem 0.95rem 0.9rem", borderRadius:16,
        borderTop:`2px solid ${col}66`, borderRight:`2px solid ${col}66`,
        borderBottom:`2px solid ${col}66`, borderLeft:`6px solid ${col}`,
        background: dark
          ? `linear-gradient(100deg, ${col}26, ${col}0e)`
          : `linear-gradient(100deg, ${col}18, ${col}07)`,
        boxShadow:`0 4px 18px ${col}22`, transition:"box-shadow 0.2s",
        ...style }}>
      <span style={{ flex:1, minWidth:0 }}>
        <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
          fontSize:"max(12.4px, 0.84rem)", fontWeight:800, letterSpacing:"0.14em",
          textTransform:"uppercase", color:TXT(col, dark),
          marginBottom:"0.22rem" }}>
          {kicker}{step && of ? ` · ${step} ${L("of", "di")} ${of}` : ""}
        </span>
        <span style={{ display:"block", fontFamily:"'Fraunces',serif",
          fontSize:"1.38rem", fontWeight:800, color:ink, lineHeight:1.3,
          letterSpacing:"-0.01em" }}>{label}</span>
      </span>
      {/* The arrow is a target in its own right, not a glyph at the end of a
          line: at 44px it is the size a thumb expects, and it is the only
          moving thing on a page that has stopped. */}
      <motion.span aria-hidden="true"
        animate={{ y:[0,4,0] }}
        transition={{ duration:1.5, repeat:Infinity, ease:"easeInOut" }}
        style={{ flexShrink:0, width:44, height:44, borderRadius:44,
          display:"inline-flex", alignItems:"center", justifyContent:"center",
          background:col, color:"#fff", fontSize:"1.3rem", fontWeight:800,
          lineHeight:1, boxShadow:`0 4px 14px ${col}55` }}>↓</motion.span>
    </motion.button>
  )
}

// ── useFigK / figPx ─────────────────────────────────────────────────────────
// FIGURE TEXT HAS A SIZE ON SCREEN, NOT IN THE VIEWBOX.
// A hand-drawn figure picks a viewBox once and then gets whatever width the
// card has. A figure drawn 420 units wide and shown 254px wide prints every
// label at 0.60 of the number written in the source, so a 15 arrives as a 9
// and the label has stopped being a word. The wide chapters were measured at
// 360px and forty labels came back between 9.1 and 11.5px.
//
// Raising the numbers in the source is the wrong fix twice over: it is a
// guess at one width, and it makes the same label oversized on a tablet.
// These two helpers let a figure ask for a size in SCREEN PIXELS and get it
// at any width, which is what the shared Axes already does for tick labels.
//
//   const fig = useRef(null), k = useFigK(fig)
//   <svg ref={fig} viewBox="0 0 420 260">
//     <text fontSize={figPx(12.2, k, 12)}>strike price</text>
//
// k is how many viewBox units one screen pixel is worth. Attach the ref to
// the <svg> itself or to any node inside it.
// THE FIRST VERSION OF THIS READ NOTHING AND SAID SO QUIETLY.
// It resolved ref.current once, and a figure that mounts a frame later than
// its component, or a card that is still 0px wide when the effect runs, left
// it holding null with no reason to look again: every label came back at the
// size written in the source and the measurement had silently done nothing.
// So the node is resolved again on EVERY read, the first second is spent
// retrying frame by frame until a width exists, and the observer rebinds
// itself if the figure it was watching has been swapped for another.
export function useFigK(ref) {
  const [k, setK] = useState(1)
  useEffect(() => {
    let ro = null, watched = null, raf = 0, timer = 0, frames = 0, dead = false, done = false
    const node = () => {
      const el = ref && ref.current
      if (!el) return null
      return el.tagName === "svg" ? el : el.ownerSVGElement
    }
    const read = () => {
      const svg = node()
      if (!svg) return false
      if (ro && watched !== svg) {
        try { ro.disconnect(); ro.observe(svg) } catch {}
        watched = svg
      }
      try {
        const vb = svg.viewBox && svg.viewBox.baseVal
        const r = svg.getBoundingClientRect()
        if (!vb || !vb.width || r.width < 1) return false
        const next = vb.width / r.width
        setK(p => (Math.abs(p - next) > 0.02 ? next : p))
        return true
      } catch { return false }
    }
    const settle = () => {
      const svg = node()
      if (!svg || ro || typeof ResizeObserver === "undefined") return
      ro = new ResizeObserver(read)
      ro.observe(svg)
      watched = svg
    }
    const hunt = () => {
      if (dead || done) return
      if (read()) { done = true; settle(); stopHunt(); return }
      // The first second is checked frame by frame, because most figures are
      // there within one. After that a quarter-second tick keeps looking, for
      // the ones that arrive on a reveal or a tab the reader has not opened
      // yet. Either way the hunt ends the moment there is a number.
      if (frames++ < 60) { raf = requestAnimationFrame(hunt); return }
      if (!timer) timer = setInterval(hunt, 250)
    }
    const stopHunt = () => {
      if (raf) { cancelAnimationFrame(raf); raf = 0 }
      if (timer) { clearInterval(timer); timer = 0 }
    }
    hunt()
    const onResize = () => read()
    window.addEventListener("resize", onResize)
    return () => {
      dead = true
      stopHunt()
      if (ro) ro.disconnect()
      window.removeEventListener("resize", onResize)
    }
  }, [ref])
  return k
}

// The size to write into the figure so the label lands at `px` on screen.
// It never goes below what the drawing asked for, so a wide screen keeps the
// original hierarchy, and never above 1.9× it, so a very narrow one does not
// promote a caption into a headline and push it through its own frame.
//
// THE FLOOR WAS ON THE WRONG NUMBER. `Math.max(b, …)` floors the value
// WRITTEN INTO THE FILE, and the number the reader sees is that value times
// k. On a wide screen k is above 1 and the floor is harmless. On a narrow
// one k is below 1: at 320 a figure drawn in a 420-unit viewBox inside a
// 276px card has k = 0.66, so a label asked for at 13 was returned as 13 and
// rendered at 8.6. ux/slideclip.mjs found fifty-odd of them across the
// chapters, all invisible to ux/allslides.mjs, which measures at 390 where
// the same labels scrape over the line. The floor belongs on the RENDERED
// size: below it, the value written into the file is whatever lands on
// SVG_FLOOR, capped at 2.6× what the drawing asked for so that an extremely
// narrow card cannot turn a tick into a headline.
export const SVG_FLOOR = 11.5
export function figPx(px, k, base) {
  const b = base == null ? px : base
  const kk = Number.isFinite(k) && k > 0 ? k : 1
  const want = px * kk
  let out = Math.max(b, Math.min(b * 1.9, want))
  if (out * kk < SVG_FLOOR) out = Math.min(b * 2.6, SVG_FLOOR / kk)
  return Math.round(out * 10) / 10
}


// ── neg ─────────────────────────────────────────────────────────────────────
// A MINUS SIGN IS NOT A HYPHEN.
// The shared Axes prints its negative ticks with U+2212 and has done since
// the frames went in, but a figure that interpolates a number straight into
// a label prints whatever JavaScript gives it, which is U+002D: shorter,
// thinner, sitting lower, and in the same picture as the axis that does it
// properly. Measured across all 196 slides, 32 labels and sentences were
// printing the wrong one. `neg` takes a number or a string and returns it
// with the right glyph, and nothing else about it changed.
export function neg(v) {
  return String(v).replace(/-/g, "\u2212")
}
