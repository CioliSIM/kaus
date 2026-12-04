// PlayCard.jsx: the Impossible Play widget and the module cards on the
// landing page.
import { useState, useEffect } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import { getAllSkills } from "./useSkillRating"
import { IMPOSSIBLE_PLAYS, getPlayStatus } from "./impossiblePlaysData"
import { skillLabel } from "./skillLabel"
import { L } from "./lang"

// ── textSafe ─────────────────────────────────────────────────────────────────
// Measured on the live page against each word's real composited
// background, four of the six chapter accents fail WCAG AA (4.5:1) when
// they are used as TEXT rather than as a fill:
//
//   #c8602a  orange   4.00 : 1      #7b6fb0  violet  4.36 : 1
//   #a8893e  gold     3.27 : 1      #4a7a9b  blue    4.54 : 1 (page: 4.32)
//   #2d5a4e  green    7.70 : 1  ok  #8b5e3c  brown   5.49 : 1  ok
//
// The colours themselves are not the problem: as a border, a chip, a curve
// or a button fill they are right, and they stay exactly as they are. Only
// the highlighted words inside a hook or a paragraph need more separation
// from the paper, so this walks the accent toward the background's
// opposite until it clears the bar, and returns the original untouched
// when it already does.
export function textSafe(hex, dark) {
  if (typeof hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(hex)) return hex
  // The reference is the DARKEST light surface and the LIGHTEST dark one,
  // because that is where the text has the least contrast to work with.
  // In light mode that is the page itself, #f9f6f0, and in dark mode the
  // card, #1a1714.
  //
  // It used to be #fffdf8 in light mode, a colour no surface in this app
  // actually uses and lighter than all of them. Everything measured a few
  // points too well against it, and the early return below then handed
  // back the raw accent for anything that scraped 4.5 there: Applied blue
  // reads 4.54 against #fffdf8 and 4.28 against the page it is actually
  // printed on, so it was returned untouched and failed on every chapter
  // card in that discipline.
  const bg = dark ? [26, 23, 20] : [249, 246, 240]
  const ch = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
  const L = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
  const ratio = c => { const a = L(c), b = L(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) }
  let c = ch(hex)
  // THE EARLY RETURN WAS THE LEAK. A hue that scrapes 4.5 against the bare
  // page was handed back untouched, and almost nothing in this app is
  // printed on the bare page: these colours are read on a wash of
  // themselves inside a card of their own hue. Clay measures 5.05 on the
  // page and 4.24 on its own belief card; the tier green 5.1 and 4.08 on a
  // tile. Both were returned unchanged and both failed where they are
  // actually read. The gate now asks for headroom rather than for the bare
  // minimum, and the loop aims past it for the same reason. Measured after
  // the change: every accent label on the four skills views clears 4.5 on
  // the surface it is on, with the probe compositing the gradients.
  if (ratio(c) >= 5.5) return hex
  for (let i = 0; i < 24; i++) {
    c = dark ? c.map(v => Math.min(255, Math.round(v + (255 - v) * 0.08)))
             : c.map(v => Math.round(v * 0.94))
    if (ratio(c) >= 5.5) break
  }
  return "#" + c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")
}

// Pick the single most relevant play to show right now: prefer one that is
// actually unlocked, so there is always something to do rather than just
// admire, and when none are unlocked show the locked one closest to being
// reachable, because an "almost there" play creates more pull than a
// randomly distant one.
export function pickFeaturedPlay() {
  const skills = getAllSkills()
  const withStatus = IMPOSSIBLE_PLAYS.map(play => {
    const rating = skills[play.requiredSkill]?.rating
    const status = getPlayStatus(play, rating)
    return { play, status, rating: rating ?? 1000 }
  })

  const unlocked = withStatus.filter(w => !w.status.locked)
  if (unlocked.length > 0) {
    // Any unlocked play qualifies, so the pick is random and the featured
    // slot varies between visits.
    return unlocked[Math.floor(Math.random() * unlocked.length)]
  }

  // Nothing unlocked: show the closest one, sorted by smallest gap.
  withStatus.sort((a, b) => a.status.pointsNeeded - b.status.pointsNeeded)
  return withStatus[0]
}

