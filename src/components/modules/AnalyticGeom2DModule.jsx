import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import Path from "../SlidePath"
import { scrollPageToTop } from "../pageTop"
import { motion, AnimatePresence } from "framer-motion"
import { piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"

// ── The narrowest phone ──────────────────────────────────────────────────
// THE A / dist / B ROW DOES NOT FIT 320, and no amount of trimming closes
// the gap. The distance block is sized by "12.04" at 1.7rem, which is about
// 92px with its padding, and the panel gives the row 250: that leaves 78 a
// side for two cards whose own padding and border take 17, so "POINT B" at
// the project's floor needs 73 of the 61 that are left. It ran 10px out
// through the panel. Below 380 the three blocks stack instead, each with
// the full width, and nothing changes on any wider screen. Same shape as
// useStackedChart in InequalitiesModule.
const NARROW_Q = "(max-width: 379.98px)"
function useVeryNarrow() {
  const [on, setOn] = useState(() =>
    typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(NARROW_Q).matches)
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia(NARROW_Q)
    const onChange = e => setOn(e.matches)
    setOn(mq.matches)
    // Safari before 14 has only the older addListener, and an effect that
    // throws here takes the whole chapter down on those phones.
    if (mq.addEventListener) mq.addEventListener("change", onChange); else mq.addListener(onChange)
    return () => { if (mq.removeEventListener) mq.removeEventListener("change", onChange); else mq.removeListener(onChange) }
  }, [])
  return on
}
import { checkNumeric } from "../checkNumeric"
import { litText, figHalo, whiteOn, axisLabel } from "../textSafe"
import { noteRep } from "../trainingLog"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { useFigK, figPx, neg } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d97f4f":"#a24c1c",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#5b9a8a":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#786024",

  // The hue as a FILLED SURFACE: a third job beside the fill-and-glow hue and
  // its text-safe partner. A chip or a button that carries white type is a
  // surface, and the dark theme's hues are lifted precisely so they can be
  // read AS text against a dark page, which is what makes them too light to
  // be read ON. One value serves both themes here, because a filled button
  // is its own surface and has no reason to change with the page behind it.
  // Each is dark enough to hold white at 90% opacity, the faintest the app
  // ever sets it, so a dimmed label on a filled header stays readable too.
  warmF: "#ab5224",
  sageF: "#2d5a4e",
  sandF: "#816930",
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide's accent goes through here. Only
// type changes; no surface does.
const _TXT = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm", "sage", "sand"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
  return m })()
// An accent handed back as the colour it has to be when used as TEXT, for the
// surface it is read on. The raw hues are fills, borders and glows; several
// of them measure under 4.5:1 as type, and which ones depends on the theme:
// sage reads at 7.25 on the cream page and 2.28 on the dark card. A hue whose
// literal is written the same in both themes cannot be answered by a map
// keyed on the hue at all, so those come from the shared table. Leaving
// `dark` out still answers for the light surface, which is what every call
// site meant before the dark surface was measured.
const TXT = (c, dark) => litText(c, dark) || (dark ? _TXT.d : _TXT.l)[c] || _TXT.l[c] || c

// Browsers cap the number of live AudioContexts per document, and this module
// fires a sound on every pick plus every preset button, so building a new
// context per call walks past the cap inside one practice run and every sound
// after that dies silently with no error anywhere. One context, created on
// first use and reused, resumed if the browser parked it while the tab sat in
// the background.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function agAudioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=agAudioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── Deferred UI steps ───────────────────────────────────────────────────────
// A setTimeout that schedules a setState and keeps no handle goes on firing
// into a dead tree when its component unmounts inside the delay, holding its
// whole closure alive for the length of it; the module unmounts on
// navigation. `later` is the same call with the handle kept and cleared on
// unmount.
function useTimers(){
  const handles=useRef([])
  useEffect(()=>()=>{handles.current.forEach(clearTimeout);handles.current=[]},[])
  return (fn,ms)=>{
    const h=setTimeout(()=>{
      handles.current=handles.current.filter(x=>x!==h)
      fn()
    },ms)
    handles.current.push(h)
    return h
  }
}

// Anti-repeat picker for coach reaction lines. Each call site passes its own
// ref, created with useRef(-1), so the same line never lands twice in a row
// at that spot. Identical to the picker in QuadraticModule.jsx.
// A SHUFFLED BAG, NOT A FRESH COIN FLIP EVERY TIME.
// This used to draw an index at random and refuse only the one immediately
// before it, remembered in a ref owned by the call site. Most call sites own
// their own ref and a question is answered once, so the guard almost never
// had anything to compare against: across a chapter the draws were
// independent, and with six lines in a pool two questions in a row landing on
// the same sentence is a one in six event. It happened, and a coach who says
// the same sentence twice running stops sounding like anybody.
// Each pool is now dealt from a shuffled bag held for the whole chapter, so
// every line is used once before any line is used twice, and a fresh bag
// never opens with the line the last one closed on. The ref is still written
// for any caller that reads it.
const _variantBags = new Map()
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let bag = _variantBags.get(arr)
  if (!bag || bag.left.length === 0) {
    const left = arr.slice()
    for (let i = left.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const t = left[i]; left[i] = left[j]; left[j] = t
    }
    const last = bag ? bag.last : null
    if (left[0] === last && left.length > 1) { const t = left[0]; left[0] = left[1]; left[1] = t }
    bag = { left, last }
    _variantBags.set(arr, bag)
  }
  const out = bag.left.shift()
  bag.last = out
  if (ref) ref.current = arr.indexOf(out)
  return out
}

// Warm, varied correct and wrong reaction pools for Pi's inline feedback-box
// reaction. One fires on every answer, right or wrong, from every MCQ and
// NumQ in this module.
const AG_CORRECT_LINES = [
  "Yes. A shape, settled with arithmetic. Still feels like cheating.",
  "That’s it. Two numbers in, geometry out.",
  "Right. That is Descartes’s whole idea, in one answer.",
  "Got it. No ruler, no protractor, nothing measured.",
  "Yes. The grid does the looking so you don’t have to.",
  "That’s the one. Equation and shape, the same thing twice.",
  "Right. Coordinates carry far more than two numbers should.",
  "There it is. One more point pinned by arithmetic alone.",
  "Yes. You worked on the algebra and the picture came out right anyway, which never stops being odd.",
  "Correct. Every fact about that shape is sitting inside its equation, waiting to be read off.",
  "Right, and you did it without drawing anything, which is the advantage of the method.",
  "That one. Geometry used to need a compass. Now it needs two columns of numbers.",
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const AG_WRONG_LINES = [
  "No. The good thing about coordinates is that an answer can be checked by looking, so go and look at what each number in yours is measuring.",
  "Not that. A sign carries as much meaning here as a digit does, because a sign is a direction and a digit is only a distance.",
  "No, and this one is worth slowing down for. Say out loud what your answer measures, and what it measures it to.",
  "Not it. Which distance, which slope. Name it first and the formula stops being a formula and turns into a sentence.",
  "No. Anything in this chapter that measures a distance is Pythagoras wearing coordinates, so ask which right triangle yours is standing on.",
  "No. The whole bargain of this subject is that geometry becomes arithmetic, which means the arithmetic now has to be as careful as the geometry used to be.",
  "Not it. Which point is first and which is second. For a distance it makes no difference, for a slope it makes all of it.",
  "Close. Sketch it roughly, badly, on anything to hand. Descartes’s idea works perfectly well on a bad drawing.",
  "No. x before y, every time. Half the misses in this chapter are one pair read backwards, which is a cheap way to lose a true thought.",
  "Not that. Write the equation of the thing first, then ask the equation rather than the picture. The equation knows more than the picture does.",
]

// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, so two questions in a row never open
// with the same icon, the same word and the same rule. `bridge` then gives Pi
// a line written for THAT question, carrying over from the thing the slide
// has just taught, which is the hand-over a pool of generic teases can only
// stand in for. There is no pool: a challenge either has something worth
// saying or Pi stays quiet.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// The CHALLENGE banner every question in this module opens with: an icon, the
// word itself, the per-question topic as a filled pill, and a rule
// underneath. It marks the moment the slide stops explaining and starts
// asking. The icon, the wording and the rule come from the table above, so a
// flavour selects them rather than a second component standing beside the
// banner; a call site that passes no flavour still renders, as "Put it to
// work".
function ChallengeBanner({col,topic,dark,flavour="work"}){
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return <>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark)}}>{FLAV.label}</span>
      </div>
      {topic&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),
        background:"transparent",border:`1px solid ${col}55`,
        padding:"0.18rem 0.55rem",borderRadius:20}}>{topic}</span>}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}aa, ${col}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?3:2}px ${FLAV.rule} ${col}`,opacity:0.5}}/>}
  </>
}

// THE SET-UP IS THE FIRST LINE OF THE QUESTION, NOT A SPEECH ABOVE IT.
// This was a bubble with an avatar, then a bare line with an avatar and a
// speaker button, sitting above the challenge banner, with the question in
// its own card underneath: one question drawn as three separate things.
// Simone, about several slides: "voglio che la compatti alla domanda e che la
// scrivi come la stessa, cosi organizzi anche meglio lo spazio."
// It now renders exactly like AskBlock's own set-up line, directly above the
// ask inside the same card, so the two read as one block. Pi still reads the
// question aloud from the card's own controls.
function CoachBridge({dark,bridge,answered,onDone}){
  if(answered||!bridge)return null
  const pal=P(dark)
  return(
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:500,
      color:pal.ink,lineHeight:1.5,marginBottom:"0.1rem"}}>{bridge}</div>
  )
}

// There is no separate read of the options above the arena: a line whose
// content is that the options are options earns none of the reader's
// attention however well it is drawn. What survives is what pays for itself,
// the hand-over above the arena, because it is about the lesson just left,
// and the hint, because the reader asks for it. `coachTip` is Pi's read of
// the question itself, and `CoachRead` renders it inside the ask card in both
// `MCQInner` and `NumQInner` below.

// The scoped `.mcq-explain strong` rule below turns every <strong> already
// authored into these explanation strings into emphasis tinted in ITS OWN
// inline colour, so computed values and punchlines pop out of the prose with
// no rewriting of content. Injecting a literal <style> element is the
// established pattern in this project; Coach.jsx does the same for its
// keyframes.
//
// A value is not given a grey block. A block around a number cuts the
// sentence into pieces and says only "this is a number", leaving the reader
// to work out what it MEANS from words the block has just visually demoted.
// The value keeps its monospace and picks up a coloured rule underneath
// instead, so it stays inside the sentence that gives it meaning. The body
// runs at 1.3rem, and the header says "How it follows" because the point
// itself is stated above this block, not under it.
function ExplainPanel({dark,children}){
  const pal=P(dark)
  return <div className="mcq-explain" style={{marginTop:"0.9rem"}}>
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.12rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// THE ONE THING THE READER IS MEANT TO LEAVE WITH, and it is sized like it.
// Simone, on chapter 1: "rendila piu bella e importante, cosi e brutta e
// sottovalutata." It used to be a quiet card with a small mono label, which
// read as a footnote to the slide rather than its conclusion. It is one
// block in all twenty two chapters now: a filled band with a key, then the
// sentence at heading size. The band fill is the hue's F-surface, which is
// the only version of it that can carry white type at 4.5:1; the raw hue was
// tuned to be read AS text on a light page and measures under 3:1 as a
// surface.
function Takeaway({ dark, children, col }) {
  const pal = P(dark)
  if (!children) return null
  const c = col || pal.sand
  const band = (() => { for (const k of ["warm","sage","sand","blue","viol","teal",
    "bronze","rose","gold","plum","olive","sky","clay"])
    if (pal[k] === c && pal[k + "F"]) return pal[k + "F"]
    return c })()
  return (
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
      style={{borderRadius:16,overflow:"hidden",
        border:`2px solid ${c}`,
        background:dark?`${c}1e`:`${c}10`,
        boxShadow:dark?`0 10px 30px ${c}26`:`0 8px 24px ${c}1f`}}>
      <div style={{background:band,padding:"0.62rem 1.1rem",
        display:"flex",alignItems:"center",gap:"0.6rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.05rem",lineHeight:1}}>🔑</span>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.96rem",fontWeight:800,
          letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>
          the one thing to keep
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"1.05rem 1.15rem 1.15rem"}}>
        <div className="kaus-point" style={{fontFamily:"'Fraunces',serif",
          fontSize:"clamp(1.42rem,5vw,1.68rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.5,letterSpacing:"-0.01em",
          overflowWrap:"anywhere"}}>{children}</div>
      </div>
    </motion.div>
  )
}

// The Cartesian frame. Every module owns its own copy, by convention.
//
// Most plots in this module are already numbered on both axes and are left
// exactly as they are. This component is for the ones that draw an axis line
// and then label only the x side, so the vertical coordinate (the k of a
// centre, the y component of a vector) is the one thing on the picture that
// cannot be read.
//
// Deliberately recessive: the lines are grey ink and never an accent colour,
// the numbers wear a text token rather than the curve's colour, the tick step
// is CHOSEN so ticks land no closer than ~26px apart, and the origin gets a
// single 0.
//
// `sx` and `sy` are pixels per unit and are deliberately separate: a plot
// that squashes one axis and then labels both the same way prints numbers
// that are lies, which is worse than no numbers at all.
function niceStep(pxPerUnit, minPx = 26) {
  const raw = minPx / Math.max(pxPerUnit, 0.0001)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const m of [1, 2, 2.5, 5, 10]) if (pow * m >= raw) return pow * m
  return pow * 10
}
// `part`: an SVG has no z-index, so a figure that draws its axes first and
// its curves second ends with the curve painted across the numbers.
// Splitting the component lets a caller lay the rules and ticks down early,
// where they belong, and come back for the numbers once the drawing is
// finished. `bg` is the panel colour the numbers are outlined in, so a line
// that crosses one passes behind it instead of through it.
// 12.2 rather than 11.5. The number is in VIEWBOX units and these plots are
// drawn in a box a little wider than the card they land in, so 11.5 arrived
// on the page at 11.2px, just under the floor this project holds figure type
// to. Measured across the chapters, the scale sits near 0.97, so 12.2 lands
// at about 11.8.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 12.2, part = "all", bg }) {
  // THE SAME NUMBER IS A DIFFERENT SIZE ON EVERY SCREEN. fontSize here is
  // in VIEWBOX units and these plots are width:100%, so one value cannot be
  // right twice: measured, 12.2 units arrived at 11.8px on a 430px phone and
  // at 9.9px on a 360px one, well under the floor this project holds figure
  // type to. The group measures itself once it is on the page, and the size
  // is computed back from that so a tick number is about 12px wherever it is
  // read. The ratio is bbox-over-rect, which is the scale whatever the font
  // is currently set to, so there is no feedback loop.
  const axRef = useRef(null)
  const [axK, setAxK] = useState(1)
  useEffect(() => {
    const el = axRef.current
    if (!el) return
    const read = () => {
      try {
        const b = el.getBBox(), r = el.getBoundingClientRect()
        if (b.width > 1 && r.width > 1) {
          const k = b.width / r.width
          setAxK(p => (Math.abs(p - k) > 0.02 ? k : p))
        }
      } catch {}
    }
    read()
    if (typeof ResizeObserver === "undefined") return
    const svg = el.ownerSVGElement
    if (!svg) return
    const ro = new ResizeObserver(read)
    ro.observe(svg)
    return () => ro.disconnect()
  }, [])
  const axFS = Math.max(fontSize, Math.min(fontSize * 2.2, 12 * axK))
  const line = dark ? "#5f574c" : "#b5aca1"
  const lab  = dark ? "#9e9080" : "#6b6258"
  const rules = part !== "labels", nums = part !== "lines"
  const halo = figHalo(bg || (dark ? "#110e06" : "#fdf8f0"))
  const fmt  = v => (Math.round(v * 100) / 100).toString().replace("-", "−")
  const stepX = niceStep(sx, minPx), stepY = niceStep(sy, minPx)
  const xs = [], ys = []
  for (let v = stepX; ox + v * sx < W - 10; v += stepX) xs.push(v)
  for (let v = stepX; ox - v * sx > 10; v += stepX) xs.push(-v)
  for (let v = stepY; oy - v * sy > 10; v += stepY) ys.push(v)
  for (let v = stepY; oy + v * sy < H - 10; v += stepY) ys.push(-v)
  const showX = oy > 6 && oy < H - 6, showY = ox > 6 && ox < W - 6
  // A number needs room to sit in, and on a plot whose origin hugs an edge
  // there is none: the y labels are right-aligned, so an origin 10px from the
  // left clips their leading digit, and an x axis close to the floor pushes
  // its labels out of the viewBox. Rather than dropping the numbers or faking
  // the origin, which would print lies, they move to the roomy side of the
  // axis.
  const leftOk  = ox > 24
  const belowOk = oy < H - (fontSize + 8)
  return (
    <g ref={axRef} aria-hidden="true" fontFamily="'DM Mono',monospace" fontSize={axFS}>
      {rules && showX && <line x1={0} y1={oy} x2={W} y2={oy} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {rules && showY && <line x1={ox} y1={0} x2={ox} y2={H} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {rules && showX && xs.map(v => (
        <line key={`xt${v}`} x1={ox + v * sx} y1={oy - 3.5} x2={ox + v * sx} y2={oy + 3.5} stroke={line} strokeWidth={1.1}/>
      ))}
      {rules && showY && ys.map(v => (
        <line key={`yt${v}`} x1={ox - 3.5} y1={oy - v * sy} x2={ox + 3.5} y2={oy - v * sy} stroke={line} strokeWidth={1.1}/>
      ))}
      {nums && showX && xs.map(v => (
        <text {...halo} key={`x${v}`} x={ox + v * sx} y={belowOk ? oy + fontSize + 4 : oy - 6} textAnchor="middle" fill={lab} opacity={0.9}>{fmt(v)}</text>
      ))}
      {nums && showY && ys.map(v => (
        <text {...halo} key={`y${v}`} x={leftOk ? ox - 6 : ox + 6} y={oy - v * sy + fontSize * 0.36}
          textAnchor={leftOk ? "end" : "start"} fill={lab} opacity={0.9}>{fmt(v)}</text>
      ))}
      {nums && showX && showY && leftOk && belowOk && (
        <text {...halo} x={ox - 6} y={oy + fontSize + 4} textAnchor="end" fill={lab} opacity={0.75}>0</text>
      )}
      {/* The axis letter sits above the axis at its right end, which is
          also where the LAST number goes whenever there is no room for
          the numbers below the axis: on Logarithms#9 the "10" and the
          "t" printed as one word. When the numbers come up, the letter
          goes up a line further. */}
      {nums && showX && <text {...halo} x={W - 3} y={belowOk ? oy - 6 : oy - fontSize - 11} textAnchor="end" fill={lab} opacity={0.75} fontStyle="italic">{xLabel}</text>}
      {nums && showY && <text {...halo} x={ox + 6} y={fontSize + 1} textAnchor="start" fill={lab} opacity={0.75} fontStyle="italic">{yLabel}</text>}
    </g>
  )
}

// Every slide in this module opens with the same eyebrow, so it lives here
// once: a small colored tick before the words, a graphic anchor that reads as
// "new section" before anything has been read, and slightly larger, more
// widely tracked type.
// ── FOUR CUTS THROUGH ONE CONE ──────────────────────────────────────────────
// The conic sections slide was titled "slice a cone at different angles" and
// contained no cone. Its own source said so, and it answered the gap with a
// paragraph about a torch, which is a good activity and not a picture. Once
// the reader had named the four distance rules the buttons on that slide
// disappeared, and what was left measured 3568px of continuous text with
// nothing to look at anywhere in it: the tallest unbroken run in the
// project.
//
// A slicing plane seen edge-on is a line, so the classification draws
// itself: level with the base, tilted less steeply than the side, exactly
// parallel to the side, steeper than the side. Four angles, four curves, and
// the picture says WHY there are four rather than five or three. Nothing
// here is interactive on purpose, because the thing to do with it is look.
function ConeCuts({dark}){
  const pal=P(dark)
  // One cell per cut, laid out two by two. Inside a cell the double cone has
  // its apex at (70,55), rims at y=10 and y=100 with half-width 34, so each
  // generator runs 34 across for 45 down and every cut below was solved
  // against that line rather than eyeballed.
  const CELLS=[
    {lab:"level with the base", name:"circle",    col:pal.warm,
     seg:[[49.6,28],[90.4,28]]},
    {lab:"tilted, but less than the side", name:"ellipse", col:pal.sage,
     seg:[[43.7,20.2],[83,37.8]]},
    {lab:"parallel to the side", name:"parabola", col:"#d04808",
     seg:[[77.5,45.1],[51,10]]},
    {lab:"steeper than the side", name:"hyperbola", col:"#7050d0",
     seg:[[88,6],[88,104]]},
  ]
  return (
    <div style={{display:"grid",gap:"0.55rem",marginTop:"0.9rem",marginBottom:"0.9rem",
      /* Always two by two. auto-fit dropped to a single column inside the
         slide's own padding at phone width, which stacks four full-height
         cones down the page and costs more room than the text they were put
         there to break up. */
      gridTemplateColumns:"repeat(2,minmax(0,1fr))"}}>
      {CELLS.map(({lab,name,col,seg})=>(
        <div key={name} style={{minWidth:0,borderRadius:12,padding:"0.5rem 0.55rem 0.6rem",
          border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
          <svg viewBox="0 0 140 112" width="100%" style={{display:"block"}} role="img"
            aria-label={`A double cone cut by a plane ${lab}, which leaves a ${name}.`}>
            {/* the two rims, drawn behind the sides */}
            {[10,100].map(y=>(
              <ellipse key={y} cx={70} cy={y} rx={34} ry={7} fill="none"
                stroke={pal.ink2} strokeWidth={1.3} opacity={0.55}/>
            ))}
            {/* the four generators */}
            {[[36,10],[104,10],[36,100],[104,100]].map(([x,y],i)=>(
              <line key={i} x1={70} y1={55} x2={x} y2={y} stroke={pal.ink2}
                strokeWidth={1.5} strokeLinecap="round" opacity={0.75}/>
            ))}
            {/* the cut, seen edge-on, which is why it is a straight line */}
            <line x1={seg[0][0]} y1={seg[0][1]} x2={seg[1][0]} y2={seg[1][1]}
              stroke={TXT(col, dark)} strokeWidth={2.6} strokeLinecap="round"
              strokeDasharray="5 3"/>
          </svg>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(col, dark),
            marginTop:"0.3rem",lineHeight:1.3}}>{name}</div>
          <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5}}>{lab}</div>
        </div>
      ))}
    </div>
  )
}

function SlideEyebrow({dark,color,children}){
  const pal=P(dark)
  const col=color||pal.warm
  return <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
      textTransform:"uppercase",color:TXT(col, dark),letterSpacing:"0.14em"}}>{children}</div>
  </div>
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic but never speaks on mount. It waits silently for the first
// interaction (pointerdown or scroll), speaks once, then gets out of the way,
// and never gates the content below it. Reused near-verbatim from
// QuadraticModule.jsx's SlideIntro.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide already visited STAYS MOUNTED, hidden with display:none, so
  // Previous keeps the reader's answers. This intro arms its listener on
  // `window`, which does not care which slide is on screen, so without a
  // guard the click on Next is a pointerdown that opens the intro of the
  // slide being left: its Coach speaks with priority, which by design
  // interrupts whatever else is talking. Two guides then advance their beats
  // against each other, each killing the other's line, and the box on screen
  // appears, dies mid sentence and comes back. With eight or nine slides per
  // module this compounds.
  //
  // So an intro has to know whether it is the one on screen. A slide hidden
  // with display:none has no offsetParent, while a slide that is merely
  // scrolled past still has one, and that is exactly the distinction needed.
  const onScreen = () => {
    const el = anchorRef.current
    return !!el && el.offsetParent !== null
  }

  // ARRIVING IS THE TRIGGER, NOT TOUCHING.
  //
  // This used to arm a listener and wait for the reader's first tap, which
  // on a slide people read before they touch anything means Pi introducing
  // the slide when the slide is already behind them. The line belongs at
  // the top, so it goes out as soon as this slide is the one on screen.
  //
  // It still cannot simply fire on mount: every visited slide stays mounted
  // and hidden, so a slide that mounts behind the current one would speak
  // from off screen and fight for the voice. The poll below asks the one
  // question that tells them apart, and keeps asking, so coming back with
  // Previous also gets its line. The short delay lets the slide's entrance
  // settle, so the guide does not land on a card still sliding in.
  useEffect(() => {
    let taken = false
    let openTimer = null
    function take() {
      if (taken || !onScreen()) return
      taken = true
      clearInterval(poll)
      openTimer = setTimeout(() => setOpen(true), 260)
    }
    const poll = setInterval(take, 200)
    take()
    return () => { clearInterval(poll); if (openTimer) clearTimeout(openTimer) }
  }, [])

  // If the reader moves on while this intro is still talking, the slide goes
  // display:none but this component stays mounted, so the guide would hold
  // the voice channel and fight the next slide's intro for it. Close it.
  useEffect(() => {
    if (!open) return
    const t = setInterval(() => { if (!onScreen()) setOpen(false) }, 400)
    return () => clearInterval(t)
  }, [open])

  return (<>
    <span ref={anchorRef} aria-hidden="true" style={{ display:"block", height:0 }}/>
    <CoachGuide open={open} dark={dark} beats={beats} onDone={() => setOpen(false)}/>
  </>)
}

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label="Got it →"}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.sageF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label}</motion.button>}
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it has been picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]

  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// The same four identities, deepened just enough to be legible AS TEXT on
// their own 12% tint. Measured across 195 slides: the raw hues give 3.27,
// 4.11, 2.74 and 4.61 against that tint, so three of the four option letters
// sat under the bar and the gold one was badly under. Fills, borders and
// glows keep the raw hues, so no option changes colour; only its letter does.
// The option letter sits in a chip washed with its own hue at 12%, not on the
// card, so these are measured against that chip and not against the page.
// Three of the dark four were a tenth or two short of 4.5 there.
const OPT_HUES_T = (dark) => dark
  ? ["#d67744","#6093bc","#b89848","#a27dc4"]
  : ["#a24e22","#3b6a8c","#7b642d","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// One paragraph per explanation gives every explanation in the module the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead; a call site picks the one
// or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
function ExFacts({ dark, items = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  // One reading per line, each a sentence that begins at its own term.
  // This was a grid of cards holding a term, a verb phrase and a trailing
  // grey fragment in three different sizes, which read as a summary table
  // of everything that mattered rather than as somebody noticing
  // something. `read` carries the whole clause now, so the term stays
  // inside the sentence that gives it its meaning instead of being lifted
  // out of it into a heading.
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"0.62rem", marginTop:"0.3rem" }}>
      {items.map((it,i)=>{
        const c = it.color || col
        return (
          <motion.div key={i} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.09,duration:0.3}}
            style={{ display:"flex", gap:"0.7rem", alignItems:"flex-start" }}>
            <span aria-hidden="true" style={{ width:7, height:7, borderRadius:"50%",
              background:c, flexShrink:0, marginTop:"0.64rem" }}/>
            <span style={{ flex:1, minWidth:0, fontSize:"1.3rem", color:pal.ink, lineHeight:1.6 }}>
              <span style={{ fontFamily:"'DM Mono',monospace", fontWeight:800, color:TXT(c, dark),
                borderBottom:`2.5px solid ${c}61`, padding:"0 0.06em 0.06em" }}>{it.term}</span>{" "}
              {it.read}
            </span>
          </motion.div>
        )
      })}
    </div>
  )
}

// Numbered boxes make every argument look like an assembly manual, and the
// number tells the reader nothing the order of the lines is not already
// telling them. The steps hang off one accent rail, each arriving under the
// one before it, and the final line, where the answer lands, carries the
// weight.
function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
    {steps.map((st,i)=>{
      const last=i===steps.length-1
      return (
        <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
          transition={{delay:0.1+i*0.12,type:"spring",stiffness:300,damping:24}}
          style={{display:"flex",alignItems:"stretch",gap:"0.85rem"}}>
          <div style={{width:14,flexShrink:0,display:"flex",flexDirection:"column",
            alignItems:"center"}}>
            <div style={{width:11,height:11,borderRadius:"50%",marginTop:"0.5rem",
              background:last?col:"transparent",border:`2.5px solid ${col}`}}/>
            {!last&&<div style={{width:2.5,flex:1,background:`${col}55`,marginTop:2}}/>}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62,minWidth:0,
            fontWeight:last?700:400,paddingBottom:last?0:"0.75rem"}}>{st}</div>
        </motion.div>
      )
    })}
  </div>
}

function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
    transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
    style={{marginTop:"0.75rem",borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}59`}}>
    <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
        color:TXT(col, dark),lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
    </div>
    {caption&&<div style={{padding:"0.7rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

// THE WARNING GLYPH USED TO STAND BESIDE THE TEXT, NOT ABOVE IT.
// A 1.3rem emoji plus its 0.7rem gutter is about 31px, and this note is
// usually three or four cards deep by the time it renders, so the body came
// out at 117px on a phone: ten characters a line, which is a column of word
// fragments rather than a paragraph. Three modules already set the mark as an
// absolute bar with the label on its own row; this is that shape, so every
// note in the project now reads the same and the text gets the full width.
// BEATS WITH THEIR OWN NAMES.
//
// ExSteps draws a chain where the ORDER is the point. Some notes are not a
// chain: they are two or three separate things said about one idea, and
// numbering them implies a sequence that is not there. Those used to be one
// paragraph with <br/><br/> in it, which is a block pretending to be three,
// and measured on a phone it printed as thirty-eight lines with no landing
// place in them.
//
// So: each beat carries a short name in mono above it, and a hairline
// separates it from the next. The names are the argument in four words each.
// A reader who only reads the names has still read the shape of the note,
// which is the thing a paragraph can never offer.
function ExBeats({dark,accent,beats=[]}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <div style={{marginTop:"0.15rem"}}>
    {beats.filter(b=>b&&b.read).map((b,i)=>(
      <div key={i} style={{minWidth:0,marginTop:i?"0.62rem":0,paddingTop:i?"0.58rem":0,
        borderTop:i?`1px solid ${col}2e`:"none"}}>
        {b.k&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),
          marginBottom:"0.28rem"}}>{b.k}</div>}
        <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.62}}>{b.read}</div>
      </div>
    ))}
  </div>
}

function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.warm
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
    className="kaus-notex" style={{marginTop:"0.85rem",position:"relative",overflow:"hidden",
      borderRadius:12,padding:"0.78rem 1rem 0.88rem 1.15rem",
      border:`1px solid ${col}33`,
      background:dark?`${col}16`:`${col}0d`}}>
    <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,width:5,
      background:col}}/>
    <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.3rem"}}>
      <span aria-hidden="true" style={{fontSize:"1.03rem",lineHeight:1,flexShrink:0}}>⚠️</span>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:0}}>{label}</div>
    </div>
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
  </motion.div>
}

