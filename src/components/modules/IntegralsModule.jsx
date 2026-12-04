import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import Path from "../SlidePath"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"
import { litText, figHalo, whiteOn, mutedText } from "../textSafe"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { Seam, useFigK, figPx } from "../slideKit"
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

// ── playSound shim ─────────────────────────────────────────────────────────────
// A single AudioContext is created on first use and reused. Building a new
// one per call leaves them open, and browsers cap the live contexts per
// document (WebKit at four to six), so past the cap the constructor throws,
// the bare catch swallows it, and every sound in the module goes silent for
// the rest of the session with nothing in the console.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── Deferred UI steps ────────────────────────────────────────────────────────
// `later` is setTimeout with the handle kept and cleared on unmount. A bare
// setTimeout that schedules a setState goes on firing into a dead tree when
// the component unmounts inside the delay, which the whole module does on
// navigation, and it holds its closure alive. Same shape as in
// SystemsModule.jsx.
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

// ── Coach Pi reaction pools + anti-repeat picker ────────────────────────────
// Pi's reaction lives INSIDE the question's own feedback box, the one spot
// on screen guaranteed visible the instant an answer lands, rather than
// depending on the peripheral CoachOverlay avatar. Same shape as
// QuadraticModule.jsx's CORRECT_LINES/MCQ_WRONG_LINES/randomVariant, which is
// generic enough for any module.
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
// One short sentence each: no throat-clearing, no restating what is already
// on screen.
const CORRECT_LINES = [
  "That is it: area and accumulation turn out to be one idea, which nobody saw coming for a very long time.",
  "You spotted the pattern instead of grinding through the algebra.",
  "That is the instinct the fundamental theorem runs on, and it is a genuinely strange theorem.",
  "Yes. Infinitely many nothings added up to a perfectly finite something.",
  "You read the integral rather than its symbols.",
  "Accumulation is clicking, and once it does it does not stop being useful.",
  "Same question, different costume, and you saw straight through it.",
  "Right. You asked what is being added up before you asked how much it comes to.",
  "Correct, and every question in this chapter is the same one underneath: a total built out of a rate.",
  "Yes. The slices were a story about the answer rather than the answer, and you went for the answer.",
  "That one. An integral is a total, and you kept hold of what it is a total of.",
  "Got it. The bookkeeping is where this chapter goes wrong, and yours held.",
]
// The same, in Italian.
const CORRECT_LINES_IT = [
  markItalian("È così: area e accumulo si rivelano un'idea sola, cosa che nessuno ha visto arrivare per moltissimo tempo."),
  markItalian("Hai riconosciuto lo schema invece di macinare l'algebra."),
  markItalian("È l'istinto su cui gira il teorema fondamentale, ed è un teorema davvero strano."),
  markItalian("Sì. Infiniti niente sommati insieme hanno dato un qualcosa perfettamente finito."),
  markItalian("Hai letto l'integrale invece dei suoi simboli."),
  markItalian("L'accumulo sta facendo clic, e una volta che succede non smette più di essere utile."),
  markItalian("Stessa domanda, travestita in modo diverso, e l'hai riconosciuta."),
  markItalian("Giusto. Hai chiesto che cosa si sta sommando prima di chiedere quanto fa."),
  markItalian("Corretto, e ogni domanda di questo capitolo è la stessa sotto sotto: un totale costruito con un tasso."),
  markItalian("Sì. Le fettine erano una storia sulla risposta, non la risposta, e tu sei andato dritto alla risposta."),
  markItalian("Quella. Un integrale è un totale, e tu non hai perso di vista di che cosa è il totale."),
  markItalian("Esatto. È nella contabilità che questo capitolo va storto, e la tua ha retto."),
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const WRONG_LINES = [
  "No. An integral totals something up, so ask what one slice of it is worth before you ask about the whole.",
  "Not it. Read the line above the options again and say exactly what it is asking for.",
  "No. Somewhere a piece is being asked to do a job that belongs to another piece. Under an integral sign they all look alike.",
  "Not that one. Go back to the last thing the slide showed you and check your answer against it.",
  "No. Did the constant of integration survive, and should it have. That constant is the difference between a family and a function.",
  "Close. Check your answer against the quantity it is meant to be a total of.",
  "Not it. Which is the variable being integrated, and which is only along for the ride.",
  "No. A definite integral hands back a number and an indefinite one hands back a function. Which was asked for.",
  "Not that. Check the limits. Swapping them flips the sign and changes nothing else, which is a strange and useful fact.",
  "No. Say what the area is between, and what it is under, before you pick.",
]
// The same, in Italian.
const WRONG_LINES_IT = [
  markItalian("No. Un integrale fa il totale di qualcosa, quindi chiediti quanto vale una fettina prima di chiederti del tutto."),
  markItalian("Non è questa. Rileggi la riga sopra le opzioni e di' esattamente che cosa chiede."),
  markItalian("No. Da qualche parte a un pezzo si chiede di fare la parte di un altro. Sotto il segno di integrale sembrano tutti uguali."),
  markItalian("Non quella. Torna all'ultima cosa che ti ha mostrato la slide e confronta con lei la tua risposta."),
  markItalian("No. La costante di integrazione è sopravvissuta, e doveva farlo? Quella costante è la differenza tra una famiglia e una funzione."),
  markItalian("Quasi. Confronta la tua risposta con la grandezza di cui dovrebbe essere il totale."),
  markItalian("Non è questa. Qual è la variabile di integrazione, e quale sta solo facendo il viaggio?"),
  markItalian("No. Un integrale definito restituisce un numero e uno indefinito una funzione. Che cosa ti è stato chiesto?"),
  markItalian("Non quella. Controlla gli estremi. Scambiarli cambia il segno e nient'altro, il che è un fatto strano e utile."),
  markItalian("No. Di' tra che cosa sta l'area, e sotto che cosa sta, prima di scegliere."),
]

// There is no pool of generic question teases. A line that fits every
// question in the module is about none of them, so Pi either has a `bridge`
// written for THAT question or says nothing at all. See CHALLENGE_FLAVOURS
// and CoachBridge below.

// ── Axes ─────────────────────────────────────────────────────────────────────
// These plots carry a numbered frame rather than two bare hairlines through
// the origin, so a curve can be READ: where it cuts, how deep the vertex
// sits, what a constant lift means in units. The frame must not compete with
// the curve, so, deliberately:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye still
//     reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: a step is picked so ticks land no
//     closer than about 26px apart, which is why one axis can label 5 and 10
//     while another labels every 2. A plot that labels every unit is a ruler,
//     not a graph.
//   - nothing is drawn outside the box, and the origin gets a single 0
//
// `sx` and `sy` are pixels per unit and are deliberately separate: most of
// these plots squash y so a tall curve still fits, and ticks that ignored
// that would be lies.
function niceStep(pxPerUnit, minPx = 26) {
  const raw = minPx / Math.max(pxPerUnit, 0.0001)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const m of [1, 2, 2.5, 5, 10]) if (pow * m >= raw) return pow * m
  return pow * 10
}
// One `minPx` for both axes assumes the two axes label numbers of the same
// width, and they do not: on the +C plot the x pitch lands at 26px while its
// labels read −2.5, four monospace characters wide, and consecutive numbers
// touch. `minPxX` widens the horizontal pitch alone; left unset it is
// `minPx`, so every other call site is unaffected.
// `part`: an SVG has no z-index, so a figure that draws its axes first and
// its curves second ends with the curve painted over the numbers. Splitting
// the component lets a caller lay the rules and ticks down early, where they
// belong, and come back for the numbers once the drawing is finished. `bg`
// is the panel colour the numbers are outlined in, so a line crossing one
// passes behind it rather than through it.
// 12.2 rather than 11.5. The number is in VIEWBOX units and these plots are
// drawn in a box a little wider than the card they land in, so 11.5 arrived
// on the page at 11.2px, just under the floor this project holds figure type
// to. Measured across the chapters, the scale sits near 0.97, so 12.2 lands
// at about 11.8.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, minPxX, fontSize = 12.2, part = "all", bg }) {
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
  const stepX = niceStep(sx, minPxX || minPx), stepY = niceStep(sy, minPx)
  const xs = [], ys = []
  for (let v = stepX; ox + v * sx < W - 10; v += stepX) xs.push(v)
  for (let v = stepX; ox - v * sx > 10; v += stepX) xs.push(-v)
  for (let v = stepY; oy - v * sy > 10; v += stepY) ys.push(v)
  for (let v = stepY; oy + v * sy < H - 10; v += stepY) ys.push(-v)
  const showX = oy > 6 && oy < H - 6, showY = ox > 6 && ox < W - 6
  // A number needs room to sit in, and on a plot whose origin hugs an edge
  // there is none: the y labels are right-aligned, so an origin 10px from the
  // left clips their leading digit, and an x axis close to the floor pushes
  // its labels out of the viewBox. `leftOk` and `belowOk` move them to the
  // roomy side of the axis instead of dropping them or faking the origin,
  // which would print lies.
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

// An instruction is a two or three word imperative on a pill, with a looping
// motion cue so the affordance is visual rather than written. One component,
// used on every slide.
function DoPill({ dark, color, cue="↔", children, center=true }) {
  const pal = P(dark)
  const col = color || pal.warm
  return (
    <div style={{display:"flex",justifyContent:center?"center":"flex-start",marginBottom:"0.8rem"}}>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        // NO UPPERCASE. The transform turned "Drag past π" into
        // "DRAG PAST Π", a different symbol from the π on the axis directly
        // above it, and "Drag b" into "DRAG B" beside a readout reading
        // "b = 0.90". The eyebrow look survives on spacing and weight.
        letterSpacing:"0.1em",color:TXT(col, dark),
        background:dark?`${col}22`:`${col}12`,border:`1.5px solid ${col}`,
        borderRadius:20,padding:"0.42rem 1rem"}}>
        <motion.span animate={cue==="↕"?{y:[0,4,0]}:{x:[0,4,0]}}
          transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>{cue}</motion.span>
        {children}
      </div>
    </div>
  )
}

// The eyebrow above each slide heading carries a short colored tick before
// it and reads as a real section marker. Shared across every slide so the
// treatment cannot drift apart. `size`/`track` keep each slide's own
// baseline: this module runs two eyebrow scales, 0.84rem on the first two
// slides and the 1.07rem default from there on.
// gets the same +7% bump rather than being flattened to one size.
function SlideEyebrow({ children, dark, color, center, size="1.07rem", track="0.1em", gap="1.3rem" }) {
  const pal = P(dark)
  const col = color || pal.sand
  return (
    <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
      gap:"0.55rem",marginBottom:gap}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:size,fontWeight:800,
        letterSpacing:track,textTransform:"uppercase",color:TXT(col, dark)}}>
        {children}
      </div>
    </div>
  )
}

// ── Per-slide narration that never blocks ──────────────────────────────────
// Pi has one short line about the slide's topic and never speaks on mount: it
// waits for the first interaction (pointerdown/scroll), speaks once, then
// gets out of the way. It never gates the content below it. Same shape as
// QuadraticModule.jsx's SlideIntro.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so Previous keeps the answers. A listener armed on `window`
  // does not care which slide is on screen, so the click that advances is a
  // pointerdown for the slide being left as well: its intro opens while
  // hidden and speaks with priority, interrupting whatever is already
  // talking, and two guides then advance their beats against each other and
  // kill each other's lines, so the box appears, dies mid sentence and comes
  // back.
  //
  // An intro therefore has to know whether it is the one on screen. A slide
  // hidden with display:none has no offsetParent, while a slide merely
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

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:700,textAlign:"center",lineHeight:1.5}}>{label}</div>}

// The staging band the other modules use: full column width, says what is
// coming, and puts the join at the top of the screen when pressed.
function ContinueButton({ dark, onClick, label=tr("Keep going", "Continua"), color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.sageF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label || "Continue →"}</motion.button>}