export function ImpossiblePlayCard({ darkMode, onOpen, onTrainIt }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"

  const featured = pickFeaturedPlay()
  if (!featured) return null
  const { play, status } = featured

  return (
    <motion.div
      initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ delay:0.25 }}
      whileHover={{ y:-3 }}
      onClick={() => onOpen(featured)}
      style={{
        position:"relative", overflow:"hidden", cursor:"pointer",
        borderRadius:16, marginBottom:"1.2rem", padding:"1.6rem 1.9rem",
        background: status.locked
          ? `linear-gradient(135deg, ${darkMode?"#1c1814":"#231b14"}, ${darkMode?"#100d0a":"#1a130d"})`
          : `linear-gradient(135deg, #2a1810, #1a0e08)`,
        border: `1px solid ${status.locked ? bdr : "#c8602a"}`,
      }}>

      {/* Subtle texture: diagonal lines, evoking a locked vault or a court
          nobody is quite ready to play on yet */}
      <div style={{
        position:"absolute", inset:0, opacity:0.06, pointerEvents:"none",
        backgroundImage:"repeating-linear-gradient(45deg, #fff 0px, #fff 1px, transparent 1px, transparent 14px)",
      }}/>

      <div style={{ position:"relative", display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:"1.5rem", flexWrap:"wrap" }}>
        <div style={{ flex:1, minWidth:240 }}>
          <div style={{ display:"flex", alignItems:"center", gap:"0.6rem", marginBottom:"0.6rem" }}>
            <span style={{ fontSize:"1.1rem" }}>{status.locked ? "🔒" : "⚡"}</span>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.82rem)", letterSpacing:"0.14em",
                          textTransform:"uppercase", color:"#e8a368", fontWeight:700 }}>
              {status.locked ? "Locked play" : "Ready to attempt"}
            </div>
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.5rem", color:"#fff", marginBottom:"0.5rem", lineHeight:1.2 }}>
            {play.title}
          </div>
          <div style={{ fontSize:"0.92rem", color:"rgba(255,255,255,0.75)", lineHeight:1.65, maxWidth:480 }}>
            {play.teaser}
          </div>
          {status.locked ? (
            <div style={{ marginTop:"0.9rem" }}>
              <div style={{ fontSize:"max(12.4px, 0.8rem)", color:"#e8a368", marginBottom:"0.7rem" }}>
                You need <strong>{skillLabel(play.requiredSkill)}</strong>: {status.pointsNeeded} rating points away.
              </div>
              <motion.button
                whileHover={{ y:-1, boxShadow:"0 6px 20px rgba(228,163,104,0.4)" }}
                whileTap={{ scale:0.96 }}
                onClick={e => { e.stopPropagation(); onTrainIt?.(play.moduleN) }}
                style={{ background:"#e8a368", border:"none", borderRadius:8,
                  padding:"0.55rem 1.2rem", color:"#1a1208", fontSize:"max(12.4px, 0.78rem)",
                  fontFamily:"'DM Mono',monospace", letterSpacing:"0.1em",
                  fontWeight:700, cursor:"pointer", textTransform:"uppercase" }}>
                Go train it →
              </motion.button>
            </div>
          ) : (
            <div style={{ marginTop:"0.9rem", fontSize:"max(12.4px, 0.8rem)", color:"#9ad4b0", fontWeight:600 }}>
              You have what it takes. Try it.
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}

// ── ModuleCard: the "training ground" level-select tile ─────────────────────
// The module cards on the home grid, one per chapter, pulled out of
// Home.jsx so that file does not carry 22 copies of inline JSX. They live
// here because this file already owns "a card you play" for the Impossible
// Play widget above.
//
// The tile reads as a level select rather than a settings row: a lit
// thumbnail band with a highlight and a grounding shadow instead of a flat
// paint swatch, the chapter motif behind it, and a spring entrance, hover
// lift and press scale keyed off `index` so the grid staggers in.
//
// Every prop is computed by the caller (`mod`, `index`, `isDone`,
// `isCurrent`, `pctScore`, `titleColor`), so this is layout
// only and owns no data flow; `onOpen` is the caller's own callback.
// `motif` takes the already-rendered node, so this file needs no copy of
// the 22 hand-drawn diagrams, which stay next to the module list they are
// keyed off.
// ── useNarrow ────────────────────────────────────────────────────────────────
// A chapter card is the same object on both machines, but it does not have
// the same amount of room. Measured on a 390px phone: twenty-two cards and
// their six part headers come to 6280px, seven and a half screens of
// scrolling for the catalogue alone, and the type is not what makes them
// tall. The chrome is: an 84px colour band, 1.05/1.4/1.25rem of body
// padding, and a hook block carrying 0.75rem above it and 0.85rem below it
// inside a card that already pads its own foot. On a 665px column that
// generosity is what makes the grid feel like a shelf of objects. In a
// 268px column it is a third of every card.
// So the type stays exactly where it is, which is the part a reader
// actually reads, and the chrome tightens. Narrower side padding also buys
// the hook about 36px of line, which is worth a line of wrapping on half
// the cards.
// 700px is the same threshold the page's other phone decisions use.
const NARROW_Q = "(max-width: 700px)"
function useNarrow() {
  const [narrow, setNarrow] = useState(() => {
    try { return window.matchMedia(NARROW_Q).matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia(NARROW_Q) } catch { return }
    const f = e => setNarrow(e.matches)
    mq.addEventListener ? mq.addEventListener("change", f) : mq.addListener(f)
    return () => { mq.removeEventListener ? mq.removeEventListener("change", f) : mq.removeListener(f) }
  }, [])
  return narrow
}

export function ModuleCard({
  mod, index = 0, isDone, isCurrent, pctScore, titleColor,
  onOpen, ink, ink2, bdr, card, darkMode, motif,
}) {
  const accent = mod?.color || "#c8602a"
  const tilt = index % 2 === 0 ? -0.6 : 0.6
  const phone = useNarrow()

  return (
    <motion.div
      initial={{ opacity:0, y:22, scale:0.96 }}
      animate={{ opacity:1, y:0, scale:1 }}
      transition={{ delay: index * 0.035, type:"spring", stiffness:150, damping:17 }}
      whileHover={{ y:-9, scale:1.022, rotate:tilt, boxShadow:`0 22px 48px ${accent}4d` }}
      whileTap={{ scale:0.97, y:-4 }}
      onClick={onOpen}
      /* THE MOST IMPORTANT CONTROL IN THE APP WAS A DIV. Opening a chapter
         is the one thing the gallery is for, and the card carried a click
         handler and nothing else: no role, so a screen reader announced a
         group of text; no key handler, so Enter and Space did nothing; and
         nothing in the accessibility tree said which chapter it was or how
         far in the reader already is. It is a button now, in everything but
         the tag, and the label says the three things the card itself shows. */
      role="button"
      tabIndex={0}
      aria-label={[
        mod?.name || "Chapter",
        mod?.cat ? `${mod.cat} chapter ${mod?.n ?? ""}`.trim() : null,
        isDone ? "learn finished" : isCurrent ? "in progress" : null,
        typeof pctScore === "number" ? `scored ${pctScore} per cent` : null,
      ].filter(Boolean).join(". ") + "."}
      onKeyDown={e => {
        if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
          e.preventDefault()
          onOpen?.()
        }
      }}
      style={{ background:card, border:`1.5px solid ${accent}3d`, borderRadius:20,
               cursor:"pointer", overflow:"hidden", position:"relative" }}>

      {/* Thumbnail band, still the module's own solid colour: tinting these
          down makes modules hard to tell apart. It is lit rather than flat,
          with a glossy top-left highlight and a grounding shadow at the
          base, so the fill reads as a dimensional surface the way a game
          tile catches light. */}
      {/* The band carries the module's drawing and nothing else. A large
          white emoji medallion dead centre fights the motif behind it and
          pulls the eye to the middle of the card, so the name underneath
          arrives as the third thing seen. The emoji sits on the title line
          instead, as a small chip: icon and name together form one identity
          row, and nothing else on the card reads at that size. */}
      <div style={{ height: phone ? 62 : 84, background:accent, position:"relative" }}>
        <div aria-hidden="true" style={{ position:"absolute", inset:0,
          background:"linear-gradient(135deg, rgba(255,255,255,0.38), rgba(255,255,255,0) 55%)" }}/>
        <div aria-hidden="true" style={{ position:"absolute", inset:0,
          background:"linear-gradient(0deg, rgba(0,0,0,0.20), transparent 45%)" }}/>
        <div style={{ position:"absolute", inset:0, overflow:"hidden" }}>{motif}</div>

        {/* No level or number tag here on purpose: a "LV 01" badge implies
            a ranking that does not exist, and a module is identified by
            what it teaches rather than by a number. The icon and title
            below already make each tile recognizable on its own. */}

        {isCurrent && !isDone && (
          <motion.div animate={{ opacity:[0.6,1,0.6] }}
            transition={{ duration:1.8, repeat:Infinity, ease:"easeInOut" }}
            style={{ position:"absolute", top:10, right:12, fontFamily:"'DM Mono',monospace",
                     fontSize:"max(12.4px, 0.78rem)", fontWeight:700, color:"#fff",
                     background:"rgba(0,0,0,0.28)", border:"1px solid rgba(255,255,255,0.5)",
                     padding:"0.2rem 0.55rem", borderRadius:20, letterSpacing:"0.06em",
                     textTransform:"uppercase", zIndex:1 }}>
            {L("Up next", "Il prossimo")}
          </motion.div>
        )}
        {/* THE PRACTICE FIGURE, AND IT IS NO LONGER HIDDEN ON A FINISHED
            CHAPTER. It was, on the grounds that the badge beside it already
            said the chapter was mastered and a 100% next to that is
            redundant. The premise was false: the badge is set by finishing
            LEARN, which records no answer at all, so a chapter could carry
            it with a 40% practice score or with no practice score at all,
            and the one number that could have said so was the one being
            hidden. Both facts show now, because they are two different
            facts: what you have read, and how you did when asked. */}
        {pctScore !== null && (
          <div style={{ position:"absolute", top:10, left:12, zIndex:1,
                        fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", fontWeight:800,
                        color:"#fff", background:"rgba(0,0,0,0.30)",
                        border:"1px solid rgba(255,255,255,0.45)",
                        padding:"0.2rem 0.55rem", borderRadius:20, letterSpacing:"0.04em" }}>
            {pctScore}%
          </div>
        )}

        {/* The badge is a pill on the same geometry as the other two, so
            the band reads as one row of chips; a circle would be the only
            one on a card whose every other element is a pill or a rounded
            square. It is solid warm white with the module's colour inside
            rather than the dark translucent overlay that "Up next" uses,
            because finishing a chapter and being told to start one are
            opposite things.

            IT USED TO SAY "MASTERED" AND NOTHING HAD BEEN MASTERED.
            The flag behind it is `learnCompleted`, which is set by reaching
            the end of the Learn slides. No question is answered there and
            no rating moves, by design: Learn is the warm-up and only
            Practice counts, which this project says in its own words two
            screens up. So a reader who read five chapters and answered
            nothing was handed five mastery badges by an app whose whole
            argument is that a badge you were handed once is worth nothing.
            It says what actually happened. */}
        {isDone && (
          <div style={{ position:"absolute", top:10, right:12, zIndex:2,
                        display:"inline-flex", alignItems:"center", gap:"0.3rem",
                        fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", fontWeight:800,
                        letterSpacing:"0.06em", textTransform:"uppercase",
                        // Measured on the finished chapters: the raw accent
                        // at 12.5px bold on this near-white pill is 4.0:1,
                        // and small text needs 4.5. textSafe leaves an accent
                        // that already clears alone and deepens the ones that
                        // do not, so the chip is the same colour object and
                        // the words are readable on every chapter.
                        color:textSafe(accent, darkMode), background:"#fffdf8",
                        padding:"0.2rem 0.6rem", borderRadius:20,
                        boxShadow:"0 3px 10px rgba(0,0,0,0.22)" }}>
            {L("✓ Learned", "✓ Imparato")}
          </div>
        )}
      </div>

      <div style={{ padding: phone ? "0.8rem 1rem 0.95rem" : "1.05rem 1.4rem 1.25rem" }}>
        {/* Identity row: the emoji chip and the module name together, with
            the name given the largest type on the card by a clear margin. */}
        <div style={{ display:"flex", alignItems:"flex-start", gap:"0.65rem" }}>
          <motion.span whileHover={{ scale:1.12, rotate:-5 }}
            style={{ width: phone ? 36 : 42, height: phone ? 36 : 42, flexShrink:0,
                     borderRadius: phone ? 11 : 13,
                     background:`${accent}1f`, border:`1.5px solid ${accent}59`,
                     display:"flex", alignItems:"center", justifyContent:"center",
                     fontSize: phone ? "1.2rem" : "1.4rem", lineHeight:1, marginTop:"0.12rem" }}>
            {mod.icon}
          </motion.span>
          {/* THE NAME SHRINKS BEFORE IT BREAKS, because it cannot break.
              At 1.95rem flat, the tile gives this box 157px on a 320px
              phone and "Combinatorics" is one unbreakable word 190px
              wide: it painted 11px past the tile, which has overflow
              hidden, and the home page showed a chapter called
              Combinatoric. Nothing in the project could see it, because
              the word overflows its own box and the box itself is inside
              the window; ux/offclip.mjs measures painted glyphs against
              the nearest clipping ancestor now, and that is how it was
              found. 1.55rem is the longest name in the app at 151 of the
              157 there are, and the clamp is back at full size by 434px,
              which is every phone wider than the narrowest one. */}
          <div style={{ fontFamily:"'Fraunces',serif",
                        fontSize:"clamp(1.55rem, 7.2vw, 1.95rem)", fontWeight:800,
                        letterSpacing:"-0.018em", color:titleColor, lineHeight:1.1,
                        minWidth:0 }}>
            {mod.name}
          </div>
        </div>
        {/* The hook sits in its own tinted block in the module's colour,
            and the phrase each hook marks is painted in that same colour
            through a per-card CSS variable, so every card highlights
            different words in a different hue. At 1.06rem it stays clear
            of the 1.95rem title: any closer and the two compete, and the
            title has to win. No rules on it anywhere. An accent bar under
            the title and a 4px bar down the left of this block both
            decorated rather than divided; the soft tint is what actually
            separates the hook from the title. */}
        <div className="mod-hook"
          // BALANCED. Measured at 360, 390 and 430: a dozen of the
          // twenty-two hooks broke with a single short word alone on the
          // last line ("and", "so", "zero"), and the hook is the one
          // sentence that has to make somebody press the card.
          style={{ "--hookAccent":textSafe(accent, darkMode), textWrap:"balance",
            fontSize:"1.14rem", color:ink, lineHeight: phone ? 1.48 : 1.56,
                   marginTop: phone ? "0.55rem" : "0.75rem",
                   marginBottom: phone ? "0.1rem" : "0.85rem",
                   padding: phone ? "0.55rem 0.7rem" : "0.7rem 0.9rem",
                   borderRadius:13, background:`${accent}0f` }}>
          <style>{`.mod-hook strong { color: var(--hookAccent); font-weight: 700; }`}</style>
          {mod.desc}
        </div>

        {/* The score keeps no row of its own in the body. A label row, a
            number and a bar together cost about sixty pixels of height and
            set a second statistic against the title on a card whose whole
            job is to say what the chapter IS. Nothing is lost: the number
            is a small chip on the thumbnail band, which was empty space,
            and the progress is a hairline along the bottom edge of the
            card. Both cost zero height, and the grid can be scanned by
            colour alone. See the band and the card's closing bar. */}

        {/* No call-to-action chip on any card, finished or not. The whole
            card is already the button, so a chip adds a second bright block
            fighting the title for the eye and a line of text that changes
            per card and breaks the grid's rhythm. The card still says where
            the reader stands, through the band badge, the score chip and
            the progress hairline. */}
      </div>

      {/* THE HAIRLINE ALONG THE BOTTOM EDGE IS GONE.
          It drew the practice score as a bar across the foot of the card,
          and the card already prints that same score as a number in a
          chip, with a "learned" badge beside it when the chapter is
          finished. Simone, looking at a card reading 100% and ✓ Learned
          with a green bar under it: I do not know why it is there and I do
          not like it, take it off. He is right on both counts. A bar with
          no scale and no label beside the number it duplicates is not a
          reading, it is decoration that looks like a reading, and on a
          finished chapter it is a full-width block of colour saying what
          the tick above it has just said. */}
    </motion.div>
  )
}