// The closed button does not sit inert until clicked: a slow looping
// pulse-ring and a periodically wiggling bulb mark it as something to press,
// and the reveal gets a gradient header, a spring-in bulb pop and a soft
// shadow, so asking for help reads as a small reward rather than a plain
// expand.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const[shown,setShown]=useState(false)
  if(!hint)return null
  const col=accent||pal.sand
  return <div style={{marginBottom:"0.9rem"}}>
    {!shown?
      <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
        animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
        transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
        onClick={()=>{setShown(true);onOpen&&onOpen()}}
        style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,
          cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.2rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,fontWeight:700,letterSpacing:"0.04em"}}>
        <motion.span animate={{rotate:[0,-14,12,-8,0]}}
          transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
          style={{fontSize:"1.3rem",display:"inline-block"}}>💡</motion.span>
        <span>Need a hint?</span>
      </motion.button>
    :
      <motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
        transition={{type:"spring",stiffness:300,damping:20}}>
        <div style={{borderRadius:12,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
          <div style={{background:dark
              ? `linear-gradient(120deg, ${col}, ${col}bb)`
              // THE SECOND STOP WAS AN ALPHA: the accent at 73% over the
              // page is LIGHTER than the accent, so the white "HINT" ran
              // over a washed-out tail and measured 4.07:1, and 3.33:1 on
              // the palest accent. Two solid stops, each walked down by
              // whiteOn until white clears the bar, keep the run and lose
              // the hole in it.
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,padding:"0.7rem 1.2rem",
            display:"flex",alignItems:"center",gap:"0.6rem"}}>
            <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
              transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
              style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,
              textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
          </div>
          {/* Three properties of the hint payload, all of which work on hints
              that are plain strings so no call site has to change: the text
              is set at 1.25rem, it arrives one sentence at a time, and
              anything an author marked with strong gets the tinted monospace
              treatment the explanation panel already uses, so a formula
              inside a hint reads as a formula. */}
          {/* Pi hands the hint over himself, and each sentence is a numbered
              beat, which turns a two-sentence hint into two visible moves
              instead of one grey lump. Pi is silent here on purpose: the text
              beside him IS the delivery, and a second voice reading it over
              the challenge coach would be two Pis at once. */}
          <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
            borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
            <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
            {/* A 0.72rem digit inside a 22px filled disc is too small to read
                comfortably and too heavy to ignore, and it carries no
                information, since two or three sentences read top to bottom
                are already in order. A hairline rail with a dot on each beat
                expresses that same sequence by position instead of by
                notation, and the last dot wears a soft ring so the payoff
                line is marked as the landing point without a word. Each
                marker sits in a cell exactly one line-height tall and centres
                inside it, so it lands on the first line at any type size
                instead of being nudged there by a hand-tuned margin. */}
            {(()=>{
              const parts=(typeof hint==="string"
                ? hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
                : [hint])
              const many=parts.length>1
              const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
              return <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                  transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                  style={{flexShrink:0,marginTop:"-0.3rem"}}>
                  <Coach mood="thinking" size={36} showBubble={false} autoSpeak={false} dark={dark}/>
                </motion.div>
                <div style={{flex:1,minWidth:0,position:"relative"}}>
                  {many&&<motion.span aria-hidden="true"
                    initial={{scaleY:0}} animate={{scaleY:1}}
                    transition={{duration:0.5,delay:0.22,ease:"easeOut"}}
                    style={{position:"absolute",left:5,width:2,borderRadius:2,
                      top:`calc(${LINE} / 2)`,bottom:`calc(${LINE} / 2)`,
                      background:col,opacity:0.3,transformOrigin:"top"}}/>}
                  {parts.map((part,i)=>{
                    const lastOne=i===parts.length-1
                    return <motion.div key={i}
                      initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                      transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                      style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                        marginTop:i?"0.9rem":0}}>
                      {many&&<span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                        display:"flex",alignItems:"center",justifyContent:"center"}}>
                        <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                          background:col,display:"block",
                          boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                      </span>}
                      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                        lineHeight:1.68,display:"block",flex:1,minWidth:0}}>{part}</span>
                    </motion.div>
                  })}
                </div>
              </div>
            })()}
          </div>
        </div>
      </motion.div>}
  </div>
}
// Optional props, matching QuadraticModule's reference `MCQ`:
//   `coachTip`  Pi's read of the question: the rule that applies, the trap,
//               what to look at first, rendered under the ask.
//   `takeaway`  the one generalisable line worth carrying forward, on its own
//               tinted panel above the reasoning.
// `flavour` (which kind of challenge moment this is) and `bridge` (Pi's
// hand-over from the lesson immediately above) are real props on the
// signature, not just names used in the body: a call site passing flavour
// into a component that never declares it is a ReferenceError that kills the
// slide.
// ── The slide verdict ────────────────────────────────────────────────────────
// Everything else Pi says inside a chapter is about the mathematics, so a
// slide could be finished without anybody having noticed how it went. Every
// question on a slide reports how it went, first try or not, hint opened or
// not, and Pi reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide that had to be come back to gets
// the better sentence, because it is the one that actually taught something.
//
// The slide a question belongs to arrives through context, so a question
// buried three helper components deep still lands in the right tally without
// anything having to thread an id down to it by hand.
const SlideCtx = createContext(null)
const SLIDE_TALLY = {}
const TALLY_SUBS = new Set()
function fireTally(){ TALLY_SUBS.forEach(f => f()) }
function resetTally(){ for (const k in SLIDE_TALLY) delete SLIDE_TALLY[k]; fireTally() }
function record(id, meta){
  if (!id) return
  const t = SLIDE_TALLY[id] || (SLIDE_TALLY[id] = { n:0, first:0, hints:0, tries:0 })
  t.n += 1
  if (meta && meta.firstTry) t.first += 1
  if (meta && meta.usedHint) t.hints += 1
  t.tries += (meta && meta.tries) || 1
  // ── AND THE REP LEAVES THE CHAPTER ───────────────────────────────────────
  // Everything above this line has been running in all twenty-two chapters
  // for rounds and the number went nowhere: SlideVerdict, the one thing that
  // ever read SLIDE_TALLY, was neutered to `return null`, so every check a
  // reader answered inside a slide was counted and thrown away when they left
  // the chapter. The work was being done and not written down.
  //
  // One line, in the one function every check in this chapter already funnels
  // through, so no question and no slide has to know the diary exists.
  // trainingLog keeps counts and nothing else: not which question, not which
  // answer, not which chapter.
  try { noteRep({ firstTry: !!(meta && meta.firstTry) && !(meta && meta.usedHint) }) } catch {}
  fireTally()
}
function SlideScope({ id, children }){
  return <SlideCtx.Provider value={id}>{children}</SlideCtx.Provider>
}
// One counter per question instance. `mark` runs on every pick; only the
// first correct one closes the question, so going back to an already-answered
// question later never inflates the tally.
function useSlideTally(explicit){
  const ctx = useContext(SlideCtx)
  const id = explicit || ctx
  const tries = useRef(0), hinted = useRef(false), done = useRef(false)
  const onHint = () => { hinted.current = true }
  const mark = (ok) => {
    if (done.current) return
    tries.current += 1
    if (ok){
      done.current = true
      record(id, { firstTry: tries.current === 1, usedHint: hinted.current, tries: tries.current })
    }
  }
  return { id, onHint, mark }
}
// Reads its own slide's tally and says one true thing about it. Every branch
// is a fact about what just happened; none of them is praise for its own
// sake.
function SlideVerdict(){
  // DRAWS NOTHING, DELIBERATELY. This card used to sit at the foot of
  // every slide and remark on how the reader had done on it. Simone:
  // "perche sono futili". It also broke this project's own rule that Pi
  // teaches rather than comments, and it was spending the last word of
  // all 196 slides doing it. It was first neutered to `return null` with
  // the body left unreachable below; the body is now gone from all
  // sixteen chapters that carried a copy. The tally machinery above is
  // still live, because the slides still record their answers.
  return null
}
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
// WHERE IT WENT. Until now a wrong pick in this chapter was answered by the
// coach's short line and the takeaway, both of which are about the question.
// Neither says anything about the option the reader actually chose, so the
// same words came back whichever of the three wrong ones they picked. This
// band carries the sentence written for THAT option, and it never names the
// answer: the card stays open.
function WrongNote({ dark, children }) {
  const pal = P(dark)
  if (!children) return null
  return (
    <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
      style={{marginTop:"0.2rem", marginBottom:"0.75rem", position:"relative",
        borderRadius:12, overflow:"hidden",
        background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.72)",
        border:"1.5px solid rgba(163,45,45,0.35)",
        padding:"0.7rem 0.95rem 0.75rem 1.15rem"}}>
      <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,
        width:5,background:"#A32D2D"}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>where it went</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",accent,coachTip,wrongNote,wrongNotes,
  flavour="work",bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and used as both the visible
  // feedback header AND the embedded Coach's spoken message.
  const[reaction,setReaction]=useState("")
  // The anti-repeat refs must not be created fresh inside every instance:
  // that only stops ONE question repeating itself, never two sibling
  // questions on the same slide independently landing on the same line. A
  // slide that mounts several questions at once passes down ONE shared ref
  // pair; a single-question slide passes nothing and gets its own private
  // refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  {/* The challenge is a self-contained arena rather than more page: its own
      bordered, tinted panel with a soft glow in the slide's colour, the
      question in a card of its own at 1.55rem, and the options in a
      responsive grid with a hue per letter. A heading, a line of prose and a
      vertical stack of full-width buttons on the same background as the
      lesson above reads as more lesson, not as a moment. */}
  return <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over sits ABOVE the banner: it is about the lesson just
        finished, so it has to arrive before the moment the slide announces it
        has stopped teaching. */}
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question lives in here
        too, in a block of its own: it is part of the ask, it arrives with the
        ask, and nothing is withheld while a voice finishes. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="ag2d-mcq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {sel===null?`Pick one of ${options.length}`:ok?"Solved":"Try another"}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"grid",gap:"0.65rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
      {shuffled.map((origIdx,i)=>{
        const opt=options[origIdx]
        const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
        const isSelected=sel===i
        const isCorrectPick=isSelected&&i===newCorrect
        const isWrongPick=isSelected&&i!==newCorrect
        const dimmed=ok&&!isSelected   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";fw=800;sh="0 6px 20px rgba(163,45,45,0.22)"}
        return <motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick
            ? {opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}
            : {opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick
            ? {x:{duration:0.42}}
            : {delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>{if(ok)return;setSel(i);const right=i===newCorrect;setReaction(right?randomVariant(AG_CORRECT_LINES,correctMsgRef):randomVariant(AG_WRONG_LINES,wrongMsgRef));if(right){playSound("correct");onAnswer(true)}else{playSound("wrong");onAnswer(false)}}}
          style={{background:bg,border:`2px solid ${brd}`,borderRadius:16,padding:"0.95rem 1.05rem",
            textAlign:"left",color:TXT(txt, dark),fontSize:"1.3rem",fontWeight:fw,cursor:ok?"default":"pointer",
            display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
            lineHeight:1.4,boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}80`}`,
            color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}><Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That is it.":"Not quite")} size={36} showBubble={true} autoSpeak dark={dark}/></div>
      {/* The point leads, on right and wrong alike; the working still waits
          for a correct pick, because this question can be re-answered and the
          working would hand the answer over. */}
      {/* `sel` is the position ON SCREEN after the deal, so it has to be
          mapped back through the order before it can index a source-ordered
          list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      {ok?<ExplainPanel dark={dark}>{explanation}</ExplainPanel>
        :<div style={{marginTop:"0.9rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>No working yet. It would just hand you the answer. Pick again.</div>}
    </motion.div>}
  </div>
}
// `coachTip` and `takeaway` reach the typed-answer questions too, on the same
// terms as `MCQ` above: a question does not get a bare tease and an
// unstructured explanation just because the answer is typed instead of
// picked. Every question goes through here, so the slide it sits on knows how
// it went. The card itself is untouched: this only watches.
function NumQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <NumQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function NumQInner({given, onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic="Put it to work",accent,coachTip,
  flavour="work",bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  // Pi's reaction, computed once per check and used as both the visible
  // feedback header AND the embedded Coach's spoken message.
  const[reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  const col=accent||pal.sand
  // `res` alone cannot stop a double submission, so a check in flight is
  // tracked separately: two fast Enter presses would otherwise both pass the
  // `res===true` guard and settle the same attempt twice, scoring it twice
  // and arming two deferred steps.
  const inFlight=useRef(false)
  // Releasing the guard as soon as a check finishes is not enough either:
  // after a WRONG answer `res` is false, so the very next tap sails through
  // and settles again, and Enter auto-repeats while it is held, so a leant-on
  // key runs the wrong branch two or three times on one attempt. A wrong
  // check keeps the guard shut for a second. It cannot be a permanent lock,
  // because the reader stays on the question until it is right.
  const later=useTimers()
  function settle(ok2){setRes(ok2);setReaction(ok2?randomVariant(AG_CORRECT_LINES,correctMsgRef):randomVariant(AG_WRONG_LINES,wrongMsgRef));onAnswer?.(ok2)}
  async function check(){
    if(!val.trim()||res===true||inFlight.current)return
    inFlight.current=true
    let ok2=false
    // Graded in the browser; nothing is posted to a server.
    try{ok2=checkNumeric(val,answer)}catch{ok2=false}
    settle(ok2)
    if(ok2)inFlight.current=false
    else later(()=>{inFlight.current=false},1000)
  }
  return <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, above the banner. */}
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* Pi's read of the question sits inside the card, under a hairline,
        arriving with the ask instead of as a second spoken block. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(res!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} answered={res!==null} dark={dark} col={col} id="ag2d-numq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {res===true?"Solved":res===false?"Try another":"Type your answer"}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"flex",flexWrap:"wrap",gap:"0.6rem"}}>
      {/* The label above this field is a <span>, so it names the box to the
          eye and to nobody else: a screen reader read "edit, blank" with no
          idea what was being asked for. The only unnamed control in the
          whole application, found by sweeping all 177 slides. */}
      <input value={val} onChange={e=>{if(res===true)return;setVal(e.target.value);setRes(null)}}
        onKeyDown={e=>e.key==="Enter"&&check()} disabled={res===true}
        aria-label="Type your answer"
        style={{flex:"1 1 170px",minWidth:0,padding:"0.75rem 1.1rem",borderRadius:12,
          border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
          background:pal.card,color:pal.ink,fontSize:"1.2rem",fontFamily:"'DM Mono',monospace",outline:"none"}}/>
      <motion.button whileHover={res===true?{}:{scale:1.04,boxShadow:`0 6px 18px ${col}33`}}
        whileTap={res===true?{}:{scale:0.97}} onClick={check}
        style={{background:whiteOn(col),border:"none",borderRadius:12,padding:"0.75rem 1.5rem",color:"#fff",
          fontSize:"1.12rem",fontWeight:700,cursor:res===true?"default":"pointer",opacity:res===true?0.6:1}}>Check</motion.button>
    </div>
    <AnimatePresence>{res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
        boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}><Coach mood={res?"correct":"wrong"} message={reaction||(res?"That is it.":"Not quite")} size={36} showBubble={true} autoSpeak dark={dark}/></div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      {res?<ExplainPanel dark={dark}>{explanation}</ExplainPanel>
        :<div style={{marginTop:"0.9rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>No working yet. It would just hand you the answer. Try another.</div>}
    </motion.div>}</AnimatePresence>
  </div>
}

// Custom drag-based slider: rounded filled track, larger thumb. No native
// <input type="range">.
function RangeSlider({value,min,max,step=1,onChange,color,dark,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const pct=Math.max(0,Math.min(100,(value-min)/(max-min)*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX - rect.left - 13) / Math.max(1, rect.width - 26)))
    const raw=min+t*(max-min)
    return Math.min(max,Math.max(min,Math.round(raw/step)*step))
  }
  function down(e){
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    onChange(valAt(e.clientX))
  }
  function move(e){ if(dragging) onChange(valAt(e.clientX)) }
  function up(){ setDragging(false) }
  return <div style={{width:"100%"}}>
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{
        position:"relative",width:"100%",height:30,borderRadius:16,outline:"none",
        cursor:dragging?"grabbing":"pointer",touchAction:"none",
        background:`linear-gradient(to right, ${color} 0%, ${color} ${pct}%, ${trackBg} ${pct}%, ${trackBg} 100%)`,
      }}>
      <motion.div animate={{left:`calc(${pct}% + ${(13 - pct*26/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{
          position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",boxSizing:"border-box",
          background:color,border:`3px solid ${dark?"#1a1510":"#ffffff"}`,
          boxShadow:"0 2px 8px rgba(0,0,0,0.35)",translate:"-50% -50%",
          pointerEvents:"none"}}/>
    </div>
  </div>
}

// ── S0: Module intro, concept hook, no UI-mechanic steps ──────────────────────
// Drag and interaction instructions belong to AG_S1 onward, not here. The
// slide is built as a map: a coordinate grid stands in for the map's paper,
// and every idea, the real-world examples, the core concept and what is
// coming, is pinned to a specific spot on that grid and connected by route
// lines, instead of living in three separate card rows.
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// ── Lay a grid over it ───────────────────────────────────────────────────────
// SIMONE, ABOUT THE PARAGRAPHS THIS REPLACES: "non mi puoi presentare una
// pagina di solo testo per introdurre l'argomento, è noiosissimo e la cosa
// peggiore che puoi fare." Three paragraphs opened this chapter, and the
// thing they were describing is the one move in the whole subject: a shape
// sitting on blank paper, with nothing to calculate about it, and then a
// grid laid over it, after which every point on it has a name made of two
// numbers. That is a press, not a paragraph.
function GridDrop({ dark }) {
  const pal = P(dark)
  // ASK FOR JUST ABOVE THE FLOOR, not for the size this has at 390. A raw
  // viewBox number shrinks with the figure, and on a 320px phone this label
  // landed at 10.9px against an 11.5px floor. figPx(11.8, ...) leaves every
  // width from 390 up exactly as it was and grows the number only where it
  // would otherwise break the floor, which is the smallest change that works.
  const figRef = useRef(null), figK = useFigK(figRef)
  const [on, setOn] = useState(false)
  const W = 300, H = 190
  const ox = 30, oy = H - 28, u = 30          // origin and one unit
  const gx = v => ox + v * u
  const gy = v => oy - v * u
  // A curve that is plainly a curve and plainly not a function of nothing:
  // a quarter-ish arc of a circle of radius 4 centred on the origin.
  const arc = Array.from({length:40}, (_, i) => {
    const th = (i / 39) * (Math.PI / 2) * 0.92 + 0.04
    return `${i ? "L" : "M"}${gx(4 * Math.cos(th)).toFixed(1)},${gy(4 * Math.sin(th)).toFixed(1)}`
  }).join(" ")
  const PT = { x: 2.4, y: Math.sqrt(16 - 2.4 * 2.4) }   // on the curve
  return (
    <div style={{marginBottom:"1.15rem"}}>
      <div style={{borderRadius:16,overflow:"hidden",border:`1.5px solid ${pal.bdr}`,
        background:dark?"#14110d":"#fdfcf7",marginBottom:"0.7rem"}}>
        <svg ref={figRef} role="img" viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}
          aria-label={on
            ? "The same curve on a sheet that now carries a numbered grid. One point of the curve is marked and labelled with two numbers, 2.4 across and 3.2 up."
            : "A curve drawn on a blank sheet, with no grid, no numbers and nothing marked on it."}>
          {/* the grid, which arrives on the press */}
          <motion.g initial={false} animate={{opacity:on?1:0}} transition={{duration:0.45}}>
            {Array.from({length:9}).map((_, i) => (
              <g key={i}>
                <line x1={gx(i*0.5)} y1={gy(0)} x2={gx(i*0.5)} y2={gy(4.6)}
                  stroke={dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"} strokeWidth={1}/>
                <line x1={gx(0)} y1={gy(i*0.5)} x2={gx(4.6)} y2={gy(i*0.5)}
                  stroke={dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"} strokeWidth={1}/>
              </g>
            ))}
            <line x1={gx(0)} y1={gy(0)} x2={gx(4.8)} y2={gy(0)} stroke={pal.ink2} strokeWidth={1.6}/>
            <line x1={gx(0)} y1={gy(0)} x2={gx(0)} y2={gy(4.8)} stroke={pal.ink2} strokeWidth={1.6}/>
            {[1,2,3,4].map(v => (
              <g key={"t"+v}>
                <text x={gx(v)} y={gy(0)+15} textAnchor="middle" fontFamily="DM Mono"
                  fontSize={14} fill={pal.ink2}>{v}</text>
                <text x={gx(0)-7} y={gy(v)+4} textAnchor="end" fontFamily="DM Mono"
                  fontSize={14} fill={pal.ink2}>{v}</text>
              </g>
            ))}
          </motion.g>

          {/* the shape itself, there the whole time */}
          <path d={arc} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>

          {/* the point, once there is a grid that can name it */}
          <motion.g initial={false} animate={{opacity:on?1:0}} transition={{duration:0.4,delay:on?0.3:0}}>
            <line x1={gx(PT.x)} y1={gy(0)} x2={gx(PT.x)} y2={gy(PT.y)}
              stroke={pal.warm} strokeWidth={1.6} strokeDasharray="4,3" opacity={0.8}/>
            <line x1={gx(0)} y1={gy(PT.y)} x2={gx(PT.x)} y2={gy(PT.y)}
              stroke={pal.warm} strokeWidth={1.6} strokeDasharray="4,3" opacity={0.8}/>
            <circle cx={gx(PT.x)} cy={gy(PT.y)} r={5.5} fill={TXT(pal.sand, dark)}
              stroke={dark?"#0f0e0c":"#fff"} strokeWidth={2}/>
            <text x={gx(PT.x)+9} y={gy(PT.y)-8} fontFamily="DM Mono" fontSize={figPx(11.8, figK, 13)} fontWeight={700}
              fill={TXT(pal.sand, dark)}>(2.4, 3.2)</text>
          </motion.g>
        </svg>
      </div>

      <div style={{display:"flex",gap:"0.7rem",alignItems:"center",flexWrap:"wrap",
        marginBottom:"0.6rem"}}>
        <motion.button whileTap={{scale:0.97}} onClick={()=>setOn(v=>!v)} aria-pressed={on}
          style={{border:`2px solid ${pal.warm}`,borderRadius:12,minHeight:50,
            padding:"0.7rem 1.2rem",cursor:"pointer",
            background:on?(dark?`${pal.warm}1e`:`${pal.warm}10`):"transparent",
            color:TXT(pal.warm, dark),fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",fontWeight:800}}>
          {on ? "Take the grid away" : "Lay a grid over it →"}
        </motion.button>
      </div>

      <div role="status" aria-live="polite"
        style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62,minHeight:"4.6em"}}>
        {on
          ? <>Nothing was done to the curve. A grid was put under it, and now every point on it
              has a <b style={{color:TXT(pal.sand, dark)}}>name</b>: two numbers, how far across
              and how far up. Which means the shape can be written down, and written down means
              calculated with. <b style={{color:pal.warmT}}>That is the whole chapter.</b></>
          : <>A shape on a blank sheet. You can look at it, measure it with a ruler, argue about
              it, and that is exactly what geometry was for two thousand years, while <b style={{color:pal.sandT,fontWeight:800}}>algebra sat in another room with its letters and had nothing to say about any curve</b>.</>}
      </div>
    </div>
  )
}

function AG_S0({next,dark}){
  const pal=P(dark)
  // THE SAME SHAPE AS EVERY OTHER OPENING THAT NEEDED FIXING: a hundred
  // and thirty three words, a legend listing the eight slides ahead, a line
  // promising that every idea here starts with something you do, and then
  // one button that only went to the next page. The legend is gone and the
  // promise is kept on the page that makes it: one dot, and the two numbers
  // that say where it is. That is the whole of what Descartes did, and it
  // is not slide two's job, which is what you can work out once there are
  // TWO points.
  const [pt, setPt] = useState({ x: 2, y: 3 })
  // The cue goes once the reader has moved it, exactly as the drag cue on
  // the two-point playground later in this chapter does.
  const [ptTouched, setPtTouched] = useState(false)
  const dotBox = useRef(null)
  const dragging = useRef(false)
  const gridLine = dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)"
  const axisLine = dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.15)"
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:"A dot on a page is nowhere in particular until something underneath it says otherwise." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>One dot, two numbers</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.95rem"}}>
        What even is analytic geometry?
      </div>
    </motion.div>

    {/* THE PINNED MAP AND ITS THREE EXAMPLES ARE GONE. A grid panel held
        three map pins — 🗺️ Maps & GPS (41.4, 2.2), 🎮 Video game worlds
        (120, 340), 🌉 Bridge cables (x, 0.02x²), with hairlines running to
        a card in the middle reading "point = (x, y), geometry becomes
        algebra", and underneath it one line: "Three maps with nothing in
        common, and coordinates read all three."
        Three labels and a slogan are not an explanation. A reader who does
        not already know what analytic geometry is cannot learn it from the
        words "Bridge cables" and a pair in brackets, and that pin was
        printing an equation with an x² in it on the first screen of the
        chapter. Simone has named this habit as the project's central
        fault: quantity of things shown, in place of making sure one thing
        is understood.
        What replaces it is the story of the idea itself, in plain words,
        with ONE example carried all the way, the phone in the reader's
        pocket, and then straight into the dot they move themselves. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.15}}
      style={{marginBottom:"1.25rem"}}>
      <GridDrop dark={dark}/>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:0}}>
        Your phone does this to the whole planet. It says you are at{" "}
        <strong style={{color:pal.warmT}}>41.4, 2.2</strong> and that pair puts you on one spot
        in Barcelona, with no landmark and no street name. Two numbers did all of it.
      </p>
    </motion.div>

    {/* THE MAP KEY IS GONE AND THE DOT IS HERE INSTEAD. A dashed box listed
        the three things the next eight slides would cover, which is an
        outline nobody asked for, and it was the last thing between the
        reader and a button that only turned the page. What stands here now
        is the one idea the chapter is built on, small enough to find in
        five seconds: a dot has no name and no label, and two numbers say
        exactly where it is. */}
    {(() => {
      const LO = -1, HI = 7
      const sx = x => 26 + (x - LO) / (HI - LO) * 196
      const sy = y => 150 - (y - LO) / (HI - LO) * 140
      const snap = v => Math.round(Math.max(0, Math.min(6, v)) * 2) / 2
      // The drawing does not fill its own frame: sx puts x = -1 at 26 and
      // x = 7 at 222 inside a 240 wide viewBox, and sy puts the same range
      // between 150 and 10 inside a 168 tall one. Reading the pointer as a
      // plain fraction of the box, as this did at first, lands the dot
      // short of the finger by most of a square. The event is converted
      // into viewBox units first and then inverted through sx and sy, so
      // the dot sits exactly where it is being dragged.
      const fromEvent = e => {
        const el = dotBox.current; if (!el) return
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) return
        const px = ((e.clientX - r.left) / r.width) * 240
        const py = ((e.clientY - r.top) / r.height) * 168
        const vx = LO + ((px - sx(LO)) / (sx(HI) - sx(LO))) * (HI - LO)
        const vy = LO + ((sy(LO) - py) / (sy(LO) - sy(HI))) * (HI - LO)
        setPtTouched(true)
        setPt({ x: snap(vx), y: snap(vy) })
      }
      const whole = Number.isInteger(pt.x) && Number.isInteger(pt.y)
      return (
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.6}}
          style={{marginBottom:"0.9rem"}}>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.55rem"}}>
            Put the dot somewhere, then say where it is without pointing at it.
          </div>
          {/* THE SAME DRAG CUE THIS CHAPTER ALREADY USES. The two-point
              playground later on wears a pill with the moving ✥ glyph and
              the words "Drag A or B", and it drops the pill on first touch.
              A plain sentence saying "move the dot" describes the action
              without looking like the thing every other draggable in this
              app looks like. */}
          {!ptTouched && (
            <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
              <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
                background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
                borderRadius:20,padding:"0.42rem 1rem"}}>
                <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                  style={{display:"inline-block"}}>✥</motion.span>
                Drag the dot
              </span>
            </div>
          )}

          <div ref={dotBox}
            onPointerDown={e => { dragging.current = true
              try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* older engines */ }
              fromEvent(e) }}
            onPointerMove={e => { if (dragging.current) fromEvent(e) }}
            onPointerUp={() => { dragging.current = false }}
            onPointerCancel={() => { dragging.current = false }}
            role="application"
            aria-label={`A grid with one dot on it, now at x ${pt.x}, y ${pt.y}. Drag it, or move it with the arrow keys.`}
            tabIndex={0}
            onKeyDown={e => {
              const d = { ArrowLeft:[-0.5,0], ArrowRight:[0.5,0], ArrowUp:[0,0.5], ArrowDown:[0,-0.5] }[e.key]
              if (!d) return
              e.preventDefault()
              setPtTouched(true)
              setPt(v => ({ x: snap(v.x + d[0]), y: snap(v.y + d[1]) }))
            }}
            style={{maxWidth:360,margin:"0 auto",cursor:"grab",touchAction:"none",borderRadius:12}}>
            <svg viewBox="0 0 240 168" width="100%" style={{display:"block"}} aria-hidden="true">
              {[0,1,2,3,4,5,6].map(v => (
                <g key={"g"+v}>
                  <line x1={sx(v)} y1={sy(LO)} x2={sx(v)} y2={sy(HI)} stroke={gridLine} strokeWidth={1}/>
                  <line x1={sx(LO)} y1={sy(v)} x2={sx(HI)} y2={sy(v)} stroke={gridLine} strokeWidth={1}/>
                </g>
              ))}
              <line x1={sx(LO)} y1={sy(0)} x2={sx(HI)} y2={sy(0)} stroke={axisLine} strokeWidth={1.8}/>
              <line x1={sx(0)} y1={sy(LO)} x2={sx(0)} y2={sy(HI)} stroke={axisLine} strokeWidth={1.8}/>
              {[2,4,6].map(v => (
                <g key={"t"+v}>
                  <text x={sx(v)} y={sy(0)+14} fontSize={10} fontFamily="DM Mono"
                    fill={pal.ink2} textAnchor="middle">{v}</text>
                  <text x={sx(0)-7} y={sy(v)+3.5} fontSize={10} fontFamily="DM Mono"
                    fill={pal.ink2} textAnchor="end">{v}</text>
                </g>
              ))}
              {/* the two readings, drawn as the dot's own shadow on each axis */}
              <line x1={sx(pt.x)} y1={sy(0)} x2={sx(pt.x)} y2={sy(pt.y)}
                stroke={pal.warm} strokeWidth={2} strokeDasharray="4,3" opacity={0.75}/>
              <line x1={sx(0)} y1={sy(pt.y)} x2={sx(pt.x)} y2={sy(pt.y)}
                stroke={pal.sage} strokeWidth={2} strokeDasharray="4,3" opacity={0.75}/>
              <circle cx={sx(pt.x)} cy={sy(pt.y)} r={7.5} fill={TXT(pal.sand, dark)}
                stroke={dark ? "#0f0e0c" : "#ffffff"} strokeWidth={2.5}/>
            </svg>
          </div>

          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:pal.ink,marginTop:"0.5rem",letterSpacing:"0.02em"}}>
            ( <span style={{color:TXT(pal.warm, dark)}}>{pt.x}</span>
            {", "}
            <span style={{color:TXT(pal.sage, dark)}}>{pt.y}</span> )
          </div>

          <div style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
            marginTop:"0.4rem",maxWidth:"46ch",marginLeft:"auto",marginRight:"auto"}}>
            {whole
              ? <>Two numbers, and there is nowhere else on this grid they could mean.</>
              : <>Between the lines works too. Every place on the sheet has a pair, and every pair has one place.</>}
          </div>
        </motion.div>
      )
    })()}

    {/* THREE "WAS → NOW" CARDS STOOD HERE: Distance becomes Pythagoras, A
        line becomes a formula you can rearrange, A curve becomes something
        you can compute. Each one names a payoff the reader has no way to
        feel yet, and the first of them hands away slide 1's whole discovery
        in two words. One payoff, made concrete on the dot they have just
        been dragging, is worth more than three announced. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.55}}
      style={{marginBottom:"1.2rem"}}>
      <p className="kaus-prose" style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,
        margin:"0 0 0.7rem"}}>
        Watch what that buys you. Put a second dot on the grid and ask how far apart the two of
        them are.
      </p>
      <ExBeats dark={dark} accent={pal.warm} beats={[
        {k:"On bare paper", read:<>That is a question for a ruler, and the answer is however
          carefully you measured.</>},
        {k:"With coordinates", read:<>There is no ruler and no measuring: you have four numbers,
          and the distance is something you work out from them. Exactly, and the same answer every
          time, for dots too far apart to put on any sheet of paper.</>},
      ]}/>
      {/* "WORKING OUT HOW IS THE NEXT SCREEN" WAS A TRAILER, and the button
          directly under it already says where the reader is going. The pair
          of cards above leaves the question open, which is the better place
          to stop. */}
    </motion.div>

    <Next dark={dark} onClick={next} label="Now put two of them on it →"/>
  </>
}

// ── S1: Coordinates & distance ───────────────────────────────────────────────
function AG_S1({next,dark}){
  const pal=P(dark)
  const veryNarrow=useVeryNarrow()
  const[a,setA]=useState([1,4])
  const[b,setB]=useState([5,2])
  const[dragging,setDragging]=useState(null) // 'A' | 'B' | null
  // The affordance is visual: both handles breathe until the first drag, so
  // no sentence has to say which dots are grabbable.
  const[touchedPt,setTouchedPt]=useState(false)
  const svgRef=useRef(null)
  const figK = useFigK(svgRef)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // W and H are both 300 over 0..7 on both axes, so one unit is the same size
  // across and up. Everything on this slide is the right triangle whose legs
  // ARE Δx and Δy, and at 300 by 280 a unit is 34.9px across and 32px up, a
  // 9% squash, under which the 3-4-5 preset draws a triangle that is not
  // 3-4-5 on screen and the picture contradicts the arithmetic printed above
  // it.
  const W=300,H=300
  const GRID=7 // 0..7 coords
  const PAD=28
  const sx=v=>PAD+(v/GRID)*(W-PAD*2)
  const sy=v=>H-PAD-(v/GRID)*(H-PAD*2)
  const toGrid=(px,py)=>[
    Math.round(Math.max(0,Math.min(GRID,(px-PAD)/(W-PAD*2)*GRID))),
    Math.round(Math.max(0,Math.min(GRID,(H-PAD-py)/(H-PAD*2)*GRID))),
  ]

  const dx=b[0]-a[0], dy=b[1]-a[1]
  const dist=Math.sqrt(dx*dx+dy*dy)
  const mx=(a[0]+b[0])/2, my=(a[1]+b[1])/2

  function onSvgPointerDown(e){
    const rect=svgRef.current.getBoundingClientRect()
    const px=(e.clientX-rect.left)*W/rect.width
    const py=(e.clientY-rect.top)*H/rect.height
    const [gx,gy]=toGrid(px,py)
    const dA=Math.hypot(gx-a[0],gy-a[1])
    const dB=Math.hypot(gx-b[0],gy-b[1])
    if(dA<1.2||dB<1.2){
      setDragging(dA<dB?'A':'B')
      setTouchedPt(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }
  function onSvgPointerMove(e){
    if(!dragging)return
    const rect=svgRef.current.getBoundingClientRect()
    const px=(e.clientX-rect.left)*W/rect.width
    const py=(e.clientY-rect.top)*H/rect.height
    const [gx,gy]=toGrid(px,py)
    if(dragging==='A') setA([gx,gy])
    else setB([gx,gy])
  }
  function onSvgPointerUp(){setDragging(null)}
  // Both points are integer lattice points, which makes the keyboard the
  // easy case: Tab reaches each one and an arrow moves it one square. The
  // slide has nothing else to touch, so without this a reader working from
  // the keyboard cannot move A or B at all and the distance never changes.
  function ptKey(which, e){
    const [px,py] = which==='A' ? a : b
    let nx=px, ny=py
    if(e.key==="ArrowRight") nx=Math.min(GRID,px+1)
    else if(e.key==="ArrowLeft") nx=Math.max(0,px-1)
    else if(e.key==="ArrowUp") ny=Math.min(GRID,py+1)
    else if(e.key==="ArrowDown") ny=Math.max(0,py-1)
    else return
    e.preventDefault(); e.stopPropagation()
    setTouchedPt(true)
    if(which==='A') setA([nx,ny]); else setB([nx,ny])
  }

  // Special triangle detection. Nothing here computes a slope or a
  // right-angle flag: neither is read anywhere on this slide.
  const is345=Math.abs(dist-5)<0.05&&((Math.abs(dx)===3&&Math.abs(dy)===4)||(Math.abs(dx)===4&&Math.abs(dy)===3))

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Distance between two points is Pythagoras wearing a different hat." },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Analytic Geometry</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          In 1637 Descartes had one idea, and mathematics never went back.
        </div>
        {/* THIS LINE READ THE LAST SLIDE BACK: a grid went under a curve, a
            dot turned into (2.4, 3.2), and it is worth seeing what it buys.
            The paragraph directly beneath it then says what it buys, so the
            reader met the same thought twice before reaching anything new,
            and slide 0 had already ended by announcing this page. Descartes
            is the one thing this slide can open with that the last one did
            not say. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.7rem",marginBottom:"0.85rem"}}>
          He was not solving a geometry problem when he did it. He noticed that if a point is two
          numbers, then a question about shapes is a question about numbers, and people are
          enormously better at numbers.
        </div>
        {/* The drag instruction is a pill on the grid below, not the last
            sentence of a teaching paragraph. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>
          Give every point two numbers and the questions you used to answer by drawing turn into
          questions you answer by calculating. Three of them, to start with.
        </div>
      </div>

      {/* Three formulas, typographic */}
      <div style={{display:"flex",flexDirection:"column",gap:0,marginBottom:"1rem"}}>
        {[
          {col:pal.warm,sym:"d = √(Δx² + Δy²)",idea:"Distance: Pythagoras on the gap between the coordinates. The diagram below builds it live, right triangle and all."},
          {col:pal.sage,sym:"M = ((x₁+x₂)/2, (y₁+y₂)/2)",idea:<><b style={{color:pal.sandT,fontWeight:800}}>Midpoint: an old idea done twice.</b> Halfway between two numbers is their average, so halfway between {a[0]} and {b[0]} is ({a[0]}+{b[0]})/2 = {mx}. Do it for x and for y and you land on M, the dot below.</>},
          {col:"#7050d0",sym:"m = Δy / Δx",idea:"Slope: rise over run, in that order. Zero means flat, undefined means straight up."},
        ].map(({col,sym,idea},i)=>(
          <div key={i} style={{padding:"0.75rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* The formula is the object each row is about. */}
            {/* The midpoint formula is twenty-seven monospace characters and
                at a fixed 1.35rem it needs about 350px, which a phone does
                not have: it broke after the comma between the two halves, so
                the x half and the y half of ONE point sat on two lines, on
                the slide that exists to say midpoint is the same idea done
                twice. The three formulas share one size, because they are
                read as a set, so all three scale and none of them breaks. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem, 4.8vw, 1.35rem)",
              whiteSpace:"nowrap",color:TXT(col, dark),fontWeight:800,marginBottom:"0.3rem",
              letterSpacing:"-0.01em"}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{idea}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {!touchedPt&&(
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>✥</motion.span>
          Drag A or B
        </span>
      </div>
    )}

    {/* Draggable playground */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${dragging?pal.warm:pal.bdr}`,
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.5)":"0 8px 36px rgba(0,0,0,0.12)",
        transition:"border-color 0.2s"}}>

      {/* Header: coordinates + distance, large and clear */}
      <div className="kaus-cardx" style={{
        background:dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)",
        padding:"0.85rem 1.2rem 0"}}>

        {/* EVERY COLOUR IN THIS CARD IS READ ON THE DARK BRICK BAND, NOT ON
            THE PAGE. TXT walks a hue toward the page's opposite, so in light
            mode it handed back the dark-surface variants and printed them on
            a near-black panel: "16" in the distance formula measured 2.08:1.
            The literals below were authored for this band and are used
            straight; the three on the plain brick header further down are
            lifted further, because that band has no 25% black over it. */}
        {/* Row 1: coordinates of A and B */}
        <div style={{display:"flex",flexDirection:veryNarrow?"column":"row",
          gap:"0.5rem",alignItems:"stretch",marginBottom:"0.7rem"}}>
          {/* Point A */}
          <div style={{flex:1,background:"rgba(0,0,0,0.18)",borderRadius:12,
            padding:"0.55rem 0.8rem",border:"1.5px solid rgba(212,112,58,0.5)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:"rgba(255,255,255,0.68)",marginBottom:"0.22rem",letterSpacing:"0.1em"}}>
              POINT A
            </div>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"baseline"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.6)"}}>x</div>
                <motion.div key={`ax${a[0]}`} initial={{scale:1.35,color:"#ffcc88"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
                  {a[0]}
                </motion.div>
              </div>
              {/* A separator you cannot see is not a separator, it is a gap
                  with a character in it. Raised to where it reads as the
                  faint divider it was drawn to be. */}
              <div aria-hidden="true" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"rgba(255,255,255,0.4)",alignSelf:"center"}}>·</div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.6)"}}>y</div>
                <motion.div key={`ay${a[1]}`} initial={{scale:1.35,color:"#ffcc88"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
                  {a[1]}
                </motion.div>
              </div>
            </div>
          </div>

          {/* Distance, centre */}
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",
            justifyContent:"center",padding:"0 0.4rem",gap:"0.15rem"}}>
            <div style={{width:1,flex:1,background:"rgba(255,255,255,0.12)"}}/>
            <div style={{
              background:"rgba(0,0,0,0.25)",borderRadius:12,
              padding:"0.4rem 0.7rem",border:"2px solid rgba(255,255,255,0.35)",
              textAlign:"center",minWidth:56}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:"rgba(255,255,255,0.65)",letterSpacing:"0.1em",marginBottom:"0.15rem"}}>dist</div>
              <motion.div key={`d${dist.toFixed(1)}`}
                initial={{scale:1.3,color:"#ffe066"}} animate={{scale:1,color:"#fff"}}
                transition={{duration:0.3}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                  lineHeight:1,color:"#fff"}}>
                {dist.toFixed(2)}
              </motion.div>
            </div>
            <div style={{width:1,flex:1,background:"rgba(255,255,255,0.12)"}}/>
          </div>

          {/* Point B */}
          <div style={{flex:1,background:"rgba(0,0,0,0.18)",borderRadius:12,
            padding:"0.55rem 0.8rem",border:"1.5px solid rgba(112,80,208,0.5)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:"rgba(255,255,255,0.68)",marginBottom:"0.22rem",letterSpacing:"0.1em"}}>
              POINT B
            </div>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"baseline"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.6)"}}>x</div>
                <motion.div key={`bx${b[0]}`} initial={{scale:1.35,color:"#c8a8ff"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
                  {b[0]}
                </motion.div>
              </div>
              {/* A separator you cannot see is not a separator, it is a gap
                  with a character in it. Raised to where it reads as the
                  faint divider it was drawn to be. */}
              <div aria-hidden="true" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"rgba(255,255,255,0.4)",alignSelf:"center"}}>·</div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.6)"}}>y</div>
                <motion.div key={`by${b[1]}`} initial={{scale:1.35,color:"#c8a8ff"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
                  {b[1]}
                </motion.div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: formula strip */}
        {/* This strip IS the distance formula being filled in live, the one
            thing on the card to watch while dragging. The three live
            quantities carry the size a moving value needs, well past the 18px
            floor, and the operators around them step up with them so the line
            reads as one equation rather than as digits floating in
            punctuation. Δx² and Δy² are tinted to the warm and sage of the
            two dashed legs they come from, so the substitution is
            colour-linked to the picture. */}
        <div style={{background:"rgba(0,0,0,0.25)",padding:"0.55rem 0.9rem",
          display:"flex",alignItems:"center",gap:"0.45rem",flexWrap:"wrap"}}>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"rgba(255,255,255,0.72)"}}>d =</span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"rgba(255,255,255,0.8)"}}>√(</span>
          <motion.span key={`dx2${dx*dx}`}
            initial={{scale:1.25}} animate={{scale:1}} transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:"#ffb870"}}>
            {dx*dx}
          </motion.span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"rgba(255,255,255,0.6)"}}>+</span>
          <motion.span key={`dy2${dy*dy}`}
            initial={{scale:1.25}} animate={{scale:1}} transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:"#8fd8b8"}}>
            {dy*dy}
          </motion.span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"rgba(255,255,255,0.8)"}}>)</span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"rgba(255,255,255,0.6)"}}>= √</span>
          <motion.span key={`sum${dx*dx+dy*dy}`}
            initial={{scale:1.25}} animate={{scale:1}} transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:"rgba(255,255,255,0.95)"}}>
            {dx*dx+dy*dy}
          </motion.span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"rgba(255,255,255,0.6)"}}>= </span>
          <motion.span key={`res${dist.toFixed(2)}`}
            initial={{scale:1.2,color:"#ffe066"}} animate={{scale:1,color:"#fff"}} transition={{duration:0.3}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:"#fff"}}>
            {dist.toFixed(2)}
          </motion.span>
        </div>
      </div>

      {/* SVG, draggable */}
      <div style={{background:dark?"#110e06":"#fdf8f0",cursor:dragging?"grabbing":"default"}}>
        {/* The two legs and the hypotenuse, in that order, because that is
            the order the formula builds them in and the order the reader is
            being taught to see. The exact-right-triangle case is called out
            because it is the one the slide is hunting for. */}
        <svg role="img" aria-label={`Two points on a grid, A at ${a[0]}, ${a[1]} and B at ${b[0]}, ${b[1]}, with a right triangle drawn between them: ${say(Math.abs(dx),0)} across, ${say(Math.abs(dy),0)} up, and the straight line joining them measuring ${say(dist)}.${is345 ? " These are the sides of a 3, 4, 5 triangle." : ""}`}
          ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",touchAction:"none"}}
          onPointerDown={onSvgPointerDown}
          onPointerMove={onSvgPointerMove}
          onPointerUp={onSvgPointerUp}>

          {/* Grid */}
          {Array.from({length:8},(_,i)=>[
            <line key={`h${i}`} x1={PAD} y1={sy(i)} x2={W-PAD} y2={sy(i)}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>,
            <line key={`v${i}`} x1={sx(i)} y1={PAD} x2={sx(i)} y2={H-PAD}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>,
          ])}

          {/* Axes */}
          <line x1={sx(0)} y1={PAD} x2={sx(0)} y2={H-PAD}
            stroke={dark?"#6a5a38":"#c8b090"} strokeWidth={2}/>
          <line x1={PAD} y1={sy(0)} x2={W-PAD} y2={sy(0)}
            stroke={dark?"#6a5a38":"#c8b090"} strokeWidth={2}/>

          {/* Axis numbers */}
          {[1,2,3,4,5,6,7].map(v=>[
            <text key={`x${v}`} x={sx(v)} y={sy(0)+17} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#76694e"} textAnchor="middle">{v}</text>,
            <text key={`y${v}`} x={sx(0)-9} y={sy(v)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#76694e"} textAnchor="end">{v}</text>,
          ])}

          {/* Right-angle helper lines (dashed) */}
          <line x1={sx(a[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(a[1])}
            stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.5}/>
          <line x1={sx(b[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(b[1])}
            stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.5}/>

          {/* Δx and Δy labels */}
          {/* Both captions sit on the line AB, which is drawn at 2.5, and 3
              of outline leaves 1.5 a side: the line showed through the gaps
              between the glyphs. 6 closes them. */}
          <text x={sx((a[0]+b[0])/2)} y={sy(a[1])+(a[1]>b[1]?14:-6)}
            fontSize={19} fontFamily="DM Mono" fill={pal.warm} textAnchor="middle" fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={6} paintOrder="stroke" strokeLinejoin="round">
            Δx={neg(dx)}
          </text>
          {/* And Δy went LEFT of its own track whenever B was past x=4, which
              walks it back across the midpoint and the line. The grid runs to
              7 and the caption is a unit and a third wide, so there is room
              on the right of the track until B itself is nearly there. */}
          <text x={sx(b[0])+(b[0]<6?14:-14)} y={sy((a[1]+b[1])/2)+4}
            fontSize={19} fontFamily="DM Mono" fill={TXT(pal.sage, dark)}
            textAnchor={b[0]<6?"start":"end"} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={6} paintOrder="stroke" strokeLinejoin="round">
            Δy={neg(dy)}
          </text>

          {/* Line AB */}
          <line x1={sx(a[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(b[1])}
            stroke="#7050d0" strokeWidth={2.5} opacity={0.8}/>

          {/* Midpoint. Sage already means Δy on this grid, so the midpoint
              takes sand, and every M value in the text below is tinted sand
              to match this dot. */}
          <circle cx={sx(mx)} cy={sy(my)} r={6}
            fill={pal.sand} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
          {/* M stood to the RIGHT of its dot, which is the side the Δy
              caption comes from: 64% of the M was inside it. The midpoint is
              always left of the Δy track, so the other side of the dot is
              always free. */}
          {/* M ALSO HAS TO DODGE THE Δx CAPTION, not only the Δy one. That
              caption sits on the horizontal dashed line and picks its side
              from which of A and B is higher: below the line when A is
              higher, above it when B is. With a shallow line the midpoint
              is barely off that same track, so a label pinned above the dot
              landed in it (measured: 11 x 5 px into "Δx=4"). M now takes
              whichever side of its own dot the Δx caption did not. */}
          {(() => {
            // M HAS TWO CAPTIONS TO DODGE AND THEY MOVE. Δy rides the
            // vertical track at B's x; Δx is centred on the horizontal
            // track at the SAME x as the midpoint, so any label pinned
            // straight above or below the dot eventually lands in one of
            // them (measured at 11 x 7 px into "Δx=4"). Both tracks are
            // axis-aligned, and the one direction that is never axis
            // aligned is perpendicular to AB itself, so the label is
            // pushed out along that normal: it leaves the line at a right
            // angle whatever A and B are doing.
            const ux = sx(b[0]) - sx(a[0]), uy = sy(b[1]) - sy(a[1])
            const len = Math.hypot(ux, uy) || 1
            const nx = (-uy / len) * 17, ny = (ux / len) * 17
            return (
              <text x={sx(mx) + nx} y={sy(my) + ny + 5} fontSize={16} fontFamily="DM Mono"
                fill={TXT(pal.sand, dark)} fontWeight="bold" textAnchor="middle"
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">M</text>
            )
          })()}

          {/* 345 badge */}
          {is345&&<>
            <rect x={sx(mx)-30} y={sy(my)+10} width={60} height={20} rx={5}
              fill={pal.sage} opacity={0.95}/>
            <text x={sx(mx)} y={sy(my)+24} fontSize={14} fontFamily="DM Mono"
              fill="#fff" textAnchor="middle" fontWeight="bold">3-4-5 ✓</text>
          </>}

          {/* Point A */}
          {!touchedPt&&(
            <motion.circle initial={{r:13,opacity:0.75}} cx={sx(a[0])} cy={sy(a[1])} r={13} fill="none" stroke={pal.warm} strokeWidth={2.5}
              animate={{r:[13,24,13],opacity:[0.75,0,0.75]}}
              transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}/>
          )}
          <circle cx={sx(a[0])} cy={sy(a[1])} r={dragging==='A'?14:10}
            fill={pal.warm} opacity={0.15} style={{transition:"r 0.1s"}}/>
          <circle cx={sx(a[0])} cy={sy(a[1])} r={dragging==='A'?10:8}
            fill={pal.warm} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2.5}
            tabIndex={0} role="application" onKeyDown={e=>ptKey('A', e)}
            aria-label={`point A at ${a[0]}, ${a[1]}. Use the arrow keys to move it one square.`}
            style={{cursor:"grab",transition:"r 0.1s"}}/>
          <text x={sx(a[0])} y={sy(a[1])-15} fontSize={16} fontFamily="Fraunces,serif"
            fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight={700}>A</text>

          {/* Point B */}
          {!touchedPt&&(
            <motion.circle initial={{r:13,opacity:0.75}} cx={sx(b[0])} cy={sy(b[1])} r={13} fill="none" stroke="#7050d0" strokeWidth={2.5}
              animate={{r:[13,24,13],opacity:[0.75,0,0.75]}}
              transition={{duration:1.8,repeat:Infinity,ease:"easeOut",delay:0.35}}/>
          )}
          <circle cx={sx(b[0])} cy={sy(b[1])} r={dragging==='B'?14:10}
            fill="#7050d0" opacity={0.15} style={{transition:"r 0.1s"}}/>
          <circle cx={sx(b[0])} cy={sy(b[1])} r={dragging==='B'?10:8}
            fill="#7050d0" stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2.5}
            tabIndex={0} role="application" onKeyDown={e=>ptKey('B', e)}
            aria-label={`point B at ${b[0]}, ${b[1]}. Use the arrow keys to move it one square.`}
            style={{cursor:"grab",transition:"r 0.1s"}}/>
          <text x={sx(b[0])} y={sy(b[1])-15} fontSize={16} fontFamily="Fraunces,serif"
            fill="#7050d0" textAnchor="middle" fontWeight={700}>B</text>
        </svg>
      </div>

      {/* Live insight */}
      <div style={{padding:"0.75rem 1.2rem",
        background:dark?"rgba(0,0,0,0.15)":"rgba(255,255,255,0.85)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <motion.div key={`${a[0]}${a[1]}${b[0]}${b[1]}`}
          initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          {dx===0&&dy===0&&"A and B are the same point, so distance is 0."}
          {dx===0&&dy!==0&&<>Vertical line, so slope is undefined: Δx=0 means division by zero.</>}
          {dy===0&&dx!==0&&<>Horizontal line, so slope is exactly 0. No rise at all.</>}
          {is345&&<><strong style={{color:pal.sageT}}>3-4-5 Pythagorean triple.</strong> d=√(9+16)=√25=5. Midpoint M sits at (<strong style={{color:pal.sandT}}>{mx}</strong>, <strong style={{color:pal.sandT}}>{my}</strong>): average the x’s, average the y’s.</>}
          {!is345&&dx!==0&&dy!==0&&<>d = √({dx*dx}+{dy*dy}) = <strong style={{color:pal.warmT}}>{dist.toFixed(3)}</strong>. Pythagoras on coordinates. Midpoint M = (<strong style={{color:pal.sandT}}>{mx}</strong>, <strong style={{color:pal.sandT}}>{my}</strong>), just the average of the two x’s and the average of the two y’s.</>}
        </motion.div>
      </div>
    </motion.div>

      </>},
      {cue:"Where this came from, and what it bought", node:<>
    {/* ── Descartes turning geometry into algebra is a genuine idea, not a
        historical aside. Opening with a date and then listing three formulas
        leaves the date as the only thing marking the idea as important and
        never states the idea itself. It is stated here, at hero size, as the
        two-way dictionary it is.

        The second half is about the distance formula. Asserting "Pythagoras
        on the coordinate difference" ignores the two dashed legs that ARE the
        proof, already drawn and labelled Δx and Δy on the grid above. Naming
        them as the legs of a right triangle turns the formula into something
        that has been on screen all along. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${"#7050d0"}`,
        boxShadow:dark?"0 6px 28px rgba(112,80,208,0.3)":"0 6px 22px rgba(112,80,208,0.2)"}}>
      <div style={{background:"linear-gradient(120deg, #7050d0, #7050d0bb)",
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        The idea the whole module rests on
      </div>
      <div className="kaus-cardx" style={{padding:"1.1rem 1.25rem",
        background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.11)"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.85rem"}}>
          A <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>dictionary</b> between two languages that had
          nothing to say to each other.
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",gap:"0.6rem",
          marginBottom:"0.85rem"}}>
          {[
            {col:pal.warm,side:"Shape",ex:["a point","a line","a circle"],note:"things you draw"},
            {col:pal.sage,side:"Equation",ex:["a pair of numbers","y = mx + b","x² + y² = r²"],note:"things you compute with"},
          ].map(({col,side,ex,note})=>(
            <div key={side} style={{borderRadius:12,padding:"0.85rem 1rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(col, dark)}}>{side}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                lineHeight:1.75,marginTop:"0.35rem"}}>
                {ex.map((e,i)=><div key={i}>{e}</div>)}
              </div>
              <div style={{fontSize:"1.12rem",color:pal.ink2,marginTop:"0.35rem"}}>{note}</div>
            </div>
          ))}
        </div>

        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
          Give a shape an equation and a question about the shape becomes a question about{" "}
          <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>numbers</b>, which obey rules. The
          three formulas above are not facts to collect, they are the first entries in a
          dictionary you keep extending.
        </div>

        {/* The distance formula, made inevitable by the triangle already on
            screen. */}
        <div style={{borderRadius:12,padding:"0.9rem 1.05rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
            The first entry, and why it is forced
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
            Look back at the two dashed segments on the grid. They meet at a right angle, and the line AB
            is their <b style={{color:pal.warmT,fontWeight:800}}>hypotenuse</b>. There is nothing else the
            distance could be.
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em"}}>
            d² = <span style={{color:pal.warmT}}>Δx</span>² + <span style={{color:pal.sageT}}>Δy</span>²
          </div>
          <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.7,marginTop:"0.55rem"}}>
            Reach for it whenever a question mentions how far, how long, or a radius. It is the only tool
            here that turns two points into a single number.
          </div>
        </div>
      </div>
    </motion.div>

      </>},
      {cue:"Two pairs to try on the grid", node:<>
    {/* The two coordinate pairs are the only content in a three-line
        paragraph of stage directions, so they are tappable presets and the
        prose is gone. */}
    <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>Land it on a whole number</span>
      {/* Only presets that fit inside this grid's 0..7 range: parking B at
          (5,12) would put the handle off the visible canvas. The 5-12-13 case
          is the closing question's job instead, at the foot of this slide. */}
      {/* "3-4-5" and "3-4-5 again" name a fact, not an action, so neither
          label tells the reader that tapping it moves the two handles. Both
          say what the tap DOES, and the second one carries the point the row
          exists to make. */}
      {[[[0,0],[3,4],"Snap to 3-4-5"],[[1,1],[4,5],"Shift it, still 3-4-5"]].map(([pa,pb,lbl])=>(
        <motion.button key={lbl} whileHover={{y:-2,scale:1.04}} whileTap={{scale:0.96}}
          onClick={()=>{setA(pa);setB(pb);setTouchedPt(true);playSound("correct")}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,cursor:"pointer",
            color:TXT("#7050d0", dark),background:dark?"rgba(112,80,208,0.16)":"rgba(112,80,208,0.11)",
            border:"1.5px solid #7050d0",borderRadius:20,padding:"0.35rem 0.95rem"}}>
          {lbl}
        </motion.button>
      ))}
      <span style={{fontSize:"1.2rem",color:pal.ink2}}>
        the gaps decide the answer, not where the pair sits
      </span>
    </div>
      </>},
    ]}/>

    {/* The slide closes on the case the preset row above deliberately will
        not do: 5-12-13 does not fit in a 0..7 grid, so the handles cannot be
        dragged onto it and the formula has to be run. The playground hands
        the reader every other answer, which is precisely why the slide
        needed one it could not hand over. */}
    <NumQ dark={dark} topic="Off the grid, so you do it" accent={"#7050d0"} flavour="work"
      /* "You have spent this slide dragging two dots" is not true of a reader
         who has tapped nothing, and the playground pill above still reads
         "Drag A or B". What the grid WILL do says the same thing and holds
         before any drag. */
      coachTip="Nothing to drag here. Take the two gaps first, and only then reach for the root."
      q={<>A sits at <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>(1, 2)</b> and B at{" "}
        <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>(6, 14)</b>, which is well off the
        top of this grid.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          How far apart are they?
        </span></>}
      answer={13}
      hint="Δx = 6 − 1 and Δy = 14 − 2. Square each, add them, and the total is a perfect square, so the root comes out whole."
      takeaway={<>The formula never looked at where the pair sat, only at the two gaps, which is why it still works when the points are nowhere you can see them.</>}
      explanation={<>
        <ExFormula dark={dark} accent={"#7050d0"} formula="d = √(5² + 12²) = √(25 + 144) = √169 = 13"
          caption={<>The same right triangle as the presets above, with legs 5 and 12 instead of 3 and 4.</>}/>
        <ExNote dark={dark} accent={"#7050d0"} label="Why it had to be off the grid">
          Dragging the handles gives you the answer before you have thought about it. With B at
          (6, 14) the playground cannot reach, so the only route is the one the slide is about:
          two subtractions, two squares, one root.
        </ExNote>
      </>}
      onAnswer={v2=>{if(v2)setAns(true)}}/>
    {/* THREE POINTS GIVE AN AREA, AND NOTHING ON THIS CHAPTER SAID SO.
        Chapter 9 declares a `triangle-area-coordinates` skill and the
        practice pool carries a question against it, and no slide anywhere in
        the chapter mentioned the area of a triangle: a topic tested and
        never taught. It belongs here, directly after the distance, because
        it is the same move one step further on, and because everything it
        needs is a rectangle and three halves of rectangles. The picture
        carries the argument; the formula is only the picture, tidied. */}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sandT, dark),
        marginBottom:"0.45rem"}}>two points gave a length. three give an area</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.7rem"}}>
        Nobody measures the sides. You box the triangle in, and then take away the three
        right-angled pieces left over in the corners. Every one of those is a width times a
        height, halved.
      </div>
      <svg viewBox="0 0 320 190" width="100%" style={{display:"block",marginBottom:"0.6rem"}}
        role="img" aria-label="A triangle with corners at (1,1), (5,2) and (3,6), drawn inside the smallest rectangle that holds it. The three right-angled pieces between the triangle and the rectangle are shaded.">
        <rect x={70} y={32} width={160} height={115} fill="none" stroke={pal.ink2}
          strokeWidth={1.4} strokeDasharray="5 4" opacity={0.75}/>
        {[["70,147 230,124 230,147"],["230,124 150,32 230,32"],["150,32 70,147 70,32"]].map(([pts],i)=>(
          <polygon key={i} points={pts} fill={pal.ink2} opacity={dark?0.16:0.11}/>
        ))}
        <polygon points="70,147 230,124 150,32" fill={TXT(pal.sandT, dark)} opacity={0.3}
          stroke={TXT(pal.sandT, dark)} strokeWidth={2.2} strokeLinejoin="round"/>
        {[[70,147,"A (1, 1)",-2,16],[230,124,"B (5, 2)",9,4],[150,32,"C (3, 6)",-20,-8]].map(([x,y,t,ox,oy])=>(
          <g key={t}>
            <circle cx={x} cy={y} r={4.5} fill={TXT(pal.sandT, dark)}/>
            <text x={x+ox} y={y+oy} fontFamily="DM Mono" fontSize={14} fontWeight="bold"
              fill={pal.ink2}>{t}</text>
          </g>
        ))}
      </svg>
      <div style={{textAlign:"center",borderRadius:12,padding:"0.8rem 0.7rem",
        marginBottom:"0.6rem",background:dark?`${pal.sand}1c`:`${pal.sand}12`,
        border:`1.5px solid ${pal.sand}66`}}>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",
          fontSize:"clamp(0.9rem,4.1vw,1.25rem)",fontWeight:800,color:pal.ink,lineHeight:1.5}}>
          Area = ½ |x₁(y₂−y₃) + x₂(y₃−y₁) + x₃(y₁−y₂)|
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          marginTop:"0.35rem",lineHeight:1.6}}>
          the rectangle and its three corners, multiplied out and tidied up. It goes by the
          shoelace formula, after the way the subscripts cross over each other.
        </div>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.5rem"}}>
        For the three points above: ½ |1(2−6) + 5(6−1) + 3(1−2)| = ½ |−4 + 25 − 3| ={" "}
        <b style={{color:TXT(pal.sandT, dark)}}>9</b>. The bars are there because the three
        points can be taken in either order, and an area has no business being negative.
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        And if it comes out as <b style={{color:TXT(pal.sandT, dark)}}>0</b>, there was never a
        triangle: three points enclosing nothing are three points on one straight line.
      </div>
    </motion.div>}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        Two numbers per point is all it takes to make geometry computable.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="d=√(Δx²+Δy²) · M=average coords · m=Δy/Δx"/>
      <Next dark={dark} onClick={next} label="One line, four ways to write it →"/>
    </motion.div>}
  </>
}