// Custom drag-based replacement for a bare <input type="range">: a
// pointer-driven horizontal track with a big grabbable thumb and a prominent
// readout. No native range input anywhere. The caller still owns
// value/min/max/step/onChange, fired as {target:{value}} to match the native
// input shape, so nothing about what the control drives changes.
function PiSlider({value,min,max,step=1,onChange,color,dark,readout,ariaLabel,valueText}){
  // The readout above the track is already the value written for a
  // reader ("n = 24 rectangles", "b = 1.57"), so it is what a screen
  // reader should hear too unless a call site says otherwise.
  const spoken = valueText != null ? valueText : readout
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const pct=Math.max(0,Math.min(100,((value-min)/(max-min))*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"
  function valAt(clientX){
    const el=trackRef.current
    if(!el)return value
    const rect=el.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX - rect.left - 16) / Math.max(1, rect.width - 32)))
    const raw=min+t*(max-min)
    const stepped=Math.round(raw/step)*step
    return Math.min(max,Math.max(min,Number(stepped.toFixed(6))))
  }
  function fire(clientX){onChange({target:{value:valAt(clientX)}})}
  function down(e){e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);fire(e.clientX)}
  function move(e){if(dragging)fire(e.clientX)}
  function up(){setDragging(false)}
  return<div>
    {readout&&<div style={{display:"flex",justifyContent:"center",marginBottom:"0.5rem"}}>
      {/* The readout is the one place this slider says its value in words,
          and it wore the raw hue: the sand came out at 3.12:1 on its own
          wash. The wash and the border stay the hue; only the type moves. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
        color:TXT(color, dark),background:dark?`${color}1c`:`${color}12`,border:`1.5px solid ${color}55`,
        borderRadius:999,padding:"0.3rem 1rem"}}>{readout}</div>
    </div>}
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: (v=>onChange({target:{value:v}})), disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText: spoken, disabled: undefined})}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{position:"relative",height:44,borderRadius:12,margin:"0.35rem 0",
        touchAction:"none",cursor:dragging?"grabbing":"pointer",
        background:trackBg}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`calc(${pct}% + ${(16 - pct*32/100).toFixed(2)}px)`,
        borderRadius:"14px 0 0 14px",background:color,opacity:dark?0.5:0.4,
        pointerEvents:"none"}}/>
      <motion.div animate={{left:`calc(${pct}% + ${(16 - pct*32/100).toFixed(2)}px)`}}
        transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:32}}
        style={{position:"absolute",top:"50%",width:32,height:32,borderRadius:"50%",boxSizing:"border-box",
          background:"#fff",border:`3px solid ${color}`,
          boxShadow:"0 2px 10px rgba(0,0,0,0.35)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  </div>
}

// ── OPTION HUES ────────────────────────────────────────────────────────────
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already telling you the answer before you pick it.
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

// ── EXPLANATION KIT ────────────────────────────────────────────────────────
// `explanation` as one paragraph everywhere gives every explanation in the
// project the same shape however different its content. These four pieces are
// the vocabulary an explanation is built from instead. A call site picks the
// one or two that fit ITS idea, which is what keeps each explanation looking
// like itself rather than like a template. See _EXPLANATION_STANDARD.md.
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

function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return(
    // The steps hang off one accent rail, each arriving under the one before
    // it, and the final line, where the answer lands, carries the weight.
    // Numbered boxes make every argument look like an assembly manual, and
    // the number tells the reader nothing the order of the lines is not
    // already telling them.
    <div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
      {steps.map((st,i)=>{
        const last = i === steps.length - 1
        return (
          <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.1+i*0.12,type:"spring",stiffness:300,damping:24}}
            style={{display:"flex",alignItems:"stretch",gap:"0.85rem"}}>
            <div style={{width:14,flexShrink:0,display:"flex",flexDirection:"column",
              alignItems:"center"}}>
              <div style={{width:11,height:11,borderRadius:"50%",marginTop:"0.5rem",
                background:last?col:"transparent",border:`2.5px solid ${col}`}}/>
              {!last && <div style={{width:2.5,flex:1,background:`${col}55`,marginTop:2}}/>}
            </div>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62,minWidth:0,
              fontWeight:last?700:400,paddingBottom:last?0:"0.75rem"}}>{st}</div>
          </motion.div>
        )
      })}
    </div>
  )
}

function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return(
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{marginTop:"0.75rem",borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}59`}}>
      <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
          color:TXT(col, dark),lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
      </div>
      {caption&&<div style={{padding:"0.7rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
    </motion.div>
  )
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

function ExNote({dark,children,accent,label=tr("Watch out", "Attenzione")}){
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
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:0}}>{label}</div>
    </div>
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
  </motion.div>
}

// The closed button carries a slow looping pulse ring plus a periodic bulb
// wiggle, so it reads as something to try rather than as inert chrome, and
// the reveal gets a gradient header, a spring-in bulb pop and a soft colored
// shadow, so asking for help reads as a small reward rather than a plain
// expand.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const [shown,setShown]=useState(false)
  if(!hint)return null
  const col=accent||pal.sand
  return(
    <div style={{marginBottom:"0.9rem"}}>
      {!shown?(
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          onClick={()=>{setShown(true);onOpen&&onOpen()}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.2rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink,
            fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          {tr(<><span>Need a hint?</span></>, <><span>Ti serve un suggerimento?</span></>)}
        </motion.button>
      ):(
        <motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{borderRadius:12,overflow:"hidden",
            boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
            <div style={{background:dark
              ? `linear-gradient(120deg, ${col}, ${col}bb)`
              // THE SECOND STOP WAS AN ALPHA: the accent at 73% over the
              // page is LIGHTER than the accent, so the white "HINT" ran
              // over a washed-out tail and measured 4.07:1, and 3.33:1 on
              // the palest accent. Two solid stops, each walked down by
              // whiteOn until white clears the bar, keep the run and lose
              // the hole in it.
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,
              padding:"0.65rem 1.15rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Suggerimento</span></>)}
            </div>
            {/* The hint payload gets as much attention as the button: the
                body is set at 1.23rem, a string hint arrives one sentence at
                a time with a stagger instead of as a block, and anything an
                author marked with <strong> gets the same monospace plus
                coloured underline the explanation panel uses, so a formula
                inside a hint reads as a formula and not as prose. */}
            {/* Pi hands the hint over, and each sentence is its own beat on
                the rail, so a two-sentence hint reads as two moves rather
                than one grey lump. The portrait is SILENT here on purpose:
                the text beside it is the delivery, and a second voice reading
                it over the challenge coach would be two Pis at once. */}
            <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
              borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              {/* A 0.72rem digit inside a 22px filled disc is too small to
                  read and too heavy to ignore, and it carries no information
                  either, since two or three sentences read top to bottom are
                  already in order. What stands there instead is a thread: a
                  hairline rail with a dot on each beat, the same sequence
                  expressed by position rather than notation, with a soft ring
                  on the last dot so the payoff line reads as the landing
                  point. Each marker sits in a cell exactly one line-height
                  tall and centres inside it, so it lands on the first line at
                  any type size instead of being nudged there by a hand-tuned
                  margin. */}
              {(()=>{
                const parts=(typeof hint==="string"
                  ? hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
                  : [hint])
                const many=parts.length>1
                const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
                return (
                  <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                    <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                      transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                      style={{flexShrink:0,marginTop:"-0.3rem"}}>
                      <Coach mood="thinking" size={36} showBubble={false} autoSpeak={false} dark={dark}/>
                    </motion.div>
                    <div style={{flex:1,minWidth:0,position:"relative"}}>
                      {many&&(
                        <motion.span aria-hidden="true"
                          initial={{scaleY:0}} animate={{scaleY:1}}
                          transition={{duration:0.5,delay:0.22,ease:"easeOut"}}
                          style={{position:"absolute",left:5,width:2,borderRadius:2,
                            top:`calc(${LINE} / 2)`,bottom:`calc(${LINE} / 2)`,
                            background:col,opacity:0.3,transformOrigin:"top"}}/>
                      )}
                      {parts.map((part,i)=>{
                        const lastOne=i===parts.length-1
                        return (
                          <motion.div key={i}
                            initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                            transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                            style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                              marginTop:i?"0.9rem":0}}>
                            {many&&(
                              <span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                                display:"flex",alignItems:"center",justifyContent:"center"}}>
                                <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                                  background:col,display:"block",
                                  boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                              </span>
                            )}
                            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                              lineHeight:1.68,display:"block",flex:1,minWidth:0}}>
                              {part}
                            </span>
                          </motion.div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}

// ── Shared question chrome ─────────────────────────────────────────────────
// Both question components below open with a real CHALLENGE banner (icon,
// word, gradient underline), the per-call label sits on a filled pill beside
// it, and Pi opens with a varied one-liner before the first answer. A
// challenge also declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, with its own icon, wording and rule,
// so questions on consecutive slides cannot look like one question asked
// eight times. `flavour` defaults to "work", which is what a call site that
// omits it was already doing implicitly.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}
// The same, in Italian.
const CHALLENGE_FLAVOURS_IT = {
  work:    { icon:"🛠",  label:markItalian("Mettilo all'opera"),          rule:"solid"  },
  quick:   { icon:"⚡",  label:markItalian("Una veloce"),               rule:"dotted" },
  trap:    { icon:"🪤",  label:markItalian("Occhio alla trappola"),           rule:"dashed" },
  predict: { icon:"🔮",  label:markItalian("Dillo prima di guardare"), rule:"solid"  },
  listen:  { icon:"👂",  label:markItalian("Stavi ascoltando?"),     rule:"dotted" },
  prove:   { icon:"🧾",  label:markItalian("Dimostralo"),                rule:"double" },
  last:    { icon:"🏁",  label:markItalian("L'ultima su questo"),        rule:"solid"  },
}

function ChallengeBanner({dark,col,topic,flavour="work"}){
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return<>
    <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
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
      ? <div style={{position:"relative",height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}aa, ${col}00)`}}/>
      : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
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

// A labeled reasoning header separates Pi's reaction from the why, and the
// scoped `.mcq-explain` rule gives every <strong> already written into these
// explanations a monospace face and a coloured rule underneath, in ITS OWN
// inline color, so the computed values pop out of the prose without
// rewriting a single string and stay inside the sentence that gives them
// their meaning. The one sentence worth keeping leads, at heading size, on
// right and wrong alike, and the working below it explains where it comes
// from.
function ExplainPanel({dark,children,takeaway}){
  const pal=P(dark)
  return<div>
    {takeaway&&(
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
        style={{marginBottom:"0.4rem",borderRadius:16,overflow:"hidden",
          border:`2px solid ${pal.sand}`,
          background:dark?`${pal.sand}1e`:`${pal.sand}10`,
          boxShadow:dark?`0 10px 30px ${pal.sand}26`:`0 8px 24px ${pal.sand}1f`}}>
        {/* THE SAME BLOCK AS THE OTHER TWENTY ONE CHAPTERS. It was a quiet
            card under a small "The point" label, which read as a footnote to
            the slide rather than its conclusion. The band fill is the hue's
            F-surface, the only version of it that carries white type at
            4.5:1. */}
        <div style={{background:pal.sandF||pal.sand,padding:"0.62rem 1.1rem",
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <span aria-hidden="true" style={{fontSize:"1.05rem",lineHeight:1}}>🔑</span>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.96rem",fontWeight:800,
            letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>{tr(<>
            the one thing to keep
          </>, <>l'unica cosa da tenere</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"1.05rem 1.15rem 1.15rem"}}>
          <div className="kaus-point" style={{fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.42rem,5vw,1.68rem)",
            fontWeight:700,color:pal.ink,lineHeight:1.5,letterSpacing:"-0.01em",
            overflowWrap:"anywhere"}}>{takeaway}</div>
        </div>
      </motion.div>
    )}
    <div className="mcq-explain" style={{marginTop:takeaway?"1rem":0}}>
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
        {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>Come ne segue</span></>)}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
    </div>
  </div>
}

// ── The challenge arena ────────────────────────────────────────────────────
// A self-contained panel: bordered, tinted in the slide's accent, with a soft
// radial glow in one corner, so a reader can SEE where the reading stops and
// the test starts without reading a word. A banner, a line of prose and a
// vertical stack of full-width buttons on the lesson's own background read as
// more page rather than as a moment. Everything inside sits on
// `position:relative` so the glow stays behind it.
// See _EXPLANATION_STANDARD.md.
function Arena({dark,col,children}){
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    <div style={{position:"relative"}}>{children}</div>
  </div>
}

// The question in a card of its own, with an eyebrow above it, so it is never
// mistaken for one more paragraph of the lesson.
function QuestionCard({dark,col,answered,coachTip,children,bridge}){
  // Pi's read of the question sits inside this card, under a hairline below
  // the ask itself, rather than as a second speaking portrait underneath the
  // whole card.
  return<div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1.1rem",
    border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
    marginBottom:"1rem"}}>
    {/* THE SET-UP IS THE CARD'S FIRST LINE. It used to be rendered
        above the challenge banner, outside this card, with its own avatar
        and speaker button, so one question arrived as two blocks. */}
    <AskBlock lead={(answered)?null:(bridge)} node={children} col={col} dark={dark}/>
    {/* Pi's read of the question, rendered under the ask. `coachTip` is
        written by the call sites and this is where it reaches the screen. */}
    <CoachRead tip={coachTip} answered={answered} dark={dark} col={col} id="int-qcard"/>
  </div>
}

// The one-line rail above the answers: how many there are, then whether
// the reader is still hunting or done.
function PickRail({dark,label}){
  const pal=P(dark)
  return<div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>{label}</span>
    <span style={{flex:1,height:1,background:pal.bdr}}/>
  </div>
}

// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether it was walked straight through or fought
// for twenty minutes.
//
// It is deliberately NOT a score. The slide you had to come back to gets the
// better sentence, because it is the one that actually taught you something.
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
// first correct one closes the question, so going back to an already
// answered question later never inflates the tally.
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
// Reads its own slide's tally and says one true thing about it. Every
// branch is a fact about what just happened; none of them is praise for its
// own sake.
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
function useSlideTallies(){
  const ctx = useContext(SlideCtx)
  const st = useRef({})
  const slot = (k) => st.current[k] || (st.current[k] = { t:0, h:false, d:false })
  const hint = (k) => { slot(k).h = true }
  const mark = (k, ok, final) => {
    const e = slot(k)
    if (e.d) return
    e.t += 1
    // `final` is for a call that cannot be taken again: it reports what
    // happened rather than waiting for a correct answer that cannot come.
    if (ok || final){ e.d = true; record(ctx, { firstTry: ok && e.t === 1, usedHint: e.h, tries: e.t }) }
  }
  return { mark, hint }
}

// Every question goes through here, so the slide it sits on knows how it
// went. The card itself is untouched: this only watches.
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
// WHERE IT WENT. A wrong pick used to be answered only by the coach's short
// line and by material about the question itself, so the same words came back
// whichever wrong option the reader chose. This band carries the sentence
// written for THAT option, and it never names the answer: the card stays open.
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
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr(<>where it went</>, <>dove è andato</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),accent,coachTip,
  flavour,bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and reused as both the visible
  // header text and the embedded Coach's spoken `message`.
  const[reaction,setReaction]=useState("")
  // Anti-repeat refs created fresh inside every instance only ever stop ONE
  // question repeating itself; two sibling questions on the same slide can
  // still land on the exact same reaction line back to back. A slide that
  // mounts several questions passes ONE shared ref pair down to all of them.
  // A single-question slide passes nothing and keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies here, the
  // trap, what to look at first. There is no fallback pool, so no tip means
  // Pi says nothing about the question. The tip is about the question, the
  // The tip
  // is read rather than heard and is rendered inside the question card, so
  // there is nothing left for it to collide with and nothing on this slide is
  // withheld for as long as a spoken line takes to say.
  return<Arena dark={dark} col={col}>
    <ChallengeBanner dark={dark} col={col} topic={topic} flavour={flavour}/>
    <QuestionCard dark={dark} col={col} answered={sel!==null} coachTip={coachTip}>{q}</QuestionCard>
    {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    <PickRail dark={dark} label={sel===null?tr(`Pick one of ${options.length}`, `Scegli una delle ${options.length}`):ok?tr("Solved", "Risolta"):tr("Try another", "Provane un'altra")}/>
    {/* A grid, not a column: four short options become two rows instead of
        four screens of scrolling, and a long option still claims a full row
        on its own. Every letter carries its own hue, deliberately never the
        sage or the red that mean "correct" and "incorrect" elsewhere. */}
    <div style={{display:"grid",gap:"0.65rem",gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
      {shuffled.map((origIdx,i)=>{
        const opt=options[origIdx]
        const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
        const isSelected=sel===i
        const isCorrectPick=isSelected&&i===newCorrect
        const isWrongPick=isSelected&&i!==newCorrect
        const dimmed=ok&&!isSelected   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd=pal.sage;txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick
            ?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}
            :{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick
            ?{x:{duration:0.42}}
            :{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>{if(ok)return;setSel(i);const right=i===newCorrect;setReaction(right?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),wrongMsgRef));if(right){playSound("correct");onAnswer(true)}else{playSound("wrong");onAnswer(false)}}}
          style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",
            fontSize:"1.3rem",cursor:ok?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,
            display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
            lineHeight:1.4,boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
            color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {/* The feedback lands INSIDE the arena, so the answer never scrolls away
        from the question it belongs to. */}
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
        {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      </div>
      <ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>
    </motion.div>}
  </Arena>
}

// Every question goes through here, so the slide it sits on knows how it
// went. The card itself is untouched: this only watches.
function NumQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <NumQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function NumQInner({onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic=tr("Put it to work", "Mettila al lavoro"),accent,coachTip,
  flavour,bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  // Same reaction pool and embedded Coach as MCQ, fired on every answer,
  // right or wrong, here too.
  const[reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // Same single-voice arrangement as MCQ above: the bridge speaks, `coachTip`
  // is read inside the question card, and nothing holds the second line back
  // until the first has finished talking.
  function land(ok2){setRes(ok2);setReaction(ok2?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),wrongMsgRef));onAnswer?.(ok2)}
  async function check(){if(!val.trim()||res!==null)return;try{const ok2=checkNumeric(val,answer);land(ok2)}catch{land(false)}}
  return<Arena dark={dark} col={col}>
    <ChallengeBanner dark={dark} col={col} topic={topic} flavour={flavour}/>
    <QuestionCard dark={dark} col={col} answered={res!==null} coachTip={coachTip}>{q}</QuestionCard>
    {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    <PickRail dark={dark} label={res===null?tr("Type your answer", "Scrivi la tua risposta"):res?tr("Solved", "Risolta"):tr("Try again", "Riprova")}/>
    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{delay:0.08,type:"spring",stiffness:290,damping:22}}
      style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
      <input value={val} aria-label={tr("Type your answer", "Scrivi la tua risposta")} onChange={e=>{setVal(e.target.value);if(res===false)setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()}  placeholder={tr("Type your answer", "Scrivi la tua risposta")}
        className="kaus-cardx" style={{flex:"1 1 230px",minWidth:0,padding:"0.85rem 1.1rem",borderRadius:12,
          border:`2px solid ${res===true?pal.sage:res===false?"#A32D2D":`${col}55`}`,
          background:dark?"rgba(255,255,255,0.03)":"#fff",color:pal.ink,fontSize:"1.3rem",
          fontFamily:"'DM Mono',monospace",fontWeight:700,outline:"none"}}/>
      <motion.button whileHover={{y:-3,scale:1.03,boxShadow:`0 10px 24px ${col}3d`}} whileTap={{scale:0.975}} onClick={check}
        className="kaus-cardx" style={{background:whiteOn(col),border:"none",borderRadius:12,padding:"0.85rem 1.5rem",color:"#fff",
          fontSize:"1.12rem",fontWeight:800,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{tr(<>Check</>, <>Verifica</>)}</motion.button>
    </motion.div>
    <AnimatePresence>
      {res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
        className="kaus-ansx kaus-cardx" style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
          background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
          border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
          boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={res?"correct":"wrong"} message={reaction||(res?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
        </div>
        <ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>
      </motion.div>}
    </AnimatePresence>
  </Arena>
}

// ── S1: What is an integral ───────────────────────────────────────────────────
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// The four ways out of the car question on the first slide. Each wrong one
// is wrong in its own direction, so the answer names what that particular
// choice threw away rather than saying "no". The fourth is the true one and
// is answered as the honest answer, not as a prize.
const CAR_PICKS = [
  { k:"60", label:"60 × 1",
    says:<>Sixty kilometres, which is the distance if the needle had stayed on 60 for the whole hour. It did not. For part of that hour it was on 80, and you have just thrown that stretch away.</> },
  { k:"80", label:"80 × 1",
    says:<>Eighty kilometres, which is the distance if the needle had stayed on 80 for the whole hour. It did not. For part of it you were doing 50, and you have just charged yourself 80 for that stretch.</> },
  { k:"50", label:"50 × 1",
    says:<>Fifty kilometres, which is the distance if the needle had stayed on 50 for the whole hour. For most of that hour you were going faster than that.</> },
  { k:"none", label:"None of them",
    says:<>That is the honest answer. There is no single speed to multiply by, because there was never a single speed. The needle was somewhere different at every instant of that hour.</> },
]
// The same, in Italian.
const CAR_PICKS_IT = [
  { k:"60", label:"60 × 1",
    says:<>Sessanta chilometri, che sarebbe la distanza se la lancetta fosse rimasta su 60 per tutta l'ora. Non è così. Per una parte di quell'ora era su 80, e quel tratto l'hai appena buttato via.</> },
  { k:"80", label:"80 × 1",
    says:<>Ottanta chilometri, che sarebbe la distanza se la lancetta fosse rimasta su 80 per tutta l'ora. Non è così. Per una parte andavi a 50, e quel tratto te lo sei appena fatto pagare 80.</> },
  { k:"50", label:"50 × 1",
    says:<>Cinquanta chilometri, che sarebbe la distanza se la lancetta fosse rimasta su 50 per tutta l'ora. Per gran parte di quell'ora andavi più veloce.</> },
  { k:"none", label:markItalian("Nessuna delle tre"),
    says:<>È la risposta giusta. Non c'è nessuna velocità unica per cui moltiplicare, perché non c'è mai stata una velocità unica. La lancetta stava da una parte diversa in ogni istante di quell'ora.</> },
]

function Int_S1({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  // The four parts after "Go on then", each asked for: 1=the sine aside
  // 2=the playground  3=the definition  4=the question.
  const[stage,setStage]=useState(0)
  const[bars,setBars]=useState(4)
  const[ans,setAns]=useState(null)
  // THE WALL COMES FIRST, AND THE READER WALKS INTO IT THEMSELVES.
  // This slide used to open with a hundred and fifty eight words and a
  // tank that fills itself while you watch, and only after all of it did
  // anything on the page respond to a reader at all. The argument it was
  // making is a good one, and it was being handed over finished: here is
  // a car, here are three readings, here is why multiplying any of them
  // by the hour is wrong, here is the answer. Nothing was left for the
  // person reading it to find.
  // So the car is a question now. Pick a reading and multiply it by the
  // hour, and the page tells you what that number actually is and what
  // it misses. Every one of the three is wrong in its own way, and the
  // fourth option is the true one. Whichever is pressed, the reader has
  // met the problem before the chapter says a word about the solution.
  const[guess,setGuess]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const W=300,H=185
  const f=x=>Math.sin(x)+1.2
  const a=0,b=Math.PI
  const sx=v=>28+(v-a)/(b-a)*(W-38)
  const sy=v=>H-18-(v/2.8)*(H-28)
  const trueArea=Math.PI*1.2+2 // ∫₀^π (sin x + 1.2) dx = 2 + 1.2π ≈ 5.77
  const dx=(b-a)/bars
  const rects=Array.from({length:bars},(_,i)=>{
    const x=a+i*dx; return{x,h:f(x+dx/2),area:f(x+dx/2)*dx}
  })
  const approx=rects.reduce((s,r)=>s+r.area,0)

  const curvePts=(()=>{
    const p=[]
    for(let i=0;i<=100;i++){
      const xv=a+i/100*(b-a),yv=f(xv)
      p.push(`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)
    }
    return p.join(" ")
  })()

  // Phase 0 is a reservoir hero: a tank filling with water, fed by three
  // real-world pipes (speed, dosage, flow rate) that all pour into the SAME
  // idea, a varying rate summed into one total. Integration is accumulation,
  // which is what that picture is for. Phase 1, slice then approximate then
  // limit, is the real teaching engine and is kept fully intact below.
  const TANK_W=300, TANK_H=190
  const wallL=64, wallR=236, rim=20, floor=176
  const waterY=88
  const waterCol="#2878d8"
  const wave=(y,amp)=>{
    const n=6,pts=[]
    for(let i=0;i<=n;i++){
      const x=wallL+i/n*(wallR-wallL)
      const yy=y+Math.sin(i/n*Math.PI*2+0.6)*amp
      pts.push(`${i===0?"M":"L"}${x.toFixed(1)},${yy.toFixed(1)}`)
    }
    return pts.join(" ")
  }
  // The pipe captions are a grid rather than absolutely positioned, so a pipe
  // carries no `left` percentage.
  const PIPES=[
    {x:100,icon:"🚗",col:pal.warm,label:tr("Speed → distance", "Velocità → distanza"),
     body:tr("Your phone sums v·dt over every instant of the drive.", "Il tuo telefono somma v·dt su ogni istante del tragitto.")},
    {x:150,icon:"💊",col:pal.sage,label:tr("Concentration → exposure", "Concentrazione → esposizione"),
     body:tr("The dose your body actually took over 8 hours is the area under that curve.", "La dose che il tuo corpo ha davvero preso in 8 ore è l'area sotto quella curva.")},
    {x:200,icon:"🌊",col:waterCol,label:tr("Flow rate → volume", "Portata → volume"),
     body:tr("A dam’s flow never sits still. The day’s volume is that whole wobble added up.", "La portata di una diga non sta mai ferma. Il volume della giornata è tutta quell'oscillazione sommata.")},
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Multiplication needs a rate that holds still. Yours never does, and everything in this chapter is the way around that.", "La moltiplicazione ha bisogno di un tasso che stia fermo. Il tuo non lo fa mai, e tutto questo capitolo è il modo per aggirare il problema.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand} size="max(12.4px, 0.84rem)" track="0.16em">{tr(<>The Integral</>, <>L'integrale</>)}</SlideEyebrow>

      {/* THE FIRST BUTTON ERASED THE WHOLE OPENING ARGUMENT. Written as
          {phase===0}, "Go on then" unmounted the headline, the reservoir
          figure, the three pipes, the 60 × 1 / 80 × 1 / 50 × 1 car argument
          and the card that says the integral was invented for this one job.
          Everything the method is an answer TO left the page at the moment
          the method arrived. */}
      {/* Phase 0: the problem statement, why integration exists */}
      {phase>=0&&(
        <motion.div initial={{opacity:0}} animate={{opacity:1}}>

          {/* The question, before anything is claimed. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
            fontWeight:700,letterSpacing:"-0.01em",color:pal.ink,lineHeight:1.35,
            marginBottom:"0.75rem"}}>{tr(<>
            You were in a car for one hour. The needle read 60, then 80, then 50.
            How far did you go?
          </>, <>Sei stato in macchina un'ora. La lancetta segnava 60, poi 80, poi 50. Quanta strada hai fatto?</>)}</div>
          <DoPill dark={dark} color={pal.warm} cue="⇢">{tr(<>Pick one and multiply it by the hour</>, <>Scegline uno e moltiplicalo per l'ora</>)}</DoPill>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(118px, 100%),1fr))",
            gap:"0.5rem",marginTop:"0.65rem",marginBottom:"0.8rem"}}>
            {tr(CAR_PICKS, CAR_PICKS_IT).map(({k,label})=>(
              <motion.button key={k} whileHover={{y:-2}} whileTap={{scale:0.97}}
                onClick={()=>setGuess(k)}
                aria-pressed={guess===k}
                style={{padding:"0.8rem 0.7rem",borderRadius:12,cursor:"pointer",minHeight:52,
                  border:`2px solid ${guess===k?pal.warm:pal.bdr}`,
                  background:guess===k?(dark?`${pal.warm}22`:`${pal.warm}12`):"transparent",
                  color:guess===k?TXT(pal.warm,dark):pal.ink,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800}}>
                {label}
              </motion.button>
            ))}
          </div>
          {guess&&(
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.1rem",marginBottom:"1.1rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                lineHeight:1.6,marginBottom:"0.5rem"}}>
                {(tr(CAR_PICKS, CAR_PICKS_IT).find(c=>c.k===guess)||{}).says}
              </div>
              {/* NOT A SECOND COPY OF THE COACH. This line first read
                  "multiplying needs a rate that holds still, yours never
                  does", which is word for word what Pi says in the intro
                  beat a few seconds earlier. It now says the one thing
                  the three buttons have between them just shown, which
                  the coach does not say. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.warmT,lineHeight:1.45}}>{tr(<>
                Every number on this screen was the speed for part of that hour and the wrong
                number for the rest of it.
              </>, <>Ogni numero su questo schermo era la velocità per una parte di quell'ora e il numero sbagliato per il resto.</>)}</div>
            </motion.div>
          )}

          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
            fontWeight:800,letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.35,
            marginTop:"1.3rem",marginBottom:"0.9rem"}}>{tr(<>
            A rate pours in. A total rises up. That’s every integral there ever was.
          </>, <>Un tasso entra. Un totale sale. È ogni integrale che sia mai esistito.</>)}</div>

          {/* The reservoir hero: three real-world rates feeding one tank.
              The three pipe labels below the tank are an equal-width CSS
              grid, which cannot overlap by construction. Pinned at the pipes'
              own x%, only about 16.6% apart, their fixed-width boxes
              physically overlap at normal and phone card widths. Each pipe
              carries a tiny matching icon right at its mouth in the SVG, so
              the connection between a pipe and its caption survives the
              caption sitting in its own column below. */}
          <div style={{marginBottom:"1.6rem"}}>
            <div style={{borderRadius:16,overflow:"hidden",
              background:dark?"linear-gradient(180deg,#141a24 0%,#0c0f16 100%)":"linear-gradient(180deg,#eaf2fb 0%,#f7fbff 100%)"}}>
              {/* The headline is "a rate pours in, a total rises up", and
                  the picture is that sentence in one frame: pipes that keep
                  flowing and a level that keeps climbing. Two things, not
                  one, and which is which is the whole distinction the
                  chapter is built on. The three captions below name the
                  three examples, so the label does not repeat them. */}
              <svg role="img" aria-label={tr("A tank seen from the side, filling with water. Three pipes feed into it from above, each with a small icon at its mouth and a dashed line running down it that keeps moving: that movement is the rate pouring in. The water level in the tank rises and the surface ripples: that level is the total accumulated so far.", "Una vasca vista di lato, che si riempie d'acqua. Tre tubi la alimentano dall'alto, ciascuno con una piccola icona alla bocca e una linea tratteggiata che scende e continua a muoversi: quel movimento è il tasso che entra. Il livello dell'acqua nella vasca sale e la superficie si increspa: quel livello è il totale accumulato finora.")}
                viewBox={`0 0 ${TANK_W} ${TANK_H}`} width="100%" style={{display:"block"}}>
                {/* Pipes, each with a tiny icon right at its mouth so the
                    label below (now in a plain grid, not pinned to this x)
                    still visually traces back to the pipe it belongs to */}
                {/* The headline over this picture is "a rate pours in", so
                    each pipe carries a dashed stroke whose offset runs
                    downward for as long as the slide is on screen. It is the
                    rate; the rising water is the total. Three static bars
                    over a tank that fills by itself show everything except
                    the one thing the image exists for. */}
                {PIPES.map((p,i)=>(
                  <motion.g key={i} initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.2+i*0.15}}>
                    <line x1={p.x} y1={2} x2={p.x} y2={rim}
                      stroke={p.col} strokeWidth={5} strokeLinecap="round" opacity={0.28}/>
                    <motion.line initial={{strokeDashoffset:0}} x1={p.x} y1={2} x2={p.x} y2={rim}
                      stroke={p.col} strokeWidth={5} strokeLinecap="butt"
                      strokeDasharray="5 6"
                      animate={{strokeDashoffset:[0,-11]}}
                      transition={{duration:0.75,repeat:Infinity,ease:"linear",delay:i*0.18}}/>
                    <text x={p.x} y={14} textAnchor="middle" fontSize={13}>{p.icon}</text>
                  </motion.g>
                ))}
                {/* Tank walls */}
                <path d={`M${wallL},${rim} L${wallL},${floor} L${wallR},${floor} L${wallR},${rim}`}
                  fill="none" stroke={dark?"#4a5a70":"#9fb8cc"} strokeWidth={2.5} strokeLinecap="round"/>
                {/* Water fill, rising from empty */}
                <motion.rect x={wallL+2} width={wallR-wallL-4}
                  initial={{y:floor,height:0}} animate={{y:waterY,height:floor-waterY}}
                  transition={{duration:1.6,ease:"easeInOut",delay:0.5}}
                  fill={waterCol} opacity={dark?0.42:0.32}/>
                <motion.path
                  initial={{d:wave(floor,0),opacity:0}} animate={{d:wave(waterY,3.5),opacity:0.9}}
                  transition={{duration:1.6,ease:"easeInOut",delay:0.5}}
                  fill="none" stroke={waterCol} strokeWidth={2}/>
                {/* Rising-level readout */}
                <motion.text x={(wallL+wallR)/2} y={floor-10} textAnchor="middle"
                  fontFamily="DM Mono" fontSize={14} fontWeight={700}
                  fill={dark?"#bcd4ee":"#2860a8"}
                  initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.9}}>{tr(<>
                  total accumulated so far
                </>, <>totale accumulato finora</>)}</motion.text>
              </svg>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.7rem",marginTop:"0.8rem"}}>
              {PIPES.map((p,i)=>(
                <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.9+i*0.15}}
                  style={{textAlign:"center"}}>
                  <div style={{fontSize:"1.4rem"}}>{p.icon}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                    color:TXT(p.col, dark),letterSpacing:"0.02em",marginBottom:"0.2rem",lineHeight:1.25}}>{p.label.toUpperCase()}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.45}}>{p.body}</div>
                </motion.div>
              ))}
            </div>
          </div>

          <div style={{
            borderLeft:`5px solid ${pal.warm}`,
            paddingLeft:"1.2rem",
            marginBottom:"1.3rem"}}>
            {/* THE CAR IS NOW AT THE TOP OF THE SLIDE, AND IT IS A
                QUESTION. Two paragraphs used to stand here telling the
                reader the car story and then telling them that 60 x 1,
                80 x 1 and 50 x 1 are all wrong. They have just pressed
                one of those three themselves and been told what it threw
                away, so saying it again here would be the third time the
                same point is made on one screen. What is left is the part
                they could not have reached on their own: what you do
                instead, and the name of it. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              fontWeight:600,color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
              So you take the rate at{" "}
              <em style={{color:pal.ink,fontWeight:700}}>every single instant</em>, let each one
              contribute an infinitely small amount, and add the lot.
            </>, <>Quindi prendi il tasso in <em style={{color:pal.ink,fontWeight:700}}>ogni singolo istante</em>, lasci che ciascuno contribuisca con una quantità infinitamente piccola, e sommi tutto.</>)}</div>
            <div style={{borderRadius:12,padding:"0.8rem 1rem",
              background:dark?`${pal.warm}16`:`${pal.warm}0b`,
              border:`2px solid ${pal.warm}`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                color:pal.warmT,lineHeight:1.35,marginBottom:"0.25rem"}}>{tr(<>
                That sum is the integral.
              </>, <>Quella somma è l'integrale.</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.65}}>{tr(<>
                It was invented for this one job: getting a total back out of a rate that won’t sit still.
              </>, <>È stato inventato per questo unico lavoro: ricavare un totale da un tasso che non sta fermo.</>)}</div>
            </div>
          </div>

          {phase>0 ? (
            <div className="kaus-cardx" style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
              padding:"0.85rem 1.4rem",borderRadius:12,
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}18`:`${pal.warm}0c`,
              color:TXT(pal.warm, dark),fontSize:"1.2rem",fontWeight:700}}>
              {tr(<><span aria-hidden="true">✓</span> And here is how
            </>, <><span aria-hidden="true">✓</span> Ed ecco come</>)}</div>
          ) : (
            <motion.button whileHover={{x:4,boxShadow:`0 6px 24px ${pal.warm}44`}}
              whileTap={{scale:0.97}}
              onClick={()=>setPhase(1)}
              className="kaus-cardx" style={{background:pal.warmF,border:"none",borderRadius:12,
                padding:"0.85rem 1.8rem",color:"#fff",fontSize:"1.2rem",
                fontWeight:700,cursor:"pointer",
                boxShadow:`0 4px 18px ${pal.warm}33`}}>{tr(<>
              Go on then →
            </>, <>Avanti allora →</>)}</motion.button>
          )}
        </motion.div>
      )}

{phase>=1&&(
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.warmT,lineHeight:1.1,marginBottom:"0.6rem"}}>{tr(<>
            Slice. Approximate. Take the limit.
          </>, <>Affetta. Approssima. Passa al limite.</>)}</div>
          {/* One card per move of the method, and the instruction is a pill
              on the control itself rather than a line of prose further
              down. */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
            {[
              {n:"1",t:tr("Slice", "Affetta"),b:tr("Chop [a,b] into pieces so narrow that f barely moves across one.", "Taglia [a,b] in pezzi così stretti che f si muove appena su uno di essi.")},
              {n:"2",t:tr("Sum", "Somma"),b:tr("Every slice is worth width × height. Add the lot.", "Ogni fettina vale larghezza × altezza. Somma tutto.")},
              {n:"3",t:tr("Shrink", "Restringi"),b:tr("Now let the slices go infinitely thin. Yes, infinitely.", "Ora rendi le fettine infinitamente sottili. Sì, infinitamente.")},
              {n:"4",t:tr("The limit", "Il limite"),b:<>{tr(<><strong style={{color:pal.warmT}}>That limit is the definite integral.</strong></>, <><strong style={{color:pal.warmT}}>Quel limite è l'integrale definito.</strong></>)}</>},
            ].map(({n,t,b})=>(
              <div key={n} style={{borderRadius:12,padding:"0.7rem 0.9rem",
                border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.25rem"}}>{n} · {t}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{b}</div>
              </div>
            ))}
          </div>

          {/* ONE PRESS, ONE THING. This slide used to arrive whole: the
              four moves, the aside about the sine, the playground, the
              definition and a question, all under one button on the
              chapter's first screen. Each part is asked for now. */}
          <ContinueButton dark={dark} done={stage>=1} step={1} of={4} onClick={()=>setStage(1)}
            color={pal.sand} label={tr("The curve we are going to slice", "La curva che stiamo per affettare")}/>

          {stage>=1&&<>
          {/* THIS CHAPTER OPENS ITS FIRST FIGURE ON A SINE AND NEVER SAYS
              WHAT ONE IS. 95 of them follow. On the home page Integrals is
              the eleventh door and Trigonometry the twelfth, so a reader
              arriving in order has met neither the curve nor π as an angle.
              The house move for a borrowed tool, used by Limits for the
              derivative and by Polynomials for this same curve: hand it over
              in a few lines, say whose chapter it is, and take only what is
              needed here, which is a curve with a hump and no area formula
              anybody was ever taught. */}
          <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.9rem",
            border:`1.5px dashed ${pal.sand}`,
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
            {tr(<><b style={{color:pal.sandT}}>Thirty seconds on that curve, if you have not met it.</b>{" "}
            Walk a point round a circle and track only its height: that height is{" "}
            <b>sin(x)</b>, and the stretch written <b>[0, π]</b> is exactly half the walk, which
            is why the curve rises once and comes back down. Trigonometry is where it is built
            properly. All that matters here is that it is a genuine curve with no area formula
            anybody ever taught you, which is the only reason it is worth slicing.
          </>, <><b style={{color:pal.sandT}}>Trenta secondi su quella curva, se non l'hai mai incontrata.</b> Fai girare un punto su una circonferenza e segui solo la sua altezza: quell'altezza è <b>sin(x)</b>, e il tratto scritto <b>[0, π]</b> è esattamente metà del giro, ed è per questo che la curva sale una volta e torna giù. La si costruisce come si deve in Trigonometria. Qui conta solo che è una vera curva senza nessuna formula dell'area che ti abbiano mai insegnato, che è l'unica ragione per cui vale la pena affettarla.</>)}</div>
          </>}

          {stage>=1&&<ContinueButton dark={dark} done={stage>=2} step={2} of={4} onClick={()=>setStage(2)}
            color={pal.warm} label={tr("Slice it yourself", "Affettala tu")}/>}

          {stage>=2&&<>
          <DoPill dark={dark} color={pal.warm} cue="↔">{tr(<>Add more slices</>, <>Aggiungi fettine</>)}</DoPill>
          {/* One line naming what the sliding actually demonstrates, which
              is the only reason the definition below is allowed to say
              "lim". */}
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.6,marginBottom:"0.8rem"}}>{tr(<>
            Watch the <b style={{color:pal.warmT}}>error</b>, not the picture. It’s the bit that proves the sum has
            somewhere to land: <b style={{color:pal.sageT}}>the answer stops depending on how fine the slices are</b>, and past some n it stops mattering whether each box is measured at its left end, its right end or its midpoint: to three decimals they agree.
          </>, <>Guarda l'<b style={{color:pal.warmT}}>errore</b>, non il disegno. È la parte che dimostra che la somma ha un posto dove arrivare: <b style={{color:pal.sageT}}>la risposta smette di dipendere da quanto sono fini le fettine</b>, e oltre un certo n smette di importare se ogni rettangolo è misurato all'estremo sinistro, a quello destro o al punto medio: a tre decimali coincidono.</>)}</div>

          <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
            boxShadow:dark?"0 8px 40px rgba(0,0,0,0.55)":"0 8px 36px rgba(0,0,0,0.13)"}}>
            {/* Header */}
            <div style={{
              background:dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)",
              padding:"0.8rem 1.3rem",
              display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:"rgba(255,255,255,0.75)"}}>{tr(<>f(x) = sin(x)+1.2 on [0,π]</>, <>f(x) = sin(x)+1,2 su [0,π]</>)}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:"#fff",fontWeight:700}}>{tr(<>{bars} rectangles</>, <>{bars} rettangoli</>)}</div>
              </div>
              <div style={{textAlign:"right"}}>
                {/* The error is drawn below the plot as a bar with its own
                    large readout, so it is not printed here as well: a small
                    grey copy says the same number worse and competes with the
                    sum it sits above. The header keeps the two numbers being
                    compared. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:"rgba(255,255,255,0.55)"}}>{tr(<>
                  your sum
                </>, <>la tua somma</>)}</div>
                <motion.div key={bars} initial={{scale:1.18}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:18}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
                    color:"#fff",fontWeight:800,lineHeight:1}}>{approx.toFixed(3)}</motion.div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:"rgba(255,255,255,0.6)"}}>{tr(<>true: </>, <>vera: </>)}{trueArea.toFixed(3)}</div>
              </div>
            </div>

            {/* SVG */}
            <div style={{background:dark?"#110e06":"#fdf8f0"}}>
              {/* The x axis sits 18px above H, which leaves no room under it
                  for its own numbers, so Axes would fall back to printing
                  them ABOVE the axis, inside the plot, on top of the Riemann
                  rectangles. The viewBox grows 16px downwards and Axes is
                  told about the taller frame; every scale is still computed
                  off W and H, so nothing under the curve moves. */}
              {/* The readout beside this frame gives the two numbers. The
                  frame gives the reason they close: the gaps and overhangs
                  where each rectangle misses the curve, which get narrower
                  and more numerous together. A reader who hears only the
                  numbers watches them converge and never sees why. */}
              <svg role="img" aria-label={tr(`The curve of sin x plus 1.2 arching over a numbered frame from 0 to pi. Underneath it stand ${bars} ${bars===1?"rectangle":"rectangles"} of equal width, each one reaching up to meet the curve at its own midpoint, so on a rising or falling stretch it overshoots the curve on one side of that midpoint and falls short on the other. Their areas come to ${say(approx,3)} against the true area of ${say(trueArea,3)}.`, `La curva di sin x più 1,2 che fa un arco sopra un riquadro numerato da 0 a pi greco. Sotto di essa ci ${bars===1?"sta 1 rettangolo":`stanno ${bars} rettangoli`} di uguale larghezza, ognuno che sale fino a incontrare la curva nel proprio punto medio, quindi su un tratto in salita o in discesa sfora la curva da un lato di quel punto medio e resta sotto dall'altro. Le loro aree fanno ${say(approx,3)} contro l'area vera di ${say(trueArea,3)}.`)}
                viewBox={`0 0 ${W} ${H+16}`} width="100%" style={{display:"block"}}>
                {[0.5,1,1.5,2,2.5].map(y=>(
                  <line key={y} x1={28} y1={sy(y)} x2={W-10} y2={sy(y)}
                    stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
                ))}
                {/* A real numbered frame rather than two unlabelled
                    hairlines with loose tick captions at the bottom edge. x
                    is an angle in radians, so it is labelled as such; y is
                    drawn at 157/2.8 px per unit, nothing like the x scale,
                    and the ticks are told that rather than assuming a square
                    plot. */}
                <Axes ox={sx(0)} oy={sy(0)} W={W} H={H+16}
                  sx={(W-38)/(b-a)} sy={(H-28)/2.8} dark={dark} xLabel={tr("x (rad)", "x (rad)")} part="lines"/>

                {/* Riemann rectangles */}
                {rects.map(({x,h},i)=>(
                  <motion.rect initial={{width:Math.max(1,sx(x+dx)-sx(x)-1),height:sy(0)-sy(h)}} key={i}
                    x={sx(x)+0.5} y={sy(h)}
                    width={Math.max(1,sx(x+dx)-sx(x)-1)} height={sy(0)-sy(h)}
                    fill={pal.sage} opacity={0.38}
                    animate={{x:sx(x)+0.5,y:sy(h),width:Math.max(1,sx(x+dx)-sx(x)-1),height:sy(0)-sy(h)}}
                    transition={{type:"spring",stiffness:80,damping:18}}/>
                ))}

                {/* Curve */}
                <path d={curvePts} fill="none" stroke={pal.warm}
                  strokeWidth={3} strokeLinecap="round"/>

                <text x={sx(Math.PI*0.65)} y={sy(f(Math.PI*0.65))-12}
                  fontSize={14} fontFamily="Fraunces,serif" fill={TXT(pal.warm, dark)} fontWeight={700}>
                  f(x)
                </text>
                {/* The numbers go on last: an SVG has no z-index, so drawn
                    where the axes are they end up under the curve. */}
                <Axes ox={sx(0)} oy={sy(0)} W={W} H={H+16}
                  sx={(W-38)/(b-a)} sy={(H-28)/2.8} dark={dark} xLabel={tr("x (rad)", "x (rad)")} bg={dark?"#110e06":"#fdf8f0"} part="labels"/>
              </svg>
            </div>

            {/* Slider */}
            <div className="kaus-cardx" style={{padding:"0.85rem 1.3rem",
              background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
              borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
              {/* The bar below is the error itself, drawn to scale,
                  collapsing towards nothing as the slider is pushed right.
                  "Error shrinks as n grows" is otherwise a sentence with
                  nothing on screen showing it shrink. */}
              {/* The line stating what the slider proves is set at reading
                  weight, not as the smallest text on the panel. */}
              <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                marginBottom:"0.4rem"}}>
                <motion.span key={bars} initial={{opacity:0}} animate={{opacity:1}}
                  style={{color:TXT(bars>=50?pal.sageT:pal.warmT, dark),fontWeight:800}}>
                  {bars>=50?tr("converging to the true area →", "converge all'area vera →"):tr("error shrinks as n grows", "l'errore si riduce man mano che n cresce")}
                </motion.span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.5rem"}}>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,flexShrink:0}}>error</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,flexShrink:0}}>errore</span></>)}
                <div style={{flex:1,height:12,borderRadius:6,overflow:"hidden",
                  background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"}}>
                  <motion.div animate={{width:`${Math.min(100,Math.abs(approx-trueArea)/1.2*100)}%`}}
                    transition={{type:"spring",stiffness:120,damping:20}}
                    style={{height:"100%",background:bars>=50?pal.sage:pal.warm,borderRadius:6}}/>
                </div>
                <motion.span key={`e${bars}`} initial={{scale:1.2}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:18}}
                  style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                    fontWeight:800,color:TXT(bars>=50?pal.sageT:pal.warmT, dark),minWidth:64,textAlign:"right"}}>
                  {Math.abs(approx-trueArea).toFixed(3)}
                </motion.span>
              </div>
              <PiSlider min={1} max={80} value={bars} color={pal.warm} dark={dark}
                ariaLabel={tr("how many rectangles the area is cut into", "in quanti rettangoli è tagliata l'area")}
                readout={`n = ${bars} rectangle${bars===1?"":"s"}`}
                onChange={e=>setBars(Number(e.target.value))}/>
              <motion.div key={Math.round(bars/10)} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>
                {bars<=5&&tr("Look at the gaps. The curve bulges over the box here and ducks under it there.", "Guarda i vuoti. La curva sporge sopra il rettangolo qui e ci passa sotto là.")}
                {bars>5&&bars<=20&&tr("Better. They’re hugging the curve now, and the overshoot on one side of each midpoint is being paid for by the shortfall on the other.", "Meglio. Ora abbracciano la curva, e lo sforamento da un lato di ogni punto medio viene pagato dalla mancanza dall'altro.")}
                {bars>20&&bars<=50&&tr("The rectangles have all but vanished and the sum has stopped wandering.", "I rettangoli sono quasi spariti e la somma ha smesso di vagare.")}
                {bars>50&&<>{tr(<>The sum is now <strong style={{color:pal.sageT}}>{approx.toFixed(4)}</strong>. The true integral is </>, <>Ora la somma è <strong style={{color:pal.sageT}}>{approx.toFixed(4).replace(".", ",")}</strong>. L'integrale vero è </>)}{trueArea.toFixed(4)}{tr(<>. Push n further and that gap keeps closing. The limit of it <em>is</em> the integral, not a good guess at it.</>, <>. Spingi n più in là e quel divario continua a chiudersi. Il suo limite <em>è</em> l'integrale, non una buona stima.</>)}</>}
              </motion.div>
            </div>
          </div>
          </>}

          {stage>=2&&<ContinueButton dark={dark} done={stage>=3} step={3} of={4} onClick={()=>setStage(3)}
            color={pal.sage} label={tr("What that limit is called", "Come si chiama quel limite")}/>}

          {stage>=3&&<>
          {/* The formal definition */}
          <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
            boxShadow:dark?"0 4px 20px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}}>
            <div style={{background:pal.sageF,padding:"0.75rem 1.2rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:"#fff",fontWeight:700}}>{tr(<>The formal definition</>, <>La definizione formale</>)}</div>
            </div>
            <div className="kaus-cardx" style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
              padding:"0.9rem 1.2rem",borderRight: `1.5px solid ${pal.sage}`, borderBottom: `1.5px solid ${pal.sage}`, borderLeft: `1.5px solid ${pal.sage}`,borderTop:"none",
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>
              {/* The object this slide is about, at hero size. Each symbol
                  gets its own chip naming what it is, and a closing line says
                  when you reach for the definition instead of a rule, so the
                  facts under it do not run together as one grey sentence. */}
              <div style={{fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:pal.sageT,
                lineHeight:1.35,letterSpacing:"-0.02em",marginBottom:"0.6rem"}}>{tr(<>
                ∫ₐᵇ f(x) dx = lim<sub style={{fontSize:"1.12rem"}}>n→∞</sub> Σ <span style={{color:pal.warmT}}>f(xᵢ)·Δx</span></>, <>∫ₐᵇ f(x) dx = lim<sub style={{fontSize:"1.12rem"}}>n→∞</sub> Σ <span style={{color:pal.warmT}}>f(xᵢ)·Δx</span></>)}
              </div>
              {/* 135px CELLS HOLDING SENTENCES. On a phone this grid is four
                  cards deep by the time it renders, so auto-fit put two
                  columns of 135 in a 280px row and the readings came out at
                  THIRTEEN characters a line, fourteen lines tall, for a chip
                  explaining one symbol. The floor is the width a sentence
                  needs, not the width a chip looks tidy at: at 200px the
                  grid is three columns on a laptop, two on a tablet and one
                  on a phone, which is the only count that can hold a
                  sentence there. */}
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%),1fr))",
                gap:"0.45rem",marginBottom:"0.6rem"}}>
                {[
                  {s:"∫",c:pal.sage,t:<>{tr(<>An elongated <b style={{color:pal.sageT}}>S</b>, Leibniz wrote it for <i>summa</i>. Nobody ever tells you that, so the scariest symbol in the subject is really just the word sum.</>, <>Una <b style={{color:pal.sageT}}>S</b> allungata, Leibniz la scrisse per <i>summa</i>. Nessuno te lo dice mai, quindi il simbolo più spaventoso della materia è in realtà solo la parola somma.</>)}</>},
                  {s:"dx",c:pal.warm,t:<>{tr(<>The <b style={{color:pal.warmT}}>width</b> of one slice, after it has been shrunk past every finite size.</>, <>La <b style={{color:pal.warmT}}>larghezza</b> di una fettina, dopo che è stata ridotta oltre ogni misura finita.</>)}</>},
                  {s:"f(xᵢ)",c:pal.warm,t:<>{tr(<>The <b style={{color:pal.warmT}}>height</b> of that slice. Height times width is its area.</>, <>L'<b style={{color:pal.warmT}}>altezza</b> di quella fettina. Altezza per larghezza è la sua area.</>)}</>},
                  // THREE SYMBOLS IN THE DEFINITION HAD NO CHIP, AND ONE OF
                  // THEM IS THE VERB. A reader was handed sigma, the limit
                  // and the slice number in the one line the chapter is
                  // built on, with cards explaining only the three they
                  // already half knew.
                  {s:"Σ",c:pal.sage,t:<>{tr(<>The Greek S, and it means exactly what the ∫ means: <b style={{color:pal.sageT}}>add them all up</b>. This one adds a countable pile of real slices; the ∫ is what that becomes when the pile stops being countable.</>, <>La S greca, e vuol dire esattamente quello che vuol dire ∫: <b style={{color:pal.sageT}}>somma tutto</b>. Questa somma un mucchio contabile di fettine vere; ∫ è quello che diventa quando il mucchio smette di essere contabile.</>)}</>},
                  {s:"Δx",c:pal.warm,t:<>{tr(<>The width of one slice <b style={{color:pal.warmT}}>while it is still a real number</b>. Cut [a, b] into n equal pieces and Δx is (b − a)/n. Shrink it to nothing and it is written dx.</>, <>La larghezza di una fettina <b style={{color:pal.warmT}}>finché è ancora un numero vero</b>. Taglia [a, b] in n pezzi uguali e Δx vale (b − a)/n. Riducila a niente e si scrive dx.</>)}</>},
                  {s:"xᵢ",c:pal.warm,t:<>{tr(<>Slice number <b style={{color:pal.warmT}}>i</b>, counting i = 1, 2, 3 up to n. The little i is a label, not a multiplication.</>, <>La fettina numero <b style={{color:pal.warmT}}>i</b>, contando i = 1, 2, 3 fino a n. La piccola i è un'etichetta, non una moltiplicazione.</>)}</>},
                  {s:"a, b",c:pal.sage,t:<>{tr(<>The two ends of the stretch you are measuring, riding on the ∫: a the <b style={{color:pal.sageT}}>left edge</b> of the shaded region, b the <b style={{color:pal.sageT}}>right edge</b>.</>, <>I due estremi del tratto che stai misurando, appoggiati sul ∫: a il <b style={{color:pal.sageT}}>bordo sinistro</b> della regione ombreggiata, b il <b style={{color:pal.sageT}}>bordo destro</b>.</>)}</>},
                  {s:"lim",c:pal.sage,t:<>{tr(<>What the total <b style={{color:pal.sageT}}>settles on</b> as n runs away to infinity. Not the value at infinity, which does not exist: the value the sums are closing in on.</>, <>Dove si <b style={{color:pal.sageT}}>assesta</b> il totale mentre n corre verso l'infinito. Non il valore all'infinito, che non esiste: il valore a cui si stanno avvicinando le somme.</>)}</>},
                ].map(({s,c,t})=>(
                  <div key={s} style={{borderRadius:12,padding:"0.6rem 0.75rem",
                    border:`1.5px solid ${c}66`,background:dark?`${c}12`:`${c}08`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                      color:TXT(c, dark),marginBottom:"0.2rem"}}>{s}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                      lineHeight:1.55}}>{t}</div>
                  </div>
                ))}
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
                {tr(<><b style={{color:pal.sageT}}>Reach for this definition</b> when no rule applies: a
                function you only have as data points, a shape with no formula, a number a computer
                spat out. Every one of those is this sum, stopped early.
              </>, <><b style={{color:pal.sageT}}>Usa questa definizione</b> quando nessuna regola si applica: una funzione che hai solo come dati, una figura senza formula, un numero sputato fuori da un computer. Ognuno di questi è questa somma, fermata prima.</>)}</div>
            </div>
          </div>
          </>}

        </motion.div>
      )}
    </motion.div>

    {/* Not before the definition is behind the reader: this band sits
        outside the phase>=1 wrapper, so without the guard it stood on the
        screen the slide opens with, offering step 4 of 4 to somebody who
        has not pressed anything yet. */}
    {stage>=3&&<ContinueButton dark={dark} done={stage>=4} step={4} of={4} onClick={()=>setStage(4)}
      color={pal.sage} label={tr("Predict how fast the error falls", "Prevedi quanto in fretta scende l'errore")}/>}

    {stage>=4&&<>
      {/* The playground prints an error and claims a rate for it, and that
          claim is the one thing on this slide a reader can be wrong about.
          Asked before the slider is touched again, it is a prediction; the
          slider is then the check. */}
      <MCQ dark={dark} topic={tr("How fast the error falls", "Quanto in fretta scende l'errore")}
        accent={pal.sage}
        flavour="predict"
        coachTip={tr("Halve the width and you double the boxes. Whether that is a good trade depends on what each box is actually getting wrong.", "Dimezza la larghezza e raddoppi i rettangoli. Se è un buono scambio dipende da che cosa sta davvero sbagliando ciascun rettangolo.")}
        q={<>
          {/* These three were hard-coded at n = 4 while the panel directly
              above them printed whatever the reader had dragged to, so two
              different errors for the same sum sat on one screen. */}
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
            {[`n = ${bars} reads ${approx.toFixed(3)}`,tr(`true area ${trueArea.toFixed(3)}`, `area vera ${trueArea.toFixed(3).replace(".", ",")}`),`error ${Math.abs(approx-trueArea).toFixed(3)}`].map(t=>(
              <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
            ))}
          </div>
          {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
              already sizes it; a wrapper written at 1.3rem here overrode
              that and made the one line a reader has to act on smaller than
              the prose above it. It inherits now. */}
          <div style={{fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
            Before you touch the slider again: <b style={{color:pal.sageT}}>double n</b> from
            wherever it now stands. What does the error do?
          </>, <>Prima di toccare di nuovo il cursore: <b style={{color:pal.sageT}}>raddoppia n</b> da dovunque si trovi ora. Che cosa fa l'errore?</>)}</div>
        </>}
        options={[
          tr("Quarters", "Si riduce a un quarto"),
          tr("Halves", "Si dimezza"),
          tr("Stays about where it is", "Resta più o meno dov'è"),
          tr("Doubles, because there are twice as many boxes to be wrong about", "Raddoppia, perché ci sono il doppio dei rettangoli su cui sbagliare"),
        ]}
      wrongNotes={[
        null,
        tr("Halving is what an end-point rule does: its error tracks the slope, so it falls in step with the width. A midpoint box cancels the slope and is left with the curvature, which falls as the square.", "Dimezzarsi è quello che fa una regola agli estremi: il suo errore segue la pendenza, quindi scende di pari passo con la larghezza. Un rettangolo al punto medio annulla la pendenza e resta con la curvatura, che scende come il quadrato."),
        tr("Drag the slider and watch the error readout. It does not hold still at all: every doubling cuts it, and the only question is by how much.", "Trascina il cursore e guarda la lettura dell'errore. Non sta fermo per niente: ogni raddoppio lo taglia, e l'unica domanda è di quanto."),
        tr("Each box is also half as wide, and its own error shrinks faster than the count of boxes grows. More boxes is never worse.", "Ogni rettangolo è anche largo la metà, e il suo errore si riduce più in fretta di quanto cresca il numero di rettangoli. Più rettangoli non è mai peggio."),
      ]}
        correct={0}
        explanation={<ExBeats dark={dark} accent={pal.sage} beats={[
          {k:tr("What cancels", "Che cosa si annulla"), read:<>{tr(<>Each box meets the curve at its own midpoint, so on any
            stretch the overshoot on one side of that midpoint very nearly cancels the shortfall
            on the other.</>, <>Ogni rettangolo incontra la curva nel proprio punto medio, quindi su ogni tratto lo sforamento da un lato di quel punto medio quasi annulla la mancanza dall'altro.</>)}</>},
          {k:tr("What survives", "Che cosa sopravvive"), read:<>{tr(<>The bend of the curve across the box, and that leftover goes
            as the square of the width. Halve the width and it falls by four, not by two.</>, <>La piega della curva sul rettangolo, e quell'avanzo va come il quadrato della larghezza. Dimezza la larghezza e scende di quattro volte, non di due.</>)}</>},
          {k:tr("Watch it happen", "Guardalo succedere"), read:<>{tr(<>Double n on the slider and the error reading divides by
            about four: from 4 boxes to 8 it goes 0.052 to 0.013.</>, <>Raddoppia n sul cursore e la lettura dell'errore si divide circa per quattro: da 4 rettangoli a 8 passa da 0.052 a 0.013.</>)}</>},
        ]}/>}
        takeaway={<>{tr(<>Midpoint boxes are not merely finer than end-point boxes, they are a different
          rate of convergence, because the error they leave is curvature rather than slope.</>, <>I rettangoli al punto medio non sono solo più fini di quelli agli estremi, hanno un'altra velocità di convergenza, perché l'errore che lasciano è curvatura e non pendenza.</>)}</>}
        hint={tr("Work out what cancels and what does not. The slope across each box is cancelled by the midpoint; the bend is not. Then ask what halving the width does to a leftover that depends on width squared.", "Capisci che cosa si annulla e che cosa no. La pendenza su ogni rettangolo viene annullata dal punto medio; la piega no. Poi chiediti che cosa fa dimezzare la larghezza a un avanzo che dipende dal quadrato della larghezza.")}
        onAnswer={v=>{if(v){setAns(true)}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* FIVE RATE/TOTAL CHIPS STOOD UNDER THIS LINE, AND THIS SLIDE HAD
            ALREADY SPENT THEM. speed and flow are two of the three animated
            cards at the top of this same slide, and the chapter's LAST slide
            is four fields opened one at a time. Three lists of the same thing,
            the first two before the reader has integrated anything. The claim
            is the close; the catalogue is slide 7's job. */}
        <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45}}>{tr(<>
            The integral answers exactly one question, asked in a hundred costumes:{" "}
            <span style={{color:pal.sageT}}>given a varying rate, what is the total?</span></>, <>L'integrale risponde a esattamente una domanda, posta in cento forme diverse: <span style={{color:pal.sageT}}>dato un tasso che varia, qual è il totale?</span></>)}
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("∫ₐᵇ f(x)dx = lim(n→∞) Σ f(xᵢ)·Δx : infinitely many infinitely thin slices", "∫ₐᵇ f(x)dx = lim(n→∞) Σ f(xᵢ)·Δx : infinite fettine infinitamente sottili")}/>
        <Next dark={dark} onClick={next} label={tr("When area counts against you →", "Quando l'area conta contro di te →")}/>
      </motion.div>}
    </>}
  </>
}

function Int_S2({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[bVal,setBVal]=useState(0.9) // upper limit of integration, dragged
  const[explored,setExplored]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=320,H=200
  const TWO_PI=2*Math.PI
  const sx=v=>20+(v+0.3)/7*(W-30)
  const sy=v=>H/2-(v/2.5)*(H/2-15)

  const f=x=>Math.sin(x)
  // Curve sin(x) from -0.3 to 2π+0.3, drawn once, never changes
  const curvePts=(()=>{
    const p=[]
    for(let i=0;i<=120;i++){
      const xv=-0.3+i/120*(TWO_PI+0.3)
      p.push(`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(f(xv)).toFixed(1)}`)
    }
    return p.join(" ")
  })()

  // Live fill from 0 to bVal, split at π into a positive lobe and, once
  // b>π, a negative lobe
  const posEnd=Math.min(bVal,Math.PI)
  const posPts=posEnd>0.02?(()=>{
    const p=[]
    const n=Math.max(2,Math.round(posEnd/Math.PI*60))
    for(let i=0;i<=n;i++){const xv=i/n*posEnd;p.push(`${sx(xv).toFixed(1)},${sy(f(xv)).toFixed(1)}`)}
    p.push(`${sx(posEnd).toFixed(1)},${sy(0).toFixed(1)}`)
    p.push(`${sx(0).toFixed(1)},${sy(0).toFixed(1)}`)
    return p.join(" ")
  })():null

  const negPts=bVal>Math.PI?(()=>{
    const p=[]
    const n=Math.max(2,Math.round((bVal-Math.PI)/Math.PI*60))
    p.push(`${sx(Math.PI).toFixed(1)},${sy(0).toFixed(1)}`)
    for(let i=0;i<=n;i++){const xv=Math.PI+i/n*(bVal-Math.PI);p.push(`${sx(xv).toFixed(1)},${sy(f(xv)).toFixed(1)}`)}
    p.push(`${sx(bVal).toFixed(1)},${sy(0).toFixed(1)}`)
    return p.join(" ")
  })():null

  // Exact values via FTC: ∫₀ᵇ sin(x)dx = 1 − cos(b)
  const signedArea=1-Math.cos(bVal)
  const posArea=1-Math.cos(posEnd)
  const negArea=signedArea-posArea // ≤ 0, only nonzero once b>π

  function handleSlide(v){
    setBVal(v)
    if(v>Math.PI+0.05)setExplored(true)
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Area that counts negative sounds like nonsense until you notice what is being totalled. It is a balance, not paint.", "Un'area che conta negativa sembra un'assurdità finché non noti che cosa si sta sommando. È un saldo, non vernice.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand} size="max(12.4px, 0.84rem)" track="0.16em">{tr(<>Signed Area</>, <>Area con segno</>)}</SlideEyebrow>
      {/* The integral itself is the hero, with the live b inside it, and the
          instruction is two words on a pill. The one claim that remains, that
          below the axis counts negative, is the thing the red lobe below
          actually shows. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em",marginBottom:"0.3rem"}}>
        ∫₀<motion.sup key={bVal.toFixed(2)} initial={{scale:1.35}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sandT,fontSize:"1.4rem"}}>{bVal.toFixed(2)}</motion.sup>{tr(<>{" "}
        sin(x) dx
      </>, <>{" "}sin(x) dx</>)}</div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,marginBottom:"0.55rem",lineHeight:1.5}}>{tr(<>
        How far can the total climb before it starts losing ground?
      </>, <>Fin dove può salire il totale prima di cominciare a perdere terreno?</>)}</div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You just totalled a speed that would not sit still and got a distance out of it. One
        thing was quietly assumed on that slide: that the rate was always positive. Cars
        reverse, accounts lose money, and the total has to be able to come back down.
      </>, <>Hai appena sommato una velocità che non stava ferma e ne hai ricavato una distanza. In quella slide si dava per scontata in silenzio una cosa: che il tasso fosse sempre positivo. Le macchine vanno in retromarcia, i conti perdono soldi, e il totale deve poter tornare giù.</>)}</div>
      {/* THE TWO NUMBERS ON THE SIGN HAD NO NAME IN THIS CHAPTER. The
          slides call them the upper and lower limit, the practice pool
          calls them the bounds ten times over, and nothing said they are
          the same thing. Bounds is the word to prefer here, because this
          chapter is read after Limits and "the limit of an integral" would
          mean something else entirely. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.72,marginBottom:"0.8rem"}}>{tr(<>
        The 0 and the b riding on the sign are where the totting up starts and stops. They go
        by the limits of integration, or just the <b>bounds</b>, which is the word worth
        keeping: nothing here is approaching anything.
      </>, <>Lo 0 e la b appoggiati sul segno sono dove comincia e finisce la somma. Si chiamano estremi di integrazione, o semplicemente <b>estremi</b>, che è la parola da tenere: qui niente si sta avvicinando a niente.</>)}</div>
      <DoPill dark={dark} color={pal.sand} cue="↔">{tr(<>Drag b</>, <>Trascina b</>)}</DoPill>
      {/* What dragging PROVES: push b all the way to 2π and the running
          total comes back to where it started, which no "area" in the
          everyday sense ever does. Stating the claim is not proving it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem",textAlign:"center"}}>{tr(<>
        Area below the axis counts <b style={{color:TXT("#c03050", dark)}}>negative</b>.
        <span style={{display:"block",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.2rem"}}>
          {/* "That round trip is the proof: an integral is a running balance,
              not a quantity of paint" used to finish this sentence, with the
              coach having said the same thing one card above and the slider
              below about to show it. Three statements of a discovery the
              reader has not made yet. The card under the slider still draws
              the conclusion, which is where it belongs. */}
          Push b the whole way and watch the total.
        </span></>, <>L'area sotto l'asse conta <b style={{color:TXT("#c03050", dark)}}>negativa</b>.<span style={{display:"block",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.2rem"}}>{/* "That round trip is the proof: an integral is a running balance,
              not a quantity of paint" used to finish this sentence, with the
              coach having said the same thing one card above and the slider
              below about to show it. Three statements of a discovery the
              reader has not made yet. The card under the slider still draws
              the conclusion, which is where it belongs. */}Spingi b fino in fondo e guarda il totale.</span></>)}
      </div>
    </motion.div>

    {/* Interactive: drag b and everything below updates live, with no
        scrolling between control and readout */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.55)":"0 8px 36px rgba(0,0,0,0.13)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.8rem 1.3rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        {/* The integral this panel computes, set at header weight rather
            than a fifth the size of the number beside it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:"#fff",fontWeight:800,
          letterSpacing:"-0.01em"}}>
          {/* The title above this panel sets its limits as real
              characters; a caret here put ASCII beside them. */}{tr(<>
          ∫₀<sup>b</sup> sin(x) dx
        </>, <>∫₀<sup>b</sup> sin(x) dx</>)}</div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.6)"}}>{tr(<>signed total</>, <>totale con segno</>)}</div>
          <motion.div key={signedArea.toFixed(2)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:"#fff",fontWeight:800,lineHeight:1}}>
            {signedArea.toFixed(3)}
          </motion.div>
        </div>
      </div>
      <div style={{background:dark?"#0e1208":"#f4f8f0"}}>
        {/* The readout above prints the signed total, which is precisely the
            number that hides what is happening: one shaded region above the
            axis and, past pi, a second one below it quietly taking the first
            one back. So the description reports the two lobes separately and
            only then the total, which is the order in which the picture
            makes the minus sign mean something. */}
        <svg ref={figRef} role="img" aria-label={tr(`The sine curve drawn from just left of 0 across to 2 pi, with the region between the curve and the axis shaded from 0 out to b equals ${say(bVal)}. ${bVal<=Math.PI?`All of it lies above the axis, one green hump holding ${say(posArea,3)} of area, which is the signed total.`:`The green hump above the axis stops at pi with ${say(posArea,3)} of area; past pi a second region is shaded below the axis in red, ${say(-negArea,3)} of area so far, and it counts as negative, so the two together leave a signed total of ${say(signedArea,3)}.`}`, `La curva del seno tracciata da appena a sinistra di 0 fino a 2 pi greco, con la regione tra la curva e l'asse ombreggiata da 0 fino a b uguale ${say(bVal)}. ${bVal<=Math.PI?`Sta tutta sopra l'asse, una gobba verde con ${say(posArea,3)} di area, che è il totale con segno.`:`La gobba verde sopra l'asse si ferma a pi greco con ${say(posArea,3)} di area; oltre pi greco una seconda regione è ombreggiata in rosso sotto l'asse, finora ${say(-negArea,3)} di area, e conta come negativa, quindi le due insieme lasciano un totale con segno di ${say(signedArea,3)}.`}`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Signed area is the whole point of this slide and cannot be read
              off a bare line, so the frame numbers the y axis and the +1 and
              −1 lobes become measurable rather than merely coloured. x is an
              angle in radians; the π and 2π captions along the bottom edge
              are the landmarks the narration names. y is drawn at 85/2.5 px
              per unit, x at 290/7. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H}
            sx={(W-30)/7} sy={(H/2-15)/2.5} dark={dark} xLabel={tr("x (rad)", "x (rad)")} part="lines"/>
          {/* Positive area, sage */}
          {posPts&&<polygon points={posPts} fill={pal.sage} opacity={0.4}/>}
          {/* Negative area, warm/red, only appears past π */}
          {negPts&&<polygon points={negPts} fill="#c03050" opacity={0.35}/>}
          {/* Curve */}
          <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
          {/* Draggable finish line */}
          <line x1={sx(bVal)} y1={10} x2={sx(bVal)} y2={H-10} stroke={pal.sand} strokeWidth={2} strokeDasharray="4,3"/>
          <circle cx={sx(bVal)} cy={sy(f(bVal))} r={5} fill={pal.sand} stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={2}/>
          {/* Every number on this plot is painted after the drawing and
              outlined in the panel's own colour: the dashed finish line ran
              through its own "b", and the curve crossed the "6" on the x
              axis. */}
          <text {...figHalo(dark?"#0e1208":"#f4f8f0")} x={sx(bVal)} y={22} fontSize={15} fontFamily="DM Mono" fontWeight={700}
            fill={TXT(pal.sand, dark)} textAnchor="middle">b</text>
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H}
            sx={(W-30)/7} sy={(H/2-15)/2.5} dark={dark} xLabel={tr("x (rad)", "x (rad)")}
            part="labels" bg={dark?"#0e1208":"#f4f8f0"}/>
          {["0","π","2π"].map((label,i)=>(
            <text {...figHalo(dark?"#0e1208":"#f4f8f0")} key={i} x={sx([0,Math.PI,2*Math.PI][i])} y={H-4}
              fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a9878":"#6a8060"} textAnchor="middle">{label}</text>
          ))}
        </svg>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.3rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <PiSlider min={0.05} max={TWO_PI} step={0.02} value={bVal} color={pal.sand} dark={dark}
          ariaLabel={tr("b, the upper limit", "b, l'estremo superiore")}
          readout={`b = ${bVal.toFixed(2)}`}
          onChange={e=>handleSlide(Number(e.target.value))}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",margin:"0.5rem 0"}}>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,textAlign:"center",
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700}}>{tr(<>above axis (green)</>, <>sopra l'asse (verde)</>)}</div>
            <motion.div key={posArea.toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:pal.sageT,fontWeight:800}}>+{posArea.toFixed(3)}</motion.div>
          </div>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,textAlign:"center",
            background:"rgba(192,48,80,0.1)",border:"1.5px solid rgba(192,48,80,0.3)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT("#c03050", dark),fontWeight:700}}>{tr(<>below axis (red)</>, <>sotto l'asse (rosso)</>)}</div>
            <motion.div key={negArea.toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:TXT("#c03050", dark),fontWeight:800}}>
              {/* toFixed prints an ASCII hyphen, and prints one on a value
                  rounding to zero too, so the card would read "-0.000" the
                  instant b crosses π. The sign is decided on the value, in
                  the same true minus the rest of the module uses. */}
              {(negArea<-0.0005?"−":"")+Math.abs(negArea).toFixed(3)}</motion.div>
          </div>
        </div>
        <motion.div key={Math.round(bVal*10)} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          {bVal<Math.PI-0.05&&tr("Still climbing. Every slice out here sits above the axis, so every slice adds.", "Sta ancora salendo. Ogni fettina qui sta sopra l'asse, quindi ogni fettina aggiunge.")}
          {Math.abs(bVal-Math.PI)<=0.05&&<strong style={{color:pal.sageT}}>{tr(<>Peak. +2, right at b=π, and the very next step starts giving it back.</>, <>Il picco. +2, proprio a b=π, e il passo dopo comincia già a restituire.</>)}</strong>}
          {bVal>Math.PI+0.05&&bVal<TWO_PI-0.05&&tr("Past π, sin(x) has gone negative. Every new slice now takes something off.", "Oltre π, sin(x) è diventato negativo. Ogni nuova fettina ora toglie qualcosa.")}
          {bVal>=TWO_PI-0.05&&<strong style={{color:pal.warmT}}>{tr(<>Back to zero at b=2π: the red lobe ate the green one whole.</>, <>Di nuovo a zero a b=2π: il lobo rosso si è mangiato per intero quello verde.</>)}</strong>}
        </motion.div>
      </div>
    </motion.div>

    {!explored&&<DoPill dark={dark} color={pal.sand} cue="→">{tr(<>Drag past π</>, <>Trascina oltre π</>)}</DoPill>}

    {explored&&<>
      {/* The two quantities just distinguished get one bordered card each,
          in the colours they already wear in the graph above, and the rule
          that separates them is the hero line. The idea does not survive as
          one 1.03rem paragraph wearing a warning emoji, below the body floor
          and below the weight it deserves. */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"0.9rem",
          background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
          border:`2px solid ${pal.sand}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>{tr(<>
          ⚠ This one catches everybody once
        </>, <>⚠ Questa frega tutti una volta</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
          {tr(<><i>Signed area</i> and <i>area</i> are two different numbers, and only one of them is ∫f.
        </>, <><i>Area con segno</i> e <i>area</i> sono due numeri diversi, e solo uno dei due è ∫f.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(220px, 100%), 1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.sageT,marginBottom:"0.25rem"}}>{tr(<>∫₀²π sin x dx = 0</>, <>∫₀²π sin x dx = 0</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              {tr(<><b style={{color:pal.sageT}}>Signed.</b> The red lobe cancels the green one exactly. This is the number the slider just landed on.
            </>, <><b style={{color:pal.sageT}}>Con segno.</b> Il lobo rosso annulla esattamente quello verde. È il numero su cui è appena arrivato il cursore.</>)}</div>
          </div>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:"2px solid #c03050",background:dark?"rgba(192,48,80,0.14)":"rgba(192,48,80,0.11)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT("#c03050", dark),marginBottom:"0.25rem"}}>{tr(<>enclosed area = 4</>, <>area racchiusa = 4</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              {tr(<><b style={{color:TXT("#c03050", dark)}}>Unsigned.</b> 2 above plus 2 below. Paint does not cancel paint.
            </>, <><b style={{color:TXT("#c03050", dark)}}>Senza segno.</b> 2 sopra più 2 sotto. La vernice non annulla la vernice.</>)}</div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.8rem"}}>
          {tr(<><b style={{color:pal.sandT}}>So read the question first.</b> A word like <i>enclosed</i>,{" "}
          <i>the area of the region</i> or <i>how much paint</i> means unsigned: integrate{" "}
          <b style={{color:pal.sandT}}>|f(x)|</b>, or split at
          each zero and flip the sign of every negative piece. A word like <i>net</i>,{" "}
          <i>signed total</i>, <i>displacement</i> or <i>change</i> means you wanted the signed
          one all along.
        </>, <><b style={{color:pal.sandT}}>Quindi leggi prima la domanda.</b> Una parola come <i>racchiusa</i>, <i>l'area della regione</i> o <i>quanta vernice</i> vuol dire senza segno: integra <b style={{color:pal.sandT}}>|f(x)|</b>, o dividi in ogni zero e cambia segno a ogni pezzo negativo. Una parola come <i>netto</i>, <i>totale con segno</i>, <i>spostamento</i> o <i>variazione</i> vuol dire che volevi da sempre quello con segno.</>)}</div>
      </motion.div>

      {/* This question is answerable from THIS slide, by the cancellation
          just watched, and the hint and the explanation argue from
          cancellation for that reason. The FTC is taught on the NEXT slide,
          so a hint telling the reader to use it would demand a rule the
          module has not taught yet. The FTC check appears only as a
          confirmation at the end of the explanation, after the real
          reasoning. */}
      {/* `predict`: the FTC arrives on the next slide, so this question is
          genuinely called before the machinery that would settle it. */}
      <MCQ dark={dark} topic={tr("Cancellation over a full period", "Annullamento su un periodo intero")}
        accent={pal.sand}
        flavour="predict"
        coachTip={tr("Signed total and area agree only while the curve stays on one side. Over a full turn, cosine does not.", "Totale con segno e area coincidono solo finché la curva resta da una parte. Su un giro intero, il coseno no.")}
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.sandT,lineHeight:1.2,marginBottom:"0.5rem"}}>{tr(<>∫₀²π cos(x) dx</>, <>∫₀²π cos(x) dx</>)}</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
            Same full turn, different curve. What is the <b style={{color:pal.sandT}}>signed</b> total?
          </>, <>Stesso giro intero, curva diversa. Qual è il totale <b style={{color:pal.sandT}}>con segno</b>?</>)}</div>
        </>}
        options={["0","2","−2","4"]}
      wrongNotes={[
        null,
        tr("2 is one hump on its own, measured as though everything counted positive. A full turn carries as much curve below the axis as above it.", "2 è una gobba da sola, misurata come se tutto contasse positivo. Un giro intero ha tanta curva sotto l'asse quanta sopra."),
        tr("That is one hump counted negative. There are two of them in a full turn, they are opposite, and opposites cancel rather than survive.", "Quella è una gobba contata negativa. In un giro intero ce ne sono due, sono opposte, e gli opposti si annullano invece di sopravvivere."),
        tr("4 is the two humps added as paint, with the sign thrown away. A signed integral is a balance, so it lets them cancel.", "4 sono le due gobbe sommate come vernice, buttando via il segno. Un integrale con segno è un saldo, quindi le lascia annullare."),
      ]}
        correct={0}
        // The one idea that makes the rest obvious leads: a whole turn cannot
        // care where it was started. The three regions, which are the
        // definition's own shape, become the confirmation.
        explanation={<>
          <div style={{marginBottom:"0.85rem"}}>{tr(<>
            A whole turn cannot care where you started it. You just dragged sine out from zero and
            watched it hand everything back; <strong style={{color:pal.sageT}}>cosine is that same wave already a quarter turn along</strong>,
            so it has exactly the same cancelling to do, only in a different order.
          </>, <>Un giro intero non può curarsi di dove l'hai cominciato. Hai appena trascinato il seno partendo da zero e l'hai visto restituire tutto; <strong style={{color:pal.sageT}}>il coseno è la stessa onda già un quarto di giro più avanti</strong>, quindi ha esattamente lo stesso annullamento da fare, solo in un altro ordine.</>)}</div>
          <ExFacts dark={dark} accent={pal.sand} items={[
            { term:"[0, π/2]", read:tr("sits above the axis, a positive quarter.", "sta sopra l'asse, un quarto positivo.") },
            { term:"[π/2, 3π/2]", read:tr("sits below the axis, the whole negative middle hump.", "sta sotto l'asse, tutta la gobba negativa centrale.") },
            { term:"[3π/2, 2π]", read:tr("sits above again, the matching positive quarter.", "sta di nuovo sopra, il quarto positivo corrispondente.") },
          ]}/>
          <div style={{marginTop:"0.75rem"}}>{tr(<>
            The negative middle is exactly as big as the two positive ends put together, so the signed
            total is <strong>0</strong>.
          </>, <>La parte negativa centrale è grande esattamente quanto le due estremità positive messe insieme, quindi il totale con segno è <strong>0</strong>.</>)}</div>
          {/* AN ExNote HEADED "CONFIRMED ON THE NEXT SLIDE" STOOD HERE,
              checking the answer with an antiderivative the reader has not
              been given yet. It pointed a slide forward and used a tool
              from there to confirm something the symmetry argument above
              has already settled on its own. */}
        </>}
        takeaway={<>{tr(<>Any function that spends a full period as much below the axis as above it integrates to zero, whatever its formula. Symmetry answers these before algebra gets a chance.</>, <>Qualunque funzione che passa un periodo intero tanto sotto l'asse quanto sopra ha integrale zero, qualunque sia la sua formula. La simmetria risponde a queste prima che l'algebra abbia una possibilità.</>)}</>}
        hint={tr("Nothing here needs integrating. One word in that question is doing all of the work, and the word is signed. Decide what the curve is worth while it is under the axis, then look at the full turn again.", "Qui non c'è niente da integrare. Una parola in quella domanda decide tutto, e la parola è con segno. Decidi quanto vale la curva mentre sta sotto l'asse, poi guarda di nuovo il giro intero.")}
        onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Sketch one full turn of cosine. Measure how much of it sits above the axis against how much sits below.", "Disegna un giro intero del coseno. Misura quanto ne sta sopra l'asse e quanto sotto."))}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* No green strip restating that the signed area is 0 and that
            signed and unsigned area differ: the trap card makes that point
            two screens earlier and the takeaway makes it better. The badge
            below carries the formula the slide leaves you with. */}
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("Signed area: above = +, below = − · unsigned: integrate |f| or split", "Area con segno: sopra = +, sotto = − · senza segno: integra |f| o dividi")}/>
        <Next dark={dark} onClick={next} label={tr("The link nobody expected →", "Il legame che nessuno si aspettava →")}/>
      </motion.div>}
    </>}
  </>
}

// ── S3: Fundamental Theorem ───────────────────────────────────────────────────
function Int_S3({next,dark}){
  const pal=P(dark)
  // The two calls below are a question like any other, so the verdict at the
  // foot of the slide hears about them.
  const callTally=useSlideTallies()
  const[phase,setPhase]=useState(0)
  // The widget is not press-and-watch. x arrives PINNED at 0.60 with the area
  // at 0.336, and the reader has to commit to two numeric calls before
  // anything moves: what A does when x doubles to 1.20, and where A gains
  // fastest. The doubling call is one a careful reader can miss for a real
  // reason, since a rectangle instinct says twice the width is twice the area
  // and under a rising curve it is 2.64 times, and the second call IS the
  // theorem, made by the learner before anyone names it. The sweep settles
  // both, and only then does the theorem card arrive as the name for what was
  // just watched. Nothing on the slide states the theorem in advance.
  const X_START=0.6, X_END=1.2
  const[xVal,setXVal]=useState(X_START)
  const[pred,setPred]=useState(null)   // what A does when x doubles
  const[fast,setFast]=useState(null)   // where A is gaining fastest
  const[called,setCalled]=useState(false)
  const ready=pred!==null&&fast!==null
  const callOk=pred==="more"&&fast==="out"
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // The verdict IS the sweep, so it has to be watched rather than jumped
  // to: x travels 0.60 → 1.20 over ~0.9s the moment the call is in, and
  // the written verdict below is held back by the same 0.95s so the picture
  // speaks first.
  // `called` only ever goes false → true, so this arms once; the frame is
  // cancelled on unmount either way.
  useEffect(()=>{
    if(!called)return
    const t0=performance.now(),ms=900
    let raf=requestAnimationFrame(function step(now){
      const t=Math.min(1,(now-t0)/ms)
      const e=t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2
      setXVal(Number((X_START+(X_END-X_START)*e).toFixed(3)))
      if(t<1)raf=requestAnimationFrame(step)
    })
    return()=>cancelAnimationFrame(raf)
  },[called])

  // The x axis numbers and the moving caption each get a strip of their own,
  // which is why the viewBox is taller than the drawn geometry needs. An x
  // axis 18px off the bottom edge leaves less room than a number needs, so
  // `Axes` takes its documented fallback and prints the x tick labels ABOVE
  // the axis, inside the plot, under everything this slide draws afterwards:
  // the green accumulated-area polygon and the solid orange marginal sliver
  // that tracks the draggable x. Park x on 1.00, 1.50 or 2.00, the three
  // places a learner is most likely to park it, and the marker would sit
  // squarely on a tick number.
  //
  // The drawn geometry is pinned to X0/X1/Y0/Y1 (x spans 26 to 290 for 0 to
  // 3, y 152 to 10 for 0 to 4), so the taller viewBox gives the frame room
  // to put its numbers under the axis where nothing else is drawn, and
  // gives the moving "x" caption a row of its own below them, without
  // moving a pixel of
  // the curve. ox is 26, two pixels clear of the `leftOk` threshold, so the y
  // numbers sit outside the plot as well; at exactly 24 they are pushed
  // inside it.
  const W=300,H=190
  const X0=26,X1=290   // pixel span of x ∈ [0,3]
  const Y0=152,Y1=10   // pixel span of y ∈ [0,4]; 38px of strip below
  const sx=v=>X0+(v/3)*(X1-X0)
  const sy=v=>Y0-(v/4)*(Y0-Y1)
  const f=x=>x*x/2+0.5
  const F=x=>x*x*x/6+x/2 // F(0)=0, so accumulated area A(x)=F(x)-F(0)=F(x)

  const curvePts=(()=>{
    const p=[]
    for(let i=0;i<=80;i++){
      const xv=i/80*3,yv=f(xv)
      // sy(4) is exactly the top of the drawn span, so the curve leaves at
      // the frame edge. Cutting at 3.8 stopped it dangling in mid-air.
      if(yv>4)continue
      p.push(`${p.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)
    }
    return p.join(" ")
  })()

  const A=x=>F(x) // accumulated area from 0 to x
  const dxVis=0.07 // visual sliver width, not a real infinitesimal
  const areaPts=(()=>{
    const p=[]
    const n=Math.max(2,Math.round(xVal/3*80))
    for(let i=0;i<=n;i++){const xv=i/n*xVal;p.push(`${sx(xv).toFixed(1)},${sy(f(xv)).toFixed(1)}`)}
    p.push(`${sx(xVal).toFixed(1)},${sy(0).toFixed(1)}`)
    p.push(`${sx(0).toFixed(1)},${sy(0).toFixed(1)}`)
    return p.join(" ")
  })()


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Slopes and areas were separate trades for two thousand years. Watch the moment they turn out to be one question asked backwards.", "Pendenze e aree sono state mestieri separati per duemila anni. Guarda il momento in cui si rivelano la stessa domanda fatta al contrario.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">{tr(<>The Fundamental Theorem of Calculus</>, <>Il teorema fondamentale del calcolo integrale</>)}</SlideEyebrow>

      {/* The hook frames the surprise without giving away which way it
          goes. Naming FTC Part 1 in plain English here, three blocks before
          the widget meant to make the reader discover it, hands over the
          result in advance. The historical setup sits here instead. */}
      {/* THE HEADLINE HERE WAS PI'S OWN LINE AGAIN. He opens this slide
          saying "slopes and areas were separate trades for two thousand
          years", and the hero line under him read "for two thousand years,
          two separate trades". Same claim, same words, four seconds apart.
          What the reader did not have yet is which two trades, so that
          sentence is the hero now. */}
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,letterSpacing:"-0.01em"}}>{tr(<>
          Tangents on one side of mathematics, areas on the other, and no reason
          to think the two answers had anything to do with each other.
        </>, <>Le tangenti da una parte della matematica, le aree dall'altra, e nessuna ragione di pensare che le due risposte avessero qualcosa a che fare tra loro.</>)}</div>
        {/* THE THREAD: opens from what the last slide left behind. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          Two slides of adding up slivers, by hand, and it works. It is also unbearably slow, and
          there is no reason yet to think it could be anything else. Here is the thing nobody
          sees coming: the answer has been sitting inside the derivatives chapter the whole
          time.
        </>, <>Due slide di somme di fettine, a mano, e funziona. È anche insopportabilmente lento, e non c'è ancora nessuna ragione di pensare che possa essere altrimenti. Ecco la cosa che nessuno vede arrivare: la risposta stava dentro il capitolo sulle derivate da sempre.</>)}</div>
      </div>

      {/* The reframing that makes this theorem obvious instead of memorised.
          Differentiation and integration are not two subjects that happen to
          be linked by a formula: they are the two questions you can ask about
          ONE curve, and each undoes the other. Once that is on screen, the
          two halves of the theorem stop being facts to keep straight and
          become the same fact read in two directions. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.1rem",marginBottom:"1.1rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>{tr(<>
          There is only <span style={{color:pal.sageT}}>one curve</span> here, and two questions you
          can ask it.
        </>, <>Qui c'è <span style={{color:pal.sageT}}>una sola curva</span>, e due domande che puoi farle.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
          {[
            {q:tr("How steep is it right here?", "Quanto è ripida proprio qui?"),a:tr("the derivative", "la derivata"),c:pal.warm,
             s:tr("A local question. Zoom in far enough on a smooth curve and it looks like a straight line: report that line’s slope.", "Una domanda locale. Ingrandisci abbastanza una curva liscia e sembra una retta: riporta la pendenza di quella retta.")},
            {q:tr("How much has piled up so far?", "Quanto si è accumulato finora?"),a:tr("the integral", "l'integrale"),c:pal.sage,
             s:tr("A global question. Sweep across the curve and report the running total underneath it.", "Una domanda globale. Scorri lungo la curva e riporta il totale progressivo sotto di essa.")},
          ].map(({q,a,c,s})=>(
            <div key={a} style={{borderRadius:12,padding:"0.85rem 1rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.ink,lineHeight:1.4,marginBottom:"0.3rem"}}>{q}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:TXT(c, dark),marginBottom:"0.3rem"}}>{a}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.55}}>{s}</div>
            </div>
          ))}
        </div>
        {/* This card is the setup, so it does not close with the punchline:
            the sentence naming the theorem as the statement that the two are
            inverse, and the antiderivative consequence, sits BELOW the widget
            in the card that arrives once the reader has called the result.
            The two-thousand-years framing is the slide's hook. */}
      </div>
      {/* The theorem is not printed here above the widget. Printing it at
          hero size with a "Drag x" pill under it puts the answer on screen
          before the control, which is what makes a drag press-and-watch. The
          formula is the payoff card under the widget, and the pill sits
          beside the slider, which only unlocks once the call is in. */}
    </motion.div>

    {/* A route: the widget, then the formula it earns, then one worked
        all the way through. The first beat holds until the reader has
        called the area, because the formula below is the answer to that
        call and arriving at it early spends the question. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      // NO HOLD. The slide is called THE FUNDAMENTAL THEOREM OF CALCULUS
      // and the theorem is beats 2 and 3, so holding the way on until the
      // prediction was answered meant a reader who would not guess could
      // not reach the statement the slide is named after. The two
      // prediction questions stay exactly where they are, as an invitation
      // rather than a toll.
      {node:<>
    {/* The widget does not open with a control. It opens with x pinned at
        0.60 and two calls to make about what doubling x does to the shaded
        area; the sweep to 1.20 is the verdict on those calls, and the slider
        unlocks behind it. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1.1rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.5)":"0 8px 36px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)",
        padding:"0.8rem 1.3rem",display:"flex",justifyContent:"space-between",alignItems:"baseline",
        /* Two readouts with nothing but space-between holding them apart,
           which on a phone is nothing: "f(x) = x²/2 + 1/2 x = 0.60" read as
           one expression. */
        gap:"0.8rem",flexWrap:"wrap"}}>
        {/* The integrand and the live x, the two things the reader has to
            hold while making the two calls below, are set above caption
            size. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:"rgba(255,255,255,0.72)"}}>
          f(x) = x²/2 + 1/2
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:"#fff",fontWeight:800}}>
          x = {xVal.toFixed(2)}
        </div>
      </div>
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* Two readouts under this frame give the area so far and the height
            of the curve at x. The picture is where the link between them
            lives: the shaded region ends at a vertical edge standing exactly
            under the curve, so the height of that edge is the rate at which
            the shading is growing. That is the fundamental theorem, drawn. */}
        <svg role="img" aria-label={tr(`The curve of x squared over 2 plus a half on a numbered frame. The region under it from 0 up to x equals ${say(xVal)} is shaded, and the shading ends at a vertical edge rising from the axis to meet the curve, ${say(f(xVal))} tall. The shaded area so far is ${say(A(xVal),3)}.`, `La curva di x al quadrato diviso 2 più un mezzo su un riquadro numerato. La regione sotto di essa da 0 fino a x uguale ${say(xVal)} è ombreggiata, e l'ombreggiatura finisce su un bordo verticale che sale dall'asse fino alla curva, alto ${say(f(xVal))}. L'area ombreggiata finora è ${say(A(xVal),3)}.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[0,1,2,3].map(y=>(
            <line key={y} x1={sx(0)} y1={sy(y)} x2={X1} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>
          ))}
          {/* The area A(x) and the rate f(x) are both read off this picture,
              so it gets a real frame. y is drawn at 142/4 px per unit and x
              at 264/3, which are nothing like each other, so the two scales
              are passed separately. The pixels per unit come off X0/X1/Y0/Y1
              rather than off W and H, so growing the viewBox to make room for
              the numbers cannot silently rescale the ticks under the
              curve. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H}
            sx={(X1-X0)/3} sy={(Y0-Y1)/4} dark={dark} part="lines"/>
          {/* accumulated area 0..x */}
          <polygon points={areaPts} fill={pal.sage} opacity={0.3}/>
          {/* The marginal sliver at x, width dxVis and height f(x): this is
              "the rate", made visible. It is the mechanism the reader is
              asked to predict, so it is withheld until the call is in and
              then arrives as part of the verdict. Before that the picture
              shows only what can be seen without the theorem: the curve, the
              shaded total, and the edge. */}
          {called&&<motion.rect initial={{opacity:0}} animate={{opacity:0.85}} transition={{delay:0.95}}
            x={sx(xVal)} y={sy(f(xVal))}
            width={Math.max(1,sx(xVal+dxVis)-sx(xVal))} height={sy(0)-sy(f(xVal))}
            fill={pal.warm}/>}
          <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
          <line x1={sx(xVal)} y1={10} x2={sx(xVal)} y2={sy(0)}
            stroke={pal.sand} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.8}/>
          <circle cx={sx(xVal)} cy={sy(f(xVal))} r={5} fill={pal.sand} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
          {/* The moving marker caption gets its own row, clear of the
              frame's fixed tick numbers on the line above it. A caption that
              slides horizontally and a row of numbers that does not cannot
              share one strip: they would collide the moment x reached a
              tick. */}
          <text x={sx(xVal)} y={H-6} fontSize={14} fontFamily="DM Mono" fontWeight={700}
            fill={TXT(pal.sand, dark)} textAnchor="middle">x</text>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H}
            sx={(X1-X0)/3} sy={(Y0-Y1)/4} dark={dark} bg={dark?"#110e06":"#fdf8f0"} part="labels"/>
        </svg>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.3rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        {/* Until the reader has committed, the right hand readout says what
            can honestly be seen in the picture, the HEIGHT of the curve at
            the edge. Labelling it "growth rate, f(x)" from the first frame
            hands over the entire theorem in three words and makes the second
            call unmissable. The relabel afterwards is itself part of the
            payoff: same number, new name, earned. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",margin:"0 0 0.5rem"}}>
          <div style={{padding:"0.55rem 0.7rem",borderRadius:9,textAlign:"center",
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700}}>{tr(<>area so far, A(x)</>, <>area finora, A(x)</>)}</div>
            <motion.div key={A(xVal).toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:pal.sageT,fontWeight:800}}>{A(xVal).toFixed(3)}</motion.div>
          </div>
          <div style={{padding:"0.55rem 0.7rem",borderRadius:9,textAlign:"center",
            background:dark?`${pal.warm}18`:`${pal.warm}0c`,border:`1.5px solid ${pal.warm}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.warmT,fontWeight:700}}>
              {called?tr("growth rate of A", "velocità di crescita di A"):tr("curve height, f(x)", "altezza della curva, f(x)")}
            </div>
            <motion.div key={f(xVal).toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:pal.warmT,fontWeight:800}}>{f(xVal).toFixed(3)}</motion.div>
          </div>
        </div>

        {/* THE QUESTIONS USED TO BE DELETED BY THEIR OWN ANSWER. Written
            as {!called ? questions : verdict}, committing unmounted both
            questions, all six options and the reader's two picks, so the
            verdict card landed with nothing to compare itself against. The
            questions stay, locked, with the picks visible, and the verdict
            is appended under them. */}
        <div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55,marginBottom:"0.8rem"}}>{tr(<>
            x is parked at <b style={{color:pal.sandT}}>{X_START.toFixed(2)}</b> and the shaded
            area behind it is <b style={{color:pal.sageT}}>{A(X_START).toFixed(3)}</b>. Say what
            happens when x goes out to <b style={{color:pal.sandT}}>{X_END.toFixed(2)}</b>, twice
            as far along the axis, before you are allowed to move it.
          </>, <>x è fermo a <b style={{color:pal.sandT}}>{X_START.toFixed(2).replace(".", ",")}</b> e l'area ombreggiata dietro è <b style={{color:pal.sageT}}>{A(X_START).toFixed(3).replace(".", ",")}</b>. Di' che cosa succede quando x arriva a <b style={{color:pal.sandT}}>{X_END.toFixed(2).replace(".", ",")}</b>, il doppio più in là sull'asse, prima di poterlo muovere.</>)}</div>
          {[
            {k:"pred",q:tr("1 · What does the shaded area do?", "1 · Che cosa fa l'area ombreggiata?"),v:pred,set:setPred,opts:[
              {v:"double",t:tr(`Doubles, to about ${(2*A(X_START)).toFixed(2)}`, `Raddoppia, a circa ${(2*A(X_START)).toFixed(2).replace(".", ",")}`)},
              {v:"more",t:tr("More than doubles", "Più che raddoppia")},
              {v:"less",t:tr("Less than doubles", "Meno che raddoppia")}]},
            {k:"fast",q:tr("2 · And where is the area gaining fastest?", "2 · E dove l'area cresce più in fretta?"),v:fast,set:setFast,opts:[
              {v:"back",t:tr("Back at x = 0.60", "Indietro a x = 0,60")},
              {v:"out",t:tr("Out at x = 1.20", "Avanti a x = 1,20")},
              {v:"same",t:tr("The same at both", "Uguale in entrambi")}]},
          ].map(({k,q,v,set,opts})=>(
            <div key={k} style={{marginBottom:"0.8rem"}}>
              {/* These are the two questions the whole widget is gated on,
                  so they are set at reading size rather than as uppercase
                  eyebrow labels smaller than the options beneath them. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:pal.ink,lineHeight:1.45,marginBottom:"0.5rem"}}>{q}</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(155px, 100%), 1fr))",gap:"0.5rem"}}>
                {opts.map(o=>{
                  const on=v===o.v
                  return <motion.button key={o.v} whileHover={{y:-2}} whileTap={{scale:0.97}}
                    onClick={()=>set(o.v)}
                    style={{padding:"0.7rem 0.75rem",borderRadius:12,cursor:"pointer",textAlign:"left",
                      border:`2.5px solid ${on?pal.sand:pal.bdr}`,
                      background:on?(dark?`${pal.sand}22`:`${pal.sand}12`):pal.card,
                      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      fontWeight:on?800:600,color:TXT(on?pal.sandT:pal.ink, dark),lineHeight:1.35}}>
                    {o.t}
                  </motion.button>
                })}
              </div>
            </div>
          ))}
          <motion.button whileHover={ready?{y:-2,scale:1.01}:{}} whileTap={ready?{scale:0.98}:{}}
            onClick={()=>{if(!ready||called)return;callTally.mark("call",callOk,true);setCalled(true);playSound(callOk?"correct":"wrong")}}
            disabled={!ready||called}
            style={{width:"100%",padding:"0.95rem",borderRadius:12,
              border:called?`2px solid ${pal.sage}`:"none",
              // ONE DIMMING. A 0.45 opacity over a quiet ink on the border
              // grey measured 2.06:1, and the label of this button while it
              // is off is the sentence saying what unlocks it. The fill
              // already reads as disabled; mutedText keeps the words
              // readable on it at 4.19.
              cursor:(ready&&!called)?"pointer":"default",
              background:called?(dark?`${pal.sage}18`:`${pal.sage}0c`):(ready?pal.ink:pal.bdr),
              color:called?TXT(pal.sage, dark):(ready?TXT(dark?"#181510":"#fff", dark):mutedText(dark)),
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800}}>
            {called?"✓ Committed":ready?tr("Commit, then let x move", "Impegnati, poi lascia muovere x"):tr("Answer both, then commit", "Rispondi a entrambe, poi impegnati")}
          </motion.button>
        </div>
        {called && <>
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.95}}
            style={{padding:"1rem 1.05rem",borderRadius:16,marginBottom:"0.8rem",
              border:`2px solid ${callOk?pal.sage:"#A32D2D"}`,
              background:callOk?(dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.11)"):"rgba(163,45,45,0.1)",
              display:"flex",flexDirection:"column",gap:"0.7rem"}}>
            <Coach mood={callOk?"correct":"wrong"} size={36} showBubble autoSpeak dark={dark}
              message={callOk
                ? tr("Both calls good, and you made them before the picture did.", "Entrambe le risposte giuste, e le hai date prima del disegno.")
                : tr("The sweep has settled it. Now put those two numbers beside what you said.", "Lo scorrimento ha deciso. Ora metti quei due numeri accanto a quello che avevi detto.")}/>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(135px, 100%),1fr))",gap:"0.5rem"}}>
              {[
                {l:"A at 0.60",v:A(X_START).toFixed(3),c:pal.sageT},
                {l:"A at 1.20",v:A(X_END).toFixed(3),c:pal.sageT},
                {l:tr("the ratio", "il rapporto"),v:`×${(A(X_END)/A(X_START)).toFixed(2)}`,c:pal.warmT},
              ].map(({l,v,c})=>(
                <div key={l} style={{borderRadius:12,padding:"0.5rem 0.6rem",textAlign:"center",
                  border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>{l}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:TXT(c, dark)}}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
              Twice the width, <b style={{color:pal.warmT}}>2.64 times the area</b>. The strips you
              added on the way out are taller than the ones you laid down near zero, because the
              curve is higher out there, so every new strip of the same width buys more area than
              the last one did. Which means A cannot climb at a steady speed, and it pins down the
              speed it does climb at: <b style={{color:pal.warmT}}>the height of the curve at the
              edge you are pushing</b>, </>, <>Il doppio della larghezza, <b style={{color:pal.warmT}}>2,64 volte l'area</b>. Le strisce che hai aggiunto andando avanti sono più alte di quelle stese vicino allo zero, perché lì la curva è più in alto, quindi ogni nuova striscia della stessa larghezza aggiunge più area dell'ultima. Il che vuol dire che A non può salire a velocità costante, e fissa la velocità a cui sale: <b style={{color:pal.warmT}}>l'altezza della curva al bordo che stai spingendo</b>, </>)}{f(X_START).toFixed(2)}{tr(<> back at 0.60 and </>, <> indietro a 0,60 e </>)}{f(X_END).toFixed(2)}{tr(<> out
              at 1.20, and nothing else.
            </>, <> avanti a 1,20, e nient'altro.</>)}</div>
          </motion.div>
          <DoPill dark={dark} color={pal.sand} cue="↔">{tr(<>Now drag x anywhere</>, <>Ora trascina x dove vuoi</>)}</DoPill>
          <PiSlider min={0.05} max={2.4} step={0.02} value={xVal} color={pal.sand} dark={dark}
            ariaLabel={tr("x, the right edge of the shaded area", "x, il bordo destro dell'area ombreggiata")}
            readout={`x = ${xVal.toFixed(2)}`}
            onChange={e=>setXVal(Number(e.target.value))}/>
        </>}
      </div>
    </motion.div>

    {/* The theorem card sits below the widget, where it is the name for a
        result the reader has just called and watched settle rather than an
        assertion to be illustrated, and it can therefore close with the
        consequence. */}
    {called&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1.1rem",
        border:`2px solid ${pal.warm}`,
        boxShadow:dark?`0 6px 26px ${pal.warm}3a`:`0 6px 20px ${pal.warm}22`}}>
      <div style={{background:pal.warmF,padding:"0.6rem 1.15rem",display:"flex",
        alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.4rem"}}>
        {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>FTC, part 1</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:"rgba(255,255,255,0.92)",fontWeight:700}}>the name for what you just watched</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>TFC, parte 1</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:"rgba(255,255,255,0.92)",fontWeight:700}}>il nome di quello che hai appena visto</span></>)}
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.15rem",background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em",
          marginBottom:"0.7rem"}}>
          <span style={{color:pal.sageT}}>d/dx</span>[∫₀ˣ f(t) dt] = <span style={{color:pal.warmT}}>f(x)</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.72,marginBottom:"0.7rem"}}>{tr(<>
          Nudge x forward by a hair dx and A picks up that orange sliver,
          <b style={{color:pal.warmT}}> f(x)·dx</b> of new area. Divide by dx and you have the rate
          A is growing at. The sliver is really f(c)·dx for some c inside that hair, and as the
          hair closes up c is squeezed onto x, so the rate becomes exactly f(x) provided f has no
          jump there. Continuity is doing quiet work in this step. That is why the
          panel above stopped calling that number a height and started calling it a speed.
        </>, <>Sposta x in avanti di un capello dx e A raccoglie quella fettina arancione,<b style={{color:pal.warmT}}> f(x)·dx</b> di area nuova. Dividi per dx e hai la velocità a cui cresce A. La fettina è in realtà f(c)·dx per qualche c dentro quel capello, e quando il capello si chiude c viene schiacciato su x, quindi la velocità diventa esattamente f(x) purché f non abbia salti lì. In questo passaggio la continuità lavora in silenzio. È per questo che il pannello qui sopra ha smesso di chiamare quel numero un'altezza e ha cominciato a chiamarlo una velocità.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          {tr(<><b style={{color:pal.sageT}}>So the two trades are inverse.</b> Accumulating undoes
          differentiating, so every antiderivative you will ever learn is a derivative rule read
          right to left.
        </>, <><b style={{color:pal.sageT}}>Quindi i due mestieri sono inversi.</b> Accumulare disfa il derivare, quindi ogni primitiva che imparerai è una regola di derivazione letta da destra a sinistra.</>)}</div>
        {/* PART 2 WAS THE SECOND HALF OF THAT PARAGRAPH, four sentences of
            argument run together with a <br/><br/> in the middle of them. It
            is three steps, so it is three steps, each on its own line with
            the line of mathematics it earns. */}
        <div style={{marginTop:"0.8rem",padding:"0.9rem 1.05rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sage}`,
          background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,
            marginBottom:"0.5rem"}}>{tr(<>and that is part 2, in three lines</>, <>ed ecco la parte 2, in tre righe</>)}</div>
          <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Call A(x) the area from a up to x. You have just watched <b>A′ = f</b>, so A is an
            antiderivative, and any other one F differs from it by a constant. A(a) is the area
            from a to a, which is nothing.
          </>, <>Chiama A(x) l'area da a fino a x. Hai appena visto che <b>A′ = f</b>, quindi A è una primitiva, e qualunque altra F differisce da lei per una costante. A(a) è l'area da a ad a, cioè niente.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.6vw,1.55rem)",
            fontWeight:800,color:TXT(pal.sageT, dark),lineHeight:1.4,marginTop:"0.6rem",
            overflowWrap:"anywhere"}}>
            ∫ₐᵇ f = A(b) − A(a) = F(b) − F(a)
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.65,marginTop:"0.5rem"}}>{tr(<>
            The constant cancels in the subtraction, which is why any antiderivative will do.
          </>, <>La costante si cancella nella sottrazione, ed è per questo che va bene qualunque primitiva.</>)}</div>
        </div>
      </div>
    </motion.div>}

      </>},
      {cue:tr("Now the formula you will actually compute with", "Ora la formula con cui calcolerai davvero"), node:<>
    {/* ∫ₐᵇf = F(b) − F(a) is the formula every later slide and every
        practice question actually runs on, so it gets its own banded card at
        hero size, with what it MEANS underneath (not a restatement of its
        symbols) and a line on when you reach for it and what it buys. Part 1
        at hero size and Part 2 as a clause inside one grey 1.15rem paragraph
        gives the weight to the wrong half. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${pal.sage}`,
        boxShadow:dark?`0 6px 26px ${pal.sage}3a`:`0 6px 20px ${pal.sage}22`}}>
      <div style={{background:pal.sageF,padding:"0.6rem 1.15rem",display:"flex",
        alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.4rem"}}>
        {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>FTC, part 2</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>TFC, parte 2</span></>)}
        {/* The beat's cue above this card already reads "now the formula you
            will actually compute with", so this banner said it again, two
            lines later and in the same words. */}
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:"rgba(255,255,255,0.9)",fontWeight:700}}>no slivers, no limits, one subtraction</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:"rgba(255,255,255,0.9)",fontWeight:700}}>niente fettine, niente limiti, una sottrazione</span></>)}
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.15rem",background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
        <div className="kaus-nowrap-wide" style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,7.4vw,2.3rem)",
          fontWeight:800,color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.02em",
          marginBottom:"0.7rem"}}>
          ∫ₐᵇ f(x) dx = F(b) − F(a)
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginBottom:"0.7rem"}}>{tr(<>
          An infinite sum, replaced by <span style={{color:pal.sageT}}>one subtraction</span>.
        </>, <>Una somma infinita, sostituita da <span style={{color:pal.sageT}}>una sottrazione</span>.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(165px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.75rem"}}>
          {[
            {n:"1",t:tr("Find any F with F′ = f", "Trova una F qualsiasi con F′ = f"),s:tr("Any one will do. Two antiderivatives differ by a constant, and the constant cancels in the subtraction.", "Va bene una qualsiasi. Due primitive differiscono per una costante, e la costante si cancella nella sottrazione.")},
            {n:"2",t:tr("Evaluate at both ends", "Calcola in entrambi gli estremi"),s:tr("F(b), then F(a). Two numbers, no limits, no rectangles.", "F(b), poi F(a). Due numeri, niente limiti, niente rettangoli.")},
            {n:"3",t:tr("Subtract", "Sottrai"),s:tr("F(b) − F(a) is the exact area, not an approximation to it.", "F(b) − F(a) è l'area esatta, non un'approssimazione.")},
          ].map(({n,t,s})=>(
            <div key={n} style={{borderRadius:12,padding:"0.6rem 0.8rem",
              border:`1.5px solid ${pal.sage}66`,background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.6)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.2rem"}}>{n} · {t}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.55}}>{s}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          {tr(<><b style={{color:pal.sageT}}>What it buys you:</b> slicing is honest but hopeless by
          hand, since exactness wants infinitely many rectangles. Part 2 says you never take
          that limit again, because somebody already took it when they differentiated F.{" "}
          <b style={{color:pal.sageT}}>Use it whenever you can name an antiderivative.</b></>, <><b style={{color:pal.sageT}}>Che cosa ci guadagni:</b> affettare funziona, ma a mano è senza speranza, perché l'esattezza vuole infiniti rettangoli. La parte 2 dice che non passerai mai più a quel limite, perché qualcuno l'ha già fatto quando ha derivato F. <b style={{color:pal.sageT}}>Usala ogni volta che sai nominare una primitiva.</b></>)}
        </div>
      </div>
    </motion.div>
      </>},
      {cue:tr("Work one all the way through", "Svolgine uno fino in fondo"), node:<>
    {/* Worked example */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.4)":"0 4px 22px rgba(0,0,0,0.1)"}}>
      <div style={{background:dark?"#141008":"#f5f0e8",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,fontWeight:700}}>{tr(<>
        Watch it work: ∫₀² (x²/2 + 1/2) dx
      </>, <>Guardalo lavorare: ∫₀² (x²/2 + 1/2) dx</>)}</div>

      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* The heading above says which integral is being worked. This
            frame is the one that shows what the two limits a and b actually
            cut out of the plane: one region, bounded left and right by two
            vertical edges and above by the curve. The arithmetic below
            evaluates it; the picture says what is being evaluated. */}
        <svg role="img" aria-label={phase>=1
          ?tr("The same curve on a numbered frame, with the region beneath it between the two limits a equals 0 and b equals 2 shaded, bounded on the left and right by vertical edges standing on the axis and above by the curve itself.", "La stessa curva su un riquadro numerato, con la regione sotto di essa tra i due estremi a uguale 0 e b uguale 2 ombreggiata, delimitata a sinistra e a destra da bordi verticali che poggiano sull'asse e in alto dalla curva stessa.")
          :tr("The same curve on a numbered frame, nothing shaded yet: the limits a equals 0 and b equals 2 have still to be marked on it.", "La stessa curva su un riquadro numerato, ancora senza niente di ombreggiato: gli estremi a uguale 0 e b uguale 2 devono ancora essere segnati.")}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* This second plot shares sx/sy with the one above, so its
              hand-drawn frame is pinned to the same X0/X1/Y0 constants rather
              than to W and H. A vertical axis running to a hardcoded H−18
              would hang 10px below the floor with the taller viewBox. */}
          {[0,1,2,3].map(y=>(
            <line key={y} x1={sx(0)} y1={sy(y)} x2={X1} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>
          ))}
          <line x1={sx(0)} y1={sy(0)} x2={X1} y2={sy(0)} stroke={dark?"#6a5a38":"#c8b090"} strokeWidth={2}/>
          <line x1={sx(0)} y1={10} x2={sx(0)} y2={sy(0)} stroke={dark?"#6a5a38":"#c8b090"} strokeWidth={1.5}/>

          {phase>=1&&(()=>{
            const p=[]
            for(let i=0;i<=60;i++){const xv=i/60*2;p.push(`${sx(xv).toFixed(1)},${sy(f(xv)).toFixed(1)}`)}
            p.push(`${sx(2).toFixed(1)},${sy(0).toFixed(1)}`)
            p.push(`${sx(0).toFixed(1)},${sy(0).toFixed(1)}`)
            return <motion.polygon points={p.join(" ")} fill={pal.sage} opacity={0.3}
              initial={{opacity:0}} animate={{opacity:0.3}}/>
          })()}

          <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
          <text x={sx(2.4)} y={sy(f(2.4))-8} fontSize={14} fontFamily="Fraunces,serif"
            fill={TXT(pal.warm, dark)} fontWeight={700}>f(x)</text>

          {phase>=1&&<>
            <line x1={sx(2)} y1={10} x2={sx(2)} y2={sy(0)}
              stroke={pal.sage} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.7}/>
            {/* Pinned 14px under the axis rather than to the now taller
                bottom edge, so a and b read as captions on the axis instead
                of floating in the strip below it. */}
            <text x={sx(2)} y={sy(0)+14} fontSize={13} fontFamily="DM Mono"
              fill={TXT(pal.sage, dark)} textAnchor="middle" fontWeight={700}>b=2</text>
          </>}
          <text x={sx(0)} y={sy(0)+14} fontSize={13} fontFamily="DM Mono"
            fill={dark?"#9a8a68":"#8a7a60"} textAnchor="middle">a=0</text>
          {[1,2,3].map(y=>(
            <text key={y} x={20} y={sy(y)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#9a8a68":"#8a7a60"} textAnchor="end">{y}</text>
          ))}
        </svg>
      </div>

      <div className="kaus-cardx" style={{padding:"0.9rem 1.2rem",
        background:dark?"rgba(0,0,0,0.15)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${pal.bdr}`}}>
        <AnimatePresence mode="wait">
          <motion.div key={phase} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            exit={{opacity:0}}>
            {phase===0&&<>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>{tr(<>
                First you need an F whose derivative is f(x) = x²/2 + 1/2:
                <br/></>, <>Prima ti serve una F la cui derivata sia f(x) = x²/2 + 1/2:<br/></>)}
                {/* F is what this whole example is built to produce, so it
                    is not set smaller than the line asking for it. */}
                {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                  color:pal.warmT,fontWeight:800,lineHeight:1.6}}>F(x) = x³/6 + x/2</span>
                <br/>
                <span style={{color:pal.ink2,fontSize:"1.2rem"}}>
                  Verify: F′(x) = x²/2 + 1/2 = f(x) ✓
                </span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                  color:pal.warmT,fontWeight:800,lineHeight:1.6}}>F(x) = x³/6 + x/2</span><br/><span style={{color:pal.ink2,fontSize:"1.2rem"}}>Verifica: F′(x) = x²/2 + 1/2 = f(x) ✓</span></>)}
              </div>
              <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                onClick={()=>setPhase(1)}
                style={{background:pal.warmF,border:"none",borderRadius:12,
                  padding:"0.6rem 1.3rem",color:"#fff",fontSize:"1.03rem",
                  fontWeight:700,cursor:"pointer"}}>{tr(<>
                Evaluate at a and b →
              </>, <>Calcola in a e in b →</>)}</motion.button>
            </>}
            {phase===1&&<>
              <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.8rem"}}>
                {[
                  {l:"F(2) =",r:"8/6 + 1 = 7/3"},
                  {l:"F(0) =",r:"0"},
                  {l:"F(2) − F(0) =",r:"7/3 ≈ 2.333 ✓"},
                ].map(({l,r},i)=>(
                  <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                    transition={{delay:i*0.1}}
                    style={{display:"grid",gridTemplateColumns:"130px 1fr",
                      gap:"0.5rem",alignItems:"baseline"}}>
                    {/* Part 2 actually being carried out, the payoff of the
                        example, so both columns are set above the smallest
                        text on the slide. */}
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                      color:pal.sageT,fontWeight:700}}>{l}</span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:i===2?"1.35rem":"1.2rem",
                      color:TXT(i===2?pal.warmT:pal.ink, dark),fontWeight:i===2?800:500}}>{r}</span>
                  </motion.div>
                ))}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.8}}>{tr(<>
                The shaded area is exactly <strong style={{color:pal.warmT}}>7/3</strong>.
                Two evaluations and a subtraction. That is the computation, and it is exact.
              </>, <>L'area ombreggiata è esattamente <strong style={{color:pal.warmT}}>7/3</strong>. Due calcoli e una sottrazione. Questo è il calcolo, ed è esatto.</>)}</div>
            </>}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>

    {/* A real topic label, the given and the asked-for split apart, and a
        coachTip naming the exact trap the three wrong options are built from:
        evaluating f instead of F, or forgetting to divide. */}
    {/* `trap`: three of the four options are near misses built from real
        slips, which is exactly what the flavour is for. */}
    {/* The tip names what makes the four options hard to separate and leaves
        every one of them alive. A tip that walks a step of the work, such as
        noting that the division by three inside F travels with every value F
        hands back, eliminates an option before the options are read. See
        _EXPLANATION_STANDARD.md. */}
    <MCQ dark={dark} topic={tr("Evaluating F, not f", "Calcolare F, non f")}
      accent={pal.sage}
      flavour="trap"
      /* The tip used to say three of the four were "clean numbers". Three of
         them are whole and one is a fraction, so it named the answer without
         anybody doing the integral. What it says now is the criterion, not
         the shape of the answer. */
      coachTip={tr("All four are correct arithmetic. They differ in which function got evaluated. And in whether both ends were used.", "Sono tutte e quattro aritmetica corretta. Differiscono per quale funzione è stata calcolata. E per se sono stati usati entrambi gli estremi.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.6rem"}}>
          {["f(x) = x²","F(x) = x³/3","F′ = f ✓"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.2,marginBottom:"0.4rem"}}>∫₁³ x² dx</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          The antiderivative is handed to you. What is the <b style={{color:pal.sageT}}>integral</b>?
        </>, <>La primitiva ti è data. Quanto vale l'<b style={{color:pal.sageT}}>integrale</b>?</>)}</div>
      </>}
      /* "26/3 ≈ 8.67" was the only option carrying a decimal, which made it
         the odd one out before it was read. */
      options={["26/3","9 − 1 = 8","3³ − 1³ = 26","27/3"]}
      wrongNotes={[
        null,
        tr("Those are f(3) and f(1), the original function. The endpoints go into F, the antiderivative, never back into f.", "Quelli sono f(3) e f(1), la funzione originale. Gli estremi vanno in F, la primitiva, mai di nuovo in f."),
        tr("The cubes are right and the division by 3 was dropped. F is x³/3, so each endpoint carries that 3 underneath it.", "I cubi sono giusti ed è sparita la divisione per 3. F è x³/3, quindi ogni estremo porta quel 3 sotto."),
        tr("That is F(3) on its own. The lower endpoint still has to come off: the integral is F(3) − F(1).", "Questo è F(3) da solo. L'estremo inferiore va ancora tolto: l'integrale è F(3) − F(1)."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>F(3) = <strong>27/3</strong> and F(1) = <strong>1/3</strong>, so the integral is <strong>26/3</strong>.</>, <>F(3) = <strong>27/3</strong> e F(1) = <strong>1/3</strong>, quindi l'integrale è <strong>26/3</strong>.</>)}</>,
          <>{tr(<>Two evaluations and one subtraction replaced an infinite sum.</>, <>Due calcoli e una sottrazione hanno sostituito una somma infinita.</>)}</>,
        ]}/>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"9 − 1", read:tr("evaluated f, the original function and not F.", "ha calcolato f, la funzione originale e non F.") },
          { term:"26", read:tr("dropped the /3, the division that F carries having gone missing.", "ha perso il /3, la divisione che F porta con sé è sparita.") },
          { term:"27/3", read:tr("lost the lower limit, F(a) never having been subtracted.", "ha perso l'estremo inferiore, F(a) non è mai stato sottratto.") },
        ]}/>
      </>}
      takeaway={<>{tr(<>Part 2 only ever fails you in one place: substituting into the wrong function, or dropping the lower endpoint. The integration itself is finished the moment you have F.</>, <>La parte 2 ti tradisce solo in un punto: sostituire nella funzione sbagliata, o perdere l'estremo inferiore. L'integrazione vera e propria è finita nel momento in cui hai F.</>)}</>}
      hint={tr("Two functions are sitting in the chips above and only one of them is allowed anywhere near the endpoints. Pick that one, feed it 3, feed it 1, and then decide what to do with the pair it hands back.", "Nelle etichette qui sopra ci sono due funzioni e solo una può avvicinarsi agli estremi. Scegli quella, dalle 3, dalle 1, e poi decidi che cosa fare con la coppia che ti restituisce.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("9 and 1 are 3² and 1², which is f, not F. The division by 3 that F carries never appears in that answer.", "9 e 1 sono 3² e 1², cioè f, non F. La divisione per 3 che porta F non compare mai in quella risposta."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here saying the result is found with two evaluations and
          one subtraction: that is the explanation's own second step verbatim,
          and the inverse-operations idea beside it is what the card opening
          the slide already says. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("FTC: ∫ₐᵇf = F(b)−F(a) · d/dx[∫ₐˣf] = f(x)", "TFC: ∫ₐᵇf = F(b)−F(a) · d/dx[∫ₐˣf] = f(x)")}/>
      <Next dark={dark} onClick={next} label={tr("Every derivative rule, backwards →", "Ogni regola di derivazione, al contrario →")}/>
    </motion.div>}
      </>},
    ]}/>
  </>
}