export function ImpossiblePlayModal({ play, status, darkMode, onClose, onTrainIt }) {
  const [phase, setPhase] = useState("problem") // problem | hint | solution
  const [answer, setAnswer] = useState("")
  const [result, setResult] = useState(null) // null | true | false

  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const card = darkMode ? "#161410" : "#ffffff"
  const warm = "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"

  function checkAnswer() {
    if (!play.answer) { setPhase("solution"); return }
    const uv = parseFloat(answer.replace(",", "."))
    const cv = parseFloat(play.answer)
    const ok = !isNaN(uv) && Math.abs(uv - cv) < 0.01
    setResult(ok)
    if (ok) setPhase("solution")
  }

  // Portalled to document.body. A full-screen scrim means the viewport, and
  // `position: fixed` silently stops meaning that as soon as any ancestor
  // carries a CSS transform, which every framer-motion entrance on the home
  // page does while it plays. See the FixedLayer note in CoachCompanion.jsx.
  return createPortal(
    <motion.div
      initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
      onClick={onClose}
      style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.7)", zIndex:600,
               display:"flex", alignItems:"center", justifyContent:"center", padding:"2rem" }}>
      <motion.div
        initial={{ scale:0.92, opacity:0 }} animate={{ scale:1, opacity:1 }}
        onClick={e => e.stopPropagation()}
        style={{ background:card, borderRadius:18, maxWidth:560, width:"100%",
                 maxHeight:"86vh", overflowY:"auto", padding:"2.2rem 2.4rem",
                 border:`1px solid ${bdr}` }}>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:"1.2rem" }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.82rem)", letterSpacing:"0.14em",
                        textTransform:"uppercase", color:warm, fontWeight:700 }}>
            {status.locked ? "Locked play" : "Impossible play"}
          </div>
          <button onClick={onClose} style={{ background:"none", border:"none", color:ink2, fontSize:"1.3rem", cursor:"pointer" }}>×</button>
        </div>

        <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"1.7rem", color:ink, marginBottom:"1rem" }}>
          {play.title}
        </h2>

        {status.locked ? (
          <div style={{ textAlign:"center", padding:"2rem 1rem" }}>
            <div style={{ fontSize:"2.4rem", marginBottom:"1rem" }}>🔒</div>
            <p style={{ fontSize:"0.95rem", color:ink2, lineHeight:1.7, marginBottom:"1.2rem" }}>
              This play needs <strong style={{color:ink}}>{skillLabel(play.requiredSkill)}</strong> at a higher level:
              you’re {status.pointsNeeded} rating points away. Go train it in Practice, then come back.
              This exact problem will be waiting.
            </p>
            <button onClick={() => { onClose(); onTrainIt?.(play.moduleN) }}
              style={{ background:warm, border:"none", borderRadius:10, padding:"0.8rem 1.8rem",
                       color:"#fff", fontWeight:700, cursor:"pointer" }}>
              Go train it →
            </button>
          </div>
        ) : (
          <>
            <div style={{ background: darkMode?"#1c1610":"#fdf6ec", border:`1px solid ${bdr}`,
                          borderRadius:12, padding:"1.2rem 1.4rem", marginBottom:"1.2rem" }}>
              <p style={{ fontSize:"1.02rem", color:ink, lineHeight:1.7, margin:0 }}>{play.problem}</p>
            </div>

            <AnimatePresence mode="wait">
              {phase === "problem" && (
                <motion.div key="problem" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
                  {play.answer && (
                    <div style={{ display:"flex", gap:"0.6rem", marginBottom:"0.8rem" }}>
                      <input value={answer} onChange={e=>{setAnswer(e.target.value); setResult(null)}}
                        onKeyDown={e => e.key==="Enter" && checkAnswer()}
                        placeholder="Type your answer"
                        aria-label="Type your answer"
                        style={{ flex:"1 1 0",minWidth:0, padding:"0.7rem 1rem", borderRadius:8,
                                 border:`1.5px solid ${result===false?warm:result===true?sage:bdr}`,
                                 background:card, color:ink, fontSize:"0.97rem",
                                 fontFamily:"'DM Mono',monospace", outline:"none" }}/>
                      <button onClick={checkAnswer}
                        style={{ background:warm, border:"none", borderRadius:8, padding:"0.7rem 1.3rem",
                                 color:"#fff", fontWeight:600, cursor:"pointer" }}>
                        Check
                      </button>
                    </div>
                  )}
                  {result === false && (
                    <div style={{ fontSize:"max(12.4px, 0.85rem)", color:warm, marginBottom:"0.8rem" }}>
                      Not quite. Want a hint, or see how it’s actually done?
                    </div>
                  )}
                  <div style={{ display:"flex", gap:"0.8rem" }}>
                    <button onClick={() => setPhase("hint")}
                      style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:8,
                               padding:"0.6rem 1.1rem", color:ink2, fontSize:"max(12.4px, 0.85rem)", cursor:"pointer" }}>
                      Show hint
                    </button>
                    <button onClick={() => setPhase("solution")}
                      style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:8,
                               padding:"0.6rem 1.1rem", color:ink2, fontSize:"max(12.4px, 0.85rem)", cursor:"pointer" }}>
                      Show the move
                    </button>
                  </div>
                </motion.div>
              )}

              {phase === "hint" && (
                <motion.div key="hint" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0}}>
                  <div style={{ display:"flex", gap:"0.7rem", alignItems:"flex-start",
                                background: darkMode?"#2b2410":"#fdf6e3", border:`1px solid #a8893e`,
                                borderRadius:10, padding:"1rem 1.2rem", marginBottom:"1rem" }}>
                    <span style={{ fontSize:"1.2rem" }}>💡</span>
                    <p style={{ fontSize:"0.92rem", color:ink, lineHeight:1.65, margin:0 }}>{play.hint}</p>
                  </div>
                  <div style={{ display:"flex", gap:"0.8rem" }}>
                    <button onClick={() => setPhase("problem")}
                      style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:8,
                               padding:"0.6rem 1.1rem", color:ink2, fontSize:"max(12.4px, 0.85rem)", cursor:"pointer" }}>
                      Back to problem
                    </button>
                    <button onClick={() => setPhase("solution")}
                      style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:8,
                               padding:"0.6rem 1.1rem", color:ink2, fontSize:"max(12.4px, 0.85rem)", cursor:"pointer" }}>
                      Show the move
                    </button>
                  </div>
                </motion.div>
              )}

              {phase === "solution" && (
                <motion.div key="solution" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
                  {result === true && (
                    <div style={{ fontSize:"0.9rem", color:sage, fontWeight:700, marginBottom:"0.8rem" }}>
                      You got it. Here’s the move, confirmed.
                    </div>
                  )}
                  <div style={{ display:"flex", gap:"0.7rem", alignItems:"flex-start",
                                background: darkMode?"#0d2b1f":"#e8f5ef", border:`1px solid ${sage}`,
                                borderRadius:10, padding:"1.1rem 1.3rem" }}>
                    <span style={{ fontSize:"1.2rem" }}>🥋</span>
                    <p style={{ fontSize:"0.95rem", color:ink, lineHeight:1.7, margin:0,
                                fontFamily:"'Fraunces',serif" }}>{play.solution}</p>
                  </div>
                  <button onClick={onClose}
                    style={{ marginTop:"1.2rem", background:warm, border:"none", borderRadius:10,
                             padding:"0.75rem 1.8rem", color:"#fff", fontWeight:700, cursor:"pointer" }}>
                    Got it
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </motion.div>
    </motion.div>,
    document.body
  )
}