function AG_S2({next,dark}){
  const pal=P(dark)
  const[p1,setP1]=useState([1,3])
  const[p2,setP2]=useState([4,9])
  const[form,setForm]=useState("si")
  const[dragging,setDragging]=useState(null)
  const[showPerp,setShowPerp]=useState(false)
  // The handles announce themselves until first touched.
  const[touchedLinePt,setTouchedLinePt]=useState(false)
  const svgRef=useRef(null)
  const figK = useFigK(svgRef)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // One scale for both axes. This slide's second half exists to show that
  // perpendicular slopes multiply to −1, and at 300 by 270 over 0..9 both
  // ways a unit is 27.1px across and 23.8px up, a 14% squash, under which the
  // ⊥ toggle draws a line that visibly does NOT meet the main one at a
  // right angle.
  const W=300,H=300,PAD=28,GRID=9
  const sx=v=>PAD+(v/GRID)*(W-PAD*2)
  const sy=v=>H-PAD-(v/GRID)*(H-PAD*2)
  const toGrid=(px,py)=>[
    Math.round(Math.max(0,Math.min(GRID,(px-PAD)/(W-PAD*2)*GRID))),
    Math.round(Math.max(0,Math.min(GRID,(H-PAD-py)/(H-PAD*2)*GRID))),
  ]

  const dx=p2[0]-p1[0],dy=p2[1]-p1[1]
  // Two points on the same square fix no line at all, and treating that as
  // "vertical" had the slide write down x = 3 for it.
  const samePt=dx===0&&dy===0
  const isVert=dx===0&&!samePt
  const m=(isVert||samePt)?null:dy/dx
  const b=m===null?null:p1[1]-m*p1[0]
  const mr=m===null?null:Math.round(m*100)/100
  const br=b===null?null:Math.round(b*100)/100
  const mPerp=m===null||m===0?null:Math.round(-1/m*100)/100

  const clipLine=(sl,ic,vx)=>{
    if(vx!==undefined)return`${sx(vx).toFixed(1)},${sy(0).toFixed(1)} ${sx(vx).toFixed(1)},${sy(GRID).toFixed(1)}`
    const pts=[]
    for(let x=-1;x<=GRID+1;x+=0.06){
      const y=sl*x+ic
      if(y>=-0.5&&y<=GRID+0.5)pts.push(`${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
    }
    return pts.join(" ")
  }
  const mainPts=samePt?null:isVert?clipLine(null,null,p1[0]):clipLine(m,b)
  const midX=(p1[0]+p2[0])/2,midY=(p1[1]+p2[1])/2
  const bPerp=mPerp===null?null:midY-mPerp*midX
  const perpPts=mPerp!==null&&bPerp!==null?clipLine(mPerp,bPerp):null

  const mStr=mr===null?"∞":`${mr}`
  const bAbs=br===null?0:Math.abs(br)
  const bSign=br===null?"":br>=0?" + ":" − "
  // Standard form prints its coefficients with the typographic minus the rest
  // of the module uses; interpolating a raw number puts an ASCII hyphen next
  // to it.
  const neg=v=>`${v<0?"−":""}${Math.abs(v)}`

  const forms={
    si:{label:"Slope-intercept",tag:"y = mx + b",col:pal.warm,
      eq:samePt?"one point fixes no line":isVert?"no m, so no y = mx + b":`y = ${mStr}x${bSign}${bAbs}`,
      why:<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>The line crosses the y-axis at <strong>(0, b)</strong>. Take any other point (x, y) on it.</>,
          <>Slope between those two is what slope always is: (y − b)/(x − 0) = m, that is{" "}
            <strong>(y − b)/x = m</strong>.</>,
          <>Multiply through by x and the form falls out: <strong>y = mx + b</strong>, which also
            lets the intercept itself back in, where the fraction was undefined.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="When to reach for it">
          Slope and y-intercept both sit in plain sight, so this is the form you want when the job
          is to <strong>draw the line</strong>.
        </ExNote>
      </>},
    ps:{label:"Point-slope",tag:"y − y₁ = m(x − x₁)",col:pal.sage,
      eq:samePt?"one point fixes no line":isVert?"no m, so no point-slope form":`y − ${p1[1]} = ${mStr}(x − ${p1[0]})`,
      why:<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Pick any point (x, y) on the line other than the known point (x₁, y₁).</>,
          <>Being the same straight line forces one thing: <strong>(y − y₁)/(x − x₁) = m</strong>.</>,
          <>Clear the fraction by multiplying through by (x − x₁), and the form falls out: <strong>y − y₁ = m(x − x₁)</strong>. Clearing it also lets the known point itself back in, where the fraction was undefined.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Nothing to memorise">
          This is the slope formula with the fraction cleared, one algebra step and no new idea.
          If you ever forget it, you can rebuild it in ten seconds.
        </ExNote>
      </>},
    // What standard form buys the reader is live on this very slide: it is
    // the ONLY one of the three that can write a vertical line, because it
    // never needs a slope to exist. "Both variables on the left, useful for
    // solving systems" is what the comparison table below already says, so a
    // panel built on it would say nothing of its own and say it twice. The
    // vertical case below names standard form rather than saying "only one
    // form works".
    sf:{label:"Standard",tag:"ax + by = c",col:"#7050d0",
      eq:samePt?"one point fixes no line":isVert?`x = ${p1[0]}`:`${neg(-mr)}x + y = ${neg(br)}`,
      why:<>
        <ExSteps dark={dark} accent={"#7050d0"} steps={[
          <>Nothing is solved for y, so x and y sit on the same footing and either one is allowed to vanish.</>,
          <>Let the y term go and you are left with <strong>ax = c</strong>, which is a vertical line.</>,
          <>The other two forms both start from m, and a vertical line has no m, so this is the only one of the three that can write every line there is.</>,
        ]}/>
      </>},
  }
  const cur=forms[form]

  function onPtrDown(e,pt){setDragging(pt);setTouchedLinePt(true);svgRef.current.setPointerCapture(e.pointerId)}
  function onPtrMove(e){
    if(!dragging)return
    const rect=svgRef.current.getBoundingClientRect()
    const[gx,gy]=toGrid((e.clientX-rect.left)*W/rect.width,(e.clientY-rect.top)*H/rect.height)
    if(dragging==='p1')setP1([gx,gy]);else setP2([gx,gy])
  }
  function onPtrUp(){setDragging(null)}
  // Both points sit on integer squares, so the keyboard answer is one square
  // per press. This slide's only control is the drag, and the line, its
  // slope and its intercept are all read off these two points.
  function ptKey(which, e){
    const [px,py] = which==='p1' ? p1 : p2
    let nx=px, ny=py
    if(e.key==="ArrowRight") nx=Math.min(GRID,px+1)
    else if(e.key==="ArrowLeft") nx=Math.max(0,px-1)
    else if(e.key==="ArrowUp") ny=Math.min(GRID,py+1)
    else if(e.key==="ArrowDown") ny=Math.max(0,py-1)
    else return
    e.preventDefault(); e.stopPropagation()
    setTouchedLinePt(true)
    if(which==='p1') setP1([nx,ny]); else setP2([nx,ny])
  }

  // Contextual insight based on slope value
  const slopeInsight=(()=>{
    if(samePt)return"Both points are on the same square, so there is no line and no slope: Δy and Δx are both 0."
    if(isVert)return"Straight up, so there is no slope to report. m=Δy/Δx with Δx=0, and nothing divides by zero."
    if(mr===0)return"Dead flat, slope 0. Walk as far right as you like and y never hears about it."
    if(mr===1)return"Slope 1, the 45° diagonal. One step right, one step up. Rise and run are the same length."
    if(mr===-1)return"Slope −1, the same 45° diagonal going the other way. One step right, one step down."
    if(mr>0)return`Slope ${mStr}: for every 1 step right, y rises by ${mStr}. Positive means it climbs left to right.`
    return`Slope ${mStr}: for every 1 step right, y drops by ${Math.abs(mr)}. Negative means it falls left to right.`
  })()


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"One line, three costumes, and all three rewrite themselves as you drag." },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Lines</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          One line.<br/>
          <span style={{color:TXT(pal.sage, dark)}}>Three algebraic faces.</span>
        </div>
        {/* The drag instruction is a pill on the playground. */}
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          Two points handed you a distance and a midpoint. Join them up and you have the
          plainest object on the plane, and the one algebra has the most to say about.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          Same geometry every time: each form puts one thing in plain sight and keeps the other
          two quiet.
        </div>
      </div>
    </motion.div>

    {!touchedLinePt&&(
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>✥</motion.span>
          Move a point
        </span>
      </div>
    )}

    {/* ── Main playground card ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${cur.col}55`,
        boxShadow:dark?`0 8px 40px ${cur.col}22`:`0 8px 32px ${cur.col}14`,
        transition:"border-color 0.3s,box-shadow 0.3s"}}>

      {/* Header: large equation + three tab buttons */}
      <motion.div
        animate={{background:
          form==="si"?dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)":
          form==="ps"?dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)":
          dark?"linear-gradient(135deg,#180e2a,#2c1848)":"linear-gradient(135deg,#280e4a,#401868)"}}
        transition={{duration:0.35}} className="kaus-cardx" style={{padding:"0.9rem 1.2rem 0"}}>

        {/* Tag + equation */}
        <div style={{marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:"rgba(255,255,255,0.74)",letterSpacing:"0.12em",marginBottom:"0.35rem"}}>
            {cur.tag}
          </div>
          {/* The equation is the thing this slide is about, so it is the
              biggest thing in the card. */}
          <motion.div key={cur.eq} initial={{opacity:0,scale:1.12}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:340,damping:22}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
              color:"#fff",fontWeight:800,lineHeight:1.12,letterSpacing:"-0.02em"}}>
            {cur.eq}
          </motion.div>
        </div>

        {/* Three form tabs */}
        <div style={{display:"flex",gap:"0.25rem"}}>
          {Object.entries(forms).map(([key,{label,col}])=>(
            <button key={key} onClick={()=>setForm(key)}
              style={{flex:1,padding:"0.5rem 0.3rem",borderTop: "none", borderRight: "none", borderLeft: "none",cursor:"pointer",
                borderRadius:"8px 8px 0 0",textAlign:"center",
                background:form===key?"rgba(255,255,255,0.13)":"rgba(0,0,0,0.18)",
                borderBottom:form===key?`3px solid ${col}`:"3px solid transparent",
                transition:"all 0.18s"}}>
              {/* These used to break at their own hyphens and leave the
                  three tabs on three baselines, which is why the size was
                  fluid down to 0.74rem, under twelve pixels. The box now
                  reserves two lines in all three tabs, so they share a
                  baseline whether a label wraps or not, and no tab has to
                  be set smaller than it can be read at. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                lineHeight:1.2,minHeight:"2.4em",display:"flex",alignItems:"center",
                justifyContent:"center",
                color:TXT(form===key?"#fff":"rgba(255,255,255,0.55)", dark),
                fontWeight:form===key?800:600}}>{label}</div>
            </button>
          ))}
        </div>
      </motion.div>

      {/* SVG */}
      <div style={{background:dark?"#0d110a":"#f0f6ec"}}>
        {/* Two dots decide one line, and the two numbers the slide is
            about, the slope and where it cuts the y-axis, are read off
            that line rather than off the dots. The vertical case has no
            slope at all, and saying "undefined" is the lesson there. */}
        <svg role="img" aria-label={samePt
            ? `Both points are on the same square of the grid, at ${p1[0]}, ${p1[1]}, so no line is drawn: one point lies on infinitely many lines and fixes none of them.`
            : isVert
            ? `Two points on a grid at ${p1[0]}, ${p1[1]} and ${p2[0]}, ${p2[1]}, one directly above the other, so the line through them is vertical: it has no slope and never meets the y-axis anywhere but at x = ${p1[0]}.`
            : `Two points on a grid at ${p1[0]}, ${p1[1]} and ${p2[0]}, ${p2[1]}, with a straight line through them. It ${mr === 0 ? "runs flat, level all the way" : `${mr > 0 ? "rises" : "falls"} ${say(Math.abs(mr))} for every 1 across`} and crosses the y-axis at ${say(br)}.`}
          ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",touchAction:"none",cursor:dragging?"grabbing":"default"}}
          onPointerMove={onPtrMove} onPointerUp={onPtrUp} onPointerCancel={onPtrUp}>
          {Array.from({length:10},(_,i)=>[
            <line key={`h${i}`} x1={PAD} y1={sy(i)} x2={W-PAD} y2={sy(i)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`v${i}`} x1={sx(i)} y1={PAD} x2={sx(i)} y2={H-PAD}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
          ])}
          <line x1={PAD} y1={sy(0)} x2={W-PAD} y2={sy(0)} stroke={dark?"#4a6040":"#80a070"} strokeWidth={2}/>
          <line x1={sx(0)} y1={PAD} x2={sx(0)} y2={H-PAD} stroke={dark?"#4a6040":"#80a070"} strokeWidth={2}/>
          {/* Perpendicular */}
          {showPerp&&perpPts&&<polyline points={perpPts} fill="none"
            stroke="#c03050" strokeWidth={2} strokeDasharray="6,4" opacity={0.65}/>}
          {showPerp&&<circle cx={sx(midX)} cy={sy(midY)} r={5}
            fill="#c03050" stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={2}/>}

          {/* Main line */}
          {mainPts&&<polyline points={mainPts} fill="none"
            stroke={cur.col} strokeWidth={3.5} strokeLinecap="round" opacity={0.9}/>}

          {/* Slope triangle */}
          {!isVert&&dx!==0&&<>
            <line x1={sx(p1[0])} y1={sy(p1[1])} x2={sx(p2[0])} y2={sy(p1[1])}
              stroke={pal.warm} strokeWidth={2} strokeDasharray="5,4" opacity={0.7}/>
            <line x1={sx(p2[0])} y1={sy(p1[1])} x2={sx(p2[0])} y2={sy(p2[1])}
              stroke={pal.sage} strokeWidth={2} strokeDasharray="5,4" opacity={0.7}/>
            <text x={sx((p1[0]+p2[0])/2)} y={sy(p1[1])+(dy>=0?15:-7)}
              fontSize={18} fontFamily="DM Mono" fill={pal.warm}
              textAnchor="middle" fontWeight="bold"
              stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={3} paintOrder="stroke">Δx={neg(dx)}</text>
            <text x={sx(p2[0])+(p2[0]>=5?-13:13)} y={sy((p1[1]+p2[1])/2)+4}
              fontSize={18} fontFamily="DM Mono" fill={pal.sage}
              textAnchor={p2[0]>=5?"end":"start"} fontWeight="bold"
              stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={3} paintOrder="stroke">Δy={neg(dy)}</text>
          </>}

          {/* y-intercept dot */}
          {!isVert&&br!==null&&br>=0&&br<=GRID&&<>
            <circle cx={sx(0)} cy={sy(br)} r={7}
              fill={pal.warm} stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={2.5}/>
            <text x={sx(0)+13} y={sy(br)-8} fontSize={18} fontFamily="DM Mono"
              fill={TXT(pal.warm, dark)} fontWeight="bold"
              stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={3} paintOrder="stroke">b={br}</text>
          </>}

          {/* Draggable points */}
          {[['p1',p1,pal.warm],['p2',p2,"#7050d0"]].map(([key,pt,col])=>(
            <g key={key} style={{cursor:"grab"}} onPointerDown={e=>onPtrDown(e,key)}
              tabIndex={0} role="application" onKeyDown={e=>ptKey(key, e)}
              aria-label={`point ${key==='p1'?'one':'two'} at ${pt[0]}, ${pt[1]}. Use the arrow keys to move it one square.`}>
              {!touchedLinePt&&(
                <motion.circle initial={{r:13,opacity:0.75}} cx={sx(pt[0])} cy={sy(pt[1])} r={13} fill="none" stroke={col} strokeWidth={2.5}
                  animate={{r:[13,24,13],opacity:[0.75,0,0.75]}}
                  transition={{duration:1.8,repeat:Infinity,ease:"easeOut",delay:key==='p1'?0:0.35}}/>
              )}
              <circle cx={sx(pt[0])} cy={sy(pt[1])} r={dragging===key?16:11}
                fill={col} opacity={0.18} style={{transition:"r 0.12s"}}/>
              <circle cx={sx(pt[0])} cy={sy(pt[1])} r={dragging===key?10:7}
                fill={col} stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={2.5}
                style={{transition:"r 0.12s"}}/>
              {/* The pair of coordinates always sat 16 above its dot, and
                  these dots are draggable to the top row of the grid: at
                  (4,9) the label printed at y=-4 and the reader saw its
                  bottom half. It flips under the dot when the sky runs out,
                  and its centre stays a half-label away from either side. */}
              <text x={Math.max(30,Math.min(W-30,sx(pt[0])))}
                y={sy(pt[1])>30?sy(pt[1])-16:sy(pt[1])+28} fontSize={17} fontFamily="DM Mono"
                fill={col} textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={5} paintOrder="stroke" strokeLinejoin="round">({pt[0]},{pt[1]})</text>
            </g>
          ))}

          {/* The grid numbers go on after the line that crosses them: drawn
              with the axes, the "1" on the x axis was cut in half by the
              line through the two points. */}
          {[1,2,3,4,5,6,7,8,9].map(v=>[
            <text {...figHalo(dark?"#0d110a":"#f0f6ec")} key={`x${v}`} x={sx(v)} y={sy(0)+16} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#6a8060":"#4e653c"} textAnchor="middle">{v}</text>,
            <text {...figHalo(dark?"#0d110a":"#f0f6ec")} key={`y${v}`} x={sx(0)-8} y={sy(v)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#6a8060":"#4e653c"} textAnchor="end">{v}</text>,
          ])}
        </svg>
      </div>

      {/* ── Info panel below SVG, three rows ── */}
      <div style={{background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.07)"}`}}>

        {/* Row 1: slope + y-int numbers + slope calculation */}
        <div style={{padding:"0.75rem 1.2rem",
          display:"flex",gap:"0.7rem",alignItems:"center",
          borderBottom:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.06)"}`}}>
          <div style={{textAlign:"center",minWidth:58,padding:"0.4rem 0.7rem",borderRadius:9,
            background:dark?`${cur.col}18`:`${cur.col}0e`,border:`1.5px solid ${cur.col}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT(cur.col, dark),fontWeight:800,marginBottom:"0.08rem"}}>slope m</div>
            <motion.div key={mStr} initial={{scale:1.3,color:TXT(cur.col, dark)}} animate={{scale:1}}
              transition={{duration:0.2}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,color:pal.ink}}>
              {mStr}
            </motion.div>
          </div>
          {!isVert&&<div style={{textAlign:"center",minWidth:50,padding:"0.4rem 0.7rem",borderRadius:9,
            background:dark?`${pal.warm}12`:`${pal.warm}09`,border:`1.5px solid ${pal.warm}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.warmT,fontWeight:800,marginBottom:"0.08rem"}}>y-int b</div>
            <motion.div key={br} initial={{scale:1.3}} animate={{scale:1}} transition={{duration:0.2}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,color:pal.ink}}>
              {br}
            </motion.div>
          </div>}
          <div style={{flex:1,fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:pal.ink2,lineHeight:1.55}}>
            {!isVert&&<motion.span key={`${dy}${dx}`}
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.2}}>
              m = <span style={{color:pal.sageT}}>Δy</span>/<span style={{color:pal.warmT}}>Δx</span>
              {" "}= <span style={{color:pal.sageT}}>{dy}</span>/<span style={{color:pal.warmT}}>{dx}</span>
              {" "}= <strong style={{color:TXT(cur.col, dark)}}>{mStr}</strong>
            </motion.span>}
            {isVert&&<span style={{color:pal.ink2}}>Δx = 0, so m is undefined</span>}
          </div>
        </div>

        {/* Row 2: what this slope means (contextual) */}
        <div style={{padding:"0.65rem 1.2rem",
          borderBottom:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.06)"}`}}>
          <motion.div key={slopeInsight} initial={{opacity:0,x:4}} animate={{opacity:1,x:0}}
            transition={{duration:0.22}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
            {slopeInsight}
          </motion.div>
        </div>

        {/* Row 3: current form explanation */}
        <div style={{padding:"0.65rem 1.2rem",
          borderBottom:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.06)"}`}}>
          {/* A column, not a row. The pill carries "Slope-intercept" at
              0.98rem mono and refuses to shrink, which left the sentence
              beside it about a hundred pixels wide on a phone, reading one
              or two words to the line with the whole left side empty. */}
          <motion.div key={form} initial={{opacity:0,x:4}} animate={{opacity:1,x:0}}
            transition={{duration:0.22}}
            style={{display:"flex",flexDirection:"column",gap:"0.4rem",alignItems:"flex-start"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT(cur.col, dark),fontWeight:800,padding:"0.24rem 0.65rem",borderRadius:6,
              background:dark?`${cur.col}18`:`${cur.col}0c`,flexShrink:0}}>
              {cur.label}
            </div>
            <div style={{width:"100%",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.7}}>{cur.why}</div>
          </motion.div>
        </div>

        {/* Row 4: perpendicular.
            IT WRAPS, because the button does not shrink. The toggle is
            flexShrink:0 at about 140px and the sentence beside it needs
            its own width: at 320 the card gives this row 250, the
            sentence was squeezed into 112 starting at x=207, and it
            painted 34px out through the panel's rounded edge. Allowed to
            wrap, the sentence drops under the button on the narrowest
            phone and stays beside it everywhere else. */}
        {!isVert&&mPerp!==null&&<div style={{padding:"0.6rem 1.2rem",
          display:"flex",alignItems:"center",gap:"0.8rem",flexWrap:"wrap"}}>
          {/* Only one `border` is declared in this style object: a second one
              silently wins and leaves the first as noise. The coloured border
              is the one that says whether ⊥ is on. */}
          <button onClick={()=>setShowPerp(v=>!v)}
            style={{minHeight:44,padding:"0.35rem 0.9rem",borderRadius:6,cursor:"pointer",
              background:showPerp?"#c03050":"transparent",
              border:`1.5px solid ${showPerp?"#c03050":"rgba(192,48,80,0.35)"}`,
              color:TXT(showPerp?"#fff":"#c03050", dark),
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              transition:"all 0.18s",flexShrink:0}}>
            {/* The label says a second line appears on the grid. "⊥ perp."
                names a symbol, not an action. */}
            {showPerp?"Hide ⊥ line":"Show ⊥ line"}
          </button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.6,flex:"1 1 180px",minWidth:0}}>
            {/* The perpendicular slope is exactly −Δx/Δy, so this line says
                where the −1 comes from: the two gaps cancel. Multiplying the
                two DISPLAYED slopes, both already rounded to 2dp, prints
                readouts such as "0.22 × −4.5 = −0.99 (= −1 ✓)", which
                contradicts its own tick in the same breath. The card further
                down draws the same argument in full. */}
            {showPerp
              ?<>Perp. slope = −Δx/Δy = <strong style={{color:TXT("#c03050", dark)}}>{mPerp}</strong>
                {" · "}multiply it by m and the Δy cancels the Δy, the Δx cancels the Δx,
                and only the <strong style={{color:TXT("#c03050", dark)}}>minus</strong> is left</>
              :"Perpendicular: slope flips sign and inverts. m₁ × m₂ = −1."}
          </div>
        </div>}
      </div>
    </motion.div>

      </>},
      {cue:"The same line written three ways", node:<>
    {/* ── Three-form comparison, typographic, no cards ── */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        color:pal.ink2,fontWeight:800,textTransform:"uppercase",
        letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
        All three forms: same line, different story
      </div>
      {!isVert&&[
        {col:pal.warm,tag:"Slope-intercept",eq:`y = ${mStr}x${bSign}${bAbs}`,
         note:"Slope and y-intercept both sitting in plain sight, which is everything you need to draw it."},
        {col:pal.sage,tag:"Point-slope",eq:`y − ${p1[1]} = ${mStr}(x − ${p1[0]})`,
         note:`Built straight out of the point (${p1[0]},${p1[1]}) and the slope ${mStr}, with no rearranging asked of you.`},
        {col:"#7050d0",tag:"Standard",eq:`${neg(-mr)}x + y = ${neg(br)}`,
         note:"Both variables on the left and neither one privileged, which is the shape elimination wants to eat."},
      ].map(({col,tag,eq,note},i)=>(
        <div key={tag} style={{
          display:"grid",gridTemplateColumns:"120px 1fr",
          alignItems:"start",gap:"0.8rem",padding:"0.7rem 0",
          borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.22rem",
              textTransform:"uppercase",letterSpacing:"0.06em"}}>{tag}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              color:TXT(col, dark),fontWeight:800}}>{eq}</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.6,paddingTop:"0.15rem"}}>{note}</div>
        </div>
      ))}
      {samePt&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,padding:"0.5rem 0",lineHeight:1.7}}>
        Both points are on the same square. One point sits on infinitely many lines, so there is
        no line here to write down in any form at all. Move one of them.
      </div>}
      {isVert&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,padding:"0.5rem 0",lineHeight:1.7}}>
        You have just broken two of the three forms. There is no m to put in{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>y = mx + b</b> or in{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>y − y₁ = m(x − x₁)</b>, so only{" "}
        <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>standard form</b> survives, as x = {p1[0]}.
        Move a point back off the vertical to get all three again.
      </div>}
    </div>

      </>},
      {cue:"Why perpendicular slopes multiply to −1", node:<>
    {/* ── The perpendicular rule m₁·m₂ = −1 is stated in the panel above
        and repeated in the level badge, and reads as a coincidence worth
        memorising unless it is explained. It is what a quarter turn does to a
        slope triangle: turning the triangle 90° swaps the roles of rise and
        run and reverses one of them, and the product of the two slopes
        collapses to −1 with nothing left to remember. The picture below is
        the same slope triangle already drawn on the grid above, rotated. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #c03050",
      boxShadow:dark?"0 6px 26px rgba(192,48,80,0.28)":"0 6px 20px rgba(192,48,80,0.18)"}}>
      <div style={{background:"linear-gradient(120deg, #c03050, #c03050bb)",
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        Why perpendicular slopes multiply to −1
      </div>
      <div className="kaus-ansx kaus-cardx" style={{padding:"1.05rem 1.2rem",background:dark?"rgba(192,48,80,0.11)":"rgba(192,48,80,0.045)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.42,marginBottom:"0.8rem"}}>
          Turn the slope triangle a <b style={{color:TXT("#c03050", dark),fontWeight:800}}>quarter turn</b> and read
          it again.
        </div>

        {/* 164 rather than 150 of viewBox height, for the caption below. It
            is 43 characters at 12px, which is about 240 units of the 280 this
            figure has, and it was centred at x=225, the middle of the right
            hand triangle rather than of the picture: it ran from 105 to 345
            and the last four words were cut off by the frame. It is two
            centred lines now, and the frame has the room for them. */}
        {/* The prose around this figure gives the conclusion and the caption
            inside it gives the summary. Neither says which leg is which, and
            that is the entire argument: the same two lengths change places
            and one of them ends up pointing down. */}
        <svg role="img" aria-label="Two right triangles side by side with a curved ninety degree arrow turning the left one into the right one. In the left triangle the orange leg is the run, lying along the bottom, and the green leg is the rise, standing up from its right-hand end. In the right triangle the same two lengths have changed places: the green one now lies along the top as the run and the orange one hangs downward as the rise, and that downward direction is where the minus sign comes from."
          viewBox="0 0 280 164" width="100%" style={{display:"block",maxWidth:330,margin:"0 auto 0.75rem"}}>
          {/* original triangle: run 3 across, rise 2 up */}
          <line x1={20} y1={120} x2={95} y2={120} stroke={pal.warm} strokeWidth={3}/>
          <line x1={95} y1={120} x2={95} y2={70} stroke={pal.sage} strokeWidth={3}/>
          <line x1={20} y1={120} x2={95} y2={70} stroke={pal.ink2} strokeWidth={2.5}/>
          <text x={57} y={137} fontSize={15} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight="bold">run</text>
          <text x={103} y={99} fontSize={15} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight="bold">rise</text>

          {/* the turn */}
          <path d="M 130 95 Q 152 78 174 95" fill="none" stroke="#c03050" strokeWidth={2.5}/>
          <polygon points="174,95 166,89 168,99" fill="#c03050"/>
          <text x={152} y={72} fontSize={14} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight="bold">90°</text>

          {/* rotated triangle: run 2 across, rise 3 DOWN */}
          <line x1={200} y1={55} x2={250} y2={55} stroke={pal.sage} strokeWidth={3}/>
          <line x1={250} y1={55} x2={250} y2={130} stroke={pal.warm} strokeWidth={3}/>
          <line x1={200} y1={55} x2={250} y2={130} stroke={pal.ink2} strokeWidth={2.5}/>
          <text x={225} y={48} fontSize={15} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} textAnchor="middle" fontWeight="bold">run</text>
          <text x={256} y={97} fontSize={15} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight="bold">rise</text>
          <text x={140} y={148} fontSize={12} fontFamily="Fraunces,serif" fill={dark?"#8a7a58":"#76694e"}
            textAnchor="middle">same two lengths, swapped,</text>
          <text x={140} y={161} fontSize={12} fontFamily="Fraunces,serif" fill={dark?"#8a7a58":"#76694e"}
            textAnchor="middle">one now downward</text>
        </svg>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.75rem"}}>
          {[
            {lab:"Original",eq:<>m₁ = <span style={{color:pal.sageT}}>rise</span> / <span style={{color:pal.warmT}}>run</span></>},
            {lab:"Turned 90°",eq:<>m₂ = −<span style={{color:pal.warmT}}>run</span> / <span style={{color:pal.sageT}}>rise</span></>},
          ].map(({lab,eq})=>(
            <div key={lab} style={{borderRadius:12,padding:"0.65rem 0.8rem",textAlign:"center",
              border:"1.5px solid rgba(192,48,80,0.45)",
              background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:pal.ink2}}>{lab}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:pal.ink,marginTop:"0.2rem"}}>{eq}</div>
            </div>
          ))}
        </div>

        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          Multiply them and the rise cancels the rise, the run cancels the run, and all that survives is
          the <b style={{color:TXT("#c03050", dark),fontWeight:800}}>minus sign</b> the turn introduced. That is the
          entire content of m₁ · m₂ = −1.
        </div>
        <div style={{marginTop:"0.5rem",fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.7}}>
          It also explains the one exception: a horizontal line has no rise to swap in, so its
          perpendicular is vertical and has no slope at all.
        </div>
      </div>
    </div>
      </>},
    ]}/>

    {/* `prove`: the working checks itself by feeding the unused point back
        in, which is what makes a pair of points worth one equation. No tab of
        this slide claims anywhere that two points fix one line and no other,
        so the bridge no longer credits it with having said so. */}
    {/* The ask sits on its own closing line, as on S1. */}
    <MCQ dark={dark} topic="Two points to an equation" accent={pal.sage} flavour="prove"
      coachTip="Try the point you did not build from."
      q={<>A line passes through <b style={{color:pal.warmT,fontWeight:800}}>(−1, 5)</b> and{" "}
        <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>(2, −1)</b>, neither of which is
        anywhere on the graph above.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          Which equation is it?
        </span></>}
      /* All four options are equations, so none is pickable on length alone.
         A correct option carrying the whole derivation against three bare
         distractors gives itself away without a symbol being read. The slope
         step and the substitution check are in the ExSteps below, which is
         where working belongs. */
      options={[
        "y = −2x + 3",
        "y = 2x − 3",
        "y = −3x + 2",
        "y = −2x − 3",
      ]}
      wrongNotes={[
        null,
        "The slope came out positive, so the rise and the run were divided the other way round. Going from (−1, 5) to (2, −1), y falls by 6 while x climbs by 3, and a fall against a climb is a negative slope.",
        "−3 and 2 are the right pair of numbers standing in each other’s places. Work the slope out on its own first, then put one of the two points back in to find where the line crosses the y-axis.",
        "The slope is right and the intercept is not. Put (2, −1) into y = −2x + b: −1 = −4 + b, so b is +3.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sage} formula="y = −2x + 3"
          caption={<>Everything below collapses into this one line, and it is the only line both points can sit on.</>}/>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Slope before anything else: Δy/Δx = (−1 − 5)/(2 − (−1)) = −6/3 = <strong>−2</strong>.
            The y value falls as x rises, so the sign was settled before any arithmetic.</>,
          <>Point-slope with (−1, 5): y − 5 = −2(x + 1), which tidies to <strong>y = −2x + 3</strong>.</>,
          <>Feed x = 2 back in: −4 + 3 = <strong>−1</strong>, which is exactly where the second point sits.</>,
        ]}/>
      </>}
      takeaway={<>Two points always fix one line, so you can substitute the point you did not use as a free check. An equation that fails it is wrong no matter how the algebra looked.</>}
      hint="Find the slope from the two coordinate gaps before anything else, and watch which way y goes: DOWN as x goes up. Then ask which of the line forms takes a slope and a single point as its two ingredients."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Every option here is built from a 2 and a 3, so the digits tell you nothing. Settle the slope first, sign and size together: y drops 6 while x climbs 3, so m = −2, and that leaves two standing, separated only by the intercept.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        Three forms, one line. Each was built to show you a different thing, and each hides the rest.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="y=mx+b · y−y₁=m(x−x₁) · parallel: same m · perp: m₁m₂=−1"/>
      {/* The badge claims the parallel case, so the slide has to deliver it.
          It is one line from the perpendicular argument already made above:
          no turn at all leaves the rise-over-run triangle alone. */}
      <div style={{padding:"0.85rem 1rem",borderRadius:12,marginTop:"0.8rem",marginBottom:"0.8rem",
        background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        border:`1.5px solid ${pal.warm}55`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        <div className="kaus-prose">
          <strong style={{color:pal.warmT}}>And the case with no turn in it at all.</strong>
        </div>
        <ExBeats dark={dark} accent={pal.warm} beats={[
          {k:"A quarter turn", read:<>Swaps the rise and the run and flips one sign, which is
            where m₁m₂ = −1 came from.</>},
          {k:"No turn at all", read:<>The triangle is left exactly as it was, so the second line
            climbs the same amount over the same run as the first and the two never close the gap
            between them: <strong style={{color:pal.warmT}}>parallel is m₁ = m₂</strong>, and the
            only thing left to tell two parallel lines apart is b.</>},
        ]}/>
      </div>
      <Next dark={dark} onClick={next} label="Slice a cone and see what falls out →"/>
    </motion.div>}
  </>
}