function Int_S4({next,dark}){
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  // A SET, NOT ONE INDEX. These accordions were single-select, so opening
  // the next card closed the one you had just read, which is the app's
  // oldest rule broken by one line of state.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePick=i=>setPicked(p=>{const n=new Set(p); n.has(i)?n.delete(i):n.add(i); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const rules=[
    {f:"xⁿ",   F:"xⁿ⁺¹/(n+1) + C", col:"#d04808",
     note:tr("Power rule reversed. Raise exponent by 1, divide by the new exponent. Works for any n ≠ −1.", "La regola della potenza al contrario. Alza l'esponente di 1, dividi per il nuovo esponente. Funziona per ogni n ≠ −1."),
     ex:"∫x³ dx = x⁴/4 + C"},
    // The reason the exception exists leads, because it is the shorter route
    // and makes the rest follow; naming the case first and giving the rule
    // second puts them the wrong way round.
    {f:"1/x",  F:"ln|x| + C",        col:"#7050d0",
     note:tr("The one exponent the power rule cannot touch: raise −1 by one and you land on 0, and then the rule wants you to divide by it. So this case needs a rule of its own, and d/dx[ln x]=1/x is that rule. For x<0 write ln(−x): the chain rule gives (−1)/(−x) = 1/x, the same answer, so the single expression ln|x| covers both signs.", "L'unico esponente che la regola della potenza non può toccare: alza −1 di uno e arrivi a 0, e poi la regola vuole che tu divida per quello. Quindi questo caso ha bisogno di una regola sua, e d/dx[ln x]=1/x è quella regola. Per x<0 scrivi ln(−x): la regola della catena dà (−1)/(−x) = 1/x, la stessa risposta, quindi l'unica espressione ln|x| copre entrambi i segni."),
     ex:"∫(1/x) dx = ln|x| + C"},
    {f:"eˣ",   F:"eˣ + C",           col:pal.sage,
     note:tr("My favourite one. eˣ is its own derivative and its own antiderivative, so nothing happens to it at all.", "La mia preferita. eˣ è la propria derivata e la propria primitiva, quindi non le succede proprio niente."),
     ex:"∫eˣ dx = eˣ + C"},
    {f:"sin x",F:"−cos x + C",        col:"#c03050",
     note:tr("d/dx[−cos x] = sin x. That minus sign is the whole rule, and it’s the first thing everyone drops.", "d/dx[−cos x] = sin x. Quel segno meno è tutta la regola, ed è la prima cosa che tutti perdono."),
     ex:tr("∫sin x dx = −cos x + C", "∫sin x dx = −cos x + C")},
    {f:"cos x",F:"sin x + C",         col:"#2060c0",
     note:tr("d/dx[sin x] = cos x. The trig derivatives run in a loop: sin→cos→−sin→−cos→sin. Four steps and you are exactly where you began, which is why this table never needs a fifth line.", "d/dx[sin x] = cos x. Le derivate trigonometriche girano in tondo: sin→cos→−sin→−cos→sin. Quattro passi e sei esattamente dove eri partito, ed è per questo che questa tabella non ha mai bisogno di una quinta riga."),
     ex:tr("∫cos x dx = sin x + C", "∫cos x dx = sin x + C")},
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Every derivative rule you own, read right to left. The only genuinely new thing here is the + C, and it is not decoration.", "Ogni regola di derivazione che hai, letta da destra a sinistra. L'unica cosa davvero nuova qui è il + C, e non è decorazione.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">{tr(<>Antiderivatives</>, <>Primitive</>)}</SlideEyebrow>

      {/* Hook: typographic, no dark box */}
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          Every derivative rule runs in reverse.
        </>, <>Ogni regola di derivazione funziona al contrario.</>)}</div>
        {/* THE THREAD: opens from what the last slide left behind. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          The theorem says: to total a rate, find a function whose rate it <i>is</i>. So the
          whole job turns into one question. Given f, which function had f as its slope? You
          already know every forward answer there is.
        </>, <>Il teorema dice: per fare il totale di un tasso, trova una funzione di cui quello <i>è</i> il tasso. Quindi tutto il lavoro si riduce a una domanda. Data f, quale funzione aveva f come pendenza? Ogni risposta in avanti la conosci già.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          fontWeight:600,color:pal.ink,lineHeight:1.8}}>{tr(<>
          The antiderivative F(x) of f(x) is any function whose derivative is f.
        </>, <>La primitiva F(x) di f(x) è qualunque funzione la cui derivata sia f.</>)}</div>
      </div>

      {/* The object this slide is about, at hero size. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.7rem"}}>
        ∫ f(x) dx = F(x) <span style={{color:TXT("#7050d0", dark)}}>+ C</span>
      </div>

      {/* The three curves are drawn, stacked, with their tangents at the
          same x: three different functions, one identical slope. "+C, because
          x², x²+5 and x²−12 all have the same derivative" is otherwise a
          claim with nothing on screen backing it, and the picture is the
          argument. */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.5rem",
        border:`2px solid #7050d055`,background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.04)"}}>
        {/* The comment above says it: this picture IS the argument for the
            plus C. Three curves of the same shape at three heights, and the
            three sticks laid on them at the same x all leaning identically.
            Said in words the claim is a thing to believe; drawn, the three
            parallel sticks settle it. */}
        <svg ref={figRef} role="img" aria-label={tr("Three identical curves stacked one above another on a numbered frame, the same shape lifted to three different heights, labelled x squared plus 4, x squared, and x squared minus 2. A short straight stick rests on each curve at the same x, and all three sticks lean at exactly the same angle.", "Tre curve identiche impilate una sopra l'altra su un riquadro numerato, la stessa forma sollevata a tre altezze diverse, etichettate x al quadrato più 4, x al quadrato, e x al quadrato meno 2. Un breve bastoncino dritto poggia su ogni curva alla stessa x, e tutti e tre sono inclinati esattamente dello stesso angolo.")}
          viewBox="0 0 300 178" width="100%" style={{display:"block"}}>
          {/* This picture's entire argument is "+4 lifts it by four, −2
              drops it by two", which is unreadable without a y axis to
              measure the lift against. The mapping lives in the IIFE below
              (150 + x·52, 116.4 − y·12.8), so those pixel-per-unit numbers
              are handed to the frame directly. */}
          {/* The x pitch is 52px per unit, and against a 26px minimum the
              frame labels every half unit: "−2.5" and "−2" land 26px apart
              in a face that needs about 28, and the numbers run into each
              other. The vertical scale is what this picture is measured
              against anyway, so only x is widened. */}
          {/* 44 bought whole units, and the "1" that came with them printed at
              (202, 132), straight on top of the lowest curve at −1 and the
              orange tangent crossing it there: the halo blanked a bite out of
              both. 60 takes the pitch to one label every two units, so the
              only numbers left are −2, 0 and 2, where the lowest curve runs
              40px higher than the number row. The tangency markers stand at
              x = 1.3 and are read off the curves, not off a tick. */}
          <Axes ox={150} oy={116.4} W={300} H={166} sx={52} sy={12.8} minPxX={60} dark={dark} part="lines"/>
          {/* The one thing this picture exists to say is that C moves a curve
              up or down and does nothing whatever to its slope, so the three
              curves separate out of a single parabola on entry, tangents
              already drawn and staying visibly parallel the whole way. Three
              curves already apart on arrival put the claim on display instead
              of letting it happen in front of the reader. */}
          {(()=>{
            const sxc=v=>150+v*52, syc=v=>116.4-v*12.8
            const SHIFTS=[{c:4,lab:"x²+4"},{c:0,lab:"x²"},{c:-2,lab:"x²−2"}]
            // THE TANGENCY POINT SAT ON A TICK LABEL. At x = 1.1 the marker
            // on x²−2 lands at (207, 126) and the frame prints its "1" at
            // (202, 132), so the dot and the digit shared pixels. At 1.3 the
            // marker clears the label by six, and nothing the picture argues
            // depends on which x the three sticks stand at.
            const xt=1.3, slope=2*xt
            return SHIFTS.map(({c,lab},i)=>{
              const pts=[]
              for(let k=0;k<=40;k++){
                const xv=-2+k/40*4, yv=xv*xv+c
                pts.push(`${k===0?"M":"L"}${sxc(xv).toFixed(1)},${syc(yv).toFixed(1)}`)
              }
              const y0=xt*xt+c
              return <motion.g key={i}
                initial={{y:c*12.8,opacity:c===0?1:0}} animate={{y:0,opacity:1}}
                transition={{delay:0.45+i*0.14,type:"spring",stiffness:90,damping:17}}>
                <path d={pts.join(" ")} fill="none" stroke="#7050d0" strokeWidth={2.4}
                  opacity={0.85} strokeLinecap="round"/>
                <line x1={sxc(xt-0.62)} y1={syc(y0-slope*0.62)} x2={sxc(xt+0.62)} y2={syc(y0+slope*0.62)}
                  stroke={pal.warm} strokeWidth={2.6} strokeLinecap="round"/>
                <circle cx={sxc(xt)} cy={syc(y0)} r={3.6} fill="#7050d0"/>
                {/* At the left end the names sat INSIDE the stack: "x²−2",
                    printed above its own curve, landed on the middle
                    parabola and its halo cut the middle curve into two
                    fragments, which is the one thing a picture of three
                    unbroken curves cannot afford. The curves stop at x = 2,
                    so the strip to the right of that is empty at every
                    height: each name now starts there, level with the end of
                    its own curve, over nothing at all. */}
                <text {...figHalo(dark?"#110e06":"#f9f8fd", 6)}
                  x={sxc(2)+5} y={Math.max(14,syc(4+c)-6)} fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono"
                  fill={TXT("#7050d0", dark)} fontWeight={700}>{lab}</text>
              </motion.g>
            })
          })()}
          {/* Numbers last: the three parabolas crossed "−1" and "1" on the
              x axis, and the caption below sat on the "−2.5" tick. The
              caption is lifted clear of the tick row as well. */}
          <Axes ox={150} oy={116.4} W={300} H={166} sx={52} sy={12.8} minPxX={60} dark={dark}
            part="labels" bg={dark?"#110e06":"#f9f8fd"}/>
          {/* y=163 put the caption’s cap height straight through the
              −2.5 tick label. The frame gains twelve units of margin and the
              caption sits in them, clear of every number on the axis. */}
          <text {...figHalo(dark?"#110e06":"#f9f8fd")} x={150} y={174} fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono" fill={TXT(pal.warm, dark)}
            fontWeight={700} textAnchor="middle">{tr(<>same slope 2x, every time</>, <>stessa pendenza 2x, ogni volta</>)}</text>
        </svg>
      </div>
      {/* THE OBSERVATION, ITS PROOF AND ITS ONE EXCEPTION WERE ONE 79-WORD
          PARAGRAPH. The middle of it is a three-line argument, and prose
          hides the fact that it IS an argument, so a reader skims past the
          only part of the slide that answers why it is a constant and not
          something else. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.5rem"}}>{tr(<>
        Three different functions, three identical tangents. Drop the{" "}
        <strong style={{color:TXT("#7050d0", dark)}}>+C</strong> and you silently discard
        infinitely many valid answers.
      </>, <>Tre funzioni diverse, tre tangenti identiche. Lascia cadere il <strong style={{color:TXT("#7050d0", dark)}}>+C</strong> e butti via in silenzio infinite risposte valide.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.15rem"}}>{tr(<>
        And what is missing is <em>exactly</em> a constant, never anything else:
      </>, <>E quello che manca è <em>esattamente</em> una costante, mai nient'altro:</>)}</div>
      <ExSteps dark={dark} accent="#7050d0" steps={[
        <>{tr(<>If F′ = G′, then (F − G)′ = 0.</>, <>Se F′ = G′, allora (F − G)′ = 0.</>)}</>,
        <>{tr(<>A function with zero slope across an unbroken stretch cannot change
          value over it.</>, <>Una funzione con pendenza zero su un tratto senza interruzioni non può cambiare valore su di esso.</>)}</>,
        <>{tr(<>So F − G is a number there, and nothing more.</>, <>Quindi lì F − G è un numero, e nient'altro.</>)}</>,
      ]}/>
      <ExNote dark={dark} accent="#7050d0" label={tr("Unbroken matters", "Senza interruzioni conta")}>{tr(<>
        1/x lives on two separate pieces, and it is allowed a different constant
        on each one.
      </>, <>1/x vive su due pezzi separati, e su ciascuno può avere una costante diversa.</>)}</ExNote>
      <div style={{height:"1.2rem"}}/>

      {/* Three notation chips: horizontal, colorful */}
      <div style={{display:"flex",gap:"0.5rem",marginBottom:"1.2rem",flexWrap:"wrap"}}>
        {[
          {sym:"∫ f(x) dx", desc:tr("indefinite integral", "integrale indefinito"), col:pal.warm},
          {sym:"+ C",        desc:tr("constant of integration", "costante di integrazione"), col:"#7050d0"},
          {sym:"F′(x)=f(x)", desc:tr("F is an antiderivative of f", "F è una primitiva di f"), col:pal.sage},
        ].map(({sym,desc,col})=>(
          <div key={sym} style={{
            // 90 was narrower than "antiderivative" at 1.25rem, so the third
            // chip ran its own word into its border while the middle one
            // wrapped over four ragged lines.
            flex:"1 1 150px",minWidth:150,
            borderRadius:12,padding:"0.7rem 0.9rem",
            border:`2px solid ${col}44`,
            background:dark?`${col}12`:`${col}08`,
            textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(col, dark),fontWeight:700,marginBottom:"0.3rem"}}>{sym}</div>
            {/* Set above 0.98rem, which is under the floor for anything a
                learner is meant to read. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,lineHeight:1.45}}>{desc}</div>
          </div>
        ))}
      </div>
    </motion.div>

      </>},
      {cue:tr("Tap each rule and see where it comes from", "Tocca ogni regola e guarda da dove viene"), node:<>
    {/* Five rule cards: vibrant colored borders */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,
      marginBottom:"0.5rem"}}>{tr(<>
      These five cover almost everything you’ll meet.
    </>, <>Queste cinque coprono quasi tutto quello che incontrerai.</>)}</div>
    <DoPill dark={dark} color={pal.warm} cue="▾" center={false}>{tr(<>Tap a rule</>, <>Tocca una regola</>)}</DoPill>
    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {/* Openable only by click, like its twin in Derivatives. Same fix: a
          card that opens is a button, with the role, a stop in the tab order,
          Enter and Space, and a name that says which rule it is. */}
      {rules.map(({f,F,col,note,ex},i)=>(
        <motion.div key={f}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.04*i}}
          role="button" tabIndex={0} aria-expanded={picked.has(i)}
          aria-label={tr(`${f}: open where its antiderivative comes from`, `${f}: apri da dove viene la sua primitiva`)}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();e.currentTarget.click()}}}
          onClick={()=>{
            const opening = !picked.has(i)
            togglePick(i)
            // Five antiderivatives read as five things to memorise. Each of
            // them is really one derivative read backwards, and the one that
            // is NOT is the interesting one, so Pi names which is which.
            if(opening) coachSay(f==="1/x"?"challenge":"idle",
              f==="xⁿ"   ? tr("Differentiating drops the power by one, so going back puts it up by one. The division is there to cancel what the power rule would have multiplied in.", "Derivare abbassa la potenza di uno, quindi tornare indietro la alza di uno. La divisione c'è per annullare quello che la regola della potenza avrebbe moltiplicato.")
              : f==="1/x"  ? tr("This is the odd one out. The power rule would need n = −1 and then divide by zero, so the answer had to come from somewhere else entirely: ln.", "Questa è quella diversa dalle altre. La regola della potenza avrebbe bisogno di n = −1 e poi dividerebbe per zero, quindi la risposta doveva venire da tutt'altra parte: ln.")
              : f==="eˣ"   ? tr("The function that is its own derivative is also its own antiderivative. Nothing to remember here, which is exactly why e is worth having.", "La funzione che è la propria derivata è anche la propria primitiva. Niente da ricordare qui, ed è esattamente per questo che vale la pena avere e.")
              : f==="sin x"? tr("Differentiating cosine hands you a minus you did not ask for, so undoing it has to put one back. Watch which of the two cards needs it.", "Derivare il coseno ti dà un meno che non avevi chiesto, quindi disfarlo deve rimetterne uno. Guarda quale delle due schede ne ha bisogno.")
              :              tr("No minus on this one, and that asymmetry is the whole reason the previous rule needs one.", "Niente meno su questa, e quell'asimmetria è tutta la ragione per cui la regola precedente ne ha bisogno."))
          }}
          style={{borderRadius:12,cursor:"pointer",overflow:"hidden",
            border:`2px solid ${picked.has(i)?col:`${col}50`}`,
            background:picked.has(i)?dark?`${col}15`:`${col}09`:"transparent",
            boxShadow:picked.has(i)?dark?`0 4px 20px ${col}44`:`0 4px 14px ${col}25`:"none",
            transition:"all 0.2s"}}>
          {/* Rule row */}
          <div style={{padding:"0.65rem 1rem",gap:"0.6rem",
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{display:"flex",gap:"0.8rem",alignItems:"center",flexWrap:"wrap",minWidth:0}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:pal.ink2,minWidth:62}}>∫ {f} dx</span>
              <span style={{color:pal.ink2,fontSize:"1.03rem"}}>→</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:TXT(col, dark),fontWeight:700}}>{F}</span>
            </div>
            <span style={{color:TXT(col, dark),fontSize:"0.93rem",flexShrink:0,
              transform:picked.has(i)?"rotate(180deg)":"rotate(0)",
              transition:"transform 0.25s",display:"inline-block"}}>▼</span>
          </div>
          {/* Expanded detail */}
          {picked.has(i)&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{padding:"0.5rem 1rem 0.8rem",
                borderTop:`1px solid ${col}30`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.75,marginBottom:"0.4rem"}}>{note}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:700}}>{ex}</div>
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

      </>},
      {cue:tr("What turns five rules into every polynomial", "Che cosa trasforma cinque regole in ogni polinomio"), node:<>
    {/* Linearity is what turns five rules into every polynomial you will
        ever meet, and it is taught here, before it is needed, with the reason
        it is true rather than just its statement. A formula that appears only
        inside the congratulation box, which renders after the question below
        has been answered correctly, has not been taught at all. */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>{tr(<>
        The rule that multiplies the other five
      </>, <>La regola che moltiplica le altre cinque</>)}</div>
      <div className="kaus-nowrap-wide" style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem,5.5vw,2.3rem)",
        fontWeight:800,color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.6rem"}}>
        ∫[a·f + b·g] dx = a∫f dx + b∫g dx
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.55rem"}}>{tr(<>
        Integration splits across plus signs, and constants walk straight out of it.
      </>, <>L'integrazione si divide attraverso i segni più, e le costanti ne escono dritte.</>)}</div>
      <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>{tr(<>
        Not a new fact, just slicing showing through. A slice of a sum is the slice of one plus
        the slice of the other, and order does not change a total.{" "}
        <strong style={{color:pal.sageT}}>This is the differentiation rule read right to
        left.</strong></>, <>Non un fatto nuovo, solo l'affettare che si vede in trasparenza. Una fettina di una somma è la fettina di uno più la fettina dell'altro, e l'ordine non cambia un totale. <strong style={{color:pal.sageT}}>È la regola di derivazione letta da destra a sinistra.</strong></>)}
      </div>
      <div style={{borderRadius:12,padding:"0.7rem 0.9rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.65)",
        border:`1.5px solid ${pal.sage}55`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,
          fontWeight:700,lineHeight:1.7}}>{tr(<>
          ∫(3x² − 5cos x) dx = 3·<span style={{color:pal.sageT}}>(x³/3)</span> − 5·<span style={{color:pal.sageT}}>(sin x)</span> + C = x³ − 5 sin x + C
        </>, <>∫(3x² − 5cos x) dx = 3·<span style={{color:pal.sageT}}>(x³/3)</span> − 5·<span style={{color:pal.sageT}}>(sin x)</span> + C = x³ − 5 sin x + C</>)}</div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.6rem"}}>
        {tr(<><b style={{color:pal.sageT}}>What it buys you:</b> every polynomial, and every sum of the
        five above, becomes term-by-term work. One <b style={{color:TXT("#7050d0", dark)}}>+C</b> at the end
        covers the lot, because a sum of constants is still one constant.
      </>, <><b style={{color:pal.sageT}}>Che cosa ci guadagni:</b> ogni polinomio, e ogni somma delle cinque qui sopra, diventa un lavoro termine per termine. Un solo <b style={{color:TXT("#7050d0", dark)}}>+C</b> alla fine copre tutto, perché una somma di costanti è ancora una costante.</>)}</div>
      <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.72,marginTop:"0.5rem"}}>{tr(<>
        Where it does <em>not</em> apply, and this is the trap: products and quotients.
        ∫f·g is <b style={{color:pal.warmT}}>not</b> ∫f · ∫g, ever, and no rewriting makes it so.
        Each of those two needs a move of its own.
      </>, <>Dove <em>non</em> si applica, ed è questa la trappola: prodotti e quozienti. ∫f·g <b style={{color:pal.warmT}}>non</b> è ∫f · ∫g, mai, e nessuna riscrittura lo rende tale. Ognuno dei due ha bisogno di una mossa sua.</>)}</div>
    </div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION WAS ON SCREEN BEFORE THE ROUTE WAS WALKED.
        Written after the route, it sat in the opening state asking for
        rules that live in beats the reader had not pressed: on the
        antiderivative slide the quick one needs the power rule, the
        integral of cos and linearity, and the opening state shows only
        the definition and the +C argument. A question waits for the
        material it is about. */}
    {walked && (<>

    {/* The given and the asked-for are split apart, the topic label is real
        rather than the generic default, and the tip carries the rule that
        answers the question. */}
    {/* `quick`: one number, typed, no options to pick apart. */}
    {/* Asking for the coefficient of ∫x⁴ dx put the rule card's own line
        back in front of the reader with n = 4 in place of n = 3. This needs
        two of the five rules AND the linearity card below them, which is the
        combination the slide argues for and never writes out.
        The tip names what is being tested; the hint below carries the move. */}
    <NumQ dark={dark} topic={tr("Two rules and the thing that joins them", "Due regole e la cosa che le unisce")}
      accent={pal.warm}
      flavour="quick"
      coachTip={tr("Linearity does the splitting. All that is left to watch is what each piece keeps on the way out.", "La linearità fa la divisione. Resta solo da guardare che cosa si porta dietro ogni pezzo uscendo.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.25,marginBottom:"0.45rem"}}>{tr(<>
          ∫(6x² − 4cos x) dx = a·x³ + b·sin x + C
        </>, <>∫(6x² − 4cos x) dx = a·x³ + b·sin x + C</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          What is <b style={{color:pal.warmT}}>a − b</b>?
        </>, <>Quanto fa <b style={{color:pal.warmT}}>a − b</b>?</>)}</div>
      </>}
      answer="6"
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula={tr("∫(6x² − 4cos x) dx = 2x³ − 4sin x + C", "∫(6x² − 4cos x) dx = 2x³ − 4sin x + C")}
          caption={<>{tr(<>Linearity is what lets the two terms be taken separately and each coefficient
            carried outside: 6∫x² dx − 4∫cos x dx.</>, <>La linearità è ciò che permette di prendere separatamente i due termini e portare fuori ogni coefficiente: 6∫x² dx − 4∫cos x dx.</>)}</>}/>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>{tr(<>∫x² dx = x³/3, so <strong>6∫x² dx = 6x³/3 = 2x³</strong> and a = <strong>2</strong>.</>, <>∫x² dx = x³/3, quindi <strong>6∫x² dx = 6x³/3 = 2x³</strong> e a = <strong>2</strong>.</>)}</>,
          <>{tr(<>∫cos x dx = sin x, so <strong>−4∫cos x dx = −4sin x</strong> and b = <strong>−4</strong>,
            minus sign included.</>, <>∫cos x dx = sin x, quindi <strong>−4∫cos x dx = −4sin x</strong> e b = <strong>−4</strong>, segno meno compreso.</>)}</>,
          <>{tr(<>a − b = 2 − (−4) = <strong>6</strong>. The minus in the question belongs to b; subtracting
            it a second time is the slip worth knowing about.</>, <>a − b = 2 − (−4) = <strong>6</strong>. Il meno nella domanda appartiene a b; sottrarlo una seconda volta è lo scivolone che vale la pena conoscere.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("The check is free", "La verifica è gratis")}>{tr(<>
          Differentiate the answer and you should land back where you started:
          d/dx[2x³ − 4sin x] = 6x² − 4cos x ✓.
        </>, <>Deriva la risposta e dovresti tornare da dove eri partito: d/dx[2x³ − 4sin x] = 6x² − 4cos x ✓.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Linearity is what turns a table of five rules into a method: a sum comes apart term by term and a constant walks straight through the integral sign untouched. Nearly every integral you will meet is broken up by it first, and the only thing that needs watching is the sign each piece carries out with it.</>, <>La linearità è ciò che trasforma una tabella di cinque regole in un metodo: una somma si smonta termine per termine e una costante attraversa il segno di integrale senza essere toccata. Quasi ogni integrale che incontrerai viene prima smontato così, e l'unica cosa da tenere d'occhio è il segno che ogni pezzo si porta fuori.</>)}</>}
      hint={tr("Take the two terms one at a time, keeping each coefficient outside its integral. Then write down what multiplies x³ and what multiplies sin x, signs and all, before you subtract anything.", "Prendi i due termini uno alla volta, tenendo ogni coefficiente fuori dal suo integrale. Poi scrivi che cosa moltiplica x³ e che cosa moltiplica sin x, segni compresi, prima di sottrarre qualsiasi cosa.")}
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here restating linearity and what it covers: that is the
          whole of the card two blocks up, where every polynomial and every
          sum of the five above becomes term-by-term work. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("∫xⁿ=xⁿ⁺¹/(n+1)+C · ∫eˣ=eˣ+C · ∫sin=−cos+C · ∫cos=sin+C", "∫xⁿ=xⁿ⁺¹/(n+1)+C · ∫eˣ=eˣ+C · ∫sin=−cos+C · ∫cos=sin+C")}/>
      <Next dark={dark} onClick={next} label={tr("Spot the chain rule in reverse →", "Riconosci la regola della catena al contrario →")}/>
    </motion.div>}
    </>)}
  </>
}

