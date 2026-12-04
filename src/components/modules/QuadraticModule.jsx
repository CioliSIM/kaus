import { useState, useEffect, useLayoutEffect, useRef, createContext, useContext } from "react"
import { L } from "../lang"
import { scrollPageToTop } from "../pageTop"
import { motion, AnimatePresence } from "framer-motion"
import { useSounds } from "../useSounds"
import { coachSay, piPresence, piSilence, setCoachOverlayVisible, claimCoachOverlay, releaseCoachOverlay } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, isVoiceOn, SpeakThis } from "../Coach"
import SquarePlayground from "../SquarePlayground"
import { useCoachCompanion, CoachTakeover, CoachGuide } from "../CoachCompanion"
import Coach from "../Coach"
import { askText, splitAsk } from "../AskBlock"
import { litText, figHalo, whiteOn } from "../textSafe"
import { Seam, Upshot, Hi, neg, useFigK, figPx } from "../slideKit"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"

// ── Palette ───────────────────────────────────────────────────────────────────
const P = (dark) => ({
  ink:  dark ? "#e8e0d4" : "#1a1814",
  ink2: dark ? "#9e9080" : "#4a4540",
  bg:   dark ? "#0f0e0c" : "#f9f6f0",
  bg2:  dark ? "#181510" : "#f2ede4",
  bdr:  dark ? "#2a2620" : "#ddd5c8",
  card: dark ? "#1a1714" : "#ffffff",
  warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d97f4f" : "#a24c1c",
  sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#5b9a8a" : "#2d5a4e",
  // sandT was #786024, which measured 4.31:1 as the uppercase label on a
  // sand-tinted panel and 4.29:1 as an ExNote label: both under the 4.5:1
  // that small bold type needs. Deepened to #6a5520, which measures 6.7:1
  // on the same panel. It is a text-only token, so nothing else moves.
  sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#6a5520",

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
// The same hue again, as a SURFACE that can carry white type. A block whose
// job is to be the loudest thing on screen has to be filled, and the fill
// cannot be the hue that was tuned to be read AS text on a light page. The
// three panel headers on this chapter were built as a gradient from the raw
// hue to a lighter version of it, with white dimmed to 78% on top: measured
// 2.65:1 on sand and 3.09:1 on warm, against the 4.5:1 those labels need.
// A flat F-surface with white at 92% measures 4.74:1 on both.
const _FILL = (() => { const m = {}
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm", "sage", "sand"]) if (p[k] && p[k + "F"]) m[p[k]] = p[k + "F"] }
  return m })()
const FILL = (c) => _FILL[c] || c

// This module renders no progress indicator and no correct-answer flash: the
// shell owns the slide counter, and a correct answer is already acknowledged
// in place by the feedback box under the question.

// A `setTimeout` that schedules a `setState` and keeps no handle can fire
// into a tree that has already gone: `Next` unmounts its whole slide 1100ms
// after the click, and the module unmounts on navigation. The callback then
// warns, keeps its whole closure alive for the length of the delay, and in
// `Next`'s case advances a slide the reader has already walked away from.
// Every deferred `setState` in this module routes through this one hook
// rather than carrying its own ref and cleanup effect: `later` is
// `setTimeout` with the handle kept and cleared on unmount. Same contract as
// `useTimers` in the other modules, deliberately identical so a reader who
// has met it once does not have to read it again.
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

// ── Continue button ───────────────────────────────────────────────────────────
function Next({ onClick, dark, label }) {
  if (label == null) label = L("Continue →", "Continua →")
  const pal = P(dark)
  // THE SLIDE CHANGES WHEN YOU PRESS THE BUTTON.
  // Pressing Continue used to replace the button with one grey italic line
  // from a pool of between-slide remarks, hold it for 1100ms, and only then
  // move. Nobody reads a line that appears where the button they just
  // pressed was and leaves before they have found it, so all it did was put
  // a second of nothing between the reader and the next slide, on every
  // transition of every slide. The line is gone and so is the wait.
  return (
    <motion.button data-kaus-next="" data-hold="" whileHover={{ scale:1.03, y:-1 }} whileTap={{ scale:0.97 }}
      onClick={() => { onClick && onClick(); scrollPageToTop() }}
      className="kaus-cardx" style={{ background:pal.warmF, border:"none", borderRadius:12,
               padding:"0.85rem 2.2rem", color:"#fff", fontSize:"1.12rem",
               fontWeight:600, cursor:"pointer", marginTop:"1.8rem",
               display:"block", boxShadow:"0 4px 16px rgba(200,96,42,0.3)" }}>
      {label}
    </motion.button>
  )
}

// ── A visible level-up moment when a playground is completed:
//    athletic-progression language ("level cleared", "moved up"),
//    not "task complete". Shown once, right when the gate opens. ────

// ── Sym ─────────────────────────────────────────────────────────────────────
// One lowercase mathematical symbol inside a label the house style sets in
// uppercase. Every eyebrow, pill and card heading in this project is
// uppercased, which is right for words and wrong for a letter that IS a
// number: the chapter teaches that c is the constant term, taught lowercase two slides earlier, and the label then shows it in
// capitals, where it is a different symbol or an English word.
// The style stays; the letter is exempted.
const Sym = ({children}) => <span style={{textTransform:"none"}}>{children}</span>

// The staging band, as the other modules use it: full column width, says
// what is coming, and scrolls the join to the top of the screen so the part
// that opens is read from its first line rather than from wherever the
// reader happened to be standing.
function ContinueButton({ dark, onClick, label, color, done, step, of }) {
  if (label == null) label = L("Keep going", "Avanti")
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function LevelBadge({ dark, label }) {
  const pal = P(dark)
  const sounds = useSounds()

  useEffect(() => {
    sounds.correct()
  }, [])

  return (
    <motion.div initial={{ opacity:0, scale:0.7, y:6 }} animate={{ opacity:1, scale:1, y:0 }}
      transition={{ type:"spring", stiffness:340, damping:18 }}
      style={{ display:"inline-flex", alignItems:"center", gap:"0.5rem",
               background: dark ? "rgba(212,112,58,0.16)" : "rgba(200,96,42,0.1)",
               border: `1px solid ${pal.warm}`, borderRadius: 999,
               padding:"0.4rem 0.9rem", marginBottom:"1rem" }}>
      <motion.span initial={{ rotate:-20 }} animate={{ rotate:0 }} transition={{ delay:0.1, type:"spring", stiffness:400 }}
        style={{ fontSize:"1.03rem" }}>🏅</motion.span>
      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.93rem", fontWeight:700,
                     color: pal.warmT, letterSpacing:"0.04em" }}>
        {label}
      </span>
    </motion.div>
  )
}

function VietaPlayground({ dark, onPlay }) {
  const pal = P(dark)
  const [r1, setR1] = useState(-2)
  const [r2, setR2] = useState(3)
  const [dragging, setDragging] = useState(null)
  const [moved, setMoved] = useState(new Set())
  // THE PLAYGROUND SETS NO TASKS. There used to be a mini-game bolted on
  // here: two targets to hit in a fixed order, a progress bar of two dots,
  // "🎯 Park the roots so x₁+x₂ = 0", a "✓ Cleared" and a medal at the end.
  // It turned a thing to play with into a short list of chores, and a
  // playground that has to set homework is one that is not teaching on its
  // own. What was worth keeping is not the task but the OBSERVATION, so the
  // two patterns are still watched for and still remarked on, in whatever
  // order the reader happens to produce them, or never. Nothing is demanded,
  // nothing is scored, and the remark says what the equation loses, which is
  // the part the live cards above do not show.
  const nudgedRef = useRef(false)                  // the idle nudge fires at most ONCE, ever
  const sumCelebrated = useRef(false)
  const prodCelebrated = useRef(false)
  const lastSumMsg = useRef(-1)
  const lastProdMsg = useRef(-1)

  useEffect(()=>{ return piPresence("exploring", 6000) },[])

  const svgRef = useRef(null)
  // The grab area is measured in SCREEN pixels, not viewBox units, so it
  // does not shrink with the figure: see the hit circle below.
  const kFig = useFigK(svgRef)
  const dragTick = useDragTicks()
  const playTimer = useRef(null)
  // The ref alone is not enough here: it is cleared on the next drag move but
  // never on unmount, so letting go of a root and leaving the slide inside
  // three seconds would fire `onPlay` into a dead tree. `later` keeps the
  // debounce, since the ref is still cleared per move, and adds the unmount
  // clear the ref cannot give it.
  const later = useTimers()

  const W = 300, H = 224
  const MX0=-5, MX1=5, MY0=8, MY1=-14
  const X0=24, X1=W-24, Y0=8, Y1=H-20
  const toPixX = mx => X0 + (mx-MX0)/(MX1-MX0)*(X1-X0)
  const toPixY = my => Y0 + (MY0-my)/(MY0-MY1)*(Y1-Y0)
  const toMathX = px => Math.max(-5,Math.min(5,Math.round((MX0+(px-X0)/(X1-X0)*(MX1-MX0))*2)/2))

  const axisY = toPixY(0)
  const sum = r1+r2, prod = r1*r2
  const bCoef = -sum

  function curvePts() {
    const pts=[]
    for(let mx=MX0-0.1;mx<=MX1+0.1;mx+=0.1){
      const my=(mx-r1)*(mx-r2)
      pts.push(`${toPixX(mx).toFixed(1)},${toPixY(my).toFixed(1)}`)
    }
    return pts.join(" ")
  }

  // Every other number on this plot is typeset with a real minus sign (the
  // shared Axes does it too), so the readouts use one instead of a hyphen.
  const MINUS = n => String(n).replace("-", "\u2212")
  // Roots snap to a 0.5 grid, so the sum is a multiple of 0.5 and both the
  // product and the midpoint are multiples of 0.25. One decimal place is not
  // enough for either: it prints "\u221215.8" for a product that is really
  // \u221215.75, with the equation underneath repeating the same wrong
  // figure, and it rounds a midpoint of −1.25 so that "twice the midpoint"
  // reads 2 × (−1.3) = −2.6 beside a sum of −2.5. Two places are exact for
  // every value this playground can produce.
  function fmt(n){ return MINUS(Number.isInteger(n)?String(n):String(Math.round(n*100)/100)) }

  // The keyboard path and the pointer path end in the same place, so the
  // tail of a move (the nudge, the debounce that fires onPlay) is written
  // once and both call it. Without this the only way to move a root was to
  // drag it, and this slide has no other control on it: a reader working
  // from the keyboard could not change a single number.
  function commitRoot(which, v){
    if(which==="r1"){ setR1(v); setMoved(m=>new Set([...m,"r1"])) }
    if(which==="r2"){ setR2(v); setMoved(m=>new Set([...m,"r2"])) }
  }
  function rootKey(which, e){
    const cur = which==="r1" ? r1 : r2
    let next
    if(e.key==="ArrowRight"||e.key==="ArrowUp") next = Math.min(5, cur+0.5)
    else if(e.key==="ArrowLeft"||e.key==="ArrowDown") next = Math.max(-5, cur-0.5)
    else if(e.key==="Home") next = -5
    else if(e.key==="End") next = 5
    else return
    e.preventDefault(); e.stopPropagation()
    if(next!==cur){ commitRoot(which, next); afterMove(next) }
  }
  function handleMove(clientX){
    const el=svgRef.current; if(!el) return
    const rect=el.getBoundingClientRect()
    const px=(clientX-rect.left)*(W/rect.width)
    const v=toMathX(px)
    if(dragging==="r1"){ setR1(v); setMoved(m=>new Set([...m,"r1"])) }
    if(dragging==="r2"){ setR2(v); setMoved(m=>new Set([...m,"r2"])) }
    afterMove(v)
  }
  function afterMove(whichever){
    // THE TWO HELD NOTES ARE GONE.
    // This used to run two triangle oscillators continuously while a root
    // was being dragged, one per root, pitched so the interval between
    // them was the gap between the roots. The idea was that a filter's
    // roots are the frequencies it blocks. In practice it is two detuned
    // drones sliding against each other for as long as the hand is down,
    // which is unpleasant to the point of being painful, and nobody is
    // going to hear a musical interval through it. What a dragged control
    // in this chapter sounds like is one short tick per step, the same as
    // every bar on the first slide, and that is what it sounds like now.
    dragTick(whichever, -5, 5)
    clearTimeout(playTimer.current)
    playTimer.current=later(()=>onPlay?.(),3000)
    if(!nudgedRef.current){
      nudgedRef.current = true
      // Not a stage direction: telling the reader what to do with their hand
      // says nothing about the mathematics. The line names what the dashed
      // line IS, which is the one fact that makes the sum card readable
      // later.
      coachSay("idle",L("That dashed line is the average of your two roots, so it can never get out from between them, however far you pull.", "Quella linea tratteggiata è la media delle tue due radici, quindi non può mai uscire da in mezzo a loro, per quanto tu tiri."))
    }
  }

  useEffect(()=>{
    if(!dragging) return
    const onMove=e=>handleMove(e.clientX??e.touches?.[0]?.clientX)
    const onUp=()=>{ setDragging(null) }
    window.addEventListener("pointermove",onMove)
    window.addEventListener("pointerup",onUp)
    return()=>{ window.removeEventListener("pointermove",onMove); window.removeEventListener("pointerup",onUp) }
  },[dragging,r1,r2])

  const r1px=toPixX(r1), r2px=toPixX(r2)
  const bothMoved=moved.size>=2
  // The two on-screen anchors for Vieta (see the SVG note below). The product
  // can easily run past the visible band (roots at ±5 give 25), so its marker
  // clamps to the edge and says which way it went instead of silently
  // vanishing off-canvas.
  const midPx = toPixX(sum/2)
  const yIntShown = Math.max(MY1+1.5, Math.min(MY0-1.5, prod))
  const yIntClamped = yIntShown !== prod
  const yIntPy = toPixY(yIntShown)

  // The two patterns worth noticing, watched for rather than asked for.
  // The roots snap to halves, so these are exact tests and not tolerances:
  // sums land on multiples of 0.5 and products on multiples of 0.25.
  const sumIsZero  = bothMoved && sum === 0 && r1 !== r2
  const prodIsZero = bothMoved && prod === 0

  // Each line goes out once, the first time the reader happens to produce
  // that pattern, in either order. Neither waits for the other and neither
  // is required.
  useEffect(()=>{
    if(sumIsZero && !sumCelebrated.current){
      sumCelebrated.current = true
      playSound("discover")
      coachSay("correct", randomVariant(VIETA_SUM_ZERO, lastSumMsg))
    }
  },[sumIsZero])

  useEffect(()=>{
    if(prodIsZero && !prodCelebrated.current){
      prodCelebrated.current = true
      playSound("discover")
      coachSay("correct", randomVariant(VIETA_PROD_ZERO, lastProdMsg))
    }
  },[prodIsZero])

  return (
    <div style={{borderRadius:16,overflow:"hidden",
      border:`2px solid ${pal.sand}55`,background:dark?"#0e0c08":"#faf7f2",
      marginBottom:"0.8rem",
      boxShadow:dark?`0 8px 32px ${pal.sand}22`:`0 6px 24px ${pal.sand}14`}}>

      {/* The bar. It names the step rather than the topic, and it changes as
          the reader gets somewhere, so the panel reports its own state
          instead of sitting there looking the same throughout. */}
      {/* A FLAT FILL, NOT A GRADIENT TO A LIGHTER TONE. This band ran
          from the raw hue to a 20%-lighter version of it and set white
          at 78%, which measured 2.65:1 on sand and 3.09:1 on warm. The
          gradient was the problem: the label sits over the lighter end,
          where no amount of white opacity can reach 4.5:1. The hue's own
          filled surface, flat, carries white at 92% for 4.74:1. */}
      <div style={{background:FILL(pal.sand),
        padding:"0.65rem 1.2rem",display:"flex",
        justifyContent:"space-between",alignItems:"center",gap:"0.8rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.92)"}}>
          {bothMoved ? L("both roots moved", "entrambe le radici spostate") : L("drag either root", "trascina una delle radici")}
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:"#fff"}}>{L("sum · product", "somma · prodotto")}</div>
      </div>

      {/* A LINE ABOUT NOTCH FILTERS USED TO SIT HERE: "the frequencies a
          notch filter kills are the roots of its numerator, and placing
          those roots is how the filter gets designed." Every word of it is
          true and not one of them can be used by somebody who met the word
          "root" four slides ago. Simone: "spesso introduci concetti in più
          inutili o meglio che non sono giusti da dire in quel momento."
          Exactly that. The thing worth saying here is what the reader is
          about to catch themselves doing, which is building an equation
          backwards from its answers. */}
      <div style={{padding:"0.5rem 0.9rem",background:dark?"rgba(45,90,78,0.11)":"rgba(45,90,78,0.11)",
        borderBottom:`1px solid ${pal.bdr}33`}}>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          {L(<>Notice what you are doing, because it is backwards from everything so far:{" "}
          <strong style={{color:pal.sageT}}>you are choosing the answers first</strong>, and
          the question is writing itself to match.</>, <>Nota cosa stai facendo, perché è al contrario rispetto a tutto finora:{" "}
          <strong style={{color:pal.sageT}}>stai scegliendo prima le risposte</strong>, e
          la domanda si sta scrivendo da sola per adattarsi.</>)}
        </div>
      </div>

      {/* The picture carries four different marks, and with no legend the
          first thing a reader meets is a guess. One compact legend, in the
          marks' own colours, before they look. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem 0.9rem",
        padding:"0.5rem 0.9rem 0.45rem",borderBottom:`1px solid ${pal.bdr}33`}}>
        {[
          { c:pal.warm, shape:"dot",  t:L(<>drag <b style={{color:pal.warmT}}>x₁</b> and <b style={{color:pal.sageT}}>x₂</b></>, <>trascina <b style={{color:pal.warmT}}>x₁</b> e <b style={{color:pal.sageT}}>x₂</b></>), c2:pal.sage },
          { c:pal.sand, shape:"dash", t:L(<>the midpoint between them</>, <>il punto medio tra le due</>) },
          { c:pal.ink,  shape:"ring", t:L(<>where the curve meets the y-axis</>, <>dove la curva incontra l'asse y</>) },
        ].map(({c,c2,shape,t},i)=>(
          <span key={i} style={{display:"inline-flex",alignItems:"center",gap:"0.38rem",
            fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>
            {shape==="dot" && <span style={{display:"inline-flex",gap:2}}>
              <span style={{width:11,height:11,borderRadius:999,background:c}}/>
              <span style={{width:11,height:11,borderRadius:999,background:c2}}/>
            </span>}
            {shape==="dash" && <span style={{width:22,height:0,borderTop:`2.5px dashed ${c}`}}/>}
            {shape==="ring" && <span style={{width:11,height:11,borderRadius:999,border:`2.5px solid ${c}`}}/>}
            {t}
          </span>
        ))}
      </div>

      {/* The two roots are dragged and everything else on the slide follows
          from where they land, so the description carries the pair and the
          two quantities Vieta reads off them. The dashed line is named
          because it is the one thing in the picture that is not a number on
          the cards below: the midpoint, which can never leave the gap. */}
      <svg role="img" aria-label={L(`Two roots on a number line, at ${fmt(r1)} and ${fmt(r2)}, with the parabola through them and a dashed line at their midpoint, ${fmt((r1+r2)/2)}. They add to ${fmt(sum)} and multiply to ${fmt(prod)}.`, `Due radici su una retta numerica, in ${fmt(r1)} e ${fmt(r2)}, con la parabola che passa per loro e una linea tratteggiata nel loro punto medio, ${fmt((r1+r2)/2)}. Sommate fanno ${fmt(sum)} e moltiplicate ${fmt(prod)}.`)}
        ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",touchAction:"none",cursor:dragging?"grabbing":"default"}}>
        {[-4,-2,2,4].map(v=>(
          <line key={v} x1={toPixX(v)} y1={Y0} x2={toPixX(v)} y2={Y1}
            stroke={dark?"#1e1c18":"#e8e4dc"} strokeWidth={0.8} opacity={0.5}/>
        ))}
        {/* The product card claims the curve "cuts the y-axis" at x₁·x₂, so a
            y-axis has to be drawn. Vertical gridlines, an x ruler and a bare
            number floating beside a dot leave that claim as something to take
            on trust instead of something to read off the picture. A real
            Cartesian frame with values on BOTH axes makes it checkable, which
            is the whole point of the slide. */}
        <Axes ox={toPixX(0)} oy={axisY} W={W} H={Y1+8}
          sx={(X1-X0)/(MX1-MX0)} sy={(Y1-Y0)/(MY0-MY1)} dark={dark} minPx={30} part="lines"/>

        {/* The ruler's numbers go down WITH the frame, before anything is
            drawn on top of it. Painted after the curve they sat over it, and
            each number carries a halo in the panel colour, so a number
            standing in the curve's way cut a gap clean through the orange
            stroke: the descending branch stopped at one side of the glyph
            and started again at the other. The frame is the recessive thing
            here and the curve is the subject, so the curve crosses the
            numbers the way it crosses the gridlines and neither is broken.
            An SVG has no z-index: this position in the document IS the
            stacking order.
            The y numbers keep the wider column they were given. The
            y-intercept ring is parked ON the y-axis and travels up and down
            it as the roots move, so at the default six pixels it came to
            rest on whichever number was at that height. Fifteen pixels
            clears the ring at every height the product can reach, and no
            number has to be dropped for it. `bg` is this panel's own colour,
            as on the sibling figures: the numbers now sit on the frame, so
            the halo that lets a rule pass behind them has to be the exact
            tone they are sitting on. */}
        <Axes ox={toPixX(0)} oy={axisY} W={W} H={Y1+8}
          sx={(X1-X0)/(MX1-MX0)} sy={(Y1-Y0)/(MY0-MY1)} dark={dark} minPx={30}
          bg={dark?"#0e0c08":"#faf7f2"} part="labels" yLabelGap={15}/>

        {/* THREE MARKS, AND THE LEGEND NAMES ALL THREE.
            This picture used to carry six: a shaded band between the roots, a
            faint dashed vertical dropped from each root, two arrows and a
            line of instructions, none of them in the legend and none of them
            load-bearing. A reader met four unexplained things before the two
            that matter. They are gone. */}
        <polyline points={curvePts()} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round" opacity={0.9}/>

        {/* Vieta's two quantities are each a visible feature of this very
            picture, so they are drawn rather than asserted:
              sum     → the axis of symmetry always sits at the midpoint of
                        the two roots, so it tracks (x₁+x₂)/2 live;
              product → the curve always cuts the y-axis at exactly x₁·x₂.
            Dragging then moves two things the reader can point at, and the
            formulas below are just their names. A slide that promises
            something refuses to change while both numbers on screen change
            has nothing to show, and the promise reads as a riddle. */}
        <line x1={midPx} y1={Y0} x2={midPx} y2={Y1} stroke={pal.sand}
          strokeWidth={2} strokeDasharray="6,4" opacity={0.85}/>
        <circle cx={midPx} cy={axisY} r={5} fill={pal.sand} stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={2}/>

        {/* A ring, not a filled disc. Drawn solid in near-black this was the
            heaviest object on a warm paper page, which put all the weight on
            the least interesting of the three marks and read as a hole
            punched through the curve it sits on. */}
        <circle cx={toPixX(0)} cy={yIntPy} r={8} fill={dark?"#0e0c08":"#faf7f2"}
          stroke={pal.ink} strokeWidth={2.5} strokeDasharray={yIntClamped?"3,2.5":undefined}/>
        {(()=>{ const t = yIntClamped?`↕ ${fmt(prod)}`:fmt(prod)
          const w = 10 + t.length*8
          return <g>
            <rect x={toPixX(0)+14} y={yIntPy-28} width={w} height={20} rx={10}
              fill={dark?"#0e0c08":"#faf7f2"} stroke={pal.ink} strokeWidth={1.2} opacity={0.97}/>
            <text x={toPixX(0)+14+w/2} y={yIntPy-13} fontSize={figPx(13, kFig, 13)} textAnchor="middle"
              fontFamily="'DM Mono',monospace" fill={pal.ink} fontWeight="bold">{t}</text>
          </g> })()}

        {/* No breathing "grab me" rings here either, for the reason given
            at VarBar: the handles below are coloured pills with the root's
            value printed inside them and a grab cursor on them, which is
            already what a thing you can pick up looks like. */}

        {/* THE HANDLE CARRIES ITS OWN NUMBER.
            The value used to float 24px above the handle at 19px, which put
            it on top of the curve, and the two of them collided with each
            other whenever the roots came within a unit. A pill sized to its
            own text holds the number where the hand already is. The small tag
            above it keeps x₁ and x₂ told apart by name and not by colour
            alone, which colour on its own cannot do for every reader. */}
        {[{k:"r1", v:r1, px:r1px, col:pal.warm, colT:pal.warmT, tag:"x₁", lab:L("first root x₁", "prima radice x₁")},
          {k:"r2", v:r2, px:r2px, col:pal.sage, colT:pal.sageT, tag:"x₂", lab:L("second root x₂", "seconda radice x₂")}].map(({k,v,px,col,colT,tag,lab})=>{
          const t = fmt(v)
          const w = Math.max(36, 16 + t.length*9)
          return (
            <g key={k}>
              {/* THE TAG AND THE VALUE WERE RAW NUMBERS IN A SCALED
                  viewBox. 13 and 15 units are 13 and 15 pixels at the
                  width this figure was drawn for and 10.8 and 12.4 on a
                  320px phone, under the project's 11.5 floor for text
                  inside a figure. figPx is what the rest of this drawing
                  already uses, and it now floors on the rendered size. */}
              <text x={px} y={axisY-38} fontSize={figPx(13, kFig, 13)} textAnchor="middle" fontFamily="'DM Mono',monospace"
                fill={TXT(colT, dark)} fontWeight="bold" style={{pointerEvents:"none"}}>{tag}</text>
              {/* THE GRAB AREA, WHICH IS NOT THE PILL. The pill is 28
                  viewBox units tall, which is 30px at 390 and 23px on a
                  320px phone, and it is the thing the reader has to take
                  hold of to move a root. This rectangle is invisible,
                  starts the same drag, and is asked for in SCREEN pixels,
                  so it is 44px tall at every width. The pill is drawn
                  exactly as before. */}
              <rect x={px-Math.max(w, figPx(44, kFig, w))/2}
                y={axisY-16-figPx(22, kFig, 14)} width={Math.max(w, figPx(44, kFig, w))}
                height={figPx(44, kFig, 28)} fill="transparent"
                style={{cursor:"grab"}} aria-hidden="true" focusable="false"
                onPointerDown={e=>{e.preventDefault();setDragging(k)}}/>
              <motion.rect x={px-w/2} y={axisY-30} width={w} height={28} rx={14}
                fill={col} stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={2.5}
                whileHover={{scale:1.07}} whileTap={{scale:0.94}}
                style={{cursor:"grab",transformOrigin:`${px}px ${axisY}px`}}
                onPointerDown={e=>{e.preventDefault();setDragging(k)}}
                tabIndex={0} role="slider" aria-label={lab}
                aria-valuemin={-5} aria-valuemax={5} aria-valuenow={v}
                aria-valuetext={`${tag} = ${t}`}
                onKeyDown={e=>rootKey(k, e)}/>
              <text x={px} y={axisY-11} fontSize={figPx(15, kFig, 15)} textAnchor="middle" fontFamily="'DM Mono',monospace"
                fill="#fff" fontWeight="bold" style={{pointerEvents:"none"}}>{t}</text>
            </g>
          )
        })}

      </svg>


      <div style={{padding:"0.7rem 1rem 0.7rem",borderTop:`1px solid ${pal.bdr}`}}>

        {/* Each card does one job: it NAMES the marker it belongs to in the
            picture above (same colour swatch), shows what is measured there,
            and only then hands over the coefficient, with the sign rule
            spelled out. The equation lands underneath as the consequence.
            Order and naming are what make this readable:
              1. the equation first would put the coefficients before the two
                 measurements that decide them, backwards from the causal
                 story the slide is telling;
              2. a card carrying two unrelated claims at once ("= −b" AND
                 "twice the midpoint") says nothing about how they relate;
              3. the one genuinely puzzling asymmetry, why the sum flips sign
                 on its way to b while the product walks straight into c
                 unchanged, has to be spelled out somewhere. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.6rem"}}>
          {[
            { key:"sum", col:pal.sand, colT:pal.sandT, where:L("the dashed line", "la linea tratteggiata"),
              lhs:L(<>where the dashed line stands</>, <>dove sta la linea tratteggiata</>),
              val:sum/2,
              read:L(<>double it for <b className="kaus-nowrap" style={{color:pal.sandT}}>x₁ + x₂ = {fmt(sum)}</b>.</>, <>raddoppialo per <b className="kaus-nowrap" style={{color:pal.sandT}}>x₁ + x₂ = {fmt(sum)}</b>.</>),
              gives:<>b = {fmt(bCoef)}</>, rule:L("the sum with its sign flipped", "la somma con il segno cambiato") },
            { key:"prod", col:pal.ink, colT:pal.ink, where:L("the ring on the y-axis", "il cerchio sull'asse y"),
              lhs:L(<>the curve’s height at x = 0</>, <>l'altezza della curva in x = 0</>),
              val:prod,
              read:L(<>which is already <b>x₁ · x₂</b>, with nothing to do to it.</>, <>che è già <b>x₁ · x₂</b>, senza farci niente.</>),
              gives:<>c = {fmt(prod)}</>, rule:L("the product exactly as it stands", "il prodotto così com'è") },
          ].map(({key,col,colT,where,lhs,val,read,gives,rule})=>(
            <div key={key} style={{borderRadius:12,padding:"0.8rem 0.9rem 0.75rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`,
              display:"flex",flexDirection:"column",gap:"0.3rem"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.38rem"}}>
                <span style={{width:11,height:11,borderRadius:2,background:col,flexShrink:0}}/>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(colT, dark),lineHeight:1.25}}>
                  {where}
                </span>
              </div>
              <div style={{textAlign:"center"}}>
                {/* This line names where to look in the picture, so it is
                    prose and wears the body face. In mono at 1.2rem it broke
                    mid-phrase ("at x / = 0") and read as notation. */}
                <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>{lhs}</div>
                <motion.div key={val} initial={{scale:1.35}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                    color:TXT(col, dark),lineHeight:1.15}}>
                  {fmt(val)}
                </motion.div>
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.52}}>{read}</div>
              <div style={{marginTop:"auto",paddingTop:"0.45rem",borderTop:`1px dashed ${col}55`,
                fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>
                {/* A COMMA, NOT A MIDDLE DOT. The separator used to be
                    "·", which sits between a number and a phrase and is
                    read as multiplication: "b = −1 · that sum" looks like
                    an instruction to multiply, which is the one thing it
                    does not mean. */}
                <b style={{color:TXT(colT, dark),fontFamily:"'DM Mono',monospace"}}>↳ {gives}</b>, {rule}
              </div>
            </div>
          ))}
        </div>

        <div style={{borderRadius:12,padding:"0.55rem 0.8rem 0.6rem",textAlign:"center",
          border:`1.5px solid ${pal.sand}55`,background:dark?`${pal.sand}16`:`${pal.sand}0e`,
          marginBottom:"0.55rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sand, dark),marginBottom:"0.35rem"}}>
            {L("and so the equation reads", "e quindi l'equazione diventa")}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
            color:pal.ink,fontWeight:400,lineHeight:1.35}}>
            {"x² "}
            <span style={{color:pal.sandT,fontWeight:700}}>
              {bCoef===0?"":`${bCoef>0?"+ ":"− "}${Math.abs(bCoef)===1?"":fmt(Math.abs(bCoef))}x`}
            </span>
            {" "}
            <span style={{fontWeight:700,padding:"0 0.3rem",borderRadius:6,
              border:`1.5px solid ${pal.ink}44`}}>
              {prod===0?"+ 0":`${prod>0?"+ ":"− "}${fmt(Math.abs(prod))}`}
            </span>
            {" = 0"}
          </div>
        </div>

        {/* The payoff of a playground is a shared shape in this app, and
            this one was built by hand: its own border, its own label, its
            own headline, and three paragraphs under it. It is the same
            thing the reference chapter puts under every toy, so it is the
            same component now, written the way that component is written,
            in the past tense with one marked phrase. */}
        {bothMoved&&<Upshot dark={dark} accent={pal.warm}>
          {L(<>You never touched a coefficient and both of them moved anyway. Put the two roots down,
          leave the x² at a coefficient of 1, and{" "}
          <Hi dark={dark} accent={pal.warm}>b and c are already decided</Hi>. Any other
          coefficient on the x² just scales the pair of them, and that is the a underneath the
          formulas below.</>, <>Non hai mai toccato un coefficiente e si sono mossi tutti e due lo stesso. Fissa le due radici,
          lascia la x² con coefficiente 1, e{" "}
          <Hi dark={dark} accent={pal.warm}>b e c sono già decisi</Hi>. Un altro
          coefficiente davanti a x² li moltiplica soltanto tutti e due, ed è quella la a sotto le
          formule più in basso.</>)}
        </Upshot>}

        {/* A remark, not a task. It is here only while the pattern it is
            about is actually on screen, it asks for nothing, and it says
            the thing the two live cards above cannot: which term of the
            equation has just disappeared. */}
        {(sumIsZero || prodIsZero) && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{borderRadius:12,padding:"0.75rem 0.95rem",
              border:`1.5px solid ${pal.sage}`,
              background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.11)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.25rem"}}>
              {L("look what the equation lost", "guarda cosa ha perso l'equazione")}
            </div>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
              {sumIsZero
                ? L(<>The two roots are the same distance from zero on opposite sides, so their sum is{" "}
                    <b style={{color:pal.sageT}}>0</b>, and b is −(sum). The x term has gone: what is
                    left is <b style={{color:pal.sageT}}>x² + c</b>, with no x in it at all.</>, <>Le due radici sono alla stessa distanza dallo zero da parti opposte, quindi la loro somma è{" "}
                    <b style={{color:pal.sageT}}>0</b>, e b è −(somma). Il termine in x è sparito: resta{" "}
                    <b style={{color:pal.sageT}}>x² + c</b>, senza nessuna x.</>)
                : L(<>One root is sitting on zero, so the product is <b style={{color:pal.sageT}}>0</b>,
                    and c is the product. The constant has gone: what is left is{" "}
                    <b style={{color:pal.sageT}}>x² + bx</b>, which is x(x + b).</>, <>Una radice sta sullo zero, quindi il prodotto è <b style={{color:pal.sageT}}>0</b>,
                    e c è il prodotto. Il termine noto è sparito: resta{" "}
                    <b style={{color:pal.sageT}}>x² + bx</b>, cioè x(x + b).</>)}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  )
}

// ── Shared helpers for slide components ──────────────────────────────────────

// The eyebrow+heading pattern sits at the top of every slide in every module,
// not just intro slides, so it lives in one shared component and the whole
// module's titles pick up any change to it. Three moderate moves give it the
// weight it needs without overdoing it: (1) a short colored tick before the
// eyebrow, a small graphic anchor that says "new section" before the word has
// even been read, (2) an eyebrow a touch bigger and more widely tracked, (3)
// a heading about 17% larger and a notch heavier, with tighter letter-spacing
// so the extra size reads as considered rather than just a bigger font.
// ── Axes ─────────────────────────────────────────────────────────────────────
// A plot drawn as two bare hairlines through the origin, with no ticks, no
// numbers and no letters, is a picture of a parabola. The same curve on a
// numbered frame is a parabola you can READ: where it cuts, how deep the
// vertex sits, what "c lifts it by 3" actually means in units. That is what
// this component draws.
//
// The harder half is that the frame must not compete with the curve. So,
// deliberately:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye still
//     reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: a step is picked so ticks land no
//     closer than ~26px apart, which is why the y axis here labels 5, 10
//     while the x axis labels every 2. A plot that labels every unit is a
//     ruler, not a graph.
//   - nothing is drawn outside the box, and the origin gets a single 0
//
// `sx` and `sy` are pixels per unit and are deliberately separate: most of
// these plots squash y (here y is drawn at 0.38 of the x scale) so a tall
// parabola still fits, and ticks that ignored that would be lies.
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
// `yLabelGap` is how far left of the y-axis the numbers are right-aligned.
// Six pixels is right for a bare frame, but a figure that parks a MARKER on
// the y-axis has no room there: a ring of radius 8 reaches nine pixels into
// the column and lands on whichever number happens to be at that height.
// Such a caller asks for a wider column rather than losing a number, and
// every other caller is untouched at the default.
// 12.2 rather than 11.5. The number is in VIEWBOX units and these plots are
// drawn in a box a little wider than the card they land in, so 11.5 arrived
// on the page at 11.2px, just under the floor this project holds figure type
// to. Measured across the chapters, the scale sits near 0.97, so 12.2 lands
// at about 11.8.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 12.2, part = "all", bg, yLabelGap = 6 }) {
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
  // its labels out of the viewBox. Rather than dropping the numbers, which
  // are the whole point of the frame, or faking the origin, which would print
  // lies, they simply move to the roomy side of the axis.
  const leftOk  = ox > 18 + yLabelGap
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
        <text {...halo} key={`y${v}`} x={leftOk ? ox - yLabelGap : ox + 6} y={oy - v * sy + fontSize * 0.36}
          textAnchor={leftOk ? "end" : "start"} fill={lab} opacity={0.9}>{fmt(v)}</text>
      ))}
      {/* The origin's own label belongs to the y column, so it moves with
          it: left where the others are, it reads as the bottom of that
          column instead of as a stray number beside the axis. */}
      {nums && showX && showY && leftOk && belowOk && (
        <text {...halo} x={ox - yLabelGap} y={oy + fontSize + 4} textAnchor="end" fill={lab} opacity={0.75}>0</text>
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

function SectionTitle({ children, dark, eyebrow, eyebrowColor }) {
  const pal = P(dark)
  const col = eyebrowColor || pal.warm
  return (
    <>
      {eyebrow && (
        <div className="kaus-eyebrow" style={{ display:"flex", alignItems:"center", gap:"0.55rem", marginBottom:"1.3rem" }}>
          <div style={{ width:"20px", height:"3px", borderRadius:"2px", background:col, flexShrink:0 }}/>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.93rem",
            fontWeight:700, letterSpacing:"0.14em", textTransform:"uppercase",
            color:TXT(col, dark) }}>
            {eyebrow}
          </div>
        </div>
      )}
      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.7rem",
        fontWeight:800, marginBottom:"0.9rem", lineHeight:1.25,
        letterSpacing:"-0.015em", color:pal.ink }}>
        {twoTone(children, col, dark)}
      </div>
    </>
  )
}

// THE HEADLINE IN TWO VOICES.
// Most of these headlines are two sentences, and the second one is the turn:
// "Drag a, b and c." then "The curve answers back." Set in one ink at one
// weight the pair reads as a label and gets skimmed, which is how a slide
// loses its opening line. The later chapters split theirs across two colours
// and the second half gets read, because a change of colour is a beat.
//
// Done here rather than at the nine call sites, and done by finding the
// sentence boundary rather than by hand, so the split lands exactly where
// the sentence already changes direction. A headline that is one sentence,
// or that is built from elements rather than a string, is left alone: there
// is nothing to split and inventing a break would be worse than none.
function twoTone(children, col, dark) {
  if (typeof children !== "string") return children
  const m = children.match(/^(.+?[.?!])\s+(.+)$/)
  if (!m || m[1].length < 8 || m[2].length < 8) return children
  return <>
    {m[1]}<br/>
    <span style={{ color: TXT(col, dark) }}>{m[2]}</span>
  </>
}

// One AudioContext, made on first use and reused. Browsers cap the live
// contexts a document may hold (WebKit at four to six) and a single Learn
// pass asks for a sound dozens of times, so building a new context per call
// walks past the cap: the constructor throws, the bare catch below swallows
// it, and every sound in the module goes silent for the rest of the session
// with nothing in the console.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(type) {
  try {
    const ctx = audioCtx()
    if (!ctx) return
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.connect(g); g.connect(ctx.destination)
    const sounds = {
      tick:    { freq:440, dur:0.06, vol:0.08 },
      correct: { freq:523, dur:0.15, vol:0.12 },
      wrong:   { freq:220, dur:0.18, vol:0.10 },
      discover:{ freq:659, dur:0.28, vol:0.13 },
    }
    const s = sounds[type] || sounds.tick
    o.frequency.value = s.freq
    g.gain.setValueAtTime(s.vol, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + s.dur)
    o.start(ctx.currentTime)
    o.stop(ctx.currentTime + s.dur)
    o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
  } catch(e) {}
}

// ── TWO ROOTS, TWO PITCHES ───────────────────────────────────────────────
//
// This chapter already tells the reader that a filter's roots ARE the
// frequencies it blocks. Until now that was a decorative sentence: nothing
// on the page made a sound. This makes it true.
//
// While the vertex is being dragged, each REAL root sounds as a note. Two
// crossings are therefore heard as two pitches, and the gap between the
// pitches is the gap between the roots. Lift the curve and the roots close
// on each other, so the two notes slide together and land on a unison at
// the exact frame the discriminant reaches zero. Push past that and there
// are no real roots left, so there is nothing left to hear. The reader
// learns the sign of Δ with their ears before they read it anywhere.
//
// The whole thing is gated on the voice switch: somebody who turned Pi off
// wants a quiet page, and a tone is not a loophole in that.

// A SOUND FOR A HAND MOVING, NOT A TONE GENERATOR.
//
// The c-drag slide used the held two-note rig below, and on that slide the
// two notes are the two roots: push the vertex under the axis and the roots
// run apart, so the interval opens without limit, and two sustained
// triangle waves sliding away from each other is a siren. On the roots
// playground the same rig is exactly right, because there the reader is
// holding the two roots and the chord IS the gap between them. Here all
// that was ever wanted was to hear that something is moving.
//
// So: one short, soft blip per step of the drag, pitched to where the hand
// is, with a hard rate limit so a fast drag does not machine-gun. Nothing
// is held, so nothing can drone.
function useDragTicks() {
  const last = useRef(0)
  return (v, lo = -2, hi = 8) => {
    if (!isVoiceOn()) return
    const now = typeof performance !== "undefined" ? performance.now() : Date.now()
    if (now - last.current < 55) return
    last.current = now
    const ctx = audioCtx(); if (!ctx) return
    const t = ctx.currentTime
    const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
    const o = ctx.createOscillator(); const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.value = 320 * Math.pow(2, k)      // one octave across the range
    o.connect(g); g.connect(ctx.destination)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.035, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055)
    o.start(t); o.stop(t + 0.07)
  }
}

// A SHORT BELL, AND NOTHING HELD.
// This hook used to run two triangle oscillators continuously under a
// drag, pitched to the two roots. See the note in the Vieta playground
// for why that is gone. What is left is the one sound worth having: a
// bell on the frame where the curve first touches the axis, which is the
// moment the discriminant slide exists for and is easy to miss while a
// hand is moving.
function useRootTones() {
  const chime = () => {
    if (!isVoiceOn()) return
    const ctx = audioCtx(); if (!ctx) return
    const t = ctx.currentTime
    ;[880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain()
      o.type = "sine"; o.frequency.value = f
      o.connect(g); g.connect(ctx.destination)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(i ? 0.05 : 0.09, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55)
      o.start(t); o.stop(t + 0.6)
    })
  }
  return { chime }
}

// A pick from a pool that never lands on the same line twice running. The
// caller owns the ref, so two questions on one slide can share one memory.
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
  const it = VARIANT_IT.get(arr)
  const twin = it && it[arr.indexOf(out)]
  if (!twin) return out
  if (typeof out === "function") return x => L(out(x), twin(x))
  return L(out, twin)
}

// Shared pool for every correct-answer moment in this module, so no call site
// has to invent its own thin set. A coach's praise names WHAT went right and
// connects it to progress rather than acknowledging in one word, and each
// line is a single clean sentence: saying the right thing and then stopping
// is part of the job.
const CORRECT_LINES = [
  "Yes. A parabola keeps nothing back from a, b and c.",
  "Got it. The curve and the equation said the same thing, as they always do.",
  "Correct, and it came out of the structure rather than out of arithmetic.",
  "That’s it. Nothing about a parabola is arbitrary once you know which coefficient owns which job.",
  "Right. The shape and the algebra are two readings of one object.",
  "Yes, and the looking did more of the work than the calculating.",
  "Right. A parabola never hides anything it has not already written into its coefficients.",
  "Yes. Every question in this chapter is one curve, asked about from a different side.",
  "Correct. You read the expression rather than ran it, which is faster and also more honest.",
  "That one. Quadratics are the last place in algebra where the whole answer fits in one glance.",
  "Yes. Nothing in that was a special case, which is exactly why it is worth knowing.",
  "Got it, and the same reading works on the next one. That is what makes it a rule.",
]

// Companion pool for `MCQ`'s own inline feedback (see MCQ below). A single
// static wrong-answer line lands identically on every wrong pick in every
// question in the module, which is the repeated-identical-line anti-pattern
// CORRECT_LINES exists to avoid. Deliberately encouraging, never a scold: a
// wrong answer is a normal step.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. The pool is drawn from at random on
// every wrong pick in the module, so no line here can know which question it
// landed on. Lines that asserted what the reader had done ("somewhere a sign
// went the other way") were therefore bluffing on most of the questions they
// reached, and two of them asserted how many options the card had, which is
// false wherever a question has three. A line may ask a question, or name
// something worth checking; the sentence that says what actually went wrong
// is the per-question WrongNote, which is written for its own question and
// is the only thing here allowed to diagnose.
const MCQ_WRONG_LINES = [
  "Not it. Say which part of the expression this question is about, then pick again.",
  "No. Check the signs before the digits. They decide more of this chapter than the numbers do.",
  "No. Say what the curve itself does before you read the options, because an option can be perfectly true of a different parabola.",
  "Not it. Read a, b and c straight off the expression, one at a time, before you pick.",
  "No. Everything here is one parabola described three ways, so if the algebra is fighting you, draw it.",
  "Not that one. Say what is wanted, a root, a shape or a count, before you pick. They are three different questions about the same curve.",
  "No. Put your answer back into the equation and see whether it survives the substitution. A root that does not is not a root.",
  "Close. Walk the algebra back one line at a time rather than in one jump.",
  "Not it. Sketch the curve roughly and some of these stop being possible.",
  "No. Check that you are answering this question and not the one beside it.",
]

// THE THREE POOLS BELOW USED TO BE WRITTEN OUT AT THEIR CALL SITES, which
// looked tidier and switched the anti-repeat off. `randomVariant` recognises a
// pool by the array object itself, and an array literal inside a function body
// is a brand new object on every call, so the bag was rebuilt from scratch each
// time and every draw was an independent coin toss. The spot-the-type grid
// below is four correct answers in a row out of a pool of four lines, which is
// the one place in the chapter where that was certain to show.

// Watched for, not asked for: the reader happens to mirror the two roots and
// the sum goes to zero. Fires once.
const VIETA_SUM_ZERO = [
  "Mirror the roots and the sum vanishes. Every time.",
  "Equal distance, opposite sides, sum zero. No exceptions.",
  "There it is: the sum dies the instant they mirror each other.",
  "Put them either side of zero at the same distance and the sum has nowhere left to go.",
  "Sum zero, and that is the one thing two mirrored roots can never avoid.",
]
const VIETA_PROD_ZERO = [
  "One root on zero, product zero. Not luck, just the formula.",
  "Land either root on 0 and the product goes with it.",
  "Zero times anything is zero, and you just watched Vieta say so.",
  "The product only needs one of them to be zero, and you just handed it one.",
  "A root sitting on the origin drags the product down with it, every time.",
]
// Four equations, each spotted rather than solved. The line takes the equation
// it is about, so the pool holds functions rather than finished sentences: a
// template literal cannot be a module-scope constant and carry the equation
// too.
const SPOT_CORRECT = [
  eq => `Nothing was computed there. The coefficients of ${eq} gave it away on their own.`,
  eq => `Spotted: ${eq} gave itself away.`,
  () => `That’s the tell, every time. One down.`,
  eq => `Right again, ${eq} told you everything.`,
  eq => `${eq} was never going to need the formula, and you saw why.`,
  eq => `Read, not solved. ${eq} wears its answer on the outside.`,
]

// The same pools in Italian, line for line. randomVariant draws the English
// line (one memory for both languages) and hands back its Italian twin.
const CORRECT_LINES_IT = [
  "Sì. Una parabola non nasconde niente ad a, b e c.",
  "Esatto. La curva e l'equazione hanno detto la stessa cosa, come sempre.",
  "Giusto, ed è venuto dalla struttura, non dall'aritmetica.",
  "Esatto. Niente in una parabola è arbitrario, una volta che sai che ruolo ha ogni coefficiente.",
  "Giusto. La forma e l'algebra sono due letture dello stesso oggetto.",
  "Sì, e guardare è servito più che calcolare.",
  "Giusto. Una parabola non nasconde mai niente che non abbia già scritto nei suoi coefficienti.",
  "Sì. Ogni domanda di questo capitolo è una sola curva, guardata da un lato diverso.",
  "Giusto. Hai letto l'espressione invece di fare i conti a occhi chiusi, che è più veloce e anche più sicuro.",
  "Quella. Il secondo grado è l'ultimo posto dell'algebra in cui tutta la risposta sta in un'occhiata.",
  "Sì. Lì dentro non c'era nessun caso speciale, ed è proprio per questo che vale la pena saperlo.",
  "Esatto, e la stessa lettura funziona sulla prossima. È questo che ne fa una regola.",
]
const MCQ_WRONG_LINES_IT = [
  "Non è quella. Di' di quale parte dell'espressione parla questa domanda, poi scegli di nuovo.",
  "No. Controlla i segni prima delle cifre. In questo capitolo decidono più loro dei numeri.",
  "No. Di' cosa fa la curva prima di leggere le opzioni, perché un'opzione può essere perfettamente vera per un'altra parabola.",
  "Non è quella. Leggi a, b e c direttamente dall'espressione, uno alla volta, prima di scegliere.",
  "No. Qui tutto è una sola parabola descritta in tre modi, quindi se l'algebra ti fa la guerra, disegnala.",
  "Non quella. Di' cosa si vuole, una radice, una forma o un conteggio, prima di scegliere. Sono tre domande diverse sulla stessa curva.",
  "No. Rimetti la tua risposta nell'equazione e guarda se sopravvive alla sostituzione. Una radice che non sopravvive non è una radice.",
  "Quasi. Ripercorri l'algebra una riga alla volta invece che con un salto solo.",
  "Non è quella. Fai uno schizzo veloce della curva e alcune di queste smettono di essere possibili.",
  "No. Controlla di rispondere a questa domanda e non a quella accanto.",
]
const VIETA_SUM_ZERO_IT = [
  "Rendi le radici speculari e la somma sparisce. Ogni volta.",
  "Stessa distanza, lati opposti, somma zero. Nessuna eccezione.",
  "Eccola: la somma muore nell'istante in cui si specchiano.",
  "Mettile ai due lati dello zero alla stessa distanza e la somma non ha più dove andare.",
  "Somma zero, ed è l'unica cosa che due radici speculari non possono mai evitare.",
]
const VIETA_PROD_ZERO_IT = [
  "Una radice sullo zero, prodotto zero. Non è fortuna, è la formula.",
  "Porta una delle due radici sullo 0 e il prodotto se ne va con lei.",
  "Zero per qualsiasi cosa fa zero, e hai appena visto Viète dirlo.",
  "Al prodotto basta che una delle due sia zero, e tu gliene hai appena data una.",
  "Una radice sull'origine trascina giù il prodotto con sé, ogni volta.",
]
const SPOT_CORRECT_IT = [
  eq => `Non è stato calcolato niente. I coefficienti di ${eq} l'hanno tradita da soli.`,
  eq => `Vista: ${eq} si è tradita da sola.`,
  () => `È quello il segnale, ogni volta. Una in meno.`,
  eq => `Giusto di nuovo, ${eq} ti ha detto tutto.`,
  eq => `${eq} non avrebbe mai avuto bisogno della formula, e hai visto perché.`,
  eq => `Letta, non risolta. ${eq} porta la risposta addosso.`,
]
const VARIANT_IT = new Map([
  [CORRECT_LINES, CORRECT_LINES_IT], [MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT],
  [VIETA_SUM_ZERO, VIETA_SUM_ZERO_IT], [VIETA_PROD_ZERO, VIETA_PROD_ZERO_IT],
  [SPOT_CORRECT, SPOT_CORRECT_IT],
])

// There is deliberately no pool of generic question-opening lines here. Every
// question carries a bridge written for it, tying that question to the lesson
// it comes out of, so a shared pool of teases that say nothing in particular
// has no reader.

function ScrollToQ({deps=[]}) {
  const ref = useRef(null)
  useEffect(()=>{
    if(ref.current) setTimeout(()=>ref.current?.scrollIntoView({behavior:"instant",block:"nearest"}),80)
  }, deps)
  return <div ref={ref}/>
}

// ── HintButton + MCQ ────────────────────────────────────────────────────────
// The question pattern every Learn slide in this module uses. It matches the
// inline `MCQ`/`HintButton` pair in CombinatoricsModule.jsx, which is the
// reachable reference: Module.jsx always routes real Practice through the
// shared PracticeSession.jsx, so a Q&A structure copied from a module's own
// practice code would be a copy of something nobody ever sees.
//   - a "💡 Show hint" button that toggles a hint open. The hint is
//     request-only, never on screen until it is asked for: a hint that is
//     always visible is free, and a free hint is not a hint.
//   - feedback appears INLINE, directly under the options, growing the same
//     card, never a fixed bottom sheet.
//   - wrong picks don’t lock the question (`if(ok) return`): the reader can
//     click again until they land on the right one, and nothing forces them
//     through a question before they are done with it.
// The closed button carries a slow looping pulse-ring and a small periodic
// wiggle on the bulb, so it reads as "there is something here" instead of
// sitting inert until clicked, and the reveal card gets a gradient header, a
// spring-in bulb pop and a soft shadow that lifts it off the page: asking for
// the hint should land as a small reward, not as a plain expand/collapse.
//
// Four hues identify the four option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean "correct"
// and "incorrect" everywhere in this app, and an option must not look like it
// is already telling you the answer before you have picked it.
const OPT_HUES = (dark) => dark
  ? ["#d4703a", "#5b8fb9", "#b89848", "#8f6bb0"]

  : ["#c8602a", "#3f7296", "#a8893e", "#75579b"]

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
// An `explanation` written as one paragraph gives every explanation in the
// project the same shape however different its content, and ten lines of
// prose in front of a reader get skipped rather than read. The problem is the
// shape, not the words. These four pieces are the vocabulary an explanation
// is built from instead. They are deliberately small and composable: a call
// site picks the one or two that fit ITS idea, which is what keeps every
// explanation looking like itself rather than like a template. See
// _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted (a vs b vs c)
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({ dark, items = [], accent }) {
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
            <span style={{ flex:1, minWidth:0, fontSize:"1.3rem", color:pal.ink, lineHeight:1.6,
              overflowWrap:"anywhere" }}>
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

export function ExSteps({ dark, steps = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    // No numbered boxes: a number tells the reader nothing the order of the
    // lines is not already telling them, and boxes make every argument look
    // like an assembly manual. The steps hang off one accent rail, each
    // arriving under the one before it, and the final line, where the answer
    // actually lands, carries the weight.
    // The emphasis inside a step was plain bold, which in a serif paragraph
    // reads as shouting rather than pointing. It takes the step's own accent
    // instead, set once here as a custom property so the rule can live in one
    // stylesheet rather than in every step.
    <div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
      {/* A JSX COMMENT LEFT INSIDE THIS ARRAY IS AN EMPTY OBJECT, NOT A
          COMMENT: {[a, b, {(slash-star) note (star-slash)}]} compiles to a
          third element of {}, and React throws "Objects are not valid as a
          React child" on it, which takes the whole chapter down to the
          error page. It happened on the b question of slide 1, on the
          CORRECT answer, so the reader was punished for getting it right.
          The stray element is gone; this filter is here so the same
          editing slip can never again cost a reader their place. */}
      {steps.filter(st => st !== null && st !== undefined && st !== false
        && !(typeof st === "object" && !st.$$typeof && !Array.isArray(st))).map((st,i)=>{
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
            {/* A LONG WORD MUST BREAK RATHER THAN RUN OFF THE CARD.
                The explanation of a question sits inside the question card
                inside the slide card, and each of those takes its padding
                off the width, so at 360px the text column here is about
                115px. A single mono-set <strong> in it, "consequence", was
                138px and hung 15px off the right edge. Breaking inside a
                word is ugly; losing the end of one is worse. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62,minWidth:0,
              overflowWrap:"anywhere",
              fontWeight:last?700:400,paddingBottom:last?0:"0.75rem"}}>{st}</div>
          </motion.div>
        )
      })}
    </div>
  )
}

export function ExFormula({ dark, formula, caption, accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{ marginTop:"0.75rem", borderRadius:12, overflow:"hidden",
        border:`1.5px solid ${col}59` }}>
      <div style={{ background:dark?`${col}20`:`${col}12`, padding:"0.85rem 1rem",
        textAlign:"center" }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.7rem", fontWeight:800,
          color:TXT(col, dark), lineHeight:1.2, letterSpacing:"0.01em" }}>
          {formula}
        </div>
      </div>
      {caption && (
        <div style={{ padding:"0.7rem 1rem", fontSize:"1.3rem", color:pal.ink2, lineHeight:1.6,
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)" }}>
          {caption}
        </div>
      )}
    </motion.div>
  )
}

export function ExNote({ dark, children, accent, label }) {
  if (label == null) label = L("Watch out", "Attenzione")
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      style={{ marginTop:"0.85rem", display:"flex", gap:"0.7rem", alignItems:"flex-start",
        borderRadius:12, padding:"0.8rem 1rem", borderLeft:`5px solid ${col}`,
        background:dark?`${col}16`:`${col}0c` }}>
      <span style={{ fontSize:"1.3rem", lineHeight:1.4, flexShrink:0 }}>⚠️</span>
      <div style={{ minWidth:0 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.93rem", fontWeight:800,
          letterSpacing:"0.1em", textTransform:"uppercase", color:TXT(col, dark), marginBottom:"0.2rem" }}>
          {label}
        </div>
        <div style={{ fontSize:"1.3rem", color:pal.ink, lineHeight:1.62, overflowWrap:"anywhere" }}>{children}</div>
      </div>
    </motion.div>
  )
}

const MCQ_EXPLAIN_CSS=`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); overflow-wrap:anywhere; }
.mcq-explain > :first-child { margin-top: 0 !important; }`

// The working, set as prose with the kit inside it. No eyebrow, no box:
// it is the answer to "why", and the reader has just asked.
function ExplainPanel({ children, dark }) {
  const pal = P(dark)
  return (
    <div className="mcq-explain" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
      overflowWrap:"anywhere"}}>
      <style>{MCQ_EXPLAIN_CSS}</style>
      {children}
    </div>
  )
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
          {L("the one thing to keep", "l'unica cosa da tenere")}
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

// THE SENTENCE A WRONG PICK EARNS, IN ONE PLACE.
// Every question in this chapter can be got wrong, and "have another look"
// is true of all of them and useful on none. This is the panel that says
// where it went instead: under the reaction, above the options it is about,
// so nothing has to be dismissed to act on it. It lives here rather than
// inside MCQ because three of this chapter's questions are written out by
// hand on their own slides and need the identical thing.
function WrongNote({ dark, children, top = false }) {
  const pal = P(dark)
  if (!children) return null
  return (
    <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
      style={{marginTop: top ? "0.6rem" : 0, marginBottom:"0.7rem", position:"relative",
        borderRadius:12, overflow:"hidden",
        background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.72)",
        border:"1.5px solid rgba(163,45,45,0.35)",
        padding:"0.7rem 0.95rem 0.75rem 1.15rem"}}>
      <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,
        width:5,background:"#A32D2D"}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{L("where it went", "dove è andata storta")}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

// THE HINT IS ONE READING WITH AN ORDER, NOT A LADDER OF STEPS.
//
// What stood here before: every sentence broken out as its own beat, each
// with a dot of its own, strung on a vertical rail. Three sentences of
// reasoning came out looking like three separate instructions to carry
// out, which is not what a hint is. And when a question also carried a
// coach tip, the tip and the hint were wrapped together in one JSX
// fragment, which the splitter could not read at all, so those questions
// got no order whatsoever: one grey block of four sentences.
//
// What stands here now: the way in comes first, set apart and in the
// accent, and everything that follows from it reads underneath as ordinary
// prose. The idea, then the mathematics the idea makes available. An order,
// without the sentences being isolated from each other.
function HintButton({hint, tip, dark, accent, onOpen}) {
  const pal = P(dark)
  const [shown, setShown] = useState(false)
  if (!hint && !tip) return null
  const col = accent || pal.sand
  const ink = TXT(col, dark)
  // A string arrives as its sentences, an array as its entries, and an
  // entry that is itself a string still splits, so folding a tip in at the
  // front costs the hint nothing.
  const beats = h => (
    h == null || h === false ? []
    : Array.isArray(h) ? h.flatMap(x => beats(x))
    : typeof h === "string" ? h.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
    : [h])
  // The tip IS the idea, so the whole of it leads, however many sentences it
  // runs to. Leading on its first sentence alone left three-word openings
  // like "Do not solve anything." carrying the accent while the thought they
  // belong to sat in the body underneath. With no tip the hint supplies its
  // own opening and the rest follows it.
  const tipParts = beats(tip)
  const hintParts = beats(hint)
  const lead = tipParts.length ? tipParts : hintParts.slice(0, 1)
  const rest = tipParts.length ? hintParts : hintParts.slice(1)
  const flow = xs => xs.map((part, i) => <span key={i}>{i ? " " : ""}{part}</span>)
  return (
    <div style={{marginBottom:"0.9rem"}}>
      {!shown ? (
        // THE SAME SPECIES AS EVERY OTHER CONTROL IN THE APP. Two wrong
        // answers came before this one: a lowercase monospace tag that read
        // as marked-up text rather than a button, and then a full-width bar
        // with a chevron that was neither a button nor a heading and had no
        // colour of its own. Simone: "non ha un colore che lo faccia
        // risaltare né lo stile che deve avere perché deve invogliare a
        // premerlo, come lo hanno invece tasti tipo ← Chapters".
        //
        // So: BackPill's shape exactly, which is the app's one pressable
        // capsule. Tinted fill, hairline border in the same hue, small caps
        // in mono, a glyph that nudges on a slow loop, a soft shadow in the
        // accent. Auto width, a notch larger than the back pill, and the
        // label says what the press gives you rather than describing the
        // reader's state.
        <motion.button whileHover={{y:-2,boxShadow:`0 8px 22px ${col}3d`}} whileTap={{scale:0.97}}
          aria-expanded="false"
          onClick={()=>{setShown(true);playSound("tick");onOpen&&onOpen()}}
          style={{display:"inline-flex",alignItems:"center",gap:"0.55rem",
            cursor:"pointer",textAlign:"left",
            background:dark?`${col}24`:`${col}16`,
            border:`1.5px solid ${col}99`,borderRadius:999,
            padding:"0.6rem 1.25rem 0.6rem 1rem",color:ink,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",
            boxShadow:`0 3px 12px ${col}26`,transition:"box-shadow 0.2s"}}>
          <motion.span aria-hidden="true"
            animate={{rotate:[0,-12,10,-6,0]}}
            transition={{duration:1.8,repeat:Infinity,repeatDelay:2.2,ease:"easeInOut"}}
            style={{display:"inline-block",fontSize:"1.12rem"}}>💡</motion.span>
          {L("Give me a hint", "Dammi un suggerimento")}
        </motion.button>
      ) : (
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
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>{L("Hint", "Suggerimento")}</span>
            </div>
            <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              borderRight:`1.5px solid ${col}`,borderBottom:`1.5px solid ${col}`,
              borderLeft:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              {/* Pi hands the hint over and stays silent: the text beside him
                  IS the delivery, and a second voice over the question coach
                  would be two Pis at once. */}
              {/* Pi stands beside the IDEA and nothing else. He used to own a
                  column running the whole depth of the hint, which cost the
                  working about fifty pixels of width at 430 and left him
                  stranded at the top of six lines he was not next to. The
                  lead is short, so the column costs it little, and the
                  working underneath gets the full width of the card. */}
              <div style={{display:"flex",gap:"0.85rem",alignItems:"flex-start"}}>
                <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                  transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                  style={{flexShrink:0,marginTop:"-0.3rem"}}>
                  <Coach mood="thinking" size={34} showBubble={false} autoSpeak={false} dark={dark}/>
                </motion.div>
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.14,type:"spring",stiffness:300,damping:24}}
                  style={{flex:1,minWidth:0,fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                    fontWeight:600,color:ink,lineHeight:1.62}}>
                  {flow(lead)}
                </motion.div>
              </div>
              {rest.length > 0 && (
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.3,type:"spring",stiffness:300,damping:24}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.68,marginTop:"0.85rem"}}>
                  {flow(rest)}
                </motion.div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}
// THE FLAVOUR BANNER IS GONE, AND SO IS THE TABLE THAT DREW IT.
// Every question used to open with a banner carrying an icon and a
// headline naming the KIND of question it was, "Mind the trap", "Were you
// listening?", "Call it before you look". Seven of them, one per flavour.
// A question that has to announce what kind of question it is has already
// given away how to read it, and the banner sat between the figure and
// the ask, which is the one place nothing is allowed to sit. The
// `flavour` prop is still accepted at every call site so none of them had
// to change; nothing draws it.


// No spoken read of the question sits above the options, here or in any other
// module. How such a line LOOKS is the wrong question: one whose content is
// that the options are options earns none of the reader's attention however
// well it is drawn, and a slide is judged by what it makes the reader read.
// What survives is what pays for itself: the hand-over above the arena,
// because it is about the lesson just left, and the hint, because the reader
// asks for it. `coachTip` SURVIVED TOO, and this note used to claim it was
// accepted but unused, which stopped being true when CoachRead was split
// out: it renders under the question card, after the question has been
// read, and its job is the frame rather than the move. One sentence, saying
// what kind of decision is waiting, never the answer and never the hint
// again.

// ── The slide verdict ────────────────────────────────────────────────────────
// A slide that ends exactly the same way whether the reader walked straight
// through it or fought it for twenty minutes is dead furniture. Every
// question on a slide reports how it went, first try or not, hint opened or
// not, and Pi reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide you had to return to gets the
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
// ── An aside the reader opens ────────────────────────────────────────────
// A DERIVATION IS NOT A PARAGRAPH YOU WALK PAST.
// Two panels in this chapter had grown into walls: the one that hands over
// x = −b/2a and the one that hands over Δ. Each carried, in a single
// column with no break in it, a hero formula, a statement of what it
// means, a three-step proof, a caveat about the sign of a, a row of cards
// and a closing line. Everything in them is worth having and none of it is
// worth reading in that order: the proof is the part a reader wants on the
// second pass, not the first, and sitting in the middle it pushes the
// cards that answer the slide's own question off the bottom of the screen.
//
// So the conclusion stays on the slide and the working goes behind this,
// which is shut until somebody wants it. Same shape as the cards the
// reference chapter opens its curiosities with: a line that says what is
// inside, and a chevron.
function Aside({ dark, col, label, children }) {
  const pal = P(dark)
  const [open, setOpen] = useState(false)
  return (
    <div style={{borderRadius:12,overflow:"hidden",marginTop:"0.75rem",
      border:`1.5px solid ${col}55`, background:dark?`${col}0e`:`${col}08`}}>
      <motion.button whileTap={{scale:0.995}} onClick={()=>setOpen(o=>!o)}
        aria-expanded={open}
        style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",
          gap:"0.7rem",padding:"0.62rem 0.9rem",background:"transparent",border:"none",
          cursor:"pointer",textAlign:"left"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark)}}>{label}</span>
        <motion.span aria-hidden="true" animate={{rotate:open?90:0}}
          style={{display:"inline-block",flexShrink:0,fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",fontWeight:800,color:TXT(col, dark)}}>›</motion.span>
      </motion.button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}}
            exit={{height:0,opacity:0}} transition={{duration:0.26,ease:"easeOut"}}
            style={{overflow:"hidden"}}>
            <div style={{padding:"0.1rem 0.9rem 0.9rem",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.7}}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// THERE IS NO SLIDE VERDICT HERE ANY MORE.
// Every slide used to end with a panel headed "what that tells you",
// reading the reader's own tally back at them: "1 of 3 first time. The 2
// you had to come back to are the ones that will still be here next
// week." It is a report card at the foot of a lesson, it says nothing
// about the mathematics, and it is the last thing on the slide, so it is
// what the reader leaves with. The reference chapter has none and this
// one has none now. The tally underneath it stays: it costs nothing and
// the practice session reads it.


// Some slides ask their questions inline rather than through a question card:
// a list of options with their own click handler. Those call this instead,
// with a key of their own choosing, so several questions on one slide stay
// apart.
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
// `given` is whatever the question hands the reader to work with, a figure
// or a row of chips, and it sits between the set-up and the ask because
// that is where they would look for it: after being told the situation and
// before being asked about it. `topic`, `flavour` and `bridge` are still
// accepted so no call site has to change, but only `bridge` is rendered,
// as the set-up Pi speaks when the prompt carries none of its own: the
// banner and the topic pill the other two drew are gone.
function MCQInner({onHintOpen, given, dark, topic, prompt, options, correct, explanation, takeaway, hint, wrongNote, wrongNotes, onAnswer, onDone, accent, coachTip, bridge, say, flavour="work", correctMsgRef: sharedCorrectRef, wrongMsgRef: sharedWrongRef }) {
  const pal = P(dark)
  if (topic == null) topic = L("Check the idea", "Verifica l'idea")
  const [picked, setPicked] = useState(null)
  // Seventeen of the twenty modules deal their options in a random order and
  // map `correct` through it. These two did not, so the option the author
  // wrote first was the option the reader saw first, and the author writes
  // the right one first: on every hard-coded question in this module the
  // answer sat at the top of the list. A reader who notices that scores full
  // marks without doing any mathematics, which is the one thing a practice
  // question must not allow. Same deal as everywhere else: shuffle the
  // indices once per mount, and ask where `correct` landed.
  const [shuffled] = useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect = shuffled.indexOf(correct)
  const solved = picked === newCorrect
  const col = accent || pal.sand
  // Pi's reaction line, computed once per pick rather than re-rolled every
  // render, and reused as BOTH the visible header text and the exact string
  // handed to the embedded Coach's `message` prop below, so whatever it says
  // out loud (if speech succeeds) always matches what’s already on screen
  // (which never depends on speech succeeding).
  const [reaction, setReaction] = useState("")
  // An anti-repeat ref created fresh inside each <MCQ/> instance only ever
  // stops ONE question from repeating itself. It cannot stop two sibling
  // questions on the same slide from independently landing on the same
  // reaction line, one straight after the other. A slide that mounts several
  // MCQs at once (see QuadS1's a/b/c trio) therefore passes down ONE shared
  // ref pair, so every sibling draws from the same "don’t repeat what was
  // just said" memory. A single-question slide passes neither prop and gets
  // its own private ref.
  const localCorrectRef = useRef(-1)
  const localWrongRef = useRef(-1)
  const correctMsgRef = sharedCorrectRef || localCorrectRef
  const wrongMsgRef = sharedWrongRef || localWrongRef
  // A challenge either has something worth saying about itself (`coachTip`,
  // the rule that applies, the trap, what to look at first; or `bridge`,
  // about the lesson it comes out of) or Pi keeps quiet. There is no pool of
  // generic opening teases to fall back on: filler in front of every question
  // is worse than silence.
  // Nothing gates the question's read on the hand-over finishing. Only one
  // line is ever spoken here, so there is no second voice to collide with,
  // and a gate would withhold the framing for as long as the hand-over takes
  // to say, up to fourteen seconds on the longest lines, exactly where the
  // reader most needs it.

  function pick(i) {
    if (solved) return // locked only once you’ve actually got it, wrong picks stay open to retry
    setPicked(i)
    // `i` is the position on screen, not the position in the source array
    const right = i === newCorrect
    playSound(right ? "discover" : "wrong")
    setReaction(right ? randomVariant(CORRECT_LINES, correctMsgRef) : randomVariant(MCQ_WRONG_LINES, wrongMsgRef))
    onAnswer?.(right)
    if (right) onDone?.(true)
  }

  // A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE WENT.
  //
  // What used to stand between the figure above and the options on every
  // question in this chapter: a coach bubble captioned "before you answer",
  // a banner with an icon and a flavour headline, a pill repeating the
  // topic, an eyebrow reading "The question", a SECOND coach bubble reading
  // the prompt back, a hint button and a rule saying "Pick one of 3". Six
  // pieces of furniture, three hundred pixels, and by the time the reader
  // had scrolled past them the graph the question is ABOUT was off the top
  // of the screen. A question you cannot see the subject of is not a
  // question, it is a memory test. And two Pi bubbles arguing over the same
  // question is one Pi too many.
  //
  // So the card holds the ask and the answers, and nothing else is allowed
  // above them. Pi is in it, small, to the left, and Pi READS THE QUESTION,
  // which costs no space at all because the line he says is the line
  // already on the card. The hint moves under the options, quiet, for the
  // reader who wants it, and `coachTip` rides in with it instead of being a
  // second bubble talking over the first. Same card as Combinatorics.
  const { setup: promptSetup, ask } = splitAsk(prompt, col)
  // A prompt that is one bare question has no set-up of its own. The
  // hand-over line written for that question is exactly what Pi should be
  // saying at that moment, so it becomes the set-up rather than being
  // rendered as a separate bubble above the card.
  const setup = promptSetup || (bridge || null)
  // WHAT PI READS IS NOT ALWAYS WHAT THE CARD SHOWS.
  // askText flattens the prompt, which is right for a prompt made of
  // sentences and wrong for one made of symbols: a question whose card is an
  // equation and two chips comes out of the voice as a string of numbers,
  // which is unlistenable and tells nobody anything. A question can hand
  // over the sentence it wants spoken instead, and the card keeps the
  // symbols for the eye.
  const spoken = [typeof setup === "string" ? setup : "", say || askText(prompt)]
    .filter(Boolean).join(" ")
  const piSprite = (size) => (
    // THE CARD ALREADY SAYS THIS. `spoken` is the set-up and the question
    // joined, and both are printed an inch away at reading size, so
    // speaking them was the voice reading the page aloud more slowly than
    // the reader does. Same rule as the slide bar: written, not spoken,
    // with the speaker beside the question for anyone who wants it.
    <span style={{display:"inline-flex",flexDirection:"column",alignItems:"center",gap:"0.1rem"}}>
      <Coach mood="challenge" message={spoken} size={size} showBubble={false}
        autoSpeak speakOnVisible dark={dark}/>
      <SpeakThis text={spoken} mood="challenge" dark={dark} size={15}/>
    </span>
  )

  return (
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
      border:`2px solid ${col}4d`,padding:"1.1rem clamp(0.8rem, 3.6vw, 1.25rem) 1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>

      <div style={{position:"relative",marginBottom:"1rem"}}>
        {/* THE SAME PANEL PI SPEAKS FROM EVERYWHERE ELSE IN THE PROJECT.
            This was a white speech bubble with a drawn tail, two stacked
            triangles deep, sitting on a card that already had a tint and a
            border of its own: three outlines inside each other and a corner
            notch, for one sentence. The onboarding settled the shape Pi
            talks in, and it is quieter and reads in one go: the figure, a
            wash of the chapter's colour fading out to the right, a rule
            down the left edge, his name above the line. No tail, because
            nothing on the card is competing to be the speaker. */}
        {/* PI BESIDE THE BUBBLE IS A DESKTOP SHAPE. His sprite is 48px and
            the gap another 14, which on a phone leaves the set-up 141px
            inside this card: twelve characters a line. Under 480px he stands
            above what he is saying instead, and the bubble takes the row.
            The left rule on the bubble is what marks it as speech, and that
            does not move. */}
                {/* THE SET-UP IS PART OF THE QUESTION NOW, NOT A BUBBLE ABOVE IT.
            It used to arrive as Pi with an avatar, a speech tail and a
            "Coach Pi" label, which made one question look like two things
            and put a hundred and thirty-nine of them across the project.
            Simone: "vorrei cercare di togliere queste nuvolette dei messaggi
            del coach prima di una domanda e invece compattarle insieme alla
            domanda quando sono rilevanti, altrimenti eliminarle proprio."
            Pi stays beside the ask itself, where he reads it aloud.

            AND THEN IT WAS STILL A NOTE. The bubble went, but what
            replaced it was greyed ink behind a coloured rule, which reads
            as a margin annotation rather than as the opening line of the
            ask: a small faded message, then the question under it. Simone:
            "questa brutta composizione con un messaggino piccolo sopra e la
            domanda appena sotto." It is now set in the same ink at the same
            size as the question's own set-up, with nothing drawn around it,
            which is exactly what AskBlock's `lead` does. One block, read
            top to bottom, with no second voice in it. */}
        {setup && <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:500,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>{setup}</div>}
        {given && <div style={{marginBottom:"0.75rem"}}>{given}</div>}
        <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          <span style={{flexShrink:0,marginTop:"0.1rem"}}>{piSprite(38)}</span>
          <div style={{flex:1,minWidth:0,fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.42rem,3.2vw,1.8rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.32,letterSpacing:"-0.012em",
            paddingLeft:"0.8rem",borderLeft:`4px solid ${col}`}}>{ask}</div>
        </div>
      </div>

      {/* Four short answers stacked one per row is four screens of scrolling
          on a phone for sixteen characters of content. Options that are
          short go two across; prose options keep the full width. */}
      <div style={{position:"relative",display:"grid",gap:"0.6rem",
        gridTemplateColumns:`repeat(auto-fit,minmax(min(${
          options.every(o=>typeof o==="string"&&o.length<=16)?"140px":"255px"}, 100%), 1fr))`}}>
        {shuffled.map((origIdx,i)=>{
          const opt=options[origIdx]
          const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
          const isSelected=picked===i
          const isCorrectPick=isSelected&&solved
          const isWrongPick=isSelected&&!solved
          // Dim only once the question is solved. Fading the alternatives
          // after a wrong pick makes them look disabled exactly when the
          // reader should be trying another one.
          const dimmed=solved&&!isSelected
          let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
          if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd=pal.sage;txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
          if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
          return <motion.button key={i}
            initial={{opacity:0,y:14,scale:0.97}}
            animate={isWrongPick
              ?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}
              :{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
            transition={isWrongPick
              ?{x:{duration:0.42}}
              :{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
            whileHover={!solved?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solved?{scale:0.975}:{}}
            onClick={()=>pick(i)}
            style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,
              border:`2px solid ${brd}`,textAlign:"left",fontSize:"1.3rem",
              cursor:solved?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,
              fontFamily:"inherit",display:"flex",alignItems:"center",
              gap:"clamp(0.5rem, 2vw, 0.8rem)",width:"100%",lineHeight:1.4,boxShadow:sh}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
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

      {/* The hint lives under the options, where a reader who is stuck goes
          looking for it, instead of above them where it is one more thing to
          read past. `coachTip` rides in with it: a reader who opens the hint
          wants everything there is, and a reader who does not is not
          interrupted by a second bubble. */}
      {(hint||coachTip) && <div style={{position:"relative",marginTop:"0.85rem"}}>
        <HintButton dark={dark} accent={col} onOpen={onHintOpen}
          hint={hint} tip={coachTip}/>
      </div>}

      {picked!==null && <motion.div initial={{opacity:0,y:solved?-4:4}} animate={{opacity:1,y:0}}
        className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
          background:solved?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
          border:`2px solid ${solved?"#2D5A4E":"#A32D2D"}`,
          boxShadow:solved?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={solved?"correct":"wrong"} message={reaction||(solved?L("Right", "Giusto"):L("Not quite", "Non proprio"))}
            size={36} showBubble={true} autoSpeak dark={dark}/>
        </div>
        {/* THE WORKING LEADS AND THE POINT CLOSES. This used to be two
            labelled boxes in the wrong order: a card headed "The point"
            carrying the general statement, and under it a card headed "How
            it follows" carrying the numbers that make the statement true.
            A reader who has just answered a question about particular
            numbers is handed the generalisation first and the reason
            second, which is the one order in which neither lands. */}
        {solved
          ? <div style={{display:"flex",flexDirection:"column",gap:"0.9rem"}}>
              <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
              <Takeaway dark={dark} col={col}>{takeaway}</Takeaway>
            </div>
          : <div>
              {/* Per-option diagnosis. `wrongNotes` is indexed in SOURCE
                  order, so the screen index has to go back through `shuffled`
                  before it can be used; a missing entry falls back to the
                  single note. */}
              <WrongNote dark={dark}>
                {(wrongNotes && picked!==null && wrongNotes[shuffled[picked]]) || wrongNote}
              </WrongNote>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{L("Card is still open. Go again.", "La scheda è ancora aperta. Riprova.")}</div>
            </div>}
      </motion.div>}
    </div>
  )
}

// NOTE: there is deliberately no native slider and no fixed-column PhET
// layout in this file. Real <input type="range"> controls are banned
// app-wide; what this chapter uses instead is VarBar, written out below,
// and the draggable vertex on the discriminant slide. A 250px control
// column beside the plot is not the layout this module uses either. A
// slider-audit grep that finds no <input type="range"> here has found the
// right answer, not a gap. (This note used to name an AThrottle component
// as the exception. There is no such component anywhere in the project.)

// Option order. The questions that run through this module's MCQ are dealt
// inside it; the three option lists on the completing-the-square slide are
// written out by hand and need the same deal, or the answer sits in the same
// position for every reader and every retry.
//
// The deal moves the position on screen only: `o` is still the index in the
// source array, so every `right`, `sel` and set-state call keeps comparing
// source indices and nothing else on the slide changes.
function useDeal(n) {
  return useState(() => {
    const idx = Array.from({length:n}, (_,i)=>i)
    for (let i=n-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]] }
    return idx
  })[0]
}

// The same b²−4ac reasoning and the same numbers, asked as plain options.
//
// The set-up line that used to sit over this ask, "Every curve on this slide
// so far has been one you could see. This one you cannot", is gone. A small
// sentence printed above a question is the thing Simone has asked for
// repeatedly to disappear from every slide in the project, and this one was
// also telling the reader what was special about the question before they
// had met it.
function BlindDiscriminantChallenge({dark, onResult, onWrong}) {
  const pal = P(dark)
  // 3x²−2x+5=0 → Δ = (−2)²−4(3)(5) = 4−60 = −56 < 0 → no real roots
  return (
    <MCQ dark={dark} topic={L("Sign of the discriminant", "Segno del discriminante")} flavour="trap"
      coachTip={L("You are after a sign, not a value. Two pieces, one comparison.", "Cerchi un segno, non un valore. Due pezzi, un confronto.")}
      prompt={L(<>Nobody is asking you to solve this one: <strong>3x² − 2x + 5 = 0</strong>. How many <span style={{fontWeight:800}}>real</span> roots does it have?</>, <>Nessuno ti chiede di risolverla: <strong>3x² − 2x + 5 = 0</strong>. Quante radici <span style={{fontWeight:800}}>reali</span> ha?</>)}
      options={[L("No real roots", "Nessuna radice reale"), L("Exactly one (tangent)", "Esattamente una (tangente)"), L("Two real roots", "Due radici reali")]}
      wrongNotes={[
        null,
        L("A single root needs Δ to land exactly on zero, which means b² and 4ac are the same number. Here they are 4 and 60, and the gap between them is 56 wide.", "Una radice sola richiede che Δ cada esattamente sullo zero, cioè che b² e 4ac siano lo stesso numero. Qui sono 4 e 60, e tra loro ci sono 56 di distanza."),
        L("Two roots need b² to be the LARGER of the two. Square the middle coefficient and you get 4; work out 4ac and you get 60, so it is the smaller one.", "Due radici richiedono che b² sia il PIÙ GRANDE dei due. Eleva al quadrato il coefficiente di x e ottieni 4; calcola 4ac e ottieni 60, quindi è il più piccolo.")
      ]}
      correct={0}
      hint={L("Work out b² on its own and 4ac on its own, then ask which of the two is bigger.", "Calcola b² da solo e 4ac da solo, poi chiediti quale dei due è più grande.")}
      wrongNote={L("Read the coefficients off carefully before comparing: a = 3, b = −2, c = 5. Squaring b gives a small number and 4ac gives a large one, and it is which of those two is bigger that decides the sign.", "Leggi bene i coefficienti prima di confrontare: a = 3, b = −2, c = 5. Il quadrato di b dà un numero piccolo e 4ac uno grande, ed è quale dei due è più grande a decidere il segno.")}
      takeaway={L(<>To COUNT the roots you only need the SIGN of Δ, so a rough comparison of b² against 4ac settles it without any arithmetic. The value matters later, when you want the roots themselves.</>, <>Per CONTARE le radici ti serve solo il SEGNO di Δ, quindi un confronto a occhio tra b² e 4ac lo decide senza aritmetica. Il valore conta dopo, quando vuoi le radici.</>)}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="Δ = b² − 4ac = 4 − 60 = −56"
          caption={L(<>(−2)² is 4, and 4·3·5 is 60. The subtraction is all that is left to do.</>, <>(−2)² fa 4, e 4·3·5 fa 60. Resta solo da fare la sottrazione.</>)}/>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          L(<>Δ came out <strong>negative</strong>, and that is the only part of it that matters here.</>, <>Δ è venuto <strong>negativo</strong>, ed è l'unica cosa che conta qui.</>),
          L(<>A negative Δ means the curve <strong>never reaches the axis</strong>, so there is nothing to cross and no real root exists.</>, <>Un Δ negativo vuol dire che la curva <strong>non raggiunge mai l'asse</strong>, quindi non c'è niente da attraversare e non esiste nessuna radice reale.</>),
        ]}/>
      </>}
      onAnswer={(right)=>{ if(!right) onWrong?.() }}
      onDone={onResult}
    />
  )
}

// QuadS1 force-plays no guide at mount: see `SlideIntro` below, which waits
// for the reader's first click or scroll before Pi says anything. There is no
// tap-the-curve-to-flip-a's-sign teaser either, because clicking a parabola
// to flip a sign shows the effect without ever asking what the sign does.

// Pi's voice belongs on every slide, exploring it alongside the reader, but
// nothing is gated behind it and the slide is never interrupted for it.
//
// So this does not open on mount at all. It waits, silently, for the reader's
// own first move, a tap or drag anywhere or a scroll, and only then has Pi
// speak. The window listeners are one-shot, so it still fires exactly once
// per slide-visit, and they clean up the moment they have fired or the slide
// unmounts. One shared component, so every slide in the module gets the same
// calmer pacing with no per-slide change.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  // The guide bar is drawn through a portal into document.body, so hiding
  // the slide it belongs to does not hide the bar: only closing it does,
  // and closing it plays a spring that keeps the leaving slide's bar on
  // screen for about half a second over the slide that replaced it, next
  // to an ambient figure that has already come back. Unmounting the guide
  // takes the portal with it in the same commit, so the bar belonging to
  // a slide the reader has left is gone the moment they have left it.
  const [live, setLive] = useState(true)
  const anchorRef = useRef(null)
  const releaseTimer = useRef(null)
  useEffect(() => () => { if (releaseTimer.current) clearTimeout(releaseTimer.current) }, [])

  // An intro has to know whether it is the one on screen. Every slide the
  // reader has visited STAYS MOUNTED, hidden with display:none, so that
  // Previous keeps their answers, while a listener armed on `window` does not
  // care which slide is visible. Without this guard, the click on Next is
  // itself a pointerdown: the slide being left opens ITS intro while hidden,
  // and its Coach speaks with priority, which by design interrupts whatever
  // else is talking. Two guides then advance their beats against each other,
  // each killing the other's line, and the box on screen appears, dies mid
  // sentence, and returns. With eight or nine slides per module it compounds.
  //
  // A slide hidden with display:none has no offsetParent, while a slide that
  // is merely scrolled past still has one, and that is exactly the
  // distinction needed.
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
  // from off screen and fight for the voice. The frame loop below asks the
  // one question that tells them apart.
  //
  // THE CORNER IS CLAIMED HERE, BEFORE THE SLIDE IS PAINTED.
  // Pi in the bottom-right corner is the ambient channel, and a slide with
  // its own guide bar claims it so the two are never on screen together.
  // Claiming from a plain effect happens AFTER the browser has painted, and
  // mounting one of these slides is a few hundred milliseconds of work, so
  // the first frame of the new slide still carried the previous slide's
  // corner figure and the claim took it away a frame later: a figure that
  // appears with the slide and is immediately removed. A layout effect runs
  // after the DOM is in place and before that paint, so the corner is
  // already claimed the first time the slide is seen. Coming back with
  // Previous flips an ancestor's display without rendering this component
  // at all, which is why the frame loop stays.
  const claimedRef = useRef(false)
  useLayoutEffect(() => {
    let taken = false
    let openTimer = null
    function take() {
      if (taken || !onScreen()) return
      taken = true
      setLive(true)
      if (!claimedRef.current) { claimedRef.current = true; claimCoachOverlay() }
      openTimer = setTimeout(() => setOpen(true), 260)
    }
    let raf = 0
    const tick = () => { take(); if (!taken) raf = requestAnimationFrame(tick) }
    tick()
    return () => {
      if (raf) cancelAnimationFrame(raf)
      if (openTimer) clearTimeout(openTimer)
      if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
    }
  }, [])

  // And if the user moves on while this intro is still talking, the slide
  // goes display:none but this component stays mounted, so the guide would
  // hold the voice channel and fight the next slide's intro for it. Leaving
  // the slide closes the bar, unmounts it, and gives the corner back. All
  // three have to happen: the claim above is held from arrival, so without
  // the release it would outlive the slide that made it.
  useEffect(() => {
    const t = setInterval(() => {
      if (onScreen()) return
      setOpen(false)
      setLive(false)
      if (releaseTimer.current) { clearTimeout(releaseTimer.current); releaseTimer.current = null }
      if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
    }, 120)
    return () => clearInterval(t)
  }, [])

  return (<>
    <span ref={anchorRef} aria-hidden="true" style={{ display:"block", height:0 }}/>
    {live && <CoachGuide open={open} dark={dark} beats={beats} onDone={() => {
      setOpen(false)
      // THE CORNER COMES BACK AFTER THE BAR HAS GONE, NOT WITH IT.
      // The bar fades out on a spring that takes about four tenths of a
      // second. Handing the channel back in the same instant the bar is
      // told to close puts the ambient figure on screen underneath a bar
      // that is still there, which is the one thing the claim exists to
      // prevent. Leaving the slide is the other exit and does not come
      // through here: there the bar is unmounted outright, so the release
      // is immediate.
      if (releaseTimer.current) clearTimeout(releaseTimer.current)
      releaseTimer.current = setTimeout(() => {
        if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
      }, 460)
    }}/>}
  </>)
}

// All three variables are ALWAYS live and adjustable together: three coloured
// horizontal bars stacked one above another (`VarBar` below), each obviously
// belonging to a, b or c, rather than three sequential isolated rounds with
// one lever live and the other two pinned to zero. There is no target zone
// and no lock-in either. Free play only, and the reader decides when they
// have seen enough and taps through to the comprehension questions.
//
// Each question asks what KIND of change its variable causes (reshape against
// shift, and on which axis) rather than a narrow "which direction" trivia
// fact, and the explanations name the transformation category outright (flip
// or stretch, sideways slide, vertical slide) so the takeaway generalizes
// past this one example.
//
// `why` and `explanation` are functions of `dark` returning real structure
// (see the explanation kit above), not single prose strings, and they
// deliberately do DIFFERENT jobs rather than saying the same thing twice:
// `why` states the rule before the question is asked, `explanation` walks the
// argument afterwards and lands on the formula it hands you.
const EX_HEAD = (dark) => ({
  fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:700,
  color:TXT(P(dark).ink, dark), lineHeight:1.4, marginBottom:"0.6rem",
})
// One line per bar. A single string here fired on all three questions, and
// the b question is about direction rather than about shape versus slide.
// Built on each read, not once at load: the words follow the language the
// reader has chosen, and a module stays in memory across a switch.
const varStuck = () => ({
  a: L("Watch the arms rather than the vertex. Two of these bars move the curve about without touching how wide it opens, and one of them does nothing else.", "Guarda i bracci invece del vertice. Due di queste barre spostano la curva senza toccare quanto si apre, e una di loro non fa nient'altro."),
  b: L("Drag b up from zero and keep your eye on the lowest point rather than on the curve as a whole. It does not stay put, and it does not go straight up.", "Trascina b in su partendo da zero e tieni d'occhio il punto più basso invece della curva intera. Non sta fermo, e non sale dritto."),
  c: L("Pick one x, any x, and ask what adding 3 to c does to the height above it. It does the same thing above every other x too, which is what rules two of these out.", "Scegli una x, una qualsiasi, e chiediti cosa fa all'altezza sopra di lei aggiungere 3 a c. Fa la stessa cosa sopra ogni altra x, ed è questo che ne esclude due."),
})

const quadVars = () => [
  {
    key: "a", colorKey: "warm", min: -3, max: 3, start: 1,
    why: (dark) => (<>
      <div style={EX_HEAD(dark)}>
        {L(<><span style={{color:TXT(P(dark).warmT, dark)}}>a</span> is the number multiplying x², and it does the one
        thing the other two can never fake. Watch the arms.</>, <><span style={{color:TXT(P(dark).warmT, dark)}}>a</span> è il numero che moltiplica x², e fa l'unica
        cosa che gli altri due non possono mai imitare. Guarda i bracci.</>)}
      </div>
      <ExFacts dark={dark} accent={P(dark).warm} items={[
        { term:"a < 0", read:L("flips it over, so the parabola opens downward.", "la capovolge, quindi la parabola si apre verso il basso.") },
        { term:L("|a| bigger", "|a| più grande"), read:L("pinches it, so the arms close in.", "la stringe, quindi i bracci si chiudono.") },
        { term:L("|a| smaller", "|a| più piccolo"), read:L("opens it out, so the arms flatten, and at a = 0 it gives up on being a parabola entirely.", "la allarga, quindi i bracci si appiattiscono, e con a = 0 smette del tutto di essere una parabola."), color:TXT(P(dark).sageT, dark)},
      ]}/>
    </>),
    question: {
      text: L("Whatever a has just done to this curve, no amount of dragging b or c will put it back. Why not?", "Qualunque cosa a abbia appena fatto a questa curva, per quanto trascini b o c non la rimetterai com'era. Perché?"),
      options: [
        L("Because b and c move the curve without ever changing its shape, and a changed the shape", "Perché b e c spostano la curva senza mai cambiarne la forma, e a ha cambiato la forma"),
        L("Because b and c are locked until a is back where it started", "Perché b e c sono bloccati finché a non torna dov'era"),
        L("Because moving b and c would change the vertex, and the vertex has to stay put", "Perché muovere b e c cambierebbe il vertice, e il vertice deve restare fermo"),
      ],
      correct: 0,
      flavour: "listen",
      // Simone deleted this one by name: "questa frase del coach e inutile,
      // voglio che tu la rimuova e imposti la domanda che il coach a
      // pronunci". It restated what the reader had just done with their own
      // thumb.
      // The tip frames, the hint moves. This one names the kind of decision
      // waiting below without touching any of the three options: the word
      // that matters is reversibility.
      coachTip: L("The question is about reversibility. Not whether the other two bars do anything, but whether anything they do can undo what you have just watched this one do.", "La domanda riguarda la reversibilità. Non se le altre due barre fanno qualcosa, ma se qualcosa che fanno può annullare quello che hai appena visto fare a questa."),
      hint: L("Try it: leave a where it is and drag b and c as far as they go. Ask whether anything you can do with those two ever makes the arms wider, narrower or turned over.", "Provalo: lascia a dov'è e trascina b e c fin dove arrivano. Chiediti se qualcosa che fai con quei due rende mai i bracci più larghi, più stretti o capovolti."),
      wrongNote: L("Go back to the bars and try it rather than reasoning about it. Hold a where it is, run b and c to their limits, and watch the arms: the curve travels all over the page and the width it opens at never budges.", "Torna alle barre e provalo invece di ragionarci sopra. Tieni a dov'è, porta b e c ai loro limiti, e guarda i bracci: la curva gira per tutta la pagina e l'apertura non si sposta mai."),
      // Per-option diagnosis, in SOURCE order, null on the right one. The
      // three distractors fail differently: one invents a lock, one makes the
      // vertex immovable. A pooled line could not tell them apart.
      wrongNotes: [
        null,
        L("Nothing is locked. Both bars still move, and you can check it in two seconds: hold a where it is and run b and c to their limits. The curve travels all over the page, which is the point.", "Non c'è niente di bloccato. Entrambe le barre si muovono ancora, e lo controlli in due secondi: tieni a dov'è e porta b e c ai loro limiti. La curva gira per tutta la pagina, ed è proprio questo il punto."),
        L("The vertex is free to move, and it does: b slides it sideways and c lifts it. What neither of them can touch is how wide the arms open, and that is the thing a just changed.", "Il vertice è libero di muoversi, e lo fa: b lo fa scorrere di lato e c lo solleva. Quello che nessuno dei due può toccare è quanto si aprono i bracci, ed è proprio la cosa che a ha appena cambiato."),
      ],
      // The third step and the correct option have to hold for every setting
      // of the bars. A claim that moving the curve is b and c's job and that
      // a never touches it is false the moment b is away from zero: the
      // vertex lives at −b/2a, so an a in the denominator drags it sideways,
      // and all three bars are live at once, so the learner can produce the
      // counterexample in five seconds. The claim that IS always true is the
      // sharper one, and the false half becomes the aside worth having.
      explanation: (dark) => (<>
        <ExSteps dark={dark} accent={P(dark).warm} steps={[
          L(<>The arms opened, closed and turned over: while you dragged, the curve’s <strong>width</strong> was changing under your hand.</>, <>I bracci si sono aperti, chiusi e capovolti: mentre trascinavi, l'<strong>apertura</strong> della curva cambiava sotto la tua mano.</>),
          L(<>b and c can slide a curve anywhere on the page, but neither can widen it, narrow it or flip it. Only a can.</>, <>b e c possono far scorrere una curva ovunque sulla pagina, ma nessuno dei due può allargarla, stringerla o capovolgerla. Solo a può.</>),
          L(<>So a is the <strong>shape</strong> of the parabola, and the other two are only its <strong>address</strong>.</>, <>Quindi a è la <strong>forma</strong> della parabola, e gli altri due sono solo il suo <strong>indirizzo</strong>.</>),
        ]}/>
      </>),
      // THE "NOW PUSH B OFF ZERO" NOTE IS GONE. Simone: "questo e inutile e
      // orrendo, non c'entra niente con la spiegazione della domanda e
      // percio allunga solo inutilmente il tutto." It answered a question
      // about b in the middle of the answer about a.
      takeaway: L("a is the only one of the three that changes the curve’s shape, so the sign of a alone settles which way any parabola opens.", "a è l'unico dei tre che cambia la forma della curva, quindi il solo segno di a decide da che parte si apre qualunque parabola."),
    },
    summary: L("a sets the shape: the only one that can flip or pinch the curve", "a decide la forma: l'unico che può capovolgere o stringere la curva"),
  },
  {
    key: "b", colorKey: "sage", min: -6, max: 6, start: 0,
    why: (dark) => (<>
      <div style={EX_HEAD(dark)}>
        {L(<>Every parabola keeps its vertex, the turning point where it stops falling and starts rising, at one address, and{" "}
        <span style={{color:TXT(P(dark).sageT, dark)}}>b</span> is what slides that address along the x-axis.</>,
        <>Ogni parabola tiene il suo vertice, il punto di svolta in cui smette di scendere e comincia a salire, a un indirizzo, e{" "}
        <span style={{color:TXT(P(dark).sageT, dark)}}>b</span> è ciò che fa scorrere quell'indirizzo lungo l'asse x.</>)}
      </div>
      <ExFacts dark={dark} accent={P(dark).sage} items={[
        { term:L("watch the vertex", "guarda il vertice"), read:L("it travels along the axis as b moves, and it does not stay level while it goes.", "viaggia lungo l'asse mentre b si muove, e non resta alla stessa altezza mentre va.") },
        { term:L("watch the arms", "guarda i bracci"), read:L("nothing happens to them. The same curve, at a different address.", "a loro non succede niente. La stessa curva, a un indirizzo diverso."), color:TXT(P(dark).sageT, dark) },
      ]}/>
    </>),
    question: {
      text: L("As b increases (with a positive), which way does the vertex actually move?", "Quando b cresce (con a positivo), da che parte si muove davvero il vertice?"),
      options: [L("Left", "A sinistra"), L("Right", "A destra"), L("Only up or down", "Solo su o giù")],
      correct: 0,
      flavour: "trap",
      // These were two Pi lines on one question, and the weaker one was the
      // one on top: it restated the slide the reader had just finished. The
      // other says why this coefficient is the odd one out and why it is
      // about to be handed a formula, which is the thing worth knowing
      // before answering. It moves up and the restatement goes.
      // The bridge line is gone: Pi was speaking before the question for
      // the sake of speaking. Simone: "il coach deve parlare e intrattenere
      // con i tempi giusti, non devo essere io a dirgli quando parlare."
      coachTip: L("The answer is not where b is going. It is where the curve is being pulled, and the two are opposite.", "La risposta non è la direzione in cui va b. È la direzione in cui viene tirata la curva, e le due sono opposte."),
      hint: L("Ask what the bx term does on each side of zero. At positive x it adds height; at negative x it takes height away. Then ask which side the bottom of the curve moves towards.", "Chiediti cosa fa il termine bx ai due lati dello zero. Per x positive aggiunge altezza; per x negative la toglie. Poi chiediti verso quale lato si sposta il fondo della curva."),
      wrongNote: L("Hold a and c where they are and run b slowly from one end to the other, watching nothing but the lowest point. Then ask which side of the curve is being pulled DOWN while b grows, because that is the side the bottom goes to.", "Tieni a e c dove sono e porta b piano da un estremo all'altro, guardando solo il punto più basso. Poi chiediti quale lato della curva viene tirato GIÙ mentre b cresce, perché è da quella parte che va il fondo."),
      // Per-option diagnosis, in SOURCE order. "Right" is the sign slip and
      // "only up or down" is a different mistake entirely, so they cannot
      // share a line.
      wrongNotes: [
        null,
        L("That is the direction b itself is going, not the direction the curve gets pulled. With b positive, bx lifts the right-hand side and drags the LEFT one down, and the bottom follows the dragging.", "Quella è la direzione in cui va b, non quella in cui viene tirata la curva. Con b positivo, bx solleva il lato destro e trascina giù quello SINISTRO, e il fondo segue il trascinamento."),
        L("The vertex does drop as b grows, so that half is real. But the two sides are being pulled opposite ways while it drops, so the bottom cannot stay over the same x.", "Il vertice scende davvero mentre b cresce, quindi quella metà è vera. Ma mentre scende i due lati vengono tirati in direzioni opposte, quindi il fondo non può restare sopra la stessa x."),
      ],
      // THE FORMULA USED TO ANSWER THIS, AND IT HAD NOT BEEN DERIVED YET.
      // The explanation opened on x = −b/2a with a caption, four slides
      // before the derivation that produces it, which is exactly the
      // complaint Simone made about the panel at the end of this slide. The
      // reasoning below needs nothing the reader has not got: bx is zero at
      // zero, and away from zero it pulls the two sides opposite ways.
      explanation: (dark) => (<>
        <ExSteps dark={dark} accent={P(dark).sage} steps={[
          L(<>At x = 0 the bx term is nothing at all, so whatever b does, the curve still goes through the <strong>same point on the y-axis</strong>.</>, <>In x = 0 il termine bx vale zero, quindi qualunque cosa faccia b, la curva passa sempre per lo <strong>stesso punto dell'asse y</strong>.</>),
          L(<>Away from zero it pulls the two sides opposite ways: with b positive it <strong>lifts the right-hand side</strong> and <strong>drags the left one down</strong>.</>, <>Lontano dallo zero tira i due lati in direzioni opposte: con b positivo <strong>solleva il lato destro</strong> e <strong>trascina giù quello sinistro</strong>.</>),
          L(<>The bottom of the curve goes where the dragging is, so it <strong>slides left</strong>, and the shape never changes while it travels.</>, <>Il fondo della curva va dove c'è il trascinamento, quindi <strong>scivola a sinistra</strong>, e la forma non cambia mai mentre viaggia.</>),
        ]}/>
      </>),
      // ONE THING, AND IT IS THE REASONING. The old line packed the axis of
      // symmetry, the vertex, the maximum or minimum and the midpoint of
      // the roots into one sentence: four facts, none of them the thing the
      // slide just showed.
      takeaway: L("Push b up and the vertex slides left, because bx lifts the right-hand side of the curve while it drags the left one down. The shape never changes: b only moves the curve.", "Spingi b in su e il vertice scivola a sinistra, perché bx solleva il lato destro della curva mentre trascina giù quello sinistro. La forma non cambia mai: b sposta soltanto la curva."),
    },
    summary: L("b slides the vertex sideways and off the axis, while the shape never changes", "b fa scorrere il vertice di lato e fuori dall'asse, mentre la forma non cambia mai"),
  },
  {
    key: "c", colorKey: "sand", min: -4, max: 4, start: 0,
    why: (dark) => (<>
      <div style={EX_HEAD(dark)}>
        {L(<>You do not need the graph for <span style={{color:TXT(P(dark).sandT, dark)}}>c</span>. You need one
        substitution.</>, <>Per <span style={{color:TXT(P(dark).sandT, dark)}}>c</span> non ti serve il grafico. Ti serve una
        sostituzione.</>)}
      </div>
      <ExFormula dark={dark} accent={P(dark).sand} formula="a·0² + b·0 + c = c"
        caption={L(<>Put x = 0 in and two thirds of the equation walks out. What is left is c, standing
          at the exact height where the curve crosses the y-axis.</>, <>Metti x = 0 e due terzi dell'equazione se ne vanno. Resta c, fermo
          esattamente all'altezza in cui la curva attraversa l'asse y.</>)}/>
    </>),
    question: {
      // SIMONE: "devi renderla piu generale e per capire la funzione di c,
      // non dicendogli di farlo valere 3 e 5 a random, devi migliorare come
      // costruisci la domanda per insegnare il ruolo di c." The old one
      // asked for an arithmetic reading at two invented values. This one
      // asks what c DOES, which is the thing worth owning, and the four
      // options are the four beliefs a reader can actually hold about it.
      text: L("You push c upward. What does that do to the rest of the curve?", "Spingi c verso l'alto. Cosa fa al resto della curva?"),
      options: [
        L("Every point rises by the same amount, and the shape is untouched", "Ogni punto sale della stessa quantità, e la forma resta intatta"),
        L("Points far out rise more, because x² is big out there", "I punti lontani salgono di più, perché lì x² è grande"),
        L("Nothing else moves: c only decides the crossing at x = 0", "Non si muove nient'altro: c decide solo l'attraversamento in x = 0"),
        L("The curve rises and steepens, because it sits higher", "La curva sale e diventa più ripida, perché sta più in alto"),
      ],
      correct: 0,
      flavour: "quick",
      coachTip: L("Everything said about c so far has been about one place, x = 0. The question walks a long way off, so what is being tested is whether c’s effect depends on where you are standing.", "Tutto quello che si è detto finora su c riguardava un solo punto, x = 0. La domanda si allontana parecchio, quindi quello che si mette alla prova è se l'effetto di c dipende da dove ti trovi."),
      hint: L("Write the rule out with the lift in it: a·x² + b·x + (c + lift). Then ask which of those three terms the lift is able to reach.", "Scrivi la regola con dentro il sollevamento: a·x² + b·x + (c + sollevamento). Poi chiediti quale dei tre termini il sollevamento riesce a raggiungere."),
      wrongNote: L("Write the rule out before deciding: a·x² + b·x + (c + lift). The lift is added to the one term x never touches, so it cannot be multiplied by anything, however far out you stand.", "Scrivi la regola prima di decidere: a·x² + b·x + (c + sollevamento). Il sollevamento si aggiunge all'unico termine che x non tocca mai, quindi non può essere moltiplicato per niente, per quanto lontano tu stia."),
      // Per-option diagnosis, in SOURCE order. Three different readings of
      // the same expression: one hands the 25 to c, one keeps c at the
      // origin, one makes the lift depend on the slope.
      wrongNotes: [
        null,
        L("The x² belongs to a, and a is not what you moved. The lift is added to the term that multiplies nothing at all, so no value of x can make it bigger.", "x² appartiene ad a, e non è a che hai mosso. Il sollevamento si aggiunge al termine che non moltiplica niente, quindi nessun valore di x può renderlo più grande."),
        L("x = 0 is where c is easiest to SEE, not where it acts. c sits in the rule at every x, and at x = 0 the other two terms happen to vanish and leave it alone on screen.", "x = 0 è il punto in cui c si VEDE meglio, non l'unico in cui agisce. c sta nella regola per ogni x, e in x = 0 gli altri due termini si annullano e lo lasciano da solo sullo schermo."),
        L("Steepness is a and b’s business, because they are the terms x can reach. The lift never meets x, so the curve arrives at its new height with exactly the shape it had.", "La pendenza è affare di a e b, perché sono i termini che x può raggiungere. Il sollevamento non incontra mai x, quindi la curva arriva alla nuova altezza con esattamente la forma che aveva."),
      ],
      explanation: (dark) => (<>
        {/* THE (c + 3) LINE IS GONE. It set out to prove that an added
            constant never meets x, and it proved it in symbols to a reader
            who had met a, b and c four screens earlier: two stacked
            expressions, a bracket, and the same + 3 twice. Simone: "lo
            toglierei perche confusionario e non presentato bene". The three
            steps under it say the whole of it in words the reader already
            has, which is why they survive and the algebra does not. */}
        <ExSteps dark={dark} accent={P(dark).sand} steps={[
          L(<>a and b both multiply something that depends on x, so what they add changes as you walk along the curve. That is what bending <em>is</em>.</>, <>a e b moltiplicano entrambi qualcosa che dipende da x, quindi quello che aggiungono cambia mentre percorri la curva. È questo che <em>vuol dire</em> piegarsi.</>),
          L(<>c multiplies nothing. It is the one term x cannot get at, so it lifts every point by the same amount and the shape comes through untouched.</>, <>c non moltiplica niente. È l'unico termine che x non può raggiungere, quindi solleva ogni punto della stessa quantità e la forma ne esce intatta.</>),
          L(<>Being the y-intercept is a <strong>consequence</strong> of that, not the other way round: at x = 0 the other two terms are what vanish, leaving c alone on screen.</>, <>Essere l'intercetta sull'asse y è una <strong>conseguenza</strong> di questo, non il contrario: in x = 0 sono gli altri due termini ad annullarsi, lasciando c da solo sullo schermo.</>),
        ]}/>
      </>),
      takeaway: L("c is the only one of the three that x cannot reach, which is why it moves the curve without bending it. Every rigid vertical shift of any graph is an added constant, and every added constant is a rigid vertical shift.", "c è l'unico dei tre che x non può raggiungere, ed è per questo che sposta la curva senza piegarla. Ogni traslazione verticale rigida di un grafico è una costante aggiunta, e ogni costante aggiunta è una traslazione verticale rigida."),
    },
    summary: L("c lifts the whole curve up or down", "c solleva o abbassa tutta la curva"),
  },
]

// Horizontal coloured drag-bar, laid out as a classic slider bank: one
// full-width coloured track per variable, stacked in a column, all of them
// always live, no target and no lock. Custom pointer-event code, never a
// native <input type="range">, which is banned app-wide.
//
// A short tick plays whenever the dragged value actually changes by a whole
// unit, not on every pixel of movement, or it would be a constant buzz: the
// same `playSound` MCQ uses. The track is a tinted gradient in the variable's
// own colour with a matching coloured border rather than a neutral grey
// channel, so the WHOLE bar reads as "this one's colour", not just the knob.
//
// THERE IS NO BREATHING RING HERE ANY MORE. Until it had been touched, the
// bar drew a pulsing circle around the knob and a drifting chevron on the
// track. Two things were wrong with it. The ring was a fixed 64px box
// centred on the knob's own percentage offset while the knob is 56px at a
// different offset, so towards either end of the track it sat visibly off
// the knob rather than around it. And a bar this size, in the quantity's own
// colour, with the number printed inside the thumb, does not need to be
// advertised: it already looks like something you push.
function VarBar({ label, colorKey, value, min, max, onChange, onDragStart, pal, dark, ariaLabel, valueText }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const col = pal[colorKey]
  const lastTick = useRef(value)

  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX-rect.left)/rect.width))
    return Math.round(min + t*(max-min))
  }
  // ENGAGEMENT WAS POINTER-ONLY, AND THE SLIDE COULD NOT BE FINISHED WITHOUT
  // A MOUSE. onDragStart is what opens this coefficient's question, and it
  // was fired from onPointerDown alone: a reader moving the bar with the
  // arrow keys changed the curve, changed the equation, and never saw the
  // question, so the slide never completed for them. It fires on the first
  // change of any kind now, whichever hand made it.
  const engaged = useRef(false)
  function fire(v) {
    if (!engaged.current) { engaged.current = true; onDragStart?.() }
    if (v !== lastTick.current) { lastTick.current = v; playSound("tick") }
    onChange(v)
  }
  const pct = ((value-min)/(max-min))*100

  return (
    <div style={{ display:"flex", alignItems:"center", gap:"1.1rem" }}>
      <div style={{ width:36, flexShrink:0, textAlign:"center", fontFamily:"'DM Mono',monospace",
        fontSize:"1.4rem", fontWeight:800, color:TXT(col, dark) }}>{label}</div>
      <div ref={trackRef}
      {...sliderKeys({value, min, max, step: 1, onChange: fire, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})}
        onPointerDown={e=>{
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragging(true)
          fire(valAt(e.clientX))
        }}
        onPointerMove={e=>{ if(dragging) fire(valAt(e.clientX)) }}
        onPointerUp={()=>setDragging(false)}
        style={{ position:"relative", flex:1, height:56, borderRadius:28,
          background: dark ? `linear-gradient(90deg, ${col}38, ${col}1c)` : `linear-gradient(90deg, ${col}2c, ${col}14)`,
          border:`2px solid ${col}80`,
          boxShadow:"inset 0 3px 10px rgba(0,0,0,0.22)", touchAction:"none",
          cursor:dragging?"grabbing":"grab" }}>
        <div style={{ position:"absolute", left:"50%", top:8, bottom:8, width:2.5,
          background:`${col}55`, transform:"translateX(-50%)", borderRadius:2 }}/>
        <motion.div animate={{ left:`calc(${pct}% - 28px)` }}
          transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
          style={{ position:"absolute", top:4, bottom:4, width:56, borderRadius:24,
            background:col, boxShadow:`0 4px 14px ${col}88`,
            display:"flex", alignItems:"center", justifyContent:"center", border:"2px solid #fff" }}>
          <span style={{ color:"#fff", fontFamily:"'DM Mono',monospace", fontWeight:800, fontSize:"1.2rem" }}>
            {/* A slider that can go below zero prints its own value, and a raw
                number arrives with a hyphen where the rest of the figure
                carries a real minus. */}
            {neg(value)}
          </span>
        </motion.div>
      </div>
    </div>
  )
}

// Slide zero of Learn: a topic-level welcome, what a parabola even is, why it
// is worth an hour, what the reader is about to build, all of it BEFORE the
// first playground. The first thing Coach Pi says on entering a module must
// never be an instruction about UI mechanics the reader has not seen yet, so
// the bars are left to QuadS1's own SlideIntro, which names them in plain
// language once the reader is actually looking at them.
//
// Built as a sequence of small cards rather than paragraphs: three one-word
// icon cards of examples, the equation alone in its own large highlighted
// card because it is the one thing here worth reading twice, then three short
// "what you’ll build" cards. Nothing on this slide is a paragraph.
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// THE FIRST FRAME OF THIS CURVE WAS `d="undefined"`. The path below carries
// only `animate={{ d }}`, and framer has nothing to animate from on the very
// first render, so it writes the attribute as the string "undefined" for one
// frame: the browser refuses it and logs
//   <path> attribute d: Expected moveto path command ('M' or 'm')
// on the console, on the first slide of the first chapter, every time anybody
// opens it. Nothing is visibly broken, which is why it survived. The shape is
// built here instead, so the element can be given a real `d` to start from and
// the same string to animate to.
function quadBendPath(bend) {
  const sx = x => 14 + (x + 3.2) / 6.4 * 212
  const sy = y => 80 - (y + 1.5) / 5.1 * 68
  const a = bend ? 1 : 0, pts = []
  for (let i = 0; i <= 60; i++) {
    const x = -3.2 + i / 60 * 6.4, y = a * 0.22 * x * x + 0.35 * x
    pts.push(`${i === 0 ? "M" : "L"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
  }
  return pts.join(" ")
}

// ── The throw, built one tick at a time ──────────────────────────────────────
// SIMONE, ON THE PAGE THIS REPLACES: "non mi puoi presentare una pagina di
// solo testo per introdurre l'argomento, è noiosissimo e la cosa peggiore
// che puoi fare." He is right, and it was five paragraphs deep. The
// paragraphs were explaining, in words, something that is far better
// watched: that a steady sideways step and a fall that keeps growing leave
// the path no choice but to bend.
// So the argument is a figure the reader advances themselves. Each tick
// moves the keys one fixed step across and drops them further than the tick
// before, and the two strips underneath record what just happened: the
// across steps are all the same, the drops run 1, 3, 5, 7. Nothing is
// asserted that is not on the screen by the time it is said.
// ── The opening figure: the keys, thrown ──────────────────────────────────
// WHAT WAS HERE: ThrowTicks, a static diagram of four ticks with +1 across
// the top and 1, 3, 5, 7 down the side, and a "throw it again" button that
// re-ran the tick counter. Simone: "l'idea e carina, ma piuttosto che
// presentare un grafico cosi che e noioso da premere e con i dati che non
// sono chiarissimi, sarebbe meglio e piu bello se invece mettessi in scena
// un'animazione in cui c'e qualcuno che lancia un oggetto e questo segue il
// moto parabolico, e fai vedere che l'oggetto con il suo moto disegna
// proprio una parabola, cosi e piu immediato e carino."
//
// So the figure throws. The keys leave a hand, draw their own path as they
// fly, carry their two readings the whole way, and land on the ground at a
// whole number. Those two readings are x and y without the words being
// needed yet, and the landing is y = 0, which is the question the rest of
// the chapter answers.
//
// THEY ARE KEYS EVERYWHERE NOW, and they were keys in one place and a stone
// in six. The slide opens "throw your keys to somebody" and then told the
// reader about a stone nobody had handed them: in the figure's own
// description, in the sentence that introduces a, b and c, and in the line
// that says when those three were settled. The keys are also the ones the
// numbers fit, because the landing is at five metres, which is a throw to
// somebody across a room and not a stone across a field.
function ParabolaThrow({ dark }) {
  const pal = P(dark)
  // Raw viewBox numbers shrink with the figure, so these labels fell under the
  // readability floor on a 320px phone. figPx asks for a size ON SCREEN and holds
  // it below the reference width, leaving 390 and wider exactly as they were.
  const ref = useRef(null), k = useFigK(ref)
  const [phase, setPhase] = useState("ready")   // ready | flying | landed
  const [tx, setTx] = useState(0)               // how far along the throw, in world x
  const rafRef = useRef(0)
  const startRef = useRef(0)

  // THE NUMBERS ARE CHOSEN SO THE READER CAN CHECK THEM BY EYE. The path is
  // y = −½(x+1)(x−5): it leaves the hand at 2.5, tops out at 4.5 above x = 2,
  // and meets the ground at exactly x = 5. Nothing here is a decimal nobody
  // can hold, and the landing is a whole number because the landing is the
  // question the whole chapter is about.
  const yOf = x => -0.5 * (x + 1) * (x - 5)
  const XEND = 5

  const W = 330, H = 218
  const LEFT = 34, RIGHT = 16, GROUND = H - 36, TOP = 20
  const XMAX = 5.9, YMAX = 5.3
  const px = x => LEFT + (x / XMAX) * (W - LEFT - RIGHT)
  const py = y => GROUND - (y / YMAX) * (GROUND - TOP)

  function throwIt() {
    cancelAnimationFrame(rafRef.current)
    setPhase("flying"); setTx(0)
    startRef.current = 0
    const DUR = 2100
    const step = (ts) => {
      if (!startRef.current) startRef.current = ts
      const k = Math.min(1, (ts - startRef.current) / DUR)
      setTx(k * XEND)
      if (k < 1) rafRef.current = requestAnimationFrame(step)
      else { setPhase("landed"); playSound("root") }
    }
    rafRef.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  const cx = px(tx), cy = py(yOf(tx))
  const trail = []
  for (let x = 0; x <= tx + 0.001; x += 0.06) trail.push(`${px(x).toFixed(1)},${py(yOf(x)).toFixed(1)}`)
  const xTxt = tx.toFixed(1), yTxt = Math.max(0, yOf(tx)).toFixed(1)

  return (
    <div style={{ marginBottom: "1.2rem" }}>
      <div style={{
        borderRadius: 18, overflow: "hidden", border: `2px solid ${pal.warm}`,
        boxShadow: dark ? `0 10px 34px ${pal.warm}22` : `0 8px 26px ${pal.warm}1c`,
      }}>
        <svg ref={ref} role="img" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}
          aria-label={
            phase === "ready"
              ? L("A hand at the left of a field, holding a set of keys, with the ground running along the bottom of the picture.", "Una mano a sinistra di un campo, con in mano un mazzo di chiavi, e il terreno che corre lungo il fondo del disegno.")
              : phase === "flying"
              ? L(`The keys in mid-throw, ${xTxt} metres along and ${yTxt} metres up, with the path they have flown drawn behind them as a curve.`, `Le chiavi a metà lancio, ${xTxt} metri avanti e ${yTxt} metri in alto, con il percorso fatto disegnato dietro di loro come una curva.`)
              : L("The keys have landed on the ground five metres from the hand, and the whole path behind them is one curve that rises and comes back down.", "Le chiavi sono cadute a cinque metri dalla mano, e tutto il percorso dietro di loro è una sola curva che sale e ridiscende.")
          }>
          <defs>
            <linearGradient id="kq-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={dark ? "#1d2a2f" : "#eaf2f4"}/>
              <stop offset="100%" stopColor={dark ? "#161310" : "#fdf8ef"}/>
            </linearGradient>
            <radialGradient id="kq-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={pal.warm} stopOpacity="0.55"/>
              <stop offset="100%" stopColor={pal.warm} stopOpacity="0"/>
            </radialGradient>
          </defs>

          <rect x="0" y="0" width={W} height={H} fill="url(#kq-sky)"/>

          {/* the ground, and the axis the question is about */}
          <rect x="0" y={GROUND} width={W} height={H - GROUND} fill={dark ? "#241f18" : "#efe6d6"}/>
          <line x1="0" y1={GROUND} x2={W} y2={GROUND} stroke={TXT(pal.sage, dark)} strokeWidth={2.4}/>
          {/* Left-anchored, because the landing marker takes the right-hand
              end of this same baseline and two labels on one line collide. */}
          <text x={8} y={GROUND + 17} textAnchor="start" fontFamily="DM Mono" fontSize={figPx(12.6, k, 13)}
            fontWeight={800} fill={TXT(pal.sage, dark)}>{L("ground · y = 0", "terreno · y = 0")}</text>

          {/* THE THROWER. A silhouette, because the picture is about the
              flight: a head, a body down to the ground, and one arm thrown
              up to the point the keys leave from, which is where the
              curve starts. The first version was a dot on a stick and read
              as a fence post. */}
          <g opacity={0.95} fill={dark ? "#4a4038" : "#6b5a46"} stroke={dark ? "#4a4038" : "#6b5a46"}>
            <circle cx={px(0) - 16} cy={GROUND - 52} r={7.5} stroke="none"/>
            <path d={`M ${px(0) - 16} ${GROUND - 44} L ${px(0) - 16} ${GROUND - 20}`}
              strokeWidth={6} strokeLinecap="round"/>
            <path d={`M ${px(0) - 16} ${GROUND - 20} L ${px(0) - 23} ${GROUND}`}
              strokeWidth={5} strokeLinecap="round"/>
            <path d={`M ${px(0) - 16} ${GROUND - 20} L ${px(0) - 8} ${GROUND}`}
              strokeWidth={5} strokeLinecap="round"/>
            {/* the throwing arm, reaching the release point */}
            <path d={`M ${px(0) - 15} ${GROUND - 40} Q ${px(0) - 12} ${py(2.5) - 6} ${px(0) - 2} ${py(2.5)}`}
              strokeWidth={5} strokeLinecap="round" fill="none"/>
          </g>

          {/* the flight so far */}
          {trail.length > 1 && (
            <polyline points={trail.join(" ")} fill="none" stroke={pal.warm}
              strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" opacity={0.95}/>
          )}

          {/* where it is right now: the two readings that fix a point */}
          {phase === "flying" && (
            <>
              <line x1={cx} y1={cy} x2={cx} y2={GROUND} stroke={TXT(pal.sage, dark)}
                strokeWidth={1.5} strokeDasharray="4,4" opacity={0.85}/>
              <line x1={LEFT} y1={cy} x2={cx} y2={cy} stroke={TXT(pal.sage, dark)}
                strokeWidth={1.5} strokeDasharray="4,4" opacity={0.6}/>
              <circle cx={cx} cy={cy} r={16} fill="url(#kq-glow)"/>
              <circle cx={cx} cy={cy} r={7} fill={pal.warm} stroke={dark ? "#171310" : "#fff"} strokeWidth={2}/>
              <g>
                <rect x={Math.min(cx + 10, W - 86)} y={cy - 30} width={76} height={24} rx={7}
                  fill={dark ? "#171310" : "#ffffff"} opacity={0.92}
                  stroke={`${pal.warm}66`} strokeWidth={1}/>
                <text x={Math.min(cx + 10, W - 86) + 38} y={cy - 13} textAnchor="middle"
                  fontFamily="DM Mono" fontSize={12.6} fontWeight={800} fill={TXT(pal.warmT, dark)}>
                  {xTxt} , {yTxt}
                </text>
              </g>
            </>
          )}

          {/* the landing */}
          {phase === "landed" && (
            <g>
              <circle cx={px(XEND)} cy={GROUND} r={9} fill={pal.sand} opacity={0.35}/>
              <circle cx={px(XEND)} cy={GROUND} r={4.5} fill={TXT(pal.sandT, dark)}/>
              <text x={px(XEND) + 11} y={GROUND + 17} textAnchor="start" fontFamily="DM Mono"
                fontSize={figPx(12.6, k, 13)} fontWeight={800} fill={TXT(pal.sandT, dark)}>x = 5</text>
            </g>
          )}
        </svg>
      </div>

      <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} onClick={throwIt}
        style={{
          width: "100%", marginTop: "0.7rem", padding: "0.85rem",
          background: phase === "ready" ? pal.warmF : "transparent",
          color: phase === "ready" ? "#fff" : TXT(pal.warmT, dark),
          border: phase === "ready" ? "none" : `2px solid ${pal.warm}`,
          borderRadius: 12, fontFamily: "'DM Mono',monospace", fontSize: "1.03rem",
          fontWeight: 800, letterSpacing: "0.04em", cursor: "pointer",
          boxShadow: phase === "ready" ? `0 6px 20px ${pal.warm}44` : "none",
        }}>
        {phase === "ready" ? L("THROW IT ↗", "LANCIALE ↗") : phase === "flying" ? L("WATCHING…", "GUARDA…") : L("THROW IT AGAIN ↻", "LANCIALE ANCORA ↻")}
      </motion.button>
    </div>
  )
}

// WHERE IT LANDS, DRAWN.
//
// Taking the falling-stone question off this slide, which Simone asked for
// by name, also took away the only thing to do between the throw at the top
// and the Continue at the bottom: the reading run went back to 2666px of a
// 3354px slide, which is three screens with nothing to meet. The repair is
// not another question. The slide says in words that landing means the
// height is nothing at all, and that is a picture it was describing without
// drawing: the arc, the ground, and the two places the two meet.
//
// No numbers inside the figure, by the rule this project set on the (a+b)²
// square: the moment there are figures in it the reader starts checking
// arithmetic instead of seeing that the curve meets the line twice.
function LandingShot({ dark }) {
  const pal = P(dark)
  // Raw viewBox numbers shrink with the figure, so these labels fell under the
  // readability floor on a 320px phone. figPx asks for a size ON SCREEN and holds
  // it below the reference width, leaving 390 and wider exactly as they were.
  const ref = useRef(null), k = useFigK(ref)
  // H grew by one text row: the centre caption used to share a line with the
  // two dot labels and the three of them overlapped at the ends. The sizes
  // then went up together, because allslides reported all of this figure's
  // type under the 11.5px floor once it was scaled into its card.
  const W = 330, H = 176
  const GY = 118               // the ground
  const x0 = 42, x1 = 288      // where the arc meets it
  const ink2 = pal.ink2
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{width:"100%",display:"block"}}
      role="img"
      aria-label={L("A thrown set of keys rising and falling, meeting the ground in two places: where they were thrown and where they land.", "Un mazzo di chiavi lanciato che sale e scende, e incontra il terreno in due punti: dove è stato lanciato e dove ricade.")}>
      {/* the ground, which is every point whose height is nothing */}
      <line x1={14} y1={GY} x2={W-14} y2={GY} stroke={ink2} strokeWidth={1.6} opacity={0.55}/>
      <path d={`M${x0},${GY} Q165,-62 ${x1},${GY}`} fill="none"
        stroke={FILL(pal.warm)} strokeWidth={3} strokeLinecap="round"/>
      {[x0, x1].map((cx,i)=>(
        <circle key={i} cx={cx} cy={GY} r={6.5} fill={FILL(pal.sand)} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
      ))}
      {/* THE TWO END LABELS ARE ANCHORED TO THE EDGES, not centred on their
          dots. Centred on x0 = 42 and x1 = 288 they were already touching the
          sides at 390, and once the type held its size on a narrow phone they
          went outside the box. An edge anchor holds at any width. */}
      <text x={4} y={GY+24} textAnchor="start" fontFamily="'DM Mono',monospace"
        fontSize={figPx(13.6, k, 15)} fontWeight={700} fill={TXT(pal.sandT, dark)}>{L("you throw", "lanci")}</text>
      <text x={W-4} y={GY+24} textAnchor="end" fontFamily="'DM Mono',monospace"
        fontSize={figPx(13.6, k, 15)} fontWeight={700} fill={TXT(pal.sandT, dark)}>{L("it lands", "ricade")}</text>
      {/* Under the line, centred between the two dot labels. Set above the
          ground it ran straight into the falling branch of the arc. */}
      <text x={165} y={GY+48} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={figPx(13.6, k, 15)} fill={ink2}>{L("height = 0 all along here", "altezza = 0 lungo tutto questo tratto")}</text>
    </svg>
  )
}

function QuadS0({next, dark}) {
  const pal = P(dark)
  const tally = useSlideTallies()
  // THE CALL ON WHERE THE SQUARE COMES FROM. See the comment at the block
  // itself: it is both the answer to the one question this slide leaves
  // hanging and the only anchor in a 2652px stretch of reading.
  // THE FIRST SLIDE OF THE FIRST CHAPTER ASKED FOR NOTHING.
  // It opened with "nothing here gets explained at you, every idea asks you
  // for a move of your own" and then offered one button, which said "let's
  // start". A hundred and ten words of reading, a table of contents for the
  // nine pages ahead, and a promise broken in the same breath that made it.
  // This is the page most people open first in the whole site.
  //
  // So the claim the slide is already making, that without the x squared
  // there is nothing left to bend the curve, is now the reader's to test.
  // One press takes the term away and the parabola straightens into a line
  // in front of them. One press puts it back. That is the answer to the
  // question in the headline, found rather than read, and it is not slide
  // two's dials: those are three handles for reading a, b and c off a
  // written equation, and this is one term, present or absent.
  const [bend, setBend] = useState(true)
  // THE THREE EMOJI CHIPS ARE GONE, and with them the line that said three
  // unrelated things draw the same curve. A chip reading "⚾ A thrown ball"
  // is a label, not an example: it names something the reader already knows
  // and explains nothing about why it is here. Simone, on exactly this kind
  // of opening: "ti soffermi più sulla quantità che qualità ... non
  // spiegare come un libro di testo, ma parlare nel linguaggio più comodo,
  // chiaro e facile possibile". So the three chips are one example, told
  // properly, with the reason the curve has no choice but to bend, in words
  // that need nothing taught first. The chapter's first page is the one
  // most people open first in the whole site, and it now explains something
  // instead of listing three things.
  return <>
    {/* Rule 7: the coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        // A CLAIM ABOUT THE CHAPTER'S MANNER, on a page whose job is to
        // introduce the subject and which does hand the reader quite a lot.
        // The line belongs to the slide now.
        // SIMONE: "questo messaggio del coach si capisce poco, non e chiaro
        // ne coinvolgente." A first line has one job, which is to make the
        // reader want to press the thing below it.
        text:L("Everything anybody has ever thrown drew the same shape on the way down. Throw one and watch it happen.", "Tutto quello che qualcuno abbia mai lanciato ha disegnato la stessa forma nella sua corsa. Lancia qualcosa e guardalo succedere.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={L("First, the shape", "Prima, la forma")} eyebrowColor={pal.warm}>
        {L("What even is a parabola?", "Ma che cos'è una parabola?")}
      </SectionTitle>
    </motion.div>

    {/* FIVE PARAGRAPHS USED TO STAND HERE, explaining in words that a
        steady sideways step plus a growing fall must produce a bend.
        Simone: "non mi puoi presentare una pagina di solo testo per
        introdurre l'argomento, è noiosissimo e la cosa peggiore che puoi
        fare." The argument has not been dropped, it has been handed over:
        the reader ticks the throw forward and watches the across steps stay
        equal while the drops run 1, 3, 5, 7. Two lines of setting before
        it, one line of consequence after it, and the rest happens on the
        screen. */}
    {/* "WATCH WHY" WAS A STAGE DIRECTION, and the line it ended did not say
        what the reader was looking at. Simone's move, in his own words:
        start from something they already know, and then tell them that the
        thing they already know IS the thing, they had just never seen it
        this way. So the curve gets its name here, on the first line of the
        first chapter, before anything is asked of anybody. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
      lineHeight:1.7,marginBottom:"0.9rem"}}>
      {L(<>Throw your keys to somebody. You do not aim along a curve, you just throw, and the keys
      draw one anyway. That curve has a name: a <b style={{color:pal.warmT}}>parabola</b>.</>,
      <>Lancia le chiavi a qualcuno. Non miri lungo una curva, lanci e basta, e le chiavi
      ne disegnano una lo stesso. Quella curva ha un nome: <b style={{color:pal.warmT}}>parabola</b>.</>)}
    </div>

    <ParabolaThrow dark={dark}/>

    {/* WHAT STOOD HERE: five blocks walking from "two things happened at
        once" through a card on what x and y are, a second card with a
        straight line against a bend, and a third that set a to 0. Simone:
        "qui la fai molto complicata cercando di associarci x e y ... fai
        capire proprio che sapendo identificare le componenti della
        parabola, tu puoi calcolare il punto in cui cade, che poi nel nostro
        sistema lo facciamo coincidere con l'altezza dell'asse delle x,
        quindi con y=0". So the two readings come straight off the throw the
        reader has just watched, and the slide goes from them to the one
        question the chapter is about, in four short steps instead of
        eleven paragraphs. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
      lineHeight:1.75,marginBottom:"1rem"}}>
      {L(<>Two numbers followed the keys the whole way: how far along they had got, and how high they
      were. <b style={{color:pal.sandT,fontWeight:800}}>Nothing else was ever needed to say where it was.</b></>,
      <>Due numeri hanno seguito le chiavi per tutto il tragitto: quanto erano andate avanti, e quanto
      erano in alto. <b style={{color:pal.sandT,fontWeight:800}}>Per dire dov'erano non è mai servito nient'altro.</b></>)}
    </div>

    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.05rem 1.15rem",
      marginBottom:"1.1rem",border:`2px solid ${pal.sage}`,
      background:dark?`${pal.sage}12`:`${pal.sage}09`}}>
      <div style={{display:"grid",gap:"0.55rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(210px,100%),1fr))"}}>
        <div style={{borderRadius:12,padding:"0.8rem 0.9rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}0b`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:TXT(pal.warmT, dark),lineHeight:1}}>x</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>
            {L(<>how far along, and <b>you</b> pick it. Point anywhere down the field.</>,
            <>quanto avanti, e lo scegli <b>tu</b>. Indica un punto qualsiasi del campo.</>)}
          </div>
        </div>
        <div style={{borderRadius:12,padding:"0.8rem 0.9rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0b`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:TXT(pal.sageT, dark),lineHeight:1}}>y</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>
            {L(<>how high the keys are <b>there</b>. The curve answers it, you never choose it.</>,
            <>quanto sono in alto le chiavi <b>lì</b>. Lo dice la curva, tu non lo scegli mai.</>)}
          </div>
        </div>
      </div>
      <div style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.75}}>
        {L(<>Move your x and the y moves with it, and <b style={{color:pal.sandT,fontWeight:800}}>the curve is the record of that: one height waiting at every distance</b>.</>,
        <>Muovi la tua x e la y si muove con lei, e <b style={{color:pal.sandT,fontWeight:800}}>la curva è il registro di questo: un'altezza che aspetta a ogni distanza</b>.</>)}
      </div>
    </div>

    <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
      fontSize:"clamp(1.6rem,7vw,2.1rem)",fontWeight:800,color:pal.ink,
      lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.8rem"}}>
      {L("So: where does it land?", "Allora: dove cade?")}
    </div>

    <div style={{borderRadius:16,padding:"0.9rem 0.7rem 0.6rem",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(255,255,255,0.03)":"#fff"}}>
      <LandingShot dark={dark}/>
    </div>

    {/* LANDING, PUT IN FRONT OF THE EYE INSTEAD OF SAID. The sentence here
        was prose doing a job that is three steps long: it lands, so it is on
        the ground, so its height is nothing, so y is 0. Three cells and two
        equals signs are the same three steps, read in one glance, and the
        line underneath is then the question itself rather than a run-up to
        it. The colours are the ones the reader already has: y is the sage
        one, the value it has to reach is the sand one. */}
    <div style={{display:"grid",gap:"0.4rem",marginBottom:"0.8rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(min(160px,100%),1fr))"}}>
      {[[L("it lands", "ricade"), pal.bdr, pal.ink, "'Fraunces',serif", "1.22rem"],
        [L("its height is nothing at all", "la sua altezza è proprio zero"), pal.sage, TXT(pal.sageT, dark), "'Fraunces',serif", "1.22rem"],
        ["y = 0", pal.sand, TXT(pal.sandT, dark), "'DM Mono',monospace", "1.7rem"]
      ].map(([label, col, fg, font, size], i)=>(
        <div key={i} style={{borderRadius:12,padding:"0.8rem 0.7rem",textAlign:"center",
          border:`2px solid ${col}`,
          background:i===0 ? "transparent" : (dark?`${col}14`:`${col}0b`),
          display:"flex",alignItems:"center",justifyContent:"center",
          fontFamily:font,fontSize:size,fontWeight:i===2?800:700,
          color:fg,lineHeight:1.4}}>
          {label}
        </div>
      ))}
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
      lineHeight:1.75,marginBottom:"1rem"}}>
      {L(<>So the question is exactly this: at which{" "}
      <b style={{color:pal.warmT}}>x</b> does <b style={{color:pal.sageT}}>y</b> come out as{" "}
      <b style={{color:TXT(pal.sandT, dark)}}>0</b>?</>,
      <>Quindi la domanda è esattamente questa: per quale{" "}
      <b style={{color:pal.warmT}}>x</b> la <b style={{color:pal.sageT}}>y</b> viene{" "}
      <b style={{color:TXT(pal.sandT, dark)}}>0</b>?</>)}
    </div>

    <div style={{textAlign:"center",borderRadius:16,padding:"1.1rem 0.8rem",
      marginBottom:"1rem",border:`2px solid ${pal.sand}`,
      background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
      <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.7rem,8vw,2.4rem)",fontWeight:800,color:pal.ink,lineHeight:1.2}}>
        a<span style={{fontSize:"0.72em"}}>x²</span> + bx + c = 0
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
        marginTop:"0.4rem",lineHeight:1.6}}>
        {L("the rule for the height, set against the ground", "la regola dell'altezza, messa a confronto con il terreno")}
      </div>
    </div>

    {/* THREE LETTERS ARRIVED WITHOUT BEING INTRODUCED, and the slide's answer
        to that was to name the phrase. "An expression with an x² in it, set
        equal to zero, is called a quadratic equation" is true, and it answers
        a question nobody was asking. The question in the reader's head, at
        this exact moment, having followed the keys and two numbers and then
        been shown ax² + bx + c = 0, is: where did a, b and c come from, and
        why are they letters if they are not what I am looking for?

        Simone: "dopo l'equazione gli puoi dire, ti starai chiedendo cosa
        sono queste tre lettere insieme ad x, ecco, sono dei parametri,
        identificano una parabola in particolare rispetto ad un'altra,
        andiamo a vedere cosa fa ciascuno dei tre".

        That is the one genuinely load-bearing distinction on the page and
        school almost never says it out loud: x is the unknown, a, b and c
        are given. The naming keeps its clause, demoted, because it is worth
        one clause and not a paragraph. The two cards deliberately rhyme with
        the x and y pair above them, so the reader reads the same shape
        twice and sees that this is a second kind of pairing. What each of
        the three DOES is withheld: that is the next page, and it is a page
        the reader now has a reason to open. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
      lineHeight:1.75,marginBottom:"0.9rem"}}>
      {/* Two sentences clearing their throat before the thing they are
          about to point at. One points at it. */}
      {L(<>You were following your keys and two numbers, and suddenly there are{" "}
      <b style={{color:pal.sandT,fontWeight:800}}>three more letters</b> sitting in front of
      them, introduced by nobody.</>,
      <>Stavi seguendo le tue chiavi e due numeri, e all'improvviso ci sono{" "}
      <b style={{color:pal.sandT,fontWeight:800}}>altre tre lettere</b> davanti a
      loro, che nessuno ha presentato.</>)}
    </div>

    <div style={{display:"grid",gap:"0.55rem",marginBottom:"0.9rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(min(210px,100%),1fr))"}}>
      <div style={{borderRadius:12,padding:"0.8rem 0.9rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}0b`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:TXT(pal.warmT, dark),lineHeight:1}}>x</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>
          {L(<>the one you are <b>hunting</b>. It has a value, you do not know it yet, and the whole
          chapter is about getting it.</>,
          <>quella a cui <b>dai la caccia</b>. Ha un valore, non lo conosci ancora, e tutto il
          capitolo serve a trovarlo.</>)}
        </div>
      </div>
      <div style={{borderRadius:12,padding:"0.8rem 0.9rem",
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:TXT(pal.sandT, dark),lineHeight:1}}>a, b, c</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>
          {L(<>the three you are <b>handed</b>. Nobody is asking you to find them. They were settled
          the moment the keys left your hand.</>,
          <>le tre che ti vengono <b>date</b>. Nessuno ti chiede di trovarle. Sono state decise
          nel momento in cui le chiavi hanno lasciato la tua mano.</>)}
        </div>
      </div>
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
      lineHeight:1.75,marginBottom:"1rem"}}>
      {/* "They are what says which parabola this is" does not agree with
          itself: three numbers are a they, and "what says" is a singular
          that the sentence then hands a plural. They say it. */}
      {L(<>So what are they for? They say <i>which</i> parabola this is.{" "}
      <b style={{color:pal.sandT,fontWeight:800}}>Every parabola that has ever been drawn is
      three numbers in a particular order</b>, and changing one of them hands you a different
      throw.</>, <>E allora a cosa servono? Dicono <i>quale</i> parabola è questa.{" "}
      <b style={{color:pal.sandT,fontWeight:800}}>Ogni parabola mai disegnata è
      tre numeri in un ordine preciso</b>, e cambiarne uno ti dà un lancio
      diverso.</>)}{" "}
      {/* "Keep all three and you have this throw, this curve, every time"
          was the sentence before it, turned round: change one and the
          throw changes, keep them and it does not. */}
      <span style={{color:pal.ink2}}>{L(<>An expression with an x² in it, set against zero like
      this, is called a <b style={{color:pal.warmT}}>quadratic equation</b>, and that is the
      whole of what the term has ever meant.</>, <>Un'espressione con dentro x², messa uguale a zero
      così, si chiama <b style={{color:pal.warmT}}>equazione di secondo grado</b>, ed è tutto
      quello che il termine abbia mai voluto dire.</>)}</span>
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.78,marginBottom:"1.1rem"}}>
      {L("Which leaves you holding three dials with no labels on them. Go and turn them.", "Il che ti lascia in mano tre manopole senza etichette. Vai a girarle.")}
    </div>

    <Next dark={dark} onClick={next} label={L("What each of the three does →", "Cosa fa ciascuna delle tre →")}/>
  </>
}

// The question about a bar has to arrive while the reader can still see what
// their hand just did, not after an explore-then-quiz-me gap by which point
// they have forgotten it. So the state is per-variable: each bar has its own
// `touched` flag, set the instant it is first dragged, and its own `answered`
// flag, and the moment a bar moves ITS question appears right underneath it
// while the other two stay exactly as they were. No manual trigger, no
// waiting until later, no locking. Every bar stays fully draggable
// throughout, and the three questions can be tackled in any order, together
// or one at a time, the same as the bars themselves.
function QuadS1({next, dark}) {
  const pal = P(dark)
  const [a, setA] = useState(quadVars()[0].start)
  const [b, setB] = useState(quadVars()[1].start)
  const [c, setC] = useState(quadVars()[2].start)
  const vals = { a, b, c }
  const setters = { a: setA, b: setB, c: setC }
  const [touched, setTouched] = useState({ a:false, b:false, c:false })
  // Which bars Pi has already remarked on, written synchronously so a single
  // drag cannot produce the same line twice. See touch() below.
  const spokeRef = useRef({ a:false, b:false, c:false })
  const [answered, setAnswered] = useState({ a:false, b:false, c:false })
  // Three full explanation+question cards stacked up push the graph itself
  // out of view while the other bars are still being dragged. Nothing here is
  // EVER auto-collapsed or auto-removed on a timer, though: the fold is a
  // manual "tuck it away" the reader clicks only once THEY are done reading,
  // which folds that one card down into a small coloured pill. The pill stays
  // clickable to pop it back open, so nothing is destroyed, only put away.
  // Starts all false, so everything opens full and stays put until the reader
  // themselves decides they are finished with it.
  const [collapsed, setCollapsed] = useState({ a:false, b:false, c:false })
  // One shared anti-repeat memory for all three a/b/c MCQs on this slide (see
  // MCQ's own note on the shared ref pair), so answering "b" then "c" never
  // lands on the identical reaction line twice in a row.
  const sharedCorrectMsgRef = useRef(-1)
  const sharedWrongMsgRef = useRef(-1)

  const someTouched = touched.a || touched.b || touched.c
  const allAnswered = answered.a && answered.b && answered.c

  const W=300, H=170, ox=W/2, oy=H*0.62, sc=23

  function pts(av, bv, cv) {
    const p=[]
    for(let x=-5;x<=5;x+=0.1){
      const y=av*x*x+bv*x+cv, px=ox+x*sc, py=oy-y*sc*0.38
      if(px>-4&&px<W+4&&py>-4&&py<H+4) p.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }
    return p.join(" ")
  }

  const vx = a!==0 ? -b/(2*a) : 0
  const vy = a*vx*vx + b*vx + c
  const vpx = ox+vx*sc, vpy = oy-vy*sc*0.38
  const col = a<0?"#A32D2D":pal.warm

  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 3,
    enabled: someTouched && !allAnswered,
  })

  function touch(key) {
    // The speech happens OUTSIDE the updater on purpose. An updater has to be
    // a pure function of the previous state, React is free to call it twice
    // for one update and does exactly that in StrictMode, so a coachSay in
    // there would say the same line twice over.
    // A ref, not the `touched` state: touch() fires on pointerdown and again
    // on every pointermove of the same drag, and all of those read the same
    // render's `touched`, which is still false until React commits. Measured:
    // the line was spoken twice on one grab. The ref is written synchronously,
    // so the second call in the same gesture already sees it.
    if (spokeRef.current[key]) { setTouched(t => t[key] ? t : { ...t, [key]: true }); return }
    spokeRef.current[key] = true
    setTouched(t => t[key] ? t : { ...t, [key]: true })
    // First grab of this bar only. Each line says what to WATCH, not what is
    // about to happen, because the bar shows that by itself.
    coachSay(key === "a" ? "exploring" : "idle",
      key === "a" ? L("a is the only one of the three that can turn the whole thing upside down. Push it through zero and watch.", "a è l'unico dei tre che può capovolgere tutto. Spingilo oltre lo zero e guarda.")
      // One thing to watch, not three. The explanation of WHY the lowest
      // point also drops belongs to the reader who notices it, and it is in
      // the wrong-answer note for exactly that reader.
      : key === "b" ? L("Watch the lowest point, not the curve. b drags it sideways, and it does not stay level while it goes.", "Guarda il punto più basso, non la curva. b lo trascina di lato, e mentre va non resta alla stessa altezza.")
      : L("c is the only term with no x in it, so it adds the same amount at every x. The whole curve lifts and nothing bends.", "c è l'unico termine senza x, quindi aggiunge la stessa quantità per ogni x. Tutta la curva si solleva e niente si piega."))
  }

  function markAnswered(key) {
    pi.clearWrong()
    setAnswered(prev => ({ ...prev, [key]: true }))
  }

  function toggleCollapse(key) {
    setCollapsed(prev => ({ ...prev, [key]: !prev[key] }))
  }

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* FIVE OF THE NINE SLIDES IN THIS CHAPTER HAD NO COACH INTRODUCTION.
        Every other chapter in the app opens every slide with one, so a
        reader coming through Quadratics met Pi on slide 1, then silence on
        2, then Pi again on 3, and the voice reads as broken rather than as
        absent by design. The line points at the move and stops there: what
        the slide settles is the slide's job, not the greeting's. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:L("Three sliders, one letter each. Move one and decide what it does before you touch the next.", "Tre cursori, una lettera ciascuno. Muovine uno e decidi cosa fa prima di toccare il prossimo.") },
    ]}/>

    {/* THE THREAD. Simone: "sembra che ogni slide di un modulo sia
        sconnessa dall'altra e questo è un errore gravissimo ... devono
        essere tutte connesse, magari una slide di prima può essere utile
        per spiegare meglio un argomento successivo." A chapter is one
        argument, not nine topics that happen to share a folder. Every slide
        from here on opens by picking up what the last one left in the
        reader's hands, and leaves by saying what it still owes them. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={L("Anatomy of a Parabola", "Anatomia di una parabola")} eyebrowColor={pal.warm}>
        {allAnswered ? L("You have now felt what all three of them actually do.", "Adesso hai sentito cosa fanno davvero tutti e tre.") : someTouched ? L("Each of the three owns a different part of the shape.", "Ognuno dei tre controlla una parte diversa della forma.") : L("Three numbers, and they decide the whole curve.", "Tre numeri, e decidono tutta la curva.")}
      </SectionTitle>
      {/* "EVERY PARABOLA IS THREE NUMBERS, AND NOTHING ELSE" WAS WRONG, and
          Simone said so plainly: "e sbagliato e riduttivo definire una
          parabola come tre numeri e niente piu, non e nemmeno corretto
          matematicamente ... sono tre valori teoricamente, e poi in mezzo a
          loro ci sono le due variabili x e y, altrimenti non sarebbe una
          parabola". The sentence now says what is actually true: the x and
          the y are the parabola, and the three numbers are what the rule
          does to them. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>The curve is still x and y, the pair that followed the keys. What changes from one
        parabola to the next is the rule in between, and that rule carries{" "}
        <b style={{color:pal.warmT}}>three numbers</b>. Take hold of one and break it.</>,
        <>La curva è sempre x e y, la coppia che ha seguito le chiavi. Quello che cambia da una
        parabola all'altra è la regola in mezzo, e quella regola porta{" "}
        <b style={{color:pal.warmT}}>tre numeri</b>. Prendine uno e rompila.</>)}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      className="kaus-cardx" style={{background:dark
          ? `linear-gradient(135deg, ${pal.warm}1c 0%, #1a1510 60%)`
          : `linear-gradient(135deg, ${pal.warm}14 0%, #fffdf8 60%)`,
        borderRadius:16,padding:"1.3rem 1.6rem",marginBottom:"1.2rem",
        border:`1.5px solid ${pal.warm}66`,
        boxShadow:`0 0 0 4px ${pal.warm}14, 0 10px 26px rgba(0,0,0,0.1)`}}>
      {/* Rules 1, 2 and 5. The equation is the hero of this slide, so it is
          at hero size (2.5rem, weight 700) rather than 2.2rem in book weight
          above a paragraph narrating the exercise. No stage directions: one
          short question line, then a two word pill, then the bars themselves,
          each in its own colour. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",color:pal.ink,
        fontWeight:700,letterSpacing:"-0.02em",marginBottom:"0.7rem"}}>
        y = <span style={{color:pal.warmT}}>a</span>x²+<span style={{color:pal.sageT}}>b</span>x+<span style={{color:pal.sandT}}>c</span>
      </div>
      {/* WHERE THEY ARE, BEFORE WHAT THEY DO. The three bars below teach
          what a, b and c DO, which is the half of the job this slide was
          already good at. The other half was missing: nothing anywhere in
          the chapter said which number of a written quadratic each letter
          is, so a reader who had dragged all three still could not read a
          off 2x² − 7x + 3, and the sign cards two slides later
          (“C IS NEGATIVE”, on x² − x − 12) were unreadable. Simone, on
          exactly this gap in another chapter: “non capisco proprio niente
          senza sapere questo”. One worked line fixes it, and it belongs
          under the equation it is about. */}
      {/* FOUR FACTS IN ONE PARAGRAPH IS A PARAGRAPH, NOT A LESSON.
          Everything in here was correct and none of it was findable: which
          number is a, which is b, which is c, what a coefficient is and the
          two traps, run together in one block of prose with the traps in
          grey underneath as if they were a footnote. They are the half
          people get wrong. One row per letter, each row reading as its own
          sentence off the worked line above it, then the definition on its
          own, then the traps in a box of their own with a heading, because
          a thing worth warning somebody about should not look like small
          print. */}
      {/* THE CARD THAT USED TO STAND HERE, naming a, b and c on a
          written quadratic, with the definition of "coefficient" and the
          two traps, is now below the graph and waits for the first drag.
          It is two hundred words of naming, and it stood between the
          reader and the one thing this slide is for, which is pulling the
          three bars and watching what each one does. Naming the parts of
          a thing before touching it is the shape of a glossary, and it is
          the same correction Simone asked for on the Polynomials opening:
          "non si puo fare che non ho ancora toccato il playground grafico
          e gia sotto ho tantissime scritte che dovrei leggere". The
          letters are on the bars themselves, which is all anybody needs to
          start dragging. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
        fontWeight:600,lineHeight:1.45}}>
        {!someTouched && L(<>Three numbers. What does each one actually do to the curve?</>, <>Tre numeri. Cosa fa davvero ciascuno alla curva?</>)}
        {someTouched && !allAnswered && L(<>Any bar, any order. Answer when you feel like it.</>, <>Qualsiasi barra, in qualsiasi ordine. Rispondi quando ti va.</>)}
        {allAnswered && L(<>You bent it with a, slid it with b, lifted it with c.</>, <>L'hai piegata con a, fatta scorrere con b, sollevata con c.</>)}
      </div>
      {!someTouched && (
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.8rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↔</motion.span>
          {L("Drag a bar", "Trascina una barra")}
        </div>
      )}
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
      style={{maxWidth:600,margin:"0 auto"}}>
      <div style={{background:dark
          ? `linear-gradient(160deg, ${col}14 0%, #0e0c08 55%)`
          : `linear-gradient(160deg, ${col}0f 0%, #fffdf8 55%)`,
        borderRadius:20,
        border:`2px solid ${col}55`,padding:"1.6rem",
        boxShadow:`0 0 0 4px ${col}12, 0 10px 30px rgba(0,0,0,0.12)`}}>
        {/* A figure that answers the reader's hand has to say what it is
            showing, or a reader working by voice moves a bar, hears the
            number they set, and never learns what the curve did about it.
            The description is rebuilt from the same three coefficients the
            picture is drawn from, and it names the consequence rather than
            the parts: which way the curve opens, how wide, and where it
            crosses, because those three are what a, b and c are FOR. */}
        <svg role="img" aria-label={(()=>{
            // Spoken the way the equation is said rather than the way it is
            // stored: a coefficient of 1 is not announced, a term with a
            // zero coefficient is not announced at all, and a negative one
            // is "minus" rather than "plus minus three".
            const term = (co, tail) => co === 0 ? ""
              : `${co < 0 ? " minus " : " plus "}${Math.abs(co) === 1 && tail ? "" : Math.abs(co)}${tail}`
            const lead = a === 0 ? "" : `${a < 0 ? "minus " : ""}${Math.abs(a) === 1 ? "" : Math.abs(a)}x squared`
            const eq = (lead + term(b, "x") + term(c, "")).replace(/^ plus /, "").trim() || "0"
            const d = b*b - 4*a*c
            if (a === 0) return L(`A straight line, because the x squared term is switched off: y = ${eq}.`, `Una retta, perché il termine in x al quadrato è spento: y = ${eq}.`)
            const opens = a > 0 ? L("opening upward", "rivolta verso l'alto") : L("opening downward", "rivolta verso il basso")
            const width = Math.abs(a) >= 2 ? L(", pinched narrow", ", stretta") : Math.abs(a) <= 0.5 ? L(", opened out wide", ", molto aperta") : ""
            const roots = d > 0 ? L("cutting the x-axis twice", "che taglia l'asse x due volte") : d === 0 ? L("touching the x-axis at one point", "che tocca l'asse x in un punto") : L("never reaching the x-axis", "che non raggiunge mai l'asse x")
            return L(`A parabola ${opens}${width}, its turning point at x = ${say(-b/(2*a))}, ${roots}. The curve is y = ${eq}.`, `Una parabola ${opens}${width}, con il punto di svolta in x = ${say(-b/(2*a))}, ${roots}. La curva è y = ${eq}.`)
          })()}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",minHeight:280,margin:"0 auto",maxWidth:420}}>
          {/* A real numbered frame, not two unlabelled hairlines. y is
              plotted at 0.38 of the x scale, so the y ticks are told that
              scale rather than assuming a square plot. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.38} dark={dark} part="lines"/>
          <motion.polyline key={`${a}${b}${c}`}
            initial={{opacity:0.5}} animate={{opacity:1}} transition={{duration:0.12}}
            points={pts(a,b,c)} fill="none" stroke={col} strokeWidth={3.5} strokeLinecap="round"/>
          {/* Ghost of original x² */}
          {(b!==0||c!==0||a!==1)&&<polyline
            points={pts(1,0,0)} fill="none" stroke={dark?"#2a2620":"#d4cfc8"}
            strokeWidth={1.2} strokeDasharray="5,4" opacity={0.5}/>}

          {/* Live vertex marker: a reference to look at, never a drag
              target. It shows where a, b and c currently put the vertex, and
              nothing more. */}
          {/* No marker at a = 0: the curve is a straight line there and
              has no vertex, and the label beside the figure already says so. */}
          {a!==0&&vpx>4&&vpx<W-4&&vpy>4&&vpy<H-4&&
            <motion.circle key={`v${a}${b}${c}`} cx={vpx} cy={vpy} r={9}
              fill={col} stroke="#fff" strokeWidth={2.5}
              initial={{scale:0.5}} animate={{scale:1}} transition={{type:"spring",stiffness:500}}/>}
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.38} dark={dark} part="labels"/>
        </svg>

        {/* Rule 2: this is the live object, the thing that changes under the
            reader's hand, so it gets hero treatment (2.3rem, weight 700) and
            each coefficient springs when its own bar moves. At 1.5rem in book
            weight it would be smaller than the static generic equation above
            it. */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          fontWeight:700,letterSpacing:"-0.02em",
          color:pal.ink,marginTop:"0.4rem",marginBottom:"1.3rem",lineHeight:1.25}}>
          y ={" "}
          <motion.span key={`a${a}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT}}>{a===1?"":a===-1?"−":neg(a)}</motion.span>x²
          {b!==0&&<>{" "}<motion.span key={`b${b}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sageT}}>{b>0?"+ "+b:"− "+Math.abs(b)}</motion.span>x</>}
          {c!==0&&<>{" "}<motion.span key={`c${c}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sandT}}>{c>0?"+ "+c:"− "+Math.abs(c)}</motion.span></>}
        </div>

        {/* Three coloured bars, stacked one above another, ALWAYS live and
            adjustable together, with no target zone anywhere. The moment a
            bar moves, its own question appears directly underneath it,
            instead of a separate quiz phase after the fact.

            Once `touched`, a question stays mounted permanently. MCQ already
            shows its own coloured correct/explanation box, so once solved
            that box stays on screen for as long as the reader wants to read
            it. Swapping the question out for a one-line recap the instant it
            is answered takes the explanation away before it has been read.
            Nothing is ever removed. */}
        <div style={{display:"flex",flexDirection:"column",gap:"1.1rem"}}>
          {/* THE WRITTEN-OUT EXAMPLE IS GONE. It printed 2x² − 7x + 3 with a
        triangle under each number, a line saying the sign belongs to the
        number in front of it, a definition of the word coefficient, and a
        line about a = 1 and b = 0 being there without being written.
        Simone: "e inutile e brutta eliminala", and on the hidden ones "se
        vuoi presentare questo concetto fallo meglio, cosi piccolo e brutto
        e orrendo, ma poi questo non e il momento". The bars are what this
        slide is: the graph now sits directly above them, where a change
        can actually be seen. */}


    {quadVars().map(v => (
            <div key={v.key}>
              <VarBar label={v.key} colorKey={v.colorKey} value={vals[v.key]} min={v.min} max={v.max}
                ariaLabel={L(`coefficient ${v.key}`, `coefficiente ${v.key}`)} valueText={`${v.key} = ${vals[v.key]}`}
                onChange={setters[v.key]} onDragStart={()=>touch(v.key)} pal={pal} dark={dark}
                />
              <AnimatePresence initial={false} mode="wait">
                {touched[v.key] && answered[v.key] && collapsed[v.key] ? (
                  // Tucked-away state: the reader has read the explanation in
                  // full and chosen to put it away themselves, never a timer.
                  // A small colourful pill rather than a plain recap line,
                  // and clicking it pops the full card back open.
                  <motion.button key={`${v.key}-pill`} onClick={()=>toggleCollapse(v.key)}
                    initial={{opacity:0,height:0,marginTop:0}} animate={{opacity:1,height:"auto",marginTop:"0.6rem"}}
                    exit={{opacity:0,height:0,marginTop:0}}
                    whileHover={{y:-1}} whileTap={{scale:0.98}}
                    style={{display:"flex",alignItems:"center",gap:"0.65rem",width:"100%",
                      textAlign:"left",cursor:"pointer",borderTop: "none", borderRight: "none", borderBottom: "none",
                      padding:"0.7rem 1rem",borderRadius:12,overflow:"hidden",
                      background:dark?`${pal[v.colorKey]}1c`:`${pal[v.colorKey]}10`,
                      borderLeft:`4px solid ${pal[v.colorKey]}`}}>
                    {/* The closed state is a trophy, not a receipt: a filled
                        tick in the coefficient's colour and the sentence at
                        reading size. Simone: "rendi piu carino e bello anche
                        questo". */}
                    <span aria-hidden="true" style={{flexShrink:0,width:26,height:26,borderRadius:"50%",
                      background:pal[v.colorKey],color:"#fff",display:"flex",alignItems:"center",
                      justifyContent:"center",fontSize:"0.95rem",fontWeight:800,lineHeight:1}}>✓</span>
                    <span style={{flex:1,fontFamily:"'Fraunces',serif",fontSize:"1.24rem",
                      fontWeight:600,color:pal.ink,lineHeight:1.45}}>{v.summary}</span>
                    {/* 0.7 puts this at 3.9:1, and it is the only thing on
                        the card that says the card can be opened again. 0.8
                        is what the same label wears in Function. */}
                    <span style={{flexShrink:0,fontSize:"0.93rem",color:pal.ink2,opacity:0.8}}>{L("▾ reopen", "▾ riapri")}</span>
                  </motion.button>
                ) : touched[v.key] ? (
                  <motion.div key={`${v.key}-q`}
                    initial={{opacity:0,height:0,marginTop:0}} animate={{opacity:1,height:"auto",marginTop:"0.75rem"}}
                    exit={{opacity:0,height:0,marginTop:0}}
                    style={{overflow:"hidden"}}>
                    <div className="kaus-ansx kaus-cardx" style={{padding:"1.05rem 1.2rem",borderRadius:12,
                      background:dark?"#1a1510":"#faf7f2",border:`1.5px solid ${pal[v.colorKey]}55`}}>
                      {/* The "why" line above each question is
                          bigger and upright, set in a coloured quote-card
                          rather than a plain italic caption. */}
                      <div style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
                        padding:"0.85rem 1rem",borderRadius:12,marginBottom:"1rem",
                        background:dark?`${pal[v.colorKey]}1c`:`${pal[v.colorKey]}0d`,
                        borderLeft:`4px solid ${pal[v.colorKey]}`}}>
                        <span style={{fontSize:"1.2rem",flexShrink:0,lineHeight:1.3}}>💡</span>
                        <div style={{minWidth:0,flex:1}}>
                          {typeof v.why === "function" ? v.why(dark) : v.why}
                        </div>
                      </div>
                      <MCQ dark={dark} accent={pal[v.colorKey]} topic={L(`About ${v.key}`, `Su ${v.key}`)}
                        coachTip={v.question.coachTip} takeaway={v.question.takeaway}
flavour={v.question.flavour}
                        prompt={v.question.text} options={v.question.options} correct={v.question.correct}
                        hint={v.question.hint} wrongNote={v.question.wrongNote}
                        wrongNotes={v.question.wrongNotes}
                        explanation={typeof v.question.explanation === "function"
                          ? v.question.explanation(dark) : v.question.explanation}
                        // Not `v.question.hint`: that is the line the reader has
                        // already read and already failed with, so handing it back
                        // is the same as calling bumpWrong with nothing.
                        onAnswer={(right)=>{ if(!right){ pi.bumpWrong(varStuck()[v.key]) } }}
                        onDone={()=>markAnswered(v.key)}
                        correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
                      />
                      {/* Appears only once answered, alongside
                          the explanation and never replacing it. Purely
                          optional and reader-triggered: reading time is
                          never on a clock. */}
                      {answered[v.key] && (
                        // A REAL BUTTON, NOT AN OFFER. Simone: "e importante,
                        // devi forzare l'utente a cliccarlo, non deve essere
                        // una possibilita, percio presentalo come un vero
                        // tasto da cliccare e coloralo adeguatamente." Full
                        // width, filled in the coefficient's own colour, and
                        // it says what it closes.
                        <motion.button initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.3}}
                          onClick={()=>toggleCollapse(v.key)}
                          whileHover={{y:-2}} whileTap={{scale:0.97}}
                          style={{marginTop:"1.1rem",width:"100%",padding:"0.85rem 1rem",borderRadius:12,
                            border:"none",background:pal[v.colorKey],color:"#fff",
                            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                            letterSpacing:"0.05em",cursor:"pointer",
                            boxShadow:`0 6px 18px ${pal[v.colorKey]}55`}}>
                          {L("GOT IT, CLOSE", "CAPITO, CHIUDI")} {String(v.key).toUpperCase()} ✓
                        </motion.button>
                      )}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>

      {allAnswered && (
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginTop:"1.3rem"}}>
          {/* Rule 1: the load-bearing idea gets hero treatment, a plain
              statement of what it means, and a line on when to reach for it.
              This slide makes the reader FEEL all three coefficients, so the
              one formula it earns, x = −b/(2a), must not survive only as a
              clause inside b's hint text on the way to a quiz. The three jobs
              sit beside it as the thing the reader just proved with their own
              hands (rule 4). */}
          <div className="kaus-cardx" style={{borderRadius:16,padding:"1.3rem 1.4rem",marginBottom:"1.2rem",
            border:`2.5px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.14em",textTransform:"uppercase",color:pal.sageT,
              textAlign:"center",marginBottom:"0.5rem"}}>
              {L("What you just proved", "Cosa hai appena dimostrato")}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.55rem",marginBottom:"1.1rem"}}>
              {[
                {k:"a",col:pal.warm,job:L("reshapes", "cambia forma"),sub:L("flips and pinches, the only shape-changer", "capovolge e stringe, l'unico che cambia la forma")},
                {k:"b",col:pal.sage,job:L("slides and lifts", "fa scorrere e solleva"),sub:L("or drops, depending on the sign of a; same shape either way", "o abbassa, secondo il segno di a; la forma resta la stessa")},
                {k:"c",col:pal.sand,job:L("lifts", "solleva"),sub:L("straight up or straight down", "dritto in su o dritto in giù")},
              ].map(({k,col,job,sub})=>(
                <div key={k} style={{borderRadius:12,padding:"0.7rem 0.6rem",textAlign:"center",
                  border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                  {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,color:TXT(col, dark),lineHeight:1.1}}>{k}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,color:pal.ink,lineHeight:1.25,marginTop:"0.15rem"}}>{job}</div>
                  <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4,marginTop:"0.15rem"}}>{sub}</div>
                </div>
              ))}
            </div>

            {/* THE VERTEX FORMULA USED TO LAND HERE AND IT WAS THE WRONG
                SLIDE FOR IT. This panel is the reader's own reading of what
                a, b and c each do, taken off three bars they dragged
                themselves. On the end of it sat "And the one formula it
                hands you", x = −b/2a, with its derivation folded away inside
                an aside. Simone: "non so da dove viene questa formula, ne a
                cosa mi serve... il vertice della parabola nessuno me l'ha
                nominato e non so da dove deriva questa formula, non puoi
                presentarmelo cosi... questa non e la slide giusta".
                He is right twice over: the panel is about the three
                coefficients, and a formula whose proof is behind a fold is a
                formula handed down.
                So it has moved to the one place where it is not handed down
                at all. On the derivation slide, the ninth move leaves
                x = −b/2a ± √(b²−4ac)/2a on screen, and the two roots are
                sitting the same distance either side of −b/2a in front of
                the reader. That is where the vertex is named, flagged at the
                step where it appears, and it costs no line of its own. */}
          </div>

          {/* The slide used to end on a closing question, reached through a
              "Pi wants to test that" button. The reader had just bent, slid
              and lifted the curve with their own hands and been told what
              each coefficient does; being asked to prove it again, inside a
              second ceremony, made the slide longer without making it
              clearer. The reading ends when the reading is finished, and the
              testing happens in Practice. */}
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginTop:"1.2rem"}}>
            <LevelBadge dark={dark} label={L("ax²+bx+c: one curve, three numbers, all in your hands", "ax²+bx+c: una curva, tre numeri, tutti nelle tue mani")}/>
            <Next dark={dark} onClick={next} label={L("Now push it off the axis →", "Adesso spingila via dall'asse →")}/>
          </motion.div>
        </motion.div>
      )}
    </motion.div>
  </>
}

function QuadS2({next, dark}) {
  const pal = P(dark)
  const [cVal, setCVal] = useState(5)    // c shifts curve up/down, set by dragging, not a slider
  const [moved, setMoved] = useState(false)
  const [guess, setGuess] = useState(null)
  const [stage, setStage] = useState(0)  // 0=play/predict 2=reveal
  const [proved, setProved] = useState(false)  // the count has been committed once
  const [dragging, setDragging] = useState(false)
  const [challengeDone, setChallengeDone] = useState(null)
  const svgRef = useRef(null)
  // The grab area is measured in SCREEN pixels, not viewBox units, so it
  // does not shrink with the figure: see the hit circle below.
  const kFig = useFigK(svgRef)
  const draggingRef = useRef(false)
  // A `useTimers()` handle stood here and nothing in this component ever
  // scheduled anything on it.
  const tones = useRootTones()
  const dragTick = useDragTicks()
  // Which transitions the reader has already been told about, so a drag that
  // crosses the same boundary four times does not say the same line four
  // times. The tick under the hand keeps reporting; only the sentence is rationed.
  const saidRef = useRef(new Set())
  const lastTouchRef = useRef(null)

  // Fixed a=1, b=-3. Roots when c changes: Δ = 9 - 4c
  const a=1, b=-3
  const disc = b*b - 4*a*cVal
  const realTouches = disc>0?2:disc===0?1:0
  // EVERY NUMBER ON THIS SLIDE WEARS THE SAME MINUS. JavaScript prints a
  // hyphen-minus, which is shorter and thinner than the U+2212 used in all
  // the hand-written algebra beside it, so "Δ = 9 − 4(2.5) = -1" had two
  // different minus signs on one line. One formatter, used everywhere a
  // computed value is printed here.
  const num = v => String(Math.round(v*100)/100).replace("-","\u2212")

  const W=300, H=180, ox=W/2, oy=H*0.65, sc=23

  function pts(cv) {
    const p=[]
    for(let x=-5;x<=5;x+=0.1){
      const y=a*x*x+b*x+cv, px=ox+x*sc, py=oy-y*sc*0.38
      if(px>-4&&px<W+4&&py>-4&&py<H+4) p.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }
    return p.join(" ")
  }

  // Root x-positions
  const rootPxs = []
  if(disc>=0){
    const r1 = (-b+Math.sqrt(Math.max(0,disc)))/(2*a)
    const r2 = (-b-Math.sqrt(Math.max(0,disc)))/(2*a)
    const rp1 = ox+r1*sc, rp2 = ox+r2*sc
    if(disc===0) rootPxs.push(rp1)
    else { rootPxs.push(rp1); rootPxs.push(rp2) }
  }

  // The grab handle is the vertex, not an arbitrary point on the curve, and
  // it costs nothing in honesty: with a and b fixed, changing c moves the
  // vertex straight up and down by exactly the same amount as it moves the
  // y-intercept, so the vertex is just as faithful a handle for c. It also
  // reads as grabbing the curve ITSELF, its lowest point, the part the eye is
  // already tracking, rather than a dot that merely happens to sit on it.
  const vxGraph = -b/(2*a)                  // 1.5 and fixed: only c moves here
  const vyGraph = cVal - (b*b)/(4*a)        // vertex height is c − 2.25
  const vPx = ox + vxGraph*sc
  const vPy = oy - vyGraph*sc*0.38

  const pi = useCoachCompanion({
    dark,
    hint: L("c is the part of the height you control from here: it slides the whole curve up and down. Grab the vertex, the lowest point of the curve, and pull it down.", "c è la parte dell'altezza che controlli da qui: fa scorrere tutta la curva su e giù. Afferra il vertice, il punto più basso della curva, e tiralo giù."),
    wrongThreshold: 3,
    enabled: stage!==2 || challengeDone===null,
  })

  function dDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId)
    draggingRef.current = true; setDragging(true)
  }
  function dMove(e) {
    if(!draggingRef.current || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const py = (e.clientY-rect.top)/rect.height*H
    // The pointer grabs the VERTEX, whose height is c−2.25, so the vertex
    // height is read off the cursor and the offset added back to recover c.
    // The drag still tracks the cursor 1:1.
    const graphY = (oy-py)/(sc*0.38) + (b*b)/(4*a)
    const next = Math.round(Math.min(8,Math.max(-2,graphY))*4)/4
    setCVal(next); setMoved(true)
    sonify(next)
    // Resetting to stage 0 on every drag is right only before the count has
    // been committed, where the question must be answered for THIS c with
    // nothing on screen answering it. Afterwards the reading has to stay
    // live: the Δ strip below recomputes under the reader's hand so they
    // watch its sign flip at the exact frame the curve lifts off the axis,
    // which is the payoff this slide is built for, and an unconditional reset
    // cancels it the moment they move.
    if(!proved){ setGuess(null); if(stage!==0) setStage(0) }
  }
  // The real roots at a given c, as graph positions. Empty once Δ goes
  // negative, which is exactly when there is nothing to sound.
  function rootsAt(cv){
    const d = b*b - 4*a*cv
    if (d < 0) return []
    if (d === 0) return [-b/(2*a)]
    const k = Math.sqrt(d)
    return [(-b-k)/(2*a), (-b+k)/(2*a)]
  }
  // Everything the ear and the coach do while c changes, from the pointer
  // and from the keyboard alike.
  function sonify(cv){
    const rs = rootsAt(cv)
    // A tick under the hand, not a held chord: see useDragTicks above.
    dragTick(cv)
    const n = rs.length
    const was = lastTouchRef.current
    lastTouchRef.current = n
    if (was === null || was === n) return
    if (n === 1) tones.chime()
    // One sentence per boundary per visit. A reader who crosses the same
    // boundary four times gets told once; the tone keeps reporting.
    if (saidRef.current.has(n)) return
    saidRef.current.add(n)
    // The lines cannot assume a direction of travel: this slide can be
    // entered and dragged either way, and "both back" is wrong for a reader
    // whose first move was downward.
    if (n === 1) coachSay("exploring",L("One point of contact, and that is Δ sitting exactly on zero.", "Un solo punto di contatto, ed è Δ che sta esattamente sullo zero."))
    else if (n === 0) coachSay("thinking",L("Gone. No real roots left, and the two notes went with them.", "Sparita. Non restano radici reali, e le due note se ne sono andate con loro."))
    else if (n === 2) coachSay("exploring",L("Two notes now, and the gap you hear between them is the gap between the roots.", "Adesso due note, e la distanza che senti tra loro è la distanza tra le radici."))
  }
  function dUp() {
    draggingRef.current = false; setDragging(false)
  }
  // The same move, reached from the keyboard. This slide offers nothing else
  // to touch, so without it a reader working without a pointer cannot change
  // c at all and the whole demonstration is closed to them. The step is the
  // quarter the drag snaps to; a whole unit with shift or page.
  function applyC(next) {
    if (next === cVal) return
    setCVal(next); setMoved(true)
    sonify(next)
    if(!proved){ setGuess(null); if(stage!==0) setStage(0) }
  }
  function dKey(e) {
    const q = 0.25
    let next
    if (e.key==="ArrowUp"||e.key==="ArrowRight") next = Math.min(8, cVal + q)
    else if (e.key==="ArrowDown"||e.key==="ArrowLeft") next = Math.max(-2, cVal - q)
    else if (e.key==="PageUp") next = Math.min(8, cVal + 1)
    else if (e.key==="PageDown") next = Math.max(-2, cVal - 1)
    else if (e.key==="Home") next = -2
    else if (e.key==="End") next = 8
    else return
    e.preventDefault(); e.stopPropagation()
    applyC(Math.round(next*4)/4)
  }

  function confirmTouches(n) {
    setGuess(n)
    const right = n===realTouches
    playSound(right?"discover":"wrong")
    if(right) {
      pi.clearWrong()
      const line = n===2 ? L(`Two crossings, and Δ is positive at c=${cVal}.`, `Due attraversamenti, e Δ è positivo con c=${cVal}.`)
        : n===1 ? L(`Just a graze: c=${cVal} is the exact spot where Δ=0.`, `Solo uno sfioramento: c=${cVal} è il punto esatto in cui Δ=0.`)
        : L(`It never comes down, and Δ stays negative at c=${cVal}.`, `Non scende mai, e Δ resta negativo con c=${cVal}.`)
      coachSay("correct", line)
      setStage(2); setProved(true)
    } else {
      pi.bumpWrong(L("Find the lowest point of the curve and ask which side of the axis it is on. Below the line means the curve came back up through it twice; above the line means it never got there at all.", "Trova il punto più basso della curva e chiediti da che parte dell'asse sta. Sotto la linea vuol dire che la curva l'ha attraversata due volte; sopra vuol dire che non ci è mai arrivata."))
      coachSay("challenge",L("Count where it actually crosses, not where you’d expect it to.", "Conta dove attraversa davvero, non dove te lo aspetteresti."))
    }
  }

  // No CoachTakeover popup: the challenge mounts inline in place of the

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:L("Pull the lowest point down. You will feel what Δ means before anyone defines it for you.", "Tira giù il punto più basso. Sentirai cosa vuol dire Δ prima che qualcuno te lo definisca.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      {/* A HEADING THAT TELLS THE READER WHAT TO DO IS A STAGE DIRECTION, not
          a heading. Four slides in this chapter opened with one, and every
          one of them already carries a pill on the control itself saying the
          same words. A heading gets one job, which is to make the next
          screen worth having, so it states what the slide is about to
          claim. */}
      <SectionTitle dark={dark} eyebrow={L("The Discriminant", "Il discriminante")} eyebrowColor={pal.sage}>
        {L("Not every one of these has an answer.", "Non tutte queste hanno una risposta.")}
      </SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>Take hold of <b style={{color:pal.sandT}}>c</b> and lift the whole curve up and down.
        This time do not watch the curve. Watch the{" "}
        <b style={{color:pal.sageT}}>crossings</b>, because they are the answers to the
        question this chapter is about, and they are about to start disappearing.</>,
        <>Prendi <b style={{color:pal.sandT}}>c</b> e solleva tutta la curva su e giù.
        Questa volta non guardare la curva. Guarda gli{" "}
        <b style={{color:pal.sageT}}>attraversamenti</b>, perché sono le risposte alla
        domanda di cui parla questo capitolo, e stanno per cominciare a sparire.</>)}
      </div>
    </motion.div>

    {/* The equation is the hero, with c live inside it and popping on
        every change; the instruction is two words on a pill; and the only
        sentence left is the question the slide actually asks. Narrating the
        exercise instead, which dot, which direction, what to do after that,
        plus a promise that one number will explain it all later, spends five
        lines of text to say "grab the point and drag it". Everything such a
        paragraph describes in words, the graph below says by moving. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:700,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        {/* A negative c printed after a hardcoded "+" read "x\u00b2 \u2212 3x + -2",
            with a plus and a hyphen-minus fighting each other inside the one
            term the slide is asking the reader to watch. The operator now
            follows the sign and the number is printed without it. */}
        x² − 3x {cVal < 0 ? "\u2212" : "+"} <motion.span key={cVal} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sageT,fontWeight:800}}>{Math.abs(cVal)}</motion.span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:600,
        color:pal.ink,marginTop:"0.55rem",lineHeight:1.45}}>
        {L("How many times does it meet the axis?", "Quante volte incontra l'asse?")}
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.75rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
        background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
        borderRadius:20,padding:"0.42rem 1rem"}}>
        <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>↕</motion.span>
        {L("Drag the lowest point", "Trascina il punto più basso")}
      </div>
    </motion.div>

    {/* The main interactive graph: the curve is the control. The bar across
        its head reports the one number the whole slide is about, so the
        reading is on screen while the reader drags rather than only after
        they stop. */}
    <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:16,overflow:"hidden",
      border:`2px solid ${pal.sage}55`,marginBottom:"0.8rem",
      boxShadow:dark?`0 8px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}14`}}>
      {/* Flat fill, for the reason given at the Vieta panel. */}
      <div style={{background:FILL(pal.sage),
        padding:"0.65rem 1.2rem",display:"flex",
        justifyContent:"space-between",alignItems:"center",gap:"0.8rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.92)"}}>
          {stage>=2
            ? (realTouches===2?L("it cuts the axis twice", "taglia l'asse due volte"):realTouches===1?L("it just touches", "lo sfiora appena"):L("it never reaches the axis", "non raggiunge mai l'asse"))
            : L("drag c and watch the crossings", "trascina c e guarda gli attraversamenti")}
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:"#fff"}}>{stage>=2?L(`${realTouches} crossing${realTouches===1?"":"s"}`, `${realTouches} attraversament${realTouches===1?"o":"i"}`):L("how many?", "quanti?")}</div>
      </div>
      <div style={{padding:"1rem"}}>

      {/* The whole slide is one height crossing one line, so that is what
          the description says, in the order it happens: where the lowest
          point sits now, and therefore how many times the curve meets the
          axis. The number of crossings is the answer the reader is about to
          commit to, so it is stated as what the picture shows and never as
          a verdict on their pick. */}
      <svg role="img" aria-label={L(`A parabola whose lowest point sits at a height of ${say(cVal-2.25)}, ${realTouches===2?"below the axis, so the curve cuts it twice":realTouches===1?"exactly on the axis, so the curve touches it once":"above the axis, so the curve never reaches it"}.`, `Una parabola il cui punto più basso sta a un'altezza di ${say(cVal-2.25)}, ${realTouches===2?"sotto l'asse, quindi la curva lo taglia due volte":realTouches===1?"esattamente sull'asse, quindi la curva lo tocca una volta":"sopra l'asse, quindi la curva non lo raggiunge mai"}.`)}
        ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",minHeight:280,touchAction:"none"}}>
        {/* This slide asks the reader to watch a height (the vertex at
            c − 2.25) cross a line, so that line is a numbered frame and not
            two unnumbered hairlines. The frame turns "dragged it down a bit"
            into "dragged it to −2", which is the difference between a
            picture and a reading, and it lets the reader check Δ = 9 − 4c
            against the curve instead of taking it on trust. */}
        <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.38} dark={dark} part="lines"/>

        {/* Curve */}
        <motion.polyline key={cVal}
          initial={{opacity:0.7}} animate={{opacity:1}} transition={{duration:0.08}}
          points={pts(cVal)} fill="none"
          stroke={disc>0?pal.warm:disc===0?pal.sand:pal.sage}
          strokeWidth={3} strokeLinecap="round"/>

        {/* Touch points: shown when the curve is near or on the axis */}
        {stage>=2&&rootPxs.map((rpx,i)=>(
          <motion.circle key={i} cx={rpx} cy={oy} r={8}
            fill={disc===0?pal.sand:"#fff"} stroke={pal.warm} strokeWidth={2.5}
            initial={{scale:0}} animate={{scale:1}} transition={{delay:i*0.15,type:"spring",stiffness:400}}/>
        ))}

        {/* The label waits for the reader to commit. Printing "tangent
            touch!" the instant the vertex lands on the axis gives away the
            answer to the question asked below it. (An "almost…" branch
            would be unreachable: c snaps to quarters, so Δ = 9 − 4c is always
            a whole number and never lands strictly between 0 and 0.3.) */}
        {stage>=2&&disc===0&&<text x={ox} y={oy-18}
          fontSize={16} fontFamily="Fraunces" textAnchor="middle" fill={TXT(pal.sand, dark)} fontWeight="bold">
          {L("tangent touch", "punto di tangenza")}
        </text>}

        {/* The handle is the vertex (see the note above the geometry). It
            carried a halo pulsing under it until the first drag; it does
            not any more, for the reason given at VarBar. A 30px filled
            circle with a white ring and a grab cursor, sitting on the one
            point of the curve the slide keeps talking about, is already
            the thing to take hold of. */}
        {/* THE GRAB AREA, WHICH IS NOT THE DOT. The visible handle is 15
            viewBox units, which is the 30px the note above describes at 390
            and 22px on a 320px phone, because a radius in viewBox units
            shrinks with the figure. This circle is invisible, carries the
            same drag, and is asked for in SCREEN pixels, so it is 44px
            across at every width. The drawing is untouched. */}
        <circle cx={vPx} cy={vPy} r={figPx(22, kFig, 15)} fill="transparent"
          onPointerDown={dDown} onPointerMove={dMove} onPointerUp={dUp}
          style={{cursor:"grab"}} aria-hidden="true" focusable="false"/>
        <circle cx={vPx} cy={vPy} r={15} fill={pal.sage} stroke="#fff" strokeWidth={2.5}
          onPointerDown={dDown} onPointerMove={dMove} onPointerUp={dUp}
          tabIndex={0} role="slider" aria-label={L("the constant c, which lifts the curve", "la costante c, che solleva la curva")}
          aria-valuemin={-2} aria-valuemax={8} aria-valuenow={cVal}
          aria-valuetext={`c = ${cVal}`} onKeyDown={dKey}
          style={{cursor:"grab"}}/>
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.38} dark={dark} bg={dark?"#0e0c08":"#faf7f2"} part="labels"/>
      </svg>

      {/* Big, live numeric readout, the same direct cause-and-effect
          pattern as QuadS1's "a = ...": c is SEEN changing as the hand moves,
          not just a shape that either matches a target or doesn't. */}
      <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"2rem",
        fontWeight:800,color:pal.sageT,marginTop:"0.4rem"}}>
        c = {neg(cVal)}
      </div>
      {/* ONE READING, SAID ONCE AND SAID LARGE. Committing the count used
          to open four things at the same moment: a line naming the number of
          crossings, a strip computing Δ = 9 − 4c, a sentence pointing out
          that Δ is −4 times the lowest point, and a two-tile StatRow
          repeating c and that same lowest point. Four small readouts, one of
          them handing over the formula the slide has not introduced yet.
          Simone: "invece di presentarmi tutti questi dati e scritte inutili
          in piccolo qui che non sono chiari e poi mi butti davanti a caso la
          formula del discriminante, fammi capire meglio dove mi vuoi portare
          con il ragionamento e perche".
          Where the reasoning is going is one thing: the height of the lowest
          point, and which side of the axis it is on, settles the count. So
          that is what the card says, at a size that can be read, and Δ waits
          until it has been introduced. c is already live above the figure at
          2rem, so it is not repeated here. */}
      {stage>=2&&(() => {
        const low = cVal - 2.25
        const lowCol = low < -0.001 ? pal.warm : low > 0.001 ? pal.sage : pal.sand
        return (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.8rem",padding:"0.95rem 1rem",borderRadius:14,
              border:`2px solid ${lowCol}`,background:dark?`${lowCol}14`:`${lowCol}0a`,
              textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(lowCol, dark),
              marginBottom:"0.3rem"}}>
              {L("the lowest point", "il punto più basso")}
            </div>
            <motion.div key={num(low)} initial={{scale:1.12}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(2rem,9vw,2.6rem)",
                fontWeight:800,color:TXT(lowCol, dark),lineHeight:1.1}}>
              {(low>0.001?"+":"")+num(low)}
            </motion.div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
              color:pal.ink,lineHeight:1.5,marginTop:"0.35rem"}}>
              {low < -0.001 ? L("below the axis, so the curve crosses it twice", "sotto l'asse, quindi la curva lo attraversa due volte")
                : low > 0.001 ? L("above the axis, so the curve never reaches it", "sopra l'asse, quindi la curva non lo raggiunge mai")
                : L("exactly on the axis, so the curve touches it once", "esattamente sull'asse, quindi la curva lo tocca una volta")}
            </div>
          </motion.div>
        )
      })()}
      </div>
    </div>

    {!dragging && !moved && (
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1}}
        style={{textAlign:"center",fontSize:"1.2rem",fontWeight:600,color:TXT(pal.sage, dark),marginTop:"-0.3rem",marginBottom:"0.7rem"}}>
        {L("Drag the lowest point, up or down", "Trascina il punto più basso, su o giù")}
      </motion.div>
    )}

    {/* After exploring: how many times does it touch right now? */}
    {stage===0&&moved&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.5}}>
        {/* Rule 9: the given value and the actual question are told apart
            typographically, not set in identical flat text. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.6rem",lineHeight:1.5}}>
          {L(<>Right now, at <span style={{color:pal.sageT}}>c = {neg(cVal)}</span>. How many times does the
          curve actually <span style={{color:pal.warmT}}>touch the x-axis</span>?</>, <>Adesso, con <span style={{color:pal.sageT}}>c = {neg(cVal)}</span>. Quante volte la
          curva <span style={{color:pal.warmT}}>tocca davvero l'asse x</span>?</>)}
        </div>
        {/* The question is live, so it cannot be an MCQ: the right answer
            changes under the reader's hand. It gets the rest of the standard
            all the same. The hint is the move to make, not the answer. */}
        <HintButton dark={dark} accent={pal.sage}
          hint={L("Every point on this curve sits higher than its lowest one, so a single comparison settles the whole question. Follow the curve down to that lowest point and put it beside the axis.", "Ogni punto di questa curva sta più in alto del suo punto più basso, quindi un solo confronto chiude tutta la domanda. Segui la curva fino a quel punto più basso e mettilo accanto all'asse.")}/>
        <div style={{display:"flex",gap:"0.5rem",marginTop:"0.6rem"}}>
          {[{n:0,label:L("Never (floats above)", "Mai (resta sopra)")},{n:1,label:L("Once (tangent)", "Una volta (tangente)")},{n:2,label:L("Twice (crosses)", "Due volte (attraversa)")}].map(({n,label})=>(
            <motion.button key={n} whileTap={{scale:0.94}} whileHover={{y:-2}}
              onClick={()=>confirmTouches(n)}
              style={{flex:1,padding:"0.8rem 0.4rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,
                textAlign:"center",fontSize:"1.2rem",cursor:"pointer",lineHeight:1.4,
                background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",color:pal.ink}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,marginBottom:"0.15rem"}}>{n}</div>
              {label}
            </motion.button>
          ))}
        </div>
        {/* "Look again" told the reader the one thing they already knew. The
            note says where it went instead, and because the curve is live it
            can say it about the curve actually on screen: the height of the
            lowest point is a real number here, so the sentence quotes it. */}
        {guess!==null&&guess!==realTouches&&(
          <WrongNote dark={dark} top>
            <>
              {realTouches===0
                ? L(<>Find the lowest point of the curve and compare it with the axis. It is at{" "}
                    <b>{num(cVal-2.25)}</b>, above the axis, and every other point
                    on the curve is higher than that one.</>, <>Trova il punto più basso della curva e confrontalo con l'asse. Sta a{" "}
                    <b>{num(cVal-2.25)}</b>, sopra l'asse, e ogni altro punto
                    della curva è più in alto di quello.</>)
                : realTouches===1
                ? L(<>The lowest point is sitting at <b>0</b>, exactly on the axis. The curve arrives
                    there and turns straight back up, so it meets the axis without ever getting
                    through it.</>, <>Il punto più basso sta a <b>0</b>, esattamente sull'asse. La curva arriva
                    lì e torna subito su, quindi incontra l'asse senza mai attraversarlo.</>)
                : L(<>The lowest point is at <b>{num(cVal-2.25)}</b>, below the axis,
                    and both arms run upward from there. To get down there and back up again, the
                    curve has to pass through the axis on the way down and again on the way up.</>, <>Il punto più basso sta a <b>{num(cVal-2.25)}</b>, sotto l'asse,
                    e da lì entrambi i bracci salgono. Per scendere fin lì e risalire, la
                    curva deve attraversare l'asse una volta scendendo e di nuovo risalendo.</>)}
            </>
          </WrongNote>
        )}
      </motion.div>
    )}

    {/* Reveal: the pattern is Δ */}
    {stage>=2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* THE TICK BOX IS GONE. It said "Correct: two crossings. The curve
            dipped below the axis", which is word for word the live reading
            box still on screen above it ("below the axis, so the curve
            crosses it twice"), and Pi says the same thing a third time in
            his own bubble on the right. Three confirmations of one answer,
            stacked, before the slide gets to what it is for. */}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          {L(<>You didn’t draw anything to know that.{" "}
          <span style={{color:pal.sandT}}>One number told you.</span></>, <>Non hai disegnato niente per saperlo.{" "}
          <span style={{color:pal.sandT}}>Te l'ha detto un numero.</span></>)}
        </div>

        {/* THE THREE WORKED CASES MOVED DOWN. They printed
            "c=5 → Δ = 9−4(1)(5) = −11" three times over, two screens above
            the panel that says what Δ is: the formula arriving at random,
            which is the second half of Simone's note on this slide. They are
            the right evidence in the wrong place, so they now sit inside the
            reveal, under the three signs they are instances of. */}
        {/* Rule 1: hero treatment, a plain statement of what the formula
            MEANS rather than a restatement of its symbols, and a line on when
            to reach for it. The formula this whole slide is built to earn
            cannot be a 1.1rem line inside a three line stack, smaller than
            the c readout above it. */}
        <div className="kaus-cardx" style={{padding:"1.2rem 1.3rem",borderRadius:16,marginBottom:"0.9rem",marginTop:"0.6rem",
          background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",
          border:`2.5px solid ${pal.sand}`,
          boxShadow:dark?"0 6px 26px rgba(0,0,0,0.3)":`0 6px 26px ${pal.sand}22`}}>
          {/* THE WORD BEFORE THE SYMBOL. The panel opened on "The number you
              were feeling" and then put Δ = b² − 4ac at hero size, which is
              the formula arriving before anybody has said what kind of thing
              it is. Simone: "mi sembra che cada giu dal cielo, e poi
              introducimi prima che cos'e un discriminante per poi dirmi
              questo, senno non ha senso". So: what the reader has actually
              been reading off the picture, then the name for a number that
              does that job, and only then the number itself. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.sandT,
            textAlign:"center",marginBottom:"0.6rem"}}>
            {L("The number that tells them apart", "Il numero che li distingue")}
          </div>
          {/* TWO PARAGRAPHS FOR ONE INTRODUCTION. The first retold the
              reading the reader had just made twice over, once in the tick
              box above and once in the headline. Simone, on this panel: "e
              troppo, nessuno lo legge ... meglio farle vivere le cose che
              descriverle". So the reading is three words and the name
              follows it. */}
          <div style={{fontSize:"1.35rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.9rem"}}>
            {L(<><b style={{color:pal.sandT}}>Below the axis, on it, above it.</b> One number built
            out of nothing but a, b and c carries that whole reading. It{" "}
            <b style={{color:pal.sandT}}>discriminates</b> between the three cases, so it is
            called a <b style={{color:pal.sandT}}>discriminant</b>, written with the Greek
            capital D.</>, <><b style={{color:pal.sandT}}>Sotto l'asse, sopra, oppure proprio sull'asse.</b> Un solo numero, costruito
            con nient'altro che a, b e c, contiene tutta questa lettura.{" "}
            <b style={{color:pal.sandT}}>Discrimina</b> tra i tre casi, quindi si
            chiama <b style={{color:pal.sandT}}>discriminante</b>, e si indica con la delta maiuscola greca, Δ.</>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem, 8vw, 2.6rem)",
            fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,
            textAlign:"center",lineHeight:1.2,marginBottom:"0.9rem"}}>
            Δ = b² − 4ac
          </div>
          {/* What Δ is actually measuring leads, and the three sign cards
              follow from it. The cards first are three things to learn; after
              the idea they are three consequences of one. */}
          {/* The idea, then the argument, then the case that reverses it.
              This was one block of eight lines with a full derivation
              buried in the middle of it, which is the one shape an argument
              must not have: each line here follows from the one before, and
              a paragraph hides exactly that. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.9rem"}}>
            {L(<>Not a count. It measures <b style={{color:pal.sandT}}>how far the lowest point is
            from the axis, and which side of it</b>: on the curve you were dragging, exactly
            −4 times that height. That is why the sign is turned over: vertex below the axis,
            Δ above zero.</>, <>Non è un conteggio. Misura <b style={{color:pal.sandT}}>quanto il punto più basso è lontano
            dall'asse, e da che parte</b>: sulla curva che stavi trascinando, esattamente
            −4 volte quell'altezza. Ecco perché il segno è invertito: vertice sotto l'asse,
            Δ sopra lo zero.</>)}
          </div>
          {/* SIX BOXES FOR THREE FACTS. The three signs stood in one grid
              and the three worked cases in another right under it, so
              "Δ > 0 / two roots" and "c=0 → Δ = 9 / crosses twice" were the
              same card printed twice, a screen apart. One card per case now
              carries the sign, the count, the picture word and the
              arithmetic on the reader's own curve. */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(170px, 100%),1fr))",gap:"0.5rem"}}>
            {[
              {sign:"Δ > 0",col:pal.warm,t:2,what:L("crosses twice", "attraversa due volte"),c:0,label:"c=0"},
              {sign:"Δ = 0",col:pal.sand,t:1,what:L("tangent touch", "tocca, tangente"),c:2.25,label:"c=9/4"},
              {sign:"Δ < 0",col:pal.sage,t:0,what:L("floats above", "resta sopra"),c:5,label:"c=5"},
            ].map(({sign,col,t,what,c:cv,label},i)=>(
              <motion.div key={sign} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                transition={{delay:i*0.12,type:"spring",stiffness:280}}
                style={{borderRadius:12,padding:"0.7rem 0.6rem",textAlign:"center",
                  border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:TXT(col, dark)}}>{sign}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.4,marginTop:"0.15rem"}}>
                  {t===0?L("no roots", "nessuna radice"):t===1?L("one root", "una radice"):L("two roots", "due radici")}, {what}
                </div>
                {/* The arithmetic is recomputed from c rather than stored, so
                    the minus is the slide's own and never an ASCII hyphen. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:TXT(col, dark),
                  marginTop:"0.35rem",lineHeight:1.45}}>
                  {label} → Δ = 9−4(1)({cv}) = {String(9-4*cv).replace("-","−")}
                </div>
              </motion.div>
            ))}
          </div>
          {/* THE "WHERE Δ COMES FROM" FOLD IS GONE FROM THIS SLIDE. It put
              x = −b/2a back into ax²+bx+c, three slides before the reader has
              any claim on −b/2a: a proof that rests on a formula nobody has
              derived is not a proof to this reader, it is a second thing
              taken on trust. The honest version of the same fact is one line
              up, in the slide's own numbers, where it can be checked by
              dragging. The general statement arrives where it is earned, on
              the derivation slide, when b² − 4ac assembles itself out of a
              common denominator. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.9rem"}}>
            {L(<>One subtraction, before any solving, and you know <strong style={{color:pal.sageT}}>whether
            there is an answer to look for at all</strong>.</>, <>Una sottrazione, prima di risolvere qualsiasi cosa, e sai <strong style={{color:pal.sageT}}>se
            c'è almeno una risposta da cercare</strong>.</>)}
          </div>
        </div>

        {/* The challenge stays mounted once shown, and the badge and Continue
            append below it with no timer, the same as QuadS1. A badge that
            REPLACES the challenge on a timer cuts the explanation off
            mid-read. */}
        {/* THE BUTTON IS GONE AND THE QUESTION IS JUST THERE. "Now read it
            straight off the numbers" was a door in front of a question, and
            pressing it made the question appear out of nowhere under the
            reader's thumb. Simone: "dopo aver premuto il tasto sembra che la
            domanda compaia per magia, puoi pure non metterla proprio o
            metterla direttamente senza tasto". It is the second one: the ask
            stands on the page like every other ask in the project. */}
        {(
          <motion.div key="challenge" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <BlindDiscriminantChallenge dark={dark}
              onWrong={()=>{ pi.bumpWrong(L("You cannot see the curve here, only b² − 4ac. Work out the two pieces separately, (−2)² and 4·3·5, and then ask which of them is bigger. That comparison is the question.", "Qui non vedi la curva, solo b² − 4ac. Calcola i due pezzi separatamente, (−2)² e 4·3·5, e poi chiediti quale dei due è più grande. È quel confronto la domanda.")) }}
              onResult={()=>{
                pi.clearWrong()
                setChallengeDone(true)
              }}/>
            {challengeDone!==null && (
              <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}} style={{marginTop:"1.2rem"}}>
                <LevelBadge dark={dark} label={L("Δ = b²−4ac: one number, everything", "Δ = b²−4ac: un numero, tutto")}/>
                <Next dark={dark} onClick={next} label={L("Three curves you did not build →", "Tre curve che non hai costruito tu →")}/>
              </motion.div>
            )}
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}

// One option tile, as a node rather than a component. The three counts are
// argued as pictures, dots against a line, not as digits, and MCQ renders
// whatever node it is handed inside its own lettered button, so the tiles
// keep their meaning inside a standard option row. Called as a function,
// never as <RootCountTile/>: a component declared inside QuadS3 would be a
// new type on every render and would remount the options mid-deal.
function rootCountTile(n, label, col, pal) {
  return (
    <span style={{display:"flex",alignItems:"center",gap:"0.75rem",minWidth:0}}>
      <svg width="62" height="27" viewBox="0 0 70 30" aria-hidden="true"
        style={{flexShrink:0,display:"block"}}>
        <line x1={4} y1={22} x2={66} y2={22} stroke={pal.ink2} strokeWidth={1.5} opacity={0.5}/>
        {n===0 && <circle cx={35} cy={7} r={4.5} fill={col} opacity={0.85}/>}
        {n===1 && <circle cx={35} cy={22} r={5} fill={col}/>}
        {n===2 && <>
          <circle cx={20} cy={22} r={5} fill={col}/>
          <circle cx={50} cy={22} r={5} fill={col}/>
        </>}
      </svg>
      <span style={{minWidth:0}}>{label}</span>
    </span>
  )
}

function QuadS3({next, dark}) {
  const pal = P(dark)
  const [round, setRound] = useState(0)
  // The slide only needs to know which rounds are settled, not what was
  // picked in each: MCQ owns the wrong pick and leaves it on screen to be
  // retried rather than snatching it back on a timer.
  const [solvedR, setSolvedR] = useState({})
  const [done, setDone] = useState(false)
  // `swapping` holds the arena at zero opacity for the length of one fade
  // while the round actually changes. See the note on `advance` below.
  const [swapping, setSwapping] = useState(false)
  const topRef = useRef(null)
  const arenaRef = useRef(null)
  const recapRef = useRef(null)
  const later = useTimers()
  // The record line below is a three-column table on a laptop and cannot be
  // one on a phone: squeezed into 330px the equation came out as
  // "x² − 5x +…" and the Δ cell dropped onto a second line on its own,
  // trailing the divider that had been between the columns.
  const [narrow, setNarrow] = useState(typeof window!=="undefined" && window.innerWidth<620)
  useEffect(()=>{
    const f=()=>setNarrow(window.innerWidth<620)
    window.addEventListener("resize",f)
    return ()=>window.removeEventListener("resize",f)
  },[])

  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 3,
    enabled: !done,
  })

  const W=300, H=150, ox=W/2, oy=H*0.58, sc=24

  function curvePts(a,b,c) {
    const p=[]
    for(let x=-5;x<=5;x+=0.1){
      const y=a*x*x+b*x+c, px=ox+x*sc, py=oy-y*sc*0.36
      if(px>-4&&px<W+4&&py>-4&&py<H+4) p.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }
    return p.join(" ")
  }

  // 3 rounds: visual count, predict before reveal, counterintuitive case
  // Every round carries its own `eq`, the actual equation, revealed only
  // AFTER the pick so it cannot be used to compute the answer in advance. The
  // Δ value itself appears as a live colour-matched strip pinned under the
  // graph, so "positive Δ, two crossings" is something the reader sees
  // sitting next to the crossings rather than a clause in a sentence they
  // read after answering.
  //
  // The three channels must not all say the same sentence at once. The strip
  // prints Δ and what its sign means, the explanation states what happened
  // geometrically, and Pi says the thing neither of them says: why the count
  // had to be what it is.
  //
  // These rounds go through `MCQ` rather than a bespoke option row with a
  // reveal strip, and the difference is not cosmetic. A bespoke row has no
  // `HintButton`, so its hints have to sit above the options as permanent
  // italic text, readable before committing, which makes a hint free, and it
  // has no `takeaway`, so the point-first layout cannot reach it and what is
  // left is one flat line of prose with Pi talking over the top of it. The
  // hint button, the point-leads layout and the retry-without-losing-your-
  // place behaviour all already live in MCQ. What is genuinely this slide's
  // own, the count argued as a picture of dots against a line rather than as
  // a digit, survives, because MCQ renders whatever node it is handed, and
  // the geometry is written as the explanation with the kit instead of as a
  // paragraph.
  const rounds = [
    {
      eq:"x² − 5x + 4",
      a:1,b:-5,c:4, col:pal.warm,
      disc:9,
      // What the eye counted, written for the record line below rather than
      // taken off the option it was picked from: an option label is written
      // to be pressed ("2", "1, touches once") and reads as a loose digit
      // once it is standing in a row of settled facts.
      saw:L("two crossings", "due attraversamenti"),
      topic:L("Count by eye", "Conta a occhio"), flavour:"quick",
      // The opening clause said "counting crossings needs no algebra at
      // all", which is the lead card above it almost word for word ("three
      // curves, no algebra"). The only thing this line adds is the REASON
      // to count before computing, so that is all it says now.
      // The set-up here, "count first and you will have something to check
      // the algebra against later", was a reason to do the task rather than
      // part of it, and it arrived in a paler block of its own above the
      // ask. Nothing to merge it into, so it is gone.
      stuck:L("Put your finger on the curve at the far left and run it right, counting only the moments it is exactly on the line. Time spent below the line is not a meeting.", "Metti il dito sulla curva all'estrema sinistra e fallo scorrere verso destra, contando solo i momenti in cui è esattamente sulla linea. Il tempo passato sotto la linea non è un incontro."),
      // The stuck line is Pi's, and only after three wrong picks. This is
      // the one that shows at once, in the card, and it has to name the
      // slip rather than repeat the instruction.
      wrongNote:L("A curve that is above the line at both ends and below it in the middle has already been on the line twice: once on the way down and once on the way back up. Being below the line is not the same event as being on it.", "Una curva che sta sopra la linea ai due estremi e sotto in mezzo è già stata sulla linea due volte: una scendendo e una risalendo. Stare sotto la linea non è lo stesso evento di starci sopra."),
      // THE PAGE HEADING ALREADY ASKS THIS. "Look at the curve. How many
      // times does it touch the x-axis?" sits at the top of the slide, and
      // this card repeated it word for word while the two cards under it
      // each say something about their own curve. It now does the same:
      // it names which one this is and asks in the shape the others use.
      title:L("Start with this one. How many roots does it have?", "Comincia da questa. Quante radici ha?"),
      coachTip:L("Nothing here needs solving. What is being tested is whether you will trust a picture in front of you more than an equation you have not been given.", "Qui non c'è niente da risolvere. Si mette alla prova se ti fidi di più di un disegno che hai davanti che di un'equazione che non ti è stata data."),
      hint:L("Trace the curve left to right with your finger and mark every moment it is exactly on the line. How long it spends above or below the line is not what is being counted.", "Percorri la curva da sinistra a destra con il dito e segna ogni momento in cui è esattamente sulla linea. Quanto tempo passa sopra o sotto la linea non è quello che si conta."),
      correct:2,
      opts:[{n:0,label:"0"},{n:1,label:"1"},{n:2,label:"2"}],
      // One note per option, in the order written above. Zero and one are two
      // different misreadings of the same picture, so one shared line would
      // have to be vague enough to fit both.
      wrongNotes:[
        L("The curve is below the line in the middle of the picture and above it at both ends. Nought meetings would need it to stay on one side the whole way across.", "La curva è sotto la linea in mezzo al disegno e sopra ai due estremi. Zero incontri richiederebbero che restasse da una parte per tutto il percorso."),
        L("One meeting is the case where the curve grazes the line and turns back. This one goes through, spends a stretch on the far side, and comes back through: two separate moments.", "Un incontro solo è il caso in cui la curva sfiora la linea e torna indietro. Questa la attraversa, passa un tratto dall'altra parte, e la riattraversa: due momenti separati."),
        null,
      ],
      takeaway:L(<>A parabola that is above the axis somewhere and below it somewhere else has already crossed twice: once on the way down, once on the way back. Both arms travel the same way, so there is no third option.</>, <>Una parabola che sta sopra l'asse da qualche parte e sotto da qualche altra lo ha già attraversato due volte: una scendendo, una risalendo. I due bracci vanno nella stessa direzione, quindi non c'è una terza possibilità.</>),
      // The takeaway above already makes the crossing argument. Saying it
      // again as two steps and a third time as a note was the same sentence
      // three times; what is left is the part the takeaway does not carry.
      explanation:<>
        <ExNote dark={dark} accent={pal.warm} label={L("Notice what you did not do", "Nota cosa non hai fatto")}>
          {L(<>The crossings are at <strong>x = 1</strong> and <strong>x = 4</strong>, and you never
          solved <strong>x² − 5x + 4 = 0</strong> to find them. The equation turned up afterwards,
          agreeing with a count you had already made.</>, <>Gli attraversamenti sono in <strong>x = 1</strong> e <strong>x = 4</strong>, e non hai mai
          risolto <strong>x² − 5x + 4 = 0</strong> per trovarli. L'equazione è arrivata dopo,
          d'accordo con un conteggio che avevi già fatto.</>)}
        </ExNote>
      </>,
    },
    {
      eq:"x² − 4x + 4",
      a:1,b:-4,c:4, col:pal.sand,
      disc:0,
      saw:L("one touch", "un contatto"),
      topic:L("The awkward one", "Quella scomoda"), flavour:"predict",
      // THE SET-UP AND THE ASK ARE ONE BLOCK NOW. Simone: "uniscilo in
      // un'unica scritta compatta ... voglio che la compatti alla domanda e
      // che la scrivi come la stessa". A fact the question runs on is part
      // of the question.
      stuck:L("Zero would mean the curve never reaches the line, and the vertex is sitting on it. Two would mean it is on the line in two separate places. Check how many places there actually are.", "Zero vorrebbe dire che la curva non raggiunge mai la linea, e il vertice ci sta sopra. Due vorrebbe dire che è sulla linea in due punti separati. Controlla quanti punti ci sono davvero."),
      wrongNote:L("The vertex is sitting on the line, so the curve does meet it. Now look to the left and to the right of that point: the curve is above the line everywhere else, so there is nowhere for a second meeting to happen.", "Il vertice sta sulla linea, quindi la curva la incontra. Ora guarda a sinistra e a destra di quel punto: dappertutto altrove la curva sta sopra la linea, quindi non c'è nessun posto per un secondo incontro."),
      title:L("The last one crossed cleanly at two whole numbers. This one has its vertex sitting exactly on the axis. How many roots?", "La precedente attraversava netta in due numeri interi. Questa ha il vertice esattamente sull'asse. Quante radici?"),
      coachTip:L("Count the places, not the directions. A meeting and a crossing are not automatically the same event.", "Conta i punti, non le direzioni. Un incontro e un attraversamento non sono automaticamente lo stesso evento."),
      hint:L("Find the lowest point of the curve, then find the axis. Now ask whether the curve is anywhere else on that line, to the left or to the right of that point.", "Trova il punto più basso della curva, poi trova l'asse. Ora chiediti se la curva sta su quella linea in qualche altro punto, a sinistra o a destra di quello."),
      correct:1,
      opts:[{n:0,label:L("0, never touches", "0, non tocca mai")},{n:1,label:L("1, touches once", "1, tocca una volta")},{n:2,label:L("2, crosses twice", "2, attraversa due volte")}],
      wrongNotes:[
        L("The lowest point of the curve is sitting ON the line, so there is one moment of contact. Never touching is the case where the whole curve stays clear of it.", "Il punto più basso della curva sta SULLA linea, quindi c'è un momento di contatto. Non toccare mai è il caso in cui tutta la curva ne resta lontana."),
        null,
        L("Two meetings need the curve to be on the far side of the line somewhere between them. The vertex is the lowest this curve ever gets and it is already on the line, so there is no far side to get to.", "Due incontri richiedono che tra loro la curva stia dall'altra parte della linea. Il vertice è il punto più basso che questa curva raggiunga ed è già sulla linea, quindi non c'è un'altra parte da raggiungere."),
      ],
      takeaway:L(<>The vertex is the only point that can sit on the axis without the curve passing through, and that is exactly what a single repeated root looks like.</>, <>Il vertice è l'unico punto che può stare sull'asse senza che la curva lo attraversi, ed è esattamente così che appare una radice doppia.</>),
      explanation:<>
        <ExNote dark={dark} accent={pal.sand} label={L("Why it counts as one and not as none", "Perché conta come una e non come nessuna")}>
          {L(<>Sitting the vertex on the axis means the curve never reaches the far side, so the two
          crossings slide together into <strong>one</strong>, at x = 2. It does meet the line, so
          this is not the empty case: x² − 4x + 4 is <strong>(x − 2)²</strong>, the same bracket
          twice where there are normally two different ones.</>, <>Con il vertice sull'asse la curva non raggiunge mai l'altra parte, quindi i due
          attraversamenti scivolano insieme in <strong>uno</strong>, in x = 2. La linea la incontra, quindi
          non è il caso vuoto: x² − 4x + 4 è <strong>(x − 2)²</strong>, la stessa parentesi
          due volte dove di solito ce ne sono due diverse.</>)}
        </ExNote>
      </>,
    },
    {
      eq:"−x² + 3",
      a:-1,b:0,c:3, col:pal.sage,
      disc:12,
      saw:L("two crossings", "due attraversamenti"),
      topic:L("Upside down", "Capovolta"), flavour:"trap",
      // THE SET-UP AND THE ASK ARE ONE BLOCK NOW. Simone: "uniscilo in
      // un'unica scritta compatta ... voglio che la compatti alla domanda e
      // che la scrivi come la stessa". A fact the question runs on is part
      // of the question.
      stuck:L("Cover the top of the picture with your hand so the direction the arms point is hidden. Count the meetings from what is left, then uncover it and ask whether the direction changed the count.", "Copri la parte alta del disegno con la mano, così la direzione dei bracci resta nascosta. Conta gli incontri da quello che resta, poi scoprila e chiediti se la direzione ha cambiato il conteggio."),
      wrongNote:L("Which way the arms point is not the thing that decides. The vertex has not moved, it is at (0, 3), above the axis, and the arms now run downward from it. Ask where arms running down from a point above the line are forced to end up.", "Non è la direzione dei bracci a decidere. Il vertice non si è mosso, è in (0, 3), sopra l'asse, e adesso i bracci scendono da lì. Chiediti dove sono costretti ad arrivare dei bracci che scendono da un punto sopra la linea."),
      title:L("The first two opened upward and nothing else has changed. This one opens downward. How many roots does it have?", "Le prime due si aprivano verso l'alto e nient'altro è cambiato. Questa si apre verso il basso. Quante radici ha?"),
      coachTip:L("Two things about this curve changed at once. Decide which of them the axis actually cares about.", "Di questa curva sono cambiate due cose insieme. Decidi quale delle due interessa davvero all'asse."),
      hint:L("Cover the top of the picture with your hand so you cannot see which way the arms point. Count the meetings with the line from whatever is left.", "Copri la parte alta del disegno con la mano, così non vedi dove puntano i bracci. Conta gli incontri con la linea da quello che resta."),
      correct:2,
      opts:[{n:0,label:L("0, opens down, so none", "0, si apre in giù, quindi nessuna")},{n:1,label:"1"},{n:2,label:L("2, crosses twice", "2, attraversa due volte")}],
      wrongNotes:[
        L("Opening downward decides where the arms END UP, not whether they cross on the way. The vertex is at (0, 3), above the line, and arms running down from above it have to pass through it.", "Aprirsi verso il basso decide dove FINISCONO i bracci, non se attraversano l'asse strada facendo. Il vertice è in (0, 3), sopra la linea, e dei bracci che scendono da lì devono attraversarla."),
        L("One meeting means grazing and turning back, which happens only when the vertex is on the line. This vertex is a clear 3 above it, so the curve reaches the line already moving and goes straight through, once on each side.", "Un incontro solo vuol dire sfiorare e tornare indietro, e succede solo quando il vertice è sulla linea. Questo vertice sta ben 3 sopra, quindi la curva arriva alla linea già in movimento e la attraversa dritta, una volta per lato."),
        null,
      ],
      // EIGHTY-NINE WORDS IS NOT A TAKEAWAY. This was the whole argument
      // written out in the one place that is supposed to hold the single
      // line worth carrying off the slide, which makes it the line nobody
      // carries off. The argument moves down into the explanation, where
      // there is room for it; what stays here is the claim.
      takeaway:L(<>Which way a parabola opens never settles the root count by itself. The direction of the arms and the side of the axis the vertex sits on decide it together, and neither one alone.</>, <>Da che parte si apre una parabola non decide mai da solo il numero di radici. La direzione dei bracci e il lato dell'asse su cui sta il vertice lo decidono insieme, e nessuno dei due da solo.</>),
      // The reason leads, not the comparison. Opening with the two-row
      // contrast leaves the reader to work out for themselves why the rows
      // have to move together, when the answer is a single visible minus
      // sign. Stated first, the rows then read as the same flip twice.
      explanation:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.6rem"}}>
          {L(<>Here b is 0, so Δ is nothing but <strong>−4ac</strong>, with a sitting inside it behind a
          minus sign. Turn a over and Δ turns over with it.</>, <>Qui b vale 0, quindi Δ non è altro che <strong>−4ac</strong>, con a dentro dietro un
          segno meno. Capovolgi a e Δ si capovolge con lui.</>)}
        </div>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"a: +1 → −1", read:L("turns the curve over, x² + 3 becoming −x² + 3, arms up to arms down.", "capovolge la curva, x² + 3 diventa −x² + 3, bracci in su diventano bracci in giù.") },
          { term:L("the vertex: (0, 3) → (0, 3)", "il vertice: (0, 3) → (0, 3)"), read:L("does not move at all. Only the direction the arms leave it in has changed.", "non si muove affatto. È cambiata solo la direzione in cui i bracci lo lasciano.") },
          { term:"Δ: −12 → +12", read:L("turns the count over too, the same flip read as crossings, none becoming two.", "capovolge anche il conteggio, lo stesso ribaltamento letto come attraversamenti, nessuno diventa due."), color:pal.warmT },
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label={L("Why this is the point", "Perché è questo il punto")}>
          {/* The closing sentence here, "the arms and the side the vertex
              sits on only ever decide together", is word for word the
              takeaway printed a few centimetres below it. The example is
              what this card has that the takeaway cannot: two curves with
              the same arms and opposite answers. So it keeps the example and
              lets the takeaway say the rule. */}
          {L(<>x² + 3 genuinely does miss the axis, so the instinct is not stupid: it reads the arms.
          Move the vertex instead, to −x²−3, and the same downward arms miss completely.</>, <>x² + 3 manca davvero l'asse, quindi l'istinto non è stupido: legge i bracci.
          Sposta invece il vertice, in −x²−3, e gli stessi bracci rivolti in giù lo mancano del tutto.</>)}
        </ExNote>
      </>,
    },
  ]

  const cur = rounds[round]
  const curSolved = !!solvedR[round]

  function rootXs(rnd) {
    const {a,b,disc} = rnd
    if(disc<0) return []
    const sqD=Math.sqrt(Math.abs(disc))
    return disc===0 ? [ox+(-b/(2*a))*sc]
      : [ox+((-b+sqD)/(2*a))*sc, ox+((-b-sqD)/(2*a))*sc]
  }
  // The root dots and the Δ strip wait for the round to actually be solved,
  // not for any pick. MCQ leaves a wrong pick standing so it can be retried,
  // so painting them on any pick would put the answer on the graph while the
  // question is still open.
  const rXs = curSolved ? rootXs(cur) : []

  // FOUR THINGS USED TO MOVE AT ONCE. Pressing Next changed the round in
  // place: a record line appeared at the top and pushed everything down, the
  // arena slid in from the right, the solved explanation underneath vanished
  // so the page lost most of its height, and 80ms later the scroll jumped.
  // Nothing was wrong with any one of them and together they were impossible
  // to follow. Now it is three beats in order, and only one of them is
  // visible: the arena fades out where it stands, the round changes and the
  // page is re-anchored on the arena while nothing is showing, and the new
  // curve fades in at the place the eye is already looking.
  function advance() {
    if(swapping) return
    if(round<rounds.length-1){
      playSound("tick")
      setSwapping(true)
      later(()=>{
        setRound(r=>r+1)
        setSwapping(false)
        later(()=>arenaRef.current?.scrollIntoView({behavior:"instant",block:"start"}),0)
      },210)
    } else finish()
  }

  // The same principle for the last round. The three curves fold up into the
  // three record lines they have each already earned, the arena goes, and the
  // pattern opens directly underneath them. Appending it below a solved arena
  // put it under a screenful of answered question, so the button looked like
  // it had done nothing at all.
  function finish() {
    setDone(true)
    playSound("discover")
    later(()=>recapRef.current?.scrollIntoView({behavior:"instant",block:"start"}),0)
  }

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* One of the five introductions this chapter was missing. See the
        note on the first of them, in QuadS1. */}
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:L("Hands off the algebra for this one.", "Giù le mani dall'algebra, per questa.") },
    ]}/>
    <div ref={topRef}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={L("Reading Roots by Eye", "Leggere le radici a occhio")} eyebrowColor={pal.warm}>
        {L("Counting the answers is a far easier job than finding them.", "Contare le risposte è un lavoro molto più facile che trovarle.")}
      </SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>Here are three curves you have never seen, dealt without warning. Count the crossings
        on each one by eye, with no algebra and no help.</>, <>Ecco tre curve che non hai mai visto, date senza preavviso. Conta gli attraversamenti
        di ognuna a occhio, senza algebra e senza aiuto.</>)}
      </div>
    </motion.div>

    {/* Rules 1, 4 and 5. One lead line, and the payoff, Δ with its
        actual value, arrives pinned under the very first graph the moment the
        first answer lands. A paragraph narrating the exercise and promising
        the pattern a name for later holds the payoff back for nothing. */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2}}
      className="kaus-cardx" style={{borderLeft:`5px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        borderRadius:"0 14px 14px 0",padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5}}>
        {L("Three curves, no algebra. Your eye is enough for all three.", "Tre curve, niente algebra. Per tutte e tre basta il tuo occhio.")}
      </div>
    </motion.div>

    {/* A wrong pick does not erase itself after a second, so there is no
        "answered wrongly" state to paint red here. A bar is either settled or
        it is the one the reader is on. */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {rounds.map((_,i)=>(
        <div key={i} style={{flex:1,height:4,borderRadius:2,
          background:solvedR[i]?pal.sage:i===round?pal.sand:pal.bdr,
          transition:"background 0.3s"}}/>
      ))}
    </div>

    {/* The rounds used to replace one another, so by the third curve the two
        it is explicitly contrasted against ("The first two opened upward")
        were no longer anywhere on the page. Each settled round leaves this
        line behind: the equation it was, what the eye counted, and the Δ
        that agreed. The comparison the slide is built on stays readable. */}
    {rounds.some((_,i)=>(i<round||done)&&solvedR[i])&&<div ref={recapRef} style={{marginBottom:"0.9rem"}}>
      {/* This heading and the two column labels under it were set at
          0.78rem, the smallest type on the slide, on the one block the slide
          is built to produce. Simone: "le scritte devono essere sempre
          chiare, leggibili e con valore". */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sand, dark),
        marginBottom:"0.5rem"}}>
        {done?L("The three of them, side by side", "Tutte e tre, una accanto all'altra"):L("Settled so far", "Risolte finora")}
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {rounds.map((r,i)=>((i<round||done)&&solvedR[i])?(
          <motion.div key={i} initial={{opacity:0}} animate={{opacity:1}}
            transition={{duration:0.3,ease:"easeOut"}}
            style={{display:"flex",flexDirection:narrow?"column":"row",alignItems:"stretch",
              borderRadius:12,overflow:"hidden",borderWidth:"1px 1px 1px 4px",borderStyle:"solid",
              borderColor:`${r.col}44 ${r.col}44 ${r.col}44 ${r.col}`,
              background:dark?`${r.col}10`:`${r.col}08`}}>
            <div style={{flex:narrow?"0 0 auto":"1 1 120px",minWidth:0,padding:"0.5rem 0.8rem",
              display:"flex",alignItems:"center",gap:"0.55rem"}}>
              <span style={{flex:"0 0 auto",width:20,height:20,borderRadius:"50%",
                borderWidth:1.5,borderStyle:"solid",borderColor:r.col,color:TXT(r.col, dark),
                fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
                display:"inline-flex",alignItems:"center",justifyContent:"center"}}>{i+1}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:TXT(r.col, dark),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                {r.eq}
              </span>
            </div>
            {/* The two facts the round produced, each under its own name,
                travelling together. The point of the line is that these two
                columns agree, and they could not be seen to agree while they
                were three unlabelled spans running into one another in a row.
                Their widths are fixed rather than taken from their text:
                "two crossings" and "one touch" are different lengths, and
                columns sized to fit them put the three Δ values at three
                different places down the page. */}
            <div style={{display:"flex",flex:"0 0 auto",
              borderWidth:narrow?"1px 0 0 0":"0",borderStyle:"solid",borderColor:`${r.col}33`}}>
              <div style={{flex:narrow?"1 1 0":"0 0 134px",minWidth:0,padding:"0.35rem 0.85rem",
                borderWidth:narrow?"0":"0 0 0 1px",borderStyle:"solid",borderColor:`${r.col}33`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>{L("Your eye", "Il tuo occhio")}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.35,whiteSpace:"nowrap"}}>{r.saw}</div>
              </div>
              <div style={{flex:narrow?"0 0 86px":"0 0 62px",padding:"0.35rem 0.85rem",
                borderWidth:"0 0 0 1px",borderStyle:"solid",borderColor:`${r.col}33`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>Δ</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                  color:TXT(r.col, dark),lineHeight:1.35}}>{r.disc}</div>
              </div>
            </div>
          </motion.div>
        ):null)}
      </div>
    </div>}

    {/* The round used to arrive on a spring from twelve pixels to the right
        while a record line was appearing above it and the page was losing the
        height of a solved question below it. It fades, in place, alone. */}
    {!done && <motion.div ref={arenaRef} key={round} initial={{opacity:0}}
      animate={{opacity:swapping?0:1}} transition={{duration:0.21,ease:"easeOut"}}>

      {/* The round's question lives in the question card of the arena below,
          next to the hint button and the options that answer it, rather than
          as a 1.65rem line of its own up here with the options a long way
          beneath and nothing marking where the reading stops and the test
          starts. What stays above the picture is the one instruction the
          picture needs: look, do not calculate. */}
      {!curSolved && (
        <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(cur.col, dark),
            background:dark?`${cur.col}22`:`${cur.col}12`,border:`1.5px solid ${cur.col}`,
            borderRadius:20,padding:"0.4rem 1rem"}}>
            <motion.span animate={{opacity:[1,0.35,1]}} transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>👁</motion.span>
            {L("Just look", "Guarda e basta")}
          </div>
        </div>
      )}

      <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:16,
        border:`2px solid ${cur.col}`,padding:"0.8rem",marginBottom:"0.9rem",
        boxShadow:`0 6px 20px ${cur.col}30`}}>
        {/* The task on this slide is to look and count, so a label that
            counted would be the answer handed over. What the eye actually
            receives is two facts, which way the arms point and where the
            turning point sits relative to the axis, and the count is the
            inference the reader is here to make. The label gives exactly
            those two facts, and the dots only once the round is solved, the
            same moment they appear on screen. */}
        <svg role="img" aria-label={(()=>{
            const up=cur.a>0, vy=cur.c-cur.b*cur.b/(4*cur.a)
            const where=Math.abs(vy)<1e-9?L("resting exactly on the axis", "appoggiato esattamente sull'asse")
              :vy<0?L("below the axis", "sotto l'asse"):L("above the axis", "sopra l'asse")
            const seen=L(`A parabola on a numbered frame. It opens ${up?"upward":"downward"}, and its ${up?"lowest":"highest"} point is ${where}.`, `Una parabola su una griglia numerata. Si apre verso ${up?"l'alto":"il basso"}, e il suo punto più ${up?"basso":"alto"} è ${where}.`)
            if(!curSolved) return seen
            const roots=cur.disc<0?[]:cur.disc===0?[-cur.b/(2*cur.a)]
              :[(-cur.b-Math.sqrt(cur.disc))/(2*cur.a),(-cur.b+Math.sqrt(cur.disc))/(2*cur.a)]
            const said=roots.map(r=>say(r,2)).join(L(" and ", " e "))
            return `${seen} ${roots.length===0?L("Nothing is marked on the axis, because the curve never reaches it.", "Sull'asse non è segnato niente, perché la curva non lo raggiunge mai.")
              :roots.length===1?L(`One filled dot marks the single place it meets the axis, at x equals ${said}.`, `Un punto pieno segna l'unico posto in cui incontra l'asse, in x uguale a ${said}.`)
              :L(`Two open dots mark where it crosses the axis, at x equals ${said}.`, `Due punti vuoti segnano dove attraversa l'asse, in x uguale a ${said}.`)}`
          })()}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",minHeight:240}}>
          {/* The first round's reveal names the roots ("at x=1 and x=4"), so
              the plot carries the same numbered frame the rest of the module
              uses and those two values are something to read off rather than
              take on trust. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.36} dark={dark} part="lines"/>
          <motion.polyline key={round}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.6,ease:"easeOut"}}
            points={curvePts(cur.a,cur.b,cur.c)}
            fill="none" stroke={cur.col} strokeWidth={3} strokeLinecap="round"/>
          {rXs.map((rx,i)=>(
            <motion.circle key={i} cx={rx} cy={oy} r={7}
              fill={cur.disc===0?cur.col:"#fff"} stroke={cur.col} strokeWidth={2.5}
              initial={{scale:0}} animate={{scale:1}}
              transition={{delay:0.3+i*0.1,type:"spring",stiffness:400}}/>
          ))}
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.36} dark={dark} bg={dark?"#0e0c08":"#faf7f2"} part="labels"/>
        </svg>

        {/* Rules 3 and 4: the equation and its Δ, pinned right under the
            picture they describe, in the same colour as the curve and the
            root dots. Held back until the pick lands so it can never give the
            count away in advance (the beforeEq/afterEq rule from the
            propagation standard). */}
        {curSolved && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{type:"spring",stiffness:300,damping:22}}
            style={{marginTop:"0.7rem",padding:"0.7rem 0.9rem",borderRadius:12,
              border:`1.5px solid ${cur.col}`,background:dark?`${cur.col}1a`:`${cur.col}10`,
              display:"flex",alignItems:"center",justifyContent:"center",
              gap:"0.6rem",flexWrap:"wrap"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>
              {cur.eq}
            </span>
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>Δ =</span>
            <motion.span initial={{scale:1.35}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                fontWeight:800,color:TXT(cur.col, dark)}}>
              {cur.disc}
            </motion.span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(cur.col, dark)}}>
              {cur.disc>0?L("positive, so 2 roots", "positivo, quindi 2 radici"):cur.disc===0?L("zero, so 1 root", "zero, quindi 1 radice"):L("negative, so 0 roots", "negativo, quindi 0 radici")}
            </span>
          </motion.div>
        )}
      </div>

      {/* The round's question, its hint, its point and its working, all
          inside the arena every other question in the module uses. Each
          option is a little picture of dots against a line, handed to MCQ as
          a node, so the reader is choosing between three relationships a
          curve can have with the axis rather than between three digits. `key`
          is on the wrapper above, so a new round mounts a fresh MCQ and the
          previous answer does not carry across. */}
      <MCQ dark={dark} accent={cur.col} topic={cur.topic} flavour={cur.flavour}
coachTip={cur.coachTip}
        prompt={cur.title}
        options={cur.opts.map(({n,label})=>rootCountTile(n,label,cur.col,pal))}
        correct={cur.correct}
        hint={cur.hint} wrongNote={cur.wrongNote}
        wrongNotes={cur.wrongNotes}
        takeaway={cur.takeaway}
        explanation={cur.explanation}
        onAnswer={(right)=>{ if(right) pi.clearWrong(); else pi.bumpWrong(cur.stuck) }}
        onDone={()=>setSolvedR(s=>({...s,[round]:true}))}/>

      {curSolved && (
        <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.9rem"}}>
          {round<rounds.length-1 ? (
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2,background:dark?`${cur.col}22`:`${cur.col}14`,boxShadow:`0 4px 14px ${cur.col}40`}} onClick={advance}
              style={{padding:"0.6rem 1.4rem",background:"transparent",
                border:`2px solid ${cur.col}`,borderRadius:9,color:TXT(cur.col, dark),
                fontSize:"1.03rem",fontWeight:700,cursor:"pointer"}}>
              {L("Next →", "Avanti →")}
            </motion.button>
          ) : (
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.sage}55`}} onClick={finish}
              style={{padding:"0.6rem 1.4rem",background:pal.sageF,border:"none",
                borderRadius:9,color:"#fff",fontSize:"1.03rem",fontWeight:700,cursor:"pointer"}}>
              {L("See the pattern →", "Vedi lo schema →")}
            </motion.button>
          )}
        </motion.div>
      )}
    </motion.div>}

    {/* WHERE THE EYE ALREADY IS. This block arrived with an 8px rise and a
        two-tenths delay, underneath a solved arena a screenful tall, so the
        button that summons it looked like it had done nothing. `finish` takes
        the arena away and re-anchors the page on the record lines, and this
        opens straight into the space that leaves, on a plain fade. */}
    {done && (
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.25}}>
        {/* Rule 5: four beats, the name, the three cases and the direction
            caveat, need four pieces and not one paragraph carrying all of
            them. A lead line, the formula at hero size, and a card per case
            in the case's own colour, matching the Δ strips the reader just
            watched. */}
        <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
          border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
            {L(<>At the scrubber you watched Δ move under your hand. Here you never computed it once,
            and the three lines above show it agreeing with your eye every time. Δ is what your
            eye was reading.</>, <>Con il cursore hai visto Δ muoversi sotto la tua mano. Qui non l'hai mai calcolato,
            e le tre righe sopra lo mostrano d'accordo con il tuo occhio ogni volta. Δ è quello che il tuo
            occhio stava leggendo.</>)}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(110px, 100%),1fr))",gap:"0.5rem"}}>
            {[
              {sign:"Δ > 0",col:pal.warm,what:L("two crossings", "due attraversamenti")},
              {sign:"Δ = 0",col:pal.sand,what:L("one tangent touch", "un contatto tangente")},
              {sign:"Δ < 0",col:pal.sage,what:L("never reaches it", "non lo raggiunge mai")},
            ].map(({sign,col,what})=>(
              <div key={sign} style={{borderRadius:12,padding:"0.65rem 0.5rem",textAlign:"center",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:TXT(col, dark)}}>{sign}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.4,marginTop:"0.2rem"}}>{what}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,fontWeight:700,
            lineHeight:1.45,marginTop:"0.9rem",textAlign:"center"}}>
            {L(<>Which way it opens doesn’t matter.{" "}
            <span style={{color:pal.sandT}}>Only Δ decides.</span></>, <>Da che parte si apre non conta.{" "}
            <span style={{color:pal.sandT}}>Decide solo Δ.</span></>)}
          </div>
          {/* Rules 1 and 3. The point worth carrying off this slide is WHY
              one number can do this and what it buys: Δ is built from a, b
              and c alone, so it answers "how many solutions" for equations
              that could not be solved by hand at all. That is the reason it
              is worth having, it is not something the three cases say by
              themselves, and without it a strong student has nothing to write
              down beyond the three cases. */}
          <div style={{marginTop:"0.9rem",paddingTop:"0.9rem",borderTop:`1px solid ${pal.sand}55`}}>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
              {L(<>Δ is assembled out of <b style={{color:pal.warmT}}>a</b>, <b style={{color:pal.sageT}}>b</b>{" "}
              and <b style={{color:pal.sandT}}>c</b> and nothing else, which is why counting the roots
              is <b style={{color:pal.sandT}}>a separate, easier job</b> than finding them.</>, <>Δ è costruito con <b style={{color:pal.warmT}}>a</b>, <b style={{color:pal.sageT}}>b</b>{" "}
              e <b style={{color:pal.sandT}}>c</b> e nient'altro, ed è per questo che contare le radici
              è <b style={{color:pal.sandT}}>un lavoro separato e più facile</b> che trovarle.</>)}
            </div>
            <div style={{fontSize:"1.3rem",fontWeight:600,color:TXT(pal.sand, dark),lineHeight:1.75,marginTop:"0.55rem"}}>
              {L(<>So you can answer “does this even have a solution” for an equation with coefficients
              far too ugly to factor, in one subtraction, before committing to any work at all.</>, <>Quindi puoi rispondere a “ha almeno una soluzione” per un'equazione con coefficienti
              troppo brutti da scomporre, con una sottrazione, prima di impegnarti in qualsiasi lavoro.</>)}
            </div>
          </div>
        </div>
        <LevelBadge dark={dark} label={L("Δ: see it before you compute it", "Δ: vederlo prima di calcolarlo")}/>
        <Next dark={dark} onClick={next} label={L("Where those roots hide in the equation →", "Dove si nascondono quelle radici nell'equazione →")}/>
      </motion.div>
    )}
  </>
}

function QuadS4({next, dark}) {
  const pal = P(dark)
  const [played, setPlayed] = useState(false)
  // The question after the proof is asked for, not delivered with it.
  const [asked, setAsked] = useState(false)
  // q1Done tracks only whether the reader has moved past the question,
  // not which option they chose or whether it was right. The shared MCQ owns
  // that: it explains either way and the reader taps Continue themselves.
  const [q1Done, setQ1Done] = useState(false)

  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 3,
    enabled: played,
  })

  // No CoachTakeover popup: this mounts inline where the trigger button sits.
  // It is grounded in a real worked example (x²−5x+6=0, roots 2 and 3) so
  // `live()` below can show a genuine numeric check for whichever option the
  // puck is currently over, instead of four abstract letters with nothing to
  // compute until the very end.
  // Shared between this slide's questions (see MCQ's
  // note on the shared ref pair) so the two questions never echo each other's
  // reaction line.
  const sharedCorrectMsgRef = useRef(-1)
  const sharedWrongMsgRef = useRef(-1)

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* One of the five introductions this chapter was missing. See the
        note on the first of them, in QuadS1. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:L("Drag the two roots around, and keep one eye on the equation underneath them.", "Trascina in giro le due radici, e tieni un occhio sull'equazione sotto di loro.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow={L("Vieta’s Formulas", "Le formule di Viète")} eyebrowColor={pal.sage}>
        {L("The answers were inside the equation all along.", "Le risposte erano dentro l'equazione fin dall'inizio.")}
      </SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>The roots of an equation and the numbers written inside it are not two separate things
        that happen to agree. They are{" "}
        <b style={{color:pal.sageT}}>the same information, written twice</b>, and once you can
        read the translation you can go either way: roots from the numbers, or numbers from the
        roots.</>,
        <>Le radici di un'equazione e i numeri scritti dentro di lei non sono due cose separate
        che per caso vanno d'accordo. Sono{" "}
        <b style={{color:pal.sageT}}>la stessa informazione, scritta due volte</b>, e una volta che sai
        leggere la traduzione puoi andare in entrambe le direzioni: dalle radici ai numeri, o dai numeri alle
        radici.</>)}
      </div>
    </motion.div>

    {/* Frame the discovery BEFORE handing over the controls: the tease
        comes first, the instruction to drag comes second, the way a teacher
        sets up an exercise instead of just saying "play". */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`5px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        borderRadius:"0 14px 14px 0",padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      {/* The claim made here is the reverse of the obvious one, and it
          is both honest and the more surprising of the two: b and c are never
          touched, yet they are already decided the moment the two roots are
          placed. That is what the playground shows. Promising instead that
          "something about the pair refuses to change" while every number on
          screen moves reads as a riddle with no answer. */}
      {/* The promise comes first and the instruction follows it, naming the
          two things that will move on their own. With the tease as the only
          framing, the reader arrives at a four-marker picture with no idea
          what to do or what to watch. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,fontWeight:500}}>
        {L(<>You are about to set <strong style={{color:pal.sandT}}>b</strong> and{" "}
        <strong style={{color:pal.ink}}>c</strong> without ever touching them.</>, <>Stai per fissare <strong style={{color:pal.sandT}}>b</strong> e{" "}
        <strong style={{color:pal.ink}}>c</strong> senza mai toccarli.</>)}
      </div>
      <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.7,marginTop:"0.35rem"}}>
        {L(<>Drag the two roots anywhere along the x-axis. Two other marks follow them
        on their own: a <b style={{color:pal.sandT}}>dashed line</b> and the point
        where the curve <b style={{color:pal.ink}}>crosses the y-axis</b>. Those two
        are b and c.</>,
        <>Trascina le due radici dove vuoi lungo l'asse x. Altri due segni le seguono
        da soli: una <b style={{color:pal.sandT}}>linea tratteggiata</b> e il punto
        in cui la curva <b style={{color:pal.ink}}>attraversa l'asse y</b>. Quei due
        sono b e c.</>)}
      </div>
    </motion.div>

    <VietaPlayground dark={dark} onPlay={()=>{
      if(!played){
        setPlayed(true)
        playSound("discover")
        // Pi names the mechanism rather than repeating the slide's own lead
        // line word for word: a spoken copy of a sentence already on screen
        // adds nothing and talks over the reading of it.
        coachSay("correct",L("The dashed line tracks the sum of your two roots and the dot tracks their product. b and c are read straight off those two.", "La linea tratteggiata segue la somma delle tue due radici e il punto segue il loro prodotto. b e c si leggono direttamente da quei due."))
      }
    }}/>

    {played && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* Rules 3 and 5. The expansion IS the proof of Vieta, so it reads as
            the proof: one line of algebra at hero size with the two pieces
            coloured to match the cards they become, the comparison stated
            under it, and the historical note kept to a chip, where an aside
            belongs. As a clause at 1.1rem in the middle of a five line block
            under that aside, the proof is invisible. */}
        <div className="kaus-cardx" style={{padding:"1.15rem 1.3rem",borderRadius:16,marginBottom:"0.9rem",
          background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",
          border:`2px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.8rem"}}>
            {L(<>Two roots, and the whole equation was already decided. It falls out of{" "}
            <span style={{color:pal.sandT}}>one multiplication</span>.</>, <>Due radici, e tutta l'equazione era già decisa. Viene fuori da{" "}
            <span style={{color:pal.sandT}}>una moltiplicazione</span>.</>)}
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.4rem, 5.5vw, 2rem)",fontWeight:700,letterSpacing:"-0.015em",
            color:pal.ink,lineHeight:1.35,marginBottom:"0.75rem"}}>
            (x − x₁)(x − x₂) = x² <span style={{color:pal.sageT}}>− (x₁+x₂)</span>x{" "}
            <span style={{color:pal.warmT}}>+ x₁x₂</span>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {L(<>Line that up against <b>x² + bx + c</b> term by term. The x-coefficient has to be{" "}
            <b style={{color:pal.sageT}}>−(x₁+x₂)</b> and the constant has to be{" "}
            <b style={{color:pal.warmT}}>x₁x₂</b>, because two expressions of this
            shape that agree for every x agree term by term. There is nothing left to prove.</>,
            <>Mettila accanto a <b>x² + bx + c</b> termine per termine. Il coefficiente di x deve essere{" "}
            <b style={{color:pal.sageT}}>−(x₁+x₂)</b> e il termine noto deve essere{" "}
            <b style={{color:pal.warmT}}>x₁x₂</b>, perché due espressioni di questa
            forma che coincidono per ogni x coincidono termine per termine. Non resta niente da dimostrare.</>)}
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",marginTop:"0.75rem",
            padding:"0.3rem 0.8rem",borderRadius:999,border:`1.5px solid ${pal.sand}`,
            background:dark?`${pal.sand}1c`:`${pal.sand}12`}}>
            <span style={{fontSize:"1.12rem"}}>📜</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.sandT}}>
              {L("Vieta saw this in 1591", "Viète lo vide nel 1591")}
            </span>
          </div>
        </div>

        {/* Two formula cards */}
        <div style={{display:"flex",gap:"0.8rem",marginBottom:"1rem"}}>
          {[
            {title:L("➕ Sum of roots", "➕ Somma delle radici"),formula:"x₁+x₂ = −b/a",col:pal.sage,
             why:L("the x term of the expansion is −(x₁+x₂)", "il termine in x dello sviluppo è −(x₁+x₂)")},
            {title:L("✖️ Product of roots", "✖️ Prodotto delle radici"),formula:"x₁·x₂ = c/a",col:pal.warm,
             why:L("the constant term of the expansion is x₁x₂", "il termine noto dello sviluppo è x₁x₂")},
          ].map(({title,formula,col,why},i)=>(
            <motion.div key={i} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
              whileHover={{y:-3,boxShadow:`0 8px 22px ${col}35`}}
              transition={{delay:0.2+i*0.15}}
              style={{flex:1,background:dark?`${col}18`:`${col}0d`,
                border:`2px solid ${col}`,borderRadius:12,padding:"1rem",textAlign:"center",
                boxShadow:`0 3px 14px ${col}22`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT(col, dark),
                textTransform:"uppercase",letterSpacing:"0.1em",fontWeight:800,marginBottom:"0.6rem"}}>
                {title}
              </div>
              {/* TWO CARDS SIDE BY SIDE LEAVE 114px EACH, and at a flat 2rem
                  "x₁+x₂ = −b/a" needs 165, so both formulas broke after the
                  equals sign. They are the point of the cards: they hold one
                  line. */}
              <div className="kaus-nowrap-wide"
                style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.12rem,5.4vw,2rem)",
                fontWeight:700,color:pal.ink,marginBottom:"0.5rem",lineHeight:1.2}}>
                {formula}
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.55}}>{why}</div>
            </motion.div>
          ))}
        </div>

        {/* THE WORKED "WHAT THIS PAIR IS FOR" CARD IS GONE. It took a
            factorisation that was already correct, read the two roots out of
            the brackets, added them, multiplied them, and ticked both
            against the coefficients: three numbered steps confirming
            something the reader had not doubted. Simone: "questa levala
            totalmente". The pair is used for real further down this chapter,
            where the roots are unknown and their sum and product are the
            only way in, and that is where it earns a line about what it is
            for. */}
        {/* Challenge: the same shared MCQ every other question in this
            module uses, rather than a raw button list with an inline reveal
            box and no Continue step. It stays mounted permanently and
            everything after it appends below, because a step that is REPLACED
            the instant it is answered leaves no time to read it.

            It also waits for a press. Playing the sliders used to produce
            the proof and this question in one movement, so the proof was
            read with a question already sitting under it asking to be
            answered. One thing at a time: the proof, then the question. */}
        <ContinueButton dark={dark} done={asked} onClick={()=>setAsked(true)}
          color={pal.sand} label={L("Answer one without the roots", "Rispondi a una senza le radici")}/>

        {asked && (
        <div className="kaus-cardx" style={{padding:"1.1rem 1.2rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.11)",
          border:`1.5px solid ${pal.sand}`,boxShadow:`0 3px 14px ${pal.sand}20`}}>
          <MCQ dark={dark} accent={pal.sand}
            topic={L("Answer it without the roots", "Rispondi senza le radici")} flavour="prove"
            coachTip={L("Nothing in this one needs either root, and that is the part worth noticing before you start.", "Qui non serve nessuna delle due radici, ed è la cosa da notare prima di cominciare.")}
            prompt={<>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                color:pal.sandT,lineHeight:1.2,marginBottom:"0.5rem"}}>x² − 5x + 6 = 0</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
                {[{t:"x₁ + x₂ = 5",c:pal.sage},{t:"x₁ · x₂ = 6",c:pal.warm}].map(({t,c})=>(
                  <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:TXT(c, dark),padding:"0.3rem 0.8rem",borderRadius:999,
                    border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>{t}</span>
                ))}
              </div>
              <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,
                marginBottom:"0.7rem"}}>
                {L(<>Find <strong style={{color:pal.warmT}}>x₁² + x₂²</strong> without ever finding x₁ or x₂.</>, <>Trova <strong style={{color:pal.warmT}}>x₁² + x₂²</strong> senza mai trovare x₁ o x₂.</>)}
              </div>
              {/* THE IDENTITY IS GIVEN, NOT HIDDEN IN A HINT.
                  Asked cold, with no paper, this wants the reader to invent
                  (x₁+x₂)² = x₁² + 2x₁x₂ + x₂² and rearrange it, in their
                  head, which is not a quick check, it is a different
                  exercise. Simone: "senza carta e penna e troppo difficile
                  da fare a mente". The identity is the thing being taught
                  here and the arithmetic is the thing being asked, so the
                  identity is handed over and only the two substitutions are
                  left to do. The hint below still walks the derivation for
                  anybody who wants to see where it came from. */}
              <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start",
                borderRadius:12,padding:"0.7rem 0.9rem",
                background:dark?`${pal.sand}1c`:`${pal.sand}12`,
                borderStyle:"solid",borderWidth:1.5,borderColor:`${pal.sand}59`}}>
                <span aria-hidden="true" style={{fontSize:"1.12rem",lineHeight:1.3,
                  flexShrink:0}}>🪧</span>
                <span style={{flex:1,minWidth:0,fontSize:"1.12rem",color:pal.ink,
                  lineHeight:1.6,fontWeight:400}}>
                  {L("Use this: the square of the sum, minus twice the product.", "Usa questa: il quadrato della somma, meno il doppio del prodotto.")}
                  <span style={{display:"block",marginTop:"0.4rem",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700}}>
                    x₁² + x₂² = (x₁+x₂)² − 2·x₁x₂
                  </span>
                </span>
              </div>
            </>}
            say={L("You are given the sum of the roots and their product. Find the sum of their squares, without ever finding either root.", "Ti vengono date la somma delle radici e il loro prodotto. Trova la somma dei loro quadrati, senza mai trovare nessuna delle due radici.")}
            options={["25","13","11","36"]}
        wrongNotes={[
          L("That is the sum squared, and squaring the sum pays for more than you asked: (x₁+x₂)² carries 2x₁x₂ as well, which is 12 here and has to come back out.", "Questo è il quadrato della somma, e il quadrato della somma ti dà più di quanto hai chiesto: (x₁+x₂)² porta anche 2x₁x₂, che qui fa 12 e va tolto."),
          null,
          L("The product came out once instead of twice. The expansion carries 2x₁x₂, not x₁x₂, so what leaves 25 is 12 and not 6.", "Il prodotto è uscito una volta invece di due. Lo sviluppo porta 2x₁x₂, non x₁x₂, quindi quello che va tolto da 25 è 12 e non 6."),
          L("That is the product squared. It is the SUM that gets squared here, because only the square of the sum produces the two squared roots you are after.", "Questo è il quadrato del prodotto. Qui va elevata al quadrato la SOMMA, perché solo il quadrato della somma produce i due quadrati delle radici che cerchi.")
        ]}
            correct={1}
            hint={L("Square the sum first: (x₁+x₂)² multiplies out to x₁² + 2x₁x₂ + x₂², which is what you want plus one extra piece, and that piece is twice the product. Subtract it. Here that is 5 squared, which is 25, minus twice 6, which is 12.", "Prima eleva al quadrato la somma: (x₁+x₂)² si sviluppa in x₁² + 2x₁x₂ + x₂², che è quello che vuoi più un pezzo in più, e quel pezzo è il doppio del prodotto. Toglilo. Qui fa 5 al quadrato, cioè 25, meno il doppio di 6, cioè 12.")}
            wrongNote={L("Square the sum before anything else: (x₁+x₂)² comes out as x₁² + 2x₁x₂ + x₂², which is exactly what you want plus one extra piece. That piece is built from the product, and the product is one of the two numbers you were handed.", "Prima di tutto eleva al quadrato la somma: (x₁+x₂)² viene x₁² + 2x₁x₂ + x₂², che è esattamente quello che vuoi più un pezzo in più. Quel pezzo è fatto con il prodotto, e il prodotto è uno dei due numeri che ti sono stati dati.")}
            takeaway={L(<>Anything built evenly out of both roots can be rebuilt from their sum and their product, so this pair answers far more questions than the two it was written for.</>, <>Qualunque cosa costruita in modo simmetrico con le due radici si può ricostruire dalla loro somma e dal loro prodotto, quindi questa coppia risponde a molte più domande delle due per cui è stata scritta.</>)}
            explanation={<>
              <ExFormula dark={dark} accent={pal.sand} formula="x₁² + x₂² = (x₁+x₂)² − 2x₁x₂"
                caption={L(<>25 − 12 = <strong>13</strong>, and neither root was ever needed.</>, <>25 − 12 = <strong>13</strong>, e nessuna delle due radici è mai servita.</>)}/>
            </>}
            onAnswer={(right)=>{ if(!right){ pi.bumpWrong(L("Stop trying to factor it. The two numbers already on the table are enough on their own, and the move is to square one of them and see what falls out.", "Smetti di cercare di scomporla. I due numeri già sul tavolo bastano da soli, e la mossa è elevarne uno al quadrato e vedere cosa viene fuori.")) } }}
            onDone={()=>{
              setQ1Done(true)
              pi.clearWrong()
            }}
            correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
          />
        </div>
        )}
        {/* "PI HAS ONE MORE QUESTION" IS GONE, AND WHAT IT WAS HIDING IS NOT.
            A trigger button, a banner, four options and a hint stood between
            the reader and three lines of algebra, and the question itself
            asked them to pick −b/a from a list rather than to see where the
            minus comes from. The derivation was in the explanation, which
            only appears after the pick. It is the slide now. The multiple
            choice has moved to practice. */}
        {q1Done && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            {/* A THREE STEP ALGEBRAIC DERIVATION OF THE MINUS SIGN STOOD
                HERE AND IT HAS GONE. It arrived after the question was
                already answered, in a panel nothing had asked for, and it
                spent three dense steps proving a sign the slide had been
                using correctly all the way through. Simone: "ritengo sia un
                po inutile e brutta presentata cosi, levala." The sign flip
                is now a numbered step inside the worked example above,
                which is where somebody actually meets it. */}
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}} style={{marginTop:"1.2rem"}}>
              <LevelBadge dark={dark} label={L("Vieta: sum=−b/a, product=c/a", "Viète: somma=−b/a, prodotto=c/a")}/>
              <Next dark={dark} onClick={next} label={L("Stop reading them, start computing them →", "Basta leggerle, cominciamo a calcolarle →")}/>
            </motion.div>
          </motion.div>
        )}
      </motion.div>
    )}

    {!played && (
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:2}}
        style={{textAlign:"center"}}>
        <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,marginBottom:"0.6rem"}}>
          {L(<>Drag the roots.{" "}
          <strong style={{color:TXT(pal.sage, dark)}}>The equation keeps up on its own.</strong></>, <>Trascina le radici.{" "}
          <strong style={{color:TXT(pal.sage, dark)}}>L'equazione tiene il passo da sola.</strong></>)}
        </div>
        <motion.button whileTap={{scale:0.96}}
          initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:3,type:"spring",stiffness:200}}
          whileHover={{y:-3,boxShadow:`0 6px 20px rgba(200,96,42,0.3)`}}
          onClick={()=>{setPlayed(true);playSound("discover");coachSay("exploring",L("The middle number followed the sum of your two roots, and the last one followed their product. That pattern has a name.", "Il numero in mezzo ha seguito la somma delle tue due radici, e l'ultimo il loro prodotto. Questo schema ha un nome."))}}
          style={{padding:"0.65rem 1.4rem",background:pal.warmF,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.03rem",fontWeight:700,
            cursor:"pointer",letterSpacing:"0.01em"}}>
          {L("I’ve noticed the pattern →", "Ho notato lo schema →")}
        </motion.button>
      </motion.div>
    )}
  </>
}

function QuadS5({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  // phase 0: the key idea, what number completes x²+6x?
  // phase 1: now use it, x²+6x+5=0, where do you go from here?
  // phase 2: the insight generalizes
  const [ideaAns, setIdeaAns] = useState(null)
  const [genAns, setGenAns]   = useState(null)
  const dealIdea = useDeal(4)   // phase 0: what fills the blank
  const dealGen  = useDeal(4)   // phase 3: the completing number in general
  // Phase 2 is SquarePlayground, where the hole turns out to be (b/2)² by
  // finding where the last piece fits, followed by a beat-by-beat replay of
  // the same idea in algebra: one small reveal at a time, each with a light
  // predict-then-confirm chip choice, rather than a static list of equation
  // and caption rows to read through.
  const [squareDone, setSquareDone] = useState(false)
  // THE WAY OUT IS NOT A BUTTON THAT TURNS UP WHILE YOU ARE PLAYING. It used
  // to fade in after thirty seconds, which is an ordinary amount of time to
  // spend thinking about a puzzle, and it was in the DOM and clickable for
  // all thirty of them at zero opacity. Pressing it threw away the whole
  // playground and jumped to the solved algebra. It now exists only for a
  // reader who cannot work the drag at all: it is not rendered until two and
  // a half minutes have passed, and it never appears once a single piece has
  // gone in, because placing one is proof the mechanics are not the problem.
  const [touchedSquare, setTouchedSquare] = useState(false)
  const [escapeReady, setEscapeReady] = useState(false)
  // The five-beat stepper that used to live here is gone, and so is all of
  // its state: the beat index, the per-beat pick, the per-beat shuffled
  // deals and the done flag. See the note where it was rendered.
  //
  // The deferred setStates on this slide (the two phase advances and the
  // undo of a wrong pick) go through `later`, one hook for the whole
  // slide, because a bare setTimeout fires into a tree that is gone if the
  // reader leaves inside the delay.
  const later = useTimers()

  useEffect(()=>{
    if(phase<2 || touchedSquare || squareDone) return
    const t=setTimeout(()=>setEscapeReady(true),150000)
    return ()=>clearTimeout(t)
  },[phase,touchedSquare,squareDone])

  const ideaOk = ideaAns === 2   // (6/2)² = 9, index 2 in the [6,36,9,12] options below
  const genOk  = genAns  === 0   // (b/2)²

  const pi = useCoachCompanion({
    dark,
    hint: L("Once the x² term is on its own with a coefficient of 1, one number completes the square every time. Halve the x-coefficient, then square it.", "Quando il termine in x² è da solo con coefficiente 1, un solo numero completa il quadrato ogni volta. Dimezza il coefficiente di x, poi elevalo al quadrato."),
    wrongThreshold: 3,
    enabled: true,
  })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* One of the five introductions this chapter was missing. See the
        note on the first of them, in QuadS1. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        // "EVERYTHING AFTER IT IS BOOKKEEPING" WAS NOT ONLY DEFLATING, IT
        // WAS WRONG. What comes after it on this slide is the square
        // playground: a tray of pieces you drag into an outline until one
        // slot is left over, and the hole turns out to be (b/2)². Telling a
        // reader the rest is clerical, four lines above the best thing on
        // the page, is the same move as asking them to bear with you.
        text:L("The number that finishes it is not a rule to learn. It is a hole in a picture, and you are about to find it with your hands.", "Il numero che lo completa non è una regola da imparare. È un buco in un disegno, e stai per trovarlo con le tue mani.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={L("Completing the Square", "Completare il quadrato")} eyebrowColor={pal.warm}>
        {L("One missing number turns a quadratic into a square.", "Un numero mancante trasforma un'equazione di secondo grado in un quadrato.")}
      </SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>Nobody is going to draw you a curve in an exam, or at two in the morning when a bridge
        cable needs checking. The roots have to be{" "}
        <b style={{color:pal.warmT}}>computed</b>, and there is one move that does it. Learn
        this move and everything that comes after it is the same move wearing a different hat.</>,
        <>Nessuno ti disegnerà una curva in un compito, o alle due di notte quando bisogna controllare il cavo
        di un ponte. Le radici vanno{" "}
        <b style={{color:pal.warmT}}>calcolate</b>, e c'è una mossa che lo fa. Impara
        questa mossa e tutto quello che viene dopo è la stessa mossa travestita.</>)}
      </div>
    </motion.div>

    {/* Rule 5: three beats, what a perfect square is, what an
        almost-perfect one is, and what the method does about it, get a lead
        line and a card each rather than one paragraph carrying all three.
        Nothing is cut. */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.15}}
      style={{marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.7rem"}}>
        {L("The whole method is one move: find the missing number.", "Tutto il metodo è una mossa: trovare il numero mancante.")}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(170px, 100%), 1fr))",gap:"0.6rem"}}>
        {/* These two cards used to run on x²+6x, the same expression the
            question below asks about, and the perfect-square card spelled
            its constant: "(x+3)² = x²+6x+9", three hundred pixels above
            "What fills the blank above?" with 9 among the four options. The
            pair still shows the shape, on a number the reader is not about
            to be asked for. */}
        {[
          {tag:L("a perfect square", "un quadrato perfetto"),col:pal.warm,body:<>(x+5)² = x²+10x+<strong>25</strong></>},
          {tag:L("almost one", "quasi uno"),col:pal.sage,body:L(<>x²+10x+<strong>?</strong>, missing a single number</>, <>x²+10x+<strong>?</strong>, manca un solo numero</>)},
        ].map(({tag,col,body})=>(
          <div key={tag} style={{borderRadius:12,padding:"0.75rem 0.9rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.45}}>{body}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* ── Phase 0: THE KEY IDEA ── */}
    {phase >= 0 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

        {/* Visual: the gap */}
        <div style={{borderRadius:16,marginBottom:"1rem",overflow:"hidden",
          background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.warm}55`,
          boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 6px 24px ${pal.warm}14`}}>
          {/* Flat fill, for the reason given at the Vieta panel above. */}
          {/* THE TWO LABELS OF THIS BAR CANNOT BE BROKEN INTO, only between.
              The state line was long enough that the pair no longer fitted
              on one line, and the only thing left to wrap was the right
              label, which split as "x² + 6x +" and then a lone "?", leaving
              a dangling operator at the end of the first line. The sibling
              bars on the Vieta panel and the derivation never reach that
              width. So: a shorter state line, which says the same thing, no
              wrap inside either label, and a wrap allowed BETWEEN them, so
              a narrow enough card drops the expression whole onto its own
              line instead of tearing it in half. */}
          <div style={{background:FILL(pal.warm),
            padding:"0.65rem 1.2rem",display:"flex",flexWrap:"wrap",
            justifyContent:"space-between",alignItems:"center",gap:"0.8rem"}}>
            {/* "one number short" was the third phrasing of one point in a
                row: the lead line already says the method is to find the
                missing number and the card beside it says the expression is
                missing a single number. The state line says what the
                expression IS instead, which is the thing the slide is
                turning it into, and the label opposite still shows the
                blank. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              whiteSpace:"nowrap",color:"rgba(255,255,255,0.92)"}}>
              {ideaOk ? L("that is the number", "è quello il numero") : L("not a square yet", "non è ancora un quadrato")}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              whiteSpace:"nowrap",color:"#fff"}}>{ideaOk ? "✓" : "x² + 6x + ?"}</div>
          </div>
          <div className="kaus-cardx" style={{padding:"1rem 1.2rem"}}>
          {/* Rule 2: this is the object the whole slide is about, so it is
              at hero size (2.3rem) with the blank as a big dashed slot that
              springs when it fills, not a 1.3rem line. */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.7rem",
            flexWrap:"wrap",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            letterSpacing:"-0.02em",marginBottom:"0.9rem"}}>
            <span style={{color:pal.ink}}>x² + 6x + </span>
            <motion.span key={ideaOk?"filled":"blank"}
              initial={ideaOk?{scale:1.35}:{scale:1}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-flex",alignItems:"center",justifyContent:"center",
                width:58,height:58,borderRadius:12,
                border:`3px dashed ${pal.warm}`,
                color:TXT(ideaOk?pal.warmT:pal.ink2, dark),fontWeight:800,
                background:ideaOk?dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.11)":"transparent",
                fontSize:"2rem"}}>
              {ideaOk?"9":"?"}
            </motion.span>
            <span style={{color:TXT(pal.warm, dark),fontSize:"1.7rem",fontWeight:800}}>= (x+{ideaOk?"3":<em>k</em>})²</span>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {/* The question right below is about THIS box, and both the
                box and this sentence wait on that answer. Two things go wrong
                otherwise: the reveal fires on a question about a different
                expression, and a sentence that states the missing piece
                unconditionally spoils the box's own dashed "?" from directly
                underneath it.*/}
            {!ideaOk ? (
              L(<>(x+<em>k</em>)² always gives a middle term of 2<em>k</em>·x.
                Here the middle term is 6x, so what’s <em>k</em>? And once you
                have k, what does that make the missing piece?</>, <>(x+<em>k</em>)² dà sempre un termine centrale 2<em>k</em>·x.
                Qui il termine centrale è 6x, quindi quanto vale <em>k</em>? E una volta trovato
                k, cosa diventa il pezzo mancante?</>)
            ) : (
              /* One route, stated once: as a fact and again as its own
                 derivation is the same thing twice. */
              L(<>The middle term of (x+<em>k</em>)² is always 2<em>k</em>·x, so <em>k</em> is half
                of whatever sits in front of x. Half of 6 is 3, and the piece that finishes the
                square is <strong style={{color:pal.warmT}}>3²</strong> ={" "}
                <strong style={{color:pal.sageT}}>9</strong>. There was never a second candidate.</>, <>Il termine centrale di (x+<em>k</em>)² è sempre 2<em>k</em>·x, quindi <em>k</em> è la metà
                di quello che sta davanti alla x. Metà di 6 è 3, e il pezzo che completa il
                quadrato è <strong style={{color:pal.warmT}}>3²</strong> ={" "}
                <strong style={{color:pal.sageT}}>9</strong>. Non c'è mai stato un secondo candidato.</>)
            )}
          </div>
          </div>
        </div>

        {/* No line under this question performs the answer. "Half of 6 is
            3. Square that." is the whole calculation, one centimetre above
            four options one of which is 9. The card above already hands the
            reader the move they need (2k·x is the middle term), so the
            working is theirs to do. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          {L("What fills the blank above?", "Cosa riempie lo spazio vuoto qui sopra?")}
        </div>

        {dealIdea.map(o=>{ const opt=[6,36,9,12][o]
          const right=o===2, sel=ideaAns===o
          return <motion.button key={o} whileTap={{scale:0.97}} whileHover={ideaAns!==null?{}:{x:4}}
            onClick={()=>{
              // Locks on the right answer only: the wrong pick and its
              // reading now stay on screen instead of being wiped after
              // 900ms, and a guard on "answered at all" would have made
              // that a dead end.
              if(ideaAns===2) return
              setIdeaAns(o)
              tally.mark("idea", right)
              if(right){pi.clearWrong();playSound("discover");coachSay("correct",L("Half of b, squared. That works every single time.", "Metà di b, al quadrato. Funziona sempre."));
                later(()=>setPhase(1),1100)}
              else{pi.bumpWrong();playSound("wrong");coachSay("challenge",L("Take half of 6, then square that. That’s your number.", "Prendi metà di 6, poi elevala al quadrato. Questo è il tuo numero."));
                }
            }}
            style={{display:"block",width:"100%",padding:"0.75rem 1rem",marginBottom:"0.4rem",
              borderRadius:12,border:"none",textAlign:"left",transition:"background 0.15s",
              cursor:ideaAns!==null?"default":"pointer",
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:sel?700:400,
              background:sel?(right?pal.sageF:"#A32D2D"):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
              color:TXT(sel?"#fff":pal.ink, dark)}}>
            {opt}
          </motion.button>
        })}
        {/* Written out by hand rather than through MCQ, so the per-option
            diagnosis is written out by hand too. One shared sentence named
            the two steps and their order, which covers 36 and covers 6, and
            says nothing at all to the reader who doubled. `ideaAns` holds
            the SOURCE index, because `dealIdea.map(o=>...)` hands the
            source index straight to the click. */}
        {ideaAns!==null && !ideaOk && (
          <WrongNote dark={dark} top>
            {ideaAns===0
              ? L(<>That is the number in front of x, carried across with neither step done to it.
                  It has to be <b>halved</b> and then <b>squared</b>.</>, <>Questo è il numero davanti alla x, portato così com'è senza fare nessuno dei due passaggi.
                  Va <b>dimezzato</b> e poi <b>elevato al quadrato</b>.</>)
              : ideaAns===1
              ? L(<>That squares the 6 without halving it first. Multiply (x + 6)² out and the middle
                  term comes to 12x, not 6x, so the bracket it builds is the wrong one.</>, <>Così elevi al quadrato il 6 senza dimezzarlo prima. Sviluppa (x + 6)² e il termine
                  centrale viene 12x, non 6x, quindi la parentesi che costruisce è quella sbagliata.</>)
              : L(<>That doubles the 6 where the rule halves it, and the squaring never happens at
                  all. Half of 6 is 3, and 3² is the number you want.</>, <>Così raddoppi il 6 dove la regola lo dimezza, e il quadrato non arriva mai.
                  Metà di 6 è 3, e 3² è il numero che cerchi.</>)}
          </WrongNote>
        )}
      </motion.div>
    )}

    {/* ── Phase 1: NOW USE IT ── */}
    {phase >= 1 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>

        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:"rgba(45,90,78,0.12)",border:`2px solid ${pal.sage}`,
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {/* The recap names the number the reader actually just found
              (6x → 9), not some other worked example. */}
          {L(<>✓ (half of 6)² = 3² = <strong style={{color:pal.sageT}}>9</strong>.
          One rule: <strong>take half the x-coefficient, square it.</strong></>, <>✓ (metà di 6)² = 3² = <strong style={{color:pal.sageT}}>9</strong>.
          Una regola: <strong>prendi metà del coefficiente di x, elevala al quadrato.</strong></>)}
        </div>

        {/* The move pays twice and the slide only ever collected once. Once
            the expression reads (x + b/2)² + k, x appears in exactly one
            place, and that place is zero at x = −b/2. The vertex formula is
            not a second thing to learn: it is this line, read. */}
        {/* The move pays twice, and this is the second payment: a chain of
            three, not one block of sixty-eight words. Each line here is a
            consequence of the line above it, which a paragraph hides. */}
        <div style={{marginTop:"0.6rem",marginBottom:"0.3rem"}}>
          <ExSteps dark={dark} accent={pal.sage} steps={[
            L(<>Once it reads (x + b/2)² + k, <strong>x appears in one place only</strong>.</>, <>Quando si legge (x + b/2)² + k, <strong>la x compare in un solo posto</strong>.</>),
            L(<>A square is never negative, so the whole thing is at its smallest when that square
              is zero, which happens at <strong>x = −b/2</strong>, which is the vertex you met
              on the anatomy slide.</>, <>Un quadrato non è mai negativo, quindi tutto è al minimo quando quel quadrato
              vale zero, cioè in <strong>x = −b/2</strong>, che è il vertice che hai incontrato
              nella slide sull'anatomia.</>),
            L(<>Everything on this slide runs with a leading coefficient of 1. Put a general
              <strong> a</strong> back in front and the same move lands on <strong>x = −b/2a</strong>,
              which is the vertex of any parabola there is. It is not a second fact to learn:
              it is <strong>this move, read off</strong>.</>, <>Tutto in questa slide usa un coefficiente direttore 1. Rimetti davanti una
              <strong> a</strong> qualsiasi e la stessa mossa arriva a <strong>x = −b/2a</strong>,
              che è il vertice di qualunque parabola esista. Non è un secondo fatto da imparare:
              è <strong>questa mossa, letta</strong>.</>),
          ]}/>
        </div>

        {/* A THREE-OPTION GUESS IS NOT A LESSON. This used to end on
            "You know x²+6x+9 = (x+3)². How does that help here?" with three
            orders of operation to choose between, and the reader who got it
            wrong was told the answer in a note and the reader who got it
            right was told nothing. Moving a constant across is not a
            discovery, and dressing it as one made the slide longer without
            making it teach. The order is where it belongs: written out, in
            the symbols chain at the end, next to the square that justifies
            it. What stands here is the reason to go and build the thing. */}
        <div className="kaus-cardx" style={{borderLeftWidth:4,borderLeftStyle:"solid",borderLeftColor:pal.warm,
          background:dark?"rgba(212,112,58,0.1)":"rgba(200,96,42,0.09)",
          borderRadius:"0 14px 14px 0",padding:"0.9rem 1.1rem",margin:"1rem 0 0.9rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>
            {L("why that number and no other", "perché quel numero e nessun altro")}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
            color:pal.ink,lineHeight:1.55}}>
            {L(<>Halving and squaring is a recipe until you see what it is doing. Below, x² + 6x is
            laid out as the area it is, and the number that completes it turns out to be the
            shape of the corner that is missing.</>,
            <>Dimezzare ed elevare al quadrato è una ricetta finché non vedi cosa fa. Qui sotto, x² + 6x è
            disposto come l'area che è, e il numero che lo completa si rivela la
            forma dell'angolo che manca.</>)}
          </div>
        </div>
        {/* THE DOOR CLOSES BEHIND THE READER. This button sets phase to 2,
            and phase 1 stays mounted so its explanation can still be read,
            which left "Build it with your hands →" sitting above a square
            the reader was already building. Simone: "perche sopra e rimasto
            il tasto build it with your hands quando in realta sarebbe
            dovuto scomparire". It is the one control on this slide that
            cannot be pressed twice, so it goes when it has been used. */}
        {phase < 2 && (
          <div style={{textAlign:"center",marginBottom:"0.4rem"}}>
            <motion.button whileTap={{scale:0.97}}
              whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.warm}55`}}
              onClick={()=>{setPhase(2);playSound("tick")}}
              style={{padding:"0.65rem 1.5rem",background:pal.warmF,border:"none",
                borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>
              {L("Build it with your hands →", "Costruiscilo con le tue mani →")}
            </motion.button>
          </div>
        )}
      </motion.div>
    )}

    {/* ── Phase 2: FEEL IT WITH YOUR HANDS, THEN NAME IT ──
        Build the square (SquarePlayground) and discover the hole is (b/2)²
        by finding where the last piece fits, then replay the exact same move
        in algebra, one small beat at a time, tapped through rather than read
        as a static list of equation and caption rows. */}
    {phase >= 2 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>

        {!squareDone && (
          <>
            {/* Rule 1: one question, one pill, and a small parenthetical for
                the decoy piece, which is a real mechanic and so stays. Three
                lines of stage directions say less. */}
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
              color:pal.ink,fontWeight:700,lineHeight:1.4,marginBottom:"0.55rem"}}>
              {L("One slot stays empty. What belongs there?", "Uno spazio resta vuoto. Cosa ci va?")}
            </div>
            {/* FIVE LINES OF STAGE DIRECTIONS, SAYING THREE THINGS. A pill
                reading "drag the pieces in", a parenthetical about the
                labels and the odd piece, and a header strip repeating the
                odd piece again, all above a picture that now says both of
                those things itself, once, in its own two lines. The
                question above is the only one of the five that was doing
                any work, so it is the only one left. */}
            <div style={{background:dark?"#14110d":"#faf7f2",borderRadius:16,overflow:"hidden",
              border:`2px solid ${pal.sage}55`,marginBottom:"0.5rem",
              boxShadow:dark?`0 8px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}14`}}>
              {/* Flat fill, for the reason given at the Vieta panel. */}
              <div style={{background:FILL(pal.sage),
                padding:"0.65rem 1.2rem",display:"flex",
                justifyContent:"space-between",alignItems:"center",gap:"0.8rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  color:"rgba(255,255,255,0.92)"}}>
                  {L("build the square", "costruisci il quadrato")}
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  color:"#fff"}}>x² + 6x</div>
              </div>
              <div style={{padding:"1rem"}}>
              <SquarePlayground dark={dark}
                onProgress={(n)=>{ if(n>0) setTouchedSquare(true) }}
                onComplete={()=>{
                  setSquareDone(true)
                  coachSay("correct",L("Now the same thing in algebra, one line at a time.", "Ora la stessa cosa in algebra, una riga alla volta."))
                }}/>
              </div>
            </div>
            {/* NOBODY IS HELD HERE, AND NOBODY IS OFFERED THE EXIT EITHER.
                The rest of the slide sits behind a drag-and-drop, so a
                reader who cannot work one, on a trackpad or a small screen,
                needs a way through. What they do not need is that way
                turning up beside them while they are thinking, which is
                what a thirty-second fade did, on a control that was
                clickable for all thirty seconds at zero opacity. It is not
                in the page at all now until two and a half minutes have
                passed with nothing placed, and placing anything retires it
                for good. See the state at the top of the slide. */}
            {escapeReady && !touchedSquare && (
              <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.4}}
                style={{textAlign:"center",marginTop:"0.3rem",marginBottom:"0.6rem"}}>
                <motion.button whileTap={{scale:0.97}} whileHover={{y:-1}}
                  onClick={()=>{
                    setSquareDone(true)
                    coachSay("idle",L("The empty corner is a 3 by 3 square, which is 9. Half of the 6, squared.", "L'angolo vuoto è un quadrato 3 per 3, cioè 9. Metà del 6, al quadrato."))
                  }}
                  style={{padding:"0.5rem 1.1rem",borderRadius:9,background:"transparent",
                    border:`1.5px solid ${pal.sage}66`,color:TXT(pal.sage, dark),
                    fontSize:"1.03rem",fontWeight:700,cursor:"pointer"}}>
                  {L("I cannot drag these, show me →", "Non riesco a trascinarli, mostramelo →")}
                </motion.button>
              </motion.div>
            )}
          </>
        )}

        {/* THE ALGEBRA IS READ, NOT CLICKED THROUGH.
            This was a five-beat stepper: one line of algebra at a time,
            each gated behind a three-option guess, with a progress bar of
            five dots and a Next button between every pair of lines. The
            equation is x² + 6x + 5 = 0. Moving a 5 across and taking a
            square root are not discoveries, and turning them into five
            quizzes does not make them discoveries, it makes the slide
            long. The discovery was the tile square above, which the reader
            has just done with their hands. What is left is the same move
            written out in symbols, all of it at once, there to be read in
            ten seconds and checked against the square. */}
        {squareDone && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            className="kaus-cardx" style={{borderRadius:12,padding:"0.95rem 1.1rem",marginBottom:"0.9rem",
              border:`1.5px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.45rem"}}>
              {L("the same move, now in symbols", "la stessa mossa, adesso in simboli")}
            </div>
            {/* The chain used to be a two-column grid, equation beside
                reason, with the equations set to never wrap: on a phone the
                reasons came out two words wide beside them. A row apiece,
                numbered, with the reason under the algebra it belongs to,
                reads the same at any width and gives each move a place in
                an order instead of a place in a list. */}
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.8rem"}}>
              {L("Nothing new below. Every line is the corner you just placed, written down.", "Niente di nuovo qui sotto. Ogni riga è l'angolo che hai appena messo, scritto.")}
            </div>
            <div style={{textAlign:"center",padding:"0.55rem 0.5rem",borderRadius:12,
              background:dark?`${pal.sage}18`:`${pal.sage}10`,marginBottom:"0.85rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.15rem"}}>
                {L("solve", "risolvi")}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:700,
                letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.2}}>
                x² + 6x + <span style={{color:pal.sandT}}>5</span> = 0
              </div>
            </div>
            {/* FOUR MOVES, FOUR CARDS. They were four rows separated by a
                hairline, which is a table: the eye runs down the equations
                and the reasons become a second column of grey. Simone:
                "questa diventa una tabella sola di passaggi, che ci sta
                pure, ma presenta in modo piu chiaro e definito ogni
                passaggio". Each move now has its own bounded card, its
                number filled rather than tinted, and the move it makes named
                in the corner, so a reader can point at one of them. */}
            <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
              {[
                ["x² + 6x = −5", L("move the 5", "sposta il 5"), L(<>the <b>5 goes across</b>, leaving exactly the shape you filled</>, <>il <b>5 passa dall'altra parte</b>, lasciando esattamente la forma che hai riempito</>)],
                ["x² + 6x + 9 = 4", L("add the corner", "aggiungi l'angolo"), L(<>add the corner you placed, <b>to both sides</b>, so the equation still holds</>, <>aggiungi l'angolo che hai messo, <b>a entrambi i lati</b>, così l'equazione resta vera</>)],
                ["(x + 3)² = 4", L("write the square", "scrivi il quadrato"), L(<>the left side is the completed square, and <b>x is now in one place only</b></>, <>a sinistra c'è il quadrato completato, e <b>la x adesso sta in un solo posto</b></>)],
                ["x + 3 = ±2", L("undo the square", "annulla il quadrato"), L(<>a square root undoes it, and it carries <b>both signs</b></>, <>la radice quadrata lo annulla, e porta <b>entrambi i segni</b></>)],
              ].map(([eq,move,why],i)=>(
                <div key={eq} style={{display:"flex",alignItems:"flex-start",gap:"0.75rem",
                  padding:"0.75rem 0.85rem",borderRadius:12,
                  border:`1.5px solid ${dark?`${pal.sage}55`:`${pal.sage}44`}`,
                  background:dark?`${pal.sage}10`:`${pal.sage}08`}}>
                  <span style={{flex:"0 0 auto",width:26,height:26,marginTop:2,borderRadius:"50%",
                    background:FILL(pal.sage),color:"#fff",
                    fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                    display:"inline-flex",alignItems:"center",justifyContent:"center"}}>{i+1}</span>
                  <div style={{minWidth:0,flex:1}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sage, dark),
                      marginBottom:"0.2rem"}}>{move}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
                      color:pal.ink,lineHeight:1.3}}>{eq}</div>
                    <div style={{fontSize:"1.14rem",color:pal.ink2,lineHeight:1.55,marginTop:"0.2rem"}}>{why}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* ONE PRESS, ONE THING. Placing the last tile used to open the
            symbols card, the answer to the equation and the general question
            all together, so the card the reader had just earned was read
            with two other things already underneath it. The answer now
            waits to be asked for. */}
        {squareDone && (
          <ContinueButton dark={dark} done={phase>=3} onClick={()=>setPhase(3)}
            color={pal.sage} label={L("The answer it hands you", "La risposta che ti dà")}/>
        )}

        {phase >= 3 && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            {/* Rule 2: the answer the whole slide works toward, at the size
                it deserves, with the sentence under it. */}
            <div style={{padding:"1rem",borderRadius:12,margin:"0.9rem 0",
              background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
              border:`1.5px solid ${pal.sage}`,textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
                letterSpacing:"-0.02em",color:pal.sageT,lineHeight:1.2}}>
                {L("x = −1 or x = −5", "x = −1 oppure x = −5")}
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.4rem"}}>
                {L("and it came out of the exact square you placed with your hands a minute ago.", "ed è venuta fuori proprio dal quadrato che hai messo con le tue mani un minuto fa.")}
              </div>
            </div>

            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
              fontWeight:700,marginBottom:"0.5rem",lineHeight:1.45}}>
              {L("For any x²+bx, the completing number is always:", "Per qualunque x²+bx, il numero che completa è sempre:")}
            </div>

            {dealGen.map(o=>{ const opt=["(b/2)²","b²","(b/4)²","2b"][o]
              const right=o===0, sel=genAns===o
              return <motion.button key={o} whileTap={{scale:0.97}} whileHover={genAns!==null?{}:{x:4}}
                onClick={()=>{
                  // Locks on the right answer only: the wrong pick and its
                  // reading now stay on screen instead of being wiped after
                  // 900ms, and a guard on "answered at all" would have made
                  // that a dead end.
                  if(genAns===0) return
                  setGenAns(o)
                  tally.mark("general", right)
                  if(right){pi.clearWrong();playSound("discover");coachSay("correct",L("Every time, no exceptions. That’s the whole trick, right there.", "Ogni volta, senza eccezioni. Tutto il trucco è lì."))}
                  else{pi.bumpWrong();playSound("wrong");coachSay("challenge",L("Half of b, then square it. That’s the piece you’re missing.", "Metà di b, poi al quadrato. È quello il pezzo che ti manca."));
                    }
                }}
                style={{display:"block",width:"100%",padding:"0.75rem 1rem",marginBottom:"0.4rem",
                  borderRadius:12,border:"none",textAlign:"left",transition:"background 0.15s",
                  cursor:genAns!==null?"default":"pointer",
                  fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:sel?700:400,
                  background:sel?(right?pal.sageF:"#A32D2D"):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
                  color:TXT(sel?"#fff":pal.ink, dark)}}>
                {opt}
              </motion.button>
            })}
            {/* The shared line told everyone to test b = 6, which is the
                right move and the same move whichever rule was picked. The
                test is kept and the arithmetic is done for the rule the
                reader actually chose, because three wrong rules fail in
                three different ways. `genAns` is the SOURCE index: the deal
                hands it straight to the click. */}
            {genAns!==null && !genOk && (
              <WrongNote dark={dark} top>
                {genAns===1
                  ? L(<>That squares b without halving it first. Test it on the case you worked by
                      hand: b was <b>6</b> and the piece was <b>9</b>, and b² comes back 36.</>, <>Così elevi al quadrato b senza dimezzarlo prima. Provalo sul caso che hai fatto a
                      mano: b era <b>6</b> e il pezzo era <b>9</b>, e b² dà 36.</>)
                  : genAns===2
                  ? L(<>That quarters b where the rule halves it. Test it on the case you worked by
                      hand: b was <b>6</b> and the piece was <b>9</b>, and (6/4)² comes back 2.25.
                      The middle term of (x + k)² is 2k·x, so k is half of b.</>, <>Così dividi b per quattro dove la regola lo dimezza. Provalo sul caso che hai fatto a
                      mano: b era <b>6</b> e il pezzo era <b>9</b>, e (6/4)² dà 2,25.
                      Il termine centrale di (x + k)² è 2k·x, quindi k è metà di b.</>)
                  : L(<>That doubles b and never squares anything at all. Test it on the case you
                      worked by hand: b was <b>6</b> and the piece was <b>9</b>, and 2b comes
                      back 12.</>, <>Così raddoppi b e non elevi al quadrato niente. Provalo sul caso che hai
                      fatto a mano: b era <b>6</b> e il pezzo era <b>9</b>, e 2b dà 12.</>)}
              </WrongNote>
            )}

            {genOk && (
              <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
                {/* Rule 1: hero size, what the rule MEANS stated plainly, and
                    a line on when to reach for it, which for completing the
                    square is far more than solving equations. The one rule
                    this entire slide exists to produce cannot live as the
                    text on a button tapped once. */}
                <div className="kaus-cardx" style={{padding:"1.2rem 1.3rem",borderRadius:16,margin:"0.9rem 0",
                  background:dark?`${pal.warm}16`:`${pal.warm}0b`,
                  border:`2.5px solid ${pal.warm}`,
                  boxShadow:dark?"0 6px 26px rgba(0,0,0,0.3)":`0 6px 26px ${pal.warm}22`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                    letterSpacing:"0.14em",textTransform:"uppercase",color:pal.warmT,
                    textAlign:"center",marginBottom:"0.45rem"}}>
                    {L("The rule, for any x² + bx", "La regola, per qualunque x² + bx")}
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem, 8vw, 2.6rem)",
                    fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,
                    textAlign:"center",lineHeight:1.2,marginBottom:"0.8rem"}}>
                    {L("add (b/2)²", "aggiungi (b/2)²")}
                  </div>
                  <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
                    {L(<>What it really does is <b style={{color:pal.warmT}}>rewrite the expression around
                    its own vertex</b>. Once it reads (x + b/2)² + something, the squared part is the
                    only place x appears, and a square is a thing you can undo. That is why the method
                    turns an equation you cannot solve into one you can.</>,
                    <>Quello che fa davvero è <b style={{color:pal.warmT}}>riscrivere l'espressione attorno
                    al suo vertice</b>. Quando si legge (x + b/2)² + qualcosa, la parte al quadrato è
                    l'unico posto in cui compare la x, e un quadrato si può annullare. Ecco perché il metodo
                    trasforma un'equazione che non sai risolvere in una che sai risolvere.</>)}
                  </div>
                  {/* THE THREE "YOU WILL MEET THIS AGAIN" CARDS ARE GONE.
                      They promised the same move in Derivatives, in
                      Integrals and in Analytic Geometry, and said outright
                      that there was nothing to learn in them. A card that
                      opens by admitting it teaches nothing is three cards
                      of furniture at the end of the slide that earned the
                      rule, standing between that rule and the reader
                      leaving with it. */}
                </div>
                <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
                  background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
                  border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
                  {L(<><strong style={{color:pal.sageT}}>This is why the quadratic formula has b²−4ac.</strong>{" "}
                  Completing the square on ax²+bx+c=0 generates that exact expression, on its own,
                  with nobody putting it there. The formula is not a thing to memorise. It is this
                  move, done once, in general.</>,
                  <><strong style={{color:pal.sageT}}>Ecco perché la formula risolutiva contiene b²−4ac.</strong>{" "}
                  Completare il quadrato su ax²+bx+c=0 genera esattamente quell'espressione, da sola,
                  senza che nessuno ce la metta. La formula non è una cosa da imparare a memoria. È questa
                  mossa, fatta una volta, in generale.</>)}
                </div>
                <LevelBadge dark={dark} label={L("✓ Completing the square", "✓ Completare il quadrato")}/>
                <Next dark={dark} onClick={next} label={L("A shortcut, when the numbers are kind →", "Una scorciatoia, quando i numeri sono comodi →")}/>
              </motion.div>
            )}
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}

function QuadS6({next, dark}) {
  const pal = P(dark)
  const [whyDiv, setWhyDiv] = useState(null)
  // What this slide teaches is the SEARCH, not sum-and-product restated.
  // Printing both targets ("p+q must be 1", "p·q must be −12") and then
  // handing over eleven loose numbers leaves nothing to work out: the reader
  // scans a list against two numbers already on screen. Sum-and-product is
  // also the whole of Vieta two slides earlier, so a slide built that way
  // teaches nothing new and then explains itself at length, which is the
  // order that guarantees the explanation goes unread.
  //
  // The technique instead: the pair must multiply to c, so the candidates are
  // the factor pairs of c and there are only ever a handful of them, and the
  // signs of b and c say which half to throw away before the search starts.
  // The explanation afterwards is two short cards, because by then there is
  // little left to say.
  const [tried, setTried] = useState([])     // indices of pairs already tested
  const [found, setFound] = useState(false)

  // THE PAIR BEING HUNTED IS THE PAIR OF ROOTS. This used to run on two
  // numbers called m and n, with the factored form written (x+m)(x+n), and
  // then had to explain in a line of prose that m and n are "the roots with
  // their signs flipped". That is a second set of names for something the
  // chapter already named x₁ and x₂ one slide earlier, and the reader pays
  // for it twice: once learning the extra names and once undoing them. The
  // search is now for x₁ and x₂ directly, which costs one minus sign in the
  // sum and makes this slide the previous slide used forwards.
  const SUM  = 1    // x₁ + x₂ = −b, and b is −1
  const PROD = -12  // x₁ · x₂ = c
  const PAIRS = [
    { m: 1,  n: -12 }, { m: -1, n: 12 },
    { m: 2,  n: -6 },  { m: -2, n: 6 },
    { m: 3,  n: -4 },  { m: -3, n: 4 },
  ]
  const fmt = v => (v < 0 ? "−" + Math.abs(v) : String(v))
  const winner = PAIRS.findIndex(({m,n}) => m + n === SUM)
  const M = PAIRS[winner].m, N = PAIRS[winner].n

  const pi = useCoachCompanion({
    dark,
    hint: L("Every candidate already multiplies to −12, so the product tells you nothing. Add each pair up and hunt for 1.", "Ogni candidato moltiplicato fa già −12, quindi il prodotto non ti dice niente. Somma ogni coppia e cerca 1."),
    wrongThreshold: 3,
    enabled: true,
  })

  function tryPair(i) {
    if (found || tried.includes(i)) return
    setTried(t => [...t, i])
    if (i === winner) {
      setFound(true); playSound("discover")
      coachSay("correct", L("That is the pair. The factorisation writes itself from here.", "È quella la coppia. Da qui la scomposizione si scrive da sola."))
    } else {
      pi.bumpWrong(); playSound("tick")
      const { m, n } = PAIRS[i]
      coachSay("challenge", L("Those two do not add to the number you are after. Keep going.", "Quei due sommati non danno il numero che cerchi. Continua."))
    }
  }

  // The sign you are reading, then what it settles, then why. The verdict
  // used to be the middle of the sentence under a small uppercase label; it
  // is now the line the eye lands on.
  const ruleCard = (label, verdict, body, col) => (
    <div style={{flex:1, minWidth:200, borderRadius:12, padding:"0.9rem 1rem",
      border:`2px solid ${col}`, background:dark?`${col}14`:`${col}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:800,
        letterSpacing:"0.04em",color:TXT(col, dark),marginBottom:"0.3rem"}}>{label}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
        color:pal.ink,lineHeight:1.3,marginBottom:"0.3rem"}}>{verdict}</div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.6}}>{body}</div>
    </div>
  )

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* One of the five introductions this chapter was missing. See the
        note on the first of them, in QuadS1. */}
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:L("A short list of pairs, and one of them works. Do the search before I name the winner.", "Una breve lista di coppie, e una funziona. Fai la ricerca prima che ti dica chi vince.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={L("Factoring by Inspection", "Scomporre a occhio")} eyebrowColor={pal.sage}>
        {L("There are only ever a handful of pairs to try.", "Le coppie da provare sono sempre una manciata.")}
      </SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>Completing the square always works, and it is not always the fastest thing in the room.
        When the numbers are kind there is <b style={{color:pal.sandT,fontWeight:800}}>a shortcut that costs about four seconds</b>, and you already own every piece of it. It is Vieta, read in the other direction.</>,
        <>Completare il quadrato funziona sempre, ma non è sempre la cosa più veloce a disposizione.
        Quando i numeri sono comodi c'è <b style={{color:pal.sandT,fontWeight:800}}>una scorciatoia che costa circa quattro secondi</b>, e ne hai già ogni pezzo. È Viète, letto nell'altra direzione.</>)}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.1rem, 8vw, 2.7rem)",fontWeight:800,
        letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.15}}>
        x² <span style={{color:pal.sandT}}>− x</span> <span style={{color:pal.warmT}}>− 12</span>
      </div>
      {/* THREE IDEAS IN ONE PARAGRAPH, AND THE MIDDLE ONE IS A TARGET.
          The claim, the two numbers being hunted, the notation and the
          link back to the previous slide all ran together in six lines of
          centred prose, and the two numbers, which are the only thing the
          reader has to hold while they search, were buried in the middle
          of a sentence. The claim leads, the pair stands on its own as the
          thing to find, and the connection is its own line underneath. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.7rem",
        maxWidth:560,margin:"0.7rem auto 0"}}>
        {L(<><b style={{color:pal.sageT}}>Factoring is a search for two numbers</b>, nothing more.</>,
        <><b style={{color:pal.sageT}}>Scomporre è cercare due numeri</b>, niente di più.</>)}
      </div>

      <div style={{maxWidth:420,margin:"0.9rem auto 0",display:"grid",gap:"0.5rem",
        gridTemplateColumns:"1fr 1fr"}}>
        {[
          { op:"\u00d7", v:"\u221212", c:pal.warm, t:pal.warmT, read:"x\u2081 \u00b7 x\u2082 = c" },
          { op:"+",       v:"1",        c:pal.sand, t:pal.sandT, read:"x\u2081 + x\u2082 = \u2212b" },
        ].map(r => (
          <div key={r.op} style={{borderRadius:12,padding:"0.85rem 0.9rem",
            background:dark?`${r.c}1c`:`${r.c}12`,
            borderStyle:"solid",borderWidth:2,borderColor:r.c}}>
            {/* NO UPPERCASE ON THIS ONE. What sits here is not a label but a
                formula, x1 . x2 = c and x1 + x2 = -b, and the house uppercase
                was painting the coefficients as B and C. Two slides earlier
                this chapter teaches that b is the number multiplying x and c
                the one standing alone, both lowercase, so a capital B here is
                not a styling detail, it is a different symbol. */}
            {/* Both lines up a size. These two cards ARE the slide: the
                formula says which of the two things is being asked for and
                the number is the target to hold while searching. Simone:
                "ingrandisci questi perche sono molto importanti nella
                slide". */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",fontWeight:800,
              letterSpacing:"0.06em",color:r.t,
              marginBottom:"0.35rem"}}>{r.read}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(2rem,8vw,2.3rem)",
              fontWeight:800,color:pal.ink,lineHeight:1.15}}>
              <span style={{color:r.t,opacity:0.7,marginRight:"0.35rem"}}>{r.op}</span>{r.v}
            </div>
          </div>
        ))}
      </div>

      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
        maxWidth:560,margin:"0.9rem auto 0"}}>
        {L(<>Those two numbers are the roots. Call them{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700}}>x₁</span> and{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700}}>x₂</span>, and the factored
        form is <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
        whiteSpace:"nowrap"}}>(x − x₁)(x − x₂)</span>.</>,
        <>Quei due numeri sono le radici. Chiamale{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700}}>x₁</span> e{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700}}>x₂</span>, e la forma
        scomposta è <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
        whiteSpace:"nowrap"}}>(x − x₁)(x − x₂)</span>.</>)}
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,
        maxWidth:560,margin:"0.55rem auto 0",textAlign:"left"}}>
        {/* The lead of this slide already says it is Vieta read in the
            other direction, so "you already know this search, it is
            Vieta" was that sentence again four lines later. What this one
            is for is the two halves of the search. */}
        {L(<>Vieta, run forwards: the roots add to −b
        and multiply to c, so <b style={{color:pal.sandT,fontWeight:800}}>a pair with the right sum and the right product is not like the roots, it is the roots</b>.</>,
        <>Viète, usato in avanti: le radici sommate danno −b
        e moltiplicate danno c, quindi <b style={{color:pal.sandT,fontWeight:800}}>una coppia con la somma giusta e il prodotto giusto non somiglia alle radici, è le radici</b>.</>)}
      </div>
    </motion.div>

    {/* The part that is genuinely new: you do not have to search blind. The
        two signs in front of you rule out half the candidates before you add
        anything up, which is what turns this from guessing into a method. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1.1rem",marginBottom:"1rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      {/* The heading was 0.93rem uppercase and the two cards under it were
          a label and a sentence at the same weight, so the thing to take
          away, what each sign RULES OUT, read as the tail of a clause.
          Simone: "presentalo meglio, in modo piu chiaro e con scritte piu
          grandi, che evidenzino cio che e importante comprendere". */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.25rem"}}>
        {L("Read the two signs before you search", "Leggi i due segni prima di cercare")}
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.7rem"}}>
        {L("They throw away most of the candidates before you add anything up.", "Eliminano quasi tutti i candidati prima ancora di sommare qualcosa.")}
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.6rem"}}>
        {ruleCard(L(<><Sym>c</Sym> is −12, below zero</>, <><Sym>c</Sym> vale −12, sotto zero</>),
          L(<>The two roots have opposite signs.</>, <>Le due radici hanno segni opposti.</>),
          L(<>A plus times a minus is the only way a product can land below zero.</>, <>Un più per un meno è l'unico modo in cui un prodotto può finire sotto zero.</>),
          pal.warmT)}
        {ruleCard(L(<>the sum is +1, above zero</>, <>la somma è +1, sopra zero</>),
          L(<>The one further from zero is the positive one.</>, <>Quella più lontana dallo zero è la positiva.</>),
          L(<>The larger of the two is what decides which way the sum leans.</>, <>È la più grande delle due a decidere da che parte pende la somma.</>),
          pal.sandT)}
      </div>
    </div>

    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.13em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.15rem"}}>
      {L("Your move", "Tocca a te")}
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink,
      lineHeight:1.4,marginBottom:"0.75rem"}}>
      {L(<>Every pair below multiplies to {fmt(PROD)}. Tap the one that adds to {fmt(SUM)}.</>, <>Ogni coppia qui sotto moltiplicata dà {fmt(PROD)}. Tocca quella che sommata dà {fmt(SUM)}.</>)}
    </div>

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
      gap:"0.6rem",marginBottom:"1rem"}}>
      {PAIRS.map(({m,n},i)=>{
        const done = tried.includes(i)
        const win  = done && i===winner
        return (
          <motion.button key={i} whileHover={found||done?{}:{y:-3}} whileTap={found||done?{}:{scale:0.96}}
            onClick={()=>tryPair(i)} disabled={found||done}
            style={{borderRadius:12,padding:"0.7rem 0.6rem",textAlign:"center",cursor:found||done?"default":"pointer",
              border:`2px solid ${win?pal.sage:done?pal.bdr:pal.warm+"77"}`,
              background: win ? (dark?`${pal.sage}24`:`${pal.sage}12`)
                : done ? (dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)")
                : (dark?"rgba(255,255,255,0.04)":"#ffffff"),
              opacity: done && !win ? 0.55 : 1, transition:"all 0.25s"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color: TXT(win ? pal.sageT : pal.ink, dark), lineHeight:1.2}}>
              {fmt(m)} , {fmt(n)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",marginTop:"0.3rem",
              color: TXT(win ? pal.sageT : done ? pal.ink2 : pal.warmT, dark), fontWeight:700}}>
              {done ? `${L("sum", "somma")} ${fmt(m+n)} ${win?"✓":"✗"}` : L("sum ?", "somma ?")}
            </div>
          </motion.button>
        )
      })}
    </div>

    {/* THIS WAS NOT RECOGNISABLE AS A QUESTION.
        It was a paragraph of prose, then four buttons in one sand tint
        carrying four sentences of the same length: no card around it, no
        Pi, nothing to say where the reading stopped and the test started,
        and four options a reader has to compare word by word because
        nothing tells them apart. It is the chapter's own question card
        now, like every other question here, which gives it the frame, the
        lettered options in four different hues, the hint under them and
        the working afterwards. The ask is shorter, the options are
        shortened to the claim each one is actually making, and the three
        wrong ones are answered one by one in the explanation instead of
        in a red box the reader has to trigger. */}
    {/* THE ASK WAS THREE SENTENCES LONG. By the time the reader reached the
        question mark the first clause was gone. Simone: "la domanda e troppo
        lunga e rischia di perdersi a cosa deve rispondere l'utente". The
        set-up it carried is true of the list the reader has just worked
        through and is visible on the page, so the ask keeps only the
        question. */}
    {found && (
      <MCQ dark={dark} accent={pal.sand}
        topic={L("Why the list is short", "Perché la lista è corta")}
        coachTip={L("Two conditions came out of the expansion, and only one of them can be checked before you know the answer. That is the one doing the shortening.", "Dallo sviluppo sono uscite due condizioni, e solo una si può controllare prima di conoscere la risposta. È quella che accorcia la lista.")}
        prompt={L("Why is it only ever worth trying pairs that divide c?", "Perché conviene provare solo coppie che dividono c?")}
        options={[
          L("They multiply to c, and whole numbers that multiply to c divide it", "Moltiplicate danno c, e i numeri interi che moltiplicati danno c lo dividono"),
          L("They have to add to −b, and anything adding to −b divides c", "Devono sommare a −b, e tutto ciò che somma a −b divide c"),
          L("The quadratic formula only ever produces divisors of c", "La formula risolutiva produce sempre e solo divisori di c"),
          L("c is the constant term, and constants come in pairs", "c è il termine noto, e i termini noti vanno a coppie"),
        ]}
        wrongNotes={[
          null,
          L("The sum does have to come to −b, and that is the test that picks the winner out of the list. It cannot write the list, because −b has no reason to divide c: in x² − 5x + 6 the sum is 5 and 5 does not divide 6.", "La somma deve davvero fare −b, ed è la prova che sceglie il vincitore dalla lista. Non può scrivere la lista, perché −b non ha nessun motivo di dividere c: in x² − 5x + 6 la somma è 5 e 5 non divide 6."),
          L("The formula produces whatever the discriminant hands it, roots like (1 ± √5)/2 included, and those are not divisors of anything. The short list comes from looking for WHOLE numbers, not from the formula.", "La formula produce qualunque cosa le dia il discriminante, comprese radici come (1 ± √5)/2, che non sono divisori di niente. La lista corta viene dal cercare numeri INTERI, non dalla formula."),
          L("A constant is one number, not a pair. What comes in pairs here is the two roots, and what they do to c is multiply to it.", "Un termine noto è un numero solo, non una coppia. Quello che qui va in coppia sono le due radici, e quello che fanno a c è dare c come prodotto.")
        ]}
        correct={0}
        hint={L("Multiply (x − x₁)(x − x₂) out on paper and set it beside x² − x − 12, term by term. Two separate conditions fall out of that comparison, and the question is which of the two can narrow the list before you have found anything.", "Sviluppa (x − x₁)(x − x₂) su carta e mettilo accanto a x² − x − 12, termine per termine. Da quel confronto escono due condizioni separate, e la domanda è quale delle due può restringere la lista prima che tu abbia trovato qualcosa.")}
        wrongNote={L("Both conditions are true of the winning pair, so being true is not the test. Ask which one you could check against a candidate pair without already knowing whether it is the right one.", "Entrambe le condizioni sono vere per la coppia vincente, quindi essere vere non è la prova. Chiediti quale potresti controllare su una coppia candidata senza sapere già se è quella giusta.")}
        explanation={<>
          <ExFormula dark={dark} accent={pal.sand} formula="(x − x₁)(x − x₂) = x² − (x₁+x₂)x + x₁x₂"
            caption={L(<>Two conditions, not one: the pair must <strong>add to −b</strong> and
              <strong> multiply to c</strong>.</>, <>Due condizioni, non una: la coppia deve <strong>sommare a −b</strong> e
              <strong> moltiplicata dare c</strong>.</>)}/>
          <ExSteps dark={dark} accent={pal.sand} steps={[
            L(<>Whole numbers whose product is c are, by definition, <strong>divisors of c</strong>.
              So the product condition names the entire list of candidates before you add
              anything up.</>, <>I numeri interi il cui prodotto è c sono, per definizione, <strong>divisori di c</strong>.
              Quindi la condizione sul prodotto dà tutta la lista dei candidati prima di sommare
              qualsiasi cosa.</>),
            L(<>The sum condition cannot do that. It <strong>picks the winner out of the list</strong>,
              which is a different job and a later one.</>, <>La condizione sulla somma non può farlo. <strong>Sceglie il vincitore dalla lista</strong>,
              che è un lavoro diverso e successivo.</>),
          ]}/>
          <ExNote dark={dark} accent={pal.sand} label={L("Where the other three come from", "Da dove vengono le altre tre")}>
            {L(<><strong>−b divides c</strong> happens to be true here, because −b = 1 divides
            everything. Take x² + 5x + 6: the sum is −5, which divides neither 6 nor either of
            2 and 3.{" "}
            <strong>The formula</strong> hands back (−b ± √Δ)/2a, a divisor of c only by accident:
            x² + 5x + 5 gives (−5 ± √5)/2, which divides nothing. And <strong>constants</strong> do
            not come in pairs; what comes in a pair is the factorisation.</>, <><strong>−b divide c</strong> qui è vero per caso, perché −b = 1 divide
            tutto. Prendi x² + 5x + 6: la somma è −5, che non divide né 6 né 2 né 3.{" "}
            <strong>La formula</strong> restituisce (−b ± √Δ)/2a, un divisore di c solo per caso:
            x² + 5x + 5 dà (−5 ± √5)/2, che non divide niente. E i <strong>termini noti</strong> non
            vanno a coppie; quello che va in coppia è la scomposizione.</>)}
          </ExNote>
        </>}
        takeaway={L(<>Two conditions come out of one expansion, and they do two different jobs. The product says which pairs are worth writing down, the sum says which one of them is the answer.</>, <>Da un solo sviluppo escono due condizioni, e fanno due lavori diversi. Il prodotto dice quali coppie vale la pena scrivere, la somma dice quale di queste è la risposta.</>)}
        onDone={()=>setWhyDiv("prod")}
      />
    )}

    {found && whyDiv!==null && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.11)",border:`2px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem, 6vw, 2.2rem)",
            letterSpacing:"-0.02em",color:pal.sageT,fontWeight:800,lineHeight:1.25,textAlign:"center"}}>
            x² − x − 12 = (x {M<0?"+":"−"} {Math.abs(M)})(x {N<0?"+":"−"} {Math.abs(N)})
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,textAlign:"left",marginTop:"0.5rem"}}>
            {L(<>A product is zero when a bracket is, so the roots are the two numbers you found:{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>x₁ = {fmt(M)}</b> and{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>x₂ = {fmt(N)}</b>.</>,
            <>Un prodotto è zero quando lo è una parentesi, quindi le radici sono i due numeri che hai trovato:{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>x₁ = {fmt(M)}</b> e{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>x₂ = {fmt(N)}</b>.</>)}
          </div>
        </div>

        {/* Two cards, one idea each, both short enough to actually be read.
            A four-paragraph essay here is not. */}
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.7rem",marginBottom:"0.9rem"}}>
          <div style={{flex:1,minWidth:230,borderRadius:12,padding:"0.95rem 1rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.45rem"}}>
              {L("Why the search works", "Perché la ricerca funziona")}
            </div>
            {/* Broken where it should break. On one line this expression ran
                past the card and wrapped after the plus, leaving x₁x₂ alone
                on a third line as though it were a new thought. */}
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              fontWeight:700,color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
              <div>(x − x₁)(x − x₂)</div>
              <div>= x² − <span style={{color:pal.sandT}}>(x₁+x₂)</span>x + <span style={{color:pal.warmT}}>x₁x₂</span></div>
            </div>
            <div style={{fontSize:"1.3rem",fontWeight:600,color:TXT(pal.sand, dark),lineHeight:1.6}}>
              {L(<>−b and c <b style={{color:pal.sandT}}>are</b> the sum and the product. You were never guessing.</>,
              <>−b e c <b style={{color:pal.sandT}}>sono</b> la somma e il prodotto. Non stavi mai tirando a indovinare.</>)}
            </div>
            {/* The a-not-1 case used to be appended here, as the divisor pairs
                of a·c. This slide says twice that it runs with a leading
                coefficient of 1, so a rule for the case it has just excluded
                is a sentence a reader can only file under "why am I being
                told this now". */}
            <div className="kaus-prose" style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
              marginTop:"0.4rem"}}>
              {L(<>That is Vieta, used as a search rather than as a fact, and it is why the list is
              short:{" "}
              <b style={{color:pal.sandT}}>only the divisor pairs of c can ever work</b>, as long as
              the leading coefficient is 1 and the coefficients are whole numbers.</>,
              <>È Viète, usato come ricerca invece che come fatto, ed è per questo che la lista è
              corta:{" "}
              <b style={{color:pal.sandT}}>possono funzionare solo le coppie di divisori di c</b>, purché
              il coefficiente direttore sia 1 e i coefficienti siano interi.</>)}
            </div>
          </div>
          <div style={{flex:1,minWidth:230,borderRadius:12,padding:"0.95rem 1rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.45rem"}}>
              {L("When to stop searching", "Quando smettere di cercare")}
            </div>
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              fontWeight:700,color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem"}}>
              {L("Δ not a perfect square", "Δ non è un quadrato perfetto")}
            </div>
            <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.6}}>
              {L("Then no whole pair exists, and staring harder will not make one. Go to the formula.", "Allora non esiste nessuna coppia intera, e guardare più a lungo non la farà apparire. Passa alla formula.")}
            </div>
          </div>
        </div>

        <LevelBadge dark={dark} label={L("✓ Factoring by inspection", "✓ Scomporre a occhio")}/>
        <Next dark={dark} onClick={next} label={L("Do it once, with letters, for ever →", "Fallo una volta, con le lettere, per sempre →")}/>
      </motion.div>
    )}
  </>
}

// ── THE DERIVATION, WALKED ──────────────────────────────────────────────
// This slide is where the quadratic formula AND the discriminant come from,
// and it used to arrive as three numbered instructions. "The right becomes
// (b/2a)²−c/a. Put it over the common denominator 4a²" is four moves of
// algebra written as one imperative, and the line the whole chapter turns on
// appeared with nothing to watch. Simone: "e lo step piu importante perche e
// il procedimento per scoprire da dove viene la formula per risolvere le
// equazioni quadratiche e anche da dove viene il discriminante, quindi questi
// passaggi non li puoi sum up cosi, devi farli vivere all'utente".
//
// So nothing is skipped and nothing is done two moves at a time. One press,
// one move, the algebra written out in full, and a reason short enough to
// read before the eye goes back to the line. The two things worth noticing,
// delta assembling itself out of a common denominator and −b/2a turning out
// to be the mirror, are flagged at the step where they happen instead of
// being announced afterwards.
//
// The newest line is the only one with a border and a filled number, so a
// reader who has pressed nine times still knows which line just arrived.
function DerivationWalk({ dark, steps, shown, limit, onNext, accent, accentT }) {
  const pal = P(dark)
  const col = accent || pal.warm
  const colT = accentT || pal.warmT
  return (
    <div style={{marginBottom:"1rem"}}>
      <div aria-live="polite">
        {steps.slice(0, shown).map((st, i) => {
          const live = i === shown - 1
          return (
            <motion.div key={i} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
                padding:"0.7rem 0.8rem",borderRadius:12,marginBottom:"0.45rem",
                border:`1.5px solid ${live ? col : pal.bdr}`,
                background:live ? (dark ? `${col}14` : `${col}0b`) : "transparent"}}>
              <span aria-hidden="true" style={{flexShrink:0,width:25,height:25,borderRadius:"50%",
                background:live ? FILL(col) : "transparent",
                border:`1.5px solid ${live ? FILL(col) : pal.bdr}`,
                color:live ? "#fff" : pal.ink2,
                fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.86rem)",fontWeight:800,
                display:"flex",alignItems:"center",justifyContent:"center",marginTop:"0.2rem"}}>
                {i + 1}
              </span>
              <div style={{minWidth:0,flex:1}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,5.4vw,1.62rem)",
                  fontWeight:700,color:pal.ink,lineHeight:1.4,overflowWrap:"anywhere"}}>
                  {st.eq}
                </div>
                <div style={{fontSize:"1.14rem",color:pal.ink2,lineHeight:1.62,marginTop:"0.3rem"}}>
                  {st.why}
                </div>
                {st.flag && (
                  <div style={{marginTop:"0.55rem",padding:"0.6rem 0.75rem",borderRadius:10,
                    borderLeft:`4px solid ${pal.sand}`,
                    background:dark ? `${pal.sand}18` : `${pal.sand}0e`,
                    fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
                    {st.flag}
                  </div>
                )}
              </div>
            </motion.div>
          )
        })}
      </div>
      {shown < limit && (
        <motion.button type="button" whileHover={{y:-1}} whileTap={{scale:0.98}}
          onClick={onNext}
          style={{width:"100%",padding:"0.85rem 1rem",borderRadius:12,cursor:"pointer",
            border:`2px solid ${col}`,background:dark ? `${col}16` : `${col}0c`,
            color:TXT(colT, dark),fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
            fontWeight:800,letterSpacing:"0.07em",textTransform:"uppercase"}}>
          {shown === 0 ? L("start the derivation", "inizia la derivazione") : L("next move \u2192", "mossa successiva \u2192")}
        </motion.button>
      )}
    </div>
  )
}

// Ten moves from the general quadratic to the formula. Each line is ONE
// move away from the line above it, which is the whole discipline here: the
// moment two things happen at once the reader is reading a result instead of
// following an argument.
// A function, not a constant: its words follow the reader's language.
const derivSteps = () => [
  { eq:"ax\u00b2 + bx + c = 0",
    why:L("Every quadratic there is, written the one way they are all written.", "Ogni equazione di secondo grado esistente, scritta nell'unico modo in cui si scrivono tutte.") },
  { eq:"x\u00b2 + (b/a)x + c/a = 0",
    why:L("Divide the whole line by a. Completing a square needs a bare x\u00b2 at the front, and a cannot be zero or this was never a quadratic in the first place.", "Dividi tutta la riga per a. Per completare un quadrato serve una x\u00b2 nuda davanti, e a non può essere zero, altrimenti questa non è mai stata un'equazione di secondo grado.") },
  { eq:"x\u00b2 + (b/a)x = \u2212c/a",
    why:L("Send the constant across, exactly the way the 5 went across when you did this with numbers.", "Porta il termine noto dall'altra parte, esattamente come è passato il 5 quando l'hai fatto con i numeri.") },
  { eq:"x\u00b2 + (b/a)x + (b/2a)\u00b2 = (b/2a)\u00b2 \u2212 c/a",
    why:L("Add the completing term to both sides: half the x-coefficient, squared, which is what you just worked out.", "Aggiungi il termine che completa a entrambi i lati: metà del coefficiente di x, al quadrato, che è quello che hai appena trovato.") },
  { eq:"(x + b/2a)\u00b2 = (b/2a)\u00b2 \u2212 c/a",
    why:L("The left-hand side was built to be a square, so write it as one. x now stands in a single place on the whole line, and that is the entire point of the move.", "Il lato sinistro è stato costruito per essere un quadrato, quindi scrivilo come tale. Adesso la x sta in un solo posto in tutta la riga, ed è tutto il senso della mossa.") },
  { eq:"(x + b/2a)\u00b2 = b\u00b2/4a\u00b2 \u2212 c/a",
    why:L("Square the bracket on the right: b over 2a, squared, is b\u00b2 over 4a\u00b2.", "Eleva al quadrato la parentesi a destra: b fratto 2a, al quadrato, è b\u00b2 fratto 4a\u00b2.") },
  { eq:"(x + b/2a)\u00b2 = (b\u00b2 \u2212 4ac) / 4a\u00b2",
    why:L("Put the right-hand side over one denominator: c/a is 4ac/4a\u00b2, so the two tops meet over 4a\u00b2.", "Porta il lato destro a un solo denominatore: c/a è 4ac/4a\u00b2, quindi i due numeratori si incontrano sopra 4a\u00b2."),
    flag:L(<>Look at that top. <strong>b² − 4ac</strong> is the same Δ you were reading off the scrubber earlier in this chapter. Nobody defined it here and nobody chose it: it is what c/a turned into the moment it was put over 4a².</>, <>Guarda quel numeratore. <strong>b² − 4ac</strong> è lo stesso Δ che leggevi dal cursore prima in questo capitolo. Nessuno l'ha definito qui e nessuno l'ha scelto: è quello che è diventato c/a nel momento in cui l'hai messo sopra 4a².</>) },
  { eq:"x + b/2a = \u00b1\u221a(b\u00b2 \u2212 4ac) / 2a",
    why:L("Square root both sides. The 4a\u00b2 underneath comes out as 2a, and a square root hands back both signs at once.", "Fai la radice quadrata di entrambi i lati. Il 4a\u00b2 sotto esce come 2a, e una radice quadrata restituisce entrambi i segni insieme."),
    flag:L(<>Strictly √(4a²) is <strong>2|a|</strong> rather than 2a, since a square root is never negative. The ± is already offering both signs, so flipping the sign of the fraction only swaps which one it picks: same pair of answers either way, and the bars come off.</>, <>A rigore √(4a²) è <strong>2|a|</strong> e non 2a, perché una radice quadrata non è mai negativa. Il ± offre già entrambi i segni, quindi cambiare il segno della frazione scambia solo quale dei due sceglie: la stessa coppia di risposte in ogni caso, e il valore assoluto si può togliere.</>) },
  { eq:"x = \u2212b/2a \u00b1 \u221a(b\u00b2 \u2212 4ac) / 2a",
    why:L("Send b/2a across, and it changes sign on the way.", "Porta b/2a dall'altra parte, e strada facendo cambia segno."),
    flag:L(<>Read that line as it stands. Two answers, the same distance either side of <strong>−b/2a</strong>. A parabola is symmetric, so that midpoint is exactly where it folds: it is the x of the vertex, and you have just derived it instead of being handed it.</>, <>Leggi quella riga così com'è. Due risposte, alla stessa distanza ai due lati di <strong>−b/2a</strong>. Una parabola è simmetrica, quindi quel punto medio è esattamente dove si piega: è la x del vertice, e l'hai appena ricavata invece di riceverla.</>) },
  { eq:"x = (\u2212b \u00b1 \u221a(b\u00b2 \u2212 4ac)) / 2a",
    why:L("Both terms already sit over 2a, so they fold into one fraction.", "Entrambi i termini stanno già sopra 2a, quindi si uniscono in una sola frazione.") },
]

function QuadS7({next, dark}) {
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  // How many moves of the derivation the reader has actually asked for.
  const [walked, setWalked] = useState(0)
  // There was a `q1Done` here, set when the question was answered and read
  // nowhere: `phase` already carries "past this step" on its own, and the
  // shared MCQ explains either way. A flag that is only ever written is a
  // reader of the code being told something that is not true.
  // There used to be a `q3Done` here as well, destructured without a setter
  // and initialised to true, left over from a closing drill that no longer
  // exists. It was read in exactly one place, `phase<2 || !q3Done`, where a
  // constant true reduces the whole expression to `phase<2`. Written out as
  // what it actually says.

  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 3,
    enabled: phase < 2,
  })

  // Shared across this slide's two questions so neither can echo the
  // reaction line the
  // one before it just used.
  const sharedCorrectMsgRef = useRef(-1)
  const sharedWrongMsgRef = useRef(-1)

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:L("The quadratic formula is not a thing to memorise. It is this slide, finished.", "La formula risolutiva non è una cosa da imparare a memoria. È questa slide, finita.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={L("The Quadratic Formula", "La formula risolutiva")} eyebrowColor={pal.warm}>
        {L("The quadratic formula isn’t magic. It’s a consequence.", "La formula risolutiva non è magia. È una conseguenza.")}
      </SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>You completed a square on <b className="kaus-nowrap" style={{color:pal.warmT}}>x² + 6x</b> with real numbers in
        it. Somebody once did that same move on an equation with no numbers in it at all, just
        a, b and c, and never had to do it again. That is the whole story of this slide.</>,
        <>Hai completato un quadrato su <b className="kaus-nowrap" style={{color:pal.warmT}}>x² + 6x</b> con dei numeri
        veri dentro. Qualcuno una volta ha fatto la stessa mossa su un'equazione senza nessun numero, solo
        a, b e c, e non ha mai più dovuto rifarla. È tutta la storia di questa slide.</>)}
      </div>
    </motion.div>

    {/* Rules 2 and 5. Four beats, the previous slide's work, the "what if",
        what letters buy, and the promise, do not go in one paragraph: the
        object itself sits at hero size, one lead line under it, and the two
        sides of the comparison as cards that can be seen side by side. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{textAlign:"center",marginBottom:"1.15rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:700,
        letterSpacing:"-0.02em",color:pal.warmT,lineHeight:1.2}}>
        ax² + bx + c = 0
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5,marginTop:"0.6rem"}}>
        {L(<>Complete the square on <em>this</em>, and you solve every quadratic at once.</>,
        <>Completa il quadrato su <em>questa</em>, e risolvi ogni equazione di secondo grado in una volta.</>)}
      </div>
    </motion.div>

    {/* Phase 0: the key insight question. A derivation slide carries a
        slightly larger body size and a soft shadow, matching the enlarged MCQ
        below it. */}
    <div style={{borderRadius:16,marginBottom:"1rem",overflow:"hidden",
      background:dark?"#1a1510":"#faf7f2",
      border:`2px solid ${pal.warm}55`,
      boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 6px 24px ${pal.warm}14`}}>
      {/* Flat fill, for the reason given at the Vieta panel. */}
      <div style={{background:FILL(pal.warm),
        padding:"0.65rem 1.2rem",display:"flex",
        justifyContent:"space-between",alignItems:"center",gap:"0.8rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.92)"}}>{L("side by side", "una accanto all'altra")}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:"#fff"}}>{L("numbers · letters", "numeri · lettere")}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"1.1rem 1.3rem"}}>
      {/* Rule 5: the numbers case and the letters case sit side by side, so
          they are one comparison read in a glance, which is the whole point
          of the slide. As two sentences in one block they are not. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",gap:"0.7rem"}}>
        {[
          {tag:L("with numbers", "con i numeri"),col:pal.sage,
           eq:"x² + 6x = −5",
           note:L(<>the x-coefficient was <strong style={{color:TXT(pal.sage, dark)}}>6</strong>, and you added (6/2)² = <strong style={{color:TXT(pal.sage, dark)}}>9</strong></>, <>il coefficiente di x era <strong style={{color:TXT(pal.sage, dark)}}>6</strong>, e hai aggiunto (6/2)² = <strong style={{color:TXT(pal.sage, dark)}}>9</strong></>)},
          {tag:L("with letters", "con le lettere"),col:pal.warm,
           eq:"x² + (b/a)x = −c/a",
           note:L(<>after dividing by a, the x-coefficient is <strong style={{color:TXT(pal.warm, dark)}}>b/a</strong></>, <>dopo aver diviso per a, il coefficiente di x è <strong style={{color:TXT(pal.warm, dark)}}>b/a</strong></>)},
        ].map(({tag,col,eq,note})=>(
          <div key={tag} style={{borderRadius:12,padding:"0.8rem 0.9rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.4rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.3,marginBottom:"0.35rem"}}>{eq}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{note}</div>
          </div>
        ))}
      </div>
      </div>
    </div>

    {/* This stays mounted once answered, and `phase` still advances so
        the next section appends below it. Gating it on `!q1Done` makes it
        vanish the instant it is answered, leaving no time to read it.

        THE LINE ABOVE THE QUESTION IS GONE. "You made this exact move on
        x² + 6x, with numbers. Here the numbers are letters" was printed
        small over the ask, and the two cards directly above it are that
        same sentence already, drawn. Simone: "la scritta piccola sopra la
        domanda ti ho detto che non la voglio piu vedere da nessuna parte".
        Pi still reads the question itself out loud. */}
    <MCQ dark={dark} accent={pal.warm} topic={L("The completing term", "Il termine che completa")} flavour="listen"
      coachTip={L("Halving and squaring are two separate moves, and the order they happen in decides the answer.", "Dimezzare ed elevare al quadrato sono due mosse separate, e l'ordine in cui avvengono decide la risposta.")}
      prompt={L(<>So what do you add to <strong style={{color:pal.warmT}}>complete the square</strong> here?</>, <>Allora cosa aggiungi qui per <strong style={{color:pal.warmT}}>completare il quadrato</strong>?</>)}
      /* The glosses are gone. "half the coefficient then squared" is the
         rule from Completing the Square, two slides back in the build order
         and not one, and printing it on the correct option made the question
         answer itself. The three expressions now stand alone and the naming
         moves into the explanation. */
      options={["(b/a)²","(b/2a)²","b/2a"]}
        wrongNotes={[
          L("That squares without halving. On x² + 6x you halved 6 to get 3 and then squared it to get 9; skip the halving and you get 36, and x² + 6x + 36 is not a square.", "Così elevi al quadrato senza dimezzare. Su x² + 6x hai dimezzato 6 per avere 3 e poi l'hai elevato al quadrato per avere 9; salta il dimezzamento e ottieni 36, e x² + 6x + 36 non è un quadrato."),
          null,
          L("That is the halving without the squaring. b/2a is the number that goes INSIDE the bracket, and what gets added to the line is its square.", "Questo è il dimezzamento senza il quadrato. b/2a è il numero che va DENTRO la parentesi, e quello che si aggiunge alla riga è il suo quadrato.")
        ]}
      correct={1}
      hint={L("Write down the two operations you performed on x²+6x, in order, then run those same two on b/a.", "Scrivi le due operazioni che hai fatto su x²+6x, in ordine, poi fai le stesse due su b/a.")}
      wrongNote={L("You did this on x² + 6x and got 9 out of the 6. Write down the two operations that took you from 6 to 9, in that order, and then run the same pair on b/a without changing the order.", "L'hai fatto su x² + 6x e dal 6 hai ottenuto 9. Scrivi le due operazioni che ti hanno portato da 6 a 9, in quell'ordine, e poi fai la stessa coppia su b/a senza cambiare l'ordine.")}
      takeaway={L("A rule proved on numbers holds on letters unchanged, which is the entire reason algebra is worth the trouble.", "Una regola dimostrata sui numeri vale identica sulle lettere, ed è tutto il motivo per cui l'algebra vale la fatica.")}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          L(<>Halve the x-coefficient: half of b/a is <strong>b/2a</strong>.</>, <>Dimezza il coefficiente di x: metà di b/a è <strong>b/2a</strong>.</>),
          L(<>Square it: <strong>(b/2a)²</strong>. That is the piece that completes the square.</>, <>Elevalo al quadrato: <strong>(b/2a)²</strong>. È quello il pezzo che completa il quadrato.</>),
        ]}/>
      </>}
      onAnswer={(right)=>{ if(!right){ pi.bumpWrong(L("Two moves, and they do not commute. Squaring first and halving after does not land in the same place.", "Due mosse, e non si possono scambiare. Elevare al quadrato prima e dimezzare dopo non porta nello stesso posto.")) } }}
      onDone={()=>{
        setPhase(1)
        pi.clearWrong()
      }}
      correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
    />

    {/* Phase 1: the derivation itself, one move per press */}
    {phase >= 1 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          lineHeight:1.72,marginBottom:"0.85rem"}}>
          {L(<>Then do it. <b style={{color:pal.warmT}}>Ten moves</b>, none of them skipped, and at the
          end of them you are holding the formula.</>,
          <>Allora fallo. <b style={{color:pal.warmT}}>Dieci mosse</b>, nessuna saltata, e alla
          fine hai in mano la formula.</>)}
        </div>

        <DerivationWalk dark={dark} steps={derivSteps()} shown={walked}
          limit={phase >= 2 ? derivSteps().length : 8}
          accent={pal.warm} accentT={pal.warmT}
          onNext={()=>setWalked(w => w + 1)}/>

        {/* The question arrives where the reader actually is: eight moves
            down, with two left. It used to sit under a summary of the whole
            derivation and ask for a step nobody had been shown, which is
            what Simone meant by "non ha a che fare e manco come e giunto
            qui". It stays mounted once answered, and answering it is what
            unlocks the last two moves above. */}
        {walked >= 8 && (
          <MCQ dark={dark} accent={pal.warm} topic={L("Finishing the derivation", "Finire la derivazione")} flavour="predict"
            coachTip={L("Only two things can go wrong in this step, and both of them are bookkeeping rather than algebra.", "In questo passaggio possono andare storte solo due cose, e sono entrambe contabilità più che algebra.")}
            prompt={L(<>Two moves left, and you can see both of them from here. So{" "}
              <strong style={{color:pal.warmT}}>x = ?</strong></>, <>Mancano due mosse, e da qui le vedi tutte e due. Quindi{" "}
              <strong style={{color:pal.warmT}}>x = ?</strong></>)}
            options={["(\u2212b \u00b1 \u221a(b\u00b2\u22124ac)) / 2a","(b \u00b1 \u221a(b\u00b2\u22124ac)) / 2a","\u2212b/2a \u00b1 \u221a(b\u00b2\u22124ac)"]}
            wrongNotes={[
              null,
              L("Watch the sign as b/2a crosses over. It was added on the left, so it arrives on the right subtracted, and what stands in front of the root is \u2212b rather than b.", "Guarda il segno quando b/2a passa dall'altra parte. Era aggiunto a sinistra, quindi arriva a destra sottratto, e davanti alla radice c'è \u2212b e non b."),
              L("Those two pieces are not over the same denominator yet. The root arrives as \u221a(b\u00b2\u22124ac)/2a, because the right-hand side was over 4a\u00b2 before the square was undone.", "Quei due pezzi non hanno ancora lo stesso denominatore. La radice arriva come \u221a(b\u00b2\u22124ac)/2a, perché il lato destro stava sopra 4a\u00b2 prima di annullare il quadrato.")
            ]}
            correct={0}
            hint={L("Move the b/2a term across, mind what that does to its sign, then ask whether the two terms left could be written over one denominator.", "Porta il termine b/2a dall'altra parte, attento a cosa succede al suo segno, poi chiediti se i due termini rimasti si possono scrivere con un solo denominatore.")}
            wrongNote={L("Carry b/2a across to the right-hand side and watch the sign it arrives with. Then look at the two terms you are left with: check whether they are already over the same denominator before deciding how to write them.", "Porta b/2a sul lato destro e guarda con che segno arriva. Poi guarda i due termini che restano: controlla se hanno già lo stesso denominatore prima di decidere come scriverli.")}
            takeaway={L("The \u00b1 is not decoration: squaring destroyed a sign, so undoing the square has to hand both possibilities back.", "Il \u00b1 non è decorazione: il quadrato ha distrutto un segno, quindi annullare il quadrato deve restituire entrambe le possibilità.")}
            explanation={<>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
                {L("Both of those moves are waiting for you above. Press on and watch them land.", "Entrambe quelle mosse ti aspettano qui sopra. Vai avanti e guardale arrivare.")}
              </div>
            </>}
            onAnswer={(right)=>{ if(!right){ pi.bumpWrong(L("Everything you need is on the last line of the derivation. Move one term and read what is left.", "Tutto quello che ti serve è nell'ultima riga della derivazione. Sposta un termine e leggi cosa resta.")) } }}
            onDone={()=>{
              setPhase(2)
              pi.clearWrong()
            }}
            correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
          />
        )}
      </motion.div>
    )}

    {/* Phase 2: the formula, earned rather than given */}
    {phase >= 2 && walked >= derivSteps().length && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>
        <motion.div
          initial={{opacity:0,scale:0.92}} animate={{opacity:1,scale:1}}
          transition={{type:"spring",stiffness:180}}
          onAnimationComplete={()=>playSound("discover")}
          style={{textAlign:"center",margin:"0.5rem 0 1rem",padding:"1.25rem",
            borderRadius:16,background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.11)",
            border:`2px solid ${pal.warm}`,
            boxShadow:dark?"0 8px 26px rgba(200,96,42,0.2)":"0 8px 26px rgba(200,96,42,0.15)"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
            color:pal.warmT,fontWeight:400,lineHeight:1.5}}>
            x = <strong>−b ± √(b²−4ac)</strong>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:pal.warmT,borderTop:`1px solid ${pal.warm}44`,
            marginTop:"0.5rem",paddingTop:"0.5rem"}}>2a</div>
          <div style={{fontSize:"1.3rem",color:pal.ink2,marginTop:"0.6rem",fontStyle:"italic"}}>
            {L("Nobody handed you that. You built it.", "Nessuno te l'ha data già pronta. L'hai costruita tu.")}
          </div>
        </motion.div>

        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"1rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
          {L(<><strong style={{color:pal.sageT}}>If you ever forget it:</strong> complete the square on
          ax²+bx+c=0. Three lines and the formula is back, so nobody has to hold four symbols in the
          right order for the rest of their life.</>,
          <><strong style={{color:pal.sageT}}>Se mai la dimentichi:</strong> completa il quadrato su
          ax²+bx+c=0. Tre righe e la formula è tornata, quindi nessuno deve tenere a mente quattro simboli nel
          giusto ordine per il resto della vita.</>)}
        </div>

        {/* THE CLOSING DRILL IS GONE, AND THE SLIDE ENDS WHERE IT SHOULD.
            A final "which of these is a, b and c" question tested nothing
            the derivation above had not already made plain, and it added a
            trigger button, a banner, a hint, three options and an
            explanation to a slide that had just finished deriving the
            quadratic formula from scratch. The one thing it was really
            warning about is worth a sentence, not a quiz, so it is a
            sentence now and the question has moved to practice, where a
            drill belongs. */}
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"1rem",
          borderLeft:`4px solid ${pal.warm}`,
          background:dark?`${pal.warm}14`:`${pal.warm}0a`,
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          {L(<>One warning before you use it. In x²<strong>−</strong>x<strong>−</strong>6=0 the coefficients
          are a=1, <strong style={{color:pal.warmT}}>b=−1</strong>, <strong style={{color:pal.warmT}}>c=−6</strong>:
          the minus signs belong to b and c, they are not something you deal with afterwards.
          Nearly every formula mistake happens here, before any arithmetic starts.</>,
          <>Un avvertimento prima di usarla. In x²<strong>−</strong>x<strong>−</strong>6=0 i coefficienti
          sono a=1, <strong style={{color:pal.warmT}}>b=−1</strong>, <strong style={{color:pal.warmT}}>c=−6</strong>:
          i segni meno appartengono a b e c, non sono qualcosa di cui occuparsi dopo.
          Quasi ogni errore con la formula succede qui, prima ancora che cominci l'aritmetica.</>)}
        </div>

        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
          <LevelBadge dark={dark} label={L("✓ The Quadratic Formula", "✓ La formula risolutiva")}/>
          <Next dark={dark} onClick={next} label={L("So which road do you take? →", "Allora quale strada prendi? →")}/>
        </motion.div>
      </motion.div>
    )}
  </>
}

function QuadS8({next, dark, onGoToPractice}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [current, setCurrent] = useState(0)
  const [spotted, setSpotted] = useState({})        // id → chosen type key
  const [revealed, setRevealed] = useState(new Set())
  const [correctChosen, setCorrectChosen] = useState({}) // id → correct key (for green flash)
  // The two deferred `setState`s in `choose` below (the 600ms pause before
  // the reveal, the 900ms undo of a wrong spot) go through the module's
  // shared `later`, which clears on unmount. A bare `setTimeout` keeps no
  // handle, so tapping and leaving fires it into an unmounted slide.
  const later = useTimers()

  // Each equation has a TYPE that a mathematician would SPOT immediately.
  // The student learns to recognize these types by their structure.
  const equations = [
    {
      id:"A",
      // THE EQUATION IS NOT x² + 6x + 9 ANY MORE. x² + 6x is the expression
      // the whole completing-the-square thread runs on, and the derivation
      // slide prints "the x-coefficient was 6, and you added (6/2)² = 9"
      // in full, so this question was asking a reader to recognise a
      // perfect square that had already been built for them on the same
      // expression. It then ran on x² − 14x + 49, which is the same
      // recognition on numbers nothing else in the chapter touches, and
      // fourteen and forty-nine are two more multiplications than the point
      // needs. x² − 10x + 25 is the same shape on the easiest numbers there
      // are: 25 is a square everyone knows, and 10 is visibly twice 5.
      // Δ = 100 − 100 = 0, so the one repeated root is still the point.
      wrongNote:L("Look at the three numbers on their own before thinking about roots at all: 25 is a square, and 10 is exactly twice its root. Those two facts together are a shape, and the shape is what decides the rest.", "Guarda i tre numeri da soli prima di pensare alle radici: 25 è un quadrato, e 10 è esattamente il doppio della sua radice. Questi due fatti insieme sono una forma, ed è la forma a decidere il resto."),
      eq:"x² − 10x + 25 = 0",
      teaser:L("1, −10 and 25. Do those three look related to you?", "1, −10 e 25. Ti sembrano imparentati?"),
      types: [
        {key:"perfect", label:L("It’s a perfect square in disguise", "È un quadrato perfetto travestito"), correct:true},
        {key:"two",     label:L("Looks normal, probably two distinct roots", "Sembra normale, probabilmente due radici distinte")},
        {key:"none",    label:L("Coefficients too big, so no real roots", "Coefficienti troppo grandi, quindi nessuna radice reale")},
      ],
      reveal:{
        title:"(x − 5)² = 0",
        body:L("25 = 5², 10 = 2×5, and the middle term is negative, so the bracket is a minus: x²−10x+25 = (x−5)², and the only root is x=5. A perfect square puts its vertex exactly on the x-axis, so you get one tangent touch and nothing more.", "25 = 5², 10 = 2×5, e il termine centrale è negativo, quindi nella parentesi c'è un meno: x²−10x+25 = (x−5)², e l'unica radice è x=5. Un quadrato perfetto mette il vertice esattamente sull'asse x, quindi hai un solo contatto tangente e niente di più."),
        disc:0, col:pal.sand,
      }
    },
    {
      id:"B",
      wrongNote:L("There is no x term here, so move the 1 across and the equation reads x² = −1. Ask what values x² is allowed to take before asking how many solutions there are.", "Qui non c'è il termine in x, quindi sposta l'1 dall'altra parte e l'equazione diventa x² = −1. Chiediti quali valori può assumere x² prima di chiederti quante soluzioni ci sono."),
      eq:"x² + 1 = 0",
      teaser:L("No x term at all. Just x² and a positive constant.", "Nessun termine in x. Solo x² e un termine noto positivo."),
      types: [
        {key:"two",  label:L("Two roots, one positive and one negative", "Due radici, una positiva e una negativa")},
        {key:"none", label:L("No real roots, since x² can’t equal a negative number", "Nessuna radice reale, perché x² non può valere un numero negativo"), correct:true},
        {key:"one",  label:L("One root at x=0", "Una radice in x=0")},
      ],
      reveal:{
        title:L("x² = −1, impossible in ℝ", "x² = −1, impossibile in ℝ"),
        body:L("x² is never negative, so x²+1 is at least 1. There is no algebra to do here and no algebra that would help: the curve sits a full unit above the axis and stays there. It does have solutions, just not real ones: x=±i.", "x² non è mai negativo, quindi x²+1 vale almeno 1. Qui non c'è algebra da fare e nessuna algebra aiuterebbe: la curva sta un'unità intera sopra l'asse e ci resta. Le soluzioni ci sono, solo che non sono reali: x=±i."),
        disc:-4, col:"#A32D2D",
      }
    },
    {
      id:"C",
      wrongNote:L("No x term again, so this is x² = 9, and 9 is a square. Ask how many numbers square to 9, and then whether a product of two brackets could say the same thing.", "Di nuovo niente termine in x, quindi è x² = 9, e 9 è un quadrato. Chiediti quanti numeri al quadrato danno 9, e poi se un prodotto di due parentesi potrebbe dire la stessa cosa."),
      eq:"x² − 9 = 0",
      teaser:L("No x term. The constant is −9. Notice anything about 9?", "Nessun termine in x. Il termine noto è −9. Noti qualcosa su 9?"),
      types: [
        {key:"diff",  label:L("It’s a difference of squares: (x−3)(x+3)", "È una differenza di quadrati: (x−3)(x+3)"), correct:true},
        {key:"none",  label:L("Negative constant, so no real roots", "Termine noto negativo, quindi nessuna radice reale")},
        {key:"one",   label:L("One root at x=3", "Una radice in x=3")},
      ],
      reveal:{
        title:"(x−3)(x+3) = 0",
        body:L("a²−b² = (a−b)(a+b). So x²−9 = (x−3)(x+3), and the roots are x=3 and x=−3. The difference of two squares is one of the most useful factoring tricks there is, and once you see it there is nothing left to do.", "a²−b² = (a−b)(a+b). Quindi x²−9 = (x−3)(x+3), e le radici sono x=3 e x=−3. La differenza di due quadrati è uno dei trucchi di scomposizione più utili che esistano, e una volta che la vedi non resta niente da fare."),
        disc:36, col:pal.sage,
      }
    },
    {
      id:"D",
      wrongNote:L("Simple coefficients do not make an equation easy. Work Δ = b² − 4ac out with a = 1, b = 1 and c = 1 before deciding anything from how the thing looks.", "Coefficienti semplici non rendono facile un'equazione. Calcola Δ = b² − 4ac con a = 1, b = 1 e c = 1 prima di decidere qualsiasi cosa dal suo aspetto."),
      eq:"x² + x + 1 = 0",
      teaser:L("The simplest possible coefficients: 1, 1, 1. Surely solvable?", "I coefficienti più semplici possibili: 1, 1, 1. Sicuramente risolvibile?"),
      types: [
        {key:"easy",  label:L("Three 1s, so definitely integer roots", "Tre 1, quindi di sicuro radici intere")},
        {key:"two",   label:L("Two real roots, it’s just a normal quadratic", "Due radici reali, è solo un'equazione normale")},
        {key:"none",  label:L("No real roots: Δ<0 despite the simple look", "Nessuna radice reale: Δ<0 nonostante l'aspetto semplice"), correct:true},
      ],
      reveal:{
        title:L("x² + x + 1 = 0 has no real solution", "x² + x + 1 = 0 non ha soluzioni reali"),
        body:L("Three ones, and Δ = 1 − 4 = −3 before you have finished reading the thing. x²+x+1 can’t be factored over ℝ at all. Its roots are x=(−1±i√3)/2, which means the plainest-looking quadratic on this slide is the one that needs a whole new kind of number.", "Tre uni, e Δ = 1 − 4 = −3 prima ancora di finire di leggerla. x²+x+1 non si può scomporre affatto in ℝ. Le sue radici sono x=(−1±i√3)/2, il che vuol dire che l'equazione dall'aspetto più semplice di questa slide è quella che ha bisogno di un tipo di numero tutto nuovo."),
        disc:-3, col:"#A32D2D",
      }
    },
  ]

  // One deal per equation, built once. The lists are keyed by `key`, so the
  // deal moves the position on screen and nothing else; without it each
  // equation offers its three readings in the same order every time, and the
  // reader can learn the shape of the right row instead of the equation.
  const [typeDeals] = useState(() => {
    const out = {}
    for (const eq of equations) {
      const idx = eq.types.map((_,i)=>i)
      for (let i=idx.length-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]] }
      out[eq.id] = idx
    }
    return out
  })
  const done = equations.every(eq => revealed.has(eq.id))
  // THE CLOSING WORD PROBLEM IS NOT PART OF THE SUMMARY. Reading the last
  // equation used to put the four tells and a whole worked word problem on
  // screen in the same instant, so the summary of the chapter was read with
  // its own appendix already open underneath. It waits to be asked for.
  const [lastThing, setLastThing] = useState(false)
  const cur = equations[current]

  // DECLARED BEFORE `choose`, WHICH CALLS IT. This sat below both `choose`
  // and `goNext`, and a `const` referenced before its declaration has run is
  // a temporal dead zone throw, not an undefined. It survived only because
  // nothing calls `choose` during the first render pass, which is a
  // property of the call order rather than of the code.
  const pi = useCoachCompanion({
    dark,
    hint: L("Read the numbers before you do any arithmetic. Is one of them a perfect square, or is a whole term missing?", "Leggi i numeri prima di fare qualsiasi conto. Uno di loro è un quadrato perfetto, o manca un termine intero?"),
    wrongThreshold: 4,
    enabled: !done,
  })

  // Four equations get spotted in the same slide-visit, so a single fixed
  // "you got it" sentence would repeat up to four times in a row. Vary it and
  // name the actual equation each time.
  const lastSpotMsg = useRef(-1)
  // The wrong pick is wiped off the board after 900ms so the reader can go
  // again; the SENTENCE about it has to outlive that, or the only thing
  // left of a wrong answer is a board that looks untouched.
  const [wrongFor, setWrongFor] = useState({})
  function choose(id, key) {
    if(spotted[id]) return
    const eq = equations.find(e=>e.id===id)
    const right = eq.types.find(t=>t.key===key)?.correct
    tally.mark("spot"+id, !!right)
    setSpotted(s=>({...s,[id]:key}))
    if(right){
      pi.clearWrong()
      setWrongFor(w=>{ const n={...w}; delete n[id]; return n })
      playSound("discover")
      coachSay("correct", randomVariant(SPOT_CORRECT, lastSpotMsg)(eq.eq))
      setCorrectChosen(p=>({...p,[id]:key}))
      later(()=>setRevealed(r=>new Set([...r,id])),600)
    } else {
      pi.bumpWrong()
      playSound("wrong")
      setWrongFor(w=>({...w,[id]:key}))
      coachSay("challenge",L("Each of these four gives itself away through a missing term or a perfect square. Check whether there is an x term at all before you decide anything about the roots.", "Ognuna di queste quattro si tradisce con un termine mancante o un quadrato perfetto. Controlla se c'è almeno il termine in x prima di decidere qualsiasi cosa sulle radici."))
      later(()=>setSpotted(s=>{const n={...s};delete n[id];return n}),900)
    }
  }

  function goNext() {
    if(current < equations.length-1){
      setCurrent(c=>c+1)
      playSound("tick")
    }
  }

  const isRevealed = revealed.has(cur.id)

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:L("Four equations, one glance each. Read the numbers before you touch the algebra.", "Quattro equazioni, un'occhiata ciascuna. Leggi i numeri prima di toccare l'algebra.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={L("Structural Fluency", "Fluidità strutturale")} eyebrowColor={pal.sage}>
        {L("Learn to read an equation.", "Impara a leggere un'equazione.")}
      </SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginTop:"0.5rem"}}>
        {L(<>You now have three ways into the same equation: hunt the pair, complete the square, or
        run the formula. All three always work. The thing nobody is taught, and the only thing
        left to learn here, is <b style={{color:pal.sageT}}>which one to reach for</b>, and
        that is decided before you write a single line, by looking.</>,
        <>Adesso hai tre modi per entrare nella stessa equazione: cercare la coppia, completare il quadrato, o
        usare la formula. Tutti e tre funzionano sempre. La cosa che nessuno insegna, e l'unica cosa
        che resta da imparare qui, è <b style={{color:pal.sageT}}>quale scegliere</b>, e
        si decide prima di scrivere una sola riga, guardando.</>)}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.15}}
      className="kaus-cardx" style={{borderLeft:`5px solid ${pal.sage}`,
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        borderRadius:"0 14px 14px 0",padding:"0.9rem 1.2rem",marginBottom:"1.1rem"}}>
      {/* Rules 1 and 5: the "spot it" stage direction lives as a pill on
          the equation card below, and the idea stays here as one lead line
          rather than a three clause paragraph. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.5,fontWeight:600}}>
        {L(<>A mathematician <strong style={{color:pal.sageT}}>recognises the type</strong> before solving anything.</>,
        <>Un matematico <strong style={{color:pal.sageT}}>riconosce il tipo</strong> prima di risolvere qualsiasi cosa.</>)}
      </div>
    </motion.div>

    {/* Progress dots */}
    <div style={{display:"flex",gap:"0.5rem",marginBottom:"1rem",justifyContent:"center"}}>
      {equations.map((_,i)=>(
        <motion.div key={i}
          animate={{scale: i===current?1.2:1}}
          style={{width:10,height:10,borderRadius:"50%",
            background:revealed.has(equations[i].id)?pal.sage:i===current?pal.warm:pal.bdr,
            transition:"background 0.3s"}}/>
      ))}
    </div>

    {/* Each equation already spotted stays on the page as the line it
        earned: the equation, the type it turned out to be, and its Δ. The
        slide is a comparison across the four, and it used to show them one
        at a time with the previous one deleted. */}
    {equations.some((e,i)=>i<current&&revealed.has(e.id))&&<div style={{display:"flex",
      flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {equations.map((e,i)=>(i<current&&revealed.has(e.id))?(
        <div key={e.id} style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.3rem 0.7rem",
          padding:"0.5rem 0.8rem",borderRadius:12,borderLeft:`4px solid ${e.reveal.col}`,
          background:dark?`${e.reveal.col}12`:`${e.reveal.col}09`}}>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
            color:pal.ink,whiteSpace:"nowrap"}}>{e.eq}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>
            {e.types.find(t=>t.correct)?.label}
          </span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:TXT(e.reveal.col, dark),whiteSpace:"nowrap"}}>
            Δ = {String(e.reveal.disc).replace("-","\u2212")}
          </span>
        </div>
      ):null)}
    </div>}

    {/* Current equation */}
    <motion.div key={cur.id} initial={{opacity:0,x:20}} animate={{opacity:1,x:0}}
      transition={{type:"spring",stiffness:300}}>

      {/* Equation, rule 2: hero size and weight, springing in on every new
          equation, with the "spot the type" instruction reduced to a pill on
          the card itself instead of a sentence above it. */}
      <div style={{textAlign:"center",margin:"0.5rem 0 0.8rem",padding:"1.2rem 1rem",
        borderRadius:16,background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${isRevealed?cur.reveal.col:pal.bdr}`,
        transition:"border-color 0.4s"}}>
        {/* THE EQUATION IS THE WHOLE CARD, so it may not break: at a flat
            2.6rem "x² − 10x + 25 = 0" wrapped after the equals sign and left
            the 0 alone on a line of its own, which reads as two statements. */}
        <motion.div key={cur.id} initial={{scale:1.12,opacity:0.5}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:380,damping:20}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.7rem,7.2vw,2.6rem)",
            letterSpacing:"-0.02em",whiteSpace:"nowrap",
            color:pal.ink,fontWeight:700,lineHeight:1.2}}>
          {cur.eq}
        </motion.div>
        {!isRevealed && (
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.8rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
            background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
            borderRadius:20,padding:"0.4rem 1rem"}}>
            <motion.span animate={{opacity:[1,0.35,1]}} transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>👁</motion.span>
            {L("Spot the type", "Riconosci il tipo")}
          </div>
        )}
      </div>

      {/* The teaser used to sit open above the options doing the spotting
          for the reader. It is the thing to notice, so it arrives with the
          reveal, where it reads as the tell rather than the answer. */}
      {isRevealed&&<div style={{fontSize:"1.2rem",color:pal.warmT,fontWeight:600,
        marginBottom:"0.8rem",textAlign:"center",lineHeight:1.5}}>
        💡 {cur.teaser}
      </div>}

      {/* Type options, before the reveal */}
      {!isRevealed && (typeDeals[cur.id]||[]).map(o=>cur.types[o]).map(({key,label},i)=>{
        const isRight = correctChosen[cur.id]===key
        const isWrong = spotted[cur.id]===key
        const col = isRight?pal.sage:isWrong?"#A32D2D":pal.sand
        return (
        <motion.button key={key} whileTap={{scale:0.97}} whileHover={{x:4}}
          onClick={()=>choose(cur.id,key)}
          className="kaus-cardx" style={{display:"flex",alignItems:"center",gap:"0.7rem",width:"100%",
            padding:"0.85rem 1.1rem",marginBottom:"0.5rem",borderRadius:12,
            border:`1.5px solid ${isRight||isWrong?col:`${pal.sand}55`}`,
            textAlign:"left",fontSize:"1.2rem",cursor:"pointer",fontWeight:500,
            lineHeight:1.5,
            background:isRight?"rgba(45,90,78,0.15)"
              :isWrong?"rgba(163,45,45,0.12)"
              :dark?"rgba(255,255,255,0.04)":"#fff",
            color:TXT(isRight?pal.sageT:isWrong?"#A32D2D":pal.ink, dark),
            transition:"all 0.2s"}}>
          <span aria-hidden="true" style={{width:28,height:28,borderRadius:"50%",flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            background:isRight||isWrong?col:`${pal.sand}1f`,
            color:isRight||isWrong?"#fff":TXT(pal.sand, dark),
            border:isRight||isWrong?"none":`1.5px solid ${pal.sand}66`}}>
            {isRight?"\u2713":isWrong?"\u2717":String.fromCharCode(65+i)}
          </span>
          <span>{label}</span>
        </motion.button>
      )})}
      {/* The four equations used to share one spoken sentence between them,
          which could not be about any of them in particular. Each carries
          its own now, on screen, and it names the reading that was missed
          rather than the answer. */}
      {!isRevealed && wrongFor[cur.id] && (
        <WrongNote dark={dark} top>{cur.wrongNote}</WrongNote>
      )}

      {/* Reveal: the satisfying moment */}
      {isRevealed && (
        <motion.div initial={{opacity:0,y:-8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:250}}>
          <div className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"0.8rem",
            background:dark?`${cur.reveal.col}18`:`${cur.reveal.col}0d`,
            border:`2px solid ${cur.reveal.col}`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",letterSpacing:"-0.015em",
              color:TXT(cur.reveal.col, dark),fontWeight:700,marginBottom:"0.6rem",lineHeight:1.3}}>
              {cur.reveal.title}
            </div>
            {/* Rule 3: the discriminant has a referent on screen, its actual
                value, in the same colour as this reveal and as the equation's
                border, next to what it predicts, rather than being asserted
                in a clause at the end of a paragraph. */}
            <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
              padding:"0.4rem 0.9rem",borderRadius:20,marginBottom:"0.7rem",
              border:`1.5px solid ${cur.reveal.col}`,
              background:dark?`${cur.reveal.col}1e`:`${cur.reveal.col}12`}}>
              <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>Δ =</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                // A negative Δ printed straight from the data arrives with
                // JavaScript's hyphen-minus, next to the U+2212 used in
                // every hand-written minus on the slide. Same fix as the
                // discriminant slide.
                color:TXT(cur.reveal.col, dark)}}>{String(cur.reveal.disc).replace("-","\u2212")}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:TXT(cur.reveal.col, dark)}}>
                {cur.reveal.disc>0?L("two real roots", "due radici reali"):cur.reveal.disc===0?L("one repeated root", "una radice doppia"):L("no real roots", "nessuna radice reale")}
              </span>
            </div>
            {/* No reveal ends with a clause naming Δ's sign and what it
                confirms: the chip directly above has just printed Δ's value
                and its meaning in the same colour, and the chip is the better
                of the two. */}
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
              {cur.reveal.body}
            </div>
          </div>

          {current < equations.length-1 ? (
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.warm}55`}} onClick={goNext}
              style={{padding:"0.65rem 1.6rem",background:pal.warmF,border:"none",
                borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,
                cursor:"pointer"}}>
              {L("Next equation →", "Prossima equazione →")}
            </motion.button>
          ) : null}
        </motion.div>
      )}
    </motion.div>

    {/* Final summary */}
    {/* AN ADDITION, NOT AN ENTRANCE. This block arrived with an 8px rise
        and a two-tenths delay after the button that summons it, and the
        button disappears at the same moment, so pressing it read as the
        page changing rather than as something being added under what is
        already there. A plain fade, straight away, in place. */}
    {done && (
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.25}}>
        <ScrollToQ deps={[done]}/>
        <div className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"1rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
          border:`2px solid ${pal.sage}`}}>
          {/* Rule 5: four separate recognition rules get one card each, in
              the colour of the reveal they came from, so the summary reads as
              a set of tells rather than as a paragraph with line breaks. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.7rem"}}>
            {L("You can now read equations.", "Adesso sai leggere le equazioni.")}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.55rem"}}>
            {[
              {col:pal.sand,tell:L("perfect square", "quadrato perfetto"),then:L("one root, vertex on the axis", "una radice, vertice sull'asse")},
              {col:"#A32D2D",tell:L("no x term, constant with the same sign as a", "niente termine in x, termine noto con lo stesso segno di a"),then:L("no real roots", "nessuna radice reale")},
              {col:pal.sage,tell:L("difference of squares", "differenza di quadrati"),then:L("two roots, symmetric around 0", "due radici, simmetriche rispetto a 0")},
              {col:"#A32D2D",tell:L("simple-looking but Δ < 0", "aspetto semplice ma Δ < 0"),then:L("complex roots only", "solo radici complesse")},
            ].map(({col,tell,then})=>(
              <div key={tell} style={{borderRadius:12,padding:"0.6rem 0.8rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.05em",textTransform:"uppercase",color:TXT(col, dark)}}>{tell}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,marginTop:"0.2rem"}}>→ {then}</div>
              </div>
            ))}
          </div>
          {/* THREE CLOSING PARAGRAPHS STOOD HERE AND TWO OF THEM SAID THE
              SAME THING. One listed the four tells again in prose, directly
              under the four cards that had just drawn them; one said Δ
              confirms what the structure suggested; one said fluent people
              do less algebra because they looked first. The cards carry the
              tells, so what is left is the single line the slide exists to
              leave behind. */}
          <div style={{fontSize:"1.3rem",fontWeight:600,color:TXT(pal.sage, dark),lineHeight:1.75,marginTop:"0.9rem"}}>
            {L("Fluent people are not faster at the algebra. They do less of it, because they looked first.", "Chi è fluido non è più veloce con l'algebra. Ne fa di meno, perché prima ha guardato.")}
          </div>
        </div>

        {/* NOBODY HANDS YOU THE EQUATION.
            Chapter 1 declares a `word-problems` skill and the practice pool
            carries three questions against it, and until now not one slide
            put a sentence in front of the reader and turned it into a
            quadratic. That is a topic tested and never taught.
            It sits here, last, because it needs the whole chapter: the story
            below gives up a sum and a product, which is Vieta read
            backwards, and the equation it builds factors on sight by the
            tells above. Nothing new has to be learned to follow it, which is
            why it belongs at the end rather than at the start. */}
        <ContinueButton dark={dark} done={lastThing} onClick={()=>setLastThing(true)}
          color={pal.sand} label={L("Nobody will hand you ax² + bx + c = 0", "Nessuno ti darà ax² + bx + c = 0")}/>

        {lastThing && (
        <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.25}}
          className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"1rem",
          background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",
          border:`2px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.16em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.6rem"}}>{L("one last thing", "un'ultima cosa")}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
            color:pal.sandT,fontWeight:700,lineHeight:1.35,marginBottom:"0.5rem"}}>
            {L("Nobody will hand you ax² + bx + c = 0.", "Nessuno ti darà ax² + bx + c = 0.")}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.3rem"}}>
            {L("They will hand you a sentence. Here is one.", "Ti daranno una frase. Eccone una.")}
          </div>
          <div style={{borderRadius:12,padding:"0.8rem 1rem",marginBottom:"0.2rem",
            background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.035)",
            borderStyle:"solid",borderWidth:1,borderColor:`${pal.sand}3d`,
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.7,fontStyle:"italic"}}>
            {L(<>A rectangular plot has a perimeter of 26 metres and an area of 40 square metres.
            How long are its sides?</>,
            <>Un terreno rettangolare ha un perimetro di 26 metri e un'area di 40 metri quadrati.
            Quanto sono lunghi i suoi lati?</>)}
          </div>
          <ExSteps dark={dark} accent={pal.sand} steps={[
            L(<>Two sides, so two unknowns. Call them x₁ and x₂.</>, <>Due lati, quindi due incognite. Chiamale x₁ e x₂.</>),
            L(<>Perimeter 26 means the two sides together come to 13, so{" "}
              <strong>x₁ + x₂ = 13</strong>.</>, <>Perimetro 26 vuol dire che i due lati insieme fanno 13, quindi{" "}
              <strong>x₁ + x₂ = 13</strong>.</>),
            L(<>Area 40 means <strong>x₁ · x₂ = 40</strong>.</>, <>Area 40 vuol dire <strong>x₁ · x₂ = 40</strong>.</>),
            L(<>You have met that pair before. A sum and a product are exactly what a
              quadratic keeps in its coefficients.</>, <>Questa coppia l'hai già incontrata. Una somma e un prodotto sono esattamente quello che
              un'equazione di secondo grado tiene nei suoi coefficienti.</>),
          ]}/>
          <ExFormula dark={dark} accent={pal.sand} formula="x² − 13x + 40 = 0"
            caption={L(<>The sum enters negated, the product enters as it stands. And by the tells
              above you never solve this: 5 and 8 multiply to 40 and add to 13, so the plot
              is <strong>5 by 8</strong>.</>, <>La somma entra cambiata di segno, il prodotto entra così com'è. E con i segnali
              qui sopra non la risolvi nemmeno: 5 e 8 moltiplicati danno 40 e sommati 13, quindi il terreno
              è <strong>5 per 8</strong>.</>)}/>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.85rem"}}>
            {L(<>The sentence never said the word quadratic. It gave you a sum and a product, and
            that <b style={{color:pal.sandT}}>is</b> a quadratic, already written down.</>,
            <>La frase non ha mai detto “secondo grado”. Ti ha dato una somma e un prodotto, e
            quello <b style={{color:pal.sandT}}>è</b> un'equazione di secondo grado, già scritta.</>)}
          </div>
        </motion.div>
        )}

        {/* The badge and the way into practice are NOT behind that press.
            This is the chapter's last slide, so the only way forward is the
            practice button: hiding it behind an optional extra would leave a
            reader who does not press the seam with nowhere to go. */}
        <LevelBadge dark={dark} label={L("✓ Quadratic Equations, complete", "✓ Equazioni di secondo grado, completato")}/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2,boxShadow:"0 6px 20px rgba(200,96,42,0.3)"}}
          whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.9rem",
            background:pal.warmF,border:"none",borderRadius:12,color:"#fff",
            fontSize:"1.12rem",fontWeight:700,cursor:"pointer",marginTop:"0.8rem"}}>
          {L("Go to Practice →", "Vai alla Pratica →")}
        </motion.button>
      </motion.div>
    )}

    {/* Nothing fades in under the options to ask "What's special about
        this one?". The teaser chip above the options has already asked that,
        about this specific equation rather than in general terms, and two
        prompts for one idea is one too many. */}
  </>
}

// ── No module-local practice mode ────────────────────────────────────────────
// There is deliberately no `PracticeMode` component and no view==="practice"
// branch in this file. `view` is seeded from the `mode` prop, so it can hold
// "practice", but Module.jsx mounts every chapter as <ModuleComponent
// mode="learn"> and nothing renders a practice view here, so every route into
// practice, in every chapter, lands in PracticeSession instead.
//
// A module-local practice mode is not merely inert, either. It carries its
// own question bank, its own scoring and its own coach lines, all of which
// drift away from the real practice engine where nobody can see the drift,
// and an editing pass over it is spent on rows no learner can ever be shown.
// The only practice in this project is the one that actually runs.

// This function declares no local components of its own. One named
// `SectionTitle` would shadow the module's own and silently restyle every
// slide heading, which is a live trap for anyone editing here.
function buildSlides(dark) {
  const pal = P(dark)

  return [
    // S0: real module-intro slide, no mechanics yet, just the topic.
    { accent: pal.warm, content: ({next,dark}) => <QuadS0 next={next} dark={dark}/> },

    // S1: three parameters, one at a time, predict each effect
    { accent: pal.warm, content: ({next,dark}) => <QuadS1 next={next} dark={dark}/> },

    // S2: discriminant cases, the algebra, the geometry, the beautiful part
    { accent: pal.sage, content: ({next,dark}) => <QuadS2 next={next} dark={dark}/> },

    // S3: compute Δ yourself, then predict
    { accent: pal.warm, content: ({next,dark}) => <QuadS3 next={next} dark={dark}/> },

    // S4: Vieta, playground first, formulas after, challenge uses them
    { accent: pal.sage, content: ({next,dark}) => <QuadS4 next={next} dark={dark}/> },

    // S5: completing the square, find the number yourself
    { accent: pal.warm, content: ({next,dark}) => <QuadS5 next={next} dark={dark}/> },

    // S6: factoring, predict the pair before the game
    { accent: pal.sage, content: ({next,dark}) => <QuadS6 next={next} dark={dark}/> },

    // S7: the quadratic formula, needed first, then it appears
    { accent: pal.warm, content: ({next,dark}) => <QuadS7 next={next} dark={dark}/> },

    // S8: classify with Δ, a diagnostic tool
    { accent: pal.sage, content: ({next,dark,onGoToPractice}) => <QuadS8 next={next} dark={dark} onGoToPractice={onGoToPractice}/> },
  ]
}

// ── Chapter shell and landing page ───────────────────────────────────────────
// Where Pi appears in this module it is as a compact, mostly-see-through text
// box low in the viewport, at a normal size, with the world behind it fully
// visible and unchanged: the register is an NPC passing a remark, not a
// full-screen scene that takes the page over, which wears out fast.
//
// The landing page itself carries zero Pi presence. No greeting beats and no
// preview puzzle widget, just the written intro below, clean and ordered: a
// large coloured equation, a drawn-in parabola touch, and a real-world
// applications row.

export default function QuadraticModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Module already skips its own
  // Learn/Practice intro for such a visit, so this component must not then
  // open its OWN landing page offering the same two choices again: being sent
  // somewhere and then asked where you want to go is not a deep link.
  const [view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))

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
  const [slide,setSlide]=useState(startSlide||0)
  // Clicking Previous has to bring a slide back as the reader left it, not as
  // if they were seeing it for the first time. Giving the visible slide's
  // whole subtree a `key={slide}` inside AnimatePresence makes React unmount
  // it completely on the way out and build a brand new one, with fresh
  // useState everywhere, on the way back, which resets every answered
  // question and every playground drag. So `visited` tracks every slide index
  // the reader has ever reached in this Learn session, and the render below
  // keeps every visited slide's component mounted from then on, merely hidden
  // with CSS `display` when it is not the current one. Its internal state,
  // answered and collapsed flags, drag positions, revealed hints, all of it,
  // sits there untouched until the reader scrolls back to it. A slide not yet
  // reached is not mounted at all, so nothing narrates or plays a sound
  // before the reader actually arrives on it.
  const [visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` is extended here, from the current slide, and not only inside
  // goNext. Every other way of arriving at a slide, Previous or resuming a
  // saved session at an index nobody walked to in THIS session, otherwise
  // moves `slide` to an index the render guard below still counts as
  // unvisited, and the page arrives empty with only the header on it.
  // Tracking it here covers every route in, including ones added later,
  // instead of patching each navigation callback.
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
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  // Nothing here narrates. Every slide carries its own short `SlideIntro`
  // (see each slide's own function), where Pi speaks once per slide-visit,
  // over content that is already fully visible and interactive, then gets out
  // of the way. A generic one-line CoachGuide on first Learn-entry is barely
  // ever seen, and an ambient corner `coachSay` on every "Next" click has Pi
  // talking twice over the same transition, so neither belongs here.
  //
  // The landing page has no greeting either: Pi stays fully silent and the
  // overlay stays hidden until the reader actually steps into Learn.
  useEffect(()=>{ piSilence(); stopSpeaking() },[])
  // ONE RULE, DRIVEN BY THE VIEW, INSTEAD OF TWO ONE-WAY SWITCHES.
  // Hiding the figure happened once on mount and showing it happened only
  // inside enterLearn, which left two ways to end up with the wrong one.
  // A reader resuming a saved session lands with `sent` set, so the view
  // starts at "learn", the mount effect hid the overlay, and nothing ever
  // turned it back on: a whole chapter with Pi missing from the corner.
  // Going back from the first slide returns to the landing page, which is
  // meant to be coach-free, and left him standing there. The corner belongs
  // to Learn and to nothing else, so that is what this says, once.
  // Practice is not covered here: PracticeSession claims the corner itself
  // for as long as it is mounted, and a second opinion from this module
  // would fight it.
  useEffect(()=>{
    if(view==="practice") return
    setCoachOverlayVisible(view==="learn")
  },[view])
  // And the corner is given back when this chapter goes. Leaving from the
  // landing page would otherwise carry "hidden" out of the module with it,
  // into whatever the reader opens next.
  useEffect(()=>()=>{ setCoachOverlayVisible(true) },[])
  // Entering Learn swaps views without resetting scroll position of its own
  // accord, so a landing page that had been scrolled down would open the
  // first slide mid-scroll, dropping the reader into the middle of something
  // they have not seen the start of. Same scroll-to-top pattern
  // `goNext`/`goPrevOrExit` use below. Pi's overlay follows the view on its
  // own, in the effect above.
  function enterLearn(){
    setView("learn")
    scrollPageToTop()
  }
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    scrollPageToTop()
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}

  let body
  if(view==="landing")body=(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      {/* A coach-free written intro. The equation is a big,
          per-variable-coloured Fraunces display rather than a tiny uppercase
          mono tag, and the hand-drawn parabola sits beside it in the open
          space to the right, in normal flow. Absolutely positioning that
          parabola puts it BEHIND the equation text, overlapping it. */}
      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          <span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}>x²+</span>
          <span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>x+</span>
          <span style={{color:pal.sandT}}>c</span><span style={{color:pal.ink}}>=0</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at low opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every chapter has the same one, so none is announced. */}
        <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 12 Q 75 108 142 12" fill="none" stroke={pal.warm} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={L(<>Where a straight line<br/>starts to bend.</>, <>Dove una retta<br/>comincia a piegarsi.</>)}
        blurb={L(<>The Babylonians were solving these on clay tablets four thousand years ago, with no symbols and no algebra, because somebody needed the side of a field from its area. <strong style={{color:pal.warmT}}>The same curve turns up in a thrown ball and in a satellite dish</strong>, and neither of them knows about the other.</>,
          <>I Babilonesi risolvevano queste equazioni su tavolette d'argilla quattromila anni fa, senza simboli e senza algebra, perché qualcuno aveva bisogno del lato di un campo partendo dalla sua area. <strong style={{color:pal.warmT}}>La stessa curva compare in una palla lanciata e in un'antenna parabolica</strong>, e nessuna delle due sa dell'altra.</>)}/>

      {/* Applications row: a few real places this exact shape shows up,
          each one its own item staggering in on load, rather than a list
          named inside a sentence. */}

<ChapterDoors n={1} dark={darkMode} pal={pal}
        learnDesc={L("From what a parabola actually is to the formula, built rather than handed over, with the discriminant, Vieta, completing the square and factoring on the way.", "Da cos'è davvero una parabola fino alla formula, costruita invece che consegnata, passando per il discriminante, Viète, il completamento del quadrato e la scomposizione.")}
        practiceDesc={L("Get a few right in a row and it starts handing you the harder ones.", "Indovinane qualcuna di fila e comincia a darti quelle più difficili.")}
        onLearn={()=>enterLearn()} onPractice={()=>onGoToPractice?.()}/>

      
    </motion.div>
  )
  else {
    function goPrevOrExit(){
      stopSpeaking(); piSilence();
      if(slide>0){
        setSlide(s=>Math.max(s-1,0))
        scrollPageToTop()
      }else{
        setView("landing")
      }
    }
    body=(
      <div>
        <div style={{display:"flex",alignItems:"center",gap:"1rem",
          maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
          <motion.button whileHover={{ scale:1.03, x:-2 }} whileTap={{ scale:0.97 }}
            onClick={goPrevOrExit}
            style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
              padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
              fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
              textTransform:"uppercase",cursor:"pointer",minHeight:40,
              display:"flex",alignItems:"center",gap:"0.4rem",
              boxShadow:`0 2px 8px ${pal.warm}14`}}>
            {L("← Previous", "← Indietro")}
          </motion.button>
          {/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
            before that a hairline doing nothing. Simone: "non mi piace
            proprio la linea colorata che hai messo a sinistra di 4 / 10 per
            far vedere a che punto siamo, non ha senso, lo si sa già con
            solo il numero, levala". The counter says it, so the bar was the
            same fact drawn twice. What is left is the space that pushes the
            counter to the right-hand end of the row. */}
        <div style={{flex:1,minWidth:0}}/>
        <div style={{display:"flex",alignItems:"baseline",gap:"0.25rem",flexShrink:0,
          fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.2rem",fontWeight:800,color:pal.warmT,
            letterSpacing:"-0.01em"}}>{slide+1}</span>
          <span style={{fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>/ {slides.length}</span>
        </div>
        </div>
        {/* See the `visited` note above `useState` near the top of this
            component. Every slide the reader has ever reached stays mounted
            here permanently, with display:none when it is not the current
            one, instead of being swapped for a fresh instance on every
            navigation, so Previous returns a slide exactly as it was left.
            Framer Motion still plays each slide's own enter animation, but
            only the one time it first mounts: flipping `display` back and
            forth on an already-mounted node never re-triggers `initial` to
            `animate`, so revisiting a slide shows it instantly, mid-progress,
            with no replayed intro animation and no replayed coach narration.
            */}
        <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
          {slides.map((s,i)=>{
            if(!visited.has(i) && i!==slide) return null
            return (
              <div key={i} style={{display:i===slide?"block":"none"}}>
                <motion.div
                  initial={{opacity:0,y:24,scale:0.98}}
                  animate={{opacity:1,y:0,scale:1}}
                  transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
                  className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                    borderTop:`3px solid ${s.accent}`,borderRadius:16,
                    padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
                    boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
                  <SlideScope id={"m1s"+i}>{s.content({
                    next:goNext,
                    dark:darkMode,
                    onGoToPractice:goToPractice,
                    onComplete,
                  })}</SlideScope>
                  <SlideAside n={1} i={i} dark={darkMode} />
                </motion.div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return body
}