function AG_S3({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  // The naming of the four distance rules lives on AG_S3B now, and so does
  // the state it writes to; what was left here was a useState nothing read.
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Every label in the four conic figures sits on top of a curve, a dashed
  // measurement or an axis, and none of them had a halo: "vertex" and "focus"
  // on the parabola were both struck through by the arm of the parabola
  // itself. The halo colour is the exact background the figures are drawn on,
  // two levels up, so the punched-out gap reads as empty page rather than as
  // a pale outline.
  const HALO=figHalo(dark?"#0e0c08":"#fafaf6",3.5)

  const conics=[
    {
      key:"circle",col:pal.warm,label:"Circle",
      formula:"(x−h)² + (y−k)² = r²",
      // Each "Where it comes from" line starts where the panel above stops.
      // Restating the rule already printed in its own coloured card two
      // inches up, and repeating the derivation worked in full directly
      // underneath, leaves four cards that say nothing the reader has not
      // just read.
      origin:"Only one fixed point appears in the rule, so no direction out of the centre differs from any other. That is why a single number settles the whole curve, and why the circle is the one conic you can draw with a pin, a taut string and nothing else.",
      fact:"The unit circle (h=k=0, r=1) is the entire foundation of trigonometry. Every sine and cosine value is a coordinate on it.",
      real:"Wheels, radar, ripples in water, the cross-section of any cylinder.",
      svg:(col)=>{
        const W=280,H=180,cx=140,cy=95,r=72
        // Four conics, four drawings, and each one draws the DEFINING
        // condition rather than just the shape: the radius out of the
        // centre, the two strings to the foci, the two equal drops to focus
        // and directrix, the two strings whose difference holds. The formula
        // is printed above each card, so that is what the labels carry, the
        // condition and not the equation.
        return <svg role="img" aria-label="A circle drawn on faint axes, with a dot at its centre labelled h, k, and one dashed line running from that centre out to the rim, labelled r. Every point of the rim is that same distance from the centre."
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Subtle grid */}
          {[-1,0,1].map(v=>[
            <line key={`h${v}`} x1={20} y1={cy+r*v} x2={W-20} y2={cy+r*v} stroke="rgba(128,128,128,0.11)" strokeWidth={1}/>,
            <line key={`v${v}`} x1={cx+r*v} y1={16} x2={cx+r*v} y2={H-12} stroke="rgba(128,128,128,0.11)" strokeWidth={1}/>
          ])}
          {/* Axes */}
          <line x1={20} y1={cy} x2={W-20} y2={cy} stroke="rgba(128,128,128,0.2)" strokeWidth={1.5}/>
          <line x1={cx} y1={16} x2={cx} y2={H-12} stroke="rgba(128,128,128,0.2)" strokeWidth={1.5}/>
          {/* Circle */}
          <circle cx={cx} cy={cy} r={r} fill={`${col}12`} stroke={col} strokeWidth={2.5}/>
          {/* Radius */}
          <line x1={cx} y1={cy} x2={cx+r} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.7}/>
          <text {...HALO} x={cx+r/2} y={cy-10} fontSize={17} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight="bold">r</text>
          {/* Centre */}
          <circle cx={cx} cy={cy} r={5} fill={col}/>
          <text {...HALO} x={cx+11} y={cy-9} fontSize={15} fontFamily="Fraunces,serif" fill={col} fontWeight={700}>(h, k)</text>
          {/* No "1" and "−1" labels here. The two lines they would annotate
              are not the coordinate axes: they are drawn through (h, k), the
              centre, so the numbers would measure nothing, and a general
              circle has no business being labelled as if it were the unit
              circle. */}
        </svg>
      },
    },
    {
      key:"ellipse",col:pal.sage,label:"Ellipse",
      formula:"x²/a² + y²/b² = 1",
      origin:[
        "Two pins and a slack loop of string: a pencil pulled taut against the loop keeps that sum fixed for you, and traces the curve.",
        "Push the same condition through the algebra and it settles into x²/a²+y²/b²=1, where a is the reach along the long axis and b the reach along the short one.",
        "Divide each coordinate by its own reach, square, add, and the total is always 1.",
      ],
      fact:"Kepler 1609: every planet orbits in an ellipse with the Sun at one focus. This shattered the assumption of perfect circular orbits.",
      real:"Planetary orbits, satellite transfer orbits, lithotripsy (breaking kidney stones with focused sound waves).",
      svg:(col)=>{
        const W=280,H=180,cx=140,cy=92,a=108,b=62
        const c2=Math.sqrt(a*a-b*b)
        return <svg role="img" aria-label="An ellipse drawn on faint axes, wider than it is tall, with dashed half-axes from the centre labelled a along the long way and b along the short way. Two dots inside it on the long axis are the foci, F one and F two, and from one point on the rim two dashed strings run, one to each focus."
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <line x1={16} y1={cy} x2={W-16} y2={cy} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          <line x1={cx} y1={14} x2={cx} y2={H-12} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          {/* Ellipse */}
          <ellipse cx={cx} cy={cy} rx={a} ry={b} fill={`${col}10`} stroke={col} strokeWidth={2.5}/>
          {/* Semi-axes */}
          <line x1={cx} y1={cy} x2={cx+a} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.6}/>
          <line x1={cx} y1={cy} x2={cx} y2={cy-b} stroke={col} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.6}/>
          <text {...HALO} x={cx+a/2} y={cy+17} fontSize={17} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight="bold">a</text>
          <text {...HALO} x={cx+11} y={cy-b/2} fontSize={17} fontFamily="DM Mono" fill={col} fontWeight="bold">b</text>
          {/* Foci */}
          {[-1,1].map(s=>(
            <g key={s}>
              <circle cx={cx+s*c2} cy={cy} r={5} fill={col} opacity={0.75}/>
              <text {...HALO} x={cx+s*c2} y={cy+18} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">F{s>0?'₂':'₁'}</text>
            </g>
          ))}
          {/* Distance lines from a point on ellipse to foci */}
          {/* The card claims the SUM of these two distances never changes, so
              both are drawn, labelled, and their sum named. */}
          {(()=>{const px=cx+a*Math.cos(0.9),py=cy-b*Math.sin(0.9)
            return<>
            <line x1={px} y1={py} x2={cx-c2} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.65}/>
            <line x1={px} y1={py} x2={cx+c2} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.65}/>
            <circle cx={px} cy={py} r={4.5} fill={col}/>
            <text {...HALO} x={(px+cx-c2)/2-4} y={(py+cy)/2-6} fontSize={14} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">d₁</text>
            <text {...HALO} x={(px+cx+c2)/2+8} y={(py+cy)/2-2} fontSize={14} fontFamily="DM Mono"
              fill={col} fontWeight="bold">d₂</text>
            {/* The caption names the sum without printing it. (d1+d2) is a
                count of SVG pixels, so "d₁ + d₂ = 216 = 2a" dresses a pixel
                count as a mathematical constant, and at 13px monospace it
                runs about 330px wide inside a 280-wide viewBox, clipped at
                both ends. */}
            <text {...HALO} x={cx} y={H-6} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">d₁ + d₂ = 2a, the same everywhere</text>
          </>})()}
        </svg>
      },
    },
    {
      key:"parabola",col:"#d04808",label:"Parabola",
      formula:"y = ax²  ·  (x−h)² = 4p(y−k)",
      origin:[
        "Put the focus at (0, p) and the directrix at y = −p, and set the two distances equal: √(x² + (y−p)²) = y + p.",
        "Square both sides and the y² and the p² cancel off each side, leaving x² = 4py, which is y = ax² with a = 1/(4p). Nothing was assumed but the vertex sitting at the origin with the axis upright.",
        "It is the only conic whose two distances are equal, and that balance is what leaves it with a single focus instead of a matched pair.",
        "Tip the balance, asking for the focus distance to be a fixed fraction of the directrix distance, and the other two come back, each with a line of its own: the ellipse when that fraction is less than 1, the hyperbola when it is greater.",
        "The four rules stated earlier on this slide take the other route, through two foci and no line, which is why a line appeared there only for the parabola.",
      ],
      fact:[
        "Throw a stone sideways in a vacuum and treat gravity as the same everywhere: the path is a parabola exactly, not approximately.",
        "Both conditions are doing work. Air turns a cannonball’s path into something shorter and steeper on the way down, and over distances where gravity visibly points somewhere else, the exact curve is an ellipse with the Earth’s centre as a focus.",
      ],
      real:"Projectile motion, satellite dishes, telescope mirrors, suspension bridge cables, car headlights.",
      svg:(col)=>{
        const W=280,H=200,cx=140,base=170
        const UX=26, KY=16          // curve drawn as py = base − KY·(dx/UX)²
        const pts=[]
        for(let x=-4.5;x<=4.5;x+=0.08){
          const px=cx+x*UX, py=base-x*x*KY
          if(py>=14&&py<=H-8) pts.push(`${px.toFixed(1)},${py.toFixed(1)}`)
        }
        // In pixels the curve is y = X²/(4p) with 1/(4p) = KY/UX², so the
        // focal distance is forced to be p = UX²/(4·KY) and nothing else. It
        // is computed rather than set to a flat ±14px from the vertex, which
        // belongs to no curve actually drawn and makes the two "d" segments
        // labelled equal below come out 85px and 91px.
        const pDist=UX*UX/(4*KY)
        const focusY=base-pDist
        const directY=base+pDist
        return <svg role="img" aria-label="A parabola opening upward with its lowest point marked vertex. A dot just above the vertex is marked focus, and a dashed horizontal line the same distance below it is marked directrix. From one point on the curve two lines are drawn the same length, one up to the focus and one straight down to the directrix."
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <line x1={cx} y1={14} x2={cx} y2={H-8} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          {/* Directrix */}
          <line x1={20} y1={directY} x2={W-20} y2={directY} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" opacity={0.5}/>
          <text {...HALO} x={W-18} y={directY-7} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="end" opacity={0.9} fontWeight="bold">directrix</text>
          {/* Parabola */}
          <polyline points={pts.join(" ")} fill="none" stroke={col} strokeWidth={3} strokeLinecap="round"/>
          {/* Vertex */}
          <circle cx={cx} cy={base} r={5} fill={col}/>
          <text {...HALO} x={cx+11} y={base-7} fontSize={14} fontFamily="DM Mono" fill={col} fontWeight="bold">vertex</text>
          {/* Focus */}
          <circle cx={cx} cy={focusY} r={5} fill={col} opacity={0.8}/>
          {/* The true focal distance sits the focus close to the vertex, so
              this label goes to the left of the axis rather than crowding
              "vertex" on the right. */}
          <text {...HALO} x={cx-11} y={focusY+4} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="end" opacity={0.9} fontWeight="bold">focus</text>
          {/* Equal-distance lines */}
          {/* "Equidistant from the focus and the directrix" is the
              definition, so both distances are drawn and named equal. */}
          {(()=>{const px=cx+2.2*UX,py=base-2.2*2.2*KY;if(py<14)return null;return<>
            <line x1={px} y1={py} x2={cx} y2={focusY} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.7}/>
            <line x1={px} y1={py} x2={px} y2={directY} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.7}/>
            <circle cx={px} cy={py} r={4.5} fill={col}/>
            <text {...HALO} x={(px+cx)/2} y={(py+focusY)/2-5} fontSize={14} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">d</text>
            <text {...HALO} x={px+8} y={(py+directY)/2} fontSize={14} fontFamily="DM Mono"
              fill={col} fontWeight="bold">d</text>
            {/* The directrix sits at base + UX²/(4·KY) = 180.6, so on the
                old H=188 box the caption's own glyphs were struck through by
                the line the caption is about. H=200 puts the caption clear
                below it; H−4 keeps the descenders inside the viewBox. */}
            <text {...HALO} x={cx} y={H-4} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">same d, everywhere on the curve</text>
          </>})()}
        </svg>
      },
    },
    {
      key:"hyperbola",col:"#7050d0",label:"Hyperbola",
      formula:"x²/a² − y²/b² = 1",
      origin:[
        "A sum cannot tell you which focus you are nearer, but a difference can, and that is exactly why this one comes in two branches: one for each focus you end up closer to.",
        "Push the condition through the same algebra as the ellipse and you land on x²/a²−y²/b²=1, the identical skeleton with a minus where the two curves pull apart.",
      ],
      // This card carries the fact only a hyperbola has, that it is the curve
      // you can build out of straight lines. The GPS story belongs to the
      // Applications slide, which tells it and then puts it to work in its
      // own question; a third telling here would be one idea three times.
      fact:[
        "Lean two families of perfectly straight lines against each other and the shell they sweep out is hyperbolic.",
        "That is why power station cooling towers have this shape: the formwork, the reinforcing and the scaffolding can all be straight, and the curve appears anyway.",
        "The one curve here that comes in two pieces is also the one you can build without bending anything.",
      ],
      real:"GPS positioning, sonic booms, cooling towers, radio navigation (LORAN), some telescope designs.",
      svg:(col)=>{
        const W=280,H=180,cx=140,cy=90,a=52,b=46
        const c2=Math.sqrt(a*a+b*b)
        const ptsR=[],ptsL=[]
        for(let t=-1.38;t<=1.38;t+=0.04){
          const cosT=Math.cos(t)
          if(Math.abs(cosT)<0.05)continue
          const x=a/cosT, y=b*Math.tan(t)
          if(!isFinite(x)||!isFinite(y))continue
          if(Math.abs(x)<=128&&Math.abs(y)<=80){
            ptsR.push(`${(cx+x).toFixed(1)},${(cy-y).toFixed(1)}`)
            ptsL.push(`${(cx-x).toFixed(1)},${(cy-y).toFixed(1)}`)
          }
        }
        return <svg role="img" aria-label="Two curved branches opening away from each other, left and right, on faint axes. Two dashed straight lines cross at the centre and run out between the branches, marked asymptote: each branch leans ever closer to them without ever arriving. A dot sits inside each branch’s opening, just beyond its tip: that is the focus, F one and F two, and from one point on the right branch two dashed strings run, one to each focus."
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <line x1={16} y1={cy} x2={W-16} y2={cy} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          <line x1={cx} y1={14} x2={cx} y2={H-12} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          {/* Asymptotes */}
          <line x1={cx-130} y1={cy+130*b/a} x2={cx+130} y2={cy-130*b/a} stroke={col} strokeWidth={1} strokeDasharray="5,4" opacity={0.35}/>
          <line x1={cx-130} y1={cy-130*b/a} x2={cx+130} y2={cy+130*b/a} stroke={col} strokeWidth={1} strokeDasharray="5,4" opacity={0.35}/>
          {/* The label sits just under the line at an x where the line is
              still comfortably inside the picture. Placed on the asymptote's
              value at the RIGHT EDGE of the viewBox it lands at y = −10, off
              screen, because the asymptote leaves through the TOP long before
              that. */}
          <text {...HALO} x={178} y={cy-40*b/a-6} fontSize={12} fontFamily="DM Mono" fill={col} textAnchor="end" opacity={0.85} fontWeight="bold"
            stroke={dark?"#0e0c08":"#fafaf6"} strokeWidth={3} paintOrder="stroke">asymptote</text>
          {/* Two branches */}
          {ptsR.length>2&&<polyline points={ptsR.join(" ")} fill="none" stroke={col} strokeWidth={3} strokeLinecap="round"/>}
          {ptsL.length>2&&<polyline points={ptsL.join(" ")} fill="none" stroke={col} strokeWidth={3} strokeLinecap="round"/>}
          {/* Foci */}
          {[-1,1].map(s=>(
            <g key={s}>
              <circle cx={cx+s*c2} cy={cy} r={5} fill={col} opacity={0.75}/>
              <text {...HALO} x={cx+s*c2} y={cy+18} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">F{s>0?'₂':'₁'}</text>
            </g>
          ))}
          {/* This card's whole claim is that the DIFFERENCE of the two
              distances stays constant, so the two distances are drawn from a
              point on the right branch, labelled, with the difference named
              underneath. Foci and asymptotes alone leave nothing to look
              at. */}
          {(()=>{
            const t=0.75, x=a/Math.cos(t), y=b*Math.tan(t)
            const px=cx+x, py=cy-y
            if(!isFinite(x)||Math.abs(x)>128||Math.abs(y)>80) return null
            const d1=Math.hypot(px-(cx-c2),py-cy), d2=Math.hypot(px-(cx+c2),py-cy)
            return <>
              <line x1={px} y1={py} x2={cx-c2} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.65}/>
              <line x1={px} y1={py} x2={cx+c2} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.65}/>
              <circle cx={px} cy={py} r={4.5} fill={col}/>
              <text {...HALO} x={(px+cx-c2)/2} y={(py+cy)/2-6} fontSize={14} fontFamily="DM Mono" textAnchor="middle"
                fill={col} fontWeight="bold" opacity={0.95}>d₁</text>
              <text {...HALO} x={(px+cx+c2)/2+9} y={(py+cy)/2+4} fontSize={14} fontFamily="DM Mono"
                fill={col} fontWeight="bold" opacity={0.95}>d₂</text>
              {/* As on the ellipse, (d1−d2) is a pixel count rather than a
                  number the reader can use, and a caption that prints it
                  overruns the viewBox at both ends. */}
              <text {...HALO} x={cx} y={H-6} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
                fill={col} fontWeight="bold">|d₁ − d₂| = 2a, on both branches</text>
            </>
          })()}
        </svg>
      },
    },
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Four curves, and every one of them is a single distance rule that refuses to change." },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={"#d04808"} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Conic Sections</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          {/* "The most useful curves in all of mathematics" is a superlative
              spent on a reader who cannot check it. The four curves are ones
              they have already been looking at, which is a better promise and
              a true one. */}
          Slice a cone at different angles.<br/>
          <span style={{color:TXT(pal.warm, dark)}}>Get four curves you have been looking at all your life.</span>
        </div>
        {/* THE THREAD: a quiet hand-off from the slide before, kept out of the
            paragraph below so neither of them reads as a wall. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          A line is the one curve with no square in its equation anywhere. Put a square in and four
          new curves appear, every one of them a slice of the same cone.
        </div>
        {/* THE PICTURE COMES BEFORE THE HISTORY. The claim in the heading is
            the thing to see, so it is drawn first, and the paragraph about
            the Greeks reads as what happened to four curves the reader has
            already met rather than as the way in. */}
        <ConeCuts dark={dark}/>
        {/* The "tap each curve" line lives in the pill below. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>
          The Greeks met these chasing a problem of their own, doubling the cube, and then kept
          going for the pleasure of it, with no use outside mathematics in mind at all.
          Two thousand years later they turned out to describe{" "}
          <strong style={{color:pal.warmT}}>planetary orbits and satellite signals</strong>.
        </div>
        {/* THE CONE IS IN THE HEADLINE AND NOWHERE ELSE ON THE SLIDE. The
            four cards below define the curves by distances to fixed points,
            which is a completely different description, and the slide never
            says the two descriptions pick out the same four curves. That
            coincidence is the most surprising thing here, and a reader can
            check it tonight with a torch. */}
        <div style={{marginTop:"0.85rem",borderRadius:12,padding:"0.85rem 1rem",
          border:`2px dashed ${pal.warm}77`,
          background:dark?`${pal.warm}12`:`${pal.warm}09`,
          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          <b style={{color:pal.warmT}}>Check it tonight with a torch.</b> A torch beam is a
          cone and a wall is a plane, so point it square at the wall and you get a circle. Tilt
          it: an ellipse. Tilt until the beam’s lower edge runs parallel to the wall and the
          patch stops closing: a parabola.
        </div>
      </div>
    </motion.div>


      </>},
      {cue:"Now pick the curve each rule forces", node:<>
    {picked.size===0&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,3,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>▼</motion.span>
          Open a curve
        </span>
      </div>
    )}

    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
      {conics.map(({key,col,label,formula,origin,fact,real,svg})=>(
        <motion.div key={key}
          initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          style={{borderRadius:16,overflow:"hidden",
            border:`2px solid ${picked.has(key)?col:`${col}45`}`,
            boxShadow:picked.has(key)?dark?`0 6px 32px ${col}44`:`0 5px 24px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          {/* Collapsed header */}
          <button onClick={()=>togglePicked(key)}
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",cursor:"pointer",
              padding:"0.9rem 1.1rem",
              background:picked.has(key)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",transition:"background 0.2s"}}>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.32rem"}}>{label}</div>
              {/* The conic's own equation is the object, at hero weight. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                color:TXT(picked.has(key)?col:pal.ink, dark),fontWeight:800,letterSpacing:"-0.01em",transition:"color 0.2s"}}>{formula}</div>
            </div>
            <motion.span animate={{rotate:picked.has(key)?180:0}} transition={{duration:0.25}}
              // The caret points at the control you are meant to touch, so
              // softening it to 0.7 took it under the 3:1 floor and made the
              // cue harder to find than the thing it points at.
              style={{color:TXT(col, dark),fontSize:"0.93rem",flexShrink:0,display:"inline-block"}}>▼</motion.span>
          </button>

          {/* Expanded */}
          <AnimatePresence>
            {picked.has(key)&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.32}}>

                {/* SVG, full width, generous height */}
                <div style={{
                  background:dark?"#0e0c08":"#fafaf6",
                  borderTop:`1px solid ${col}33`,
                  borderBottom:`1px solid ${col}22`}}>
                  {svg(col)}
                </div>

                {/* Three info sections */}
                <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem 1rem",
                  background:picked.has(key)?dark?`${col}06`:"transparent":"transparent"}}>
                  {[
                    {heading:"Where it comes from",text:origin},
                    {heading:"The part that surprises",text:fact},   /* was "The beautiful fact": a heading that rated the content instead of naming it, and all four sections under it hold a consequence nobody expects rather than a pretty one. */
                    {heading:"In the real world",text:real},
                  ].map(({heading,text},i)=>(
                    <div key={heading} style={{marginBottom:i<2?"0.75rem":"0"}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                        color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                        letterSpacing:"0.1em",marginBottom:"0.32rem"}}>{heading}</div>
                      {/* A SECTION MAY BE A RUN OF BEATS RATHER THAN ONE
                          BLOCK. The parabola's derivation was 827 characters
                          in one paragraph, twenty-six rendered lines on a
                          phone, and it is four separate moves: set the two
                          distances equal, square, read what is special about
                          it, then tip the balance and watch the other two
                          conics come back. Handed an array, this prints one
                          beat per move and the derivation can be followed a
                          step at a time. */}
                      {(Array.isArray(text)?text:[text]).map((t,k)=>(
                        <div key={k} className="kaus-prose"
                          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                            color:pal.ink,lineHeight:1.78,marginTop:k?"0.55rem":0}}>{t}</div>
                      ))}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>
      </>},
    ]}/>

    {/* `prove`: the four rules are stated in the panel above, so asking
        which curve matches a rule is matching a sentence to a sentence. This
        gives a BEHAVIOUR instead, one no card names, and the reader has to
        work out which rule forces it. */}
    <MCQ dark={dark} topic="Which rule forces this" accent={"#d04808"} flavour="prove"
      coachTip="Trace one path all the way round and ask what stays the same about it, whichever way it left."
      q={<>In a whispering gallery, a whisper at one spot travels off in{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>every direction</b>, bounces once off the
        ceiling, and every path arrives at one other spot{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>at the same moment</b>.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          Which of the four rules makes that possible?
        </span></>}
      options={[
        "Distance to one point plus distance to another stays constant",
        "Distance to one point stays constant",
        "Distance to one point minus distance to another stays constant",
        "Distance to a point equals distance to a line",
      ]}
      wrongNotes={[
        null,
        "One fixed point and one fixed distance is the circle, and a circle has a single centre. This room has two places that matter: the one the whisper leaves from and the one that hears it.",
        "A constant difference draws the hyperbola, and a hyperbola is open. Its two branches run off for ever, so the paths never come back together anywhere.",
        "A point against a line is the parabola, and it gathers paths that arrive from one direction. Here the whisper leaves in every direction at once, and every one of those paths has to land together.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#d04808"} steps={[
          <>Every path goes whisperer → ceiling → listener, so its total length is <strong>distance to one point plus distance to the other</strong>.</>,
          <>Arriving together means every one of those totals is the <strong>same number</strong>, since sound travels at one speed.</>,
          <>A curve on which the two distances always add to the same number is exactly the <strong>ellipse</strong> rule, and the two spots are its two foci.</>,
        ]}/>
        <ExNote dark={dark} accent={"#d04808"} label="What the other three would give">
          A constant single distance is a circle, and a whisper would come back to the whisperer.
          A constant difference is a hyperbola, which arrives everywhere except together. And the
          point-and-line rule has only one focus, which is why a dish gathers a distant signal to
          a spot instead of carrying one spot to another.
        </ExNote>
      </>}
      takeaway={<>A conic’s rule is not a label to recognise, it is a prediction: tell it what has to stay constant and it tells you the shape, including shapes nobody showed you.</>}
      hint="Write down what one whole path is made of, in distances, before thinking about any shape. Then ask what has to be true of that total for every path, if they are all to arrive together."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Take one path: whisperer to ceiling, ceiling to listener. That is two distances added together. Now ask what has to be true of that sum on every path, given that sound travels at one speed.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        An ellipse. Four conics, four different distance rules, and each rule alone predicts where its curve shows up in the real world, including in places nobody has named for you.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="circle: r² · ellipse: x²/a²+y²/b²=1 · parabola: y=ax² · hyperbola: x²/a²−y²/b²=1"/>
      <Next dark={dark} onClick={next} label="Four curves, one sentence →"/>
    </motion.div>}
  </>
}

function AG_S3B({next, dark}) {
  const pal=P(dark)
  // The four rule cards let a reader name the curve each distance rule
  // forces, and the naming is this slide's own: it travelled with them.
  //
  // AND THE COACH TRAVELLED WITH THEM TOO, LATE. The naming block moved
  // here from AG_S3 and brought its `pi.clearWrong()` and `pi.bumpWrong()`
  // calls with it; the hook that produces `pi` stayed behind, so every one
  // of the four naming buttons threw a ReferenceError the moment it was
  // pressed. eslint said so in two lines of no-undef that nothing was
  // reading, and scopecheck missed it because the project's own checker was
  // not looking inside a handler written on one line.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  const[ruleName,setRuleName]=useState({})
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Four curves that look nothing like each other are one sentence, read four different ways."},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
      color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
      fontWeight:800,marginBottom:"0.5rem"}}>Four curves, one sentence</div>
    {/* ── A conic's defining distance property explains its equation rather
        than accompanying it. Each of the four cards below carries its
        distance rule under a "Where it comes from" heading, which frames the
        rule as backstory sitting NEXT TO the formula. It is not backstory, it
        is the formula in words, and the only step between the two is squaring
        to clear a square root. Stating that once, up front, turns four
        unrelated equations into four readings of one sentence, and the circle
        is short enough to carry the whole argument in four lines. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
        border:`2px solid ${pal.sand}`,
        boxShadow:dark?`0 6px 26px ${pal.sand}2e`:`0 6px 20px ${pal.sand}22`}}>
      <div style={{background:`linear-gradient(120deg, ${pal.sandF}, ${pal.sandF}bb)`,
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        One sentence, read four ways
      </div>
      <div className="kaus-cardx" style={{padding:"1.1rem 1.25rem",background:dark?`${pal.sand}10`:`${pal.sand}07`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.42,marginBottom:"0.85rem"}}>
          Every conic is the set of points whose <b style={{color:pal.sandT,fontWeight:800}}>distances</b> to
          something fixed obey a rule that never varies.
        </div>

        {/* THE ANSWER KEY USED TO BE THE CARD. These four rules arrived with
            their curve names printed on them, and the next beat then invited
            the reader to "pick the curve each rule forces", which they could
            only do by remembering a table from one screen earlier. Reading
            the shape of a rule is the one skill this slide teaches, so the
            names come off and the reader assigns them. Each rule is
            decidable from the rule alone: one point, two points added, a
            point and a line, two points subtracted. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,marginBottom:"0.7rem"}}>
          There are four such rules, and each one forces exactly one curve. Name them.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
          {[
            {key:"circle",col:pal.warm,name:"Circle",
             rule:<>distance to <b style={{fontWeight:800}}>one point</b> stays constant</>,
             say:"distance to one point stays constant",
             why:"One fixed point, one fixed distance: every such point is the same step away, which is a circle and nothing else."},
            {key:"ellipse",col:pal.sage,name:"Ellipse",
             rule:<>distances to <b style={{fontWeight:800}}>two points</b>, added, stay constant</>,
             say:"distances to two points, added, stay constant",
             why:"Two pins and a loop of string: the sum is the string’s length, and the pencil draws an ellipse."},
            {key:"parabola",col:"#d04808",name:"Parabola",
             rule:<>distance to a <b style={{fontWeight:800}}>point</b> equals distance to a <b style={{fontWeight:800}}>line</b></>,
             say:"distance to a point equals distance to a line",
             why:"A point and a line, balanced against each other: the only conic defined against a line rather than a second point."},
            {key:"hyperbola",col:"#7050d0",name:"Hyperbola",
             rule:<>distances to <b style={{fontWeight:800}}>two points</b>, subtracted, stay constant</>,
             say:"distances to two points, subtracted, stay constant",
             why:"Two points again, but the difference is fixed instead of the sum, which lets the curve run away forever: two branches."},
          ].map(({key,col,name,rule,say,why})=>{
            const mine=ruleName[key], settled=mine===name
            return(
              <div key={key} style={{borderRadius:12,padding:"0.7rem 0.9rem",
                border:`2px solid ${settled?col:pal.bdr}`,
                background:settled?(dark?`${col}12`:`${col}08`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                transition:"border-color 0.3s,background 0.3s"}}>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55,
                  marginBottom:"0.45rem"}}>{rule}</div>
                {settled ? (
                  <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                      letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(col, dark)}}>{name}</div>
                    <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6,
                      marginTop:"0.2rem"}}>{why}</div>
                  </motion.div>
                ) : (
                  /* FOUR RULES, THE SAME FOUR NAMES UNDER EACH. By tab
                     alone this slide is "circle, ellipse, parabola,
                     hyperbola" four times over with nothing saying which
                     rule is being named: the rule is directly above its own
                     row. `say` is that rule in plain text, which is what
                     names the row, and it gives away no more than the
                     screen does. The curve's own key is the ANSWER and
                     never goes in here. */
                  <div role="group" aria-label={`the curve forced by: ${say}`}
                    style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
                    {["Circle","Ellipse","Parabola","Hyperbola"].map(n=>{
                      const wrong=mine===n
                      return(
                        <motion.button key={n}
                          onClick={()=>{setRuleName(r=>({...r,[key]:n}))
                            if(n===name){pi.clearWrong()}else{pi.bumpWrong("Count what the rule mentions: how many fixed points, and is there a line in it? That alone separates all four.")}
                          }}
                          animate={wrong?{x:[0,-6,6,-4,4,0]}:{x:0}}
                          transition={{x:{duration:0.4}}}
                          whileHover={{y:-1}} whileTap={{scale:0.96}}
                          style={{padding:"0.4rem 0.75rem",borderRadius:9,cursor:"pointer",
                            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                            border:`1.5px solid ${wrong?"#A32D2D":pal.bdr}`,
                            background:wrong?(dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)")
                              :(dark?"rgba(255,255,255,0.05)":"#fff"),
                            color:TXT(wrong?"#A32D2D":pal.ink, dark)}}>{n}</motion.button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
          Those sentences are not descriptions of the equations. Written with the distance formula, they{" "}
          <b style={{color:pal.sandT,fontWeight:800}}>are</b> the equations, once you square the roots
          away: once for the circle and the parabola, twice for the ellipse and the hyperbola, which
          carry a root to each focus.
        </div>

        {/* The circle, worked end to end, because it is the shortest of the
            four. */}
        <div style={{borderRadius:12,padding:"0.9rem 1.05rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.5rem"}}>
            The circle, all the way through
          </div>
          {[
            {t:"every point is a distance r from (h, k)",s:"the sentence"},
            {t:"√((x − h)² + (y − k)²) = r",s:"the same sentence, with the distance formula"},
            {t:"(x − h)² + (y − k)² = r²",s:"square both sides, and that is the standard form"},
          ].map(({t,s},i)=>(
            <div key={i} style={{marginBottom:i<2?"0.55rem":0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",lineHeight:1.55,
                fontWeight:i===2?800:600,color:TXT(i===2?pal.warmT:pal.ink, dark),
                paddingLeft:i===2?"0.65rem":0,
                borderLeft:i===2?`3px solid ${pal.warm}`:"none"}}>{t}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink2,fontStyle:"italic",marginTop:"0.1rem"}}>{s}</div>
            </div>
          ))}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginTop:"0.7rem"}}>
            Nothing was invented in those three lines. The squaring is there only to get rid of a square
            root, which is also why every conic equation is full of <b style={{color:pal.warmT,fontWeight:800}}>squares</b>.
          </div>
        </div>
      </div>
    </motion.div>
    <Next dark={dark} onClick={next} label="The distance formula, set equal to r →"/>
  </>
}

function AG_S4({next,dark}){
  const pal=P(dark)
  const[h,setH]=useState(2), [k,setK]=useState(2), [r,setR]=useState(3)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[phase,setPhase]=useState(()=>new Set([0]))
  const togglePhase=k=>setPhase(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // One scale, used for x, for y and for r. At 300 by 260 over the same −1..9
  // range on both axes a unit is 27px across and 23px up, and drawing the
  // radius with the HORIZONTAL scale then breaks two things at once. The
  // curve labelled "circle" comes out an ellipse 17% wider than it is tall,
  // on a slide whose whole claim is that every point of it is the same
  // distance from the centre. And the slide's own worked case, h=3 k=4 r=5,
  // prints "(0,0) ON circle ✓" beside an origin dot sitting visibly INSIDE
  // the drawn curve, because 3 units across and 4 units up do not make 5
  // units when the two units are different sizes.
  //
  // The range runs −5..12 because those are the extremes the three sliders
  // can actually reach: h and k run 0..7 and r runs 1..5, so the rim lands
  // anywhere from 0−5 to 7+5. A narrower window clipped the circle on the
  // slide that claims every point of it is equidistant from the centre.
  const W=300,H=300
  const mn=-5, mx=12
  const UNIT=(W-40)/(mx-mn)      // px per unit, identical in both directions
  const sx=v=>20+(v-mn)*UNIT
  const sy=v=>H-20-(v-mn)*UNIT
  const sr=v=>v*UNIT

  // Does point (0,0) lie on the circle?
  const d00=Math.sqrt(h*h+k*k)
  // Tested on the squares, which are integers: a tolerance of 0.1 let
  // √26 = 5.09902 pass as equal to 5, and the card printed "5.10 vs r = 5"
  // beside the words "equal, so the origin is on the circle".
  const onCircle=h*h+k*k===r*r


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"Moving the circle and writing its equation turn out to be the same act." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Circles</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          A circle is just the distance formula, set equal to r.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>
          {/* Where the squaring happened, not how long ago: a reader can
              arrive here from anywhere. */}
          “All points at distance r from (h, k).” Squaring that root is what the conics
          definition already did.
          What is left is the part this slide is for: getting the three numbers back out of
          the equation without being tricked by either of them.
        </div>
      </div>

      {/* The circle equation, at hero size, with each letter in the colour of
          the control and the marker that sets it. */}
      <div style={{textAlign:"center",padding:"0.9rem 0.6rem",marginBottom:"1rem",
        borderRadius:12,background:dark?`${pal.warm}12`:`${pal.warm}09`,
        border:`2px solid ${pal.warm}55`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.15rem)",fontWeight:800,
          color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
          (x−<span style={{color:pal.warmT}}>h</span>)² + (y−<span style={{color:TXT("#7050d0", dark)}}>k</span>)² = <span style={{color:pal.sageT}}>r</span>²
        </div>
      </div>

      {/* Guided steps */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {col:pal.warm,
           // This card used to re-run the derivation the conics slide had
           // already walked end to end, line for line. The form is recalled
           // in one sentence and the card spends its space on the work that
           // belongs to this slide: getting the three numbers back out.
           title:"Reading the three numbers back out",
           body:<>
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
               The form came from one sentence and one squaring, on the conics slide: every point
               a distance r from (h, k), written with the distance formula and squared to clear the
               root. So <strong style={{color:pal.warmT}}>the equation already holds the centre and the
               radius</strong>, and the only skill left is lifting them out without being tricked.
             </div>
             <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.7rem"}}>
               {[
                 {s:"(x−5)² + (y+1)² = 49",note:"written down as you would meet it"},
                 {s:"centre (5, −1),  r = 7",note:"y+1 is y−(−1), and 49 is r², not r"},
               ].map(({s,note},i)=>(
                 <div key={i} style={{padding:"0.6rem 0.9rem",borderRadius:9,
                   background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
                   border:`1px solid ${pal.warm}25`}}>
                   <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT(i===1?pal.warmT:pal.ink, dark),fontWeight:i===1?700:400}}>{s}</div>
                   <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.25rem"}}>{note}</div>
                 </div>
               ))}
             </div>
             {/* A different centre from the "completing the square" card
                 below. Two cards apart, the same centre with a different
                 radius leaves a reader who opens both to work out that they
                 are not the same circle. */}
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.78}}>
               Both traps are in that one example: a bracket written with a plus is hiding a minus
               sign, and the number on the right has already been squared.
             </div>
           </>},
          {col:pal.sage,
           title:"Completing the square",
           body:<>
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
               Sometimes a circle turns up expanded, with the brackets already multiplied out. Complete the square and it hands the centre and the radius straight back:
             </div>
             <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
               {[
                 {s:"x²+y²+4x−6y = 3",note:"the circle in expanded form"},
                 {s:"(x²+4x+4)+(y²−6y+9) = 3+4+9",note:"add (b/2)² to both sides for each variable"},
                 {s:"(x+2)² + (y−3)² = 16",note:"centre (−2,3), r=4, done"},
               ].map(({s,note},i)=>(
                 <div key={i} style={{padding:"0.6rem 0.9rem",borderRadius:9,
                   background:i===2?dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)":dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
                   border:`1px solid ${i===2?pal.sage+"66":pal.sage+"25"}`}}>
                   <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT(i===2?pal.sageT:pal.ink, dark),fontWeight:i===2?700:400}}>{s}</div>
                   <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.25rem"}}>{note}</div>
                 </div>
               ))}
             </div>
           </>},
        ].map(({col,title,body},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:0.07*i}}
            style={{borderRadius:12,overflow:"hidden",
              border:`2px solid ${phase.has(i)?col:`${col}44`}`,
              boxShadow:phase.has(i)?dark?`0 4px 20px ${col}33`:`0 4px 14px ${col}18`:"none",
              transition:"border-color 0.2s,box-shadow 0.2s"}}>
            {/* `background` is declared once in this object: a duplicate
                means only the later one renders and the first is dead
                weight. */}
            <button onClick={()=>togglePhase(i)}
              style={{width:"100%",textAlign:"left",border:"none",
                cursor:"pointer",padding:"0.8rem 1.1rem",
                background:phase.has(i)?dark?`${col}18`:`${col}0c`:"transparent",
                display:"flex",justifyContent:"space-between",alignItems:"center",
                transition:"background 0.2s"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:TXT(phase.has(i)?col:pal.ink, dark),fontWeight:700}}>{title}</div>
              <motion.span animate={{rotate:phase.has(i)?180:0}} transition={{duration:0.25}}
                style={{color:TXT(col, dark),display:"inline-block",flexShrink:0}}>▼</motion.span>
            </button>
            <AnimatePresence>
              {phase.has(i)&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>{body}</div>
              </motion.div>}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Interactive circle builder */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
      <div style={{
        background:dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)",
        padding:"0.8rem 1.3rem",display:"flex",flexWrap:"wrap",gap:"0.3rem 0.9rem",
        justifyContent:"space-between",alignItems:"center"}}>
        {/* One equation, one line. At a fixed 1.75rem this broke between
            "(y-" and "k)²" on a phone, which reads as two expressions. The
            readout drops below it instead of competing for the width. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem, 5.4vw, 1.75rem)",
          color:"#fff",fontWeight:800,whiteSpace:"nowrap",
          lineHeight:1.15,letterSpacing:"-0.015em"}}>
          (x−<motion.span key={`h${h}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:"#ffd2a8"}}>{h}</motion.span>)² + (y−
          <motion.span key={`k${k}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:"#e8d8ff"}}>{k}</motion.span>)² ={" "}
          <motion.span key={`r${r}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:"#a8f0cc"}}>{r*r}</motion.span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:"rgba(255,255,255,0.7)"}}>
          centre ({h},{k}) · r={r}
        </div>
      </div>
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* One circle, and the three numbers that fix it. A reader who
              cannot see it needs the centre and the radius, and then the
              thing the picture adds that the numbers do not: how far the
              circle reaches on each side, which is what makes h, k and r
              feel like a position and a size rather than three letters. */}
          <svg role="img" aria-label={`A circle on a numbered plane, centred at ${say(h,0)}, ${say(k,0)} with a radius of ${say(r,0)}. It reaches from x = ${say(h-r,0)} to x = ${say(h+r,0)} and from y = ${say(k-r,0)} to y = ${say(k+r,0)}.`}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[-2,0,2,4,6,8,10].map(v=>[
            <line key={`h${v}`} x1={sx(mn)} y1={sy(v)} x2={sx(mx)} y2={sy(v)} stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`v${v}`} x1={sx(v)} y1={sy(mn)} x2={sx(v)} y2={sy(mx)} stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ])}
          {/* Axes: k moves the circle up and down, so the vertical axis has
              to carry numbers too. Both get the same UNIT, which is the
              point. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H} sx={UNIT} sy={UNIT} dark={dark} part="lines"/>
          {/* Circle */}
          <motion.circle initial={{cx:sx(h),cy:sy(k),r:sr(r)}} cx={sx(h)} cy={sy(k)} r={sr(r)}
            fill="none" stroke={pal.warm} strokeWidth={3}
            animate={{cx:sx(h),cy:sy(k),r:sr(r)}}
            transition={{type:"spring",stiffness:80,damping:16}}/>
          {/* Each of the three controls has its own marker on the grid, in
              its own colour: h a vertical guide, k a horizontal one, r the
              dashed radius. Three sliders moving one warm circle point back
              at no individual letter. */}
          <line x1={sx(h)} y1={sy(mn)} x2={sx(h)} y2={sy(mx)}
            stroke={pal.warm} strokeWidth={1.5} strokeDasharray="4,4" opacity={0.6}/>
          <text x={sx(h)+5} y={sy(mn)-6} fontSize={14} fontFamily="DM Mono"
            fill={TXT(pal.warm, dark)} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">h={h}</text>
          <line x1={sx(mn)} y1={sy(k)} x2={sx(mx)} y2={sy(k)}
            stroke="#7050d0" strokeWidth={1.5} strokeDasharray="4,4" opacity={0.6}/>
          <text x={sx(mn)+4} y={sy(k)-6} fontSize={14} fontFamily="DM Mono" textAnchor="start"
            fill="#7050d0" fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">k={k}</text>
          {/* Radius line */}
          <motion.line initial={{x1:sx(h),y1:sy(k),x2:sx(h)+sr(r),y2:sy(k)}} x1={sx(h)} y1={sy(k)} x2={sx(h)+sr(r)} y2={sy(k)}
            stroke={pal.sage} strokeWidth={2.5} strokeDasharray="5,4" opacity={0.9}
            animate={{x1:sx(h),y1:sy(k),x2:sx(h)+sr(r),y2:sy(k)}}
            transition={{type:"spring",stiffness:80,damping:16}}/>
          {/* Static x and y are shipped alongside the animated ones: without
              them framer-motion reads the SVG default of 0 on mount and the
              "r=" label flies in from the top-left corner of the picture
              every time the slide appears. Same class of fault as a
              motion.circle animating r without shipping one.

              The animated pair has to be attrX and attrY rather than x and y.
              Plain x and y in an animate object are written as a CSS
              transform, and a transform on an SVG element is ADDED to its x
              and y attributes instead of replacing them, so shipping both put
              this label at double its own offset: at h=5, r=5 it sat at
              (300, 342) inside a 300 by 300 viewBox and was clipped away
              completely. attrX and attrY animate the attributes themselves. */}
          <motion.text x={sx(h)+sr(r)/2} y={sy(k)-9}
            animate={{attrX:sx(h)+sr(r)/2,attrY:sy(k)-9}}
            transition={{type:"spring",stiffness:80,damping:16}}
            fontSize={18} fontFamily="DM Mono" fill={pal.sage} textAnchor="middle" fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
            r={r}
          </motion.text>
          {/* Centre */}
          <motion.circle initial={{cx:sx(h),cy:sy(k)}} cx={sx(h)} cy={sy(k)} r={7}
            fill={pal.warm} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2.5}
            animate={{cx:sx(h),cy:sy(k)}} transition={{type:"spring",stiffness:80,damping:16}}/>
          {/* Origin dot, green if on circle */}
          <circle cx={sx(0)} cy={sy(0)} r={6}
            fill={onCircle?pal.sage:"rgba(128,128,128,0.4)"}
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
          {/* Up and to the left of the dot, the one lane beside it that no
              line uses. Level with the dot the x axis ran through the glyphs;
              to the right of it the dashed h guide passed between the two
              zeros; five pixels lower the comma sat on the x number below.
              The on-circle version stays short because the label grows
              leftwards and would run off the edge, and the card under the
              sliders is where that result is spelled out anyway. */}
          <text x={sx(0)-10} y={sy(0)-10} fontSize={15} fontFamily="DM Mono"
            textAnchor="end"
            fill={onCircle?pal.sage:pal.ink2} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
            {onCircle?"(0,0) ✓":"(0,0)"}
          </text>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H} sx={UNIT} sy={UNIT} dark={dark} bg={dark?"#110e06":"#fdf8f0"} part="labels"/>
        </svg>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.3rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[[h,setH,"h (centre x)",0,7,1,pal.warm],[k,setK,"k (centre y)",0,7,1,"#7050d0"],[r,setR,"r (radius)",1,5,1,pal.sage]].map(([val,set,lbl,mn2,mx2,step,col])=>(
          <div key={lbl}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT(col, dark),fontWeight:800,marginBottom:"0.3rem"}}>
              <span>{lbl}</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800}}>{val}</span>
            </div>
            <RangeSlider value={val} min={mn2} max={mx2} step={step} onChange={set} color={col} dark={dark}
              ariaLabel={lbl} valueText={`${lbl} = ${val}`}/>
          </div>
        ))}
        {/* The test the slide is really about, pinned and live: the distance
            from the origin to the centre, next to r, so "on the circle" is a
            number watched meeting another number. */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.45rem",
          flexWrap:"wrap",padding:"0.6rem 0.8rem",borderRadius:12,marginTop:"0.2rem",
          background:onCircle?(dark?"rgba(74,128,112,0.18)":"rgba(45,90,78,0.11)"):(dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)"),
          border:`1.5px solid ${onCircle?pal.sage:pal.bdr}`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
            (0,0) to centre =
          </span>
          <motion.span key={d00.toFixed(2)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              fontWeight:800,color:TXT(onCircle?pal.sageT:pal.ink, dark)}}>
            {d00.toFixed(2)}
          </motion.span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>vs r =</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sageT}}>{r}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
            color:TXT(onCircle?pal.sageT:pal.ink2, dark)}}>
            {onCircle?"equal, so the origin is on the circle ✓":d00<r?"inside":"outside"}
          </span>
        </div>
        {/* The playground names what it proves. Three sliders and a live
            comparison say nothing about why the comparison matters: it is the
            whole membership test for a circle, and it is the only test there
            is. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          Move the centre or the radius however you like: whether a point belongs to the circle is
          decided by <b style={{color:pal.sageT,fontWeight:800}}>one comparison</b>, its distance
          against r. Equal is on, smaller is inside, larger is outside, and there is no fourth case.
        </div>
        {/* The instruction is the button, and the sentence beside it cannot
            print what the button produces: three numbers and the arithmetic
            that checks them is the whole result of pressing it. It carries
            the test the result passes instead, which is still true once the
            circle has moved somewhere else. */}
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap"}}>
          <motion.button whileHover={{y:-2,scale:1.03}} whileTap={{scale:0.96}}
            onClick={()=>{setH(3);setK(4);setR(5);playSound("correct")}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,cursor:"pointer",
              flexShrink:0,color:pal.sageT,background:dark?`${pal.sage}20`:`${pal.sage}12`,
              border:`1.5px solid ${pal.sage}`,borderRadius:20,padding:"0.35rem 0.95rem"}}>
            Put the origin on it
          </motion.button>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.65}}>
            A centre puts the origin on the rim exactly when its two coordinates square up to r²,
            which is Pythagoras and nothing more.
          </span>
        </div>
      </div>
    </motion.div>

    {/* `trap`: the sign flip and the r² on the right side are both live here,
        and each wrong option has fallen for one of them. Pi frames the
        question and leaves both moves to the hint: spelling out that a plus
        in the bracket means a negative coordinate is half the answer, and it
        is the first of the hint's two moves said over again. */}
    <MCQ dark={dark} topic="Reading centre and radius" accent={pal.warm} flavour="trap"
      /* The bridge used to call the example above "already tidied" and this
         equation harder, and (x−5)² + (y+1)² = 49 carries exactly the two
         disguises (x + 1)² + (y − 4)² = 9 does, which the prose under it says
         in as many words. What is new here is that reading the three numbers
         out is only the first move. */
      coachTip="Two things on this one are written in disguise: a plus inside a bracket, and a number on the right that has already been squared."
      /* Colour and option balance.
         The prompt tints "centre" with the warm of the centre dot and
         "radius" with the sage of the radius line. On this slide sage is r
         and violet is k, so tinting centre sage and radius violet points both
         coloured words at the wrong mark in the picture just dragged.
         All four options are a coordinate pair and a radius, so the correct
         one is not identifiable by shape before a bracket is read; the sign
         argument is in the ExFacts. */
      q={<>A circle is written <b style={{color:pal.warmT,fontWeight:800}}>(x + 1)² + (y − 4)² = 9</b>.
        Does the point <b style={{color:pal.sageT,fontWeight:800}}>(2, 4)</b> lie inside it, on it,
        or outside it?</>}
      options={[
        "On it",
        "Inside it",
        "Outside it",
        "Not enough information: the radius is not given",
      ]}
      wrongNotes={[
        null,
        "Measure it before deciding. From the centre (−1, 4) to (2, 4) is 3 across and 0 up, so the distance is exactly 3, and the radius is √9 = 3. Equal is the rim itself.",
        "The distance from the centre to (2, 4) comes to 3, and so does the radius. Outside would need a distance bigger than 3.",
        "The radius is in there: the 9 is r², so r is 3. A circle equation always carries the radius squared, never the radius itself.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"x + 1", read:"rewrites as x − (−1), so h = −1. The bracket is the Δx of the distance formula, x − h, so the form can only ever subtract the centre: a written plus is a subtracted negative." },
          { term:"y − 4", read:"already matches, so k = 4 is read off with nothing to change." },
          { term:"= 9", read:"is r² and not r, so r = √9 = 3.", color:TXT(P(dark).sageT, dark)},
        ]}/>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>So the centre is <strong>(−1, 4)</strong> and the radius is <strong>3</strong>.</>,
          <>Distance from (−1, 4) to (2, 4): Δx = 3, Δy = 0, so the distance is <strong>3</strong>.</>,
          <>3 against r = 3 is the equal case, so (2, 4) is <strong>on</strong> the circle. Read 9 as the radius and you would have called it inside; read the centre as (1, 4) and the distance would have come out 1, which is inside as well.</>,
        ]}/>
      </>}
      takeaway={<>Two traps live in this one form, a plus sign meaning a negative coordinate and a right side that is already squared, and both of them survive into the one comparison that decides everything else about the circle.</>}
      hint="Recover the centre and the radius first, taking care over the bracket that is written with a plus and over whether 9 is r or r². Then run the one comparison the playground above is built around."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Get the centre and the radius out of the equation before comparing anything, and watch two things: (x + 1) is the bracket hiding a minus, and the 9 on the right is r squared, not r.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        On it, by a distance of exactly 3. The sign flip and the squared right-hand side are the two traps, and everything after them is the one comparison from the playground above.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="(x−h)²+(y−k)²=r² · centre (h,k) · r=√(right side) · signs flip"/>
      <Next dark={dark} onClick={next} label="The curve that focuses everything →"/>
    </motion.div>}
  </>
}