function Int_S5({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)

  // Three composite integrands. Each hides an "inner" function trapped inside
  // an outer one, and a "leftover" factor that is its derivative up to a
  // constant. The player finds both by clicking, and the mechanical steps
  // only appear as the payoff, once the pattern has been spotted by hand.
  const ROUNDS=[
    { integral:tr("∫ x · cos(x²) dx", "∫ x · cos(x²) dx"), col:pal.warm,
      tokens:[{t:"x",role:"leftover"},{t:" · ",role:"plain"},{t:"cos",role:"decoy"},{t:"(",role:"plain"},{t:"x²",role:"inner"},{t:")",role:"plain"},{t:" dx",role:"plain"}],
      u:"x²", du:"2x dx", relate:tr("x dx was already sitting in the integral, and that is exactly du/2.", "x dx stava già nell'integrale, ed è esattamente du/2."),
      simplified:tr("1/2 ∫ cos(u) du", "1/2 ∫ cos(u) du"), integrated:"1/2 sin(u) + C", final:"1/2 sin(x²) + C",
      check:tr("d/dx[1/2 sin(x²)] = 1/2·cos(x²)·2x = x·cos(x²) ✓", "d/dx[1/2 sin(x²)] = 1/2·cos(x²)·2x = x·cos(x²) ✓") },
    { integral:"∫ 2x · e^(x²) dx", col:pal.sage,
      tokens:[{t:"2x",role:"leftover"},{t:" · ",role:"plain"},{t:"e",role:"decoy"},{t:"^(",role:"plain"},{t:"x²",role:"inner"},{t:")",role:"plain"},{t:" dx",role:"plain"}],
      u:"x²", du:"2x dx", relate:tr("2x dx was already sitting in the integral: exactly du, no leftover constant needed.", "2x dx stava già nell'integrale: esattamente du, nessuna costante avanzata."),
      simplified:"∫ eᵘ du", integrated:"eᵘ + C", final:"e^(x²) + C",
      check:"d/dx[e^(x²)] = e^(x²)·2x = 2x·e^(x²) ✓" },
    { integral:tr("∫ 3x² · sin(x³) dx", "∫ 3x² · sin(x³) dx"), col:"#7050d0",
      tokens:[{t:"3x²",role:"leftover"},{t:" · ",role:"plain"},{t:"sin",role:"decoy"},{t:"(",role:"plain"},{t:"x³",role:"inner"},{t:")",role:"plain"},{t:" dx",role:"plain"}],
      u:"x³", du:"3x² dx", relate:tr("3x² dx was already sitting in the integral: exactly du.", "3x² dx stava già nell'integrale: esattamente du."),
      simplified:tr("∫ sin(u) du", "∫ sin(u) du"), integrated:"−cos(u) + C", final:"−cos(x³) + C",
      check:tr("d/dx[−cos(x³)] = sin(x³)·3x² ✓", "d/dx[−cos(x³)] = sin(x³)·3x² ✓") },
  ]

  const[round,setRound]=useState(0)
  const[step,setStep]=useState(0) // 0=find inner, 1=find leftover, 2=done
  const[wrongTok,setWrongTok]=useState(null)
  // The 450ms shake reset below keeps its timer handle, so navigating away
  // mid-shake cannot fire setState into an unmounted slide.
  const later=useTimers()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const done=round>=ROUNDS.length
  const cur=ROUNDS[Math.min(round,ROUNDS.length-1)]

  // Which role is "live" (clickable) for the current step. A token already
  // resolved in an earlier step stops being a click target and just sits
  // there, confirmed.
  function isCandidate(tok){
    if(step===0)return tok.role!=="plain"
    if(step===1)return tok.role==="leftover"||tok.role==="decoy"
    return false
  }
  // Found-ness is read off the role and the step, so a decoy can never be
  // ticked. Deriving it from `!isCandidate(tok)` ticks the DECOY too, because
  // at step 2 nothing is a candidate any more, and the pattern the whole
  // slide teaches is that cos, e and sin are the outer function and NOT the
  // piece being hunted.
  function isFound(tok){
    return (tok.role==="inner"&&step>=1)||(tok.role==="leftover"&&step>=2)
  }

  function handleTokenClick(tok,i){
    if(!isCandidate(tok))return
    const target=step===0?"inner":"leftover"
    tally.mark("r"+round+"t"+step, tok.role===target)
    if(tok.role===target){
      playSound("correct")
      setWrongTok(null)
      setStep(s=>s+1)
    } else {
      playSound("wrong")
      coachSay("wrong", step===0
        ? tr("Not the inner one. Look for the thing sitting inside the brackets, the piece the outer function is applied to.", "Non quella interna. Cerca la cosa che sta dentro le parentesi, il pezzo a cui viene applicata la funzione esterna.")
        : tr("That is not what is left over. Once u is chosen, the leftover is whatever du has to swallow.", "Non è quello che avanza. Una volta scelta u, quello che avanza è ciò che du deve inghiottire."))
      setWrongTok(i)
      later(()=>setWrongTok(t=>t===i?null:t),450)
    }
  }

  function nextRound(){
    setRound(r=>r+1)
    setStep(0)
    setWrongTok(null)
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Substitution is not a trick somebody invented. It is the chain rule with the arrow turned round, and the leftover factor is the fingerprint.", "La sostituzione non è un trucco inventato da qualcuno. È la regola della catena con la freccia girata, e il fattore che avanza è l'impronta digitale.") },
    ]}/>
    {/* ── Header ── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">{tr(<>u-Substitution</>, <>Sostituzione</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.4rem"}}>{tr(<>
          Spot the pattern before you touch the algebra.
        </>, <>Riconosci lo schema prima di toccare l'algebra.</>)}</div>
        {/* THE THREAD: opens from what the last slide left behind. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          Reading the derivative rules backwards covers more than you would expect, and then it
          stops dead on the chain rule: differentiating a nest leaves a stray factor behind,
          and when you meet that factor on the way back you have to recognise it for what it
          is.
        </>, <>Leggere al contrario le regole di derivazione copre più di quanto ti aspetteresti, e poi si ferma di colpo sulla regola della catena: derivare un annidamento lascia dietro un fattore in più, e quando incontri quel fattore tornando indietro devi riconoscerlo per quello che è.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          fontWeight:600,color:pal.ink,lineHeight:1.75}}>{tr(<>
          Every substitution starts the same way: something is trapped inside another function,
          and its derivative is hiding nearby, multiplied in.
        </>, <>Ogni sostituzione comincia allo stesso modo: qualcosa è intrappolato dentro un'altra funzione, e la sua derivata si nasconde lì vicino, moltiplicata dentro.</>)}</div>
      </div>

      {/* u-substitution is the chain rule read right to left, and saying so
          turns three worked patterns into one idea. Every integrand that
          yields to substitution came out of a chain-rule differentiation, and
          the substitution is recognising the wreckage, which is also why the
          leftover factor has to be there at all. Presented only as a pattern
          you learn to recognise, it looks clever rather than inevitable. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.1rem",marginBottom:"1rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>{tr(<>
          This is not a new technique. It is the{" "}
          <span style={{color:pal.warmT}}>chain rule, read right to left</span>.
        </>, <>Non è una tecnica nuova. È la <span style={{color:pal.warmT}}>regola della catena, letta da destra a sinistra</span>.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>{tr(<>
              Going forwards
            </>, <>In avanti</>)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:pal.ink,lineHeight:1.5}}>d/dx F(g(x)) = f(g(x))·g′(x)</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.55,marginTop:"0.3rem"}}>{tr(<>
              Differentiating a composite always leaves that extra factor g′ behind.
            </>, <>Derivare una composta lascia sempre dietro quel fattore in più g′.</>)}</div>
          </div>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>{tr(<>
              Going backwards
            </>, <>All'indietro</>)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:pal.ink,lineHeight:1.5}}>∫ f(g(x))·g′(x) dx = F(g(x)) + C</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.55,marginTop:"0.3rem"}}>{tr(<>
              See that factor still lying there and you know what it fell off.
            </>, <>Vedi quel fattore ancora lì e sai da che cosa è caduto.</>)}</div>
          </div>
        </div>
        {/* TWO BLOCKS CAME OUT OF HERE, AND THEY WERE THE THIRD AND FOURTH
            TELLING OF THE SAME SENTENCE. The first said the leftover factor
            is the fingerprint of the chain rule, which is what the two
            captions directly above it already say, once each, in the two
            directions. The second said to reach for substitution the moment
            you see a composite times something like the inside's derivative,
            which is word for word the conclusion the reader EARNS at the
            bottom of this slide after finding that pair three times by hand.
            Between them they put 2272px of unbroken reading between the
            headline and the first thing anybody could touch, on a slide
            whose whole argument is that the pattern has to be spotted rather
            than read about. The vocabulary note that was buried in the first
            one, what an integrand is, moved down to the line that uses the
            word. */}
      </div>

      {/* The pieces sit BELOW this pill, like every other target in the
          chapter, so the arrow points down at them rather than back up the
          page at the card above. */}
      <DoPill dark={dark} color={pal.warm} cue="▾">{tr(<>Tap the pieces</>, <>Tocca i pezzi</>)}</DoPill>
      {/* What the tapping proves, not just what it does. */}
      <div style={{textAlign:"left",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.6,marginBottom:"0.8rem"}}>{tr(<>
        Three <b style={{color:pal.warmT}}>integrands</b>, the part sitting between the ∫ and
        the dx, and they look nothing alike. Finding the same two pieces in all three proves
        the <b style={{color:pal.warmT}}>pattern is what matters</b>, not the functions wearing it.
      </>, <>Tre <b style={{color:pal.warmT}}>integrandi</b>, la parte che sta tra il ∫ e il dx, e non si somigliano per niente. Trovare gli stessi due pezzi in tutti e tre dimostra che <b style={{color:pal.warmT}}>conta lo schema</b>, non le funzioni che lo indossano.</>)}</div>
    </motion.div>

    {/* ── Round dots ── */}
    <div style={{display:"flex",gap:"0.5rem",marginBottom:"1rem",alignItems:"center"}}>
      {ROUNDS.map((r,i)=>(
        <motion.div key={i}
          animate={{
            width: i<round?32:i===round?24:12,
            background: i<=round?r.col:(dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"),
            opacity: i>round?0.4:1
          }}
          transition={{type:"spring",stiffness:200,damping:20}}
          style={{height:8,borderRadius:2}}/>
      ))}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        color:pal.ink2,marginLeft:"0.3rem"}}>
        {done?tr("complete", "completato"):`${round}/${ROUNDS.length}`}
      </span>
    </div>

    {/* ── Each solved pattern is appended here as a compact summary instead
        of being replaced or removed once the next one starts, so every
        pattern already worked out stays on screen. ── */}
    {ROUNDS.slice(0,round).map((r,i)=>(
      <motion.div key={i} initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
        style={{borderRadius:12,padding:"0.7rem 1rem",marginBottom:"0.6rem",
          border:`1.5px solid ${r.col}55`,
          background:dark?`${r.col}12`:`${r.col}09`,
          display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap"}}>
        <span style={{fontSize:"1.2rem",color:TXT(r.col, dark),flexShrink:0}}>✓</span>
        {/* These rows are the results the reader worked out and are kept on
            screen deliberately, so they read at body size rather than as a
            receipt. */}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>{r.integral}</span>
        <span style={{color:TXT(r.col, dark),fontSize:"1.12rem"}}>→</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(r.col, dark),fontWeight:700}}>{r.final}</span>
      </motion.div>
    ))}

    {/* ── Current pattern ── */}
    {!done&&(
      <motion.div key={round}
        initial={{opacity:0,x:20}} animate={{opacity:1,x:0}}
        transition={{type:"spring",stiffness:260,damping:24}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${cur.col}`,
          boxShadow:dark?`0 6px 28px ${cur.col}44`:`0 6px 22px ${cur.col}28`}}>
        {/* Prompt header */}
        <div className="kaus-cardx" style={{background:dark?`${cur.col}22`:`${cur.col}10`,
          padding:"0.9rem 1.1rem",borderBottom:`1px solid ${cur.col}33`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:TXT(cur.col, dark),fontWeight:700,textTransform:"uppercase",
            letterSpacing:"0.1em",background:dark?`${cur.col}30`:`${cur.col}18`,
            padding:"0.2rem 0.6rem",borderRadius:6,display:"inline-block",marginBottom:"0.6rem"}}>{tr(<>
            Pattern {round+1} of {ROUNDS.length}</>, <>Schema {round+1} di {ROUNDS.length}</>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            fontWeight:700,color:pal.ink,lineHeight:1.4}}>
            {step===0
              ? tr("Which piece is trapped inside another function?", "Quale pezzo è intrappolato dentro un'altra funzione?")
              : tr("Which piece is its derivative, up to a constant?", "Quale pezzo è la sua derivata, a meno di una costante?")}
          </div>
        </div>

        {/* Clickable integrand */}
        {/* One expression, one line. At 1.75rem fixed this integrand was
            wider than a phone, and a wrapping flex row broke it wherever it
            ran out: "( " left at the end of one line and ") dx" starting the
            next, which is not how anybody reads an integral. The row sets
            the size now and every token inherits it, so the expression
            shrinks instead of folding. */}
        <div className="kaus-cardx" style={{padding:"1.2rem 1.1rem",display:"flex",flexWrap:"wrap",
          alignItems:"center",justifyContent:"center",gap:"0.15rem",
          fontSize:"clamp(1.05rem, 5.2vw, 1.75rem)",
          background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.02)"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1em",color:pal.ink2,marginRight:"0.4rem"}}>∫</span>
          {cur.tokens.map((tok,i)=>{
            if(tok.role==="plain")return <span key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1em",color:pal.ink2,whiteSpace:"pre"}}>{tok.t}</span>
            const found=isFound(tok)          // found in an earlier step
            const live=isCandidate(tok)       // still a click target now
            const spent=!found&&!live         // a decoy, both hunts over
            return (
              <motion.button key={i}
                whileHover={live?{y:-2,scale:1.04}:{}}
                whileTap={live?{scale:0.96}:{}}
                animate={wrongTok===i?{x:[0,-6,6,-4,4,0]}:{x:0,opacity:spent?0.5:1}}
                transition={wrongTok===i?{duration:0.35}:{}}
                onClick={()=>handleTokenClick(tok,i)}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1em",fontWeight:700,
                  padding:"0.2rem 0.4rem",borderRadius:6,
                  cursor:live?"pointer":"default",
                  border:wrongTok===i?"2px solid #c83030"
                    :found?`2px solid ${cur.col}`
                    :live?`2px dashed ${cur.col}88`
                    :"2px solid transparent",
                  background:wrongTok===i?dark?"rgba(200,48,48,0.15)":"rgba(200,48,48,0.11)"
                    :found?dark?`${cur.col}25`:`${cur.col}18`
                    :"transparent",
                  color:TXT(wrongTok===i?"#c83030":found?cur.col:live?pal.ink:pal.ink2, dark)}}>
                {tok.t}{found&&" ✓"}
              </motion.button>
            )
          })}
        </div>

        {/* Payoff: mechanics revealed only after both pieces are found */}
        <AnimatePresence>
          {step>=2&&(
            <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
              style={{borderTop:`1px solid ${cur.col}33`}}>
              <div className="kaus-cardx" style={{padding:"1rem 1.1rem"}}>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.45rem",marginBottom:"0.7rem"}}>
                  <div style={{padding:"0.45rem 0.7rem",borderRadius:6,
                    background:dark?`${cur.col}15`:`${cur.col}0a`,border:`1px solid ${cur.col}35`}}>
                    <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(cur.col, dark),fontWeight:700}}>u = </span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.ink,fontWeight:700}}>{cur.u}</span>
                  </div>
                  <div style={{padding:"0.45rem 0.7rem",borderRadius:6,
                    background:dark?`${cur.col}15`:`${cur.col}0a`,border:`1px solid ${cur.col}35`}}>
                    <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(cur.col, dark),fontWeight:700}}>du = </span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.ink,fontWeight:700}}>{cur.du}</span>
                  </div>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  lineHeight:1.7,marginBottom:"0.7rem"}}>{cur.relate}</div>
                {/* THE MOVE THAT LOOKS MOST LIKE CHEATING IN ALL OF CALCULUS,
                    and it happens for the first time in the box directly
                    above. Derivatives, the chapter immediately before this
                    one in the reading order, promises in a highlighted line
                    that dy/dx is not a fraction and that the d's do not
                    cancel. Here du/dx = 2x has been pulled apart into
                    du = 2x dx and the pieces moved about like algebra. A
                    reader who believed the earlier promise has just caught
                    the project contradicting itself, and the honest answer
                    is better than either half: the split is shorthand for
                    the substitution rule, which was proved from the chain
                    rule without any splitting. Shown once, on the first
                    round, because by the third the reader is using it.
                    _TEACHING_STANDARD rule 13. */}
                {round===0&&(
                  <div style={{borderRadius:12,padding:"0.7rem 0.9rem",marginBottom:"0.7rem",
                    border:`1.5px dashed ${TXT(cur.col, dark)}66`,
                    background:dark?`${cur.col}10`:`${cur.col}07`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.88rem)",fontWeight:800,
                      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(cur.col, dark),
                      marginBottom:"0.3rem"}}>{tr(<>
                      If taking that apart looked illegal
                    </>, <>Se smontarlo così ti è sembrato illegale</>)}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.72}}>{tr(<>
                      It does to everybody. The derivative is{" "}
                      <b style={{fontFamily:"'DM Mono',monospace"}}>du/dx = 2x</b>, and the box
                      above has taken it apart into{" "}
                      <b style={{fontFamily:"'DM Mono',monospace"}}>du = 2x dx</b>, which is the
                      one move Derivatives said you may not make:{" "}
                      <b style={{color:TXT(cur.col, dark)}}>dx is not a number, so nothing has
                      been multiplied through by it.</b></>, <>Sembra a tutti. La derivata è <b style={{fontFamily:"'DM Mono',monospace"}}>du/dx = 2x</b>, e il riquadro qui sopra l'ha smontata in <b style={{fontFamily:"'DM Mono',monospace"}}>du = 2x dx</b>, che è proprio l'unica mossa che Derivate diceva che non si può fare: <b style={{color:TXT(cur.col, dark)}}>dx non è un numero, quindi niente è stato moltiplicato per lui.</b></>)}
                    </div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.72,marginTop:"0.45rem"}}>{tr(<>
                      What is holding the line up is a theorem, the substitution rule, and it is
                      proved from the chain rule with no splitting anywhere in it. The split is
                      shorthand for that theorem, and Leibniz shaped the notation so the
                      shorthand lands on the answer the theorem gives anyway.{" "}
                      <b style={{color:TXT(cur.col, dark)}}>Which makes it an excellent habit
                      and a bad belief.</b> Use it every time. Do not conclude from it that dx
                      is a quantity, because the moment you do, it will cost you.
                    </>, <>Quello che tiene in piedi la riga è un teorema, la regola di sostituzione, e si dimostra dalla regola della catena senza nessuna divisione dentro. La divisione è una scorciatoia per quel teorema, e Leibniz ha dato alla notazione una forma tale che la scorciatoia arrivi comunque alla risposta del teorema. <b style={{color:TXT(cur.col, dark)}}>Il che la rende un'ottima abitudine e una pessima convinzione.</b> Usala ogni volta. Non concluderne che dx sia una quantità, perché nel momento in cui lo fai, ti costerà.</>)}</div>
                  </div>
                )}
                <div style={{background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",borderRadius:12,
                  padding:"0.65rem 0.9rem",marginBottom:"0.7rem",display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                  {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>{cur.simplified}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>= {cur.integrated}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:TXT(cur.col, dark),fontWeight:800,
                    borderLeft:`3px solid ${cur.col}`,paddingLeft:"0.5rem"}}>back-substitute → {cur.final}</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>{cur.simplified}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>= {cur.integrated}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:TXT(cur.col, dark),fontWeight:800,
                    borderLeft:`3px solid ${cur.col}`,paddingLeft:"0.5rem"}}>sostituisci indietro → {cur.final}</span></>)}
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2,
                  lineHeight:1.6,marginBottom:"0.9rem"}}>{cur.check}</div>
                <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                  onClick={nextRound}
                  style={{background:whiteOn(cur.col),border:"none",borderRadius:12,
                    padding:"0.6rem 1.3rem",color:"#fff",fontSize:"1.03rem",
                    fontWeight:700,cursor:"pointer"}}>
                  {round===ROUNDS.length-1?tr("See the signal →", "Guarda il segnale →"):tr("Next pattern →", "Schema successivo →")}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    )}

    {/* ── Done: summary + the signal to look for ── */}
    {done&&(
      <motion.div initial={{opacity:0,scale:0.96,y:12}} animate={{opacity:1,scale:1,y:0}}
        transition={{type:"spring",stiffness:200,damping:20}}
        style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?`0 6px 28px ${pal.sage}44`:`0 6px 22px ${pal.sage}28`}}>
        <div style={{background:pal.sageF,padding:"0.8rem 1.1rem",
          display:"flex",alignItems:"center",gap:"0.8rem"}}>
          <span style={{fontSize:"1.4rem"}}>✓</span>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:"#fff",fontWeight:700}}>{tr(<>Three for three. The same two pieces every time, wearing different functions.</>, <>Tre su tre. Gli stessi due pezzi ogni volta, con funzioni diverse addosso.</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.85}}>
            {tr(<><strong style={{color:pal.sageT}}>The signal:</strong> a composite f(g(x)) multiplied by something close to g′(x).
            Spot them together, then substitute. You found that pair three times by hand, before seeing a single mechanical step. And the match does not have to be exact: constants are free, so a stray 2 or a missing half comes out front and nothing breaks.
          </>, <><strong style={{color:pal.sageT}}>Il segnale:</strong> una composta f(g(x)) moltiplicata per qualcosa di vicino a g′(x). Riconoscili insieme, poi sostituisci. Hai trovato quella coppia tre volte a mano, prima di vedere un solo passaggio meccanico. E la corrispondenza non deve essere esatta: le costanti sono gratis, quindi un 2 di troppo o una metà mancante vanno davanti e non si rompe niente.</>)}</div>
        </div>
      </motion.div>
    )}

    {done&&<>
    {/* The slide closed on a question that asked the reader to use, once more and alone, what the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* No third copy of "once you see the inner function and its
            derivative together, the substitution is mechanical" on one
            screen: the green signal card says it and the takeaway inside the
            answer says it sharper. */}
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("u=g(x) · du=g′(x)dx · ∫f(u)du · back-substitute", "u=g(x) · du=g′(x)dx · ∫f(u)du · sostituisci indietro")}/>
        <Next dark={dark} onClick={next} label={tr("When substitution dies →", "Quando la sostituzione muore →")}/>
      </motion.div>
    </>}
  </>
}

function Int_S6({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These accordions were single-select, so opening
  // the next card closed the one you had just read, which is the app's
  // oldest rule broken by one line of state.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePick=i=>setPicked(p=>{const n=new Set(p); n.has(i)?n.delete(i):n.add(i); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const examples=[
    {
      label:"∫ x·eˣ dx",col:"#d04808",
      u:"x",du:"dx",dv:"eˣ dx",v:"eˣ",
      result:"xeˣ − eˣ + C = eˣ(x−1) + C",
      steps:["uv = x·eˣ","∫v du = ∫eˣ dx = eˣ",tr("Result: xeˣ − eˣ + C", "Risultato: xeˣ − eˣ + C")],
      lesson:tr("The one everybody meets first. x differentiates down to a constant, eˣ refuses to change at all, so the trade costs you nothing on either side.", "Quella che tutti incontrano per prima. x derivata scende a una costante, eˣ si rifiuta di cambiare, quindi lo scambio non ti costa niente da nessuna delle due parti."),
    },
    {
      label:"∫ ln(x) dx",col:pal.sage,
      u:"ln(x)",du:"dx/x",dv:"dx",v:"x",
      result:"x·ln(x) − x + C",
      steps:["uv = x·ln(x)","∫v du = ∫x·(1/x)dx = ∫1 dx = x",tr("Result: x·ln(x) − x + C", "Risultato: x·ln(x) − x + C")],
      lesson:tr("There is no product here at all, and that is the trick: take dv=dx and you have manufactured one. LIATE puts L first, ln(x) differentiates to 1/x, v is x, and the two cancel each other on the way out.", "Qui non c'è proprio nessun prodotto, ed è questo il trucco: prendi dv=dx e ne hai fabbricato uno. LIATE mette L per prima, ln(x) derivato dà 1/x, v è x, e i due si annullano a vicenda uscendo."),
    },
    {
      label:tr("∫ eˣ·sin(x) dx", "∫ eˣ·sin(x) dx"),col:"#7050d0",
      u:"sin(x)",du:tr("cos(x)dx", "cos(x)dx"),dv:"eˣ dx",v:"eˣ",
      result:tr("eˣ(sin x − cos x)/2 + C", "eˣ(sin x − cos x)/2 + C"),
      steps:[tr("First IBP: eˣ·sin x − ∫eˣ·cos x dx", "Prima integrazione per parti: eˣ·sin x − ∫eˣ·cos x dx"),tr("Second IBP on ∫eˣ·cos x dx: eˣ·cos x + ∫eˣ·sin x dx", "Seconda integrazione per parti su ∫eˣ·cos x dx: eˣ·cos x + ∫eˣ·sin x dx"),tr("Let I = ∫eˣ·sin x dx → 2I = eˣ(sin x − cos x) → I = eˣ(sin x−cos x)/2 + C", "Sia I = ∫eˣ·sin x dx → 2I = eˣ(sin x − cos x) → I = eˣ(sin x−cos x)/2 + C")],
      lesson:tr("The integral you started with comes back. That looks like failure and it isn’t: call it I, apply IBP twice, then collect the I from both sides like an ordinary equation.", "L'integrale da cui sei partito ritorna. Sembra un fallimento e non lo è: chiamalo I, integra per parti due volte, poi raccogli la I da entrambi i lati come in un'equazione normale."),
    },
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("The factor that looks hardest is usually the one to hand over, not the one to keep. That instinct is backwards here.", "Il fattore che sembra più difficile di solito è quello da cedere, non quello da tenere. Qui quell'istinto è al contrario.") },
    ]}/>
    {/* ── Header ── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"} size="1.07rem" track="0.09em">{tr(<>Integration by Parts</>, <>Integrazione per parti</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.4rem"}}>{tr(<>
          The product rule, run backwards.
        </>, <>La regola del prodotto, al contrario.</>)}</div>
        {/* THE THREAD: opens from what the last slide left behind. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          Substitution needs one factor to be the other one’s derivative. When the two halves of
          an integrand have nothing to do with each other (a power beside a sine, an x beside an
          exponential) it dies, and nothing you rewrite will save it.
        </>, <>La sostituzione ha bisogno che un fattore sia la derivata dell'altro. Quando le due metà di un integrando non hanno niente a che fare tra loro (una potenza accanto a un seno, una x accanto a un esponenziale) muore, e nessuna riscrittura la salverà.</>)}</div>
        {/* "You choose which factor gets differentiated, and that choice is
            the whole technique" stood here, and six blocks later the slide
            says "you do not solve the integral, you trade it for a different
            one, and you pick the trade", which is the same sentence with a
            better word for it and in the right place, directly under the
            formula. One of the two had to go and it is this one, because the
            reader has not seen u or dv yet when it fires. */}
      </div>

      {/* The derivation is shown in three lines rather than compressed into
          a subordinate clause, so the formula below arrives as something that
          had to be true and can be rebuilt from memory rather than stored.
          This is a derivation, not a solving procedure: it is shown once,
          here, and never asked for again. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"0.95rem 1.1rem",marginBottom:"1rem",
        border:"2px solid rgba(112,80,208,0.45)",
        background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#7050d0", dark),marginBottom:"0.55rem"}}>{tr(<>
          Where it comes from, in three lines
        </>, <>Da dove viene, in tre righe</>)}</div>
        {[
          {l:"d/dx (uv) = u′v + uv′",s:tr("The product rule. Nothing new.", "La regola del prodotto. Niente di nuovo.")},
          {l:"uv = ∫u′v dx + ∫uv′ dx",s:tr("Integrate every term. The left side undoes its own derivative.", "Integra ogni termine. Il lato sinistro disfa la propria derivata.")},
          {l:"∫u dv = uv − ∫v du",s:tr("Move one integral across the equals sign. There is nothing else in it.", "Sposta un integrale dall'altra parte dell'uguale. Non c'è nient'altro.")},
        ].map(({l,s},i)=>(
          <div key={i} style={{display:"flex",gap:"0.7rem",alignItems:"baseline",
            marginBottom:i<2?"0.5rem":0}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:TXT("#7050d0", dark),flexShrink:0}}>{i+1}</span>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
                color:TXT(i===2?"#7050d0":pal.ink, dark),lineHeight:1.5}}>{l}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                lineHeight:1.55}}>{s}</div>
            </div>
          </div>
        ))}
        {/* "It is the product rule with one term moved" is step three's
            own note, two centimetres above: "move one integral across the
            equals sign, there is nothing else in it". What this line adds
            is what that buys the reader. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.65rem"}}>{tr(<>
          Which is why you never have to memorise it:{" "}
          <b style={{color:TXT("#7050d0", dark)}}>if you can write the product rule, you can
          rebuild this in ten seconds</b>.
        </>, <>Ed è per questo che non devi mai impararla a memoria: <b style={{color:TXT("#7050d0", dark)}}>se sai scrivere la regola del prodotto, la ricostruisci in dieci secondi</b>.</>)}</div>
      </div>

      {/* Formula: big, centered, vivid */}
      <div style={{
        textAlign:"center",padding:"1rem 1rem 0.8rem",
        marginBottom:"1.1rem",borderRadius:16,
        background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.11)",
        border:"2px solid rgba(112,80,208,0.4)",
        boxShadow:dark?"0 4px 24px rgba(112,80,208,0.3)":"0 4px 18px rgba(112,80,208,0.15)"}}>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,9.1vw,2.3rem)",fontWeight:800,
          color:TXT("#7050d0", dark),marginBottom:"0.4rem",lineHeight:1.2,letterSpacing:"-0.02em"}}>
          ∫ u dv = uv − ∫ v du
        </div>
        {/* What it MEANS and when you reach for it, not a restatement of its
            symbols. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>{tr(<>
          You do not solve the integral. You <span style={{color:TXT("#7050d0", dark)}}>trade it</span> for a
          different one, and you pick the trade.
        </>, <>Non risolvi l'integrale. Lo <span style={{color:TXT("#7050d0", dark)}}>scambi</span> con un altro, e lo scambio lo scegli tu.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,textAlign:"left"}}>
          {tr(<><b style={{color:TXT("#7050d0", dark)}}>Reach for it</b> when the integrand is two
          unrelated kinds of function multiplied, or a lone logarithm. The trade only pays if{" "}
          <b style={{color:TXT("#7050d0", dark)}}>∫v du</b> is simpler, so if it gets worse, swap
          u and dv.
        </>, <><b style={{color:TXT("#7050d0", dark)}}>Usala</b> quando l'integrando è il prodotto di due tipi di funzione senza legami tra loro, o un logaritmo da solo. Lo scambio ripaga solo se <b style={{color:TXT("#7050d0", dark)}}>∫v du</b> è più semplice, quindi se peggiora, scambia u e dv.</>)}</div>
      </div>

      {/* LIATE + goal: two side-by-side chips */}
      {/* The judgement comes first and LIATE second: the judgement is the
          thing that transfers, and LIATE is that judgement already sorted
          into an order, which the chips say. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.6rem",marginBottom:"1.1rem"}}>
        {[
          {title:tr("What decides it", "Che cosa decide"),col:pal.sage,
           body:tr("u is the factor that gets simpler when you differentiate it. dv is the one you can still integrate to find v.", "u è il fattore che diventa più semplice quando lo derivi. dv è quello che sai ancora integrare per trovare v.")},
          {title:tr("LIATE", "LIATE"),col:"#d04808",
           body:tr("That same judgement, pre-sorted: Logarithm, Inverse trig, Algebraic, Trig, Exponential. Whichever comes first is your u.", "Lo stesso giudizio, già ordinato: Logaritmo, Inversa trigonometrica, Algebrica, Trigonometrica, Esponenziale. Quello che viene prima è la tua u.")},
        ].map(({title,col,body})=>(
          <div key={title} style={{borderRadius:12,padding:"0.75rem 0.9rem",
            border:`2px solid ${col}44`,
            background:dark?`${col}12`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.4rem"}}>{title}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.65}}>{body}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* ── Three examples ── */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,
      marginBottom:"0.5rem"}}>{tr(<>Three examples, each with its own twist.</>, <>Tre esempi, ognuno con il suo colpo di scena.</>)}</div>
    <DoPill dark={dark} color={"#7050d0"} cue="▾" center={false}>{tr(<>Open one</>, <>Aprine uno</>)}</DoPill>

    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {examples.map(({label,col,u,du,dv,v,result,steps,lesson},i)=>(
        <motion.div key={label}
          initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${picked.has(i)?col:`${col}50`}`,
            boxShadow:picked.has(i)?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          {/* Header row, always visible. The style object carries no dead
              `background:"none"` ahead of the conditional that always
              overwrote it. */}
          <button onClick={()=>togglePick(i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.8rem 1.1rem",
              background:picked.has(i)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",justifyContent:"space-between",alignItems:"center",
              transition:"background 0.2s"}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem"}}>
              <div style={{width:8,height:8,borderRadius:"50%",
                background:col,flexShrink:0,
                boxShadow:`0 0 6px ${col}`}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                color:TXT(picked.has(i)?col:pal.ink, dark),fontWeight:700,
                transition:"color 0.2s"}}>{label}</span>
            </div>
            <motion.span
              animate={{rotate:picked.has(i)?180:0}}
              transition={{duration:0.25}}
              style={{color:TXT(col, dark),display:"inline-block",fontSize:"0.93rem"}}>▼</motion.span>
          </button>

          {/* Expanded content */}
          <AnimatePresence>
            {picked.has(i)&&(
              <motion.div
                initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>

                  {/* u/dv table */}
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
                    gap:"0.45rem",margin:"0.8rem 0 0.75rem"}}>
                    {[{k:"u",val:u},{k:"du",val:du},{k:"dv",val:dv},{k:"v",val:v}].map(({k,val})=>(
                      <div key={k} style={{padding:"0.45rem 0.7rem",borderRadius:6,
                        background:dark?`${col}15`:`${col}0a`,
                        border:`1px solid ${col}35`,
                        display:"flex",gap:"0.5rem",alignItems:"baseline"}}>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                          color:TXT(col, dark),fontWeight:700}}>{k} =</span>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                          color:pal.ink,fontWeight:700}}>{val}</span>
                      </div>
                    ))}
                  </div>

                  {/* Steps */}
                  <div style={{background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",
                    borderRadius:12,padding:"0.65rem 0.9rem",marginBottom:"0.65rem",
                    display:"flex",flexDirection:"column",gap:"0.35rem"}}>
                    {steps.map((s,j)=>(
                      <motion.div key={j}
                        initial={{opacity:0,x:-6}} animate={{opacity:1,x:0}}
                        transition={{delay:j*0.08}}
                        style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                          color:TXT(j===steps.length-1?col:pal.ink, dark),
                          fontWeight:j===steps.length-1?700:400,
                          borderLeft:j===steps.length-1?`3px solid ${col}`:"none",
                          paddingLeft:j===steps.length-1?"0.5rem":"0"}}>
                        {s}
                      </motion.div>
                    ))}
                  </div>

                  {/* Lesson */}
                  <div style={{padding:"0.6rem 0.85rem",borderRadius:9,
                    background:dark?`${col}18`:`${col}0c`,
                    border:`1px solid ${col}44`,
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.7}}>
                    💡 {lesson}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* BOTH THE PICK AND ITS REASON WERE ALREADY ON THE PAGE. "Which factor
        is u, and why that one?" is answered twice above it, by the card
        saying u is the factor that gets simpler when you differentiate it
        and by LIATE, which sorts Algebraic ahead of Trig and so names x
        without any thought at all. The cards stay, and the question moves
        on to the part LIATE settles nothing about: with u = x fixed,
        writing uv − ∫v du without losing a sign on the way.
        `trap`: v is −cos(x), so the minus in the formula meets a minus
        inside v, and every wrong option here is one of those two
        mishandled. */}
    {/* The bridge used to say LIATE settles the pick here, from back when the
        question asked for the pick. The question states u and dv outright, so
        there is nothing left for LIATE to settle and the card says what is
        actually being asked instead. */}
    <MCQ dark={dark} topic={tr("Writing the trade out", "Scrivere lo scambio per esteso")}
      accent={"#7050d0"}
      flavour="trap"
      coachTip={tr("Two minus signs are in play: the one the formula already has, and the one you pick up integrating sin to get v. Keep them apart.", "Ci sono due segni meno in gioco: quello che la formula ha già, e quello che raccogli integrando sin per ottenere v. Tienili separati.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:TXT("#7050d0", dark),lineHeight:1.2,marginBottom:"0.45rem"}}>{tr(<>∫ x · sin(x) dx</>, <>∫ x · sin(x) dx</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Take <b style={{color:TXT("#7050d0", dark)}}>u = x</b> and{" "}
          <b style={{color:TXT("#7050d0", dark)}}>dv = sin(x) dx</b>. Which line does{" "}
          <b style={{color:TXT("#7050d0", dark)}}>uv − ∫v du</b> hand you?
        </>, <>Prendi <b style={{color:TXT("#7050d0", dark)}}>u = x</b> e <b style={{color:TXT("#7050d0", dark)}}>dv = sin(x) dx</b>. Quale riga ti dà <b style={{color:TXT("#7050d0", dark)}}>uv − ∫v du</b>?</>)}</div>
      </>}
      options={[
        tr("−x·cos(x) + ∫ cos(x) dx", "−x·cos(x) + ∫ cos(x) dx"),
        tr("−x·cos(x) − ∫ cos(x) dx", "−x·cos(x) − ∫ cos(x) dx"),
        tr("x·cos(x) − ∫ cos(x) dx", "x·cos(x) − ∫ cos(x) dx"),
        tr("x·sin(x) − ∫ cos(x) dx", "x·sin(x) − ∫ cos(x) dx"),
      ]}
      wrongNotes={[
        null,
        tr("The uv term is right. What is left is two minus signs meeting: v is −cos(x), so −∫v du is −∫(−cos x) dx, which comes back as a plus.", "Il termine uv è giusto. Quello che resta sono due segni meno che si incontrano: v è −cos(x), quindi −∫v du è −∫(−cos x) dx, che torna come un più."),
        tr("v is −cos(x), not cos(x). Integrating a sine carries a minus, and that minus belongs to both places v turns up.", "v è −cos(x), non cos(x). Integrare un seno porta un meno, e quel meno appartiene a entrambi i posti in cui compare v."),
        tr("That is u·dv rather than u·v. dv has to be integrated first to get v, and the sine becomes a cosine with a minus in front.", "Questo è u·dv invece di u·v. dv va prima integrato per ottenere v, e il seno diventa un coseno con un meno davanti."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#7050d0"} items={[
          { term:"v = −cos(x)", read:tr("because ∫sin(x)dx = −cos(x). That minus is not optional, and it is the one everybody drops.", "perché ∫sin(x)dx = −cos(x). Quel meno non è facoltativo, ed è quello che tutti perdono.") },
          { term:tr("uv = −x·cos(x)", "uv = −x·cos(x)"), read:tr("u times v, which is not the product you started with: v is the antiderivative of sin, not sin.", "u per v, che non è il prodotto da cui sei partito: v è la primitiva di sin, non sin.") },
          { term:"−∫v du", read:tr("is −∫(−cos x)dx, and the two minus signs make a plus, so the integral left over is +∫cos(x)dx.", "è −∫(−cos x)dx, e i due segni meno fanno un più, quindi l'integrale che resta è +∫cos(x)dx.") },
        ]}/>
        <ExFormula dark={dark} accent={"#7050d0"} formula={tr("−x·cos(x) + sin(x) + C", "−x·cos(x) + sin(x) + C")}
          caption={<>{tr(<>Finishing it is one more rule: ∫cos(x)dx = sin(x). Differentiate the result and
            you land back on x·sin(x), which is the check that costs nothing.</>, <>Finirlo è un'altra regola: ∫cos(x)dx = sin(x). Deriva il risultato e torni su x·sin(x), che è la verifica che non costa niente.</>)}</>}/>
      </>}
      takeaway={<>{tr(<>LIATE picks u and then has nothing more to say. What follows is bookkeeping: integrate dv to get v with its own sign, subtract ∫v du rather than ∫u dv, and watch for a minus inside v meeting the minus already in the formula, because two of them make a plus.</>, <>LIATE sceglie u e poi non ha più niente da dire. Quello che segue è contabilità: integra dv per ottenere v con il suo segno, sottrai ∫v du e non ∫u dv, e attento a un meno dentro v che incontra il meno già presente nella formula, perché due di loro fanno un più.</>)}</>}
      hint={tr("Work out v on its own first: what has sin(x) as its derivative? Write it down with its sign, put it into uv − ∫v du, and leave both minus signs where they fall.", "Calcola prima v da solo: che cosa ha sin(x) come derivata? Scrivilo con il suo segno, mettilo in uv − ∫v du, e lascia entrambi i segni meno dove cadono.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Write v down by itself before anything else. ∫sin(x)dx = −cos(x), so uv is −x·cos(x) and −∫v du is −∫(−cos x)dx, which comes back as a plus.", "Scrivi v da solo prima di ogni altra cosa. ∫sin(x)dx = −cos(x), quindi uv è −x·cos(x) e −∫v du è −∫(−cos x)dx, che torna come un più."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here printing the result the ExFormula has just printed
          and then the takeaway's sentence in weaker words: that would be a
          third copy of one idea inside two screens. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("∫u dv = uv − ∫v du · LIATE for u · verify by differentiating", "∫u dv = uv − ∫v du · LIATE per u · verifica derivando")}/>
      <Next dark={dark} onClick={next} label={tr("Two curves, one gap →", "Due curve, un divario →")}/>
    </motion.div>}
  </>
}

function Int_S7({next,dark}){
  const pal=P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  // THE PLAYGROUND OPENED ON ITS OWN PUNCHLINE. Parked at 0.50 the strip
  // already stood where the gap is widest, with the line under the slider
  // printing that in words, which is the one thing there is to find here by
  // dragging. It opens short of the middle instead, a plain free slider, and
  // the widest-gap sentence only prints once the strip is actually there.
  const[xVal,setXVal]=useState(0.18)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=200
  const g=x=>x        // top curve: y=x
  const f=x=>x*x      // bottom curve: y=x²
  const sx=v=>22+(v+0.05)/1.15*(W-30)
  const sy=v=>H-18-(v/1.3)*(H-28)
  const stripX=Math.max(0.04,Math.min(0.96,xVal))
  const gap=g(stripX)-f(stripX)

  const gPts=(()=>{const p=[];for(let i=0;i<=60;i++){const xv=i/60*1.1;p.push(`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(g(xv)).toFixed(1)}`)}return p.join(" ")})()
  const fPts=(()=>{const p=[];for(let i=0;i<=60;i++){const xv=i/60*1.1;p.push(`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(f(xv)).toFixed(1)}`)}return p.join(" ")})()
  const fillPts=(()=>{
    const top=[],bot=[]
    for(let i=0;i<=50;i++){const xv=i/50;top.push(`${sx(xv).toFixed(1)},${sy(g(xv)).toFixed(1)}`);bot.push(`${sx(xv).toFixed(1)},${sy(f(xv)).toFixed(1)}`)}
    return[...top,...bot.reverse()].join(" ")
  })()


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        // The headline under this says the same thing from the better end:
        // "Take the whole area, then give back the part you did not want."
        // Two statements of one fact, and the weaker one first.
        text:tr("Two curves, and the answer is smaller than the area under either of them. Work out why before you read on.", "Due curve, e la risposta è più piccola dell'area sotto ciascuna delle due. Capisci perché prima di leggere oltre.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">{tr(<>Area Between Curves</>, <>Area tra due curve</>)}</SlideEyebrow>

      {/* Hook */}
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        {/* The headline says what the subtraction is FOR and stops counting:
            there are two integrals and one subtraction, so "two integrals
            minus one integral equals the gap" does not parse into any
            arithmetic. The sentence under it already states the idea. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          Take the whole area, then give back the part you did not want.
        </>, <>Prendi tutta l'area, poi restituisci la parte che non volevi.</>)}</div>
        {/* THE THREAD: opens from what the last slide left behind. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          You already own the tool for this and it arrived on slide two: an area under the axis
          counts against. Everything on this slide is that one fact, used on purpose instead of
          survived.
        </>, <>Lo strumento per questo ce l'hai già ed è arrivato nella slide due: un'area sotto l'asse conta contro. Tutto in questa slide è quel solo fatto, usato apposta invece che subito.</>)}</div>
        {/* "Push f below the axis" ordered an interaction that is not on
            this page. The plot is fixed at g = x over f = x² on [0, 1], where
            f never leaves the upper half, and the single control moves the
            strip sideways. The case is stated rather than handed to the
            reader as something to go and do. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.8}}>{tr(<>
          The area under g(x) reaches all the way down to the x-axis, so it carries the strip
          you want plus everything underneath it. While f sits above the axis too, that
          everything underneath is exactly the area under f, and it is the part you do not
          want. Subtract:{" "}
          <strong style={{color:pal.sageT}}>∫g − ∫f = ∫(g−f)</strong>. Where f dips below the axis
          the picture changes while the formula does not, because subtracting a negative height
          puts that strip back in.
        </>, <>L'area sotto g(x) arriva fino all'asse x, quindi porta con sé la striscia che vuoi più tutto quello che sta sotto. Finché anche f sta sopra l'asse, quel tutto ciò che sta sotto è esattamente l'area sotto f, ed è la parte che non vuoi. Sottrai: <strong style={{color:pal.sageT}}>∫g − ∫f = ∫(g−f)</strong>. Dove f scende sotto l'asse il disegno cambia mentre la formula no, perché sottrarre un'altezza negativa rimette dentro quella striscia.</>)}</div>
      </div>

      {/* Formula */}
      <div style={{textAlign:"center",padding:"0.9rem 1rem 0.7rem",marginBottom:"1.1rem",
        borderRadius:12,background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
        border:`2px solid ${pal.sage}55`,
        boxShadow:dark?`0 4px 20px ${pal.sage}33`:`0 4px 14px ${pal.sage}18`}}>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.7rem,8.0vw,2.3rem)",fontWeight:800,
          color:pal.sageT,marginBottom:"0.3rem",lineHeight:1.2,letterSpacing:"-0.02em"}}>
          A = ∫ₐᵇ [<span style={{color:pal.sageT}}>g(x)</span> − <span style={{color:pal.warmT}}>f(x)</span>] dx
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{tr(<>
          where g(x) ≥ f(x) throughout [a, b]
        </>, <>dove g(x) ≥ f(x) su tutto [a, b]</>)}</div>
      </div>
      <DoPill dark={dark} color={pal.sand} cue="↔">{tr(<>Drag the strip</>, <>Trascina la striscia</>)}</DoPill>
    </motion.div>

    {/* Interactive SVG */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.5)":"0 8px 36px rgba(0,0,0,0.12)"}}>

      {/* Header */}
      <div style={{
        background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.8rem 1.3rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:"rgba(255,255,255,0.72)",marginBottom:"0.2rem"}}>
            {/* THE LINE BROKE INSIDE A TERM, leaving "f(x) =" at the end of
                one line and "x²" at the start of the next. Each term is one
                unbreakable piece now, with the only break opportunities left
                sitting beside the dividers. */}
            <span style={{whiteSpace:"nowrap"}}>g(x) = x</span>{" "}
            <span style={{opacity:0.45,padding:"0 0.4rem"}}>│</span>{" "}
            <span style={{whiteSpace:"nowrap"}}>f(x) = x²</span>{" "}
            <span style={{opacity:0.45,padding:"0 0.4rem"}}>│</span>{" "}
            <span style={{whiteSpace:"nowrap"}}>[0, 1]</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:"#fff",fontWeight:700}}>{tr(<>
            One vertical strip, measured as you drag it
          </>, <>Una striscia verticale, misurata mentre la trascini</>)}</div>
        </div>
        <div style={{textAlign:"right"}}>
          {/* This readout IS the length of the sand strip drawn on the plot,
              so it wears the strip's colour, as the insight line under the
              slider already does. Printed in plain white, the only way to
              pair the number with the thing it measures is the label. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:"rgba(255,255,255,0.7)"}}>{tr(<>gap at x=</>, <>divario in x=</>)}{stripX.toFixed(2)}</div>
          <motion.div key={gap.toFixed(3)} initial={{scale:1.18}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
              // sandT is the text variant for the PAGE, and this number is on
              // the dark green header: measured 1.92:1. This is sand lifted
              // for that band, 5.00:1 against its lighter stop, still the
              // colour of the strip it measures.
              color:"#e8d49a",fontWeight:800,lineHeight:1}}>{gap.toFixed(3)}</motion.div>
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e1208":"#f4f8f0"}}>
        {/* With the axis 18px off the floor the x numbers have nowhere to go
            and land inside the shaded region between the curves, so the frame
            gets sixteen more pixels below the axis, scales untouched. */}
        {/* Two curves and one strip standing between them. The strip is the
            integrand made visible, so its height leads and the lens-shaped
            region it sweeps follows: that order is the formula, a gap summed
            up, rather than a region with a line drawn in it. The two ends,
            where the curves meet and the gap is nothing, are named when the
            strip gets there, because that is what makes the limits 0 and 1
            something other than two numbers to copy down. */}
        <svg role="img" aria-label={tr(`Two curves rising together from the origin and meeting again at 1, 1: the straight line y equals x above and the parabola y equals x squared below it. The lens-shaped region they enclose is shaded, and a vertical strip stands across it at x equals ${say(stripX)}, reaching from the parabola up to the line, ${gap<0.02?"so short there that the two curves have all but closed on each other":`a height of ${say(gap,3)}`}. That height is the gap the integral adds up, widest near the middle and nothing at either end.`, `Due curve che salgono insieme dall'origine e si incontrano di nuovo in 1, 1: la retta y uguale x sopra e la parabola y uguale x al quadrato sotto. La regione a forma di lente che racchiudono è ombreggiata, e una striscia verticale la attraversa in x uguale ${say(stripX)}, dalla parabola fino alla retta, ${gap<0.02?"così corta lì che le due curve si sono quasi richiuse una sull'altra":`alta ${say(gap,3)}`}. Quell'altezza è il divario che l'integrale somma, più largo vicino al centro e nullo a entrambi gli estremi.`)}
          viewBox={`0 0 ${W} ${H+16}`} width="100%" style={{display:"block"}}>
          {[0,0.5,1].map(y=>(
            <line key={y} x1={22} y1={sy(y)} x2={W-8} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>
          ))}
          {/* The slide asks you to read a gap (g − f) off the picture, so
              the picture carries the ruler that makes a gap readable. x runs
              270/1.15 px per unit and y 172/1.3, which is why the two scales
              are passed separately. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H+16}
            sx={(W-30)/1.15} sy={(H-28)/1.3} dark={dark} part="lines"/>

          {/* Filled area */}
          <polygon points={fillPts} fill={pal.sage} opacity={0.28}/>

          {/* Curves */}
          <path d={gPts} fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"/>
          <path d={fPts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>

          {/* Vertical strip. The headline above this plot claims you take
              the whole column down to the axis and then give back the part
              under f, so the strip carries both halves: sand above f is the
              gap that counts, the dashed warm length below it is the piece
              the subtraction throws away, and it wears f's own colour because
              that is the curve that owns it. Together they are the full
              column ∫g. */}
          <line x1={sx(stripX)} y1={sy(f(stripX))} x2={sx(stripX)} y2={sy(0)}
            stroke={pal.warm} strokeWidth={5} strokeLinecap="butt"
            strokeDasharray="3,4" opacity={0.5}/>
          <line x1={sx(stripX)} y1={sy(g(stripX))} x2={sx(stripX)} y2={sy(f(stripX))}
            stroke={pal.sand} strokeWidth={5} strokeLinecap="round" opacity={0.95}/>
          <circle cx={sx(stripX)} cy={sy(g(stripX))} r={5} fill={pal.sage} stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={2}/>
          <circle cx={sx(stripX)} cy={sy(f(stripX))} r={5} fill={pal.warm} stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={2}/>

          {/* Intersection dots. Their 0 and 1 captions are printed by the
              frame itself, at the same x, so only the dots remain here. */}
          {[0,1].map(x=>(
            <circle key={x} cx={sx(x)} cy={sy(x)} r={5} fill={pal.sand} stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={2}/>
          ))}

          {/* Names and numbers last. "g=x" sat at x=0.88, which is where
              the two curves close on each other and where the intersection
              dot is: its own "x" was underneath the warm curve. It moves to
              the open paper above the green line, and everything printed
              here is outlined in the panel's colour. */}
          <text {...figHalo(dark?"#0e1208":"#f4f8f0")} x={sx(0.56)} y={sy(g(0.56))-17} fontSize={14} fontFamily="Fraunces,serif"
            fill={TXT(pal.sage, dark)} fontWeight={700}>g=x</text>
          <text {...figHalo(dark?"#0e1208":"#f4f8f0")} x={sx(0.88)} y={sy(f(0.88))+20} fontSize={14} fontFamily="Fraunces,serif"
            fill={TXT(pal.warm, dark)} fontWeight={700}>f=x²</text>
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H+16}
            sx={(W-30)/1.15} sy={(H-28)/1.3} dark={dark}
            part="labels" bg={dark?"#0e1208":"#f4f8f0"}/>
        </svg>
      </div>

      {/* Slider + live insight */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.3rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <PiSlider min={0.04} max={0.96} step={0.01} value={xVal} color={pal.sage} dark={dark}
          ariaLabel={tr("x, where the strip sits", "x, dove sta la striscia")}
          readout={`x = ${stripX.toFixed(2)}`}
          onChange={e=>setXVal(Number(e.target.value))}/>
        <motion.div key={Math.round(stripX*20)} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.7}}>
          {/* "At x=0.18: gap = 0.18 − 0.032 = 0.148" printed the strip’s x a
              second time after the slider readout and its height a second
              time after the header, both within a screen. The header owns the
              answer and the slider owns the x: what is left for this line is
              the subtraction behind them, which neither shows. */}{tr(<>
          The strip’s height is the line minus the parabola,{" "}
          <strong style={{color:pal.sandT}}>{stripX.toFixed(2)} − {(stripX*stripX).toFixed(3)}</strong>,
          and that is the quantity the integral adds up.
          </>, <>L'altezza della striscia è la retta meno la parabola, <strong style={{color:pal.sandT}}>{stripX.toFixed(2).replace(".", ",")} − {(stripX*stripX).toFixed(3).replace(".", ",")}</strong>, ed è la quantità che l'integrale somma.</>)}{gap<0.05&&tr(" Near the endpoints the gap vanishes: the curves meet at x=0 and x=1.", " Vicino agli estremi il divario sparisce: le curve si incontrano in x=0 e x=1.")}
          {gap>=0.05&&Math.abs(stripX-0.5)>=0.05&&stripX<0.5&&tr(" The gap is widening.", " Il divario si sta allargando.")}
          {Math.abs(stripX-0.5)<0.05&&<strong style={{color:pal.sageT}}>{tr(<> Widest gap at x=0.5.</>, <> Il divario più largo in x=0,5.</>)}</strong>}
          {gap>=0.05&&Math.abs(stripX-0.5)>=0.05&&stripX>=0.5&&tr(" Past the midpoint, the gap narrows back towards zero.", " Oltre il punto medio, il divario si restringe di nuovo verso zero.")}
        </motion.div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Now the computation, written out", "Ora il calcolo, scritto per esteso"), node:<>
    {/* Computation: clean, readable */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}44`,
      boxShadow:dark?`0 4px 20px ${pal.sage}22`:`0 4px 14px ${pal.sage}14`}}>
      <div style={{background:dark?`${pal.sage}18`:`${pal.sage}0c`,
        padding:"0.7rem 1.2rem",borderBottom:`1px solid ${pal.sage}30`}}>
        {/* The integral being computed, announcing the block that computes
            it, is set larger than the captions around it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
          color:pal.sageT,fontWeight:800}}>{tr(<>Compute ∫₀¹ (x − x²) dx</>, <>Calcola ∫₀¹ (x − x²) dx</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.2rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {l:tr("Antiderivative:", "Primitiva:"),r:"x²/2 − x³/3"},
          {l:tr("At x = 1:", "In x = 1:"),"r":"1/2 − 1/3 = 1/6"},
          {l:tr("At x = 0:", "In x = 0:"),"r":"0"},
          {l:tr("Area =", "Area ="),r:tr("1/6 ≈ 0.167", "1/6 ≈ 0,167"),hi:true},
        ].map(({l,r,hi})=>(
          <div key={l} style={{display:"flex",gap:"1rem",alignItems:"baseline",
            padding:hi?"0.5rem 0.7rem":"0",borderRadius:hi?9:0,
            background:hi?dark?`${pal.sage}18`:`${pal.sage}0a`:"transparent",
            border:hi?`1px solid ${pal.sage}33`:"none"}}>
            {/* The antiderivative and both evaluations are the actual
                computation this slide leaves you with, so they are not set at
                0.95rem below an answer at 1.1rem. */}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.sageT,fontWeight:700,minWidth:132,flexShrink:0}}>{l}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:hi?"1.45rem":"1.2rem",
              color:TXT(hi?pal.warmT:pal.ink, dark),fontWeight:hi?800:500,lineHeight:1.45}}>{r}</span>
          </div>
        ))}
      </div>
    </div>

      </>},
      {cue:tr("Which curve goes on top, and why it is safe", "Quale curva va sopra, e perché è sicuro"), node:<>
    {/* The question below turns entirely on deciding which of two curves is
        on top, so the procedure for settling it, and the reason it is safe,
        is taught here before it is needed. Asserting the condition (g(x) ≥
        f(x)) without teaching how you settle it leaves a reader guessing from
        the shape, and x and x³ swap places at x = 1, so guessing is wrong
        outside [0,1]. */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>{tr(<>
        Before you integrate: which one is on top?
      </>, <>Prima di integrare: quale sta sopra?</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>{tr(<>
        Test <span style={{color:pal.sandT}}>one single point</span> between the crossings, and it
        settles the whole interval.
      </>, <>Prova <span style={{color:pal.sandT}}>un solo punto</span> tra gli incroci, e decide tutto l'intervallo.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>{tr(<>
        Two continuous curves can only swap places where they meet. So between consecutive
        intersections, whoever is on top at one x is on top at{" "}
        <b style={{color:pal.sandT}}>every</b> x there. Pick the easiest point in the middle and
        test both. No sketching.
      </>, <>Due curve continue possono scambiarsi di posto solo dove si incontrano. Quindi tra due intersezioni consecutive, quella che sta sopra in una x sta sopra in <b style={{color:pal.sandT}}>ogni</b> x lì. Scegli il punto più comodo in mezzo e prova entrambe. Niente disegni.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",gap:"0.55rem"}}>
        <div style={{borderRadius:12,padding:"0.7rem 0.85rem",
          border:`1.5px solid ${pal.sage}66`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            color:pal.sageT,marginBottom:"0.2rem"}}>{tr(<>Solve g = f first</>, <>Risolvi prima g = f</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{tr(<>
            When the region is closed by the curves themselves, those roots are your limits a and b. Either way, they are the only places the order can flip.
          </>, <>Quando la regione è chiusa dalle curve stesse, quelle radici sono i tuoi estremi a e b. In ogni caso, sono gli unici punti in cui l'ordine può cambiare.</>)}</div>
        </div>
        <div style={{borderRadius:12,padding:"0.7rem 0.85rem",
          border:`1.5px solid ${pal.warm}66`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            color:pal.warmT,marginBottom:"0.2rem"}}>{tr(<>If they cross inside</>, <>Se si incrociano dentro</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{tr(<>
            Split the integral at the crossing and do each stretch with its own top curve.
          </>, <>Dividi l'integrale nell'incrocio e fai ogni tratto con la sua curva superiore.</>)}</div>
        </div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.6rem"}}>{tr(<>
        Get the order backwards and you will not get an error, <strong style={{color:pal.warmT}}>you will get the right number with
        a minus sign in front of it</strong>. That is the same signed-area bookkeeping from earlier,
        catching you again.
      </>, <>Sbaglia l'ordine e non otterrai un errore, <strong style={{color:pal.warmT}}>otterrai il numero giusto con un segno meno davanti</strong>. È la stessa contabilità dell'area con segno di prima, che ti becca di nuovo.</>)}</div>
    </div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION WAS ON SCREEN BEFORE THE ROUTE WAS WALKED.
        Written after the route, it sat in the opening state asking for
        rules that live in beats the reader had not pressed: on the
        antiderivative slide the quick one needs the power rule, the
        integral of cos and linearity, and the opening state shows only
        the definition and the +C argument. A question waits for the
        material it is about. */}
    {walked && (<>

    {/* `listen`: the one-point test was just stated in the card above, and
        this question exists to find out whether it was read. */}
    {/* The third option is the same two integrals ADDED, the genuine slip it
        is meant to represent. Integrating them separately and adding IS the
        correct setup by linearity and evaluates to the same 1/4, which gives
        the question two defensible answers. The fourth option is a symmetry
        assumption rather than a restatement of the method, and the tip does
        not say that cubing a number below one makes it smaller, which is the
        fact the question asks for. */}
    <MCQ dark={dark} topic={tr("Setting up top minus bottom", "Impostare sopra meno sotto")}
      accent={pal.sage}
      flavour="listen"
      coachTip={tr("Pick a number between 0 and 1 and work out both heights at it. Whichever is larger goes first, and no option survives disagreeing with that.", "Scegli un numero tra 0 e 1 e calcola entrambe le altezze lì. Quella più grande va per prima, e nessuna opzione sopravvive se non è d'accordo.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["y = x","y = x³","on [0, 1]"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Which <b style={{color:pal.sageT}}>setup</b> gives the area between them?
        </>, <>Quale <b style={{color:pal.sageT}}>impostazione</b> dà l'area tra le due?</>)}</div>
      </>}
      options={[
        tr("∫₀¹ (x − x³) dx, because x ≥ x³ on [0,1]", "∫₀¹ (x − x³) dx, perché x ≥ x³ su [0,1]"),
        tr("∫₀¹ (x³ − x) dx, integrating bottom minus top", "∫₀¹ (x³ − x) dx, integrando sotto meno sopra"),
        tr("∫₀¹ x dx + ∫₀¹ x³ dx, adding the area under each curve", "∫₀¹ x dx + ∫₀¹ x³ dx, sommando l'area sotto ciascuna curva"),
        tr("∫₀^0.5 (x − x³) dx, then double it by symmetry", "∫₀^0,5 (x − x³) dx, poi raddoppiala per simmetria"),
      ]}
      wrongNotes={[
        null,
        tr("The order is upside down, so this comes out negative. Test one point: at x = 0.5 the line is at 0.5 and the cubic at 0.125, so the line is the one on top.", "L'ordine è capovolto, quindi questa viene negativa. Prova un punto: in x = 0,5 la retta sta a 0,5 e la cubica a 0,125, quindi sopra c'è la retta."),
        tr("Adding the two areas counts the strip under the lower curve twice and never measures the gap. The gap is a difference, taken strip by strip.", "Sommare le due aree conta due volte la striscia sotto la curva inferiore e non misura mai il divario. Il divario è una differenza, presa striscia per striscia."),
        tr("There is no symmetry to lean on here: the gap opens widest around x = 0.58 and closes at both ends, so the two halves of the interval are not mirror images.", "Qui non c'è nessuna simmetria su cui appoggiarsi: il divario si apre al massimo intorno a x = 0,58 e si chiude a entrambi gli estremi, quindi le due metà dell'intervallo non sono speculari."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>They meet at x = 0 and x = 1, so those are the limits.</>, <>Si incontrano in x = 0 e x = 1, quindi quelli sono gli estremi.</>)}</>,
          <>{tr(<>Test the midpoint: at x = 0.5, x gives <strong>0.5</strong> while x³ gives <strong>0.125</strong>, so the line is on top throughout.</>, <>Prova il punto medio: in x = 0,5, x dà <strong>0,5</strong> mentre x³ dà <strong>0,125</strong>, quindi la retta sta sopra per tutto il tratto.</>)}</>,
          <>{tr(<>Top minus bottom: <strong>∫₀¹(x − x³)dx = [x²/2 − x⁴/4]₀¹ = 1/2 − 1/4 = 1/4</strong>.</>, <>Sopra meno sotto: <strong>∫₀¹(x − x³)dx = [x²/2 − x⁴/4]₀¹ = 1/2 − 1/4 = 1/4</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label={tr("Why you cannot do half and double it", "Perché non puoi farne metà e raddoppiare")}>{tr(<>
          The gap x − x³ is not symmetric about the middle. It is widest at x = 1/√3, which sits
          nearer 1 than 0, so the first half is worth only <strong>0.219</strong> doubled.
        </>, <>Il divario x − x³ non è simmetrico rispetto al centro. È massimo in x = 1/√3, che sta più vicino a 1 che a 0, quindi la prima metà raddoppiata vale solo <strong>0,219</strong>.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Between two crossings the order never changes, so one test point decides the whole integral. That is the only reason <i>top minus bottom</i> is allowed to be a single formula.</>, <>Tra due incroci l'ordine non cambia mai, quindi un solo punto di prova decide tutto l'integrale. È l'unica ragione per cui <i>sopra meno sotto</i> può essere una formula sola.</>)}</>}
      hint={tr("Both curves meet at both ends, so the ends are no help whatever. Pick any x strictly between them and compare the two heights there. Then ask why that one point is allowed to speak for the whole interval.", "Entrambe le curve si incontrano a entrambi gli estremi, quindi gli estremi non aiutano per niente. Scegli una x qualsiasi strettamente in mezzo e confronta lì le due altezze. Poi chiediti perché quel solo punto può parlare per tutto l'intervallo.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("∫₀¹(x³ − x) dx comes out at −1/4. A region cannot have a negative area, so that option announces its own mistake before you check anything else.", "∫₀¹(x³ − x) dx viene −1/4. Una regione non può avere area negativa, quindi quell'opzione annuncia il proprio errore prima che tu controlli altro."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here saying to identify which curve is on top before
          integrating: that is the heading of the card directly above the
          question and the substance of its takeaway. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("A = ∫ₐᵇ [top − bottom] dx · check which is on top first", "A = ∫ₐᵇ [sopra − sotto] dx · controlla prima quale sta sopra")}/>
      <Next dark={dark} onClick={next} label={tr("Where this piles up in the world →", "Dove si accumula tutto questo nel mondo →")}/>
    </motion.div>}
    </>)}
  </>
}

function Int_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These accordions were single-select, so opening
  // the next card closed the one you had just read, which is the app's
  // oldest rule broken by one line of state.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePick=i=>setPicked(p=>{const n=new Set(p); n.has(i)?n.delete(i):n.add(i); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const apps=[
    {
      icon:"🚀",col:"#d04808",
      label:tr("Physics", "Fisica"),
      formula:"W = ∫ F(x) dx",
      title:tr("Force, work and displacement", "Forza, lavoro e spostamento"),
      body:(dark)=><ExBeats dark={dark} accent="#d04808" beats={[
        {k:tr("Why multiplying is not enough", "Perché moltiplicare non basta"), read:<>{tr(<>A constant force is nothing, just multiply. But
          real forces never hold still: springs get harder to stretch, gravity weakens with
          distance, rocket thrust changes as the fuel burns off.</>, <>Una forza costante non è niente, basta moltiplicare. Ma le forze vere non stanno mai ferme: le molle diventano più dure da tendere, la gravità si indebolisce con la distanza, la spinta di un razzo cambia mentre brucia il carburante.</>)}</>},
        {k:tr("So integrate instead", "Quindi integra"), read:<>{tr(<>Integrating F(x) over distance gives total{" "}
          <strong style={{color:TXT("#d04808", dark)}}>work</strong>. Integrating velocity gives
          displacement. Integrating acceleration gives velocity. Every equation of motion is an
          integral somewhere.</>, <>Integrare F(x) sulla distanza dà il <strong style={{color:TXT("#d04808", dark)}}>lavoro</strong> totale. Integrare la velocità dà lo spostamento. Integrare l'accelerazione dà la velocità. Ogni equazione del moto è un integrale da qualche parte.</>)}</>},
      ]}/>,
    },
    {
      icon:"🎲",col:"#2060c0",
      label:tr("Probability", "Probabilità"),
      formula:"P(a≤X≤b) = ∫ₐᵇ f(x) dx",
      title:tr("Continuous distributions", "Distribuzioni continue"),
      body:(dark)=><ExBeats dark={dark} accent="#2060c0" beats={[
        {k:tr("The question that breaks counting", "La domanda che rompe il contare"), read:<>{tr(<>Flip a coin and you get two outcomes you
          can count. Now ask the odds that somebody is exactly 1.7500000 metres tall. Zero.
          Height is continuous, and that answer still bothers me.</>, <>Lancia una moneta e ottieni due esiti che puoi contare. Ora chiediti la probabilità che qualcuno sia alto esattamente 1,7500000 metri. Zero. L'altezza è continua, e quella risposta mi turba ancora.</>)}</>},
        {k:tr("So probability becomes area", "Quindi la probabilità diventa area"), read:<>{tr(<>For continuous quantities, probability{" "}
          <strong style={{color:TXT("#2060c0", dark)}}>is</strong> area. The normal distribution,
          the exponential and the uniform are all defined by their density functions f(x), where
          the integral over all x equals 1.</>, <>Per le grandezze continue, la probabilità <strong style={{color:TXT("#2060c0", dark)}}>è</strong> un'area. La distribuzione normale, quella esponenziale e quella uniforme sono tutte definite dalle loro funzioni di densità f(x), il cui integrale su tutte le x vale 1.</>)}</>},
      ]}/>,
    },
    {
      icon:"💹",col:pal.sage,
      label:tr("Economics", "Economia"),
      formula:<>CS = ∫₀<sup>Q*</sup> [D(q) − P*] dq</>,
      title:tr("Consumer surplus and welfare", "Surplus del consumatore e benessere"),
      body:(dark)=><ExBeats dark={dark} accent={P(dark).sage} beats={[
        {k:tr("The gap between two prices", "Il divario tra due prezzi"), read:<>{tr(<>The demand curve shows what people would pay. The
          market price is what they actually pay. The difference is{" "}
          <strong style={{color:P(dark).sageT}}>consumer surplus</strong>.</>, <>La curva di domanda mostra quanto pagherebbe la gente. Il prezzo di mercato è quanto paga davvero. La differenza è il <strong style={{color:P(dark).sageT}}>surplus del consumatore</strong>.</>)}</>},
        {k:tr("And the gap is a shape", "E il divario è una figura"), read:<>{tr(<>It is, genuinely, a patch of a graph. Every welfare
          calculation in economics is an integral: profit maximisation, deadweight loss and tax
          incidence are all areas under curves.</>, <>È, davvero, una porzione di grafico. Ogni calcolo del benessere in economia è un integrale: massimizzazione del profitto, perdita secca e incidenza delle tasse sono tutte aree sotto curve.</>)}</>},
      ]}/>,
    },
    {
      icon:"📐",col:"#7050d0",
      label:tr("Geometry", "Geometria"),
      formula:"L = ∫√(1 + [f′(x)]²) dx",
      title:tr("Arc length, volumes, surfaces", "Lunghezza d'arco, volumi, superfici"),
      // The reason comes before the formula.
      body:(dark)=><ExBeats dark={dark} accent="#7050d0" beats={[
        {k:tr("The question", "La domanda"), read:<>{tr(<>How long is a bendy road? Not the distance between its ends,
          the length you actually drive.</>, <>Quanto è lunga una strada tutta curve? Non la distanza tra i suoi estremi, la lunghezza che percorri davvero.</>)}</>},
        {k:tr("Zoom in and it is Pythagoras", "Ingrandisci ed è Pitagora"), read:<>{tr(<>Far enough in, any stretch of curve is a
          straight line, which means it is the hypotenuse of a triangle you already know how to
          measure. Add up every one of those tiny hypotenuses and you have{" "}
          <strong style={{color:TXT("#7050d0", dark)}}>∫√(1+f′²)dx</strong>, Pythagoras repeated
          until the curve runs out.</>, <>Abbastanza da vicino, qualunque tratto di curva è una retta, il che vuol dire che è l'ipotenusa di un triangolo che sai già misurare. Somma ognuna di quelle minuscole ipotenuse e hai <strong style={{color:TXT("#7050d0", dark)}}>∫√(1+f′²)dx</strong>, Pitagora ripetuto finché la curva non finisce.</>)}</>},
        {k:tr("And the same move builds the rest", "E la stessa mossa costruisce il resto"), read:<>{tr(<>Volumes of revolution (π∫f²dx) and
          surface areas come out of it too. The integral <em>builds</em> geometry from
          scratch.</>, <>Ne vengono fuori anche i volumi di rotazione (π∫f²dx) e le aree delle superfici. L'integrale <em>costruisce</em> la geometria da zero.</>)}</>},
      ]}/>,
    },
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Four subjects that do not talk to each other. You already know the thing they have in common.", "Quattro materie che non si parlano. Sai già che cosa hanno in comune.") },
    ]}/>
    {/* ── Header ── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">{tr(<>Applications</>, <>Applicazioni</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          Anywhere something piles up continuously, this is the answer.
        </>, <>Ovunque qualcosa si accumula in modo continuo, questa è la risposta.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.8}}>{tr(<>
          Four fields that share no vocabulary and one idea underneath all of them.
        </>, <>Quattro campi che non condividono nessun vocabolario e un'idea sotto tutti.</>)}</div>
      </div>
      {/* A 2×2 STRIP OF THE SAME FOUR FIELDS USED TO SIT HERE, with the
          same icons and the same labels as the four cards directly below
          it, which are themselves the menu. It added nothing and pushed
          the content a screen down. */}
      <DoPill dark={dark} color={pal.warm} cue="▾" center={false}>{tr(<>Open a field</>, <>Apri un campo</>)}</DoPill>
    </motion.div>

    {/* ── Four application cards ── */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {apps.map(({icon,col,label,formula,title,body},i)=>(
        <motion.div key={label}
          initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${picked.has(i)?col:`${col}50`}`,
            boxShadow:picked.has(i)?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          {/* Header row. No dead `background:"none"` ahead of the
              conditional, same as on the parts slide. */}
          <button onClick={()=>togglePick(i)}
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked.has(i)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",
              transition:"background 0.2s"}}>
            {/* Icon in colored circle */}
            <div style={{width:44,height:44,borderRadius:"50%",
              background:dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}55`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1.4rem",flexShrink:0}}>
              {icon}
            </div>
            <div style={{flex:"1 1 11rem",minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:700,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.15rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:TXT(picked.has(i)?col:pal.ink, dark),fontWeight:700,
                transition:"color 0.2s"}}>{title}</div>
            </div>
            {/* These formulas are up to 229px of unbreakable monospace. Held
                at flexShrink:0 beside the title they ran off the end of a
                card that clips, so on a phone the right half of each one was
                simply gone. The row wraps now and the formula takes the next
                line whole. */}
            <div style={{textAlign:"right",flex:"1 1 auto",minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                overflowWrap:"anywhere",
                color:TXT(col, dark),fontWeight:700,marginBottom:"0.2rem"}}>{formula}</div>
              <motion.span animate={{rotate:picked.has(i)?180:0}}
                transition={{duration:0.25}}
                style={{color:TXT(col, dark),display:"inline-block",fontSize:"0.93rem"}}>▼</motion.span>
            </div>
          </button>

          {/* Expanded body */}
          <AnimatePresence>
            {picked.has(i)&&(
              <motion.div
                initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0.8rem 1.2rem 1rem",
                  borderTop:`1px solid ${col}33`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.9}}>
                  {typeof body==="function"?body(dark):body}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* ── Closing insight ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        border:`1.5px solid ${pal.warm}55`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.85}}>{tr(<>
      The integral isn’t a thing that lives inside a calculus class.
      It’s what{" "}
      <strong style={{color:pal.warmT}}>accumulation</strong> looks like written down, and accumulation is everywhere.
      Once you have seen it you cannot stop seeing it, and nobody tells you that until after the exam.
    </>, <>L'integrale non è una cosa che vive dentro un corso di analisi. È l'aspetto che ha l'<strong style={{color:pal.warmT}}>accumulo</strong> quando lo scrivi, e l'accumulo è ovunque. Una volta che l'hai visto non riesci più a non vederlo, e nessuno te lo dice fino a dopo l'esame.</>)}</motion.div>

    {/* Every distractor here is a real misconception rather than a
        near-miss number, so the explanation names each one: this is the
        module's closing question and it earns the space. */}
    {/* `last`: the closing question of the Learn track, and it deliberately
        closes the loop back to the opening slide. */}
    <MCQ dark={dark} topic={tr("Rate back to total", "Dal tasso al totale")}
      accent={pal.warm}
      flavour="last"
      coachTip={tr("Velocity is different at every instant, so any method that quietly picks one number is wrong.", "La velocità è diversa in ogni istante, quindi qualunque metodo che scelga in silenzio un numero solo è sbagliato.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.45rem"}}>v(t) = 3t²</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          What is the <b style={{color:pal.warmT}}>displacement</b> from t = 0 to t = 2?
        </>, <>Qual è lo <b style={{color:pal.warmT}}>spostamento</b> da t = 0 a t = 2?</>)}</div>
      </>}
      /* The four options were not the same shape. Only the right one
         carried its working, "[t³]₀² = 8", and only the right one named its
         method, "by integrating", on the closing slide of a chapter about
         integrating: it could be picked out without reading the question.
         All four are computations now, each the same length, and choosing
         between them is the thing the slide has been teaching. */
      options={["[t³]₀² = 8","3 × 2² = 12","v(1) × 2 = 6","1/2 × 2 × 4 = 4"]}
      wrongNotes={[
        null,
        tr("That is v at the final instant and nothing else. A speed only becomes a distance once it has been summed over the time it lasted.", "Quella è v nell'istante finale e nient'altro. Una velocità diventa una distanza solo quando viene sommata sul tempo in cui è durata."),
        tr("That takes the speed at one moment and treats it as if it held for the whole two seconds. It never holds still: v runs from 0 up to 12.", "Quella prende la velocità in un momento e la tratta come se fosse durata per tutti i due secondi. Non sta mai ferma: v va da 0 fino a 12."),
        tr("That is the area of a triangle, the shape v would sweep out if it rose in a straight line. v = 3t² curves, and no straight-line shortcut measures a curve.", "Quella è l'area di un triangolo, la figura che v disegnerebbe se salisse in linea retta. v = 3t² si curva, e nessuna scorciatoia rettilinea misura una curva."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="∫₀² 3t² dt = [t³]₀² = 8"
          caption={<>{tr(<>Velocity is a rate, so displacement is its integral.</>, <>La velocità è un tasso, quindi lo spostamento è il suo integrale.</>)}</>}/>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"3 × 2² = 12", read:tr("never left velocity, since 3·2² is v(2) itself, a speed, and a speed is not a distance.", "non ha mai lasciato la velocità, visto che 3·2² è v(2) stessa, una velocità, e una velocità non è una distanza.") },
          { term:"v(1) × 2 = 6", read:tr("averaged a curve, taking v at the halfway time as if it were the average of the trip.", "ha fatto la media di una curva, prendendo v a metà tempo come se fosse la media del viaggio.") },
          { term:"1/2 × 2 × 4 = 4", read:tr("read the velocity graph as a triangle running straight from v = 0 up to v = 4 at t = 2. The graph is a parabola and v(2) is 12, so that triangle has the wrong shape and the wrong height.", "ha letto il grafico della velocità come un triangolo che va dritto da v = 0 fino a v = 4 a t = 2. Il grafico è una parabola e v(2) vale 12, quindi quel triangolo ha la forma sbagliata e l'altezza sbagliata.") },
        ]}/>
        <div style={{marginTop:"0.75rem"}}>{tr(<>
          Only the integral follows a rate that keeps changing. The others either stop at a velocity
          or measure a straight-sided stand-in that this graph does not have.
        </>, <>Solo l'integrale segue un tasso che continua a cambiare. Gli altri o si fermano a una velocità o misurano un sostituto con lati dritti che questo grafico non ha.</>)}</div>
      </>}
      takeaway={<>{tr(<>Whenever a rate varies, reach for the antiderivative rather than any shortcut through averages or areas of simple shapes. Those shortcuts only ever work on straight lines.</>, <>Ogni volta che un tasso varia, usa la primitiva invece di una scorciatoia attraverso medie o aree di figure semplici. Quelle scorciatoie funzionano solo sulle rette.</>)}</>}
      hint={tr("Before you read a single option, work out what v is doing at t = 0 and what it is doing at t = 2. Then hold each method up and ask whether it measures the curve, or a straight-sided stand-in that is not on this graph.", "Prima di leggere una sola opzione, calcola che cosa fa v a t = 0 e che cosa fa a t = 2. Poi metti alla prova ogni metodo e chiediti se misura la curva, o un sostituto con lati dritti che non sta su questo grafico.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("3 × 2² = 12 is v at the final instant, which is a speed. Displacement is a distance, and the two are not the same kind of quantity.", "3 × 2² = 12 è v nell'istante finale, che è una velocità. Lo spostamento è una distanza, e le due non sono lo stesso tipo di grandezza."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        8. A velocity that never held still, turned back into a distance.{" "}
        <strong style={{color:pal.warmT}}>That’s the move a GPS makes every second it follows you down a road</strong>,
        and it is the move every slide before this was building towards.
      </>, <>8. Una velocità che non è mai stata ferma, ritrasformata in una distanza. <strong style={{color:pal.warmT}}>È la mossa che fa un GPS ogni secondo che ti segue lungo una strada</strong>, ed è la mossa verso cui stava costruendo ogni slide prima di questa.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("∫ accumulates: velocity→distance, force→work, density→probability", "∫ accumula: velocità→distanza, forza→lavoro, densità→probabilità")}/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}55`}}
        whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warmF},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}44`,letterSpacing:"0.01em"}}>{tr(<>
        Go to Practice →
      </>, <>Vai alla pratica →</>)}</motion.button>
    </motion.div>}
  </>
}

function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.warm,content:({next,dark})=><Int_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Int_S2 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Int_S3 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Int_S4 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Int_S5 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Int_S6 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Int_S7 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark,onGoToPractice})=><Int_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function IntegralsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Without it, Module skips its own
  // Learn/Practice intro for such a visit and this component then opens its
  // OWN landing page offering the same two choices again.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0);const slides=buildSlides(darkMode)
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > slides.length-1) setSlide(Math.max(0, slides.length-1)) },
    [slide, slides.length])

  // ── Entering Learn has to put the page back at the top ──────────────────
  // Swapping the view does not touch the scroll position, and the landing
  // page is long enough to scroll. A reader who had scrolled down to read
  // the Learn card and then pressed it landed partway into the first
  // slide, with the start of it above the fold and no sign of it.
  // Keyed on `view`, not on the button, because the call sites across the
  // modules are written three different ways. The 80ms lets the new view
  // mount so the scroll lands against the real document height.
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
  // `visited` tracks every slide index the reader has reached in this Learn
  // session, and the render below keeps each of those mounted permanently,
  // hidden with `display:none` when it is not the current one, so answered
  // questions, revealed hints and playground positions all sit exactly where
  // they were left. A `key={slide}` on the visible slide inside
  // AnimatePresence instead makes React unmount the whole subtree on every
  // navigation and
  // rebuild a fresh one, with fresh useState everywhere, on return. A slide
  // never reached is still not mounted, so nothing narrates or plays a sound
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // The current slide is tracked here rather than only in goNext, because any
  // other way of arriving at one, Previous or resuming a saved session at an
  // index nobody walked to in THIS session, moves `slide` to an index the
  // render guard below counts as unvisited and the page comes back empty with
  // only the header on it. Doing it here covers every route in, including
  // ones added later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  useEffect(()=>{if(view==="landing"||view==="practice")return;onSlideChange?.(slide,slides.length)},[slide,view])
  useEffect(()=>{piSilence();stopSpeaking()},[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    scrollPageToTop()
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){stopSpeaking();piSilence();if(slide>0){setSlide(s=>Math.max(s-1,0));scrollPageToTop()}else{setView("landing")}}
    {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
    if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}><div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}><span style={{color:pal.warmT}}>∫</span><span style={{color:pal.ink}}> f(</span><span style={{color:pal.sandT}}>x</span><span style={{color:pal.ink}}>) d</span><span style={{color:pal.sandT}}>x</span></div><svg aria-hidden="true" focusable="false" width="150" height="70" viewBox="0 0 150 70" style={{flexShrink:0,opacity:0.6}}><motion.path d="M 8 55 Q 75 -5 142 55" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1.1,ease:"easeInOut",delay:0.25}}/><motion.g initial={{opacity:0}} animate={{opacity:0.5}} transition={{delay:0.9}}>{[0,1,2,3,4,5,6].map(i=>{const x=20+i*18.7,t=(x-8)/134,y=55-30*(1-Math.pow(2*t-1,2));return <rect key={i} x={x} y={y} width={10} height={55-y} fill={pal.warm}/>})}</motion.g></svg></div><ChapterTitle dark={darkMode} pal={pal}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           title={<>{tr(<>The mathematics of accumulation.</>, <>La matematica dell'accumulo.</>)}</>}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           blurb={<>{tr(<>How do you add up infinitely many things that are each infinitely small? Archimedes spent his life on it. Newton and Leibniz answered it. The integral is that answer, and <strong style={{color:pal.warmT}}>it turns out to be the exact reverse of the derivative</strong>.</>, <>Come si sommano infinite cose ciascuna infinitamente piccola? Archimede ci ha passato la vita. Newton e Leibniz hanno risposto. L'integrale è quella risposta, e <strong style={{color:pal.warmT}}>si rivela l'esatto contrario della derivata</strong>.</>)}</>}/>{/* The four application labels that used to stand here, and why they are gone, are in chapterOut.jsx. The block itself is below the two doors, so a reader who already knows they want in is not made to read past it. */}<ChapterDoors n={22} dark={darkMode} pal={pal}
        learnDesc={tr("Adding up infinitely many infinitely small pieces: Riemann sums, the fundamental theorem, antiderivatives, substitution, parts, and the area between two curves.", "Sommare infiniti pezzi infinitamente piccoli: somme di Riemann, il teorema fondamentale, primitive, sostituzione, per parti, e l'area tra due curve.")}
        practiceDesc={tr("The difficulty tracks how you are doing, question by question.", "La difficoltà segue come stai andando, domanda dopo domanda.")}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      </motion.div>
  
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}>{tr(<><span aria-hidden="true">←</span> Previous</>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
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
        </div></div>
    {/* Every slide the reader has reached stays mounted here for the rest of
        the session (display:none when it is not the current one) instead of
        being swapped for a fresh instance on every navigation, so Previous
        returns the slide exactly as it was left. Framer Motion still plays
        each slide's enter animation, but only on its first real mount:
        flipping `display` on an already-mounted node never re-triggers
        initial to animate, so a revisit appears instantly, mid-progress, with
        no replayed intro and no replayed narration. */}
    <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
      {slides.map((s,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return(
          <div key={i} style={{display:i===slide?"block":"none"}}>
            <motion.div
              initial={{opacity:0,y:24,scale:0.98}}
              animate={{opacity:1,y:0,scale:1}}
              transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
              className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:16,
                padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m22s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
              <SlideAside n={22} i={i} dark={darkMode} />
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