// ── S5: Parabola ─────────────────────────────────────────────────────────────
function AG_S5({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[step,setStep]=useState(0)
  // A high-water mark for the progress rail. Walking back must not un-read
  // the steps already read.
  const[seenStep,setSeenStep]=useState(0)
  useEffect(()=>{setSeenStep(v=>Math.max(v,step))},[step])
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Four focused steps, each showing exactly one concept.
  //
  // Every step runs at a = ±¼ or ±⅛, never |a| = 1 or 0.5. The focal distance
  // p = 1/(4a) that this graph draws would then be 0.25 or 0.5 of a grid
  // unit, 7px and 14px at sc = 28: the focus dot (r 5.5) sits inside the
  // vertex dot (r 9) and their two labels overprint each other, on the one
  // figure whose job is to make the focus visible. No label placement rescues
  // a 7px separation, so the data carries it instead. a = ¼ puts the focus
  // exactly ONE unit from the vertex, which is both legible (28px) and
  // countable off the grid, and the last step halves |a| again so the
  // widening curve visibly pushes its focus out to two. Step 4 sits at k=3,
  // not k=5, because the ghost it draws is step 3's curve and only `a`
  // changes, as the slide promises.
  const steps=[
    {
      title:"Start here: the vertex (h, k)",
      col:"#d04808",
      a:0.25, h:0, k:0,
      highlight:"vertex",
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The <strong style={{color:TXT("#d04808", dark)}}>vertex</strong> is the turning point: the
          one place where the parabola changes direction.
          If it opens upward, the vertex is the <strong style={{color:TXT("#d04808", dark)}}>lowest point</strong>.
          If it opens downward, it’s the <strong style={{color:TXT("#7050d0", dark)}}>highest point</strong>.
        </div>
        <div style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"0.75rem",
          background:dark?"rgba(208,72,8,0.1)":"rgba(208,72,8,0.11)",
          border:"1.5px solid rgba(208,72,8,0.4)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
            color:TXT("#d04808", dark),fontWeight:800,marginBottom:"0.25rem"}}>y = 0.25·(x − 0)² + 0</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>
            Vertex sits at <strong>(0, 0)</strong>, the origin.
            a = <strong>1/4</strong> is the one width that puts the{" "}
            <strong style={{color:pal.sageT}}>focus</strong> exactly one square
            above the vertex, so you can count it rather than take it on trust.
          </div>
        </div>
        {/* A TABLE OF CONTENTS FOR THE THREE STEPS THAT FOLLOW, on a stepper
            whose own button already names the next one ("next: Move the
            vertex"). Each step says what it moves while it moves it, which
            is the only telling that can be watched. */}
      </>,
    },
    {
      title:"Move the vertex: h shifts horizontally",
      col:pal.warm,
      a:0.25, h:2, k:0,
      highlight:"h",
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The grey ghost is <strong>y = 0.25x²</strong>, vertex at (0, 0).
          Now watch what happens when you write <strong style={{color:pal.warmT}}>(x − 2)</strong> instead of x:
        </div>

        {/* Before → After */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)",
            border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.ink2,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>Before</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>y = 0.25x²</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.15rem"}}>
              vertex at x = 0
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.2rem",color:pal.warmT}}>↓  replace x with (x − 2)</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?`${pal.warm}14`:`${pal.warm}09`,
            border:`1.5px solid ${pal.warm}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.warmT,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>After</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.warmT,fontWeight:700}}>
              y = 0.25(x − 2)²
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,marginTop:"0.15rem"}}>
              vertex slides to x = 2: <strong style={{color:pal.warmT}}>shifted right by 2</strong>
            </div>
          </div>
        </div>

        {/* Same claim, said once and said directly: no emoji inside a
            teaching sentence, and no "Keep this in mind", which is the
            "Remember:" this project rules out. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
          padding:"0.65rem 0.9rem",borderRadius:12,
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`}}>
          The shape is <em>exactly the same</em>: no stretching, no flipping.
          Only the position changed.
          <br/>
          <span style={{color:pal.ink2,fontSize:"1.2rem"}}>
            The bracket subtracts h, so <strong style={{color:pal.warmT}}>y=0.25(x−2)²</strong> sends the
            vertex to <strong style={{color:pal.warmT}}>+2</strong>, not −2. The sign you read and the
            direction it moves are opposites, every time.
          </span>
        </div>
      </>,
    },
    {
      title:"Add k to shift vertically",
      col:pal.sage,
      a:0.25, h:2, k:3,
      highlight:"k",
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The ghost is <strong>y = 0.25(x−2)²</strong>, vertex sitting on the x-axis at (2, 0).
          Now watch what happens when you add <strong style={{color:pal.sageT}}>+ 3</strong> at the end:
        </div>

        {/* Before → After */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)",
            border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.ink2,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>Before</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>y = 0.25(x−2)²</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.15rem"}}>
              vertex at (2, 0), sitting on the x-axis
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.2rem",color:pal.sageT}}>↓  add + 3 at the end</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?`${pal.sage}14`:`${pal.sage}09`,
            border:`1.5px solid ${pal.sage}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.sageT,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>After</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:700}}>
              y = 0.25(x−2)² + 3
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,marginTop:"0.15rem"}}>
              vertex rises to (2, 3): <strong style={{color:pal.sageT}}>lifted up by 3</strong>.
              The green arrow on the graph shows exactly how much.
            </div>
          </div>
        </div>

        <div style={{padding:"0.7rem 1rem",borderRadius:12,
          background:dark?`${pal.sage}0e`:`${pal.sage}08`,
          border:`1.5px solid ${pal.sage}44`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
            color:pal.sageT,fontWeight:800,marginBottom:"0.28rem"}}>y = a(x − h)² + k</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
            This is <strong>vertex form</strong>. You can read the vertex (h, k) straight off the equation,
            with no algebra needed. What’s subtracted from x is h. What’s added at the end is k.
          </div>
        </div>
      </>,
    },
    {
      title:"Change a: shape and direction",
      col:"#7050d0",
      a:-0.125, h:2, k:3,
      highlight:"a",
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The ghost is <strong>y = 0.25(x−2)²+3</strong>, vertex (2,3), opens upward.
          The vertex does not move here. Only a does, from <strong>+0.25</strong> to{" "}
          <strong style={{color:TXT("#7050d0", dark)}}>−0.125</strong>: halved, then flipped.
        </div>

        {/* Before → After */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)",
            border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.ink2,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>Before, a = +0.25</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>y = 0.25(x−2)² + 3</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.15rem"}}>
              Opens upward. Vertex (2,3) is the <strong>minimum</strong>, focus one square above it.
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.2rem",color:TXT("#7050d0", dark)}}>↓  halve a, then flip its sign</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.11)",
            border:"1.5px solid rgba(112,80,208,0.45)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT("#7050d0", dark),fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>After, a = −0.125</div>
            <div className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,4.6vw,1.2rem)",color:TXT("#7050d0", dark),fontWeight:700}}>
              y = −0.125(x−2)² + 3
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,marginTop:"0.15rem"}}>
              Flipped. Opens downward. Vertex (2,3) is now the{" "}
              <strong style={{color:TXT("#7050d0", dark)}}>maximum</strong>, like the peak of a ball’s arc.
            </div>
          </div>
        </div>

        {/* Halving |a| is drawn twice over on this step: the curve widens AND
            its focus walks out from one square to two. p = 1/(4a) is the
            link, and the graph shows it rather than asserting it, so the
            sentence can afford to be one line. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
          marginBottom:"0.7rem",padding:"0.65rem 0.9rem",borderRadius:12,
          background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.11)",
          border:"1px solid rgba(112,80,208,0.4)"}}>
          Halving |a| did two things at once: the arms opened out, and the{" "}
          <strong style={{color:pal.sageT}}>focus</strong> walked from one square
          off the vertex to <strong style={{color:TXT("#7050d0", dark)}}>two</strong>. Both come
          from the same place: <strong style={{color:TXT("#7050d0", dark)}}>p = 1/(4a)</strong>,
          so a flatter curve holds its focus further away.
        </div>

        {/* a controls two things */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.4rem"}}>
          {[
            {col:"#d04808",sym:"a > 0",desc:"Opens upward\nVertex = minimum"},
            {col:"#7050d0",sym:"a < 0",desc:"Opens downward\nVertex = maximum"},
            {col:"#c04000",sym:"|a| large",desc:"Steep and narrow\ny rises fast"},
            {col:pal.sage,sym:"|a| small",desc:"Wide and gentle\ny rises slowly"},
          ].map(({col,sym,desc})=>(
            <div key={sym} style={{padding:"0.55rem 0.7rem",borderRadius:9,
              background:dark?`${col}10`:`${col}07`,border:`1.5px solid ${col}44`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:800,marginBottom:"0.25rem"}}>{sym}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.5,whiteSpace:"pre-line"}}>{desc}</div>
            </div>
          ))}
        </div>
      </>,
    },
  ]

  const s=steps[step]

  // SVG.
  //
  // One scale for both directions. The block below draws the focus, the
  // directrix and the two distances from the curve to each of them, labelled
  // with the same letter d, because the section underneath states flatly that
  // the two dashed measurements on the graph above are always the same
  // length. One of them runs vertically and the other at a slant, so scX 32
  // against scY 26 shows up as a visible difference in length and the picture
  // contradicts the definition it exists to demonstrate.
  //
  // oy also has to leave room at the top: at 150 the step-4 vertex at k=5
  // sits within 20px of the top edge, its "(2,5)" label is drawn at y=5 and
  // the viewBox cuts the top off every glyph. The origin drops and the canvas
  // grows to make room.
  const W=300,H=268,ox=110,oy=176,sc=28

  const svgX=x=>ox+x*sc
  const svgY=y=>oy-y*sc

  const makePts=(a2,h2,k2)=>{
    const arr=[]
    for(let x=-4;x<=7;x+=0.07){
      const y=a2*(x-h2)*(x-h2)+k2
      const px=svgX(x),py=svgY(y)
      if(py>6&&py<H-6&&px>6&&px<W-6)
        arr.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }
    return arr.join(" ")
  }

  const mainPts=makePts(s.a,s.h,s.k)
  // Ghost: previous step's curve
  const ghostPts=step>0?makePts(steps[step-1].a,steps[step-1].h,steps[step-1].k):null
  const vx=svgX(s.h),vy=svgY(s.k)

  // The focus geometry is hoisted out of the IIFE that draws it, because two
  // other things need it: the legend under the graph, which carries the
  // wording that would otherwise crowd the dots, and the h measurement on
  // step 2, whose default lane at oy+22 lands 6px off the directrix and has
  // to drop below it.
  //
  // For y = a(x−h)²+k the focal distance is p = 1/(4a). The focus sits at
  // (h, k+p) and the directrix is the line y = k−p. With a = ±¼ and ±⅛
  // that is one or two whole grid squares, 28px or 56px at sc = 28.
  const pDist=1/(4*s.a)
  const fy=svgY(s.k+pDist)
  const dirY=svgY(s.k-pDist)
  // The sample point whose two distances are drawn. It sits at h+2.6: on a ¼
  // curve h+1.6 puts it right under the vertex's own "(h,k)" label, while
  // h+2.6 clears the label on every step and leaves both dashed runs long
  // enough to read.
  const qx=s.h+2.6, qy=s.a*(qx-s.h)*(qx-s.h)+s.k
  const qpx=svgX(qx), qpy=svgY(qy)
  const qOnCanvas=qpy>6&&qpy<H-6&&qpx>6&&qpx<W-6
  // The h arrow's lane, pushed under the directrix when the two would
  // collide.
  const hLaneY=(dirY>oy+8&&dirY<oy+60)?dirY+16:oy+22

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"Move one thing at a time. It is the only way you ever see what h, k and a really do." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#d04808"}>Parabola</SlideEyebrow>
      <div style={{borderLeft:"5px solid #d04808",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Equally far from one point and from one line.<br/>
          <span style={{color:TXT("#d04808", dark)}}>That is the whole of what a parabola is.</span>
        </div>
        {/* The ghost is the step before, so the first step has none to
            draw: on arrival the figure holds one orange curve and nothing
            else, which a flat promise of a grey ghost contradicted before
            the reader had touched anything. */}
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          A circle needed three numbers, and you can now pull all three out of its equation. A
          parabola asks for the same reading, with one difference that changes everything: it
          has a focus, and only one.
        </div>
        {/* THE HEADLINE USED TO BE A LIST OF PLACES PARABOLAS TURN UP, which
            is the least interesting true thing on the slide: it tells the
            reader where to look and never what they would be looking at. The
            defining rule is one sentence long and the applications follow
            from it rather than the other way round, so the rule took the
            headline and the applications moved here, as its consequence. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          A thrown ball, a satellite dish and a suspension cable all come out of that one
          sentence. Four steps below, and each of them moves <em>one thing</em>. From the second
          step on, the curve you had before stays drawn in grey, so nothing changes without you
          seeing it change.
        </div>
      </div>
    </motion.div>

    {/* Step progress dots */}
    <div style={{display:"flex",gap:0,alignItems:"center",marginBottom:"0.8rem",marginLeft:"-7px"}}>
      {steps.map((st,i)=>(
        // The button is invisible padding; the span inside it is the rail.
        // They have to be two elements: framer animates the shorthand
        // `background`, which resets background-clip, so a padded button
        // paints its whole box and the thin bar turns into a chunky block.
        // Keeping the paint on a child leaves the drawing untouched while
        // the hit area around it reaches 24x30, clearing the 24px minimum
        // on both axes. The negative margin on the row cancels the first
        // dot's padding so the rail still lines up with the card below.
        <motion.button key={i} onClick={()=>setStep(i)}
          aria-label={`Step ${i+1} of ${steps.length}: ${st.title}`}
          aria-current={i===step?"step":undefined}
          // 24 wide was the old 24px minimum. The dots are 10px apart in a
          // row with nothing else in it, so the padding can go to 10 and the
          // target to 30 without the rail changing shape; the height floor
          // in index.css takes the other axis to 44.
          style={{padding:"11px 10px",minWidth:30,background:"none",border:"none",
            cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
            lineHeight:0}}>
          <motion.span aria-hidden="true"
            animate={{width:i===step?40:10,
              backgroundColor:i===step?s.col:i<=seenStep?`${s.col}60`:dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"}}
            transition={{type:"spring",stiffness:300,damping:24}}
            style={{display:"block",height:8,borderRadius:2}}/>
        </motion.button>
      ))}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
        color:pal.ink2,marginLeft:"0.3rem"}}>{step+1}/{steps.length}</span>
    </div>

    {/* Main card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${s.col}55`,
        boxShadow:dark?`0 8px 40px ${s.col}22`:`0 8px 32px ${s.col}14`,
        transition:"border-color 0.4s,box-shadow 0.4s"}}>

      {/* Header */}
      <div className="kaus-cardx" style={{
        background:dark?"linear-gradient(135deg,#1c0a04,#341408)":"linear-gradient(135deg,#6a1c08,#a03010)",
        padding:"0.85rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:"rgba(255,255,255,0.6)",marginBottom:"0.28rem"}}>vertex form</div>
          {/* The equation of the step is the hero of the card. */}
          <motion.div key={step} initial={{opacity:0,scale:1.1}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:320,damping:22}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,color:"#fff",
              lineHeight:1.15,letterSpacing:"-0.02em"}}>
            {/* s.a is formatted, not printed raw: a raw negative a arrives as
                an ASCII hyphen next to the proper minus signs the rest of the
                equation is built from. */}
            y = {s.a<0?`−${Math.abs(s.a)}`:s.a}(x{s.h>0?`−${s.h}`:s.h<0?`+${Math.abs(s.h)}`:""})²
            {s.k>0?` + ${s.k}`:s.k<0?` − ${Math.abs(s.k)}`:""}
          </motion.div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:"rgba(255,255,255,0.6)",marginBottom:"0.12rem"}}>vertex</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:"#fff",fontWeight:800}}>({s.h}, {s.k})</div>
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e0804":"#fef8f4"}}>
        {/* The header prints the equation and the vertex, so the canvas does
            not print the pair a second time, and there is no lane beside the
            vertex dot to print it in: the row of x numbers sits 15px under
            the vertex and the directrix 28px under it, while above the
            vertex the arms close in on anything written there. Wherever the
            pair went it was struck through on some step. The dot in the
            step's colour marks the place and the header reads it out.
            The picture holds two things the header cannot: the faint
            ghost of the step before, which is the only way the MOVE between
            two steps is visible at all, and the focus and directrix with
            their two dashed runs to the same point on the curve, which are
            the reason the shape is what it is. */}
        <svg ref={figRef} role="img" aria-label={`A parabola on a numbered plane, opening ${s.a>0?"upward":"downward"}, with its turning point marked at ${say(s.h,0)}, ${say(s.k,0)}.${
            ghostPts?` The curve from the step before is still drawn faintly behind it, so the move shows.`:""
          } A dot marks the focus, ${say(Math.abs(pDist),2)} ${Math.abs(pDist)===1?"unit":"units"} ${pDist>0?"above":"below"} the turning point, a dashed horizontal line is the directrix the same distance the other side, and two dashed runs go from one sample point on the curve, one to the focus and one straight down to the directrix, drawn the same length.`}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[-3,-2,-1,0,1,2,3,4,5].map(i=>[
            <line key={`h${i}`} x1={8} y1={svgY(i)} x2={W-8} y2={svgY(i)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`v${i}`} x1={svgX(i)} y1={6} x2={svgX(i)} y2={H-6}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
          ])}
          <line x1={8} y1={oy} x2={W-8} y2={oy} stroke={dark?"#6a5030":"#c0a880"} strokeWidth={2}/>
          <line x1={ox} y1={6} x2={ox} y2={H-6} stroke={dark?"#6a5030":"#c0a880"} strokeWidth={2}/>
          {[-2,-1,1,2,3,4,5].map(v=>[
            <text key={`x${v}`} x={svgX(v)} y={oy+15} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7050":"#76694e"} textAnchor="middle">{neg(v)}</text>,
            // A halo on the y ticks: the dashed directrix lands on exactly
            // y = -1 on the opening step and used to strike the label out.
            v>=-3&&v<=5&&<text key={`y${v}`} stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke"
              x={ox-8} y={svgY(v)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7050":"#76694e"} textAnchor="end">{neg(v)}</text>,
          ])}

          {/* Ghost curve */}
          {ghostPts&&<polyline points={ghostPts} fill="none"
            stroke={dark?"rgba(255,255,255,0.13)":"rgba(0,0,0,0.1)"}
            strokeWidth={2} strokeDasharray="5,4"/>}

          {/* Axis of symmetry */}
          <line x1={vx} y1={6} x2={vx} y2={H-6}
            stroke={s.col} strokeWidth={1} strokeDasharray="4,4" opacity={0.25}/>

          {/* Main parabola */}
          <motion.polyline key={`p${step}`}
            initial={{opacity:0,pathLength:0}} animate={{opacity:1,pathLength:1}}
            transition={{duration:0.5,ease:"easeOut"}}
            points={mainPts} fill="none"
            stroke={s.col} strokeWidth={3.5} strokeLinecap="round" opacity={0.92}/>

          {/* Vertex */}
          <motion.circle key={`v${step}`}
            initial={{scale:0}} animate={{scale:1}}
            transition={{type:"spring",stiffness:300,damping:18,delay:0.3}}
            cx={vx} cy={vy} r={9}
            fill={s.col} stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={2.5}/>

          {/* The section under this card defines a parabola as the points
              equidistant from a focus and a directrix, so both are on this
              picture, in the colours the sentence uses, with the two
              distances measured from one point on the curve so the equality
              is visible rather than asserted.

              The words "focus" and "directrix" are not drawn here. Printed
              9px to the right of a dot that is itself 7px from the vertex dot
              and its "(h,k)" label, four short strings fight over the same
              30px of canvas. They live in the HTML key under the graph, which
              is where this project puts text a small viewBox cannot hold; the
              canvas keeps only the marks and the two d's, which the wider
              sample point leaves room for. */}
          {dirY>6&&dirY<H-6&&<>
            <line x1={8} y1={dirY} x2={W-8} y2={dirY}
              stroke="#7050d0" strokeWidth={2} strokeDasharray="7,4" opacity={0.85}/>
            <circle cx={vx} cy={fy} r={5.5} fill={pal.sage} stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={2}/>
            {qOnCanvas&&<>
              <line x1={qpx} y1={qpy} x2={vx} y2={fy} stroke={pal.sage} strokeWidth={1.8} strokeDasharray="4,3" opacity={0.85}/>
              <line x1={qpx} y1={qpy} x2={qpx} y2={dirY} stroke="#7050d0" strokeWidth={1.8} strokeDasharray="4,3" opacity={0.85}/>
              <circle cx={qpx} cy={qpy} r={4.5} fill={pal.ink} opacity={0.8}/>
              <text x={(qpx+vx)/2} y={(qpy+fy)/2-5} fontSize={14} fontFamily="DM Mono" textAnchor="middle"
                fill={TXT(pal.sage, dark)} fontWeight="bold"
                stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">d</text>
              <text x={qpx+7} y={(qpy+dirY)/2} fontSize={14} fontFamily="DM Mono"
                fill="#7050d0" fontWeight="bold"
                stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">d</text>
            </>}
          </>}

          {/* Highlight annotation per step */}
          {s.highlight==="h"&&step>0&&<>
            <line x1={svgX(0)} y1={hLaneY} x2={svgX(s.h)} y2={hLaneY}
              stroke={pal.warm} strokeWidth={2} markerEnd="none" opacity={0.7}/>
            <text x={svgX(s.h/2)} y={hLaneY+16} fontSize={18} fontFamily="DM Mono"
              fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight="bold"
              stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">h = +{s.h}</text>
          </>}
          {s.highlight==="k"&&<>
            <line x1={svgX(s.h)+18} y1={svgY(0)} x2={svgX(s.h)+18} y2={vy}
              stroke={pal.sage} strokeWidth={2} opacity={0.7}/>
            <text x={svgX(s.h)+28} y={svgY(s.k/2)+4} fontSize={18} fontFamily="DM Mono"
              fill={TXT(pal.sage, dark)} textAnchor="start" fontWeight="bold"
              stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">k = +{s.k}</text>
          </>}
        </svg>

        {/* The key for the marks, out here rather than printed on top of
            them, which also lets it carry the number the picture is built
            from, p = 1/(4a), live for the step on screen. A source comment is
            no place for the load-bearing quantity of a figure. */}
        <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.5rem 0.9rem",
          padding:"0.6rem 1.1rem 0.75rem",
          borderTop:`1px solid ${dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"}`}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.sageT}}>
            <span style={{width:11,height:11,borderRadius:"50%",background:pal.sage,flexShrink:0}}/>
            focus (h, k+p)
          </span>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:TXT("#7050d0", dark)}}>
            <span style={{width:18,height:0,flexShrink:0,
              borderTop:"2px dashed #7050d0"}}/>
            directrix y = k−p
          </span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:pal.ink,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.045)",
            borderRadius:6,padding:"0.15rem 0.5rem"}}>
            p = 1/(4a) = {pDist>0?pDist:`−${Math.abs(pDist)}`}
          </span>
        </div>
      </div>

      {/* Step explanation */}
      <div className="kaus-cardx" style={{padding:"0.9rem 1.2rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:TXT(s.col, dark),fontWeight:800,letterSpacing:"-0.01em",
          marginBottom:"0.55rem",lineHeight:1.25}}>{s.title}</div>
        <motion.div key={step} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{duration:0.25}}>
          {s.explain}
        </motion.div>
      </div>

      {/* Navigation */}
      <div style={{padding:"0.75rem 1.2rem",
        background:dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <motion.button whileHover={{x:-2}} whileTap={{scale:0.96}}
          onClick={()=>setStep(s=>Math.max(0,s-1))}
          disabled={step===0}
          style={{padding:"0.45rem 1rem",borderRadius:6,border:"none",cursor:step===0?"default":"pointer",
            background:step===0?"transparent":dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
            color:TXT(step===0?pal.ink2:pal.ink, dark),fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:700,opacity:step===0?0.3:1,transition:"all 0.15s"}}>
          ← back
        </motion.button>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2}}>
          {step<steps.length-1?"next: "+steps[step+1].title.split(":")[0]:"all done"}
        </div>
        <motion.button whileHover={{x:2}} whileTap={{scale:0.96}}
          onClick={()=>setStep(s=>Math.min(steps.length-1,s+1))}
          disabled={step===steps.length-1}
          style={{padding:"0.45rem 1rem",borderRadius:6,border:"none",
            cursor:step===steps.length-1?"default":"pointer",
            // whiteOn: this fill carries white type, and several of the
            // step colours are a few tenths too light for that on their own.
            background:step===steps.length-1?"transparent":whiteOn(s.col),
            color:"#fff",fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:700,opacity:step===steps.length-1?0.3:1,
            transition:"all 0.15s"}}>
          next →
        </motion.button>
      </div>
    </motion.div>

    {/* The focus, the directrix and the question that uses them are a slide
        of their own now: this one ends with the vertex form walked. */}
    <Next dark={dark} onClick={next} label="Where the focus actually sits →"/>
  </>
}

function AG_S5B({next, dark}) {
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"The focus is not a decoration on the drawing. It is a number already sitting inside the equation you write."},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
      color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
      fontWeight:800,marginBottom:"0.5rem"}}>Where the focus actually sits</div>
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        fontWeight:800,marginBottom:"0.5rem"}}>Focus and directrix</div>
      {/* The graph above shows the focus and the directrix with the two
          distances measured, so this paragraph only names what is already on
          screen rather than asserting the equal-distance definition against a
          picture that carries neither. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.55rem"}}>
        Every point of the curve is equally far from the{" "}
        <strong style={{color:pal.sageT}}>focus</strong> and the{" "}
        <strong style={{color:TXT("#7050d0", dark)}}>directrix</strong>: the two dashed
        measurements on the graph above are always the same length.
      </div>
      {/* p = 1/(4a) places the focus dot, the directrix and both dashed runs
          in the figure above, and until here it was handed over three times
          without ever being connected to the definition it comes from. It is
          three lines, so it is three lines. */}
      <ExSteps dark={dark} accent={pal.sage} steps={[
        <>Slide the vertex to the origin to keep the algebra clean. <b style={{color:pal.sandT,fontWeight:800}}>The focus is then at (0,&nbsp;p) and the directrix is the line y&nbsp;=&nbsp;−p</b>, with p the gap the figure measures.</>,
        <>Write the definition for a point (x, y) on the curve:{" "}
          <strong style={{color:pal.sageT}}>√(x² + (y−p)²) = y + p</strong>, the distance to the
          focus set equal to the distance straight down to the directrix.</>,
        <>Square both sides. The y² and the p² appear on each side and cancel, leaving{" "}
          {/* An equation is one object: these two were breaking at their own
              equals signs at the end of a line. */}
          <strong style={{color:pal.sageT,whiteSpace:"nowrap"}}>x² = 4py</strong>, that is y = x²/(4p). Against
          y = ax² that reads <strong style={{color:pal.sageT,whiteSpace:"nowrap"}}>a = 1/(4p)</strong>, and turned
          around, p = 1/(4a): the number in the legend, derived rather than announced.</>,
      ]}/>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.8,borderRadius:12,padding:"0.6rem 0.9rem",
        border:`1.5px solid ${pal.sage}55`,background:dark?`${pal.sage}0e`:`${pal.sage}08`}}>
        {/* The equal distance just established above IS the mechanism, so it
            leads and the dishes follow from it, rather than the application
            leading and the optics being asserted. */}
        That equality is why satellite dishes and telescope mirrors are parabolic. Two parallel
        rays, measured from the same starting line across the dish, cover the same{" "}
        <strong style={{color:pal.sageT}}>total distance</strong> down to the focus however far up
        the arm they strike, so they arrive in step and land on one point instead of smeared.
      </div>
    </div>

    {/* The slide used to close on a question asking the reader to read a
        vertex form they had just been walked through four times, one letter
        at a time, which tested nothing. It closes instead on the one number
        the slide derives and then uses everywhere: p = 1/(4a). The value
        asked about appears nowhere on screen, so it has to be computed. */}
    <NumQ dark={dark} topic="Use the number you just derived" accent={pal.sage} flavour="work"
      coachTip="You have p = 1/(4a) and you have a. Everything else on this card is scenery."
      q={<>Leave the vertex exactly where it is and widen the curve hard:{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>a = 1/16</b>.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          How many grid units from the vertex does the focus sit now?
        </span></>}
      answer={4}
      hint="Put a = 1/16 into p = 1/(4a). Dividing by a sixteenth is multiplying by sixteen, so watch which way the number moves before you trust it."
      takeaway={<>a and p pull against each other: flatten the curve and the focus runs away from the vertex, which is why a long-focus telescope mirror is a very shallow dish.</>}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sage} formula="p = 1/(4a) = 1/(4 · 1/16) = 1/(1/4) = 4"
          caption={<>Four grid units, against the one unit a = ¼ gave at the start of the slide.</>}/>
        <ExNote dark={dark} accent={pal.sage} label="Why that direction">
          Quartering a pushed the focus <strong>out</strong> by a factor of four, because p is a
          divided into 1 rather than multiplied by anything. A flatter dish has to reach further
          for the point its rays meet at, and a satellite dish you can almost lie flat in has its
          receiver mounted correspondingly far out on an arm.
        </ExNote>
      </>}
      onAnswer={v2=>{if(v2)setAns(true)}}/>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        Vertex form makes the turning point immediate: a controls shape, (h,k) controls position.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="y=a(x−h)²+k · vertex (h,k) · a>0 upward · |a| controls width"/>
      <Next dark={dark} onClick={next} label="Direction, without a position →"/>
    </motion.div>}
  </>
}

function AG_S6({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  // A high-water mark for the progress rail, as on the parabola slide.
  const[seenStep,setSeenStep]=useState(0)
  useEffect(()=>{setSeenStep(v=>Math.max(v,step))},[step])
  // Set by the dot-product ask inside step 4. It lives out here rather than
  // inside the stepper because the stepper's panel is keyed on `step` and
  // remounts whenever the reader walks back a step: the answer has to
  // survive that, and the arithmetic has to stay revealed once earned.
  const[dotDone,setDotDone]=useState(false)
  const ok=dotDone
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // The frame has to hold every vector this slide draws, and the one it did
  // not hold was w = (−4, 3): at ox=60 and sc=28 the visible x range started
  // at −2.14, so w left the picture at the left edge and its arrowhead and
  // its name were drawn at x=−52, outside the viewBox and clipped away. The
  // reader met a half-drawn blue line with nothing on the end of it, on the
  // step whose whole point is that w is perpendicular to v.
  //
  // The origin moves right and the scale comes down, which is the smallest
  // change that holds all four: x now runs −5 to 8.6 and y −2.4 to 8.4, so
  // v (3,4), w (−4,3) and their sum (−1,7) are all inside the frame.
  const W=300,H=240,ox=110,oy=186,sc=22

  const svgX=x=>ox+x*sc
  const svgY=y=>oy-y*sc

  // Four focused steps, each teaching one vector concept.
  const steps=[
    {
      title:"A vector is direction + magnitude",
      col:"#2060c0",
      v:[4,3], w:null,
      explain:<>
        {/* The two cards above this walkthrough already set the point
            against the vector and end on "Same numbers, entirely different
            concept". Step 1 picks up from there rather than saying it
            again. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          Here is that displacement drawn. The two dashed legs are the 4 across and the 3 up it
          is made of, and the arrow itself is the{" "}
          <strong style={{color:TXT("#2060c0", dark)}}>hypotenuse</strong> they open.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.65rem 1rem",borderRadius:12,
            background:dark?"rgba(32,96,192,0.12)":"rgba(32,96,192,0.11)",
            border:"1.5px solid rgba(32,96,192,0.4)"}}>
            {/* The formula is printed once, in the strip of three at the top
                of the slide, with "Pythagoras on the components" beside it,
                and the prose above this card already reads the two dashed
                legs and the hypotenuse off the picture. The only thing this
                card can add is the arithmetic, so that is all it holds. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
              v = (4, 3) → ‖v‖ = √(16+9) = √25 = <strong style={{color:TXT("#2060c0", dark)}}>5</strong>
            </div>
          </div>
        </div>
      </>,
    },
    {
      title:"Vector addition: chain the arrows",
      col:pal.warm,
      v:[3,1], w:[1,3],
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          Adding two vectors means <strong style={{color:pal.warmT}}>following one, then the other</strong>.
          Algebraically: add the components separately.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>
              v = (3, 1)  +  w = (1, 3)
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.2rem",color:pal.warmT}}>↓  add component by component</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?`${pal.warm}14`:`${pal.warm}09`,
            border:`1.5px solid ${pal.warm}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              color:pal.warmT,fontWeight:800,marginBottom:"0.25rem"}}>
              v + w = (3+1, 1+3) = (4, 4)
            </div>
            {/* Each colour name wears the colour of the arrow it refers to.
                Three names printed in the same ink make the reader match
                "orange" to an arrow by hunting rather than by looking. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
              On the graph: follow <b style={{color:pal.warmT,fontWeight:800}}>v</b>, then follow{" "}
              <b style={{color:pal.sageT,fontWeight:800}}>w</b> from where v stopped.{" "}
              <b style={{color:TXT("#9060e8", dark),fontWeight:800}}>v + w</b> is the arrow straight to where you end up.
            </div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.7}}>
          Subtraction works the same way: v − w = (3−1, 1−3) = (2, −2).
          You reverse the second arrow and follow it.
        </div>
      </>,
    },
    {
      title:"Dot product: measuring the angle",
      col:pal.sage,
      v:[4,0], w:[2,2],
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          {/* The angle comes out of a multiply and an add, with no
              trigonometry run at all, and that is what makes the rest
              obvious, so it leads rather than a definition of the dot
              product. */}
          Multiply the matching components, add them up, and back comes a{" "}
          <strong style={{color:pal.sageT}}>single number</strong> whose sign already tells you
          whether the angle is acute, right or obtuse. Put the two lengths beside it and you
          have cos θ: the angle in all but name, one arccos away, and nothing was ever
          measured.
        </div>
        {/* THE REASON IT KNOWS THE ANGLE used to be four more sentences inside
            the paragraph above, carrying the shadow, the sign convention and a
            numeric check all at once. Reading it meant holding three things at
            once with nothing on the page to point at. It is its own short
            block now, and it points at the picture. */}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem",
          padding:"0.8rem 1rem",borderRadius:12,
          borderLeft:`4px solid ${pal.sage}`,
          background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <b style={{color:pal.sageT}}>v·w = |v||w|cos θ.</b> The dashed drop is w’s shadow on
          v, reaching |w|cos θ along it, and the dot product is |v| times that. On this
          picture the shadow reaches 2 and v is 4 long, so 4 × 2 = 8, which is what
          4·2 + 0·2 returned. For two arrows that have a length, a zero can only mean
          cos θ = 0, which is a right angle.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>
              v = (4, 0)  ·  w = (2, 2)
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.2rem",color:pal.sageT}}>↓  multiply pairs, then sum</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?`${pal.sage}14`:`${pal.sage}09`,
            border:`1.5px solid ${pal.sage}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              color:pal.sageT,fontWeight:800,marginBottom:"0.25rem"}}>
              v·w = 4·2 + 0·2 = 8 + 0 = 8
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
              Also equals ‖v‖·‖w‖·cosθ = 4·√8·cos45° = 8 ✓
            </div>
          </div>
        </div>
        <div style={{padding:"0.65rem 1rem",borderRadius:12,
          background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,
            fontWeight:800,marginBottom:"0.25rem"}}>What that number tells you</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
            <strong style={{color:pal.sageT}}>dot = 0</strong> → perpendicular (90°), for two arrows that have a length.{" "}
            <strong style={{color:pal.sageT}}>dot {">"} 0</strong> → acute angle.{" "}
            <strong style={{color:pal.sageT}}>dot {"<"} 0</strong> → obtuse angle.
            No trigonometry needed, just multiply and add.
          </div>
        </div>
      </>,
    },
    {
      title:"Perpendicular vectors, dot = 0",
      col:"#c03050",
      v:[3,4], w:[-4,3],
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          These two look square on the graph. Looking is not proof, so put the dot product on them:
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>
              v = (3, 4)  ·  w = (−4, 3)
            </div>
          </div>
          {/* No `!dotDone` guard: the correct answer sets dotDone, so the
              card used to unmount in the same commit and the reader never
              saw the explanation they had just earned. */}
          <NumQ dark={dark} topic="Do the test yourself" accent={"#c03050"} flavour="work"
            coachTip="Two products, and one of them is going to come out negative. Keep its sign when you add."
            q={<>Multiply the matching components of <b style={{color:TXT("#c03050", dark),fontWeight:800}}>v = (3, 4)</b>{" "}
              and <b style={{color:TXT("#c03050", dark),fontWeight:800}}>w = (−4, 3)</b>, add the two
              products, and type what comes out.</>}
            answer={0}
            hint="vₓwₓ is 3 times −4. vᵧwᵧ is 4 times 3. Add those two, signs and all, before you decide what the picture was showing you."
            takeaway={<>A right angle is now a number you can check rather than a shape you can see, which is the only form a machine can use.</>}
            explanation={<>
              <ExFormula dark={dark} accent={"#c03050"} formula="v·w = 3·(−4) + 4·3 = −12 + 12 = 0"
                caption={<>The two products are equal and opposite, so they cancel exactly.</>}/>
              <ExNote dark={dark} accent={"#c03050"} label="What zero bought you">
                Zero, and neither arrow has length 0, so the angle can only be a right angle. The eye
                was right, and now it does not have to be.
              </ExNote>
            </>}
            onAnswer={v2=>{if(v2)setDotDone(true)}}/>
          {dotDone&&<>
            <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
              fontSize:"1.2rem",color:TXT("#c03050", dark)}}>↓  multiply pairs, then sum</div>
            <div style={{padding:"0.6rem 1rem",borderRadius:12,
              background:dark?"rgba(192,48,80,0.12)":"rgba(192,48,80,0.11)",
              border:"1.5px solid rgba(192,48,80,0.45)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                color:TXT("#c03050", dark),fontWeight:800,marginBottom:"0.25rem"}}>
                v·w = 3·(−4) + 4·3 = −12 + 12 = 0 ✓
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
                Zero, so they are exactly perpendicular. The eye was right, and now it does not have to be.
              </div>
            </div>
          </>}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
          padding:"0.65rem 1rem",borderRadius:12,
          background:dark?"rgba(192,48,80,0.11)":"rgba(192,48,80,0.04)",
          border:"1px solid rgba(192,48,80,0.3)"}}>
          This test (multiply, add, check if zero) is how 3D engines check collision normals,
          how physics engines test forces, and how machine learning measures similarity.{" "}
          <strong style={{color:pal.sageT}}>Much faster than computing any angle</strong>.
        </div>
      </>,
    },
  ]

  const s=steps[step]
  const v=s.v, w=s.w
  const mag=([x,y])=>Math.sqrt(x*x+y*y)
  const dot=w?(v[0]*w[0]+v[1]*w[1]):null
  const angle=w?Math.round(Math.acos(Math.min(1,Math.max(-1,dot/(mag(v)*mag(w)))))*180/Math.PI):null
  const vsum=w?[v[0]+w[0],v[1]+w[1]]:null

  // Arrow helper
  function Arrow({x,y,col,label,dashed,fromX,fromY,ldy=0}){
    const fx=fromX??0,fy=fromY??0
    const ex=svgX(x+fx),ey=svgY(y+fy),sx2=svgX(fx),sy2=svgY(fy)
    const len=Math.sqrt((ex-sx2)**2+(ey-sy2)**2)
    if(len<4)return null
    const ux=(ex-sx2)/len,uy=(ey-sy2)/len
    const hx=ex-ux*12,hy=ey-uy*12
    return <g>
      <line x1={sx2} y1={sy2} x2={ex} y2={ey}
        stroke={col} strokeWidth={dashed?2:3}
        strokeDasharray={dashed?"6,4":undefined} opacity={dashed?0.5:0.92}/>
      <polygon points={`${ex},${ey} ${hx-uy*7},${hy-ux*7} ${hx+uy*7},${hy+ux*7}`}
        fill={col} opacity={dashed?0.5:0.92}/>
      {label&&(()=>{
        // The name of a vector is placed off the tip, and a tip can sit at
        // the edge of the frame: w = (−4, 3) puts its label at x=11 with the
        // text running left from there, so the letter was half outside the
        // viewBox and clipped. The position is clamped into the frame and
        // the anchor flips with it, which keeps every arrow's name readable
        // whatever the geometry does rather than fixing one case.
        const rawX = ex + (x > 0 ? 11 : -11)
        const lx = Math.max(13, Math.min(W - 13, rawX))
        const ly = Math.max(16, Math.min(H - 6, ey + (y > 0 ? -9 : 16) + ldy))
        const anchor = rawX < 13 ? "start" : rawX > W - 13 ? "end" : (x > 0 ? "start" : "end")
        return <text x={lx} y={ly} fontSize={18}
          fontFamily="Fraunces,serif" fill={col} textAnchor={anchor} fontWeight="bold"
          stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">
          {label}
        </text>
      })()}
    </g>
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The dot product catches a right angle with no trigonometry anywhere in sight." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#2060c0"}>Vectors</SlideEyebrow>
      <div style={{borderLeft:"5px solid #2060c0",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          A vector is a direction and a magnitude, not a position.
        </div>
        {/* THE THREAD: this slide opens from what the last one left behind. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          Every slide so far has been about <em>where</em> something is. This one is about how to
          get somewhere, and the very same pair of numbers turns out to mean both.
        </div>
        {/* The point and vector contrast is the beat that matters, and it
            reads far harder as prose than as two cards side by side. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.55rem"}}>
          {/* THE WORD ON ONE LINE, THE COORDINATE ON THE NEXT. Both heads
              used to be a single mono string, and at phone width "point (4,"
              broke after the comma with the 3) alone underneath. The whole
              beat of this pair is that the two coordinates are IDENTICAL,
              so the one thing that had to line up was the one thing the
              wrap pulled apart. Split deliberately, the words differ on the
              top line and the numbers sit directly under each other. */}
          {[
            {col:pal.ink2,word:"point",coord:"(4, 3)",body:"a location on the plane"},
            {col:"#2060c0",word:"vector",coord:"(4, 3)",body:"a movement: 4 right and 3 up, from wherever you are"},
          ].map(({col,word,coord,body})=>(
            <div key={word} style={{borderRadius:12,padding:"0.7rem 0.85rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),
                opacity:0.9}}>{word}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.2,whiteSpace:"nowrap"}}>{coord}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,marginTop:"0.3rem"}}>{body}</div>
            </div>
          ))}
        </div>
        {/* "Same numbers, entirely different concept" sat under two cards
            headed POINT and VECTOR, both carrying (4, 3) and each saying
            what it means. The cards had already said it. */}
        {/* AND THEN THE READER'S OWN NEXT QUESTION. The two cards above make
            the point beautifully and immediately hand the reader a problem
            nobody acknowledges: if (4, 3) can be either, how is anyone
            supposed to know which is meant? Left unanswered, that reads as
            sloppiness in mathematics rather than as a thing with a reason.
            The reason is the better teaching: a point IS the vector with its
            tail at the origin, which is why they are allowed one costume.
            _TEACHING_STANDARD rule 13. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.5rem"}}>
          If both are written <b style={{fontFamily:"'DM Mono',monospace"}}>(4, 3)</b>, how
          is anybody meant to know which one is meant?{" "}
          <b style={{color:TXT("#2060c0", dark)}}>Nothing in the numbers tells you.</b> Only
          the sentence around them does, and writing helps where it can, with a bold letter
          or a small arrow over the vector.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.6rem"}}>
          But the reason the two are allowed to share one costume is worth more than the
          notation: pin a vector’s tail at the origin and its head lands exactly on the point
          with those two numbers. One arrow, read twice, once with its tail nailed down and
          once without.
        </div>
      </div>

      {/* Three key formulas, bigger */}
      <div style={{display:"flex",flexDirection:"column",gap:0,marginBottom:"1rem"}}>
        {[
          {col:"#2060c0",sym:"‖v‖ = √(vₓ² + vᵧ²)",
           idea:"Magnitude: the length of the vector, Pythagoras applied to the two components."},
          {col:pal.warm,sym:"v + w = (vₓ+wₓ, vᵧ+wᵧ)",
           idea:"Addition: add x-components together, y-components together. Geometrically, follow one arrow then the other."},
          {col:pal.sage,sym:"v · w = vₓwₓ + vᵧwᵧ",
           /* THE SIGN RULE IS GIVEN HERE BECAUSE THIS CHAPTER'S OWN PRACTICE
              ASKS FOR IT. One of chapter 9's questions is "the dot product
              comes out negative, what does that say about the angle", and
              this card stopped at zero means perpendicular, so a run was
              asking for something the slide never handed over. The sign
              costs one clause and can be checked straight off the
              components; the |v||w|cos θ identity behind it still belongs to
              Analytic Geometry 3D, where it is derived. */
           idea:<>Dot product: a single number. <b style={{color:pal.sandT,fontWeight:800}}>Zero means perpendicular</b>, as long as neither arrow has length 0, which is the one thing the figure below checks. Its sign reads the rest: above zero when the two arrows point broadly the same way, below zero when they point against each other. The applications slide lights a surface with it, and the dot-product slide of Analytic Geometry 3D is where that is earned rather than used.</>},
        ].map(({col,sym,idea},i)=>(
          <div key={i} style={{padding:"0.85rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* The formula leads, its sentence follows. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.32rem",letterSpacing:"-0.01em"}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6}}>{idea}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Progress dots */}
    <div style={{display:"flex",gap:0,alignItems:"center",marginBottom:"0.8rem",marginLeft:"-7px"}}>
      {steps.map((st,i)=>(
        // The button is invisible padding; the span inside it is the rail.
        // They have to be two elements: framer animates the shorthand
        // `background`, which resets background-clip, so a padded button
        // paints its whole box and the thin bar turns into a chunky block.
        // Keeping the paint on a child leaves the drawing untouched while
        // the hit area around it reaches 24x30, clearing the 24px minimum
        // on both axes. The negative margin on the row cancels the first
        // dot's padding so the rail still lines up with the card below.
        <motion.button key={i} onClick={()=>setStep(i)}
          aria-label={`Step ${i+1} of ${steps.length}: ${st.title}`}
          aria-current={i===step?"step":undefined}
          // 24 wide was the old 24px minimum. The dots are 10px apart in a
          // row with nothing else in it, so the padding can go to 10 and the
          // target to 30 without the rail changing shape; the height floor
          // in index.css takes the other axis to 44.
          style={{padding:"11px 10px",minWidth:30,background:"none",border:"none",
            cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
            lineHeight:0}}>
          <motion.span aria-hidden="true"
            animate={{width:i===step?40:10,
              backgroundColor:i===step?s.col:i<=seenStep?`${s.col}60`:dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"}}
            transition={{type:"spring",stiffness:300,damping:24}}
            style={{display:"block",height:8,borderRadius:2}}/>
        </motion.button>
      ))}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
        color:pal.ink2,marginLeft:"0.3rem"}}>{step+1}/{steps.length}</span>
    </div>

    {/* Main card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${s.col}55`,
        boxShadow:dark?`0 8px 40px ${s.col}22`:`0 8px 32px ${s.col}14`,
        transition:"border-color 0.4s,box-shadow 0.4s"}}>

      {/* Header */}
      <div className="kaus-cardx" style={{
        background:dark?"linear-gradient(135deg,#0e1428,#1a2048)":"linear-gradient(135deg,#1a2848,#2a3868)",
        padding:"0.85rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:"rgba(255,255,255,0.6)",marginBottom:"0.22rem"}}>step {step+1} of {steps.length}</div>
          <motion.div key={step} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:"#fff",lineHeight:1.2}}>
            {s.title}
          </motion.div>
        </div>
        {/* These two readouts wait for the step that introduces them.
            Appearing from step 2 of 4, the ADDITION step, the card quotes a
            dot product of 6 and an angle of 53° a full step before the dot
            product has been defined, on a picture about chaining two arrows:
            a number nobody can read yet, attached to the wrong idea. */}
        <div style={{textAlign:"right",display:"flex",gap:"1rem"}}>
          {step>=2&&dot!==null&&[
            {l:"v·w",v:dot,col:pal.sage},
            {l:"angle",v:`${angle}°`,col:"rgba(255,255,255,0.8)"},
          ].map(({l,v:val,col})=>(   // only l, v and col exist on these rows
            <div key={l} style={{textAlign:"center"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:"rgba(255,255,255,0.6)"}}>{l}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                color:TXT(col, dark),fontWeight:800}}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e1218":"#f0f4ff"}}>
        {/* Four different pictures share this frame, one per step, and the
            header prints the numbers for the later ones. What the frame has
            to report is the arrangement, which changes completely from step
            to step: one arrow broken into its two steps, two arrows laid
            nose to tail with the shortcut across, two arrows from one corner
            with the angle between them, two arrows standing square. The
            dashed copy on step two is named, because it is the only thing
            on screen saying the order of the chaining does not matter. */}
        <svg role="img" aria-label={(()=>{
            const V=`v, reaching ${say(v[0],0)} across and ${say(v[1],0)} up`
            if(step===0) return `A numbered grid with one arrow from the origin, ${V}. Two dashed lines drop from its tip to the two axes, marking the across step and the up step the arrow is made of, and the arrow itself is labelled with its own length.`
            if(step===1) return `A numbered grid with two arrows laid nose to tail: ${V} from the origin, then w, ${say(w[0],0)} across and ${say(w[1],0)} up, starting where v ended. A third arrow runs straight from the origin to where w finishes, at ${say(vsum[0],0)}, ${say(vsum[1],0)}, the shortcut the other two add up to. A faint dashed copy of w is also drawn from the origin.`
            if(step===2) return `A numbered grid with two arrows leaving the origin side by side: ${V}, and w, ${say(w[0],0)} across and ${say(w[1],0)} up. An arc between them marks the angle they open, and it reads ${angle} degrees.`
            return `A numbered grid with two arrows leaving the origin: ${V}, and w, ${say(w[0],0)} across and ${say(w[1],0)} up. They stand square to one another, and a small right-angle mark sits in the corner where they meet.`
          })()}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Grid */}
          {/* The grid lines run into the negative x, each drawn only where it
              is actually on canvas. Running 0..7 only leaves the whole left
              half of the picture as blank paper, and step 4 puts w = (−4, 3)
              straight into it: the one arrow the step is about would be the
              only one with nothing to count against. */}
          {[-3,-2,-1,0,1,2,3,4,5,6,7].map(i=>{
            const gy=svgY(i),gx=svgX(i)
            return <g key={i}>
              {gy>10&&gy<H-10&&<line x1={10} y1={gy} x2={W-10} y2={gy}
                stroke="rgba(32,96,192,0.11)" strokeWidth={1}/>}
              {gx>10&&gx<W-10&&<line x1={gx} y1={10} x2={gx} y2={H-10}
                stroke="rgba(32,96,192,0.11)" strokeWidth={1}/>}
            </g>
          })}
          {/* Axes: the slide reads vₓ and vᵧ off the picture, so both of them
              need numbers, not just the horizontal one. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc} dark={dark} part="lines"/>

          {/* Step-specific rendering */}
          {step===0&&<>
            {/* Component dashes */}
            <line x1={ox} y1={oy} x2={svgX(v[0])} y2={oy}
              stroke={pal.warm} strokeWidth={2} strokeDasharray="5,4" opacity={0.7}/>
            <line x1={svgX(v[0])} y1={oy} x2={svgX(v[0])} y2={svgY(v[1])}
              stroke={pal.sage} strokeWidth={2} strokeDasharray="5,4" opacity={0.7}/>
            {/* oy+18 is exactly where the frame prints its x numbers, so
                this label was written straight through the "2" and the row
                read "vₓ2=4". The strip just above the axis is empty: the
                dashed component line it names lies on the axis itself. */}
            <text x={svgX(v[0]/2)} y={oy-9} fontSize={18} fontFamily="DM Mono"
              fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">vₓ={v[0]}</text>
            <text x={svgX(v[0])+14} y={svgY(v[1]/2)+4} fontSize={18} fontFamily="DM Mono"
              fill={TXT(pal.sage, dark)} fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">vᵧ={v[1]}</text>
            <Arrow x={v[0]} y={v[1]} col="#2060c0" label="v"/>
            {/* The length, named on the slant it lies along. The number is
                not written here: the card under the picture takes
                √(16+9) all the way to 5, and a figure that prints that 5
                beside the arrow leaves the arithmetic nothing to do. */}
            <text x={svgX(v[0]/2)-12} y={svgY(v[1]/2)-8} fontSize={18} fontFamily="DM Mono"
              fill="#2060c0" fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke" transform={`rotate(-36,${svgX(v[0]/2)-12},${svgY(v[1]/2)-8})`}>
              ‖v‖
            </text>
          </>}

          {step===1&&w&&<>
            <Arrow x={v[0]} y={v[1]} col={pal.warm} label="v"/>
            {/* w translated to tip of v */}
            <Arrow x={w[0]} y={w[1]} col={pal.sage} label="w" fromX={v[0]} fromY={v[1]} ldy={-24}/>
            {/* Sum arrow */}
            {vsum&&<Arrow x={vsum[0]} y={vsum[1]} col="#9060e8" label="v+w" dashed={false}/>}
            {/* w from origin dashed */}
            <Arrow x={w[0]} y={w[1]} col={pal.sage} dashed/>
          </>}

          {step===2&&w&&<>
            {/* w's shadow on v. The explanation below calls it "the dashed
                drop" and hangs the whole justification of v·w = |v||w|cos θ
                on it, and it was never drawn: the one sentence carrying the
                perpendicularity test pointed at a mark that was not on the
                picture. v = (4,0) and w = (2,2) put the foot on (2,0), a grid
                intersection the reader can count off. */}
            <line x1={ox} y1={oy} x2={svgX(2)} y2={oy}
              stroke="#7050d0" strokeWidth={11} opacity={0.32} strokeLinecap="round"/>
            <line x1={svgX(2)} y1={svgY(2)} x2={svgX(2)} y2={oy}
              stroke="#7050d0" strokeWidth={2} strokeDasharray="5,4" opacity={0.85}/>
            <path d={`M ${svgX(2)-8},${oy} L ${svgX(2)-8},${oy-8} L ${svgX(2)},${oy-8}`}
              fill="none" stroke="#7050d0" strokeWidth={1.5} opacity={0.8}/>
            <text x={svgX(1)} y={oy+34} fontSize={16} fontFamily="DM Mono"
              fill={TXT("#7050d0", dark)} textAnchor="middle" fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">|w|cos θ = 2</text>
            <Arrow x={v[0]} y={v[1]} col={pal.warm} label="v"/>
            <Arrow x={w[0]} y={w[1]} col={pal.sage} label="w"/>
            {/* Angle arc */}
            {/* The arc closes on w's own direction, +45°, and w = (2, 2) sits
                at exactly that. Computed at MINUS 45° the one mark
                identifying the angle between v and w sweeps BELOW the x-axis
                while w climbs above it. */}
            <path d={`M ${ox+40},${oy} A 40,40 0 0,0 ${(ox+40*Math.cos(Math.PI/4)).toFixed(1)},${(oy-40*Math.sin(Math.PI/4)).toFixed(1)}`}
              fill="none" stroke={pal.sage} strokeWidth={2} opacity={0.75}/>
            <text x={ox+54} y={oy-20} fontSize={17} fontFamily="DM Mono"
              fill={TXT(pal.sage, dark)} fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">45°</text>
          </>}

          {step===3&&w&&<>
            <Arrow x={v[0]} y={v[1]} col="#c03050" label="v"/>
            <Arrow x={w[0]} y={w[1]} col="#2060c0" label="w"/>
            {/* Right angle marker */}
            {(()=>{
              const len=16
              const vn=[v[0]/mag(v),v[1]/mag(v)]
              const wn=[w[0]/mag(w),w[1]/mag(w)]
              const mx=ox+vn[0]*len, my=oy-vn[1]*len
              const px=mx+wn[0]*len, py=my-wn[1]*len
              const qx=ox+wn[0]*len, qy=oy-wn[1]*len
              return <g opacity={0.7}>
                <line x1={mx} y1={my} x2={px} y2={py} stroke="#c03050" strokeWidth={1.5}/>
                <line x1={qx} y1={qy} x2={px} y2={py} stroke="#c03050" strokeWidth={1.5}/>
              </g>
            })()}
            <text x={ox+24} y={oy-24} fontSize={17} fontFamily="DM Mono"
              fill="#c03050" fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">90°</text>
          </>}
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc} dark={dark} bg={dark?"#0e1218":"#f0f4ff"} part="labels"/>
        </svg>
      </div>

      {/* Explanation */}
      <div className="kaus-cardx" style={{padding:"0.9rem 1.2rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}`}}>
        <motion.div key={step} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{duration:0.25}}>
          {s.explain}
        </motion.div>
      </div>

      {/* Navigation */}
      <div style={{padding:"0.7rem 1.2rem",
        background:dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <motion.button whileHover={{x:-2}} whileTap={{scale:0.96}}
          onClick={()=>setStep(s=>Math.max(0,s-1))} disabled={step===0}
          style={{padding:"0.45rem 1rem",borderRadius:6,border:"none",
            cursor:step===0?"default":"pointer",
            background:step===0?"transparent":dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
            color:TXT(step===0?pal.ink2:pal.ink, dark),fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:700,opacity:step===0?0.3:1,transition:"all 0.15s"}}>
          ← back
        </motion.button>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2}}>
          {step<steps.length-1?"next: "+steps[step+1].title.split(":")[0].split(",")[0].trim():"all done"}
        </div>
        <motion.button whileHover={{x:2}} whileTap={{scale:0.96}}
          onClick={()=>setStep(s=>Math.min(steps.length-1,s+1))}
          disabled={step===steps.length-1}
          style={{padding:"0.45rem 1rem",borderRadius:6,border:"none",
            cursor:step===steps.length-1?"default":"pointer",
            background:step===steps.length-1?"transparent":whiteOn(s.col),
            color:"#fff",fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:700,opacity:step===steps.length-1?0.3:1,
            transition:"all 0.15s"}}>
          next →
        </motion.button>
      </div>
    </motion.div>

    {/* THE CLOSING DRILL IS GONE. One more multiple choice after the
        slide had already shown the thing, and the reader is three
        screens from where the idea was. The ask moved instead to the one
        place on the slide that had already written it out in words, step 4,
        where the reader is looking at the two arrows the number is about. */}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="‖v‖=√(vₓ²+vᵧ²) · v+w add components · v·w=0 means 90° (non-zero v, w)"/>
      <Next dark={dark} onClick={next} label="Move, scale, rotate →"/>
    </motion.div>}
  </>
}

function AG_S7({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  // The translate arrowhead below takes a useId-generated marker id. A
  // document-global id such as <marker id="arw"> is a hazard in a module that
  // deliberately keeps every visited slide mounted: any second instance of
  // the marker anywhere in the page wins the lookup and the arrow silently
  // takes the wrong head.
  const arwId=`arw-${useId()}`
  const[mode,setMode]=useState("translate")
  // One figure can only show one transformation, so the tabs stay exclusive.
  // What they must not do is forget: a tab the reader has opened marks itself,
  // so the row says which of the three are still unread.
  const[seenModes,setSeenModes]=useState(()=>new Set(["translate"]))
  const pickMode=k=>{setMode(k);setSeenModes(p=>{const n=new Set(p);n.add(k);return n})}
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=240,ox=100,oy=170,sc=30
  const svgX=x=>ox+x*sc
  const svgY=y=>oy-y*sc

  const orig=[[0,0],[3,0],[0,2]]

  const transforms={
    translate:{col:pal.warm,label:"Translate",tag:"(x,y) → (x+2, y+1)",
      fn:([x,y])=>[x+2,y+1],
      annotation:"Add a constant to every point. The shape slides, and nothing else changes.",
      detail:"A=(0,0)→(2,1)  B=(3,0)→(5,1)  C=(0,2)→(2,3)",
      what:"Preserves: shape, size, angles, distances. Changes: position only."},
    scale:{col:pal.sage,label:"Scale ×2",tag:"(x,y) → (2x, 2y)",
      fn:([x,y])=>[x*2,y*2],
      annotation:"Multiply every coordinate. The shape grows from the origin outward.",
      detail:"A=(0,0)→(0,0)  B=(3,0)→(6,0)  C=(0,2)→(0,4)",
      what:"Preserves: shape, angles. Changes: lengths ×2, area ×4, because an area is a length times a length and doubling every coordinate doubles it twice."},
    // The turn symbol came off the tab label: a third of a phone is 87px of
    // tab and "Rotate 90° ↺" needed 95, so the label wrapped while the two
    // tabs beside it sat on one line. Which way the quarter turn goes is
    // said in the annotation below, in words, where there is room for it.
    rotate:{col:"#7050d0",label:"Rotate 90°",tag:"(x,y) → (−y, x)",
      fn:([x,y])=>[-y,x],
      // The swap is what makes this case readable, so it leads rather than
      // the general machinery of applying sin and cos.
      annotation:"A quarter turn anticlockwise swaps the two coordinates and negates the one that ends up first. Run it clockwise instead and the minus moves to the other: (x,y) → (y, −x). The general rotation runs on sin and cos, and at 90° those collapse to 0 and 1, leaving exactly that.",
      detail:"A=(0,0)→(0,0)  B=(3,0)→(0,3)  C=(0,2)→(−2,0)",
      what:"Preserves: shape, size, distances, and handedness. Changes: which way it points."},
  }

  const cur=transforms[mode]
  const tfmd=orig.map(cur.fn)
  const polyPts=pts=>pts.map(([x,y])=>`${svgX(x).toFixed(1)},${svgY(y).toFixed(1)}`).join(" ")


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The same triangle, put through three completely different kinds of change." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Transformations</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Every animation you have ever watched is three operations on coordinates.<br/>
          <span style={{color:TXT(pal.sand, dark)}}>Three.</span>
        </div>
        {/* The three operations are the substance and become chips; the
            sentence about switching between tabs is the tab row itself. */}
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          A vector was a single move. Apply one to every point of a shape at once and the shape
          itself moves, which is all an animation ever is.
        </div>
        {/* THE CLAIM MOVED UP INTO THE HEADLINE, so this line stopped being a
            restatement of it and became the thing the headline does not say:
            why three operations on numbers are enough to move a shape at all.
            Nothing about the triangle changes. Its points are handed new
            coordinates and the picture is drawn again, which is the whole of
            what moving means on a screen. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>
          Nothing about the triangle itself ever changes. Its points are handed new coordinates,
          the picture is drawn again, and that is the entire illusion of something moving.
        </div>
        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
          {[
            {col:pal.warm,n:"translate",op:"add"},
            {col:pal.sage,n:"scale",op:"multiply"},
            {col:"#7050d0",n:"rotate",op:"sin and cos"},
          ].map(({col,n,op})=>(
            <span key={n} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:TXT(col, dark),background:dark?`${col}1c`:`${col}12`,
              border:`1px solid ${col}77`,borderRadius:16,padding:"0.25rem 0.7rem"}}>
              {n} ({op})
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,marginTop:"0.5rem",lineHeight:1.6}}>
          The grey triangle is always the original, so every change stays visible.
        </div>
      </div>
    </motion.div>

    {/* Main playground card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${cur.col}55`,
        boxShadow:dark?`0 8px 40px ${cur.col}22`:`0 8px 32px ${cur.col}14`,
        transition:"border-color 0.35s,box-shadow 0.35s"}}>

      {/* Three toggle buttons at top */}
      <div style={{display:"flex",gap:0}}>
        {Object.entries(transforms).map(([key,{col,label}])=>(
          <motion.button key={key}
            onClick={()=>pickMode(key)}
            whileTap={{scale:0.97}}
            style={{flex:1,padding:"0.75rem 0.5rem",borderTop: "none", borderRight: "none", borderLeft: "none",cursor:"pointer",
              textAlign:"center",
              background:mode===key
                ?dark?"rgba(0,0,0,0.35)":"rgba(0,0,0,0.08)"
                :dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
              borderBottom:mode===key?`3px solid ${col}`:"3px solid transparent",
              transition:"all 0.2s"}}>
            {/* A third of a phone is 80px of tab, and "Translate" at a
                fixed 1.2rem is 90. The size follows the tab. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(0.95rem, 4.1vw, 1.2rem)",
              color:TXT(mode===key?col:pal.ink2, dark),
              fontWeight:mode===key?800:600,
              transition:"color 0.2s"}}>{label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:mode===key?TXT(col, dark):TXT(pal.ink2, dark),marginTop:"0.12rem"}}>
              {seenModes.has(key)&&mode!==key?"✓ ":""}{key==="translate"?"add":key==="scale"?"multiply":"sin/cos"}
            </div>
          </motion.button>
        ))}
      </div>

      {/* Formula bar */}
      <motion.div key={mode}
        initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
        transition={{duration:0.2}}
        style={{padding:"0.55rem 1.2rem",
          background:dark?`${cur.col}18`:`${cur.col}0c`,
          borderBottom:`1px solid ${cur.col}33`,
          display:"flex",alignItems:"center",gap:"1rem",
          justifyContent:"space-between"}}>
        {/* The transformation rule is the object of the slide, and it now
            has the whole bar. The cell that used to sit beside it printed
            "Preserves: shape, size, angles, distances" right-ragged over
            four lines in 120px, and said word for word what the preserves
            table two cards below says in one clean row. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem, 4.8vw, 1.45rem)",
          whiteSpace:"nowrap",
          color:TXT(cur.col, dark),fontWeight:800,letterSpacing:"-0.01em"}}>{cur.tag}</div>
      </motion.div>

      {/* SVG */}
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* The strip under the frame lists the three corners before and
            after, and the header carries the rule. The picture's own job is
            to show the two triangles in the same grid at once, which is the
            only way "the shape slides" and "the shape grows" and "the shape
            turns" read as three different things rather than three
            sentences. So the label gives both outlines and where each sits. */}
        <svg ref={figRef} role="img" aria-label={`A numbered grid holding two triangles at once. The original is drawn faint, with corners at ${orig.map(([x,y])=>`${say(x,0)}, ${say(y,0)}`).join("; ")}. The transformed one is drawn solid, with corners at ${tfmd.map(([x,y])=>`${say(x,0)}, ${say(y,0)}`).join("; ")}, and arrows run from each old corner to its new one.`}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Grid */}
          {Array.from({length:9},(_,i)=>[
            <line key={`h${i}`} x1={10} y1={svgY(i-1)} x2={W-10} y2={svgY(i-1)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`v${i}`} x1={svgX(i-2)} y1={10} x2={svgX(i-2)} y2={H-10}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
          ])}
          <line x1={10} y1={oy} x2={W-10} y2={oy}
            stroke={dark?"#6a5a38":"#c8b090"} strokeWidth={2}/>
          <line x1={ox} y1={10} x2={ox} y2={H-10}
            stroke={dark?"#6a5a38":"#c8b090"} strokeWidth={2}/>
          {/* The x axis is numbered from −2, not −1: the rotate tab lands a
              vertex on (−2, 0) and that coordinate needs a tick under it. */}
          {[-2,-1,1,2,3,4,5,6].map(v=>(
            <text key={v} x={svgX(v)} y={oy+16} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#76694e"} textAnchor="middle">{v<0?`−${-v}`:v}</text>
          ))}
          {[1,2,3,4].map(v=>(
            <text key={v} x={ox-8} y={svgY(v)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#76694e"} textAnchor="end">{v}</text>
          ))}

          {/* Original, always visible as ghost */}
          <polygon points={polyPts(orig)}
            fill="none"
            stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.15)"}
            strokeWidth={2} strokeDasharray="5,4"/>
          {/* The ghost's name sat at (1, -0.4), which is the row the x axis
              numbers occupy: 80% of the "1" was inside it. The dashed outline
              is what identifies the ghost, so the name can sit in the corner
              and still be read against it. */}
          <text x={8} y={H-8} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
            fill={axisLabel(dark)} textAnchor="start">
            original
          </text>

          {/* Translate: arrow showing displacement */}
          {mode==="translate"&&<>
            <defs>
              <marker id={arwId} markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                <path d="M0,0 L0,6 L8,3 z" fill={pal.warm} opacity={0.65}/>
              </marker>
            </defs>
            {/* Ends where the label says it ends: the grid is one line per
                unit, so (1.5,0.6) to (3.2,1.4) is (+1.7,+0.8) under a
                caption reading (+2,+1). */}
            <line x1={svgX(1.5)} y1={svgY(0.6)} x2={svgX(3.5)} y2={svgY(1.6)}
              stroke={pal.warm} strokeWidth={1.5} strokeDasharray="4,3"
              markerEnd={`url(#${arwId})`} opacity={0.65}/>
            {/* At (2.2, 0.85) this label lay along the triangle's bottom
                edge and across the "(5,1)" vertex label. The middle of the
                triangle is the one part of this picture with nothing in
                it. */}
            {/* The triangle is 3 units wide and this caption is three and a
                half, so there is no line inside it that the hypotenuse does
                not cross, and (3.3, 1.42) put it on the arrowhead as well.
                It goes above the hypotenuse instead: at y=2.9 the slope has
                reached x=2.15, which leaves the whole band to its right
                empty. */}
            <text x={svgX(4.25)} y={svgY(2.9)} fontSize={figPx(12.2, figK, 17)} fontFamily="DM Mono"
              fill={TXT(pal.warm, dark)} fontWeight="bold" textAnchor="middle"
              stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">(+2,+1)</text>
          </>}

          {/* Scale: lines from origin showing expansion */}
          {mode==="scale"&&orig.slice(1).map(([x,y],i)=>(
            <line key={i} x1={ox} y1={oy} x2={svgX(x*2)} y2={svgY(y*2)}
              stroke={pal.sage} strokeWidth={1} strokeDasharray="3,4" opacity={0.35}/>
          ))}

          {/* Rotate: arc */}
          {mode==="rotate"&&<>
            <path d={`M ${svgX(3)},${oy} A ${sc*3},${sc*3} 0 0,0 ${ox},${svgY(3)}`}
              fill="none" stroke="#7050d0" strokeWidth={1.5} opacity={0.5}/>
            <text x={svgX(1.8)} y={svgY(1.5)} fontSize={figPx(12.2, figK, 17)} fontFamily="DM Mono"
              fill="#7050d0" fontWeight="bold"
              stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">90°</text>
          </>}

          {/* Transformed triangle, animated */}
          <motion.polygon
            key={mode}
            initial={{opacity:0}} animate={{opacity:1}}
            transition={{duration:0.35}}
            points={polyPts(tfmd)}
            fill={dark?`${cur.col}20`:`${cur.col}12`}
            stroke={cur.col} strokeWidth={3}/>

          {/* Vertex labels */}
          {/* A label leans AWAY from the middle of the triangle, which is
              where the empty paper is, and flips back whenever that would
              push it through an edge. Deciding the side by `x < 0.5` alone
              knows nothing about where the edges of the picture are: scale ×2
              sends B to (6, 0) and its label starts at x=290 in a 300-wide
              viewBox, running off the right edge, while rotate sends C to
              (−2, 0) and its label runs off the left. The minus sign is also
              the typographic one the rest of the module prints. */}
          {(()=>{
            const cX=tfmd.reduce((t,p)=>t+p[0],0)/tfmd.length
            const cY=tfmd.reduce((t,p)=>t+p[1],0)/tfmd.length
            const fmt=v=>String(Math.round(v*10)/10).replace("-","−")
            return tfmd.map(([x,y],i)=>{
              const px=svgX(x),py=svgY(y)
              const txt=`(${fmt(x)},${fmt(y)})`
              const wid=txt.length*10.2          // DM Mono at 17px
              let end=x<cX
              if(end&&px-12-wid<4)end=false
              if(!end&&px+10+wid>W-4)end=true
              // A vertex sitting ON the x axis drops past the tick numbers
              // rather than landing in the middle of them.
              const below=Math.abs(y)<0.2?30:16
              return <motion.text key={`${mode}${i}`}
                initial={{opacity:0}} animate={{opacity:1}}
                transition={{delay:0.25+i*0.07}}
                x={px+(end?-12:10)} y={py+(y<cY?below:-11)}
                fontSize={figPx(12.2, figK, 17)} fontFamily="DM Mono" fill={cur.col}
                textAnchor={end?"end":"start"} fontWeight="bold"
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                {txt}
              </motion.text>
            })
          })()}
        </svg>
      </div>

      {/* Explanation strip, two rows */}
      <div style={{borderTop:`1px solid ${cur.col}33`}}>
        {/* Row 1: annotation */}
        <motion.div key={`ann${mode}`} initial={{opacity:0,x:4}} animate={{opacity:1,x:0}}
          transition={{duration:0.2}}
          style={{padding:"0.7rem 1.2rem",
            background:dark?`${cur.col}0d`:`${cur.col}07`,
            borderBottom:`1px solid ${cur.col}22`,
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.7}}>
          {cur.annotation}
        </motion.div>

        {/* Row 2: vertex detail */}
        <motion.div key={`det${mode}`} initial={{opacity:0}} animate={{opacity:1}}
          transition={{duration:0.25,delay:0.1}}
          style={{padding:"0.6rem 1.2rem",
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.03)",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:TXT(cur.col, dark),fontWeight:700,lineHeight:1.6}}>
          {cur.detail}
        </motion.div>
      </div>
    </motion.div>

    {/* What each preserves, typographic table */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        fontWeight:800,marginBottom:"0.6rem"}}>What each operation preserves</div>
      <div style={{display:"flex",flexDirection:"column",gap:0}}>
        {[
          {col:pal.warm,name:"Translate",keep:"shape · size · angles · distances",changes:"position"},
          {col:pal.sage,name:"Scale",keep:"shape · angles",changes:"distances (×factor) · area (×factor²)"},
          {col:"#7050d0",name:"Rotate ↺",keep:"shape · size · angles · distances · handedness",changes:"which way it faces"},
        ].map(({col,name,keep,changes},i)=>(
          <div key={name} style={{display:"flex",flexWrap:"wrap",
            gap:"0.25rem 0.9rem",alignItems:"baseline",padding:"0.65rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* 80px 1fr 1fr left the two text cells about a hundred pixels
                each on a phone, where "distances (×factor) · area (×factor²)"
                collided with the tick beside it. The name is the row's own
                line now and the two cells sit under it, side by side only
                when there is room for both. */}
            <div style={{flex:"0 0 100%",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.1rem"}}>{name}</div>
            <div style={{flex:"1 1 200px",minWidth:0,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.5}}>
              <span style={{color:pal.sageT,fontWeight:700}}>✓ </span>{keep}
            </div>
            <div style={{flex:"1 1 200px",minWidth:0,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,lineHeight:1.5}}>
              <span style={{color:TXT("#c03050", dark),fontWeight:700}}>↻ </span>{changes}
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* `trap`: all four options are built from the same two digits, so the
        only thing separating them is order and sign. Pi names what makes the
        four options hard to tell apart, which is the half of the job nothing
        else on the card does; the hint already says to go by the
        quadrant. */}
    <MCQ dark={dark} topic="A quarter turn in coordinates" accent={pal.sand} flavour="trap"
      coachTip="Draw the point, then turn the page a quarter turn anticlockwise and look at where it has gone. That settles it faster than any rule."
      q={<>Rotate the point <b style={{color:pal.sandT,fontWeight:800}}>(3, 4)</b> by{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>90° anticlockwise</b> about the origin.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          Where does it land?
        </span></>}
      /* Four bare coordinate pairs, which is what the tip above describes: Pi
         says every option is built from the same two digits so nothing can be
         recognised on sight, and a correct option arriving with the rule and
         both substitutions attached contradicts that outright. The rule and
         the substitution are the first line of the ExSteps. */
      options={[
        "(−4, 3)",
        "(4, 3)",
        "(−3, 4)",
        "(4, −3)",
      ]}
      wrongNotes={[
        null,
        "The two coordinates swapped and neither one changed sign. A quarter turn anticlockwise sends (x, y) to (−y, x), so the swap is right and one minus sign is missing.",
        "The minus landed on x and the coordinates never swapped. Turn the page a quarter turn anticlockwise and watch a point that sits far along x: it ends up far up y.",
        "That is the quarter turn the other way round. Anticlockwise is the direction angles are measured in, from the positive x-axis up towards the positive y-axis.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="(x, y) → (−y, x)"
          caption={<>What the general rotation collapses to at exactly 90°, where cos = 0 and sin = 1 wipe out half the terms.</>}/>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Feed (3, 4) straight in and it becomes <strong>(−4, 3)</strong>.</>,
          <>The picture agrees: a point in the upper right can only finish in the <strong>upper left</strong> after a quarter turn anticlockwise.</>,
        ]}/>
      </>}
      takeaway={<>Any quarter turn swaps the coordinates and negates exactly one of them. Which one gets the minus is settled by asking which quadrant the point must end up in.</>}
      hint="Sketch where (3, 4) sits, then sweep it a quarter turn anticlockwise with your finger. Ask which quadrant it lands in, and what that forces the sign of each coordinate to be."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("(4, −3) is the same quarter turn run clockwise. (−3, 4) never swaps the coordinates at all, so it is a reflection wearing a rotation’s clothes.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        (−4,3). Every frame on your screen is these three operations, billions of times per second.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="translate: +offset · scale: ×factor · rotate: (xcosθ−ysinθ, xsinθ+ycosθ)"/>
      <Next dark={dark} onClick={next} label="Where Descartes’s idea is running →"/>
    </motion.div>}
  </>
}

// Each of the four application cards below is a claim line on a rail plus an
// ExSteps chain of two, which is the vocabulary the rest of the module argues
// in. Four to six lines of even prose split only by a <br/><br/> give the
// claim and its consequences exactly the same weight and leave a skimmer
// nothing. This is the rail; the chains are built at the call site.
function AppClaim({dark,col,children}){
  const pal=P(dark)
  return <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
    color:pal.ink,lineHeight:1.34,letterSpacing:"-0.012em",marginBottom:"0.8rem",
    borderLeft:`4px solid ${col}`,paddingLeft:"0.8rem"}}>{children}</div>
}

function AG_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const apps=[
    {icon:"🛰️",col:"#2060c0",label:"GPS Navigation",
     formula:"|d₁ − d₂| = k",
     title:"Finding position from time differences",
     body:<>
       <AppClaim dark={dark} col="#2060c0">
         One timing measurement never tells you <em>where</em> you are.
         It tells you which <strong style={{color:TXT("#2060c0", dark)}}>curve</strong> you are on.
       </AppClaim>
       <ExSteps dark={dark} accent="#2060c0" steps={[
         <>Two satellites send the same tick; it reaches you at two different
           moments. That gap is not really about time, it is a{" "}
           <strong>difference of distances</strong> to two fixed points.</>,
         <>Hold that difference constant and you have drawn a{" "}
           <strong style={{color:TXT("#2060c0", dark)}}>hyperbola</strong> with the satellites as
           foci. So a fix is never one measurement done better; it is more curves,
           crossed.</>,
       ]}/>
     </>},
    {icon:"🏛️",col:pal.warm,label:"Architecture",
     formula:"parabola y = ax²",
     title:"Arches, cables, and load distribution",
     body:<>
       <AppClaim dark={dark} col={pal.warm}>
         The same steel cable takes a different shape depending on{" "}
         <em>what</em> is hanging from it.
       </AppClaim>
       <ExSteps dark={dark} accent={pal.warm} steps={[
         <>Give it nothing but its own weight and the load is spread evenly along
           the <strong>curve</strong>. What balances is a <em>catenary</em>, built
           from cosh, near enough to a parabola to fool the eye, and not one.</>,
         <>Hang a bridge deck from it and the weight spreads evenly along the{" "}
           <strong style={{color:pal.warmT}}>horizontal</strong> instead. That one
           change makes the answer <strong style={{color:pal.warmT}}>y = ax²</strong>{" "}
           exactly, as long as the deck far outweighs the cable. So the Golden Gate’s cables are
           parabolas to any accuracy you can build to, and one number, a, sets every hanger’s
           length.</>,
       ]}/>
     </>},
    {icon:"🔭",col:pal.sage,label:"Optics & Telescopes",
     formula:"parabolic mirror: y = x²/4f",
     title:"All rays through one point",
     body:<>
       <AppClaim dark={dark} col={pal.sage}>
         Nobody chose where the focus goes. The{" "}
         <strong style={{color:pal.sageT}}>equal-distance</strong> definition forces it.
       </AppClaim>
       <ExSteps dark={dark} accent={pal.sage} steps={[
         <>Every point of the curve is as far from the focus as from the directrix.
           So two parallel rays off a distant star, striking the mirror at different
           points, cover the <strong>same total distance</strong> down to the focus.</>,
         <>{/* The idea it came from, not how many slides ago it came. */}
           Equal distance means they arrive in step and reinforce: one point of light
           instead of a blur. The f in <strong style={{color:pal.sageT}}>y = x²/4f</strong>{" "}
           is that focal distance, the same p that p = 1/(4a) gives back from the equation,
           and 2.4 metres of this curve is Hubble’s primary mirror.</>,
       ]}/>
     </>},
    {icon:"🎮",col:"#7050d0",label:"Computer Graphics",
     formula:"R·v and n·l",
     title:"Every pixel on screen",
     body:<>
       <AppClaim dark={dark} col="#7050d0">
         A GPU has no idea what a dragon looks like. It multiplies{" "}
         <strong style={{color:TXT("#7050d0", dark)}}>coordinates</strong>, very fast.
       </AppClaim>
       <ExSteps dark={dark} accent="#7050d0" steps={[
         <>Move, turn and scale are the three operations from the slide before this one, and
           a renderer writes each of them as a <strong>matrix</strong>: the grid of numbers
           that says where every coordinate goes.</>,
         <>That is the one new word here, and the reason it is worth having is that matrices{" "}
           <strong>compose</strong>, so a whole chain of moves collapses into a single grid
           before one corner of the model is touched. Each corner then costs one multiply.</>,
         <>Shading costs a <strong style={{color:TXT("#7050d0", dark)}}>dot product</strong>,
           straight off the vectors slide. Call n the arrow pointing straight out of the
           surface and l the arrow pointing at the light.</>,
         <>With both set to length 1, n · l is the cosine of the angle between them, so “how lit
           is this face” is a multiply-and-add. Hundreds of millions of triangles a frame, and
           the mathematics never outgrows those two.</>,
       ]}/>
     </>},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"No new maths on this one. Just where every bit of it actually lands." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Applications</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Descartes’s one idea is still running the world.
        </div>
        {/* The four examples are the four cards underneath, so they are chips
            in the colours those cards wear, and the sentence that survives
            says what the reader is about to do. Four flat lines at one
            weight, with the second spent re-dating a fact S0 and S1 have both
            already given, say less. */}
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.55rem"}}>
          {[
            {col:"#2060c0",n:"a GPS fix"},
            {col:pal.warm,n:"a bridge cable"},
            {col:pal.sage,n:"a telescope mirror"},
            {col:"#7050d0",n:"a rendered pixel"},
          ].map(({col,n})=>(
            <span key={n} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:TXT(col, dark),background:dark?`${col}1c`:`${col}12`,
              border:`1px solid ${col}77`,borderRadius:16,padding:"0.25rem 0.7rem"}}>{n}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>
          {/* "Not one of them reaches for a formula you have not already met.
              Not one." was false, and the fourth card broke it on the same
              screen: matrices, matrix composition and a surface normal are
              none of them in this chapter, and matrices are in no chapter at
              all. A promise the slide itself breaks is worse than no promise,
              so the claim now says what is true and the fourth card names its
              one new word where it uses it. */}
          Four fields. Three of them reach for nothing you have not already met on this
          module, and the fourth adds exactly one word, named where it is used.
        </div>
      </div>
    </motion.div>

    {picked.size===0&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,3,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>▼</motion.span>
          Open a field
        </span>
      </div>
    )}

    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {apps.map(({icon,col,label,formula,title,body},i)=>(
        <motion.div key={label} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${picked.has(i)?col:`${col}50`}`,
            boxShadow:picked.has(i)?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          {/* `background` is declared once in this object: a duplicate means
              the flat "none" never applies. */}
          <button onClick={()=>togglePicked(i)}
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked.has(i)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",transition:"background 0.2s"}}>
            <div style={{width:44,height:44,borderRadius:"50%",
              background:dark?`${col}25`:`${col}15`,border:`2px solid ${col}55`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1.4rem",flexShrink:0}}>{icon}</div>
            <div style={{flex:"1 1 10rem",minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(col, dark),fontWeight:800,
                textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.18rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:TXT(picked.has(i)?col:pal.ink, dark),fontWeight:700,transition:"color 0.2s"}}>{title}</div>
            </div>
            {/* The formula held at flexShrink:0 with a 130px cap ran past the
                edge of a card that clips, so on a phone each of these four
                was readable only up to about half of it. The row wraps now
                and the formula takes the next line whole. */}
            <div style={{textAlign:"right",flex:"1 1 auto",minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(col, dark),fontWeight:700,marginBottom:"0.2rem",overflowWrap:"anywhere"}}>{formula}</div>
              <motion.span animate={{rotate:picked.has(i)?180:0}} transition={{duration:0.25}}
                style={{color:TXT(col, dark),display:"inline-block",fontSize:"0.93rem"}}>▼</motion.span>
            </div>
          </button>
          <AnimatePresence>
            {picked.has(i)&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0.8rem 1.2rem 1rem",borderTop:`1px solid ${col}33`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>{body}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        border:`1.5px solid ${pal.warm}55`,
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
      Two numbers per point was the whole of it on slide one. That is what is steering the satellites
      up there, holding the arch up, and drawing the screen you are reading this on.
      <strong style={{color:pal.warmT}}> That’s what Descartes set in motion.</strong>
    </motion.div>

    {/* `last`: the final question of the Learn track. It used to ask which
        curve the measurement puts you on, with the GPS card above it headed
        |d₁ − d₂| = k and Pi’s tip pointing at the one curve built from a
        subtraction, so the answer could be read without the question. Turning
        the time gap into a gap in distance is the step that card does not
        take, so that is what is asked, and the hyperbola stays in the
        explanation, where it pays off instead of giving itself away. */}
    <MCQ dark={dark} topic="From a time gap to a distance gap" accent={pal.warm} flavour="last"
      coachTip="A speed multiplied by a time is a distance, and that holds when the time is a gap between two arrivals. What is left to get wrong is the power of ten."
      q={<>Two satellites reach you <b style={{color:pal.warmT,fontWeight:800}}>0.00001 s</b> apart, and the
        signal travels at <b className="kaus-nowrap" style={{color:pal.sageT,fontWeight:800}}>3×10⁸ m/s</b>.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          How big is the <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>gap</b> between your
          two distances to them?
        </span></>}
      options={[
        "3000 m",
        "300 m",
        "30 000 m",
        "3×10¹³ m",
      ]}
      wrongNotes={[
        null,
        "A power of ten went missing. 0.00001 is 10⁻⁵, so the exponents come to 8 − 5 = 3, and 3×10³ is 3000.",
        "A power of ten too many. Count the places after the decimal point in 0.00001: five of them, so it is 10⁻⁵ and not 10⁻⁴.",
        "The two exponents were added as though both were positive. The time is ten to the MINUS five, so 8 and −5 come to 3.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="0.00001 s × 3×10⁸ m/s = 3000 m"
          caption={<>The time gap, turned into the only thing it can honestly become: a gap in distance.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="What that number is, and is not">
          <ExBeats dark={dark} accent={pal.warm} beats={[
            {k:"Not a range, a difference", read:<>Not either satellite’s range, but the{" "}
              <strong>difference</strong> between the two.</>},
            {k:"And that names a curve", read:<>A constant difference of distances to two fixed
              points is precisely a <strong>hyperbola</strong>, so the measurement hands you that
              whole curve at once.</>},
            {k:"One branch, free", read:<>You know which of the two signals arrived first, so the
              difference is signed, and a signed difference picks out{" "}
              <strong>one branch</strong> rather than the pair.</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>A timing measurement never gives you a position, it gives you a curve. Position is what you get where several of those curves intersect, which is why a fix needs more than one satellite pair.</>}
      hint="Each distance is a speed times a time, so the gap between the distances is that speed times the gap between the times. Write 0.00001 s as a power of ten before multiplying."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Multiply, do not divide: 3×10⁸ m/s divided by 10⁻⁵ s comes out at 3×10¹³ m, two hundred times the distance to the Sun. Then count the decimal places, because 0.00001 is 10⁻⁵, not 10⁻⁴ or 10⁻⁶.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        3000 m of difference, and that one number names a whole hyperbola: the conic the Greeks
        studied for pure beauty now navigates the world.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="GPS=hyperbolas · bridges=parabolas · telescopes=parabolas · graphics=matrices"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}55`}} whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warmF},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}44`,letterSpacing:"0.01em"}}>
        Go to Practice →
      </motion.button>
    </motion.div>}
  </>
}

// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that
// runs is PracticeSession; a second question bank, scoring and set of coach
// lines here would drift away from it with nobody able to see the drift.

function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.warm,content:({next,dark})=><AG_S0 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><AG_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><AG_S2 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><AG_S3 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><AG_S3B next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><AG_S4 next={next} dark={dark}/>},
  {accent:"#d04808",content:({next,dark})=><AG_S5 next={next} dark={dark}/>},
  {accent:"#d04808",content:({next,dark})=><AG_S5B next={next} dark={dark}/>},
  {accent:"#2060c0",content:({next,dark})=><AG_S6 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><AG_S7 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark,onGoToPractice})=><AG_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function AnalyticGeom2DModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by a panel that knows exactly which slide dismantles a
  // belief. Module skips its own Learn/Practice intro for such a visit, so
  // this component must not open its own landing page offering the same two
  // choices again: being sent somewhere and then asked where to go is not a
  // deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))

  // ── Entering Learn has to put the page back at the top ──────────────────
  // Swapping the view does not touch the scroll position, and the landing
  // page is long enough to scroll: the written intro, the two cards and
  // their descriptions. A reader who had scrolled down to read the Learn
  // card and then pressed it landed partway into the first slide, with the
  // start of it above the fold and no sign that anything had been missed.
  //
  // Keyed on `view` rather than bolted onto the button, because the three
  // call sites across the modules are written three different ways and a
  // fix attached to one shape silently misses the others. The 80ms delay
  // lets the new view mount and lay out first, so the scroll lands against
  // the real document height rather than the old one.
  useEffect(() => {
    if (view !== "learn") return
    const t = setTimeout(() => {
      try { window.scrollTo({ top: 0, behavior: "instant" }) }
      catch { window.scrollTo(0, 0) }
      try { document.documentElement.scrollTo({ top: 0, behavior: "instant" }) } catch {}
      try { document.body.scrollTo({ top: 0, behavior: "instant" }) } catch {}
    }, 80)
    return () => clearTimeout(t)
  }, [view])

  // Any change of view is a new page for the reader, and a new page
  // starts at the top of itself. Landing to slides, slides to practice
  // and back again all change the page without changing the slide, so
  // nothing else in the app was resetting the scroll for them.
  useEffect(()=>{ scrollPageToTop() },[view])
  const[slide,setSlide]=useState(startSlide||0)
  // A `key={slide}` on the visible slide inside AnimatePresence makes React
  // unmount its whole subtree on every navigation and rebuild a fresh one,
  // with fresh useState everywhere, on the way back, so Previous brings the
  // slide back as if it had never been seen. `visited` remembers every slide
  // index reached this session and the render keeps each one mounted from
  // then on, hidden with CSS `display`, so answered questions, drag positions
  // and revealed hints sit there untouched. A slide never reached is still
  // not mounted at all, so nothing narrates ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // The current slide is tracked here rather than only in goNext. Extending
  // `visited` from goNext alone leaves every other way of arriving at a
  // slide, Previous or resuming a saved session at an index nobody walked to
  // in this session, moving `slide` to an index the render guard below still
  // counts as unvisited, and the page comes back empty with only the header
  // on it. Tracking it here covers every route in, including ones added
  // later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > slides.length-1) setSlide(Math.max(0, slides.length-1)) },
    [slide, slides.length])
  // The mount greeting and the two scroll-then-speak delays below keep their
  // handles, so navigating away inside them cannot fire coachSay and a scroll
  // into a tree that no longer exists.
  const later=useTimers()
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  // TWO VOICES FOR ONE SLIDE, AND ONLY ONE OF THEM WAS WRITTEN FOR IT.
  // This chapter carried a second set of per-slide mottos, fired into the
  // same overlay eighty milliseconds after every Next, while each slide's
  // own SlideIntro beat was already opening with a line written for that
  // slide. Two sentences about one screen, in two different voices: the
  // mottos were the older ones ("secretly parametric all along" beside the
  // intro's "parametric equations the whole time, just wearing a different
  // coat"), and on polar coordinates the two were the same sentence twice.
  // Nineteen of the twenty-two chapters never had the second channel. Gone,
  // and the beat the slide wrote for itself is the one that speaks.
  useEffect(()=>{piSilence();stopSpeaking()},[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    scrollPageToTop()
    later(()=>{
    },80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
        <span style={{color:pal.ink}}>y=</span><span style={{color:pal.warmT}}>m</span><span style={{color:pal.ink}}>x+</span><span style={{color:pal.sageT}}>b</span>
      </div>
      {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
      <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.line x1="10" y1="72" x2="140" y2="14" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.1,ease:"easeInOut",delay:0.25}}/>
        <circle cx="75" cy="43" r="4.5" fill={pal.sage}/>
      </svg>
    </div>

    <ChapterTitle dark={darkMode} pal={pal}
      title={<>Where algebra and geometry became one.</>}
      blurb={<>In 1637 Descartes wanted one thing: every shape written as an equation, every equation drawn as a shape. What came out of it was the coordinate plane, and with it <strong style={{color:pal.warmT}}>the whole physical world turned into something you calculate rather than something you draw</strong>.</>}/>


<ChapterDoors n={9} dark={darkMode} pal={pal}
      /* The chapter cuts the cone first and then reads two of the slices up
         close, so the door lists them that way round. */
      learnDesc={"Descartes’s bargain and what it buys: coordinates, lines, the four conics and two of them up close, vectors, transformations, and where all of it turns up."}
      practiceDesc={"A score at the end, and an explanation after every single answer."}
      onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

    </motion.div>
  
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
            before that a hairline doing nothing. Simone: "non mi piace
            proprio la linea colorata che hai messo a sinistra di 4 / 10 per
            far vedere a che punto siamo, non ha senso, lo si sa gia' con
            solo il numero, levala". The counter says it, so the bar was the
            same fact drawn twice. What is left is the space that pushes the
            counter to the right-hand end of the row. */}
        <div style={{flex:1,minWidth:0}}/>
        <div style={{display:"flex",alignItems:"baseline",gap:"0.25rem",flexShrink:0,
          fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.2rem",fontWeight:800,color:pal.warmT,
            letterSpacing:"-0.01em"}}>{slide+1}</span>
          <span style={{fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>/ {slides.length}</span>
        </div></div><div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>{slides.map((sl,i)=>{
    if(!visited.has(i) && i!==slide) return null
    return <div key={i} style={{display:i===slide?"block":"none"}}>
      <motion.div initial={{opacity:0,y:24,scale:0.98}} animate={{opacity:1,y:0,scale:1}}
        transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
        className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,borderTop:`3px solid ${sl.accent}`,
          borderRadius:16,padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
          boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
        <SlideScope id={"m9s"+i}>{sl.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
        <SlideAside n={9} i={i} dark={darkMode} />
      </motion.div>
    </div>
  })}</div></div>
}
