import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import Path from "../SlidePath"
import { motion, AnimatePresence } from "framer-motion"
import { piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"
import { litText, figHalo, whiteOn, quietText, axisLabel, mutedText } from "../textSafe"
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
// ── playSound ──────────────────────────────────────────────────────────────
// A single AudioContext is built on first use and reused. One Learn pass
// through this module fires playSound dozens of times, every tapped OpRow,
// every answer, the cycloid race finishing, and browsers cap live contexts
// per document, WebKit at four to six. Past the cap the constructor throws,
// the bare catch swallows it, and every sound in the module goes silent for
// the rest of the session with nothing in the console.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── Deferred UI steps, cleared on unmount ──────────────────────────────────
// Several setTimeout calls in this module schedule a setState. With no handle
// kept, a component unmounted inside the delay goes on firing into a dead
// tree and holds its entire closure alive. `later` is the same call with the
// handle kept and cleared on unmount.
function useTimers(){
  const handles=useRef([])
  useEffect(()=>()=>{handles.current.forEach(clearTimeout);handles.current=[]},[])
  return(fn,ms)=>{
    const h=setTimeout(()=>{
      handles.current=handles.current.filter(x=>x!==h)
      fn()
    },ms)
    handles.current.push(h)
    return h
  }
}
// Anti-repeat picker for Coach Pi's reaction lines. It remembers the last
// variant shown at a given call site, through a local useRef(-1), so the
// exact same sentence never lands twice in a row there.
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
// Warm, varied correct-answer lines for Pi's in-box reaction, picked through
// randomVariant so a run of right answers never repeats a sentence.
const CORRECT_LINES=[
  "Yes. You tracked the point, not the trail it leaves behind.",
  "That is t doing the steering, and you caught it doing it.",
  "You read motion straight out of an equation, which is what this chapter is for.",
  "You kept x(t) and y(t) apart in your head. That is the skill.",
  "Yes, and it took me embarrassingly long to stop staring at the curve instead.",
  "That is it. The curve is only the trail. The point is the thing.",
  "Right. The parameter was the missing variable and you put it back in.",
  "Nothing on that graph told you t. You worked it out anyway.",
  "Correct. One clock, two coordinates, and the shape falls out of the pair.",
  "Yes. A curve that no single equation in x and y could describe, described anyway.",
  "That one. You asked when rather than where, which is the switch this chapter is for.",
  "Got it, and the same curve run at a different speed is still the same curve. You kept those apart.",
]
// The same, in Italian.
const CORRECT_LINES_IT=[
  markItalian("Sì. Hai seguito il punto, non la scia che si lascia dietro."),
  markItalian("È t che sta guidando, e l'hai beccato a farlo."),
  markItalian("Hai letto il moto direttamente da un'equazione, che è proprio lo scopo di questo capitolo."),
  markItalian("Hai tenuto x(t) e y(t) separati nella tua testa. Questa è l'abilità."),
  markItalian("Sì, e io ci ho messo un tempo imbarazzante a smettere di fissare la curva invece."),
  markItalian("È così. La curva è solo la scia. La cosa è il punto."),
  markItalian("Giusto. Il parametro era la variabile che mancava e tu l'hai rimessa dentro."),
  markItalian("Niente in quel grafico ti diceva t. L'hai ricavato lo stesso."),
  markItalian("Corretto. Un orologio, due coordinate, e la forma esce dalla coppia."),
  markItalian("Sì. Una curva che nessuna singola equazione in x e y poteva descrivere, descritta lo stesso."),
  markItalian("Quella. Hai chiesto quando invece di dove, che è proprio il cambio per cui esiste questo capitolo."),
  markItalian("Esatto, e la stessa curva percorsa a un'altra velocità è sempre la stessa curva. Hai tenuto le due cose separate."),
]
// Encouraging, never-scolding wrong-answer lines, shared by every MCQ and
// NumQ in this module so a wrong pick always gets a real if brief human
// reaction instead of one repeated static line.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const WRONG_LINES=[
  "No. Follow x and y one at a time as t ticks forward.",
  "Not it. Are you reading the shape, or following the point. Those are different questions and only one of them is being asked.",
  "Not this one. If the shape is what is wanted, get rid of t first. If the motion is, do not.",
  "Close. Picture the point sliding as t counts up, then come back to it.",
  "No. Pin one coordinate down first and the other stops arguing.",
  "No. t is the dial you turn, not a place on the curve. Every miss in this chapter is one of those being read as the other.",
  "Not that. Look again at where t actually sits inside x(t) and y(t).",
  "Not it. Put t = 0 in and see where the point starts. That alone rules out most of these.",
  "Close. A picture cannot tell you direction of travel on its own, so check whether that is what is being asked for.",
  "No. Two different parametrisations can draw exactly the same picture, so say which one you are being asked about.",
]
// The same, in Italian.
const WRONG_LINES_IT=[
  markItalian("No. Segui x e y uno alla volta mentre t avanza."),
  markItalian("Non è questa. Stai leggendo la forma, o stai seguendo il punto? Sono domande diverse e ne viene fatta solo una."),
  markItalian("Non questa. Se si vuole la forma, togli prima t. Se si vuole il moto, no."),
  markItalian("Quasi. Immagina il punto che scivola mentre t sale, poi torna qui."),
  markItalian("No. Fissa prima una coordinata e l'altra smette di discutere."),
  markItalian("No. t è la manopola che giri, non un posto sulla curva. Ogni errore in questo capitolo è una delle due cose letta come l'altra."),
  markItalian("Non quella. Guarda di nuovo dove sta davvero t dentro x(t) e y(t)."),
  markItalian("Non è questa. Metti t = 0 e guarda da dove parte il punto. Questo da solo esclude quasi tutte."),
  markItalian("Quasi. Un disegno da solo non ti dice il verso di percorrenza, quindi controlla se è quello che ti viene chiesto."),
  markItalian("No. Due parametrizzazioni diverse possono disegnare esattamente la stessa figura, quindi di' su quale ti viene chiesto."),
]
// Every question carries a `bridge` written for THAT question, rather than a
// generic tease rolled at random from a shared pool. A line that fits any
// question on any slide is by definition about none of them, so Pi either has
// something worth saying here or says nothing at all.

// The Cartesian frame. Every module owns its own copy, by convention.
//
// A curve floating on two grey threads is a PICTURE of a curve. The same
// curve on a numbered frame is a curve you can READ. The second half of that
// is the harder half, so, deliberately: the axis lines are recessive ink and
// never an accent colour, the numbers wear a text token rather than the
// curve's colour, the tick step is CHOSEN so ticks land no closer than ~26px
// apart, nothing is drawn outside the box, and the origin gets a single 0.
//
// `sx` and `sy` are pixels per unit and are deliberately separate: a plot
// that squashes one axis and then labels both the same way prints numbers
// that are lies, which is worse than no numbers at all.
//
// `W`/`H` are the box the frame may draw in, not always the whole viewBox:
// where a single svg holds a plane on the left and time graphs on the right,
// the plane passes the divider as its `W` so the frame stops at its own
// panel.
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
// that crosses one passes behind it instead of through it, and `haloW` widens
// that outline for a figure where what crosses the numbers is not a line but
// something solid.
// 12.2 rather than 11.5. The number is in VIEWBOX units and these plots are
// drawn in a box a little wider than the card they land in, so 11.5 arrived
// on the page at 11.2px, just under the floor this project holds figure type
// to. Measured across the chapters, the scale sits near 0.97, so 12.2 lands
// at about 11.8.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 12.2, part = "all", bg, haloW = 5, yNums = true }) {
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
  const halo = figHalo(bg || (dark ? "#110e06" : "#fdf8f0"), haloW)
  const fmt  = v => (Math.round(v * 100) / 100).toString().replace("-", "−")
  const stepX = niceStep(sx, minPx), stepY = niceStep(sy, minPx)
  const xs = [], ys = []
  for (let v = stepX; ox + v * sx < W - 10; v += stepX) xs.push(v)
  for (let v = stepX; ox - v * sx > 10; v += stepX) xs.push(-v)
  for (let v = stepY; oy - v * sy > 10; v += stepY) ys.push(v)
  for (let v = stepY; oy + v * sy < H - 10; v += stepY) ys.push(-v)
  const showX = oy > 6 && oy < H - 6, showY = ox > 6 && ox < W - 6
  // A number needs room to sit in, and on a plot whose origin hugs an edge
  // there is none: the y labels are right-aligned, so an origin ten pixels
  // from the left clips their leading digit, and an x axis close to the floor
  // pushes its labels out of the viewBox. Rather than dropping the numbers,
  // or faking the origin, which would print lies, they move to the roomy side
  // of the axis.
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
      {/* yNums: a plot that prints its own heights beside the points does not
          also want them down the axis, and on a frame this size the two sets
          land on each other. */}
      {nums && showY && yNums && ys.map(v => (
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

// The eyebrow above each slide heading carries a short coloured tick before
// it, sits a touch larger and more widely tracked, and reads as a real
// section marker. `size`/`track` keep each slide's own baseline, and this
// module runs three eyebrow scales, so each keeps its own proportions instead
// of being flattened to one.

// ── Sym ─────────────────────────────────────────────────────────────────────
// One lowercase mathematical symbol inside a label the house style sets in
// uppercase. Every eyebrow, pill and card heading in this project is
// uppercased, which is right for words and wrong for a letter that IS a
// number: the chapter teaches that t is the parameter this whole chapter is about, and the label then shows it in
// capitals, where it is a different symbol or an English word.
// The style stays; the letter is exempted.
const Sym = ({children}) => <span style={{textTransform:"none"}}>{children}</span>

function SlideEyebrow({children,dark,color,center,size="1.07rem",track="0.09em",gap="1.3rem"}){
  const pal=P(dark)
  const col=color||pal.sand
  return(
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

// SlideIntro: Pi has one short line about the slide's topic, but never speaks
// on mount. It silently waits for the first interaction, a pointerdown or
// scroll caught by a one-shot window listener, before speaking, and never
// gates the content below it.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves the answers already given, while this intro arms a listener on
  // `window`, which does not care which slide is on screen. Clicking Next is
  // itself a pointerdown, so the slide being left would open ITS intro while
  // hidden and its Coach would speak with priority, interrupting whatever
  // else is talking: two guides then advance against each other and the
  // visible box dies mid sentence and comes back. A slide hidden with
  // display:none has no offsetParent; one merely scrolled past still has one.
  // That is the distinction this needs.
  const onScreen=()=>{const el=anchorRef.current;return !!el&&el.offsetParent!==null}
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
  // Moving on while this intro is still talking hides the slide but keeps
  // this component mounted, so the guide would hold the voice channel and
  // fight the next slide's intro for it. Close it instead.
  useEffect(()=>{
    if(!open)return
    const t=setInterval(()=>{if(!onScreen())setOpen(false)},400)
    return()=>clearInterval(t)
  },[open])
  return(<>
    <span ref={anchorRef} aria-hidden="true" style={{display:"block",height:0}}/>
    <CoachGuide open={open} dark={dark} beats={beats} onDone={()=>setOpen(false)}/>
  </>)
}
// Custom drag-based scrubber for the parameter t: a horizontal track with a
// round knob the student drags directly, with no native <input type="range">.
// Dragging always calls onDragStart, which typically pauses any
// auto-animation, before reporting the new value, so scrubbing always hands
// control to the reader.
//
// An instruction belongs on the control, not in a paragraph beside it, so
// `pulse` makes the knob breathe a soft halo until it is touched for the
// first time. Every slide that owns a t-scrubber can then drop its "drag this
// to..." sentence and keep the affordance.
function TScrub({dark,value,onChange,min=0,max,step=0.01,accent,disabled,onDragStart,pulse,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const[touched,setTouched]=useState(false)
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const frac=Math.min(1,Math.max(0,(clientX - rect.left - 14) / Math.max(1, rect.width - 28)))
    const raw=min+frac*(max-min)
    return Math.round(raw/step)*step
  }
  function down(e){
    if(disabled||!trackRef.current)return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    setTouched(true)
    onDragStart?.()
    onChange(valAt(e.clientX))
  }
  function move(e){ if(dragging&&!disabled) onChange(valAt(e.clientX)) }
  function up(){ setDragging(false) }
  const pct=Math.min(100,Math.max(0,(value-min)/(max-min)*100))
  return(
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, disabled: disabled,
        // Keyboard changes count as engagement too: see the note on
        // QuadraticModule's VarBar. Without this the reader can move the
        // dial with the arrow keys and whatever the drag was meant to
        // unlock stays shut.
        onChange: v => { if(!disabled){ setTouched(true); onDragStart?.(); onChange(v) } }})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: disabled})} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{position:"relative",height:30,borderRadius:16,touchAction:"none",
        cursor:disabled?"default":dragging?"grabbing":"grab",
        background:dark?"rgba(255,255,255,0.09)":"rgba(0,0,0,0.08)",
        opacity:disabled?0.5:1,margin:"0.3rem 0"}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`calc(${pct}% + ${(14 - pct*28/100).toFixed(2)}px)`,
        borderRadius:16,background:accent,opacity:0.32,pointerEvents:"none"}}/>
      {pulse&&!touched&&!disabled&&(
        <motion.div animate={{left:`calc(${pct}% + ${(14 - pct*28/100).toFixed(2)}px)`}}
          transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
          style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",boxSizing:"border-box",
            transform:"translate(-50%,-50%)",pointerEvents:"none"}}>
          <motion.div animate={{scale:[1,2.1,1],opacity:[0.7,0,0.7]}}
            transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}
            style={{width:"100%",height:"100%",borderRadius:"50%",
              border:`2.5px solid ${accent}`}}/>
        </motion.div>
      )}
      <motion.div animate={{left:`calc(${pct}% + ${(14 - pct*28/100).toFixed(2)}px)`}}
        transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",boxSizing:"border-box",
          background:accent,border:"3px solid #fff",
          boxShadow:"0 3px 12px rgba(0,0,0,0.35)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// The project-wide replacement for "drag the thing that does the thing"
// paragraphs: two or three words, a bobbing arrow, one pill.
function DoPill({dark,col,icon="↔",children,center}){
  return(
    <div style={{display:"flex",justifyContent:center?"center":"flex-start"}}>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),
        background:dark?`${col}22`:`${col}12`,border:`1.5px solid ${col}`,
        borderRadius:20,padding:"0.4rem 1rem"}}>
        <motion.span animate={icon==="↕"?{y:[0,4,0]}:{x:[0,4,0]}}
          transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>{icon}</motion.span>
        {children}
      </div>
    </div>
  )
}
// Three chips under a playground: what it lets you change, what to watch
// while you change it, and what it proves. The third carries the weight, so
// the point of a control is never left for the reader to guess at. A
// playground that cannot answer the third one is a toy.
// A slide's load-bearing result gets hero treatment, a plain statement of
// what it MEANS, and a line on when to reach for it. This is the house shape
// for that: nothing about it is decorative.
function KeyIdea({dark,col,eyebrow,formula,means,use,size="clamp(1.75rem,7.2vw,2.3rem)"}){
  const pal=P(dark)
  return(
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${col}`,
      boxShadow:dark?`0 8px 30px ${col}22`:`0 6px 22px ${col}18`}}>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem 1rem",textAlign:"center",
        background:dark?`${col}16`:`${col}0b`}}>
        {eyebrow&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.45rem"}}>{eyebrow}</div>}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:size,fontWeight:800,
          color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>{formula}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:use?"0.6rem":0}}>
          {means}
        </div>
        {/* Same row, same reason as the one in the other modules: the label
            beside the note leaves the note two or three words a line on a
            phone, so below 620px the label becomes a kicker above it. */}
        {use&&<><style>{`
          .pm-reach { display:flex; gap:0.6rem; align-items:flex-start; }
          .pm-reach > :first-child { flex-shrink:0; padding-top:0.22rem; }
          .pm-reach > :last-child { min-width:0; }
          @media (max-width:620px) {
            .pm-reach { display:block; }
            .pm-reach > :first-child { padding-top:0; display:block; margin-bottom:0.3rem; }
          }
        `}</style>
        <div className="pm-reach" style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark)}}>reach for it</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark)}}>quando ti serve</span></>)}
          <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.68}}>{use}</div>
        </div></>}
      </div>
    </div>
  )
}
function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.warmF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.warm}44`}}>{label||"Continue →"}</motion.button>}
// ── OPTION HUES ────────────────────────────────────────────────────────────
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already telling you the answer before you have picked it.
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
// One paragraph for every `explanation` gives every explanation in the
// project the same shape however different its content. These four pieces are
// the vocabulary an explanation is built from instead. A call site picks the
// one or two that fit ITS idea, which is what keeps each explanation looking
// like itself rather than like a template.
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

// The closed hint button carries a slow looping pulse ring and a periodic
// bulb wiggle, and the reveal gets a gradient header, a spring-in bulb pop
// and a soft coloured shadow, so asking for help reads as a small reward
// rather than a plain expand.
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
            {/* The hint payload gets as much attention as the button that
                opens it, and all three treatments work on hints that are
                plain strings, so no call site has to change: the text is set
                at 1.23rem, it arrives one sentence at a time rather than as
                a block, and anything an author marked with strong picks up
                the monospace face and coloured underline the explanation
                panel already uses, so a formula inside a hint reads as a
                formula. */}
            {/* Pi presents the hint, and stays SILENT here on purpose: the
                text beside the portrait is the delivery, and a second voice
                reading it over the challenge coach would be two Pis at
                once. */}
            <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
              borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              {/* The beat markers are a thread, not numerals: a hairline rail
                  with a dot on each beat, the sequence expressed by position
                  instead of notation, with a soft ring on the last dot so the
                  payoff line reads as the landing point. A small digit inside
                  a filled disc is too small to read and too heavy to ignore,
                  and it carries no information either, since two or three
                  sentences read top to bottom are already in order. Each
                  marker sits in a cell exactly one line-height tall and
                  centres inside it, so it lands on the first line at any type
                  size rather than being nudged there by a hand-tuned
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
// Both question components below open with a real CHALLENGE banner, an icon,
// a word and a gradient underline, the per-call label sits in a filled pill
// beside it, and Pi opens with a line before the first answer lands.
//
// An identical header on every question carries no information about what
// sort of moment it is, so the banner declares its KIND: a quick check, a
// trap, a prediction, the last one on an idea. Icon, wording and the rule
// underneath all change with it, which is what stops two consecutive
// questions reading as the same question. The prop is optional and defaults
// to "work", so no existing call site breaks.
const CHALLENGE_FLAVOURS={
  work:    {icon:"🛠",  label:"Put it to work",          rule:"solid"},
  quick:   {icon:"⚡",  label:"Quick one",               rule:"dotted"},
  trap:    {icon:"🪤",  label:"Mind the trap",           rule:"dashed"},
  predict: {icon:"🔮",  label:"Call it before you look", rule:"solid"},
  listen:  {icon:"👂",  label:"Were you listening?",     rule:"dotted"},
  prove:   {icon:"🧾",  label:"Prove it",                rule:"double"},
  last:    {icon:"🏁",  label:"Last one on this",        rule:"solid"},
}
// The same, in Italian.
const CHALLENGE_FLAVOURS_IT={
  work:    {icon:"🛠",  label:markItalian("Mettilo all'opera"),          rule:"solid"},
  quick:   {icon:"⚡",  label:markItalian("Una veloce"),               rule:"dotted"},
  trap:    {icon:"🪤",  label:markItalian("Occhio alla trappola"),           rule:"dashed"},
  predict: {icon:"🔮",  label:markItalian("Dillo prima di guardare"), rule:"solid"},
  listen:  {icon:"👂",  label:markItalian("Stavi ascoltando?"),     rule:"dotted"},
  prove:   {icon:"🧾",  label:markItalian("Dimostralo"),                rule:"double"},
  last:    {icon:"🏁",  label:markItalian("L'ultima su questo"),        rule:"solid"},
}
function ChallengeBanner({dark,col,topic,flavour="work"}){
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return<>
          {/* A FILLED BAR, NOT A LABEL AND A HAIRLINE.
          This sits at the moment the slide stops explaining and starts
          asking, which is the one place a reader most needs to be told by
          looking rather than by reading. Coloured type over a thin rule was
          the same weight as every other line on the page and announced
          nothing. Filled with the accent, carrying white type, it reads at a
          glance as the head of a thing you are about to do: the shape the
          later chapters use over every playground they own. */}
      <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.9rem",padding:"0.6rem 1rem",borderRadius:12,
        boxShadow:dark?`0 6px 22px ${col}22`:`0 4px 16px ${col}18`,
        background:dark
          ? `linear-gradient(135deg, ${col}55, ${col}99)`
          // THE SECOND STOP USED TO BE AN ALPHA. `${c}cc` is the accent at
          // 80% over the page, which is lighter than the accent itself, so a
          // bar whose dark end passed still ran white type over a washed-out
          // tail: measured 2.31:1 on the subtitle. Both stops are solid now,
          // each walked down by whiteOn until white clears the bar, which
          // keeps the light-to-dark run and loses the hole in it.
          : `linear-gradient(135deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:"#fff"}}>{FLAV.label}</span>
      </div>
      {topic&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        // A WHITE VEIL UNDER WHITE TYPE. The pill lightened the bar it sits
        // on by 18%, so the label lost the contrast the bar had been tuned to
        // give it: 2.31:1. Darkening the pill keeps it reading as a pill and
        // keeps the word readable.
        letterSpacing:"0.06em",textTransform:"uppercase",color:"#fff",
        background:"rgba(0,0,0,0.16)",border:"1px solid rgba(255,255,255,0.34)",
        padding:"0.18rem 0.55rem",borderRadius:20}}>{topic}</span>}
    </div>
  </>
}

// No line sits above the options announcing that the options are options:
// content of that kind earns none of the reader's attention however well it
// is drawn, and a slide is judged by what it makes the reader read. What
// survives is what pays for itself, the hand-over above the arena, because it
// is about the lesson just left, and the hint, because the reader asks for
// it. `coachTip` is a different thing and is live: QuestionCard renders it
// through CoachRead, under the ask.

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

// A labelled reasoning header separates Pi's reaction from the why, and the
// scoped `.mcq-explain` rule gives every <strong> already written into these
// explanations the monospace face in ITS OWN inline colour, so the computed
// x(t)/y(t) values pop out of the prose with zero content rewriting.
//
// A value highlighted out of context says only "this is a number", so the
// highlight is a coloured rule under the value, which keeps it inside the
// sentence that gives it meaning. The steps hang off one accent rail with the
// final line carrying the weight, and the takeaway leads, at heading size, on
// a wrong answer too: whoever just missed it is the reader who most needs the
// point stated before the working explains it.
function ExplainPanel({dark,children}){
  const pal=P(dark)
  return<div className="mcq-explain" style={{marginTop:"0.9rem"}}>
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>Come ne segue</span></>)}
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
          letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>{tr(<>
          the one thing to keep
        </>, <>l'unica cosa da tenere</>)}</div>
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

// ── The challenge arena ────────────────────────────────────────────────────
// A banner, a line of prose and a vertical stack of full-width buttons, all
// on the same background as the lesson above, reads as more page rather than
// as a moment. The challenge is a self-contained panel instead: bordered,
// tinted in the slide's accent, with a soft radial glow in one corner, so the
// reader can SEE where the reading stops and the test starts without reading
// a word. Everything inside sits on `position:relative` so the glow stays
// behind it.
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
// mistaken for one more paragraph of the lesson. Pi's read of the question
// lives inside this card, under the ask and under a hairline, rather than as
// a second talking portrait below it.
function QuestionCard({dark,col,children,answered,coachTip,bridge}){
  const pal=P(dark)
  return<div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1.1rem",
    border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
    marginBottom:"1rem"}}>
    {/* THE SET-UP IS THE CARD'S FIRST LINE. It used to be rendered
        above the challenge banner, outside this card, with its own avatar
        and speaker button, so one question arrived as two blocks. */}
    <AskBlock lead={(answered)?null:(bridge)} node={children} col={col} dark={dark}/>
    {/* Pi's read of the question: `coachTip` is rendered here through
        CoachRead, under the ask, so a tip written into a question bank is
        actually seen. */}
    <CoachRead tip={coachTip} answered={answered} dark={dark} col={col} id="param-qcard"/>
  </div>
}

// The one-line rail above the answers: how many there are, then whether the
// reader is still hunting or done.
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
  flavour,bridge,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[tried,setTried]=useState(()=>new Set())
  const[reaction,setReaction]=useState("")
  // Anti-repeat refs created fresh inside every instance only ever stop ONE
  // question repeating itself, so two sibling questions on the same slide
  // could still land on the exact same reaction line back to back. A slide
  // that mounts several questions passes ONE shared ref pair down to all of
  // them; a single-question slide passes nothing and keeps its own private
  // refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`, the rule that applies, the trap,
  // or what to look at first, in place of a generic tease, and a question
  // with no tip simply gets no read. The tip is read, not spoken, so nothing
  // collides with the bridge and nothing has to wait for it.
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  return<Arena dark={dark} col={col}>
    {/* Pi's read of the question sits inside that card, under the ask, so nothing
        is withheld and nothing is stacked on top. */}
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
        const isSpent=tried.has(i)&&!isSelected
        const dimmed=isSpent||(ok&&!isSelected)   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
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
          whileHover={!ok&&!tried.has(i)?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok&&!tried.has(i)?{scale:0.975}:{}}
          onClick={()=>{if(ok||tried.has(i))return;setSel(i);if(i===newCorrect){playSound("correct");setReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef));onAnswer(true)}else{playSound("wrong");setTried(prev=>new Set(prev).add(i));setReaction(randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),wrongMsgRef));onAnswer(false)}}}
          style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",
            fontSize:"1.3rem",cursor:(ok||tried.has(i))?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,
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
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("That’s it.", "È quella."):tr("Not that one.", "Non quella."))} size={36} showBubble={true} autoSpeak dark={dark}/>
        {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      </div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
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
  flavour,bridge,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  const[reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // Same as MCQ: the read sits inside the card and is silent, so nothing
  // holds it back for the length of the bridge.
  function react(ok2){setReaction(ok2?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),wrongMsgRef))}
  async function check(){if(!val.trim()||res!==null)return;try{const ok2=checkNumeric(val,answer);setRes(ok2);react(ok2);onAnswer?.(ok2)}catch{setRes(false);react(false)}}
  return<Arena dark={dark} col={col}>
    <ChallengeBanner dark={dark} col={col} topic={topic} flavour={flavour}/>
    <QuestionCard dark={dark} col={col} answered={res!==null} coachTip={coachTip}>{q}</QuestionCard>
    {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    <PickRail dark={dark} label={res===null?tr("Type your answer", "Scrivi la tua risposta"):res?tr("Solved", "Risolta"):tr("Try again", "Riprova")}/>
    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{delay:0.08,type:"spring",stiffness:290,damping:22}}
      style={{display:"flex",gap:"0.6rem"}}>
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
          <Coach mood={res?"correct":"wrong"} message={reaction||(res?tr("That’s it.", "È quella."):tr("Not that one.", "Non quella."))} size={36} showBubble={true} autoSpeak dark={dark}/>
        </div>
        <Takeaway dark={dark}>{takeaway}</Takeaway>
        <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
      </motion.div>}
    </AnimatePresence>
  </Arena>
}

// OpRow is one clickable "perform this algebra step yourself" row. It shows
// the step's un-done state until tapped; tapping reveals the transformed
// equation, which may keep templating live values, for instance from a
// running t. It stays locked, disabled and greyed, until `enabled`, so a
// sequence of these teaches its own order without a paragraph of
// instructions.
function OpRow({col,label,before,after,done,enabled,onClick,doneNote,dark}){
  const pal=P(dark)
  // A row that is not open yet says so three times over: a plain border, a
  // button that reads "locked", and a 0.45 fade on top of both. The fade was
  // the one that did damage, because the line it dimmed is the INSTRUCTION
  // for opening the row, "locked: square both first", at 2.22:1. The row is
  // marked unavailable for assistive tech instead, and the type it carries
  // steps down to the project's off-state grey rather than dissolving.
  const off = !enabled && !done
  return<motion.div layout aria-disabled={off||undefined} style={{borderRadius:12,overflow:"hidden",
    border:`2px solid ${done?col:enabled?`${col}70`:pal.bdr}`,marginBottom:"0.6rem"}}>
    <div style={{padding:"0.75rem 1rem",
      background:done?(dark?`${col}18`:`${col}0d`):dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.03)",
      display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.8rem",flexWrap:"wrap"}}>
      {/* THE EQUATION GETS THE WHOLE ROW. Sharing it with the button left
          213px for an expression that needs 283, so the longest steps were
          clipped at the right-hand edge on an ordinary phone. The button
          drops underneath instead, where there is room for both. */}
      <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"0.35rem 0.7rem",flex:"1 1 100%",minWidth:0}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:off?quietText(dark):TXT(col, dark),letterSpacing:"0.08em",flexShrink:0}}>{label}</div>
        {/* The equation below is the thing the reader transforms with their
            own taps and the only part of the row that changes, so it is the
            hero of the builder and is sized like one, well clear of the
            0.86rem label beside it. */}
        {/* nowrap keeps an equation in one piece, which is what it is for.
            The locked-state strings are instructions, not formulas, and the
            longest of them was being clipped mid-word, so those wrap. And a
            long equation cannot hold one line inside 174px at 320: a CLIPPED
            equation is worse than a wrapped one, so past 22 characters it
            wraps too. */}
        <AnimatePresence mode="wait">
          <motion.div key={done?"after":"before"} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            transition={{duration:0.22}}
            className={(()=>{const t=String(done?after:before);return /^(locked|bloccato):/.test(t)||t.length>22?undefined:"kaus-nowrap-wide"})()}
            style={{minWidth:0,flex:"1 1 100%",fontFamily:"'DM Mono',monospace",
              fontSize:"clamp(0.95rem, 4.2vw, 1.35rem)",fontWeight:800,
              color:done?TXT(col, dark):off?quietText(dark):TXT(pal.ink2, dark),lineHeight:1.35}}>
            {done?after:before}
          </motion.div>
        </AnimatePresence>
      </div>
      {/* EVERY ROW'S BUTTON READS THE SAME. Four of these stack on one
          slide and each says "Do it" or "locked", so by tab alone there is
          nothing to tell them apart: the step's own name is printed at the
          head of the row and goes into the button's name too. The visible
          word does not change. */}
      {!done&&<motion.button whileHover={enabled?{scale:1.05}:{}} whileTap={enabled?{scale:0.95}:{}}
        onClick={onClick} disabled={!enabled}
        aria-label={enabled?`Do it: ${label}`:`locked: ${label}`}
        style={{minHeight:44,padding:"0.45rem 1rem",borderRadius:6,border:"none",
          cursor:enabled?"pointer":"default",
          background:enabled?whiteOn(col):dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)",
          color:TXT(enabled?"#fff":pal.ink2, dark),fontFamily:"'DM Mono',monospace",
          fontSize:"1.03rem",fontWeight:700,flexShrink:0}}>
        {enabled?tr("Do it →", "Fallo →"):tr("locked", "bloccato")}
      </motion.button>}
      {done&&<span style={{fontSize:"1.3rem",color:TXT(col, dark),flexShrink:0}}>✓</span>}
    </div>
    {done&&doneNote&&<div style={{padding:"0.55rem 1rem",
      background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.6)",
      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>{doneNote}</div>}
  </motion.div>
}

// ── S1: What is a parametric equation, told as a film reel ───────────────────
// This intro is a guided, button-advanced walkthrough rather than the generic
// three-card template. A persistent filmstrip strip up top, five numbered
// frames with sprocket holes, tracks progress through the story, a viewfinder
// bezel frames whichever beat is live, and the real-world examples live as
// their own small frames in a mini reel, anchored to the idea instead of
// decorating it.
// Five chips sharing one phone-wide row have about seven monospace
// characters each, so "t ENTERS" over "the clock" and "THE REEL" over "where
// t runs" each broke into four lines while their neighbours sat at two, and
// no two chips in the row started their second line at the same height.
// Every name and every caption here is inside the seven, so the row is five
// chips of two lines.
// SEVEN WAS ONE TOO MANY. Measured in the browser rather than counted, a
// chip gives 48.6px of content and this face runs about 8px a character, so
// seven characters need 56 and the two chips that used all seven ("x²+y²=1"
// and "t: 0→2π") stood three lines tall beside three that stood two. Six is
// the budget, and the caption under a chip names its beat rather than
// stating it in full: the circle's equation arrives at full size further
// down the slide, where it has the room to be read.
const PAR_FRAMES=[
  {label:"STILL",sub:"y = x²"},
  {label:"TAKE 2",sub:"circle"},
  {label:"CUE t",sub:"clock"},
  {label:"ROLLING",sub:"0→2π"},
  {label:"TEST",sub:"4 takes"},
]
// The same, in Italian.
const PAR_FRAMES_IT=[
  {label:markItalian("FERMO"),sub:"y = x²"},
  {label:markItalian("CIAK 2"),sub:markItalian("circonferenza")},
  {label:markItalian("ENTRA t"),sub:markItalian("orologio")},
  {label:markItalian("MOTORE"),sub:"0→2π"},
  {label:markItalian("PROVA"),sub:markItalian("4 ciak")},
]
function ParSprockets({dark}){
  const dot=i=><span key={i} style={{width:5,height:5,borderRadius:"50%",
    background:dark?"rgba(255,255,255,0.14)":"rgba(0,0,0,0.13)",flexShrink:0}}/>
  return <div style={{display:"flex",justifyContent:"space-between",padding:"0 10px",marginBottom:2}}>
    {Array.from({length:14},(_,i)=>dot(i))}
  </div>
}
function Par_S1({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[scanX,setScanX]=useState(0)
  const[scanning,setScanning]=useState(true)
  const[circT,setCircT]=useState(0)
  const[circPlaying,setCircPlaying]=useState(false)
  const[circDone,setCircDone]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  const scanRef=useRef(null)
  // THE SCANNING LINE BELONGS TO THE READER. It used to sweep back and
  // forth on a timer, for ever, while the reader watched it find two
  // heights on the circle. That is the chapter's whole wall, and it was
  // being walked into on the reader's behalf. It still sweeps on its own
  // until the first touch, so nobody arrives at a dead frame, and from
  // that touch on the line goes where the finger goes. Finding the two
  // heights yourself, by putting the line somewhere and seeing what it
  // hits, is a different thing from being shown them.
  const scanBoxRef=useRef(null)
  const dragRef=useRef(false)
  const scanFromEvent=e=>{
    const el=scanBoxRef.current; if(!el)return
    const r=el.getBoundingClientRect(); if(!r.width)return
    const u=(e.clientX-r.left)/r.width
    setScanX(Math.max(0.03,Math.min(0.97,u)))
  }
  const scanDown=e=>{
    setScanning(false); dragRef.current=true
    try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
    scanFromEvent(e)
  }
  const scanMove=e=>{ if(dragRef.current) scanFromEvent(e) }
  const scanUp=()=>{ dragRef.current=false }
  const circRef=useRef(null)
  const stepRef=useRef(null)
  const later=useTimers()   // deferred UI steps, cleared on unmount
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // Scan bounce
  useEffect(()=>{
    if(!scanning)return
    let dir=1,pos=0.1
    scanRef.current=setInterval(()=>{
      pos+=dir*0.007; if(pos>=0.95){pos=0.95;dir=-1} if(pos<=0.05){pos=0.05;dir=1}
      setScanX(pos)
    },20)
    return()=>clearInterval(scanRef.current)
  },[scanning])

  // Circle draw
  // The end-of-lap detection stays out of the setCircT updater. React runs an
  // updater during render and may run it twice, so calling setCircPlaying and
  // setCircDone from there would be setState during render and liable to
  // double-fire. The updater is pure, it only clamps at 2π, and the lap
  // ending is noticed by an effect watching the value, which is where a
  // reaction to state belongs.
  useEffect(()=>{
    if(!circPlaying)return
    circRef.current=setInterval(()=>{
      setCircT(v=>Math.min(Math.PI*2,v+0.028))
    },30)
    return()=>clearInterval(circRef.current)
  },[circPlaying])
  useEffect(()=>{
    if(circPlaying&&circT>=Math.PI*2){setCircPlaying(false);setCircDone(true)}
  },[circPlaying,circT])

  function startCirc(){setCircT(0);setCircDone(false);setCircPlaying(true)}
  // The deferred scroll goes through `later`: with no handle kept, navigating
  // away inside the 60ms window leaves it to run against a detached ref.
  function goStep(n){setStep(n);later(()=>stepRef.current?.scrollIntoView({behavior:"instant",block:"start"}),60)}

  const W=300,H=200,cx=W/2,cy=H/2,R=76

  // Scan
  const scanSVGx=18+scanX*(W-36)
  const cartX=(scanSVGx-cx)/R
  const absX=Math.abs(cartX)
  const hasTwo=absX<0.995
  const yTop=hasTwo?cy-R*Math.sqrt(Math.max(0,1-cartX*cartX)):null
  const yBot=hasTwo?cy+R*Math.sqrt(Math.max(0,1-cartX*cartX)):null
  const yCartTop=hasTwo?Math.sqrt(Math.max(0,1-cartX*cartX)).toFixed(2):null
  const yCartBot=hasTwo?(-Math.sqrt(Math.max(0,1-cartX*cartX))).toFixed(2):null
  // The scan line runs out to x ≈ ±1.56, so for a large part of its travel it
  // misses the circle altogether, which is neither two crossings nor an edge.
  // A vertical line outside the circle meets it ZERO times, the other half of
  // why x²+y²=1 is not a function of x, so the badge names three honest
  // states.
  // One state, read by both the badge and the aria-label: computed
  // separately they disagreed through the whole edge band, where the badge
  // said "one y" and the label said the line missed the circle entirely.
  const scanState=absX<0.995?"two":absX<=1.005?"edge":"none"
  const scanVerdict=scanState==="two"?tr("two y here ✗", "due y qui ✗"):scanState==="edge"?tr("edge: one y", "bordo: una y"):tr("no y here", "nessuna y qui")

  // Parabola
  // In SVG a bigger y sits LOWER on screen, so the apex has to come from
  // subtracting the squared term from the floor: `H-22-130*xN²` draws a
  // valley, which is what the card above it, captioned TAKE 1 · y = x²,
  // claims. Writing `1-xN²` instead would put the apex high in the middle and
  // the ends low, a hill, and the numbered axes would then print numbers that
  // disagree with the label.
  const parPts=Array.from({length:100},(_,i)=>{
    const px=18+i/99*(W-36); const xN=(px-cx)/(W/2-18)
    const py=H-22-130*(xN*xN); return`${px.toFixed(1)},${Math.max(16,py).toFixed(1)}`
  }).join(" ")

  // Circle
  // No −π/2 and a MINUS on the screen y. With the offset the pen started
  // at the top and ran clockwise, so the figure drew x = sin t, y = cos t
  // under a header reading x = cos(t), y = sin(t), and the two readouts
  // printed each other's values. t = 0 now puts the pen on the right and
  // increasing t lifts it, which is what the caption and slide 2 both say.
  const circlePts=Array.from({length:361},(_,i)=>{
    const a=i/360*Math.PI*2
    return`${(cx+R*Math.cos(a)).toFixed(1)},${(cy-R*Math.sin(a)).toFixed(1)}`
  }).join(" ")
  const drawnPts=circT>0?Array.from({length:Math.ceil(circT/(Math.PI*2)*360)+1},(_,i)=>{
    const a=i/360*Math.PI*2
    return`${(cx+R*Math.cos(a)).toFixed(1)},${(cy-R*Math.sin(a)).toFixed(1)}`
  }).join(" "):""
  const cptX=cx+R*Math.cos(circT)
  const cptY=cy-R*Math.sin(circT)
  const cxVal=neg(Math.cos(circT).toFixed(2))
  const cyVal=neg(Math.sin(circT).toFixed(2))

  // Shared card style, a viewfinder cell: rounded like a frame of film, with
  // a faint inner border standing in for the emulsion edge.
  const card=(col)=>({borderRadius:12,overflow:"hidden",
    border:`2px solid ${col}50`,marginBottom:"0.8rem",
    boxShadow:dark?`0 4px 24px ${col}18`:`0 4px 18px ${col}10`})

  // Slate: a small clapperboard-style marker rather than a plain coloured
  // bar, a diagonal-striped strip carrying the clapper pattern, with the
  // scene label in mono type beside it.
  const slate=(col,text)=>(
    <div style={{display:"flex",alignItems:"center",gap:"0.65rem",marginBottom:"0.65rem"}}>
      <div style={{width:26,height:14,borderRadius:2,flexShrink:0,
        background:`repeating-linear-gradient(-45deg, ${col} 0 4px, ${dark?"#000":"#fff"} 4px 8px)`,
        border:`1px solid ${col}80`}}/>
      {/* The longest of these labels is "Three shots y = f(x) can never
          film", which at a fixed size pushed the page 35px wide on a phone.
          It wraps instead, and the clapper stays on the first line. */}
      <div style={{flex:"1 1 0",minWidth:0,fontFamily:"'DM Mono',monospace",
        fontSize:"clamp(0.9rem, 3.4vw, 1.02rem)",fontWeight:700,lineHeight:1.4,
        color:TXT(col, dark),letterSpacing:"0.04em"}}>{text}</div>
    </div>
  )


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
  <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("Every function you’ve drawn so far is a still photo; this one is a whole reel.", "Ogni funzione che hai disegnato finora è una foto ferma; questa è un'intera pellicola.")}]}/>

  {/* ── Filmstrip header: topic + a persistent 5-frame reel tracking progress ── */}
  <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"0.6rem"}}>
      {/* THE ONLY EYEBROW IN THE APP WITH AN EMOJI IN IT. Twenty-one other
          chapters open on words alone, so the film-reel read as a
          decoration that had been left behind rather than a signal, and a
          title bar is the one place in this project where a character that
          means nothing is most expensive. */}
      <SlideEyebrow dark={dark} color={pal.warm} size="0.91rem" track="0.15em" gap="0">{tr(<>Parametric Equations</>, <>Equazioni parametriche</>)}</SlideEyebrow>
      {/* The frame counter is meant to be the quietest thing on the slide,
          and ink2 at 0.7 of itself read 3.94:1. mutedText is the project's
          own answer for quiet-but-readable, at full strength. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:mutedText(dark),
        whiteSpace:"nowrap",flexShrink:0,marginLeft:"0.6rem"}}>
        FRAME {step+1} / {tr(PAR_FRAMES, PAR_FRAMES_IT).length}
      </div>
    </div>
    <div style={{borderRadius:12,padding:"0.5rem 0.6rem 0.35rem",
      background:dark?"#0c0a08":"#f4efe6",border:`1px solid ${pal.bdr}`}}>
      <ParSprockets dark={dark}/>
      <div className="kaus-strip" style={{display:"flex",gap:"0.3rem"}}>
        {tr(PAR_FRAMES, PAR_FRAMES_IT).map((f,i)=>{
          const active=i===step, done=i<step
          // flex:1 with no min-width let each cell refuse to go below its
          // longest word, so the five together pushed the page 35px wide on a
          // phone and the last cell's text hung off the end of it.
          return <div key={f.label} style={{flex:"1 0 auto",minWidth:48,textAlign:"center",padding:"0.4rem 0.2rem",
            borderRadius:6,transition:"background 0.2s,border-color 0.2s",
            background:active?(dark?`${pal.warm}22`:`${pal.warm}14`):"transparent",
            border:active?`1.5px solid ${pal.warm}`:"1.5px solid transparent"}}>
            {/* Three tiers, drawn once: the frame you are on is warm and
                carries the fill and the border, the ones behind you are ink2,
                the ones ahead are the project's off-state grey. The fade on
                top of all that took the names of the frames ahead to 1.59:1,
                and a name you cannot read is not a preview of anything. */}
            {/* The cells used to carry overflowWrap:"anywhere", which stopped
                the page going wide and did it by breaking RETAKE into RETAK
                and E, and ROLLING into ROLLI and NG. A label split down the
                middle of a word is not a label. The type is fluid instead,
                so the five names shrink together and each one stays whole. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:700,
              lineHeight:1.3,whiteSpace:"nowrap",
              color:active?TXT(pal.warmT, dark):done?TXT(pal.ink2, dark):mutedText(dark),
              letterSpacing:"0.04em"}}>{f.label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",
              lineHeight:1.3,whiteSpace:"nowrap",
              color:active||done?TXT(pal.ink2, dark):mutedText(dark)}}>{f.sub}</div>
          </div>
        })}
      </div>
      <ParSprockets dark={dark}/>
    </div>
  </motion.div>

  {/* ── FRAME 1: Shape vs. journey ─────────────────────────────────────────── */}
  <motion.div initial={{opacity:0,y:-12}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {/* Headline */}
    <div style={{marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>{tr(<>
        Every function you’ve ever written describes a{" "}
        <em style={{color:pal.ink2}}>shape</em>.
        Parametric equations describe a{" "}
        <strong style={{color:pal.warmT}}>journey</strong>.
      </>, <>Ogni funzione che hai mai scritto descrive una <em style={{color:pal.ink2}}>forma</em>. Le equazioni parametriche descrivono un <strong style={{color:pal.warmT}}>viaggio</strong>.</>)}</div>
      {/* A lead line and two cards, one idea each: the rule y = x² fixes, and
          the moving things that follow time instead. One paragraph here would
          carry four beats at once. */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {col:pal.ink2,tag:"y = x²",
           text:tr("Fixes a rule: one horizontal position, exactly one height. Perfect for a curve that just sits there and never goes anywhere.", "Fissa una regola: una posizione orizzontale, esattamente un'altezza. Perfetta per una curva che sta lì e non va da nessuna parte.")},
          {col:pal.warm,tag:tr("a planet, a robot arm, a loop", "un pianeta, un braccio robotico, un anello"),
           text:<>{tr(<>These follow <strong style={{color:pal.warmT}}>time</strong>, not a static rule. Where they are at each moment is the point, and that is what parametric equations record, one frame at a time.</>, <>Questi seguono il <strong style={{color:pal.warmT}}>tempo</strong>, non una regola fissa. Dove si trovano in ogni momento è il punto, ed è quello che registrano le equazioni parametriche, un fotogramma alla volta.</>)}</>},
        ].map(({col,tag,text},i)=>(
          <div key={i} style={{borderLeft:`4px solid ${col}`,paddingLeft:"0.95rem",
            padding:"0.55rem 0.9rem 0.55rem 0.95rem",borderRadius:"0 10px 10px 0",
            background:dark?`${col}10`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:TXT(col, dark),marginBottom:"0.22rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.72}}>{text}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The core shift, as a clean two-column table */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      transition={{delay:0.3}}
      style={{...card(pal.warm),marginBottom:"0.9rem"}}>
      <div style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.warm}25`}}>
        {slate(pal.warm,tr("The shift", "Il cambio"))}
      </div>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.95)"}}>
        <style>{`
          /* old → new in three columns gives each side 144px on a phone,
             where "position depends on time (or angle, or…)" is four
             lines of two words. Below 620px the arrow turns down and the
             two forms sit one above the other. */
          .pm-swap { display:grid; grid-template-columns:1fr auto 1fr; gap:0.6rem; align-items:center; }
          .pm-swap > * { min-width:0; }
          @media (max-width:620px) {
            .pm-swap { grid-template-columns:1fr; gap:0.2rem; text-align:center; }
            /* Rotating the cell rotates its BOX: a full-width grid cell
               turned 90deg became a 319px-tall column and pushed its own
               card 79px past the bottom it clips at. The box is shrunk to
               the arrow first. */
            .pm-swap > :nth-child(2) { width:1.6em; margin:0 auto; transform:rotate(90deg); }
          }
        `}</style>
        {[
          {old:"y = f(x)",  nw:"x(t) = f(t)   y(t) = g(t)", col:pal.warm},
          {old:tr("one equation → one curve", "un'equazione → una curva"), nw:tr("two equations, one parameter t", "due equazioni, un parametro t"), col:pal.sage},
          {old:tr("position depends on position", "la posizione dipende dalla posizione"), nw:tr("position depends on time (or angle, or…)", "la posizione dipende dal tempo (o da un angolo, o…)"), col:"#7050d0"},
        ].map(({old,nw,col},i)=>(
          <div key={i} className="pm-swap" style={{
            paddingBottom:i<2?"0.55rem":"0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none",
            marginBottom:i<2?"0.55rem":"0"}}>
            {/* This table IS the shift the whole module turns on, one
                equation in x becoming two equations in t, so all three
                columns sit at body size rather than under it, with the new
                form carrying the weight because that is the thing being
                learned. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:mutedText(dark),
              textDecoration:"line-through",lineHeight:1.45}}>{old}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(col, dark)}}>→</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(col, dark),fontWeight:700,lineHeight:1.45}}>{nw}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* THE LIST OF THINGS y = f(x) CANNOT FILM MOVED DOWN A FRAME. Its
        first entry was the circle, and it said the answer out loud: at
        x = 0 the height is plus or minus one, two answers. The very next
        frame hands the reader a line to drag across that circle so they
        can find those two heights themselves, which is no discovery at
        all once the number has been printed above it. The circle is now
        frame two's job alone, and the other two shots are listed after
        it, as the same argument applied twice more. */}

    {/* THE DOOR CLOSES BEHIND THE READER. Frame one stays mounted so it
        can still be read, which left this button sitting above the frame it
        had already opened, nine hundred pixels of it. Same fault as
        Quadratics' "Build it with your hands", found by ux/stuckbtn.mjs. */}
    {step < 1 && (
      <motion.button
        initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.85}}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}40`}} whileTap={{scale:0.97}}
        onClick={()=>goStep(1)}
        style={{width:"100%",padding:"0.88rem",background:pal.warmF,border:"none",
          borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
          fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>{tr(<>
        Frame 2: the retake →
      </>, <>Fotogramma 2: il secondo ciak →</>)}</motion.button>
    )}
  </motion.div>

  {/* ── FRAME 2: Two takes of the same idea ─────────────────────────────────── */}
  {step>=1&&<motion.div ref={step===1?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate(pal.warm,tr("Two takes, one scanning line", "Due ciak, una linea che scorre"))}
    <DoPill dark={dark} col="#c03030">{tr(<>Drag the line across the circle</>, <>Trascina la linea attraverso la circonferenza</>)}</DoPill>

    {/* Two SVGs side by side, framed like two takes on a contact sheet.
        1fr 1fr NEVER COLLAPSES, and on a phone that gave each take 151px.
        The circle's frame carries seven tick labels and two height readings
        in a 300-unit viewBox: at 151 they printed on top of each other and
        the row of numbers along the x axis ran together into
        "−1.5−1−0.5 0 0.5 1 1.5". The first drawing of the chapter, unreadable.
        auto-fit keeps the contact sheet wherever there is room for it and
        stacks the two takes where there is not. The instruction above lost
        its "on the right" in the same change, because once they stack there
        is no right: the circle is the only circle on the slide. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(260px, 100%), 1fr))",gap:"0.55rem",marginBottom:"0.75rem"}}>

      {/* Take 1 ✓ */}
      <div style={{...card(pal.sage),marginBottom:0}}>
        <div style={{padding:"0.5rem 0.9rem",
          background:dark?`${pal.sage}15`:`${pal.sage}0a`,
          borderBottom:`1px solid ${pal.sage}30`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:pal.sageT,fontWeight:700}}>TAKE 1 · y = x²</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:pal.sageT,fontWeight:700,opacity:0.85}}>KEEP ✓</div>
        </div>
        <div style={{background:dark?"#0a120a":"#f3faf3"}}>
          {/* The card's own header says KEEP and the caption inside the
              frame says one x gives one y. What the drawing adds is the
              shape that makes that true, and it is the half of the pair the
              card opposite is being compared against. */}
          <svg role="img" aria-label={tr("A bowl-shaped curve on a plain frame, falling to a lowest point and rising again. Any upright line drawn across it would touch it in one place only.", "Una curva a forma di scodella su un riquadro semplice, che scende fino a un punto più basso e risale. Qualunque linea verticale tracciata attraverso la toccherebbe in un punto solo.")}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            <line x1={cx} y1={8} x2={cx} y2={H-8} stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>
            <line x1={8} y1={H-22} x2={W-8} y2={H-22} stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>
            <polyline points={parPts} fill="none" stroke={pal.sage} strokeWidth={3} opacity={0.9}/>
            <text x={cx} y={H-5} fontSize={12} fontFamily="DM Mono"
              fill={TXT(pal.sage, dark)} textAnchor="middle" fontWeight={700} opacity={0.8}>{tr(<>
              one x → one y · always
            </>, <>una x → una y · sempre</>)}</text>
          </svg>
        </div>
      </div>

      {/* Take 2 ✗ with scan */}
      <div style={{...card("#c03030"),marginBottom:0}}>
        <div style={{padding:"0.5rem 0.9rem",
          background:dark?"rgba(192,48,48,0.15)":"rgba(192,48,48,0.11)",
          borderBottom:"1px solid rgba(192,48,48,0.25)",
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:TXT("#c03030", dark),fontWeight:700}}>TAKE 2 · x²+y²=1</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:TXT("#c03030", dark),fontWeight:700,opacity:0.85}}>CUT ✗</div>
        </div>
        <div ref={scanBoxRef}
          onPointerDown={scanDown} onPointerMove={scanMove}
          onPointerUp={scanUp} onPointerCancel={scanUp}
          role="slider" tabIndex={0}
          aria-label={tr("Where the upright scanning line sits across the circle", "Dove sta la linea verticale che scorre attraverso la circonferenza")}
          aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.round(scanX*100)}
          aria-valuetext={scanState==="two"?tr("cutting the circle in two places", "che taglia la circonferenza in due punti"):scanState==="edge"?tr("grazing the rim at one point", "che sfiora il bordo in un punto"):tr("past the edge of the circle, meeting it nowhere", "oltre il bordo della circonferenza, senza incontrarla da nessuna parte")}
          onKeyDown={e=>{
            const d=e.key==="ArrowLeft"?-0.04:e.key==="ArrowRight"?0.04:0
            if(!d)return
            e.preventDefault(); setScanning(false)
            setScanX(v=>Math.max(0.03,Math.min(0.97,v+d)))
          }}
          style={{background:dark?"#130a0a":"#fff5f5",cursor:"ew-resize",touchAction:"none"}}>
          {/* The header says CUT. The reason is in the frame and nowhere
              else: a vertical scan line that keeps meeting the circle in
              two places at once, with both heights printed as it goes. One
              x, two y values, which is exactly what a function may not do. */}
          <svg role="img" aria-label={tr(`A circle on a numbered frame, with an upright dashed line sweeping across it. ${scanState==="two"?`Right now the line is cutting the circle in two places at once, one above the other, and both heights are printed beside it: ${say(Number(yCartTop))} and ${say(Number(yCartBot))}.`:scanState==="edge"?"Right now the line is grazing the rim, where it meets the circle at exactly one point.":"Right now the line is out past the edge of the circle and meets it nowhere."}`, `Una circonferenza su un riquadro numerato, con una linea verticale tratteggiata che la attraversa. ${scanState==="two"?`In questo momento la linea taglia la circonferenza in due punti insieme, uno sopra l'altro, ed entrambe le altezze sono stampate accanto: ${say(Number(yCartTop))} e ${say(Number(yCartBot))}.`:scanState==="edge"?"In questo momento la linea sfiora il bordo, dove incontra la circonferenza in esattamente un punto.":"In questo momento la linea è oltre il bordo della circonferenza e non la incontra da nessuna parte."}`)}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            <Axes ox={cx} oy={cy} W={W} H={H} sx={R} sy={R} dark={dark} part="lines"/>
            <circle cx={cx} cy={cy} r={R} fill="none" stroke="#c03030" strokeWidth={2.5} opacity={0.7}/>
            {/* Scan line */}
            <line x1={scanSVGx} y1={8} x2={scanSVGx} y2={H-8}
              stroke="#c03030" strokeWidth={1.5} strokeDasharray="5,4" opacity={0.55}/>
            {/* Intersection dots */}
            {hasTwo&&yTop!==null&&<>
              <circle cx={scanSVGx} cy={yTop} r={6} fill="#c03030"
                stroke={dark?"#130a0a":"#fff5f5"} strokeWidth={2}/>
              <circle cx={scanSVGx} cy={yBot} r={6} fill="#c03030"
                stroke={dark?"#130a0a":"#fff5f5"} strokeWidth={2}/>
              {scanSVGx<W-75
                ?<>
                  {/* The two heights the scan finds are the live reading that
                      decides take 2, so they are set clear of the 12px
                      axis-number floor. */}
                  <text x={scanSVGx+10} y={yTop-4} fontSize={15} fontFamily="DM Mono"
                    fill="#c03030" fontWeight={700}>y={neg(yCartTop)}</text>
                  <text x={scanSVGx+10} y={yBot+15} fontSize={15} fontFamily="DM Mono"
                    fill="#c03030" fontWeight={700}>y={neg(yCartBot)}</text>
                </>
                :<>
                  <text x={scanSVGx-10} y={yTop-4} fontSize={15} fontFamily="DM Mono"
                    fill="#c03030" fontWeight={700} textAnchor="end">y={neg(yCartTop)}</text>
                  <text x={scanSVGx-10} y={yBot+15} fontSize={15} fontFamily="DM Mono"
                    fill="#c03030" fontWeight={700} textAnchor="end">y={neg(yCartBot)}</text>
                </>
              }
            </>}
            <rect x={W-110} y={6} width={104} height={20} rx={5}
              fill={dark?"rgba(192,48,48,0.25)":"rgba(192,48,48,0.12)"}/>
            <text x={W-58} y={20} fontSize={12} fontFamily="DM Mono"
              fill="#c03030" textAnchor="middle" fontWeight={700}>
              {scanVerdict}
            </text>
            {/* The numbers go on last: an SVG has no z-index, so drawn
                where the axes are they end up under the curve. */}
            {/* No numbers down the y axis on this one. The two heights the
                scan line is finding are printed beside their own dots, which
                is the whole point being made, and on a 300-unit frame the
                axis numbers landed on top of them: "−1y=−0.95". */}
            <Axes ox={cx} oy={cy} W={W} H={H} sx={R} sy={R} dark={dark} bg={dark?"#130a0a":"#fff5f5"} part="labels" yNums={false}/>
          </svg>
        </div>
      </div>
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem",
      paddingLeft:"0.5rem",borderLeft:`3px solid rgba(192,48,48,0.4)`}}>{tr(<>
      Inside the circle the scan line finds <strong style={{color:TXT("#c03030", dark)}}>two</strong> heights,
      on the rim exactly one, outside it none at all. A function is allowed at most one everywhere,
      and take 2 breaks that across its whole middle. Circles, spirals and orbits all
      need something y = f(x) hasn’t got:
      <strong style={{color:pal.warmT}}> a third variable.</strong></>, <>Dentro la circonferenza la linea trova <strong style={{color:TXT("#c03030", dark)}}>due</strong> altezze, sul bordo esattamente una, fuori nessuna. Una funzione può averne al massimo una ovunque, e il ciak 2 rompe questa regola per tutta la sua parte centrale. Circonferenze, spirali e orbite hanno bisogno di qualcosa che y = f(x) non ha:<strong style={{color:pal.warmT}}> una terza variabile.</strong></>)}
    </div>

    {/* Three things y=f(x) can’t do: a 3-frame storyboard, not a card row */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      transition={{delay:0.2}} style={{marginBottom:"0.9rem"}}>
      {/* A SECOND FAILING CURVE IS NOT A SECOND ARGUMENT. An upright
          figure-8 stood here beside the orbit, and it fails the scan line
          for precisely the reason the circle just failed it, only with four
          heights instead of two. The orbit stays because its reason is a
          different one: its position answers to when, not to where. */}
      {slate(pal.ink2,tr("And one that fails for another reason entirely", "E una che fallisce per un motivo del tutto diverso"))}
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {col:pal.sage,sym:"⟳",
           text:tr("An orbit: a planet’s position depends on when it is, not just where x is.", "Un'orbita: la posizione di un pianeta dipende da quando è, non solo da dove sta x.")},
        ].map(({col,sym,text},i)=>(
          <div key={i} style={{display:"flex",gap:"0.65rem",alignItems:"flex-start",
            padding:"0.55rem 0.85rem",borderRadius:12,
            background:dark?`${col}0d`:`${col}07`,
            border:`1.5px solid ${col}30`}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:TXT(col, dark),flexShrink:0,lineHeight:1.45,fontWeight:700,
              minWidth:"1.4rem",textAlign:"center"}}>{sym}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.72}}>{text}</div>
          </div>
        ))}
      </div>
    </motion.div>

    <motion.button
      whileHover={{y:-2,boxShadow:`0 8px 24px #7050d040`}} whileTap={{scale:0.97}}
      onClick={()=>{setScanning(false);goStep(2)}}
      style={{width:"100%",padding:"0.85rem",background:"#7050d0",border:"none",
        borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
        fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>{tr(<>
      Frame 3: t enters →
    </>, <>Fotogramma 3: entra t →</>)}</motion.button>
  </motion.div>}

  {/* ── FRAME 3: t, the clock that drives every frame ───────────────────────── */}
  {step>=2&&<motion.div ref={step===2?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate("#7050d0",tr("t enters, off to the side", "Entra t, di lato"))}

    <div style={{...card("#7050d0"),marginBottom:"0.8rem"}}>
      <div style={{background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.11)",
        padding:"0.8rem 1.1rem",borderBottom:"1px solid rgba(112,80,208,0.15)"}}>
        {/* t is what this beat is about, so t is the biggest thing in it, and
            the point below it is three one-line cards rather than one
            four-beat paragraph. */}
        <div style={{textAlign:"center",marginBottom:"0.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>{tr(<>
            x and y answer to <span style={{color:TXT("#7050d0", dark)}}>t</span>, and to nothing else.
          </>, <>x e y rispondono a <span style={{color:TXT("#7050d0", dark)}}>t</span>, e a nient'altro.</>)}</div>
        </div>
        {/* THE WORD THE CHAPTER IS NAMED AFTER WAS NEVER DEFINED. “t is the
            hidden clock” is a metaphor, and the chip below simply labels t
            “parameter”, so a reader finishes the slide with an image and no
            meaning, and slide 8 then insists t is often not time at all. */}
        <div style={{marginBottom:"0.6rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.72}}>{tr(<>
          A <b style={{color:pal.warmT}}>parameter</b> is a single number you are free to turn,
          like one dial, and both coordinates answer to it. That is all the word means, and it is
          why the chapter is called parametric: the curve is described by what the dial does,
          not by a relation between x and y.
        </>, <>Un <b style={{color:pal.warmT}}>parametro</b> è un solo numero che sei libero di girare, come una manopola, e a cui rispondono entrambe le coordinate. Non vuol dire altro, ed è per questo che il capitolo si chiama parametrico: la curva è descritta da che cosa fa la manopola, non da una relazione tra x e y.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            {n:"①",text:<>{tr(<>t is fully independent: a clock behind every frame, an angle, a counter. It doesn’t care about x or y, it just <em>runs</em>.</>, <>t è del tutto indipendente: un orologio dietro ogni fotogramma, un angolo, un contatore. Non gli importa di x o di y, semplicemente <em>scorre</em>.</>)}</>},
            {n:"②",text:tr("As it runs it tells x where to go and y where to go, at the same time and separately.", "Mentre scorre dice a x dove andare e a y dove andare, nello stesso momento e separatamente.")},
            {n:"③",text:<>{tr(<><strong style={{color:TXT("#7050d0", dark)}}>One value of t gives exactly one point (x, y)</strong>. One frame, one position, no ambiguity.</>, <><strong style={{color:TXT("#7050d0", dark)}}>Un valore di t dà esattamente un punto (x, y)</strong>. Un fotogramma, una posizione, nessuna ambiguità.</>)}</>},
          ].map(({n,text},i)=>(
            <div key={i} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT("#7050d0", dark),fontWeight:700,flexShrink:0,lineHeight:1.6}}>{n}</span>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.72}}>{text}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",
        background:dark?"rgba(0,0,0,0.12)":"rgba(255,255,255,0.95)"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.9rem",flexWrap:"wrap"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:12,
            background:dark?"rgba(200,96,42,0.18)":"rgba(200,96,42,0.1)",
            border:`2px solid ${pal.warm}`,textAlign:"center",minWidth:64}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.warmT,marginBottom:"0.1rem",
              textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>parameter</>, <>parametro</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
              color:pal.warmT,fontWeight:700,lineHeight:1}}>t</div>
          </div>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT("#7050d0", dark),fontWeight:700,marginBottom:"0.1rem"}}>{tr(<>drives</>, <>guida</>)}</div>
            <div style={{fontSize:"1.5rem",color:TXT("#7050d0", dark),lineHeight:1}}>→</div>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {col:pal.warm, label:"x(t)", desc:tr("horizontal position", "posizione orizzontale")},
              {col:"#7050d0",label:"y(t)", desc:tr("vertical position", "posizione verticale")},
            ].map(({col,label,desc})=>(
              <div key={label} style={{display:"flex",gap:"0.65rem",alignItems:"center",
                padding:"0.38rem 0.9rem",borderRadius:9,
                background:dark?`${col}14`:`${col}0a`,
                border:`1.5px solid ${col}45`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:TXT(col, dark),fontWeight:700}}>{label}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink}}>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>

    <motion.button
      whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.sage}40`}} whileTap={{scale:0.97}}
      onClick={()=>goStep(3)}
      style={{width:"100%",padding:"0.85rem",background:pal.sageF,border:"none",
        borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
        fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>{tr(<>
      Frame 4: roll the take t couldn’t cut →
    </>, <>Fotogramma 4: gira il ciak che t non poteva tagliare →</>)}</motion.button>
  </motion.div>}

  {/* ── FRAME 4: t rolling, frame by frame, around the circle ───────────────── */}
  {step>=3&&<motion.div ref={step===3?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate(pal.sage,tr("Rolling: t draws what take 2 couldn’t", "Si gira: t disegna quello che il ciak 2 non poteva"))}

    <div style={{...card(pal.sage),marginBottom:"0.8rem"}}>
      <div style={{background:dark
        ?"linear-gradient(135deg,#0c1a12,#1a3020)"
        :"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.72rem 1.1rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.55)",marginBottom:"0.1rem"}}>{tr(<>
            the same circle as x²+y²=1, without breaking
          </>, <>la stessa circonferenza di x²+y²=1, senza rompersi</>)}</div>
          {/* This is the first parametrisation the module writes down and the
              answer to the take that had to be cut, so it is at hero size
              rather than header-strip size. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
            color:"#fff",fontWeight:800,lineHeight:1.25,letterSpacing:"-0.01em"}}>{tr(<>
            x(t) = cos(t) &nbsp;&nbsp; y(t) = sin(t)
          </>, <>x(t) = cos(t)    y(t) = sin(t)</>)}</div>
        </div>
        <div style={{textAlign:"center",padding:"0.28rem 0.65rem",
          borderRadius:6,background:"rgba(255,255,255,0.1)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.55)",marginBottom:"0.05rem"}}>{tr(<>frame t</>, <>fotogramma t</>)}</div>
          <motion.div key={circT.toFixed(1)} initial={{scale:1.18}} animate={{scale:1}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
              color:"#fff",fontWeight:800}}>{circT.toFixed(2)}</motion.div>
        </div>
      </div>

      <div style={{background:dark?"#0e1208":"#f4faf6"}}>
        {/* The readout above gives t. The frame gives what t has bought:
            how much of the circle has actually been drawn, which is the
            answer to the question the slide is asking, whether a circle
            can be traced by one moving parameter. */}
        <svg role="img" aria-label={tr(`A circle on a numbered frame, drawn faintly as a whole, with the stretch traced so far picked out solid. At t equals ${circT.toFixed(2)} the pen has covered ${Math.round(Math.min(1,circT/(Math.PI*2))*100)} per cent of the way round, starting from the right-hand side and going anticlockwise.`, `Una circonferenza su un riquadro numerato, disegnata tenue per intero, con il tratto percorso finora evidenziato pieno. Con t uguale a ${circT.toFixed(2).replace(".", ",")} la penna ha coperto il ${Math.round(Math.min(1,circT/(Math.PI*2))*100)} per cento del giro, partendo dal lato destro e andando in senso antiorario.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <Axes ox={cx} oy={cy} W={W} H={H} sx={R} sy={R} dark={dark} part="lines"/>
          <polyline points={circlePts} fill="none" stroke={pal.sage} strokeWidth={1.5} opacity={0.13}/>
          {circT>0&&<polyline points={drawnPts} fill="none" stroke={pal.sage} strokeWidth={3.5} opacity={0.92}/>}
          {/* Gated on circT, like the traced arc above, not on circPlaying:
              dragging t sets circPlaying false, so the legs, the markers and
              the two readouts vanished the moment the reader touched the
              control the pill below tells them to touch. */}
          {circT>0&&<>
            <line x1={cptX} y1={cptY} x2={cptX} y2={cy}
              stroke={pal.warm} strokeWidth={1.8} strokeDasharray="5,3" opacity={0.6}/>
            <line x1={cptX} y1={cptY} x2={cx} y2={cptY}
              stroke="#7050d0" strokeWidth={1.8} strokeDasharray="5,3" opacity={0.6}/>
            <circle cx={cptX} cy={cy} r={5} fill={pal.warm}/>
            {/* These two are the live values the whole animation exists to be
                watched for, so they are set clear of the 12px axis-number
                floor. */}
            {/* Both readouts ride their own axis, so they park on the axis
                NUMBERS as they pass: "x=-0.95" sat exactly on top of "-0.5",
                and the axis numbers are painted last, so it was the readout
                that disappeared. The x readout drops below the number row and
                the y readout crosses to the other side of its axis, and both
                wear the panel as an outline for the moments they still meet
                something. */}
            {/* A readout that rides its own axis parks on the axis NUMBERS
                as it goes past them, and the numbers are painted last, so it
                was the live value that vanished: "x=-0.96" sat exactly on
                "-0.5" for part of every revolution. They move to two corners
                nothing else uses. The tie to the axis is still drawn, by the
                dashed guide, by the marker on the axis and by the colour the
                readout shares with both. */}
            <text {...figHalo(dark?"#0e1208":"#f4faf6")} x={8} y={H-8} fontSize={16} fontFamily="DM Mono"
              fill={TXT(pal.warm, dark)} textAnchor="start" fontWeight={700}>x={neg(cxVal)}</text>
            <circle cx={cx} cy={cptY} r={5} fill="#7050d0"/>
            <text {...figHalo(dark?"#0e1208":"#f4faf6")} x={W-8} y={H-8} fontSize={16} fontFamily="DM Mono"
              fill={TXT("#7050d0", dark)} textAnchor="end" fontWeight={700}>y={neg(cyVal)}</text>
          </>}
          {circT>0&&circT<Math.PI*2&&<>
            <circle cx={cptX} cy={cptY} r={11} fill={pal.sage} opacity={0.12}/>
            <circle cx={cptX} cy={cptY} r={7} fill={pal.sage}
              stroke={dark?"#0e1208":"#f4faf6"} strokeWidth={2.5}/>
          </>}
          {circDone&&<>
            <polyline points={circlePts} fill="none" stroke={pal.sage} strokeWidth={3.5} opacity={0.92}/>
            <text x={cx} y={H-7} fontSize={12} fontFamily="DM Mono"
              fill={TXT(pal.sage, dark)} textAnchor="middle" fontWeight={700}>{tr(<>
              ✓ t: 0 → 2π · full circle · no splitting
            </>, <>✓ t: 0 → 2π · circonferenza intera · nessuna spaccatura</>)}</text>
          </>}
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={R} sy={R} dark={dark} bg={dark?"#0e1208":"#f4faf6"} part="labels"/>
        </svg>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
        borderTop:`1px solid ${pal.sage}22`}}>
        {[
          {col:pal.warm,label:tr("x = cos(t)", "x = cos(t)"),val:circT>0?cxVal:"·"},
          {col:"#7050d0",label:tr("y = sin(t)", "y = sin(t)"),val:circT>0?cyVal:"·"},
        ].map(({col,label,val})=>(
          <div key={label} style={{padding:"0.48rem 0.9rem",textAlign:"center",
            background:dark?`${col}10`:`${col}07`,
            borderRight:col===pal.warm?`1px solid ${pal.sage}20`:"none"}}>
            {/* The readout strip for the two equations the slide has just
                introduced: the label sits at the caption floor and the value
                at live-value size, so neither is the smallest thing in its
                own card. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(col, dark),fontWeight:700,marginBottom:"0.1rem"}}>{label}</div>
            <motion.div key={val} initial={{scale:1.14}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:TXT(col, dark),fontWeight:800,lineHeight:1.15}}>{val}</motion.div>
          </div>
        ))}
      </div>

      <div style={{padding:"0.58rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.sage}20`}}>
        <div style={{display:"flex",gap:"0.65rem",alignItems:"center",marginBottom:"0.4rem"}}>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            onClick={startCirc} disabled={circPlaying}
            style={{padding:"0.4rem 1rem",borderRadius:6,border:"none",
              cursor:circPlaying?"default":"pointer",
              background:circPlaying?"rgba(128,128,128,0.18)":pal.sageF,
              color:TXT(circPlaying?pal.ink2:"#fff", dark),
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,flexShrink:0}}>
            {circPlaying?"…":circDone?tr("↺ replay reel", "↺ rivedi la pellicola"):tr("▶ roll film", "▶ motore, azione")}
          </motion.button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink2,lineHeight:1.5}}>
            {!circPlaying&&!circDone&&tr("Any frame, any order.", "Qualunque fotogramma, in qualunque ordine.")}
            {circPlaying&&neg(`t=${circT.toFixed(2)} → (${cxVal}, ${cyVal})`)}
            {circDone&&tr("One t, one point. Every time.", "Un t, un punto. Ogni volta.")}
          </div>
        </div>
        <TScrub dark={dark} value={circT} min={0} max={Math.PI*2} step={0.01} accent={pal.sage} pulse
          ariaLabel={tr("the parameter t", "il parametro t")} valueText={`t = ${circT.toFixed(2)}`}
          onDragStart={()=>{setCircPlaying(false)}}
          onChange={v=>{setCircT(v);setCircDone(v>=Math.PI*2-0.005)}}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={pal.sage}>{tr(<>Drag t</>, <>Trascina t</>)}</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.sageT,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",padding:"0.2rem 0.7rem",borderRadius:6}}>t = {circT.toFixed(2)}</span>
        </div>
      </div>
    </div>

    <motion.button
      whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.sand}40`}} whileTap={{scale:0.97}}
      onClick={()=>goStep(4)}
      style={{width:"100%",padding:"0.85rem",background:pal.sandF,border:"none",
        borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
        fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>{tr(<>
      Frame 5: the one test that decides it →
    </>, <>Fotogramma 5: l'unica prova che decide →</>)}</motion.button>
  </motion.div>}

  {/* ── FRAME 5: the test the four frames above have earned ──────────────── */}
  {/* THE FOUR APPLICATION CARDS THAT STOOD HERE ARE GONE. Physics, games,
      orbital mechanics and robotics, each with its x(t) and y(t), are the
      four cards the LAST slide of this chapter is built out of, so printing
      them on slide 0 spent the ending before the reader had turned a dial.
      Frame 5 now does the one thing frames 1 to 4 have earned: it asks the
      reader to spot the third variable. */}
  {step>=4&&<motion.div ref={step===4?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate(pal.sand,tr("The test: three shapes and one journey", "La prova: tre forme e un viaggio"))}

    {/* The prompt states the ONE test the five frames above establish,
        whether a third variable drives both coordinates, as its own
        emphasised line, so the question names the criterion it is actually
        testing instead of leaving the options to carry all the weight. */}
    <MCQ dark={dark}
      topic={tr("Spotting the third variable", "Riconoscere la terza variabile")}
      /* trap: one distractor draws the identical circle to the winner and is
         still not parametric, which is the whole point. */
      flavour="trap"
      coachTip={tr("Two completely different plans can draw the same curve. Read what each line does with its letters, not what it would look like.", "Due piani del tutto diversi possono disegnare la stessa curva. Leggi che cosa fa ogni riga con le sue lettere, non come apparirebbe.")}
      q={<>
        <div style={{fontSize:"1.4rem",fontWeight:600,color:pal.ink,lineHeight:1.55,marginBottom:"0.45rem"}}>{tr(<>
          One of these is a journey. Three are shapes.
        </>, <>Una di queste è un viaggio. Tre sono forme.</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.6}}>{tr(<>
          Which one has a <b style={{color:pal.warmT}}>third variable driving both coordinates</b>?
        </>, <>Quale ha una <b style={{color:pal.warmT}}>terza variabile che guida entrambe le coordinate</b>?</>)}</div>
      </>}
      /* Option balance: every option describes its own form, the correct one
         included. An annotation restating the criterion the prompt asks for
         would answer the question on the reader's behalf; as written, the
         reader still has to notice that the letter doing the driving is a
         third one. */
      options={[
        tr("x = t², y = t⁴ : two equations", "x = t², y = t⁴ : due equazioni"),
        tr("y = x⁴ : height as a function of position", "y = x⁴ : altezza in funzione della posizione"),
        tr("x² − y = 0 : shape defined implicitly", "x² − y = 0 : forma definita in modo implicito"),
        tr("y = √x : a function with a restricted domain", "y = √x : una funzione con un dominio ristretto"),
      ]}
      wrongNotes={[
        null,
        tr("Height read off position: one variable driving another, with no third one anywhere. That is a shape, not a journey.", "Altezza letta dalla posizione: una variabile che ne guida un'altra, senza una terza da nessuna parte. È una forma, non un viaggio."),
        tr("Implicit means the two coordinates are tied straight to each other, and nothing outside the pair is doing the driving.", "Implicita vuol dire che le due coordinate sono legate direttamente l'una all'altra, e niente fuori dalla coppia sta guidando."),
        tr("A restricted domain limits which x are allowed, and it is still a rule from x to y. No clock is involved.", "Un dominio ristretto limita quali x sono ammesse, ed è comunque una regola da x a y. Non c'è nessun orologio coinvolto."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sand} items={[
          { term:"x = t², y = t⁴", read:tr("brings in a third letter, and t is neither x nor y, yet it tells both of them where to go. That is the only thing being tested.", "introduce una terza lettera, e t non è né x né y, eppure dice a entrambe dove andare. È l'unica cosa che si sta mettendo alla prova.") },
          { term:tr("The other three", "Le altre tre"), read:tr("tie x and y to each other, with no letter left over to play the clock.", "legano x e y tra loro, senza nessuna lettera avanzata a fare da orologio.") },
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("Why the picture cannot decide it", "Perché il disegno non può deciderlo")}>
          <ExBeats dark={dark} accent={pal.sand} beats={[
            {k:tr("Same picture, different plan", "Stesso disegno, piano diverso"), read:<>{tr(<>The winner draws <strong>y = x²</strong>,
              since y = t⁴ = (t²)² = x², which is the very curve the first frame used as its
              example of something NOT parametric.</>, <>La vincente disegna <strong>y = x²</strong>, dato che y = t⁴ = (t²)² = x², che è proprio la curva che il primo fotogramma usava come esempio di qualcosa che NON è parametrico.</>)}</>},
            {k:tr("So the test is the form", "Quindi la prova è la forma scritta"), read:<>{tr(<>It is the form of the equations that decides,
              never the drawing they end up making.</>, <>È la forma delle equazioni a decidere, mai il disegno che finiscono per fare.</>)}</>},
            {k:tr("And a domain comes with it", "E con lei arriva un dominio"), read:<>{tr(<>It also draws only the right-hand half,
              because t² is never negative: a parametrisation carries a domain as well as a
              shape.</>, <>Disegna anche solo la metà destra, perché t² non è mai negativo: una parametrizzazione porta con sé un dominio oltre a una forma.</>)}</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>{tr(<>Parametric is not a kind of curve, it is a way of writing one. Anything you can draw without lifting the pen can be written this way, and some curves can be written no other way. One that comes in separate pieces, like a hyperbola, needs its parameter’s domain broken into one piece per branch.</>, <>Parametrica non è un tipo di curva, è un modo di scriverne una. Tutto quello che puoi disegnare senza staccare la penna si può scrivere così, e alcune curve non si possono scrivere in nessun altro modo. Una che viene in pezzi separati, come un'iperbole, ha bisogno che il dominio del suo parametro sia spezzato in un pezzo per ramo.</>)}</>}
      hint={tr("Count the letters. Three of these get by on two. One needs a third, and the third one is the driver.", "Conta le lettere. Tre di queste se la cavano con due. Una ne vuole una terza, e la terza è quella che guida.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Look for the one where x and y are each given their own equation, both driven by a third letter. In the other three, x and y are tied to each other with no third letter anywhere to act as the clock.", "Cerca quella in cui x e y hanno ciascuna la propria equazione, entrambe guidate da una terza lettera. Nelle altre tre, x e y sono legate tra loro senza nessuna terza lettera a fare da orologio."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.88rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><strong style={{color:pal.warmT}}>A parametric equation is a journey, not a shape.</strong>{" "}
        t is the clock, x(t) and y(t) say where you are at each tick, and the curve
        is the trail left behind.
      </>, <><strong style={{color:pal.warmT}}>Un'equazione parametrica è un viaggio, non una forma.</strong> t è l'orologio, x(t) e y(t) dicono dove sei a ogni scatto, e la curva è la scia che resta dietro.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("t = parameter · x(t) y(t) · motion not shape · any curve", "t = parametro · x(t) y(t) · moto, non forma · qualunque curva")}/>
      <Next dark={dark} onClick={next} label={tr("t, the hidden clock →", "t, l'orologio nascosto →")}/>
    </motion.div>}
  </motion.div>}

  </>
}

// ── S2: Reading parametric equations, t as time ──────────────────────────────
function Par_S2({next,dark}){
  // At 320 this frame lands on a card narrow enough that the labels fell
  // under the 11.5px floor. figPx asks for a size on screen, so every wider
  // reading is held exactly where it was and only the narrow phone grows.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[playing,setPlaying]=useState(true)
  const[t,setT]=useState(0)
  const[ans,setAns]=useState(null)
  const ok=ans
  const tickRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  useEffect(()=>{
    if(!playing)return
    tickRef.current=setInterval(()=>setT(v=>{
      const n=v+0.025
      return n>=Math.PI*2?0:n
    }),30)
    return()=>clearInterval(tickRef.current)
  },[playing])

  const W=280,H=200,ox=70,oy=100,sc=65
  // Right panel: x(t) and y(t) graphs
  const RX=160,RW=112,RH=92

  const x=Math.cos(t), y=Math.sin(t)
  const px=v=>ox+v*sc, py=v=>oy-v*sc

  // Full circle
  const circlePts=Array.from({length:361},(_,i)=>{
    const tt=i/360*Math.PI*2
    return`${px(Math.cos(tt)).toFixed(1)},${py(Math.sin(tt)).toFixed(1)}`
  }).join(" ")

  // x(t) and y(t) mini-graphs.
  // The two curve names used to sit in the top-left of their own panel at a
  // full RH/2-6 amplitude, which puts the cosine peak at t = 0 straight
  // through the leading "x" of "x(t) = cos(t)" and the sine peak just under
  // "y(t) = sin(t)". Ten pixels off the amplitude buys each panel a band
  // across the top that no curve and no marker can reach, and the waves lose
  // nothing a reader is being asked to read off them.
  const amp=RH/2-16
  const xPts=Array.from({length:100},(_,i)=>{
    const tt=i/99*Math.PI*2
    const gx=RX+(tt/(Math.PI*2))*RW
    const gy=(RH/2+4)-Math.cos(tt)*amp
    return`${gx.toFixed(1)},${gy.toFixed(1)}`
  }).join(" ")
  const yPts=Array.from({length:100},(_,i)=>{
    const tt=i/99*Math.PI*2
    const gx=RX+(tt/(Math.PI*2))*RW
    const gy=(RH/2+4+RH+10)-Math.sin(tt)*amp
    return`${gx.toFixed(1)},${gy.toFixed(1)}`
  }).join(" ")
  const tFrac=t/(Math.PI*2)
  const xDotGx=RX+tFrac*RW, xDotGy=(RH/2+4)-Math.cos(t)*amp
  const yDotGx=RX+tFrac*RW, yDotGy=(RH/2+4+RH+10)-Math.sin(t)*amp

  return <>
    <SlideIntro dark={dark} beats={[{mood:"exploring",eyebrow:"Coach Pi",text:tr("Watch t drive x and y at the same moment. That is the trick, and there is no second one.", "Guarda t guidare x e y nello stesso momento. È questo il trucco, e non ce n'è un secondo.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">{tr(<>The Parameter t</>, <>Il parametro t</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          t is the hidden clock.<br/>
          <span style={{color:TXT(pal.sage, dark)}}>x and y are its projections.</span></>, <>t è l'orologio nascosto.<br/><span style={{color:TXT(pal.sage, dark)}}>x e y sono le sue proiezioni.</span></>)}
        </div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          A still against a reel: you have the distinction. Now meet the thing that turns the
          reel, one number driving both coordinates at once.
        </>, <>Una foto contro una pellicola: la distinzione ce l'hai. Ora conosci quello che fa scorrere la pellicola, un numero solo che guida entrambe le coordinate insieme.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
          One point goes round a circle. Its <strong style={{color:pal.warmT}}>x</strong> swings
          as a cosine, its <strong style={{color:TXT("#7050d0", dark)}}>y</strong> swings as a sine, and
          both answer to the same t: the angle of rotation.
        </>, <>Un punto gira su una circonferenza. La sua <strong style={{color:pal.warmT}}>x</strong> oscilla come un coseno, la sua <strong style={{color:TXT("#7050d0", dark)}}>y</strong> oscilla come un seno, ed entrambe rispondono allo stesso t: l'angolo di rotazione.</>)}</div>
      </div>
    </motion.div>

    {/* This slide is about one pair of equations, so they are the biggest
        thing on it, with the live t sitting inside them and the pair of
        coordinates they produce right underneath, in the same colours as the
        two projections in the graph. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{display:"flex",justifyContent:"center",flexWrap:"wrap",
        gap:"0.3rem 1.4rem",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:700,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        {tr(<><span>x = cos(<span style={{color:pal.sageT,fontWeight:800}}>{t.toFixed(2)}</span>)</span>
        <span>y = sin(<span style={{color:pal.sageT,fontWeight:800}}>{t.toFixed(2)}</span>)</span></>, <><span>x = cos(<span style={{color:pal.sageT,fontWeight:800}}>{t.toFixed(2).replace(".", ",")}</span>)</span><span>y = sin(<span style={{color:pal.sageT,fontWeight:800}}>{t.toFixed(2).replace(".", ",")}</span>)</span></>)}
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink2,marginTop:"0.35rem"}}>
        ( <span style={{color:pal.warmT}}>{neg(x.toFixed(2))}</span>
        {", "}
        <span style={{color:TXT("#7050d0", dark)}}>{neg(y.toFixed(2))}</span> )
      </div>
    </motion.div>

    {/* Main card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sage}55`,
        boxShadow:dark?"0 8px 36px rgba(45,90,78,0.2)":"0 6px 26px rgba(45,90,78,0.1)"}}>

      {/* Header */}
      <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.72)",marginBottom:"0.2rem"}}>{tr(<>unit circle</>, <>circonferenza unitaria</>)}</div>
          {/* The equations are this card's subject and t is the value the
              reader watches, so neither is set smaller than the chrome around
              them. */}
          {/* TWO EQUATIONS ON ONE LINE WITH THREE SPACES BETWEEN THEM. On a
              phone the line wrapped inside the second one and the header read
              "x = cos(t) y =" over "sin(t)". They are a pair, so they stack as
              a pair: each one holds its own line and neither can break. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:"#fff",fontWeight:700,display:"flex",flexWrap:"wrap",
            columnGap:"0.9rem",rowGap:"0.1rem"}}>
            {tr(<><span style={{whiteSpace:"nowrap"}}>x = cos(t)</span>
            <span style={{whiteSpace:"nowrap"}}>y = sin(t)</span></>, <><span style={{whiteSpace:"nowrap"}}>x = cos(t)</span><span style={{whiteSpace:"nowrap"}}>y = sin(t)</span></>)}
          </div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:"rgba(255,255,255,0.6)",marginBottom:"0.1rem"}}>t</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:"#fff",fontWeight:800,lineHeight:1.1}}>{t.toFixed(2)}</div>
        </div>
      </div>

      {/* SVG: circle left + x(t)/y(t) graphs right */}
      <div style={{background:dark?"#0e1208":"#f2f8f0",padding:"0.5rem 0.6rem"}}>
        {/* Three panels arguing one point, so the description has to tie
            them together rather than list them: the two numbers read off the
            circle on the left ARE the two heights the cursors stand on in
            the graphs at the right, at the one reading of t they share. Said
            as three separate pictures it would be the same information and
            none of the idea. */}
        <svg ref={figRef} role="img" aria-label={tr(`A point travelling round a circle of radius 1, drawn at the left beside the two curves its coordinates trace at the right. At the clock reading t equals ${t.toFixed(2)}, the point stands at x equals ${say(x)} and y equals ${say(y)}: a dashed line drops from it to the horizontal axis and another runs across to the vertical one, each ending on a marker that carries its number. At the right, the cosine curve of x against t and the sine curve of y against t each carry a dot and a vertical cursor at that same reading of t, so the two numbers at the left are the two heights at the right.`, `Un punto che percorre una circonferenza di raggio 1, disegnata a sinistra accanto alle due curve che le sue coordinate tracciano a destra. Con l'orologio che segna t uguale a ${t.toFixed(2).replace(".", ",")}, il punto sta in x uguale a ${say(x)} e y uguale a ${say(y)}: una linea tratteggiata scende da lui all'asse orizzontale e un'altra va di lato a quello verticale, ognuna che finisce su un segnalino con il suo numero. A destra, la curva del coseno di x rispetto a t e quella del seno di y rispetto a t portano ciascuna un punto e un cursore verticale a quella stessa lettura di t, quindi i due numeri a sinistra sono le due altezze a destra.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* ── Circle (left) ── */}
          {/* Axes bounded at the divider, so the frame stays inside the
              circle's own panel and never runs under the x(t)/y(t)
              graphs. */}
          <Axes ox={ox} oy={oy} W={RX-6} H={H} sx={sc} sy={sc} dark={dark} minPx={40} part="lines"/>
          {/* Circle */}
          <polyline points={circlePts} fill="none" stroke={pal.sage} strokeWidth={2.5} opacity={0.35}/>
          {/* Radius to point */}
          <line x1={ox} y1={oy} x2={px(x)} y2={py(y)}
            stroke={pal.sage} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.6}/>
          {/* x projection */}
          <line x1={px(x)} y1={py(y)} x2={px(x)} y2={oy}
            stroke={pal.warm} strokeWidth={1.5} strokeDasharray="3,3" opacity={0.7}/>
          {/* y projection */}
          <line x1={px(x)} y1={py(y)} x2={ox} y2={py(y)}
            stroke="#7050d0" strokeWidth={1.5} strokeDasharray="3,3" opacity={0.7}/>
          {/* Moving dot */}
          <circle cx={px(x)} cy={py(y)} r={9} fill={pal.sage} opacity={0.15}/>
          <circle cx={px(x)} cy={py(y)} r={6} fill={pal.sage}
            stroke={dark?"#0e1208":"#f2f8f0"} strokeWidth={2.5}/>
          {/* x label on axis */}
          {/* Centred on the dot, this label runs off the left edge of the
              viewBox whenever the point reaches x = −1, which on a circle is
              a quarter of every lap: "x=−1.00" is about 59px wide and the dot
              sits 5px from the edge there. The clamp keeps it inside the
              panel, and it never has to move more than half its own
              width. */}
          {/* The clamp kept the readout inside the panel and put it on the
              axis NUMBERS instead: at y = oy+17 it shares a line with them,
              and they are painted last, so "x=-0.95" spent part of every lap
              completely hidden under "-0.5". Both readouts move to the two
              bottom corners of this panel, which nothing else uses. What ties
              each one to its axis is still drawn: the marker ON the axis and
              the colour the marker, the guide and the readout all share. */}
          <circle cx={px(x)} cy={oy} r={4} fill={pal.warm}/>
          <text x={4} y={H-6} fontSize={figPx(12.7, figK, 14)} fontFamily="DM Mono"
            fill={TXT(pal.warm, dark)} textAnchor="start" fontWeight={700}>x={neg(x.toFixed(2))}</text>
          {/* y label on axis */}
          <circle cx={ox} cy={py(y)} r={4} fill="#7050d0"/>
          <text x={RX-12} y={H-6} fontSize={figPx(12.7, figK, 14)} fontFamily="DM Mono"
            fill={TXT("#7050d0", dark)} textAnchor="end" fontWeight={700}>y={neg(y.toFixed(2))}</text>

          {/* ── Divider ── */}
          <line x1={RX-6} y1={10} x2={RX-6} y2={H-10}
            stroke="rgba(128,128,128,0.12)" strokeWidth={1}/>

          {/* ── x(t) graph ── */}
          {/* A label that carries meaning sits at the 13px floor. Two
              pixels higher than the band needs, so the travelling marker,
              which passes under it at the start and end of every lap, clears
              the glyph bottoms with its outline. */}
          <text x={RX} y={12} fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono"
            fill={TXT(pal.warm, dark)} fontWeight={700}>{tr(<>x(t) = cos(t)</>, <>x(t) = cos(t)</>)}</text>
          <line x1={RX} y1={RH/2+4} x2={RX+RW} y2={RH/2+4}
            stroke="rgba(128,128,128,0.18)" strokeWidth={1}/>
          <polyline points={xPts} fill="none" stroke={pal.warm} strokeWidth={2} opacity={0.8}/>
          <circle cx={xDotGx} cy={xDotGy} r={5} fill={pal.warm}
            stroke={dark?"#0e1208":"#f2f8f0"} strokeWidth={2}/>
          {/* Vertical cursor. It starts below the name of the curve: run it
              to the top of the panel and the dashed line draws itself
              through the label twice a lap. */}
          <line x1={xDotGx} y1={18} x2={xDotGx} y2={RH+4}
            stroke={pal.warm} strokeWidth={1} strokeDasharray="3,3" opacity={0.45}/>

          {/* ── y(t) graph ── */}
          <text x={RX} y={RH+18} fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono"
            fill="#7050d0" fontWeight={700}>{tr(<>y(t) = sin(t)</>, <>y(t) = sin(t)</>)}</text>
          <line x1={RX} y1={RH/2+4+RH+10} x2={RX+RW} y2={RH/2+4+RH+10}
            stroke="rgba(128,128,128,0.18)" strokeWidth={1}/>
          <polyline points={yPts} fill="none" stroke="#7050d0" strokeWidth={2} opacity={0.8}/>
          <circle cx={yDotGx} cy={yDotGy} r={5} fill="#7050d0"
            stroke={dark?"#0e1208":"#f2f8f0"} strokeWidth={2}/>
          <line x1={yDotGx} y1={RH+22} x2={yDotGx} y2={H-8}
            stroke="#7050d0" strokeWidth={1} strokeDasharray="3,3" opacity={0.45}/>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={ox} oy={oy} W={RX-6} H={H} sx={sc} sy={sc} dark={dark} minPx={40} bg={dark?"#0e1208":"#f2f8f0"} part="labels"/>
        </svg>
      </div>

      {/* Info strip */}
      <div style={{padding:"0.7rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${pal.sage}22`,
        display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(132px,100%),1fr))",gap:"0.5rem"}}>
        {/* One precision across the three. The point used to read (0.24,
            -0.97) beside x = 0.235 and y = -0.972, which is the same two
            numbers disagreeing with themselves in the same strip. */}
        {[
          {col:pal.sage,  label:tr("point", "punto"),val:`(${neg(x.toFixed(2))}, ${neg(y.toFixed(2))})`},
          {col:pal.warm,  label:tr("x = cos(t)", "x = cos(t)"),val:neg(x.toFixed(2))},
          {col:"#7050d0", label:tr("y = sin(t)", "y = sin(t)"),val:neg(y.toFixed(2))},
        ].map(({col,label,val})=>(
          <div key={label} style={{textAlign:"center",padding:"0.35rem 0.4rem",
            borderRadius:6,background:dark?`${col}15`:`${col}0a`,
            border:`1px solid ${col}33`}}>
            {/* Three live readouts the slide asks the reader to watch move
                together, so each label is readable beside its own value. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(col, dark),fontWeight:700,marginBottom:"0.08rem"}}>{label}</div>
            {/* THE PAIR HAS TO ARRIVE AS A PAIR. The widest reading here is
                "(-1.00, -1.00)", fourteen monospace characters, which at a
                fixed 1.5rem is about 173px inside a cell that a phone cuts to
                135px: the point broke after its comma, so the two numbers the
                slide asks you to watch move together sat on two lines, while
                the x and y cells beside it stayed whole. All three readouts
                scale together, so they still agree with each other, and the
                pair now refuses to break at all. */}
            <motion.div key={val} initial={{scale:1.15}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(12.4px, 3.5vw, 1.5rem)",
                whiteSpace:"nowrap",color:TXT(col, dark),fontWeight:800,lineHeight:1.2}}>{val}</motion.div>
          </div>
        ))}
      </div>

      {/* Play/Pause + t slider */}
      <div style={{padding:"0.6rem 1.2rem",
        background:dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.sage}22`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.5rem"}}>
          <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{minHeight:44,padding:"0.4rem 1rem",borderRadius:6,border:"none",cursor:"pointer",
              background:pal.sageF,color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.93rem",fontWeight:700}}>
            {playing?tr("⏸ pause", "⏸ pausa"):tr("▶ play", "▶ avvia")}
          </motion.button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>{tr(<>
            Two waves, a quarter turn apart, tracing one circle.
          </>, <>Due onde, sfasate di un quarto di giro, che tracciano una circonferenza.</>)}</div>
        </div>
        <TScrub dark={dark} value={t} min={0} max={Math.PI*2} step={0.01} accent={pal.sage} pulse
          ariaLabel={tr("the parameter t", "il parametro t")} valueText={`t = ${t.toFixed(2)}`}
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.5rem"}}>
          <DoPill dark={dark} col={pal.sage}>{tr(<>Drag t</>, <>Trascina t</>)}</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.sageT,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",padding:"0.2rem 0.7rem",borderRadius:6}}>t = {t.toFixed(2)}</span>
        </div>
        {/* The scrubber's pill says to drag it; this says what dragging it
            settles. */}
      </div>
    </motion.div>

    {/* This slide's load-bearing result leads, with what it MEANS and when to
        reach for it, because the question below and the one on the
        famous-curves slide both lean on it. */}
    <KeyIdea dark={dark} col={pal.sage} eyebrow={tr("The pair that makes a circle", "La coppia che fa una circonferenza")}
      formula={<>{tr(<>x = cos(t)&nbsp;&nbsp;&nbsp;y = sin(t)</>, <>x = cos(t)   y = sin(t)</>)}</>}
      means={<>{tr(<>Two ordinary waves, each perfectly harmless on its own, become a
        <b style={{color:pal.sageT}}> closed loop</b> the moment one drives the horizontal and the
        other drives the vertical. The quarter-turn gap between them is the whole reason
        the point never doubles back: when <b style={{color:pal.warmT}}>x</b> is standing still
        at its extreme, <b style={{color:TXT("#7050d0", dark)}}>y</b> is moving fastest, and the other way round.</>, <>Due onde ordinarie, ciascuna del tutto innocua da sola, diventano un<b style={{color:pal.sageT}}> anello chiuso</b> nel momento in cui una guida l'orizzontale e l'altra il verticale. Lo sfasamento di un quarto di giro tra loro è l'intera ragione per cui il punto non torna mai indietro: quando <b style={{color:pal.warmT}}>x</b> è ferma al suo estremo, <b style={{color:TXT("#7050d0", dark)}}>y</b> si muove più veloce, e viceversa.</>)}</>}
      use={<>{tr(<>Any time something goes round:{" "}
        <b style={{color:pal.warmT}}>a wheel, an angle, a phase, an oscillation with two
        perpendicular components</b>. Scale them differently and you get an ellipse, speed one of
        them up and you get a Lissajous figure. Everything in that family is built from this
        one pair and nothing else.</>, <>Ogni volta che qualcosa gira: <b style={{color:pal.warmT}}>una ruota, un angolo, una fase, un'oscillazione con due componenti perpendicolari</b>. Scalale in modo diverso e ottieni un'ellisse, accelerane una e ottieni una figura di Lissajous. Tutto in quella famiglia è costruito con questa sola coppia e nient'altro.</>)}</>}/>

    {/* The sentence above is the only part of the pair the four cards never
        exercise, since all four drive t round a full turn. This takes the turn
        away. */}
    <MCQ dark={dark}
      topic={tr("How far the curve goes", "Fin dove arriva la curva")}
      accent={pal.sage}
      flavour="predict"
      coachTip={tr("Nothing about the pair changed. Only the stretch of t you are allowed to use did.", "Nella coppia non è cambiato niente. È cambiato solo il tratto di t che puoi usare.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.2,marginBottom:"0.5rem"}}>{tr(<>x = cos(t)&nbsp;&nbsp;&nbsp;y = sin(t)</>, <>x = cos(t)   y = sin(t)</>)}</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[tr("t from 0 to π only", "t solo da 0 a π")].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          What does the point actually <b style={{color:pal.sageT}}>draw</b>?
        </>, <>Che cosa <b style={{color:pal.sageT}}>disegna</b> davvero il punto?</>)}</div>
      </>}
      options={[
        tr("The top half of the circle, from the right round to the left", "La metà superiore della circonferenza, da destra fino a sinistra"),
        tr("The whole circle, drawn at half the usual speed", "L'intera circonferenza, disegnata a metà della velocità solita"),
        tr("The right half of the circle, from the bottom up to the top", "La metà destra della circonferenza, dal basso fino in alto"),
        tr("Nothing, because a circle needs t to reach 2π to be defined", "Niente, perché una circonferenza ha bisogno che t arrivi a 2π per essere definita"),
      ]}
      wrongNotes={[
        null,
        tr("Half the stretch of t is half the journey, not the same journey slowed down. Speed is set by what multiplies t inside the sine, and nothing here multiplies it.", "Metà del tratto di t è metà del viaggio, non lo stesso viaggio rallentato. La velocità la decide quello che moltiplica t dentro il seno, e qui niente lo moltiplica."),
        tr("At t = 0 the point stands at (1, 0) and at t = π/2 it is at (0, 1), which is the top. It sweeps across the top, not up the right.", "Con t = 0 il punto sta in (1, 0) e con t = π/2 è in (0, 1), che è in cima. Passa sopra, non su per il lato destro."),
        tr("The pair is defined at every t it is handed. Stopping early draws less of the circle, not none of it.", "La coppia è definita per ogni t che le viene dato. Fermarsi prima disegna meno circonferenza, non niente."),
      ]}
      correct={0}
      explanation={<>{tr(<>
        At t = 0 the point is at (1, 0), at t = π/2 it is at (0, 1), at t = π it is at (−1, 0).
        y = sin t is never negative on this run, so the point never drops below the axis.
        </>, <>Con t = 0 il punto è in (1, 0), con t = π/2 è in (0, 1), con t = π è in (−1, 0). y = sin t non è mai negativo in questo tratto, quindi il punto non scende mai sotto l'asse.</>)}<ExFacts dark={dark} accent={pal.sage} items={[
          { term:tr("the pair", "la coppia"), read:tr("unchanged, so the trail still lies on the same circle.", "invariata, quindi la scia sta ancora sulla stessa circonferenza.") },
          { term:tr("the domain", "il dominio"), read:tr("halved, so only half the trail ever gets drawn.", "dimezzato, quindi viene disegnata solo metà della scia.") },
        ]}/>
      </>}
      takeaway={<>{tr(<>A parametric curve is the pair and the domain together. Change the stretch of t and you change the curve, even though every equation on the page stayed the same.</>, <>Una curva parametrica è la coppia e il dominio insieme. Cambia il tratto di t e cambi la curva, anche se ogni equazione sulla pagina è rimasta la stessa.</>)}</>}
      hint={tr("Put in t = 0, then π/2, then π, and watch the sign of y. It is never negative, so the point never drops below the horizontal axis.", "Metti t = 0, poi π/2, poi π, e guarda il segno di y. Non è mai negativo, quindi il punto non scende mai sotto l'asse orizzontale.")}
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>One t in, one point out, always.</b> That is what makes the
        pair a real description of a curve even when no y = f(x) exists. Run the clock fast,
        backwards or from elsewhere and you get the same trail from a different pair.
      </>, <><b style={{color:pal.sageT}}>Entra un t, esce un punto, sempre.</b> È questo che rende la coppia una vera descrizione di una curva anche quando non esiste nessuna y = f(x). Fai andare l'orologio veloce, all'indietro o da un altro punto e ottieni la stessa scia da una coppia diversa.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("x=f(t) y=g(t) · t as angle · one t → one point · many parametrisations, one curve", "x=f(t) y=g(t) · t come angolo · un t → un punto · tante parametrizzazioni, una curva")}/>
      <Next dark={dark} onClick={next} label={tr("One curve, four journeys →", "Una curva, quattro viaggi →")}/>
    </motion.div>}
  </>
}

// ── S3: Eliminating the parameter ────────────────────────────────────────────
// The algebra is performed BY the student, one operation at a time, square x,
// square y, add, apply the identity, rather than read off a fixed sequence of
// before/after cards with prev/next arrows. Each tap actually transforms the
// on-screen equation.
function Par_S2B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("One circle, four different drives. The path tells you nothing about the driver.", "Una circonferenza, quattro guide diverse. Il percorso non ti dice niente di chi guida.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warm, dark),marginBottom:"0.3rem"}}>{tr(<>
      One curve, four journeys
    </>, <>Una curva, quattro viaggi</>)}</div>

    {/* The reframing that stops parametric form from looking like a second
        spelling of the same curve: the curve is what you see, the
        parametrisation is how it was driven, and they are genuinely different
        pieces of information. Everything below is checkable by hand against
        the pair above, so no new claim is smuggled in. */}
    <div style={{marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.65rem"}}>{tr(<>
        The same circle, driven four different ways.
      </>, <>La stessa circonferenza, guidata in quattro modi diversi.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem"}}>
        {/* EACH CARD DESCRIBED A JOURNEY ROUND A CIRCLE AND DREW NOTHING.
            Where the dot starts and which way it goes are the only things
            that differ between the four, and both are drawn in one glyph:
            a filled dot where t = 0, an arrowhead a little way along it in
            the direction of travel, and a second lap on the one that goes
            round twice. The words no longer have to carry the picture, so
            they say the reason instead. */}
        {[
          {col:pal.sage, eq:tr("x=cos t, y=sin t", "x=cos t, y=sin t"),  start:"right", cw:false, laps:1,
           note:<>{tr(<>The original. One lap over <b style={{color:pal.sageT,whiteSpace:"nowrap"}}>t: 0 → 2π</b>.</>, <>L'originale. Un giro con <b style={{color:pal.sageT,whiteSpace:"nowrap"}}>t: 0 → 2π</b>.</>)}</>},
          {col:pal.warm, eq:tr("x=cos 2t, y=sin 2t", "x=cos 2t, y=sin 2t"),start:"right", cw:false, laps:2,
           note:<>{tr(<>Same trail, <b style={{color:pal.warmT}}>twice the speed</b>: a lap is done by t = π, and by 2π it has been round twice.</>, <>Stessa scia, <b style={{color:pal.warmT}}>velocità doppia</b>: un giro è finito per t = π, e a 2π ne ha fatti due.</>)}</>},
          {col:"#7050d0",eq:tr("x=cos t, y=−sin t", "x=cos t, y=−sin t"), start:"right", cw:true,  laps:1,
           note:<>{tr(<>Same trail, <b style={{color:TXT("#7050d0", dark)}}>clockwise</b>. The sign on y reverses the direction of travel.</>, <>Stessa scia, in <b style={{color:TXT("#7050d0", dark)}}>senso orario</b>. Il segno su y inverte il verso di percorrenza.</>)}</>},
          {col:"#c04000",eq:tr("x=sin t, y=cos t", "x=sin t, y=cos t"),  start:"top",   cw:true,  laps:1,
           note:<>{tr(<>Same trail, <b style={{color:TXT("#c04000", dark)}}>started somewhere else</b>: swapping sine and cosine starts it at the top and turns it clockwise. Check it at t = π/2.</>, <>Stessa scia, <b style={{color:TXT("#c04000", dark)}}>partita da un'altra parte</b>: scambiare seno e coseno la fa partire dall'alto e la fa girare in senso orario. Verificalo con t = π/2.</>)}</>},
        ].map(({col,eq,note,start,cw,laps})=>(
          <div key={eq} style={{borderRadius:12,padding:"0.7rem 0.85rem",
            border:`1.5px solid ${col}55`,background:dark?`${col}0d`:`${col}07`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.3rem"}}>
              <svg viewBox="0 0 54 54" role="img" aria-hidden="false"
                aria-label={tr(`a circle travelled ${cw?"clockwise":"anticlockwise"}, starting at the ${start}${laps>1?", twice round":""}`, `una circonferenza percorsa in senso ${cw?"orario":"antiorario"}, partendo ${start==="top"?"dall'alto":"da destra"}${laps>1?", due volte":""}`)}
                style={{width:48,height:48,flexShrink:0}}>
                <circle cx="27" cy="27" r="18" fill="none" stroke={col}
                  strokeWidth={laps>1?4:2.4} opacity={laps>1?0.9:1}/>
                {laps>1&&<circle cx="27" cy="27" r="12.5" fill="none" stroke={col}
                  strokeWidth="2" opacity="0.5"/>}
                {/* the start dot: t = 0 */}
                <circle cx={start==="top"?27:45} cy={start==="top"?9:27} r="4.5" fill={col}/>
                {/* the arrowhead, a sixth of a turn along the way round */}
                {(()=>{
                  /* A quarter turn along from the start, which is far
                     enough from the dot to read as a direction rather than
                     as a decoration beside it. */
                  const a0 = start==="top" ? -90 : 0
                  const a = (a0 + (cw?90:-90)) * Math.PI/180
                  const x = 27 + 18*Math.cos(a), y = 27 + 18*Math.sin(a)
                  const tg = (cw? a + Math.PI/2 : a - Math.PI/2)
                  const dx = Math.cos(tg)*9, dy = Math.sin(tg)*9
                  const px = -dy*0.62, py = dx*0.62
                  return <polygon points={`${x+dx},${y+dy} ${x-dx*0.35+px},${y-dy*0.35+py} ${x-dx*0.35-px},${y-dy*0.35-py}`}
                    fill={col}/>
                })()}
              </svg>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                color:TXT(col, dark),minWidth:0}}>{eq}</div>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>{note}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.65rem",borderLeft:`5px solid ${pal.sage}`,borderRadius:"0 12px 12px 0",
        padding:"0.7rem 1rem",background:dark?`${pal.sage}14`:`${pal.sage}09`,
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Four different journeys, one identical trail. A parametric pair therefore carries
        <b style={{color:pal.sageT}}> more information than the curve it draws</b>: speed, direction
        and starting point live in the equations and nowhere in the picture.
      </>, <>Quattro viaggi diversi, una scia identica. Una coppia parametrica porta quindi<b style={{color:pal.sageT}}> più informazione della curva che disegna</b>: velocità, verso e punto di partenza vivono nelle equazioni e da nessuna parte nel disegno.</>)}</div>
    </div>

    {/* A THREE-ROW TABLE NAMING x = f(t), y = g(t) AND THE DOMAIN STOOD HERE.
        The first two rows are frame 3 of slide 0 written out again, and the
        reader has since watched t drive both coordinates four different ways.
        Only the third row was new, so only the third row survives, as the one
        sentence it always was. */}
    <div style={{marginBottom:"0.9rem",padding:"0.75rem 1rem",borderRadius:12,
      border:`1.5px solid ${pal.sage}40`,background:dark?`${pal.sage}0d`:`${pal.sage}07`,
      fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
      {/* "A third thing" lands one line under a sentence that has just
          listed three (speed, direction and starting point), so it reads as
          a miscount. It is one more thing, whichever way the reader counted. */}{tr(<>
      There is one more thing in the pair, and it is the easiest to miss:{" "}
      <b style={{color:pal.sageT}}>how far t is allowed to run</b>. Every card above gave it a
      full turn. Take half the turn away and you get half the curve, with not one letter on the
      page changed.
    </>, <>C'è un'altra cosa nella coppia, ed è la più facile da perdere: <b style={{color:pal.sageT}}>fin dove può arrivare t</b>. Ogni scheda qui sopra gli ha dato un giro intero. Togli metà del giro e ottieni metà della curva, senza cambiare una sola lettera sulla pagina.</>)}</div>
    <Next dark={dark} onClick={next} label={tr("Make t disappear →", "Fai sparire t →")}/>
  </>
}

function Par_S3({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[sqX,setSqX]=useState(false)
  const[sqY,setSqY]=useState(false)
  const[added,setAdded]=useState(false)
  const[simplified,setSimplified]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const bothSquared=sqX&&sqY
  function doSquareX(){if(sqX)return;setSqX(true);playSound("correct")}
  function doSquareY(){if(sqY)return;setSqY(true);playSound("correct")}
  function doAdd(){if(!bothSquared||added)return;setAdded(true);playSound("correct")}
  function doSimplify(){if(!added||simplified)return;setSimplified(true);playSound("correct")}

  const card=(col)=>({borderRadius:12,overflow:"hidden",
    border:`2px solid ${col}50`,marginBottom:"0.8rem",
    boxShadow:dark?`0 4px 24px ${col}18`:`0 4px 18px ${col}10`})

  return <>
    <SlideIntro dark={dark} beats={[{mood:"thinking",eyebrow:"Coach Pi",text:tr("t got you here, and now it does not have to stay in the answer.", "t ti ha portato fin qui, e ora non deve per forza restare nella risposta.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"} size="1.07rem" track="0.09em">{tr(<>Eliminating the Parameter</>, <>Eliminare il parametro</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          Make t disappear, with your own hands.
        </>, <>Fai sparire t, con le tue mani.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
          You have x = cos(t) and y = sin(t). You want one equation in x and y alone,
          with no t anywhere. Here is the tool that costs you nothing:
        </>, <>Hai x = cos(t) e y = sin(t). Vuoi un'equazione solo in x e y, senza t da nessuna parte. Ecco lo strumento che non ti costa niente:</>)}</div>
      </div>
    </motion.div>

    {/* The identity IS this slide, so it is the hero rather than a bolded
        phrase inside a sentence. The instruction to tap the four operations
        in order lives in the pill under it and in the locked state of the
        rows themselves, not in a paragraph. */}
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{type:"spring",stiffness:300,damping:20,delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.warmT,lineHeight:1.2,letterSpacing:"-0.02em"}}>{tr(<>
        cos²(t) + sin²(t) = 1
      </>, <>cos²(t) + sin²(t) = 1</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
        marginTop:"0.3rem",marginBottom:"0.7rem"}}>{tr(<>true for every single t</>, <>vero per ogni singolo t</>)}</div>
      {/* The hero names the identity; this says WHY it is the tool of choice
          here, which is the one sentence that turns it from a fact into a
          method. */}
      {/* The failed route and the working one were one paragraph. They are
          a before and an after, and the reader has to feel the first one
          fail before the second one means anything. */}
      <div style={{maxWidth:520,margin:"0 auto 0.5rem",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.72,textAlign:"left"}}>{tr(<>
        You could try to undo one equation instead, but t = arccos(x) only ever hands back
        angles in [0, π], so you would <b style={{color:pal.sandT,fontWeight:800}}>recover the top half of the circle and silently lose the bottom</b>.
      </>, <>Potresti provare invece a invertire un'equazione, ma t = arccos(x) restituisce solo angoli in [0, π], quindi <b style={{color:pal.sandT,fontWeight:800}}>recupereresti la metà superiore della circonferenza e perderesti in silenzio quella inferiore</b>.</>)}</div>
      <div style={{maxWidth:520,margin:"0 auto 0.75rem",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.72,textAlign:"left"}}>{tr(<>
        An identity has no such preference: it holds for{" "}
        <b style={{color:pal.warmT}}>every</b> t at once, which is exactly what lets you
        throw t away. Whatever value it had, the identity was already true of it.
      </>, <>Un'identità non ha preferenze del genere: vale per <b style={{color:pal.warmT}}>ogni</b> t insieme, ed è esattamente questo che ti permette di buttare via t. Qualunque valore avesse, l'identità era già vera per lui.</>)}</div>
      <DoPill dark={dark} col={"#7050d0"} icon="↓" center>{tr(<>Tap in order</>, <>Tocca in ordine</>)}</DoPill>
    </motion.div>

    {/* Goal diagram: the framing, not the derivation */}
    <div style={{...card(pal.warm)}}>
      {/* This frame is the framing, not the derivation: the two
          parametric equations on the left, an arrow, and what is wanted on
          the right, one equation with no t in it. Said in words it is a
          programme; drawn, it is a before and an after with a gap between
          them that the four steps below close. */}
      <svg ref={figRef} role="img" aria-label={tr("A diagram in two halves. On the left, a circle drawn on axes under the heading you have, with the two equations x = cos t and y = sin t. An arrow points across to the right half, headed you want, holding one equation, f of x and y = 0, and the note: no t.", "Un diagramma in due metà. A sinistra, una circonferenza disegnata sugli assi sotto il titolo hai, con le due equazioni x = cos t e y = sin t. Una freccia punta verso la metà destra, intitolata vuoi, che contiene un'equazione, f di x e y = 0, e la nota: niente t.")}
        viewBox="0 0 300 180" width="100%" style={{display:"block",
        background:dark?"#0e0c08":"#faf8f4"}}>
        {/* Axes */}
        <line x1={22} y1={90} x2={178} y2={90}
          stroke={dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.08)"} strokeWidth={1.5}/>
        <line x1={100} y1={12} x2={100} y2={168}
          stroke={dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.08)"} strokeWidth={1.5}/>
        <text x={173} y={86} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
          fill={axisLabel(dark)}>x</text>
        <text x={104} y={18} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
          fill={axisLabel(dark)}>y</text>

        {/* Unit circle */}
        <circle cx={100} cy={90} r={68} fill="none"
          stroke={pal.warm} strokeWidth={2.5} opacity={0.7}/>

        {/* Moving point at t=0.8 */}
        {(()=>{
          const t=0.8
          const px=100+68*Math.cos(t), py=90-68*Math.sin(t)
          return <>
            <line x1={100} y1={90} x2={px} y2={py}
              stroke={pal.warm} strokeWidth={1.5} opacity={0.45}/>
            <line x1={px} y1={py} x2={px} y2={90}
              stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.55}/>
            <line x1={px} y1={py} x2={100} y2={py}
              stroke="#7050d0" strokeWidth={1.5} strokeDasharray="5,3" opacity={0.55}/>
            <circle cx={px} cy={90} r={4} fill={pal.warm}/>
            <circle cx={100} cy={py} r={4} fill="#7050d0"/>
            {/* A label that carries meaning sits at the 13px floor. */}
            {/* Both labels were parked where their segment is not: the x one
                a good 30px below the foot of its dropline with the circle's
                stroke running through the glyphs, and the y one hanging off
                the left edge of the frame and across the stroke as well. Each
                now sits against the axis segment whose length it names,
                half-way along it, and carries the figure's halo so the circle
                and the rules pass behind the glyphs instead of through
                them. */}
            <text {...figHalo(dark?"#0e0c08":"#faf8f4")}
              x={(100+px)/2} y={106} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
              fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight={700}>{tr(<>x=cos(t)</>, <>x=cos(t)</>)}</text>
            {/* The y label names the vertical run from the centre up to
                the purple marker, and written across the frame it is 62px
                of horizontal type hanging off a 48px vertical segment: the
                right edge touches the axis and the rest of it sits out in
                the empty left quadrant, where it reads as a name for the
                arc. Turned on its side it runs ALONG the segment it
                measures, tight against the axis, and nothing is left over
                to be read as belonging to the curve. */}
            <text {...figHalo(dark?"#0e0c08":"#faf8f4")}
              x={94} y={(90+py)/2-3} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
              fill="#7050d0" textAnchor="middle" fontWeight={700}
              transform={`rotate(-90,94,${((90+py)/2-3).toFixed(1)})`}>{tr(<>y=sin(t)</>, <>y=sin(t)</>)}</text>
            <circle cx={px} cy={py} r={9} fill={pal.warm} opacity={0.12}/>
            <circle cx={px} cy={py} r={7} fill={pal.warm}
              stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={2.5}/>
          </>
        })()}

        {/* Divider */}
        <line x1={196} y1={14} x2={196} y2={166}
          stroke={dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>

        {/* Right panel: the goal, updated as the student completes it */}
        <text x={248} y={38} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
          fill={axisLabel(dark)}
          textAnchor="middle">{tr(<>you have</>, <>hai</>)}</text>
        <text x={248} y={60} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
          fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight={700}>{tr(<>x = cos(t)</>, <>x = cos(t)</>)}</text>
        <text x={248} y={78} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
          fill="#7050d0" textAnchor="middle" fontWeight={700}>{tr(<>y = sin(t)</>, <>y = sin(t)</>)}</text>

        <line x1={210} y1={94} x2={286} y2={94}
          stroke={dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)"} strokeWidth={1}/>

        <text x={248} y={114} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
          fill={axisLabel(dark)}
          textAnchor="middle">{tr(<>you want</>, <>vuoi</>)}</text>
        {/* Unsolved is a state, not a fade: quietText is the colour the
            project already uses for "not yet", and it says so at full
            strength instead of stacking an alpha on a grey. */}
        <text x={248} y={136} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
          fill={simplified?TXT(pal.sage, dark):quietText(dark)}
          textAnchor="middle" fontWeight={700}>{simplified?"x² + y² = 1":"f(x, y) = 0"}</text>
        <text x={248} y={154} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
          fill={TXT(pal.sage, dark)} textAnchor="middle" opacity={0.7}>{simplified?tr("✓ solved, no t", "✓ risolto, niente t"):tr("no t", "niente t")}</text>
      </svg>
    </div>

    {/* ── Interactive builder: the student performs each step ─── */}
    <div style={{marginBottom:"0.3rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.55rem"}}>{tr(<>
        Build the elimination
      </>, <>Costruisci l'eliminazione</>)}</div>
      <OpRow dark={dark} col={pal.warm} label={tr("1 · square x", "1 · eleva x al quadrato")} before={tr("x = cos(t)", "x = cos(t)")}
        after={tr("x² = cos²(t)", "x² = cos²(t)")} done={sqX} enabled={!sqX} onClick={doSquareX}/>
      <OpRow dark={dark} col="#7050d0" label={tr("2 · square y", "2 · eleva y al quadrato")} before={tr("y = sin(t)", "y = sin(t)")}
        after={tr("y² = sin²(t)", "y² = sin²(t)")} done={sqY} enabled={!sqY} onClick={doSquareY}/>
      <OpRow dark={dark} col={pal.sage} label={tr("3 · add both", "3 · sommale")}
        before={bothSquared?tr("x² = cos²(t)   +   y² = sin²(t)", "x² = cos²(t)   +   y² = sin²(t)"):tr("locked: square both first", "bloccato: prima elevale al quadrato")}
        after={tr("x² + y² = cos²(t) + sin²(t)", "x² + y² = cos²(t) + sin²(t)")} done={added} enabled={bothSquared&&!added} onClick={doAdd}/>
      <OpRow dark={dark} col="#c04000" label={tr("4 · apply the identity", "4 · applica l'identità")}
        before={added?tr("cos²(t) + sin²(t) = 1, always", "cos²(t) + sin²(t) = 1, sempre"):tr("locked: add them first", "bloccato: prima sommale")}
        after="x² + y² = 1" done={simplified} enabled={added&&!simplified} onClick={doSimplify}
        doneNote={tr("t is gone. What’s left is a plain Cartesian equation: a circle of radius 1. Same curve, completely different way of writing it.", "t è sparito. Quello che resta è una semplice equazione cartesiana: una circonferenza di raggio 1. Stessa curva, modo del tutto diverso di scriverla.")}/>
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* General method */}
      <div style={{margin:"0.9rem 0"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem"}}>{tr(<>
          Other elimination strategies
        </>, <>Altre strategie di eliminazione</>)}</div>
        {/* The first row opened with "what you just did" and then named the
            two operations the builder above is there to have the reader
            perform: untrue for anyone who has tapped nothing, and the
            builder's own payoff handed over in a list of alternatives. It now
            says when to reach for an identity and what makes it work, which
            is what the other two rows say about themselves. */}
        {[
          {col:pal.warm,tag:tr("cos²t + sin²t = 1", "cos²t + sin²t = 1"),desc:<>{tr(<>Reach for an identity whenever the pair offers one. <b style={{color:pal.sandT,fontWeight:800}}>It is true of every t at once, so t leaves without ever being solved for.</b></>, <>Cerca un'identità ogni volta che la coppia ne offre una. <b style={{color:pal.sandT,fontWeight:800}}>È vera per ogni t insieme, quindi t se ne va senza mai essere ricavato.</b></>)}</>},
          {col:pal.sage,tag:tr("Solve one, substitute", "Ricava, sostituisci"),desc:<>{tr(<>Get t on its own out of x=f(t), then feed it into y=g(t). <b style={{color:pal.sandT,fontWeight:800}}>Only available when f can be undone.</b></>, <>Isola t da x=f(t), poi mettilo in y=g(t). <b style={{color:pal.sandT,fontWeight:800}}>Possibile solo quando f si può invertire.</b></>)}</>},
          {col:"#7050d0",tag:tr("t already isolated", "t già isolato"),desc:tr("If x=t+1, then t=x−1. Substitute directly into y=g(t).", "Se x=t+1, allora t=x−1. Sostituisci direttamente in y=g(t).")},
        ].map(({col,tag,desc},i)=>(
          <div key={tag} style={{display:"grid",gridTemplateColumns:"180px 1fr",
            gap:"0.8rem",alignItems:"start",padding:"0.65rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* Each tag names a whole elimination method, and the identity
                one is a formula, so the tags are not set below the prose
                beside them. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(col, dark),fontWeight:700,lineHeight:1.35}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6}}>{desc}</div>
          </div>
        ))}
      </div>

      {/* Elimination is not a free lunch, which is the part that gets
          skipped. The Cartesian equation is a statement about which points
          are ALLOWED, the parametric pair a statement about which points are
          actually VISITED, and those are not the same set. The example below
          is checkable in one line: x = sin t and y = sin t certainly satisfy
          y = x, but sine never leaves [−1, 1], so the rest of the line is
          never reached. */}
      <div style={{borderRadius:16,overflow:"hidden",margin:"0.9rem 0",
        border:"2px solid #c04000",
        boxShadow:dark?"0 8px 30px rgba(192,64,0,0.2)":"0 6px 22px rgba(192,64,0,0.14)"}}>
        <div style={{padding:"0.75rem 1.1rem",background:dark?"rgba(192,64,0,0.16)":"rgba(192,64,0,0.11)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#c04000", dark),marginBottom:"0.4rem"}}>{tr(<>
            The part that gets skipped
          </>, <>La parte che di solito si salta</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.3}}>{tr(<>
            Killing t can hand you back a bigger curve than you started with.
          </>, <>Eliminare t può restituirti una curva più grande di quella da cui eri partito.</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.55rem",
            marginBottom:"0.75rem"}}>
            <div style={{borderRadius:12,padding:"0.75rem 0.9rem",border:`2px solid ${pal.sage}`,
              background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>{tr(<>
                you started with
              </>, <>eri partito con</>)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>{tr(<>x = sin t,&nbsp; y = sin t</>, <>x = sin t,  y = sin t</>)}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
                Sine never leaves <b style={{color:pal.sageT}}>[−1, 1]</b>, so the point only ever
                slides back and forth along a short segment.
              </>, <>Il seno non esce mai da <b style={{color:pal.sageT}}>[−1, 1]</b>, quindi il punto scivola solo avanti e indietro lungo un breve segmento.</>)}</div>
            </div>
            <div style={{borderRadius:12,padding:"0.75rem 0.9rem",border:"2px solid #c04000",
              background:dark?"rgba(192,64,0,0.12)":"rgba(192,64,0,0.11)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:TXT("#c04000", dark),marginBottom:"0.3rem"}}>{tr(<>
                elimination gives
              </>, <>l'eliminazione dà</>)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:TXT("#c04000", dark),marginBottom:"0.3rem"}}>y = x</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
                An <b style={{color:TXT("#c04000", dark)}}>infinite line</b>, most of which the original point
                never visits. True, and too generous.
              </>, <>Una <b style={{color:TXT("#c04000", dark)}}>retta infinita</b>, gran parte della quale il punto originale non visita mai. Vero, e troppo generoso.</>)}</div>
            </div>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>{tr(<>
            The Cartesian equation says which points are <b style={{color:TXT("#c04000", dark)}}>allowed</b>.
            The parametric pair says which points are <b style={{color:pal.sageT}}>actually visited</b>.
            Elimination keeps the first and quietly drops the second.
          </>, <>L'equazione cartesiana dice quali punti sono <b style={{color:TXT("#c04000", dark)}}>ammessi</b>. La coppia parametrica dice quali punti vengono <b style={{color:pal.sageT}}>davvero visitati</b>. L'eliminazione tiene la prima cosa e lascia cadere in silenzio la seconda.</>)}</div>
          <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
            fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>{tr(<>
            So a complete answer carries the range with it: <b style={{color:TXT("#c04000", dark)}}>y = x,
            with −1 ≤ x ≤ 1</b>. In the circle built above nothing is lost, because
            cos and sin between them do reach every point of the full circle as t runs over
            one lap. That is luck of the example, not a rule.
          </>, <>Quindi una risposta completa si porta dietro l'intervallo: <b style={{color:TXT("#c04000", dark)}}>y = x, con −1 ≤ x ≤ 1</b>. Nella circonferenza costruita qui sopra non si perde niente, perché cos e sin insieme raggiungono ogni punto della circonferenza intera mentre t percorre un giro. È fortuna dell'esempio, non una regola.</>)}</div>
        </div>
      </div>
    </motion.div>

    {/* The question is the one thing here that does wait for the four steps,
        because its bridge says the reader has just run square-and-add. */}
    {simplified&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* The pair leads at hero size and the question is its own emphasised
          sentence, rather than setup, instruction and asked-for quantity
          running together in one flat line. */}
      <NumQ dark={dark}
        topic={tr("Radius from the constant", "Il raggio dalla costante")}
        accent="#7050d0"
        /* prove: the slide claims square-and-add is elimination's sharpest
           tool, and this is the learner running that claim on a pair the
           slide did not do for them. */
        flavour="prove"
        coachTip={tr("The identity only pays out when the bracket is exactly cos²t + sin²t. Get whatever multiplies the coordinates outside it first.", "L'identità paga solo quando la parentesi è esattamente cos²t + sin²t. Porta prima fuori quello che moltiplica le coordinate.")}
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:TXT("#7050d0", dark),lineHeight:1.2,marginBottom:"0.5rem"}}>{tr(<>x = 2cos(t)&nbsp;&nbsp;&nbsp;y = 2sin(t)</>, <>x = 2cos(t)   y = 2sin(t)</>)}</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
            Square, add, and use the identity. What does <b style={{color:TXT("#7050d0", dark)}}>x² + y²</b> come out as?
          </>, <>Eleva al quadrato, somma e usa l'identità. Quanto viene <b style={{color:TXT("#7050d0", dark)}}>x² + y²</b>?</>)}</div>
        </>}
        answer="4"
        explanation={<>
          <ExSteps dark={dark} accent="#7050d0" steps={[
            <>{tr(<>Square each one on its own: <strong>x² = 4cos²(t)</strong> and <strong>y² = 4sin²(t)</strong>.</>, <>Eleva ciascuna al quadrato da sola: <strong>x² = 4cos²(t)</strong> e <strong>y² = 4sin²(t)</strong>.</>)}</>,
            <>{tr(<>Add, and the common factor comes out: <strong>x² + y² = 4(cos²t + sin²t)</strong>.</>, <>Somma, e il fattore comune esce: <strong>x² + y² = 4(cos²t + sin²t)</strong>.</>)}</>,
            <>{tr(<>The bracket is the identity, worth 1, so the whole thing is <strong>4</strong>.</>, <>La parentesi è l'identità, vale 1, quindi il tutto fa <strong>4</strong>.</>)}</>,
          ]}/>
          <ExNote dark={dark} accent="#7050d0" label={tr("Why 4 and not 2", "Perché 4 e non 2")}>{tr(<>
            It is a circle of radius <strong>2</strong>, and the radius arrives already squared, because the
            squaring happens before the identity ever gets a look in.
          </>, <>È una circonferenza di raggio <strong>2</strong>, e il raggio arriva già al quadrato, perché l'elevamento al quadrato avviene prima che l'identità ci metta gli occhi sopra.</>)}</ExNote>
        </>}
        /* The takeaway leads with the general form rather than with the rule
           about constants, because the form is the thing worth carrying: once
           x = a·cos t, y = a·sin t gives x² + y² = a², why a arrives squared
           is a footnote to it, not the lesson. */
        takeaway={<>{tr(<>x = a·cos t, y = a·sin t traces the circle x² + y² = a². Read the radius off the right-hand side, after the square root, and take it positive: a = −2 and a = 2 draw the same circle of radius 2, in the same direction, started half a lap apart. Reversing the direction takes a sign on one coordinate only, never on both. And it is the whole circle only if t is given a full turn to do it in.</>, <>x = a·cos t, y = a·sin t traccia la circonferenza x² + y² = a². Leggi il raggio dal lato destro, dopo la radice quadrata, e prendilo positivo: a = −2 e a = 2 disegnano la stessa circonferenza di raggio 2, nello stesso verso, partendo a mezzo giro di distanza. Invertire il verso richiede un segno su una sola coordinata, mai su entrambe. Ed è la circonferenza intera solo se a t viene dato un giro completo per farla.</>)}</>}
        hint={tr("The identity only pays out on exactly cos²t + sin²t, with nothing else attached. So the real job is getting whatever multiplies the coordinates outside that bracket, and the squaring is what decides how big it comes out.", "L'identità paga solo su esattamente cos²t + sin²t, senza nient'altro attaccato. Quindi il vero lavoro è portare fuori da quella parentesi quello che moltiplica le coordinate, e l'elevamento al quadrato decide quanto viene grande.")}
        onAnswer={v=>{if(v){setAns(true)}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
          {tr(<><b style={{color:pal.sageT}}>x² + y² = 4</b>, a circle of radius 2. An identity is
          parametric elimination’s sharpest tool, because it is the one equation that is true
          of every t you might have had. And whatever method you use, check the range of t
          before you call the Cartesian form the answer.
        </>, <><b style={{color:pal.sageT}}>x² + y² = 4</b>, una circonferenza di raggio 2. Un'identità è lo strumento più affilato dell'eliminazione del parametro, perché è l'unica equazione vera per ogni t che avresti potuto avere. E qualunque metodo usi, controlla l'intervallo di t prima di chiamare risposta la forma cartesiana.</>)}</div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("cos²t+sin²t=1 · square and add · solve for t · substitution · carry the range", "cos²t+sin²t=1 · eleva al quadrato e somma · ricava t · sostituzione · porta con te l'intervallo")}/>
        <Next dark={dark} onClick={next} label={tr("The slope, with no y = f(x) →", "La pendenza, senza nessuna y = f(x) →")}/>
      </motion.div>}
    </motion.div>}
  </>
}

// ── S4: Calculus, slope and velocity ─────────────────────────────────────────
function Par_S4({next,dark}){
  // At 320 this frame lands on a card narrow enough that the labels fell
  // under the 11.5px floor. figPx asks for a size on screen, so every wider
  // reading is held exactly where it was and only the narrow phone grows.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[playing,setPlaying]=useState(true)
  const[t,setT]=useState(0.3)
  const[ans,setAns]=useState(null)
  const ok=ans
  const[showDx,setShowDx]=useState(false)
  const[showDy,setShowDy]=useState(false)
  const[showSlope,setShowSlope]=useState(false)
  const tickRef=useRef(null)
  const vArrId=useId()   // per-instance id for the velocity arrowhead
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  function revDx(){if(showDx)return;setShowDx(true);playSound("correct")}
  function revDy(){if(showDy)return;setShowDy(true);playSound("correct")}
  function revSlope(){if(!(showDx&&showDy)||showSlope)return;setShowSlope(true);playSound("correct")}

  // Auto-animate t 0→2π and loop
  useEffect(()=>{
    if(!playing)return
    tickRef.current=setInterval(()=>{
      setT(v=>(v+0.022)%(Math.PI*2))
    },30)
    return()=>clearInterval(tickRef.current)
  },[playing])

  // Ellipse x=3cos(t), y=2sin(t); scales chosen so it fits W=300,H=210
  const W=300,H=210,ox=150,oy=105,sx=38,sy=38
  const px2=v=>ox+v*sx, py2=v=>oy-v*sy

  const x=3*Math.cos(t), y=2*Math.sin(t)
  const dxdt=-3*Math.sin(t), dydt=2*Math.cos(t)
  const slope=Math.abs(dxdt)<0.01?null:dydt/dxdt
  const speed=Math.sqrt(dxdt*dxdt+dydt*dydt)

  // Ellipse path
  const ellipsePts=Array.from({length:361},(_,i)=>{
    const tt=i/360*Math.PI*2
    return`${px2(3*Math.cos(tt)).toFixed(1)},${py2(2*Math.sin(tt)).toFixed(1)}`
  }).join(" ")

  // Tangent line in pixel space, 60px each side
  const tdx=dxdt*sx, tdy=-dydt*sy
  const tnorm=Math.sqrt(tdx*tdx+tdy*tdy)||1
  const tlen=60
  const tx1=px2(x)-tdx/tnorm*tlen, ty1=py2(y)-tdy/tnorm*tlen
  const tx2=px2(x)+tdx/tnorm*tlen, ty2=py2(y)+tdy/tnorm*tlen

  // Velocity vector, in the same pixel space as the tangent, on ONE scale
  // factor. Separate factors on top of the already-unequal sx and sy leave
  // the green arrow off the orange tangent line it is supposed to lie on,
  // drifting by a few degrees everywhere except at the axes, and a slide
  // whose whole claim is that the tangent direction IS the velocity direction
  // cannot afford that. One factor puts the arrow exactly on the tangent, and
  // 0.3 makes it long enough to read against a 60px tangent.
  const vscale=0.3
  const vx2=px2(x)+dxdt*sx*vscale, vy2=py2(y)-dydt*sy*vscale

  // The t caption used to ride with the point, first offset toward the inside
  // of the curve and then along the normal, and both of those walk it into the
  // axis-label band: near t = 3.5 it landed on the grey −2 under the
  // horizontal axis and the two read as one unreadable "t=−2.51", and
  // elsewhere in the lap it sat on the axis rule itself. There is no free spot
  // that travels with the point, because the point crosses both axes twice a
  // lap, so the caption stops travelling: it is parked in the top-left corner
  // of the frame, which the inscribed ellipse never reaches, opposite the
  // legend in the other corner.

  return <>
    <SlideIntro dark={dark} beats={[{mood:"exploring",eyebrow:"Coach Pi",text:tr("dy/dx looks impossible here. dy/dt and dx/dt are easy. So divide them and watch what cancels.", "dy/dx qui sembra impossibile. dy/dt e dx/dt sono facili. Quindi dividili e guarda che cosa si semplifica.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#c04000"} size="0.94rem" track="0.12em">{tr(<>Calculus with Parametric Curves</>, <>Calcolo con le curve parametriche</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          How do you find the slope of a parametric curve?
        </>, <>Come trovi la pendenza di una curva parametrica?</>)}</div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          Erasing t got the shape back and threw the journey away. Keep t instead and you can
          still ask the question every curve gets asked: how steep is it right here.
        </>, <>Cancellare t ha restituito la forma e ha buttato via il viaggio. Tieni invece t e puoi comunque fare la domanda che si fa a ogni curva: quanto è ripida proprio qui?</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.85}}>{tr(<>
          With y = f(x) you differentiate and you are done. Here there is no f: x and y
          only ever talk to <b style={{color:TXT("#c04000", dark)}}>t</b>, never to each other. So the
          slope has to be rebuilt out of the two things you <em>can</em> differentiate.
        </>, <>Con y = f(x) derivi e hai finito. Qui non c'è nessuna f: x e y parlano solo con <b style={{color:TXT("#c04000", dark)}}>t</b>, mai tra loro. Quindi la pendenza va ricostruita con le due cose che <em>puoi</em> derivare.</>)}</div>
      </div>
    </motion.div>

    {/* THIRTY SECONDS ON THE DERIVATIVE. This slide differentiates on every
        line, and "you differentiate and you are done" was addressed to a
        reader the slide had never shown what the word does. The chapter does
        not need the rules, only what the symbol measures, and that is one
        card.

        ON THE DIRECTION: chapter numbers are not the reading order.
        CHAPTER_ORDER in skillChapters.js runs discipline by discipline, so
        Derivatives (Analysis) is five chapters BEHIND this one (Geometry) for
        a reader in order, and this card is a recall rather than a loan. It
        earns its place twice over: as a recall for them, and as the whole of
        what is needed for somebody who opened this chapter directly, which
        the home page lets anybody do. It says neither, because what the
        symbol measures is the mathematics and where it was met is not. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1,duration:0.4}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"1rem",
        background:dark?"rgba(192,64,0,0.09)":"rgba(192,64,0,0.06)",
        border:"2px dashed rgba(192,64,0,0.38)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#c04000", dark),
        marginBottom:"0.5rem"}}>{tr(<>
        Thirty seconds on the derivative
      </>, <>Trenta secondi sulla derivata</>)}</div>
      {/* Two of the six sentences here were about the course and not about
          the mathematics: that nothing more is used on this slide, and that
          the rules come later. Neither taught anything, and the block is
          headed "thirty seconds" so its own length was the promise it was
          breaking. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        {tr(<><b>dx/dt</b> reads <strong>how fast x is changing per unit of t</strong>, at the one
        value of t you are standing on. Nudge t by a hair and x moves by dx/dt times that
        hair. With x = 3cos t that gives dx/dt = −3 sin t: the derivative of a sine is a
        cosine, and of a cosine minus a sine.
      </>, <><b>dx/dt</b> si legge <strong>quanto velocemente cambia x per unità di t</strong>, al valore di t su cui ti trovi. Sposta t di un capello e x si muove di dx/dt volte quel capello. Con x = 3cos t questo dà dx/dt = −3 sin t: la derivata di un seno è un coseno, e quella di un coseno è meno un seno.</>)}</div>
    </motion.div>

    {/* The chain-rule formula is the hero here, and the live slope sits
        inside it in the same orange as the tangent line in the graph below,
        so the number and the line the reader watches rotate are visibly the
        same thing. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        <span style={{color:TXT("#ff7030", dark)}}>dy/dx</span> = dy/dt ÷ dx/dt
      </div>
      {showSlope&&(
        <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.5rem",marginTop:"0.4rem",
          padding:"0.3rem 0.95rem",borderRadius:12,
          background:dark?"rgba(255,112,48,0.16)":"rgba(255,112,48,0.1)",
          border:"1.5px solid #ff7030"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>right now</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:TXT("#ff7030", dark)}}>
            {slope===null?"∞":neg(slope.toFixed(2))}
          </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>adesso</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:TXT("#ff7030", dark)}}>{slope===null?"∞":neg(slope.toFixed(2).replace(".", ","))}</span></>)}
        </div>
      )}
    </motion.div>


    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    {/* ── Derivation card ── */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:"2px solid rgba(192,64,0,0.4)"}}>

      {/* Build the slope formula: tap each step. Revealed rows keep tracking
          the live t below. */}
      <div className="kaus-cardx" style={{background:dark?"rgba(192,64,0,0.11)":"rgba(192,64,0,0.11)",
        padding:"0.85rem 1.1rem",borderBottom:"1px solid rgba(192,64,0,0.15)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:TXT("#c04000", dark),fontWeight:700,textTransform:"uppercase",
          letterSpacing:"0.1em",marginBottom:"0.6rem"}}>{tr(<>
          Build dy/dx yourself, in order
        </>, <>Costruisci tu dy/dx, in ordine</>)}</div>
        <OpRow dark={dark} col={pal.warm} label={tr("differentiate x", "deriva x")} before={tr("x = 3cos(t)", "x = 3cos(t)")}
          after={tr(`dx/dt = −3sin(t) = ${neg(dxdt.toFixed(2))}`, `dx/dt = −3sin(t) = ${neg(dxdt.toFixed(2).replace(".", ","))}`)} done={showDx} enabled={!showDx} onClick={revDx}/>
        <OpRow dark={dark} col="#7050d0" label={tr("differentiate y", "deriva y")} before={tr("y = 2sin(t)", "y = 2sin(t)")}
          after={tr(`dy/dt = 2cos(t) = ${neg(dydt.toFixed(2))}`, `dy/dt = 2cos(t) = ${neg(dydt.toFixed(2).replace(".", ","))}`)} done={showDy} enabled={!showDy} onClick={revDy}/>
        {/* The un-done text tracks the unlocked state: once both derivatives
            are revealed and the button reads "Do it", the row shows the
            division waiting to be performed rather than still saying
            locked. */}
        <OpRow dark={dark} col="#c04000" label={tr("divide", "dividi")}
          before={showDx&&showDy?"dy/dt ÷ dx/dt = ?":tr("locked: differentiate both first", "bloccato: prima derivale entrambe")}
          after={`dy/dx = dy/dt ÷ dx/dt = ${slope===null?tr("undefined (vertical tangent)", "non definita (tangente verticale)"):neg(slope.toFixed(2))}`}
          done={showSlope} enabled={showDx&&showDy&&!showSlope} onClick={revSlope}
          doneNote={tr("The orange tangent line below rotates as t changes, and its slope is exactly this number, live.", "La tangente arancione qui sotto ruota mentre t cambia, e la sua pendenza è esattamente questo numero, dal vivo.")}/>
      </div>

      {/* ── Animated graph ── */}
      <div style={{background:dark?"#0e0804":"#fef8f4"}}>

        {/* Main ellipse SVG, full width */}
        {/* The claim of the slide is that the green arrow lies ON the
            orange line, so the description says the two share a direction
            rather than naming them one after the other, and it names the
            vertical case by what goes wrong there instead of printing an
            "undefined" a reader has no picture for. */}
        <svg ref={figRef} role="img" aria-label={tr(`An ellipse three units wide and two units tall, with a point riding round it. At t equals ${t.toFixed(2)} the point stands at x equals ${say(x)} and y equals ${say(y)}. An orange tangent line lies across the curve through it and a green arrow starts at the point and lies along that same line, pointing the way the point is travelling, ${slope===null?"straight up the frame: this is one of the two moments in a lap where dy by dx has no value and the motion carries on regardless":Math.abs(slope)>20?"up a slope so steep it is nearly vertical":`at a slope of ${say(slope)}`}. Speed along the curve, the length of that arrow, is ${say(speed)}.`, `Un'ellisse larga tre unità e alta due, con un punto che ci gira sopra. Con t uguale a ${t.toFixed(2).replace(".", ",")} il punto sta in x uguale a ${say(x)} e y uguale a ${say(y)}. Una tangente arancione attraversa la curva passando per lui e una freccia verde parte dal punto e sta lungo quella stessa retta, puntando nel verso in cui viaggia il punto, ${slope===null?"dritta verso l'alto: è uno dei due momenti in un giro in cui dy su dx non ha valore e il moto continua comunque":Math.abs(slope)>20?"su per una pendenza così ripida da essere quasi verticale":`con una pendenza di ${say(slope)}`}. La velocità lungo la curva, cioè la lunghezza di quella freccia, è ${say(speed)}.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Faint grid */}
          {[-2,-1,1,2].map(v=>[
            <line key={`gv${v}`} x1={px2(v)} y1={8} x2={px2(v)} y2={H-8}
              stroke="rgba(192,64,0,0.11)" strokeWidth={1}/>,
            <line key={`gh${v}`} x1={12} y1={py2(v)} x2={W-12} y2={py2(v)}
              stroke="rgba(192,64,0,0.11)" strokeWidth={1}/>,
          ])}
          {/* Axes */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sx} sy={sy} dark={dark} part="lines"/>

          {/* Ellipse */}
          <polyline points={ellipsePts} fill="none"
            stroke="#c04000" strokeWidth={2.5} opacity={0.38}/>

          {/* Tangent line */}
          {/* The tangent is always drawn. Gating it on slope!==null makes the
              line VANISH at exactly the two moments the card above tells the
              reader to watch for, where the orange line stands straight up.
              The tangent is perfectly well defined there; it is only dy/dx
              that is not, and the pixel-space direction below handles dx/dt =
              0 with no special case. */}
          <line x1={tx1} y1={ty1} x2={tx2} y2={ty2}
            stroke="#ff7030" strokeWidth={2.5} strokeLinecap="round" opacity={0.92}/>

          {/* Velocity vector */}
          <defs>
            {/* An SVG def id is document-global, so a hard-coded "vArr" would
                make both velocity arrows resolve to whichever marker was
                defined last the moment two of this slide are alive at once,
                in a second module instance or a side-by-side layout. useId
                gives each instance its own. */}
            <marker id={vArrId} markerWidth="7" markerHeight="7"
              refX="5" refY="3.5" orient="auto">
              <path d="M0,0 L0,7 L7,3.5 z" fill="#40b870"/>
            </marker>
          </defs>
          <line x1={px2(x)} y1={py2(y)} x2={vx2} y2={vy2}
            stroke="#40b870" strokeWidth={2.5} markerEnd={`url(#${vArrId})`} opacity={0.88}/>

          {/* Moving point */}
          <circle cx={px2(x)} cy={py2(y)} r={11} fill="#c04000" opacity={0.1}/>
          <circle cx={px2(x)} cy={py2(y)} r={7} fill="#c04000"
            stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={2.5}/>

          {/* t caption, parked top-left. A plate behind it, the same one the
              legend sits on, means the caption never has to compete with the
              grid line or the axis numbers for a reader's eye, and a fixed
              position means it never arrives on top of one. */}
          <rect x={8} y={6} width={70} height={22} rx={6}
            fill={dark?"rgba(0,0,0,0.3)":"rgba(255,255,255,0.7)"}/>
          <text x={16} y={21}
            fontSize={figPx(12.7, figK, 14)} fontFamily="DM Mono" fill={TXT("#c04000", dark)}
            fontWeight={700}>
            t={t.toFixed(2)}
          </text>

          {/* Legend bottom-right.
              THE TWO ROWS WERE SET TEN UNITS APART WITH THIRTEEN-UNIT TYPE,
              so "tangent" and "velocity" overlapped by a third of their
              height: measured at 390px the two boxes shared 41 x 5 pixels.
              The rows are sixteen apart now and the plate behind them grew
              to match, which is the only way two lines of 13 can sit one
              above the other without touching. */}
          <rect x={W-108} y={H-42} width={100} height={36} rx={6}
            fill={dark?"rgba(0,0,0,0.3)":"rgba(255,255,255,0.7)"}/>
          <line x1={W-100} y1={H-29} x2={W-78} y2={H-29}
            stroke="#ff7030" strokeWidth={2.5} strokeLinecap="round"/>
          {/* A label that carries meaning sits at the 13px floor. */}
          <text x={W-74} y={H-25} fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono"
            fill={TXT("#ff7030", dark)} fontWeight={700}>{tr(<>tangent</>, <>tangente</>)}</text>
          <line x1={W-100} y1={H-13} x2={W-82} y2={H-13}
            stroke="#40b870" strokeWidth={2.5} strokeLinecap="round"/>
          <text x={W-78} y={H-9} fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono"
            fill={TXT("#40b870", dark)} fontWeight={700}>{tr(<>velocity</>, <>velocità</>)}</text>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          {/* Five of outline closes the gaps in a number that a 2.5px curve
              crosses. What crosses these two is a 7px solid disc and a green
              arrowhead, both of which park on the −3 at the left end of every
              lap, and against those the thinner outline left the glyphs
              unreadable. Seven carries them. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sx} sy={sy} dark={dark} bg={dark?"#0e0804":"#fef8f4"} part="labels" haloW={7}/>
        </svg>

        {/* Three indicators below the graph, as horizontal bars. Three fixed
            columns give each about 110px on a phone, and a label beside a
            four-character number does not fit in that: the label and the
            value ran into each other and the third panel was cut off by the
            card. auto-fit folds the strip to one column when it has to. */}
        <style>{`
          .pm-gauges { display:grid; grid-template-columns:repeat(3,1fr); gap:0;
                       border-top:1px solid rgba(192,64,0,0.12); }
          .pm-gauges > * { min-width:0; }
          @media (max-width:620px) { .pm-gauges { grid-template-columns:1fr; } }
        `}</style>
        <div className="pm-gauges">
          {/* The three sub-labels are the three symbolic answers the builder
              above exists to have the reader produce, and printed from the
              start they handed over every one of them before anything was
              tapped. Each now waits for its own step. The numbers do not
              wait: they are the figure's live instrument, and reading a value
              off a moving point is a different thing from being told what it
              differentiates to. */}
          {[
            {col:pal.warm,   label:"dx/dt", formula:"−3sin(t)", shown:showDx,
             val:dxdt, max:3,
             meaning:Math.abs(dxdt)<0.15?tr("x stops", "x si ferma"):dxdt>0?tr("x→ right", "x→ destra"):tr("x← left", "x← sinistra")},
            {col:"#7050d0",  label:"dy/dt", formula:"2cos(t)", shown:showDy,
             val:dydt, max:2,
             meaning:Math.abs(dydt)<0.15?tr("y stops", "y si ferma"):dydt>0?tr("y↑ up", "y↑ su"):tr("y↓ down", "y↓ giù")},
            // This card is the tangent line's number, so it wears the tangent
            // line's colour, #ff7030, not the card frame's.
            {col:"#ff7030",  label:tr("slope", "pendenza"), formula:"dy/dx", shown:showSlope,
             val:slope??0, max:4, isSlope:true,
             meaning:slope===null?tr("vertical", "verticale"):Math.abs(slope??0)<0.15?tr("≈ flat", "≈ piatta"):
               (slope??0)>0?tr("rising", "in salita"):tr("falling", "in discesa")},
          ].map(({col,label,formula,val,max,meaning,isSlope,shown},i)=>{
            const frac=Math.min(1,Math.abs(val)/max)
            const pct=frac*100
            return<div key={label} style={{
              padding:"0.6rem 0.75rem",
              borderTop:i>0?`1px solid rgba(192,64,0,0.1)`:"none",
              background:dark?`${col}09`:`${col}06`}}>
              {/* Label + value */}
              <div style={{display:"flex",justifyContent:"space-between",
                alignItems:"baseline",gap:"0.5rem",marginBottom:"0.3rem"}}>
                {/* This strip is the slide's live instrument panel, so its
                    labels and captions sit at the readable floor too, not
                    only the number. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:TXT(col, dark),fontWeight:700}}>{label}</div>
                <motion.div key={(isSlope?slope??0:val).toFixed(1)}
                  initial={{scale:1.2}} animate={{scale:1}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    color:TXT(col, dark),fontWeight:800}}>
                  {slope===null&&isSlope?"∞":neg((isSlope?slope??0:val).toFixed(2))}
                </motion.div>
              </div>
              {/* Bar */}
              <div style={{height:6,borderRadius:2,marginBottom:"0.28rem",
                background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",
                overflow:"hidden",position:"relative"}}>
                {/* Zero marker */}
                <div style={{position:"absolute",left:"50%",top:0,
                  width:1.5,height:"100%",background:dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.15)"}}/>
                {/* Value fill */}
                <div style={{
                  position:"absolute",
                  left:val>=0?"50%":`${50-pct*0.5}%`,
                  width:`${pct*0.5}%`,
                  height:"100%",
                  background:col,
                  borderRadius:2,
                  opacity:0.8,
                  transition:"all 0.04s linear"}}/>
              </div>
              {/* Formula + meaning */}
              <div style={{display:"flex",justifyContent:"space-between"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:TXT(col, dark)}}>{shown?formula:""}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:TXT(col, dark),fontWeight:700}}>{meaning}</div>
              </div>
            </div>
          })}
        </div>
      </div>
      {/* Controls */}
      <div style={{padding:"0.55rem 1.1rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:"1px solid rgba(192,64,0,0.1)"}}>
        <div style={{display:"flex",gap:"0.65rem",alignItems:"center",marginBottom:"0.45rem"}}>
          <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{minHeight:44,padding:"0.38rem 0.9rem",borderRadius:6,border:"none",
              cursor:"pointer",background:"#c04000",color:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,flexShrink:0}}>
            {/* A bare glyph is not a label, so the button says what it
                does. */}
            {playing?tr("⏸ pause", "⏸ pausa"):tr("▶ play", "▶ avvia")}
          </motion.button>
          {/* The speed is a READING, not a control, and bordered like a
              button in the transport row it read as a playback-speed
              setting. It wears the green arrow's colour, carries the words
              that say what it measures, and sits unboxed beside the warning
              rather than inside a pill. */}
          <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
            <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.4rem"}}>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT("#40b870", dark)}}>green arrow length</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:TXT("#40b870", dark)}}>
                {speed.toFixed(2)}
              </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT("#40b870", dark)}}>lunghezza della freccia verde</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:TXT("#40b870", dark)}}>{speed.toFixed(2).replace(".", ",")}</span></>)}
            </div>
            {slope===null&&<span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:TXT("#ff7030", dark),fontWeight:700}}>{tr(<>dx/dt = 0: vertical tangent here.</>, <>dx/dt = 0: qui la tangente è verticale.</>)}</span>}
          </div>
        </div>
        <TScrub dark={dark} value={t} min={0} max={Math.PI*2} step={0.01} accent="#c04000" pulse
          ariaLabel={tr("the parameter t", "il parametro t")} valueText={`t = ${t.toFixed(2)}`}
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={"#c04000"}>{tr(<>Drag t</>, <>Trascina t</>)}</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT("#c04000", dark),
            background:dark?"rgba(192,64,0,0.18)":"rgba(192,64,0,0.1)",padding:"0.2rem 0.7rem",borderRadius:6}}>t = {t.toFixed(2)}</span>
        </div>
        {/* Two things are proved here at once: the tangent line is the ratio
            of the two bars, and the green speed number is not constant. The
            second is what the Bezier question on the applications slide
            depends on. */}
      </div>
    </div>

      </>},
      {cue:tr("The three formulas this buys you", "Le tre formule che ne ricavi"), node:<>
    {/* ── Three formulas ── */}
    {/* Three rows that look identical give the eye nothing to grab, so each
        formula sits at its own weight in the colour of the thing it measures
        in the graph above, with a short "what it buys you" line under the
        meaning rather than one undifferentiated run. */}
    {/* Three formulas presented as three formulas is a case list: the reader
        has to hold all three before any of them means anything. They all
        come out of the same two numbers, dx/dt and dy/dt, and saying so
        first turns the list into three consequences of one fact. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        marginBottom:"0.55rem"}}>{tr(<>Direction, speed, distance</>, <>Direzione, velocità, distanza</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
        All three of these are built out of the same two numbers,{" "}
        <b style={{color:TXT("#ff7030", dark)}}>dx/dt</b> and <b style={{color:TXT("#40b870", dark)}}>dy/dt</b>. Get
        those and the rest is arithmetic: divide them for direction, Pythagoras them for speed,
        integrate the speed for distance. One pair of derivatives, three answers.
      </>, <>Tutte e tre sono costruite con gli stessi due numeri, <b style={{color:TXT("#ff7030", dark)}}>dx/dt</b> e <b style={{color:TXT("#40b870", dark)}}>dy/dt</b>. Prendi quelli e il resto è aritmetica: dividili per la direzione, applica Pitagora per la velocità, integra la velocità per la distanza. Una coppia di derivate, tre risposte.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {col:"#ff7030",sym:"dy/dx = (dy/dt) / (dx/dt)",what:tr("which way it is pointing", "verso dove punta"),
           desc:<>{tr(<>The slope of the curve at any t, and the only one of the three that is
             <b style={{color:TXT("#ff7030", dark)}}> blind to the speed</b>. Drive the same ellipse
             twice as fast and this number does not move.</>, <>La pendenza della curva in ogni t, e l'unica delle tre che è<b style={{color:TXT("#ff7030", dark)}}> cieca alla velocità</b>. Percorri la stessa ellisse al doppio della velocità e questo numero non si muove.</>)}</>},
          {col:"#40b870",sym:tr("speed = √( (dx/dt)² + (dy/dt)² )", "velocità = √( (dx/dt)² + (dy/dt)² )"),what:tr("how fast it is going", "quanto va veloce"),
           desc:<>{tr(<>Pythagoras on the two components of the velocity: the length of the green arrow,
             and the green number. It is <b style={{color:TXT("#40b870", dark)}}>constant only by accident</b>,
             and on this ellipse it plainly is not.</>, <>Pitagora sulle due componenti della velocità: la lunghezza della freccia verde, e il numero verde. È <b style={{color:TXT("#40b870", dark)}}>costante solo per caso</b>, e su questa ellisse chiaramente non lo è.</>)}</>},
          /* THE ∫ ARRIVES FIVE CHAPTERS EARLY AND NOTHING HANDED IT OVER.
             This chapter already pays for dx/dt with "thirty seconds on the
             derivative", for exactly the reason Limits pays for f′ before
             using L'Hôpital: a reader may be shown a tool from later only
             if the slide gives it to them. The integral sign was being used
             three times in this card with nothing said, and a reader at
             chapter 17 has never met one. Two lines, and they only use what
             the row above already gave: a speed and a stretch of time. */
          {col:"#c080f0",sym:tr("arc length = ∫ speed dt", "lunghezza d'arco = ∫ velocità dt"),what:tr("how far it has actually gone", "quanta strada ha fatto davvero"),
           desc:<>{tr(<>At a speed that never changes, distance is speed times time, and that is the
             whole of it. A speed that keeps changing is the same sum done honestly: cut the trip
             into slivers of time short enough that the speed holds still inside one, multiply
             each sliver by the speed there, and add them all up.{" "}
             <b style={{color:TXT("#c080f0", dark)}}>That running-up of speed times time is what
             the sign ∫ is asking for</b>, and Integrals is the chapter that does it properly.
             Speed is √((dx/dt)² + (dy/dt)²) from the row above, so arc length is
             <b style={{color:TXT("#c080f0", dark)}}> ∫ √((dx/dt)² + (dy/dt)²) dt</b>. The integral
             is no easier to evaluate than the y = f(x) one. What parametric form buys is that it
             <b style={{color:TXT("#c080f0", dark)}}> exists at all</b> for a curve that loops,
             crosses itself or stands vertical, where y = f(x) has nothing to integrate.</>, <>A una velocità che non cambia mai, la distanza è velocità per tempo, e non c'è altro. Una velocità che continua a cambiare è la stessa somma fatta con cura: taglia il viaggio in fettine di tempo abbastanza corte che la velocità stia ferma dentro ciascuna, moltiplica ogni fettina per la velocità lì, e somma tutto. <b style={{color:TXT("#c080f0", dark)}}>Quel sommare velocità per tempo è quello che chiede il segno ∫</b>, e Integrali è il capitolo che lo fa come si deve. La velocità è √((dx/dt)² + (dy/dt)²) dalla riga sopra, quindi la lunghezza d'arco è<b style={{color:TXT("#c080f0", dark)}}> ∫ √((dx/dt)² + (dy/dt)²) dt</b>. L'integrale non è più facile da calcolare di quello con y = f(x). Quello che ci si guadagna con la forma parametrica è che<b style={{color:TXT("#c080f0", dark)}}> esista proprio</b> per una curva che fa un anello, si incrocia o sta in verticale, dove y = f(x) non ha niente da integrare.</>)}</>},
        ].map(({col,sym,what,desc})=>(
          <div key={sym} style={{borderRadius:12,padding:"0.75rem 0.95rem",
            borderTop: `1.5px solid ${col}44`, borderRight: `1.5px solid ${col}44`, borderBottom: `1.5px solid ${col}44`,borderLeft:`5px solid ${col}`,
            background:dark?`${col}0c`:`${col}07`}}>
            <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.5rem 0.8rem",
              marginBottom:"0.3rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:800}}>{sym}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                color:pal.ink2,fontStyle:"italic"}}>{what}</div>
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>{desc}</div>
          </div>
        ))}
      </div>
    </div>

    {/* This question needs the fact that a parameter does not measure
        distance along the curve, so it is taught here, on the slide that owns
        the live speed readout, where the green number visibly rises and falls
        while t ticks evenly. The Bezier question on the applications slide
        leans on it. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #40b870",
      boxShadow:dark?"0 8px 30px rgba(64,184,112,0.18)":"0 6px 22px rgba(64,184,112,0.14)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(64,184,112,0.14)":"rgba(64,184,112,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#40b870", dark),marginBottom:"0.4rem"}}>{tr(<>
          What t is not
        </>, <>Che cosa non è t</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Halfway through t is not halfway along the curve.
        </>, <>A metà di t non vuol dire a metà della curva.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
          Distance is speed × time, and the speed{" "}
          <b style={{color:TXT("#40b870", dark)}}>rose and fell</b> while t ticked evenly. So one
          tick near the flat ends buys a lot of curve, one tick near the top buys very little.
        </>, <>La distanza è velocità per tempo, e la velocità <b style={{color:TXT("#40b870", dark)}}>è salita e scesa</b> mentre t scattava in modo regolare. Quindi uno scatto vicino agli estremi piatti copre tanta curva, uno vicino alla cima ne copre pochissima.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem"}}>
          {[
            {col:"#c04000",h:"t measures",b:tr("progress through the equations. It is whatever variable you chose to write the curve with.", "il progresso nelle equazioni. È la variabile che hai scelto per scrivere la curva, qualunque sia.")},
            {col:"#40b870",h:tr("arc length measures", "la lunghezza d'arco misura"),b:tr("progress along the curve itself. The only parametrisation where the two agree is the one with speed exactly 1.", "il progresso lungo la curva stessa. L'unica parametrizzazione in cui i due coincidono è quella con velocità esattamente 1.")},
          ].map(({col,h,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.7rem",paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Rewriting a curve so that its parameter finally does measure distance is called
          <b style={{color:TXT("#40b870", dark)}}> arc-length reparametrisation</b>, and animators reach for
          it whenever an object following a path must not appear to speed up and slow down on its own.
        </>, <>Riscrivere una curva in modo che il suo parametro misuri finalmente la distanza si chiama<b style={{color:TXT("#40b870", dark)}}> riparametrizzazione per lunghezza d'arco</b>, e gli animatori la usano ogni volta che un oggetto che segue un percorso non deve sembrare accelerare e rallentare da solo.</>)}</div>
      </div>
    </div>

    {/* The formula card says dy/dx is undefined wherever dx/dt = 0 and leaves
        the reader to find where that is on the ellipse in front of them. The
        scrubber above settles any dispute, so the question is checkable on
        the slide that asked it. */}
    <MCQ dark={dark}
      topic={tr("Where the tangent stands up", "Dove la tangente si mette in piedi")}
      accent={"#c04000"}
      flavour="prove"
      coachTip={tr("Vertical means dx/dt = 0 with dy/dt still alive. If both die at once the point has stopped and there is no tangent to speak of.", "Verticale vuol dire dx/dt = 0 con dy/dt ancora vivo. Se si annullano entrambi insieme il punto si è fermato e non c'è nessuna tangente di cui parlare.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:TXT("#c04000", dark),lineHeight:1.2,marginBottom:"0.5rem"}}>{tr(<>x = 3cos(t)&nbsp;&nbsp;&nbsp;y = 2sin(t)</>, <>x = 3cos(t)   y = 2sin(t)</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          At which t does the tangent stand <b style={{color:TXT("#c04000", dark)}}>vertical</b>?
        </>, <>Per quale t la tangente sta <b style={{color:TXT("#c04000", dark)}}>verticale</b>?</>)}</div>
      </>}
      options={[
        tr("t = 0 and t = π, at the far right and the far left of the ellipse", "t = 0 e t = π, all'estrema destra e all'estrema sinistra dell'ellisse"),
        tr("t = π/2 and t = 3π/2, at the top and the bottom", "t = π/2 e t = 3π/2, in cima e in fondo"),
        tr("Nowhere: dy/dx is a ratio, and a ratio cannot be vertical", "Da nessuna parte: dy/dx è un rapporto, e un rapporto non può essere verticale"),
        tr("Wherever the speed is at its largest", "Dove la velocità è massima"),
      ]}
      wrongNotes={[
        null,
        tr("Those are the two places dy/dt dies, and a rise of zero makes the tangent FLAT. Vertical is the other one: the run dies instead.", "Quelli sono i due punti in cui dy/dt si annulla, e una salita di zero rende la tangente PIATTA. Verticale è l'altro caso: si annulla invece l'avanzamento."),
        tr("A ratio with zero underneath is exactly how vertical shows up. dx/dt reaching zero is the formula running out of denominator, not the curve refusing to stand up.", "Un rapporto con zero sotto è proprio il modo in cui si presenta il verticale. dx/dt che arriva a zero è la formula che resta senza denominatore, non la curva che si rifiuta di alzarsi."),
        tr("Speed says how fast the point is moving along the curve, and nothing at all about which way the curve is leaning.", "La velocità dice quanto velocemente si muove il punto lungo la curva, e niente su da che parte la curva pende."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent="#c04000" steps={[
          <>{tr(<>Vertical means the denominator goes while the numerator stays, so set <strong>dx/dt = −3sin(t) = 0</strong>.</>, <>Verticale vuol dire che il denominatore se ne va mentre il numeratore resta, quindi poni <strong>dx/dt = −3sin(t) = 0</strong>.</>)}</>,
          <>{tr(<>That is <strong>t = 0</strong> and <strong>t = π</strong>, the two ends of the wide axis, at (3, 0) and (−3, 0).</>, <>Cioè <strong>t = 0</strong> e <strong>t = π</strong>, i due estremi dell'asse largo, in (3, 0) e (−3, 0).</>)}</>,
          <>{tr(<>Check the numerator is alive there: <strong>dy/dt = 2cos(t) = ±2</strong>, so the point really is climbing or dropping, straight up the page.</>, <>Controlla che lì il numeratore sia vivo: <strong>dy/dt = 2cos(t) = ±2</strong>, quindi il punto sta davvero salendo o scendendo, dritto su per la pagina.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent="#c04000" label={tr("The other pair", "L'altra coppia")}>{tr(<>
          At t = π/2 and 3π/2 it is <strong>dy/dt</strong> that goes to zero instead, so the tangent lies
          flat rather than standing up. Same two derivatives, opposite roles.
        </>, <>Con t = π/2 e 3π/2 è invece <strong>dy/dt</strong> che va a zero, quindi la tangente sta piatta invece che in piedi. Stesse due derivate, ruoli opposti.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>A vertical tangent is not a special case of the formula, it is the formula running out of denominator. Ask which of dx/dt and dy/dt reaches zero first and you know which way the curve is standing before you draw anything.</>, <>Una tangente verticale non è un caso speciale della formula, è la formula che resta senza denominatore. Chiediti quale tra dx/dt e dy/dt arriva prima a zero e sai da che parte sta in piedi la curva prima di disegnare qualsiasi cosa.</>)}</>}
      hint={tr("Vertical means x has stopped changing for an instant while y has not. Which of the two derivatives has to be zero for that, and at which t on this ellipse does it happen?", "Verticale vuol dire che x ha smesso di cambiare per un istante mentre y no. Quale delle due derivate deve essere zero per questo, e per quale t su questa ellisse succede?")}
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>dy/dx = (2cos t)/(−3sin t).</b> One hard derivative became two easy ones and
        a division, and the clock cancelled itself. Speed and arc length come the same way:
        everything about the curve is built from dx/dt and dy/dt.
      </>, <><b style={{color:pal.sageT}}>dy/dx = (2cos t)/(−3sin t).</b> Una derivata difficile è diventata due facili e una divisione, e l'orologio si è semplificato da solo. Velocità e lunghezza d'arco arrivano allo stesso modo: tutto della curva è costruito con dx/dt e dy/dt.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("dy/dx=(dy/dt)/(dx/dt) · the dt cancels · dx/dt=0 → vertical · speed=|v| · t ≠ distance", "dy/dx=(dy/dt)/(dx/dt) · il dt si semplifica · dx/dt=0 → verticale · velocità=|v| · t ≠ distanza")}/>
      <Next dark={dark} onClick={next} label={tr("Why the division works →", "Perché la divisione funziona →")}/>
    </motion.div>}
      </>},
    ]}/>
  </>
}

// ── S5: Famous curves ─────────────────────────────────────────────────────────
function Par_S4B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Two clocks, one slope. Watch the tick cancel itself out.", "Due orologi, una pendenza. Guarda lo scatto semplificarsi da solo.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sage, dark),marginBottom:"0.3rem"}}>{tr(<>
      Why the division works
    </>, <>Perché la divisione funziona</>)}</div>
    {/* ── Why dividing two derivatives gives a slope at all, which naming the
        chain rule does not answer. Over one tick of the clock the point steps
        right by (dx/dt)·dt and up by (dy/dt)·dt. Slope is rise over run, so
        the tick length cancels itself out of the ratio, and what is left no
        longer mentions time. That is also exactly why the answer does not
        depend on how fast the curve is driven, which the reparametrisation
        cards on the previous slide set up. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #ff7030",
      boxShadow:dark?"0 8px 30px rgba(255,112,48,0.2)":"0 6px 22px rgba(255,112,48,0.15)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(255,112,48,0.14)":"rgba(255,112,48,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#ff7030", dark),marginBottom:"0.4rem"}}>{tr(<>
          Why dividing two derivatives gives a slope
        </>, <>Perché dividere due derivate dà una pendenza</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Let the clock tick once. The tick cancels itself out.
        </>, <>Lascia che l'orologio scatti una volta. Lo scatto si semplifica da solo.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{marginBottom:"0.8rem"}}>
          <TickTriangle dark={dark}/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",
          gap:"0.5rem",marginBottom:"0.8rem"}}>
          {[
            {col:pal.warm,  k:tr("in that tick, it moves right by", "in quello scatto, si sposta a destra di"), v:"(dx/dt) · dt"},
            {col:"#7050d0", k:tr("and it rises by", "e sale di"),                 v:"(dy/dt) · dt"},
          ].map(({col,k,v})=>(
            <div key={k} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{k}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:TXT(col, dark)}}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{textAlign:"center",marginBottom:"0.75rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginBottom:"0.3rem"}}>{tr(<>
            slope is rise over run, so
          </>, <>la pendenza è salita su avanzamento, quindi</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,letterSpacing:"-0.01em"}}>
            <span style={{color:TXT("#ff7030", dark)}}>dy/dx</span> ={" "}
            <span style={{color:TXT("#7050d0", dark)}}>(dy/dt)</span>
            <span style={{color:quietText(dark),textDecoration:"line-through"}}>·dt</span>
            {" ÷ "}
            <span style={{color:pal.warmT}}>(dx/dt)</span>
            <span style={{color:quietText(dark),textDecoration:"line-through"}}>·dt</span>
          </div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
          Same tick on top and bottom, so it divides out and time never appears in the answer.{" "}
          <b style={{color:TXT("#ff7030", dark)}}>The slope belongs to the curve, not the journey.</b>{" "}
          Drive twice as fast: both derivatives double, the ratio does not budge.
        </>, <>Lo stesso scatto sopra e sotto, quindi si divide via e il tempo non compare mai nella risposta. <b style={{color:TXT("#ff7030", dark)}}>La pendenza appartiene alla curva, non al viaggio.</b> Vai al doppio della velocità: entrambe le derivate raddoppiano, il rapporto non si muove.</>)}</div>
        {/* THE CONTRADICTION THE READER HAS JUST BEEN HANDED. Derivatives,
            five chapters back in the reading order, says in a highlighted
            line that dy/dx is not a fraction and that the two d's do not
            cancel. The line directly above this one has two dt's struck
            through. A reader who remembered the earlier promise is now
            holding the most famous apparent contradiction in all of
            calculus, and saying nothing tells them that one of the two
            slides was lying to them. Neither was: what is proved is the
            chain rule, and the cancelling is a picture of it. This is the
            single best place in the project to say so, because the reader
            arrives at it with the suspicion already formed.
            _TEACHING_STANDARD rule 13. */}
        <div style={{borderRadius:12,padding:"0.8rem 0.95rem",marginBottom:"0.6rem",
          border:`1.5px dashed ${TXT("#7050d0", dark)}77`,
          background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.045)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#7050d0", dark),
            marginBottom:"0.35rem"}}>{tr(<>
            If that cancelling looked illegal
          </>, <>Se quella semplificazione ti è sembrata illegale</>)}</div>
          {[
            {k:null,
             /* The quote from Derivatives ran to three clauses, two of
                which the reader does not need in order to feel the
                contradiction. One does. */
             body:<>{tr(<>It should have. Derivatives was explicit that{" "}
               <b style={{color:TXT("#7050d0", dark)}}>dy/dx is not a fraction and the d’s do
               not cancel</b>, and here is a line with two{" "}
               <span style={{fontFamily:"'DM Mono',monospace"}}>dt</span>s struck out of
               it.</>, <>Avrebbe dovuto. Derivate diceva chiaramente che <b style={{color:TXT("#7050d0", dark)}}>dy/dx non è una frazione e le d non si semplificano</b>, ed ecco una riga con due <span style={{fontFamily:"'DM Mono',monospace"}}>dt</span> cancellati.</>)}</>},
            {k:tr("what was actually proved", "che cosa è stato davvero dimostrato"),
             body:<>{tr(<>No cancelling appears anywhere in it. It is the chain rule:{" "}
               <b style={{fontFamily:"'DM Mono',monospace"}}>dy/dt = (dy/dx)·(dx/dt)</b>.
               Divide both sides by dx/dt and dy/dx falls out on its own. The theorem does
               the work, and the crossing-out is a picture of the theorem, not a calculation
               on the letters.</>, <>Lì dentro non compare nessuna semplificazione. È la regola della catena: <b style={{fontFamily:"'DM Mono',monospace"}}>dy/dt = (dy/dx)·(dx/dt)</b>. Dividi entrambi i lati per dx/dt e dy/dx viene fuori da solo. Il lavoro lo fa il teorema, e la cancellatura è un'immagine del teorema, non un calcolo sulle lettere.</>)}</>},
            {k:tr("so which is it", "quindi com'è"),
             body:<>{tr(<><b style={{color:TXT("#7050d0", dark)}}>The cancelling is not a licence,
               it is a promise that happens to be kept.</b> Leibniz shaped the notation so
               that the move which looks forbidden lands on the answer the theorem gives
               anyway, which is exactly why three centuries of people have gone on doing it
               without asking.
               </>, <><b style={{color:TXT("#7050d0", dark)}}>La semplificazione non è un permesso, è una promessa che per fortuna viene mantenuta.</b> Leibniz ha dato alla notazione una forma tale che la mossa che sembra vietata arrivi comunque alla risposta del teorema, ed è esattamente per questo che per tre secoli la gente ha continuato a farla senza chiedersi niente.</>)}{/* Seventeen lines in one block. The second half is the
                   instruction, not the history, so it stands on its own. */}
               <div style={{marginTop:"0.6rem"}}>{tr(<>Read it as a reminder of a result you
               already own, and it will never mislead you. Read it as arithmetic on the
               d’s, and sooner or later it will.</>, <>Leggila come il promemoria di un risultato che hai già, e non ti ingannerà mai. Leggila come aritmetica sulle d, e prima o poi lo farà.</>)}</div></>},
          ].map(({k,body},i)=>(
            <div key={k||"lead"} style={{marginTop:i?"0.7rem":0}}>
              {k&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT("#7050d0", dark),
                marginBottom:"0.2rem"}}>{k}</div>}
              <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.75}}>{body}</div>
            </div>
          ))}
        </div>
        {/* THREE CASES, SO THREE ROWS. They were one 98-word block, and the
            one that matters, both derivatives vanishing at once, was the
            third thing inside the last sentence. */}
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.2rem",color:pal.ink2,lineHeight:1.7}}>{tr(<>
          It also shows when the formula breaks.
        </>, <>Mostra anche quando la formula si rompe.</>)}</div>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>{tr(<><b style={{color:TXT("#7050d0", dark)}}>dy/dt = 0</b> alone is harmless: no rise, flat curve.</>, <><b style={{color:TXT("#7050d0", dark)}}>dy/dt = 0</b> da solo è innocuo: nessuna salita, curva piatta.</>)}</>,
          <>{tr(<><b style={{color:pal.warmT}}>dx/dt = 0</b> kills the run, so there is no ratio left. On screen, the orange line stands straight up.</>, <><b style={{color:pal.warmT}}>dx/dt = 0</b> uccide l'avanzamento, quindi non resta nessun rapporto. Sullo schermo, la linea arancione sta dritta in piedi.</>)}</>,
          <>{tr(<><b style={{color:pal.warmT}}>Both at once</b>: the point has stopped moving, 0/0 says nothing, and the curve can do something a tangent cannot describe.</>, <><b style={{color:pal.warmT}}>Entrambi insieme</b>: il punto ha smesso di muoversi, 0/0 non dice niente, e la curva può fare qualcosa che una tangente non sa descrivere.</>)}</>,
        ]}/>
      </div>
    </div>
    <Next dark={dark} onClick={next} label={tr("Three curves worth knowing →", "Tre curve che vale la pena conoscere →")}/>
  </>
}

function Par_S5({next,dark}){
  // At 320 this frame lands on a card narrow enough that the labels fell
  // under the 11.5px floor. figPx asks for a size on screen, so every wider
  // reading is held exactly where it was and only the narrow phone grows.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[curve,setCurve]=useState("lissajous")
  // One frame, one curve, so the three stay exclusive. The row records which
  // of the three have been opened, because the heading promises three curves
  // worth knowing by name and shows one at a time.
  const[seenCurve,setSeenCurve]=useState(()=>new Set(["lissajous"]))
  const[t,setT]=useState(0)
  const[playing,setPlaying]=useState(true)
  const[ans,setAns]=useState(null)
  const ok=ans
  const tickRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  useEffect(()=>{
    if(!playing)return
    tickRef.current=setInterval(()=>setT(v=>(v+0.015)%(Math.PI*6)),30)
    return()=>clearInterval(tickRef.current)
  },[playing])

  const W=280,H=210,ox=140,oy=108

  const curves={
    lissajous:{
      col:pal.warm,label:tr("Lissajous", "Lissajous"),
      period:Math.PI*2,periodLabel:"2π",sc:80,
      x:t=>Math.sin(3*t), y:t=>Math.sin(2*t+Math.PI/4),
      eq:tr("x=sin(3t)   y=sin(2t+π/4)", "x=sin(3t)   y=sin(2t+π/4)"),
      named:tr("Jules Antoine Lissajous, 1857", "Jules Antoine Lissajous, 1857"),
      // What the drawing actually looks like, in words. Every other field
      // here says where the curve came from or what it is used for; none of
      // them says what is on the screen, which is the one thing a reader
      // who cannot see it has no way to get.
      picture:tr("A closed ribbon woven through itself inside a square two units across, swinging three times from side to side in the time it swings twice up and down", "Un nastro chiuso intrecciato su se stesso dentro un quadrato largo due unità, che oscilla tre volte da un lato all'altro nel tempo in cui oscilla due volte su e giù"),
      key:tr("The ratio of the two frequencies, here 3:2, is what fixes the shape.", "Il rapporto tra le due frequenze, qui 3:2, è quello che fissa la forma."),
      story:tr("These figures appear on oscilloscopes when two sine waves are fed to the x and y axes. Engineers use them to compare signal frequencies.", "Queste figure compaiono sugli oscilloscopi quando due onde sinusoidali vengono mandate agli assi x e y. Gli ingegneri le usano per confrontare le frequenze dei segnali."),
      real:tr("Used in oscilloscopes, in signal analysis, and, under the name Lissajous orbit, for the looping paths spacecraft fly around the balance points between Earth and Sun.", "Usate negli oscilloscopi, nell'analisi dei segnali e, con il nome di orbita di Lissajous, per i percorsi ad anello che i veicoli spaziali fanno attorno ai punti di equilibrio tra la Terra e il Sole.")
    },
    rose:{
      col:pal.sage,label:tr("Rose curve", "Rodonea"),
      // The rose closes at π, not 2π: r = cos(3t) with an odd number of
      // petals finishes the whole flower by t = π and then retraces it. The
      // dot comes home to the start ring at t = π, so a chip naming 2π would
      // refuse to light at the one moment on this slide the learner is being
      // asked to trust, and π is also the honest number for the closure rule
      // taught two cards below.
      period:Math.PI,periodLabel:"π",sc:80,
      x:t=>Math.cos(3*t)*Math.cos(t), y:t=>Math.cos(3*t)*Math.sin(t),
      eq:tr("x=cos(3t)cos(t)   y=cos(3t)sin(t)", "x=cos(3t)cos(t)   y=cos(3t)sin(t)"),
      named:tr("Named rhodonea by Guido Grandi, 1723", "Chiamata rodonea da Guido Grandi, 1723"),
      picture:tr("A three-petalled flower centred on the origin, each petal reaching a full unit out and narrowing back to a point at the centre, drawn by a radius that swells and collapses while the angle turns steadily", "Un fiore a tre petali centrato nell'origine, ogni petalo che arriva a un'unità intera e si stringe di nuovo in un punto al centro, disegnato da un raggio che si gonfia e si richiude mentre l'angolo gira in modo costante"),
      key:tr("n petals when n is odd, 2n petals when n is even. Here n = 3, so three petals: wherever cos(3t) turns negative the petal is thrown out on the opposite side, and for odd n it lands exactly on one already drawn.", "n petali quando n è dispari, 2n petali quando n è pari. Qui n = 3, quindi tre petali: dovunque cos(3t) diventa negativo il petalo viene lanciato dalla parte opposta, e per n dispari cade esattamente su uno già disegnato."),
      story:tr("It is the polar curve r = cos(nθ) written out parametrically, which is why the pattern from the polar slide is already visible in it: a radius that rises and falls while the angle turns.", "È la curva polare r = cos(nθ) scritta in forma parametrica, ed è per questo che ci si vede già lo schema della slide sulle coordinate polari: un raggio che sale e scende mentre l'angolo gira."),
      real:tr("Appears in antenna radiation patterns, petal-shaped solar panels, and gear tooth profiles.", "Compare nei diagrammi di radiazione delle antenne, nei pannelli solari a petali e nei profili dei denti degli ingranaggi.")
    },
    hypotrochoid:{
      col:"#7050d0",label:tr("Spirograph", "Spirografo"),
      period:Math.PI*6,periodLabel:"6π",sc:15,
      x:t=>(7-3)*Math.cos(t)+2*Math.cos((7-3)/3*t),
      y:t=>(7-3)*Math.sin(t)-2*Math.sin((7-3)/3*t),
      eq:tr("x=(R−r)cos(t)+d·cos((R−r)/r·t)", "x=(R−r)cos(t)+d·cos((R−r)/r·t)"),
      named:tr("A hypotrochoid, and the whole of the Spirograph toy", "Un'ipotrocoide, e tutto il gioco dello Spirografo"),
      picture:tr("A seven-petalled star, its long narrow petals crossing one another, reaching six units out from the centre and coming back in to two, the path of a pen held in a small wheel rolling round the inside of a larger one", "Una stella a sette punte, con i petali lunghi e stretti che si incrociano, che arriva a sei unità dal centro e torna a due, il percorso di una penna tenuta in una rotellina che gira dentro una più grande"),
      key:tr("The path of one point on a small circle rolling inside a large one.", "Il percorso di un punto su una piccola circonferenza che rotola dentro una grande."),
      story:tr("R=7, r=3, d=2 here. Change any one of the three and the shape transforms completely, which is exactly what swapping the plastic wheels does.", "Qui R=7, r=3, d=2. Cambiane uno qualsiasi dei tre e la forma si trasforma del tutto, che è esattamente quello che fa cambiare le rotelline di plastica."),
      real:tr("Spirograph art, gear systems and pantograph mechanisms. Roll the small circle on the outside instead and the same family gives you Ptolemy’s epicycles.", "Arte con lo Spirografo, sistemi di ingranaggi e meccanismi a pantografo. Fai girare la circonferenza piccola all'esterno e la stessa famiglia ti dà gli epicicli di Tolomeo.")
    },
  }

  const cv=curves[curve]
  const px=v=>ox+v*cv.sc, py=v=>oy-v*cv.sc

  // Full curve
  const steps=600
  const pts=[]
  for(let i=0;i<=steps;i++){
    const tt=i/steps*cv.period
    const cx2=px(cv.x(tt)), cy2=py(cv.y(tt))
    if(cx2>4&&cx2<W-4&&cy2>4&&cy2<H-4) pts.push(`${cx2.toFixed(1)},${cy2.toFixed(1)}`)
  }

  // Trail
  const trail=[]
  for(let i=0;i<60;i++){
    const tt=(t-i*0.02+cv.period*4)%cv.period
    const cx2=px(cv.x(tt)), cy2=py(cv.y(tt))
    if(cx2>4&&cx2<W-4&&cy2>4&&cy2<H-4) trail.push({x:cx2,y:cy2,op:1-i/60})
  }
  const tMod=t%cv.period
  const cx=px(cv.x(tMod)), cy2=py(cv.y(tMod))
  // The whole slide, and its question, turn on the curve closing on itself
  // after a finite t. The start point is a marked ring, and the chip below
  // says when the dot is sitting back on it, so closing is something the
  // reader watches happen rather than something stated.
  const startPx=px(cv.x(0)), startPy=py(cv.y(0))
  const homeDist=Math.min(tMod,cv.period-tMod)
  const atStart=homeDist<0.09


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* The beat used to open "Three famous curves, and every one of them is
        two lines of sine and cosine", which is the first half of the headline
        word for word followed by the reveal the slide spends three blocks
        earning. It now sends the reader at the thing that fails, because the
        failure is what the page is for. */}
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("Try writing any of these three the ordinary way first. That it cannot be done is the whole reason for this slide.", "Prova prima a scrivere una di queste tre nel modo normale. Che non si possa fare è tutta la ragione di questa slide.")}]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">{tr(<>Famous Curves</>, <>Curve famose</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          Three famous curves, and no y = f(x) can hold any of them.
        </>, <>Tre curve famose, e nessuna y = f(x) può contenerne una.</>)}</div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          You can draw a parametric curve now, and find its slope anywhere along it. That is
          enough machinery to go sightseeing.
        </>, <>Ora sai disegnare una curva parametrica e trovarne la pendenza ovunque. Basta come attrezzatura per andare a fare un giro turistico.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
          Every one of them <b style={{color:TXT("#c03030", dark)}}>crosses itself</b>, and a function is
          not allowed to: one x, one y, no exceptions. So the ordinary way of writing a curve down
          is simply unavailable here. In parametric form each of the three is
          <b style={{color:pal.sageT}}> two short lines of sine and cosine</b>, and the curve draws
          itself as t advances.
        </>, <>Ognuna di loro <b style={{color:TXT("#c03030", dark)}}>si incrocia</b>, e una funzione non può farlo: una x, una y, nessuna eccezione. Quindi il modo normale di scrivere una curva qui semplicemente non è disponibile. In forma parametrica ognuna delle tre è<b style={{color:pal.sageT}}> due righe corte di seno e coseno</b>, e la curva si disegna da sola mentre t avanza.</>)}</div>
        {/* THE NAME OF THE TEST EXISTED NOWHERE IN THE PROJECT. A skill tag
            calls it the vertical line test, the chapter performs it on every
            curve on this page, and the words were never said, so the reader
            met the name for the first time on the skills map. One line, in
            the place where the test is already being run. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.9,marginTop:"0.5rem"}}>{tr(<>
          The check takes a second and has a name: slide a vertical line across the picture, and
          if it ever meets the curve twice at once, there are two y values waiting at one x, so
          no y = f(x) can hold it. That is the{" "}
          <b style={{color:pal.sageT}}>vertical line test</b>, and every curve on this slide fails
          it on purpose.
        </>, <>La verifica richiede un secondo e ha un nome: fai scorrere una linea verticale sul disegno, e se mai incontra la curva due volte insieme, ci sono due valori di y che aspettano a una stessa x, quindi nessuna y = f(x) può contenerla. È il <b style={{color:pal.sageT}}>test della retta verticale</b>, e ogni curva di questa slide lo viola di proposito.</>)}</div>
      </div>
    </motion.div>

    {/* Three toggle buttons */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {Object.entries(curves).map(([key,{col,label}])=>(
        <motion.button key={key} whileHover={{y:-1}} whileTap={{scale:0.97}}
          onClick={()=>{setCurve(key);setT(0);setSeenCurve(p=>p.has(key)?p:new Set([...p,key]))}}
          style={{flex:1,padding:"0.55rem 0.3rem",borderRadius:12,cursor:"pointer",
            background:curve===key?whiteOn(col):dark?`${col}12`:`${col}09`,
            border:`2px solid ${curve===key?col:`${col}44`}`,
            color:TXT(curve===key?"#fff":col, dark),
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            transition:"all 0.2s",boxShadow:curve===key?`0 4px 16px ${col}44`:"none"}}>
          {seenCurve.has(key)&&curve!==key?"✓ ":""}{label}
        </motion.button>
      ))}
    </div>

    <motion.div key={curve} initial={{opacity:0,x:12}} animate={{opacity:1,x:0}}
      transition={{duration:0.25}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${cv.col}55`,
        boxShadow:dark?`0 8px 36px ${cv.col}22`:`0 6px 26px ${cv.col}12`}}>

      {/* Header */}
      <div style={{background:dark?"rgba(0,0,0,0.3)":"rgba(0,0,0,0.06)",
        padding:"0.75rem 1.2rem",borderBottom:`1px solid ${cv.col}33`}}>
        {/* The slide's whole claim is that each of these famous curves is two
            short lines of sine and cosine, so the equation is the hero of
            each card rather than smaller than the prose describing it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:TXT(cv.col, dark),fontWeight:700,textTransform:"uppercase",
          letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{tr(<>equation</>, <>equazione</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
          color:TXT(cv.col, dark),fontWeight:800,lineHeight:1.35,letterSpacing:"-0.01em"}}>{cv.eq}</div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e0c08":"#fafaf6",padding:"0.3rem"}}>
        {/* Three curves share one frame, so the shape comes from the curve's
            own `picture` rather than from a sentence that would have to hedge
            across all three. The rest is what makes this a drawing and not a
            photograph of one: the faint whole curve, the ring at t = 0, and
            how far the dot still has to go before it lands back on it, which
            is the question the slide asks. */}
        <svg ref={figRef} role="img" aria-label={tr(`${cv.picture}. The whole curve is drawn faintly behind, a ring marks the point at t equals zero, and the dot tracing it stands at x equals ${say(cv.x(tMod))} and y equals ${say(cv.y(tMod))} with t at ${tMod.toFixed(2)}, ${atStart?"sitting back on that ring with the curve closed":`a further ${say(cv.period-tMod)} of t short of closing back onto it`}.`, `${cv.picture}. Tutta la curva è disegnata tenue dietro, un anello segna il punto a t uguale a zero, e il punto che la traccia sta in x uguale a ${say(cv.x(tMod))} e y uguale a ${say(cv.y(tMod))} con t a ${tMod.toFixed(2).replace(".", ",")}, ${atStart?"di nuovo su quell'anello con la curva chiusa":`ancora ${say(cv.period-tMod)} di t prima di richiudersi su di esso`}.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Axes: each curve carries its own scale, and the frame is what
              shows that the spirograph is six units wide where the Lissajous
              figure is barely one. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={cv.sc} sy={cv.sc} dark={dark} part="lines"/>
          {/* Full curve faded */}
          {pts.length>2&&<polyline points={pts.join(" ")}
            fill="none" stroke={cv.col} strokeWidth={2} opacity={0.2}/>}
          {/* Trail */}
          {trail.map(({x,y,op},i)=>(
            <circle key={i} cx={x} cy={y} r={1.8} fill={cv.col} opacity={op*0.5}/>
          ))}
          {/* Start ring: the place the curve has to come back to */}
          {startPx>4&&startPx<W-4&&startPy>4&&startPy<H-4&&<>
            <circle cx={startPx} cy={startPy} r={11} fill="none" stroke={cv.col}
              strokeWidth={2.5} opacity={atStart?1:0.55}/>
            {/* The caption followed the ring, and the ring is where the curve
                starts, which for three of the four curves is on the vertical
                axis: an 89px caption centred there swallowed the axis number
                beside it whole. It is a caption about the ring, not a reading
                taken at a point, so it goes to the corner and the ring does
                the pointing. Its colour is the curve's, which is what ties
                the two together. */}
            <text x={6} y={15} fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono"
              fill={TXT(cv.col, dark)} textAnchor="start" fontWeight={700}
>{atStart?tr("back to start", "di nuovo all'inizio"):tr("start · t=0", "inizio · t=0")}</text>
          </>}
          {/* Moving dot */}
          {cx>4&&cx<W-4&&cy2>4&&cy2<H-4&&<>
            <circle cx={cx} cy={cy2} r={12} fill={cv.col} opacity={0.1}/>
            <circle cx={cx} cy={cy2} r={7} fill={cv.col}
              stroke={dark?"#0e0c08":"#fafaf6"} strokeWidth={2.5}/>
          </>}
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={cv.sc} sy={cv.sc} dark={dark} bg={dark?"#0e0c08":"#fafaf6"} part="labels"/>
        </svg>
      </div>

      {/* Controls: drive t yourself instead of only watching it trace */}
      <div style={{padding:"0.55rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${cv.col}22`}}>
        <div style={{display:"flex",gap:"0.65rem",alignItems:"center",marginBottom:"0.4rem"}}>
          <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{minHeight:44,padding:"0.38rem 0.9rem",borderRadius:6,border:"none",cursor:"pointer",
              background:whiteOn(cv.col),color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.93rem",fontWeight:700,flexShrink:0}}>
            {playing?tr("⏸ pause", "⏸ pausa"):tr("▶ play", "▶ avvia")}
          </motion.button>
          {/* The closing chip names the exact t the dot returns home at, and
              lights up the moment it does. */}
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            padding:"0.26rem 0.8rem",borderRadius:12,
            border:`1.5px solid ${atStart?cv.col:pal.bdr}`,
            background:atStart?(dark?`${cv.col}26`:`${cv.col}14`):"transparent",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:TXT(atStart?cv.col:pal.ink2, dark),transition:"all 0.2s"}}>
            {atStart?"✓ closed":tr(`closes at t = ${cv.periodLabel}`, `si chiude a t = ${cv.periodLabel}`)}
          </div>
        </div>
        <TScrub dark={dark} value={tMod} min={0} max={cv.period} step={0.01} accent={cv.col} pulse
          ariaLabel={tr("the parameter t", "il parametro t")} valueText={`t = ${tMod.toFixed(2)}`}
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={cv.col}>{tr(<>Drag t</>, <>Trascina t</>)}</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(cv.col, dark),
            background:dark?`${cv.col}22`:`${cv.col}14`,padding:"0.2rem 0.7rem",borderRadius:6}}>t = {tMod.toFixed(2)}</span>
        </div>
        {/* Three curves to flip between, and a line saying what the flipping
            is for. */}
      </div>

      {/* Story + real world */}
      {/* Three zones per curve instead of a four-line block of uniform prose:
          who named it, the one fact that governs the shape at hero weight,
          and the rest under it. */}
      <div style={{borderTop:`1px solid ${cv.col}22`}}>
        <div style={{padding:"0.8rem 1.2rem",borderBottom:`1px solid ${cv.col}15`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:TXT(cv.col, dark),fontWeight:700,textTransform:"uppercase",
            letterSpacing:"0.1em",marginBottom:"0.4rem"}}>{cv.named}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.45rem"}}>{cv.key}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink2,lineHeight:1.8}}>{cv.story}</div>
        </div>
        <div style={{padding:"0.8rem 1.2rem",background:dark?`${cv.col}07`:`${cv.col}04`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:TXT(cv.col, dark),fontWeight:700,textTransform:"uppercase",
            letterSpacing:"0.1em",marginBottom:"0.4rem"}}>{tr(<>Where it appears</>, <>Dove compare</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75,fontStyle:"italic"}}>{cv.real}</div>
        </div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Why some of them close and some never do", "Perché alcune si chiudono e altre mai"), node:<>
    {/* ── The question below requires the rule linking a rational frequency
        ratio to a closed curve, so the rule is taught here rather than only
        inside that question's own hint and explanation. It is not a fact to
        swallow, it is two clocks coming home together, and the arithmetic is
        checkable on screen: sin(3t) repeats every 2π/3, sin(2t+π/4) repeats
        every π, and the first t at which both have repeated a whole number of
        times is 2π, which is exactly the t the chip above names. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 8px 30px ${pal.sand}22`:`0 6px 22px ${pal.sand}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>{tr(<>
          When does a curve close?
        </>, <>Quando si chiude una curva?</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Two clocks, and the question of whether they ever chime together again.
        </>, <>Due orologi, e la domanda se torneranno mai a suonare insieme.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.75rem"}}>{tr(<>
          A curve closes when the point returns to where it started <em>and</em> is heading the
          same way. For x and y both built from sines, that means each coordinate must have
          finished a <b style={{color:pal.sandT}}>whole number of its own cycles</b> at the same
          moment.
        </>, <>Una curva si chiude quando il punto torna da dove è partito <em>e</em> va nella stessa direzione. Per x e y costruite entrambe con seni, vuol dire che ogni coordinata deve aver finito un <b style={{color:pal.sandT}}>numero intero dei suoi cicli</b> nello stesso momento.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.warm, h:"x = sin(3t)", p:tr("repeats every 2π/3", "si ripete ogni 2π/3"), n:tr("three laps by t = 2π", "tre giri entro t = 2π")},
            {col:"#7050d0",h:"y = sin(2t + π/4)", p:tr("repeats every π", "si ripete ogni π"), n:tr("two laps by t = 2π", "due giri entro t = 2π")},
          ].map(({col,h,p,n})=>(
            <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:TXT(col, dark),marginBottom:"0.25rem"}}>{h}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{p}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                color:TXT(col, dark),marginTop:"0.25rem"}}>{n}</div>
            </div>
          ))}
        </div>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?`${pal.sand}16`:`${pal.sand}0b`,border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>{tr(<>
            Both come home at <span style={{color:pal.sandT}}>t = 2π</span>, so the curve closes there.
          </>, <>Tornano entrambe a casa a <span style={{color:pal.sandT}}>t = 2π</span>, quindi la curva si chiude lì.</>)}</div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem"}}>
          {[
            {col:pal.sage,h:tr("rational ratio", "rapporto razionale"),b:<>{tr(<>3 to 2, 5 to 4, 1 to 1: there is always a first t where both counts land on whole numbers, so the curve <b style={{color:pal.sageT}}>closes</b> and then repeats itself forever.</>, <>3 a 2, 5 a 4, 1 a 1: c'è sempre un primo t in cui entrambi i conteggi cadono su numeri interi, quindi la curva <b style={{color:pal.sageT}}>si chiude</b> e poi si ripete per sempre.</>)}</>},
            {col:"#c03030",h:tr("irrational ratio", "rapporto irrazionale"),b:<>{tr(<>1 to √2 and the like: no t ever makes both counts whole at once, so the curve <b style={{color:TXT("#c03030", dark)}}>never closes</b>. It keeps missing its own trail and gradually fills the box.</>, <>1 a √2 e simili: nessun t rende mai interi entrambi i conteggi insieme, quindi la curva <b style={{color:TXT("#c03030", dark)}}>non si chiude mai</b>. Continua a mancare la propria scia e a poco a poco riempie il riquadro.</>)}</>},
          ].map(({col,h,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.75rem",paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          This is why an oscilloscope can compare two frequencies by eye. <strong style={{color:pal.sageT}}>A steady, closed figure
          means the ratio is a simple fraction</strong>. A pattern that drifts and never settles means it is not.
        </>, <>È per questo che un oscilloscopio può confrontare due frequenze a occhio. <strong style={{color:pal.sageT}}>Una figura ferma e chiusa vuol dire che il rapporto è una frazione semplice</strong>. Uno schema che scivola e non si assesta mai vuol dire che non lo è.</>)}</div>
      </div>
    </div>
      </>},
    ]}/>

    {/* The criterion just taught is named in the question, so the ask is not
        a bare "which statement is true". */}
    <MCQ dark={dark}
      topic={tr("Closing a Lissajous figure", "Chiudere una figura di Lissajous")}
      accent={pal.sand}
      /* prove: the card settles 3 : 2 out loud, so this is a ratio it never
         touches, and the reader has to reduce it before counting anything. */
      flavour="prove"
      coachTip={tr("The question is about two clocks and the moment they next agree. Decide what the pair of numbers in front of you is really saying about their speeds.", "La domanda riguarda due orologi e il momento in cui torneranno d'accordo. Decidi che cosa sta dicendo davvero sulle loro velocità la coppia di numeri che hai davanti.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.5rem"}}>{tr(<>x = sin(4t)&nbsp;&nbsp;&nbsp;y = sin(6t + π/4)</>, <>x = sin(4t)   y = sin(6t + π/4)</>)}</div>
        {/* THE TWO CHIPS NAME QUANTITIES THE READER CANNOT LOCATE. Nothing
            in the chapter says the frequency is the number multiplying t
            inside the sine, nor that the added π/4 is a head start, so a
            reader is handed “ratio 4 : 6” and “phase shift π/4” with no
            way to check either against the line directly above. */}
        {/* HALF THE LENGTH. The ask ran to 76 words, and fifty of them were
            a paragraph defining frequency and phase shift inside the
            question. Two short clauses do the same naming, and the two chips
            under them carry the labels. */}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.5rem"}}>{tr(<>
          The number multiplying t is that coordinate’s <b style={{color:pal.warmT}}>frequency</b>,
          4 for x and 6 for y. The π/4 is a <b style={{color:pal.warmT}}>head start</b> for y.
        </>, <>Il numero che moltiplica t è la <b style={{color:pal.warmT}}>frequenza</b> di quella coordinata, 4 per x e 6 per y. Il π/4 è un <b style={{color:pal.warmT}}>vantaggio iniziale</b> per y.</>)}</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[tr("frequency ratio 4 : 6", "rapporto di frequenze 4 : 6"),tr("phase shift π/4", "sfasamento π/4")].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Which statement about this curve is <b style={{color:pal.sandT}}>true</b>?
        </>, <>Quale affermazione su questa curva è <b style={{color:pal.sandT}}>vera</b>?</>)}</div>
      </>}
      /* All four options are claim-plus-reason and of a similar length, so
         the true one does not read as the answer before any thinking starts.
         The fourth is the misreading the takeaway exists to kill, that a
         phase shift decides closure. */
      options={[
        tr("It first closes at t = π, where both coordinates have finished whole cycles", "Si chiude per la prima volta a t = π, dove entrambe le coordinate hanno finito cicli interi"),
        tr("It first closes at t = 2π, the first moment 4 and 6 can both come home", "Si chiude per la prima volta a t = 2π, il primo momento in cui 4 e 6 possono tornare entrambi a casa"),
        tr("It is identical to a circle, because both coordinates are sines", "È identica a una circonferenza, perché entrambe le coordinate sono seni"),
        tr("It never closes, because the π/4 shift stops the two waves agreeing", "Non si chiude mai, perché lo sfasamento π/4 impedisce alle due onde di mettersi d'accordo"),
      ]}
      wrongNotes={[
        null,
        tr("2π does close it, but it is not the first time. 4 and 6 share a factor of 2, so both coordinates have already finished whole cycles at t = π.", "2π la chiude, ma non è la prima volta. 4 e 6 hanno un fattore 2 in comune, quindi entrambe le coordinate hanno già finito cicli interi a t = π."),
        tr("A circle needs the two coordinates to run at the SAME frequency, a quarter turn apart. Here one runs half as fast again as the other.", "Una circonferenza ha bisogno che le due coordinate vadano alla STESSA frequenza, sfasate di un quarto di giro. Qui una va una volta e mezza più veloce dell'altra."),
        tr("A phase shift slides the figure about, it never stops it closing. Closing is decided by the ratio of the two frequencies and by nothing else.", "Uno sfasamento sposta la figura, non le impedisce mai di chiudersi. La chiusura la decide il rapporto tra le due frequenze e nient'altro."),
      ]}
      correct={0}
      explanation={<>{tr(<>
        Reduce first: 4 : 6 is <strong>2 : 3</strong> in lowest terms, so p = 2 and q = 3 and the
        first closing time is t = 2πp/a = 2π·2/4 = <strong>π</strong>. Check it the long way too:
        by t = π, x = sin(4t) has completed <strong>2</strong> whole cycles and y = sin(6t + π/4)
        has completed <strong>3</strong>, so both land on whole counts at the same moment.
        </>, <>Semplifica prima: 4 : 6 è <strong>2 : 3</strong> ai minimi termini, quindi p = 2 e q = 3 e il primo momento di chiusura è t = 2πp/a = 2π·2/4 = <strong>π</strong>. Verificalo anche per la via lunga: entro t = π, x = sin(4t) ha completato <strong>2</strong> cicli interi e y = sin(6t + π/4) ne ha completati <strong>3</strong>, quindi entrambe arrivano su conteggi interi nello stesso momento.</>)}<ExFacts dark={dark} accent={pal.sand} items={[
          { term:"4 : 6", read:tr("reduces to 2 : 3. Forget to reduce and you get 2π, which is true but is the second time it closes, not the first.", "si riduce a 2 : 3. Dimentica di semplificare e ottieni 2π, che è vero ma è la seconda volta che si chiude, non la prima.") },
          { term:"π/4 shift", read:tr("turns the figure on the spot, with no say at all in whether the two clocks ever agree.", "fa ruotare la figura sul posto, senza avere voce in capitolo sul fatto che i due orologi si mettano mai d'accordo.") },
        ]}/>
      </>}
      takeaway={<>{tr(<>Whether a figure built from two oscillations ever closes is decided by one thing only: is the ratio of their frequencies a fraction of whole numbers. Amplitudes and phase shifts change how it looks, never whether it closes.</>, <>Se una figura costruita con due oscillazioni si chiude lo decide una cosa sola: il rapporto tra le loro frequenze è una frazione di numeri interi? Ampiezze e sfasamenti cambiano il suo aspetto, mai il fatto che si chiuda.</>)}</>}
      hint={tr("Forget the drawing and count laps. Both coordinates must have finished a whole number of cycles at the very same t, and the FIRST such t is what is asked for, so put 4 : 6 in lowest terms before you count. Then ask whether shifting one wave sideways could ever change the answer.", "Lascia stare il disegno e conta i giri. Entrambe le coordinate devono aver finito un numero intero di cicli allo stesso identico t, e quello che si chiede è il PRIMO di questi t, quindi metti 4 : 6 ai minimi termini prima di contare. Poi chiediti se spostare di lato un'onda potrebbe mai cambiare la risposta.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Two things to check. The π/4 shift changes where the y wave starts and nothing else, so it cannot stop anything closing. And 4 : 6 is not in lowest terms: reduce it before you work out the first t.", "Due cose da controllare. Lo sfasamento π/4 cambia dove parte l'onda y e nient'altro, quindi non può impedire a niente di chiudersi. E 4 : 6 non è ai minimi termini: semplificalo prima di calcolare il primo t."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        <div className="kaus-prose">
          {tr(<><b style={{color:pal.sageT}}>Rational ratio, closed curve.</b></>, <><b style={{color:pal.sageT}}>Rapporto razionale, curva chiusa.</b></>)}
        </div>
        <ExBeats dark={dark} accent={pal.sage} beats={[
          {k:tr("And you can name the moment", "E sai dare un nome al momento"), read:<>{tr(<>With x = sin(at), y = sin(bt) and a/b = p/q in
            lowest terms, the first closing time is{" "}
            <b style={{color:pal.sageT}}>t = 2πp/a = 2πq/b</b>, the first moment both counts land
            on whole numbers at once.</>, <>Con x = sin(at), y = sin(bt) e a/b = p/q ai minimi termini, il primo momento di chiusura è <b style={{color:pal.sageT}}>t = 2πp/a = 2πq/b</b>, il primo istante in cui entrambi i conteggi cadono insieme su numeri interi.</>)}</>},
          {k:tr("An irrational ratio has no such t", "Un rapporto irrazionale non ha un t così"), read:<>{tr(<>So the figure fills a rectangle densely
            and never repeats exactly.</>, <>Quindi la figura riempie densamente un rettangolo e non si ripete mai esattamente.</>)}</>},
        ]}/>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("Lissajous · rose curve · hypotrochoid · closes ⟺ frequency ratio is rational", "Lissajous · rodonea · ipotrocoide · si chiude ⟺ il rapporto delle frequenze è razionale")}/>
      <Next dark={dark} onClick={next} label={tr("The race Bernoulli set the world →", "La gara che Bernoulli lanciò al mondo →")}/>
    </motion.div>}
  </>
}

// ── The descent integrator ───────────────────────────────────────────────────
// One integrator, fed nothing but Newton's law, produces both the clock and
// the position of every bead on the slide, so the number a bead shows is the
// number that put it where it is. Quoting closed forms for the two arrival
// times, and moving the beads by formula, makes the two clocks captions on
// the animation rather than measurements of it: nothing on the slide would
// flinch if the physics underneath were wrong, and the slide's whole claim is
// a claim about times.
//
// Units: R = 1 and g = 1, so time comes out in √(R/g). The state is (s, v),
// with s the arc length measured from the cusp; the bottom of the arch is at
// s = 4R = 4, because s(t) = 4R(1 − cos(t/2)). The only physics input is the
// tangential pull, g·dy/ds:
//   cycloid: depth below the track is y = 2R − (4R − s)²/(8R),
//            so dy/ds = (4R − s)/4R
//   ramp:    a straight incline dropping h over a length L has a
//            constant dy/ds = h/L
const CYC_ACC=s=>(4-s)/4
const RAMP_L=Math.sqrt(Math.PI*Math.PI+4)  // cusp to bottom chord, units of R
const RAMP_ACC=()=>2/RAMP_L                // over which it drops 2R
// RK4 from rest at s0 until the bead passes sEnd. Returns the arrival time
// and a sampler over the same table, so the drawing and the clock cannot
// disagree.
function fallTable(s0,acc,sEnd,h=0.004){
  const S=[s0]
  let s=s0,v=0,n=0
  while(s<sEnd&&n<40000){
    const k1s=v,           k1v=acc(s)
    const k2s=v+0.5*h*k1v, k2v=acc(s+0.5*h*k1s)
    const k3s=v+0.5*h*k2v, k3v=acc(s+0.5*h*k2s)
    const k4s=v+h*k3v,     k4v=acc(s+h*k3s)
    s+=h/6*(k1s+2*k2s+2*k3s+k4s)
    v+=h/6*(k1v+2*k2v+2*k3v+k4v)
    n++
    S.push(s)
  }
  if(n===0)return{tau:0,s:()=>sEnd}
  const a=S[n-1],b=S[n]
  const tau=(n-1+(b>a?(sEnd-a)/(b-a):0))*h
  return{
    tau,
    s(q){
      if(q<=0)return s0
      if(q>=tau)return sEnd
      const i=Math.min(S.length-2,Math.floor(q/h))
      return Math.min(sEnd,S[i]+(S[i+1]-S[i])*(q/h-i))
    },
  }
}
// arc length from the cusp ⇄ the cycloid's own parameter
const sAtT=t=>4*(1-Math.cos(t/2))
const tAtS=s=>2*Math.acos(Math.max(-1,Math.min(1,1-s/4)))
// The two runs of the brachistochrone race, integrated once at module scope
// because neither depends on anything the component holds.
const CYC_FALL=fallTable(0,CYC_ACC,4)
const RAMP_FALL=fallTable(0,RAMP_ACC,RAMP_L)

// ── S6: The cycloid, brachistochrone ─────────────────────────────────────────
// ── RideAndSpin ─────────────────────────────────────────────────────────────
// THE CYCLOID SLIDE DESCRIBED A ROLLING WHEEL IN WORDS FOR 2200px AND DREW
// NOTHING. Two cards, "it rides along" and "and it spins", each carrying an
// algebraic offset, and the first picture on the page was the finished
// animation far below. The project's own rule for when a figure is owed:
// when a slide describes in words a visual thing it does not draw. This is
// that case, exactly.
//
// So: one wheel, caught mid-roll. The hub has travelled R·t along the track
// because the rim unrolled that much, and the marked point sits one radius
// away from the hub in the direction the wheel has turned it. The two dashed
// pieces are the two cards, drawn: the horizontal ride and the offset spin.
// No numbers anywhere in it, by house rule: the moment real values appear a
// reader starts computing instead of seeing that one journey is two.
function RideAndSpin({ dark, pal }) {
  // At 320 this frame lands on a card narrow enough that the labels fell
  // under the 11.5px floor. figPx asks for a size on screen, so every wider
  // reading is held exactly where it was and only the narrow phone grows.
  const figRef = useRef(null), figK = useFigK(figRef)
  // THE DRAWING HAS TO BE TRUE, not just suggestive. The hub's journey is
  // R·t because that is the arc the rim unrolled, so the dashed ride is
  // drawn exactly R*t long rather than at whatever length looked balanced:
  // a reader who measures it against the wheel has to find it agrees. t is
  // 1.6, a shade past a quarter turn, which is the one place where the
  // marked point is clearly off the track AND clearly not under the hub, so
  // both pieces of the journey read at a glance.
  // THE POINT WAS DRAWN UPSIDE DOWN. The offset is (−R sin t, −R cos t) in
  // ordinary coordinates, where y counts upward, and SVG counts y downward,
  // so the vertical term flips sign on the way in: py = cy + R cos t, not
  // cy − R cos t. The test is t = 0, where the marked point must sit on the
  // contact patch under the hub and the old formula put it on top of the
  // wheel. t = 2.6 is chosen so the ride, R·t, is longer than a diameter,
  // which keeps the ghost of the starting wheel clear of the wheel now, and
  // so the point is neither on the track nor level with the hub.
  const W = 330, H = 196
  const trackY = 150, R = 40, t = 2.6
  const startX = 40
  const cx = startX + R * t, cy = trackY - R
  const px = cx - R * Math.sin(t), py = cy + R * Math.cos(t)
  const ride = pal.sage, spin = "#7050d0"
  const line = dark ? "#4a4030" : "#ccc5b0"
  const halo = figHalo(dark ? "#110e06" : "#fdf8f0")
  // THE LONGEST LABEL ON THE FIGURE, END-ANCHORED AT THE POINT ITSELF. At
  // 390 it runs from 10 to 113 and the frame holds it; on a 320px phone the
  // type has to grow a third to clear the readability floor and the line
  // then starts at −23, so the reader saw "e marked point". It is held
  // inside the frame instead, and on the readings where that push moves it
  // across the marker it also lifts a line, so the words never sit on the
  // dot they name. At 390 both corrections are zero and the figure is the
  // one that was there.
  const mpS = figPx(12.3, figK, 13.5)
  const mpW = 16 * mpS * 0.47
  const mpWant = px - 11
  const mpX = Math.max(mpW + 4, mpWant)
  const mpY = py - 7 - (mpX > mpWant + 0.5 ? mpS * 0.9 : 0)
  return (
    <svg ref={figRef} role="img" viewBox={`0 0 ${W} ${H}`} width="100%"
      style={{ display: "block", maxWidth: 430, margin: "0 auto 0.2rem" }}
      aria-label={tr("A wheel part way along a flat track, with a ghost of where it started. The hub has moved forward by exactly the length of rim that unrolled, R times t. The marked point began at the contact point and has turned with the wheel, so it now sits one radius out from the hub in a new direction. Its place is the hub’s place plus that turn.", "Una ruota a metà strada lungo un binario piatto, con il fantasma di dove è partita. Il mozzo si è spostato in avanti esattamente della lunghezza di bordo che si è srotolata, R per t. Il punto segnato è partito dal punto di contatto ed è girato con la ruota, quindi ora sta a un raggio dal mozzo in una nuova direzione. La sua posizione è la posizione del mozzo più quella rotazione.")}>
      <line x1={10} y1={trackY} x2={W - 10} y2={trackY} stroke={line} strokeWidth={2}/>
      {/* where the wheel began, ghosted, so the ride is a journey and not a measurement */}
      <circle cx={startX} cy={cy} r={R} fill="none" stroke={line} strokeWidth={1.5}
        strokeDasharray="3,5" opacity={0.65}/>
      <circle cx={startX} cy={trackY} r={4.5} fill="none" stroke={spin} strokeWidth={1.8}
        opacity={0.75}/>
      {/* the ride: the hub's own horizontal journey, drawn at its true length */}
      <line x1={startX} y1={cy} x2={cx} y2={cy} stroke={ride} strokeWidth={2.5} strokeDasharray="7,4"/>
      <text x={(startX + cx) / 2} y={cy - 11} textAnchor="middle" fontSize={figPx(13.6, figK, 15)}
        fontFamily="DM Mono" fontWeight={700} fill={TXT(ride, dark)} {...halo}>R·t</text>
      {/* the wheel where it is now */}
      <circle cx={cx} cy={cy} r={R} fill="none" stroke={line} strokeWidth={2.5}/>
      {/* the spin: hub out to the marked point */}
      <line x1={cx} y1={cy} x2={px} y2={py} stroke={spin} strokeWidth={2.5} strokeDasharray="7,4"/>
      <circle cx={cx} cy={cy} r={5} fill={ride} stroke="#fff" strokeWidth={2}/>
      <circle cx={px} cy={py} r={7} fill={spin} stroke="#fff" strokeWidth={2.5}/>
      {/* The wheel's inside is the only empty room on the figure, so the hub
          is named there. The marked point is named under the track on a
          guide line, a row below the start label so the two cannot touch. */}
      <text x={cx + 10} y={cy + 18} fontSize={figPx(12.7, figK, 14)} fontFamily="DM Mono"
        fontWeight={700} fill={TXT(ride, dark)} {...halo}>{tr(<>the hub</>, <>il mozzo</>)}</text>
      <text x={mpX} y={mpY} textAnchor="end" fontSize={mpS} fontFamily="DM Mono"
        fontWeight={700} fill={TXT(spin, dark)} {...halo}>{tr(<>the marked point</>, <>il punto segnato</>)}</text>
      <text x={startX} y={trackY + 20} textAnchor="middle" fontSize={figPx(11.8, figK, 13)} fontFamily="DM Mono"
        fill={axisLabel(dark)} {...halo}>{tr(<>start</>, <>partenza</>)}</text>
    </svg>
  )
}


function Par_S6({next,dark}){
  const pal=P(dark)
  const[playing,setPlaying]=useState(true)
  const[t,setT]=useState(0)
  const[showLine,setShowLine]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  const tickRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const R=28 // circle radius in px
  const maxT=Math.PI*2
  useEffect(()=>{
    if(!playing)return
    tickRef.current=setInterval(()=>setT(v=>{
      const n=v+0.022
      return n>maxT?0:n
    }),30)
    return()=>clearInterval(tickRef.current)
  },[playing])

  // The viewBox is trimmed to the content plus margin. The arch only ever
  // occupies x 20 to 196 and y 28 to 84, so a 300 by 180 box left a third of
  // the width and half the height blank and the drawing rendered small inside
  // its own card; at 242 wide it is about a quarter larger on screen for the
  // same card width. The width leaves room for the rolling circle, which
  // overhangs the end of the arch by a full R at t = 2π, and the origin sits
  // at 30 rather than 20 because at 20 the circle overhangs the LEFT edge at
  // t = 0 and is clipped there.
  const W=242,H=130
  // Cycloid: point on the rim of a rolling circle. x = R(t − sin t), y = R(1
  // − cos t), with y measured AWAY from the track the wheel runs along. The
  // picture draws that y downwards, so the arch hangs: the wheel rolls along
  // the line through A and B and the marked point swings below it. That is
  // not a liberty, the hanging cycloid IS the brachistochrone, and a
  // fastest-DESCENT problem drawn as a climb would be unreadable.
  const cy_x=t=>R*(t-Math.sin(t))
  const cy_y=t=>R*(1-Math.cos(t))

  const ox=30, oy=28
  // Rolling circle centre
  const circCx=ox+R*t, circCy=oy+R
  // Point on rim
  const rimX=circCx+R*(-Math.sin(t)), rimY=circCy+R*(-Math.cos(t))

  // Full cycloid path
  const cycloidPts=[]
  for(let i=0;i<=200;i++){
    const tt=i/200*maxT
    cycloidPts.push(`${(ox+cy_x(tt)).toFixed(1)},${(oy+cy_y(tt)).toFixed(1)}`)
  }

  // Straight line from start to end
  const endX=ox+cy_x(maxT), endY=oy+cy_y(maxT)

  // ── The race: two beads, from rest, under gravity ─────────────────────────
  // The claim that the cycloid is the fastest descent, and that going down
  // more first makes you faster overall, needs a referent on screen. Two
  // beads race, from A down to the lowest point of the arch, released from
  // rest under gravity. A dashed comparison line from A to B would join two
  // points at the SAME height, where nothing slides at all.
  //
  // The two arrival times, and the two beads that carry them, are whatever
  // the integrator above reports after stepping each bead down its own curve
  // from rest: π for the dip, √(π²+4) for the chord, earned rather than
  // asserted. The dip wins, on a clock that measured it.
  const TAU_CYC=CYC_FALL.tau
  const TAU_LINE=RAMP_FALL.tau
  const lowX=ox+cy_x(Math.PI), lowY=oy+cy_y(Math.PI)
  const[racing,setRacing]=useState(false)
  const[raceTau,setRaceTau]=useState(0)
  useEffect(()=>{
    if(!racing)return
    const id=setInterval(()=>setRaceTau(v=>Math.min(TAU_LINE,v+0.04)),30)
    return()=>clearInterval(id)
  },[racing])
  useEffect(()=>{
    if(racing&&raceTau>=TAU_LINE){setRacing(false);playSound("correct")}
  },[racing,raceTau])
  function startRace(){
    setPlaying(false); setShowLine(true); setRaceTau(0); setRacing(true)
  }
  const raceOn=raceTau>0
  const raceDone=raceTau>=TAU_LINE
  // Both beads are placed by arc length read off their own integration, then
  // converted back to the geometry: t for the cycloid, a fraction of L for
  // the chord. No kinematic shortcut sits between the physics and the
  // picture.
  const raceTCyc=tAtS(CYC_FALL.s(raceTau))
  const beadCycX=ox+cy_x(raceTCyc), beadCycY=oy+cy_y(raceTCyc)
  const fLine=Math.min(1,RAMP_FALL.s(raceTau)/RAMP_L)
  const beadLineX=ox+(lowX-ox)*fLine, beadLineY=oy+(lowY-oy)*fLine
  const cycLanded=raceTau>=TAU_CYC

  // ── The tautochrone, made watchable ───────────────────────────────────────
  // The reader sets one of the three release heights, commits out loud to
  // which bead is expected home first, and only then does the drop run, on
  // the same integrator as the race above, so the three clocks are
  // measurements. Announcing the equal-time result, explaining it and
  // defining the word before the reader has any reason to doubt it turns the
  // single strangest fact on the slide into trivia to be believed, so the
  // paragraph and the two definitions sit behind the verdict instead, where
  // they explain something watched rather than pre-empt it.
  const R2=46, ox2=12, oy2=12, W2=312, H2=120
  const T_HIGH=0.6, T_LOW=2.55, REL_MIN=1.15, REL_MAX=2.2
  const cx2=tt=>ox2+R2*(tt-Math.sin(tt))
  const cyy2=tt=>oy2+R2*(1-Math.cos(tt))
  const arch2=[]
  for(let i=0;i<=160;i++){const tt=i/160*maxT;arch2.push(`${cx2(tt).toFixed(1)},${cyy2(tt).toFixed(1)}`)}
  const botX=cx2(Math.PI), botY=cyy2(Math.PI)
  const[relT,setRelT]=useState(1.6)
  // How far down the arch the release point sits, as a share of the whole
  // drop. t means nothing said out loud, and the three lanes differ in
  // exactly this one quantity, so this is the number the control speaks.
  const relDrop=(1-Math.cos(relT))/2
  const[placed,setPlaced]=useState(false)
  const[call,setCall]=useState(null)
  const[falls,setFalls]=useState(null)
  // `result` is the record of a completed drop. It is kept apart from `falls`
  // so that moving the bead can clear the live run without leaving three
  // stale numbers on screen pretending to describe the release now visible.
  const[result,setResult]=useState(null)
  const[dropTau,setDropTau]=useState(0)
  const[dropping,setDropping]=useState(false)
  const[settled,setSettled]=useState(false)
  const svgRef=useRef(null)
  const dragRef=useRef(false)
  const tieOk=call==="tie"
  // The call is locked once the beads are released, so the drop settling is
  // the moment this question is answered.
  const dropTally=useSlideTally()
  useEffect(()=>{
    if(!dropping)return
    const id=setInterval(()=>setDropTau(v=>v+0.04),30)
    return()=>clearInterval(id)
  },[dropping])
  useEffect(()=>{
    if(!dropping||!falls)return
    const end=Math.max(falls.high.tau,falls.mine.tau,falls.low.tau)
    if(dropTau>=end){
      setDropping(false)
      setDropTau(end)
      setSettled(true)
      setResult({high:falls.high.tau,mine:falls.mine.tau,low:falls.low.tau})
      dropTally.mark(tieOk)
      playSound(tieOk?"correct":"wrong")
    }
  },[dropping,dropTau,falls,tieOk])
  // The pointer does not have to land on the curve: the release point is the
  // nearest sampled point of the draggable stretch, which is what makes a
  // short diagonal run workable with a thumb.
  function relAt(px,py){
    let best=REL_MIN,bd=Infinity
    for(let i=0;i<=140;i++){
      const tt=REL_MIN+(REL_MAX-REL_MIN)*i/140
      const d=(cx2(tt)-px)**2+(cyy2(tt)-py)**2
      if(d<bd){bd=d;best=tt}
    }
    return best
  }
  function svgXY(e){
    const r=svgRef.current&&svgRef.current.getBoundingClientRect()
    if(!r||!r.width||!r.height)return null
    return{x:(e.clientX-r.left)/r.width*W2,y:(e.clientY-r.top)/r.height*H2}
  }
  function grabRel(e){
    if(dropping)return
    const p=svgXY(e); if(!p)return
    try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
    dragRef.current=true
    setPlaced(true)
    setRelT(relAt(p.x,p.y))
    setDropTau(0)
    setFalls(null)
    setResult(null)
  }
  function moveRel(e){
    if(!dragRef.current||dropping)return
    const p=svgXY(e); if(!p)return
    setRelT(relAt(p.x,p.y))
  }
  function endRel(){dragRef.current=false}
  // A pointer landing on the arch does three things at once: it places the
  // bead, it declares a release chosen, and it throws away a finished run,
  // because three arrival times describing a release point that has since
  // moved are three lies. An arrow key has to mean all three or the keyboard
  // would get a different slide from the one the thumb gets.
  function keyRel(v){
    setPlaced(true)
    setRelT(v)
    setDropTau(0)
    setFalls(null)
    setResult(null)
  }
  function dropThem(){
    const mk=t0=>fallTable(sAtT(t0),CYC_ACC,4)
    setFalls({high:mk(T_HIGH),mine:mk(relT),low:mk(T_LOW)})
    setResult(null)
    setDropTau(0)
    setDropping(true)
  }
  const lanes=[
    {key:"high",col:"#7050d0",short:tr("from high", "dall'alto"),t0:T_HIGH,f:falls&&falls.high},
    {key:"mine",col:"#c03050",short:tr("yours", "la tua"),t0:relT,f:falls&&falls.mine},
    {key:"low", col:pal.sageT,short:tr("from low", "dal basso"), t0:T_LOW,f:falls&&falls.low},
  ]
  // At τ = 0 every bead sits at its live release point, so dragging moves the
  // crimson bead itself and not just a marker it has walked away from.
  const laneNow=l=>{
    const tt=(l.f&&dropTau>0)?tAtS(l.f.s(dropTau)):l.t0
    return{x:cx2(tt),y:cyy2(tt)}
  }
  const CALLS=[
    {k:"high",col:"#7050d0",label:tr("The one from high up", "Quella dall'alto")},
    {k:"low", col:pal.sageT,label:tr("The one from low down", "Quella dal basso")},
    {k:"tie", col:pal.sandT,label:tr("All three together", "Tutte e tre insieme")},
  ]
  const dropReady=placed&&call&&!dropping


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"thinking",eyebrow:"Coach Pi",text:tr("Bernoulli’s 1696 question: the fastest way down is not the straight line.", "La domanda di Bernoulli del 1696: la via più veloce per scendere non è la linea retta.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c03050"} size="1.07rem" track="0.09em">{tr(<>The Cycloid</>, <>La cicloide</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c03050",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          1696. Bernoulli challenges the world’s mathematicians.
        </>, <>1696. Bernoulli sfida i matematici del mondo.</>)}</div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          Those three were drawn because somebody found them beautiful. This one was an answer,
          and the whole of Europe had a go at it.
        </>, <>Quelle tre sono state disegnate perché qualcuno le trovava belle. Questa era una risposta, e tutta l'Europa ci ha provato.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
          “Given two points, find the curve of <b style={{color:TXT("#c03050", dark)}}>fastest descent</b> for
          a bead sliding under gravity.” <em>Not</em> the straight line, and not the circular arc.
          Newton had it overnight, Leibniz the day it reached him, and Jacob Bernoulli and
          Tschirnhaus inside the six months Johann Bernoulli allowed:
        </>, <>"Dati due punti, trovare la curva di <b style={{color:TXT("#c03050", dark)}}>discesa più rapida</b> per una perlina che scivola sotto la gravità." <em>Non</em> la linea retta, e non l'arco di circonferenza. Newton la trovò in una notte, Leibniz il giorno in cui gli arrivò, e Jacob Bernoulli e Tschirnhaus entro i sei mesi concessi da Johann Bernoulli:</>)}</div>
      </div>
    </motion.div>

    {/* THE TWO LINES WERE PRINTED THREE TIMES BEFORE ANYTHING MOVED.
        Here at hero size, then again as the result of "add the ride to the
        spin" two blocks down, then again as the label on the figure. The
        middle one is the only one that is earned, because it arrives at the
        end of the decomposition that produces it; printing the answer first
        turns that decomposition into a check rather than a derivation.
        So the name and the idea lead, and the equations wait the two blocks
        it takes to deserve them. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:TXT("#c03050", dark),lineHeight:1.15,letterSpacing:"-0.02em",marginBottom:"0.3rem"}}>{tr(<>
        the cycloid
      </>, <>la cicloide</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem,4.6vw,1.45rem)",
        color:pal.ink,lineHeight:1.6,maxWidth:"34ch",margin:"0 auto"}}>{tr(<>
        the path traced by <b>one point on the rim</b> of a circle rolling along a flat track.
        Nothing more exotic than that, and it beats every other curve to the bottom.
      </>, <>il percorso tracciato da <b>un punto sul bordo</b> di una circonferenza che rotola lungo un binario piatto. Niente di più esotico, e batte ogni altra curva nella corsa verso il fondo.</>)}</div>
    </motion.div>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={"#7050d0"} beats={[
      {node:<>
    {/* ── The equations are presented and then substituted into by the
        question at the bottom, which is the definition of a formula that has
        not been taught, so the derivation sits here: nothing else says where
        the minus signs come from. The circle rolls without slipping, so after
        turning through t the centre has travelled exactly the arc it
        unrolled, R·t, putting it at (Rt, R). The marked point starts at the
        wheel's contact point with the track, a whole R from the centre, and
        turns with the wheel, so it sits R·(−sin t, −cos t) away from it. Add
        the two and the cycloid follows, minus signs included. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #c03050",
      boxShadow:dark?"0 8px 30px rgba(192,48,80,0.2)":"0 6px 22px rgba(192,48,80,0.14)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(192,48,80,0.14)":"rgba(192,48,80,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#c03050", dark),marginBottom:"0.4rem"}}>{tr(<>
          Build its two lines from the rolling
        </>, <>Costruisci le sue due righe dal rotolamento</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          A point on a wheel is doing two things at once.
        </>, <>Un punto su una ruota fa due cose insieme.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.sage,h:tr("it rides along", "avanza"),eq:tr("centre at (Rt, R)", "centro in (Rt, R)"),
             b:<>{tr(<>The wheel cannot slip, so after turning through an angle <b style={{color:pal.sageT}}>t</b> it has moved forward by exactly the arc it unrolled, <b style={{color:pal.sageT}}>R·t</b>. Its height never changes.</>, <>La ruota non può scivolare, quindi dopo aver girato di un angolo <b style={{color:pal.sageT}}>t</b> è avanzata esattamente dell'arco che ha srotolato, <b style={{color:pal.sageT}}>R·t</b>. La sua altezza non cambia mai.</>)}</>},
            {col:"#7050d0",h:tr("and it spins", "e gira"),eq:tr("offset (−R sin t, −R cos t)", "scostamento (−R sin t, −R cos t)"),
             b:<>{tr(<>The marked point began at the wheel’s <b style={{color:TXT("#7050d0", dark)}}>contact point</b> with the track and turns with the wheel, so its position relative to the centre goes round a circle of radius R starting there, a whole R away.</>, <>Il punto segnato è partito dal <b style={{color:TXT("#7050d0", dark)}}>punto di contatto</b> della ruota con il binario e gira con la ruota, quindi la sua posizione rispetto al centro percorre una circonferenza di raggio R che parte da lì, a un intero R di distanza.</>)}</>},
          ].map(({col,h,eq,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.75rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{h}</div>
              {/* One expression, one line. It used to break between "−R"
                  and "cos t" on a phone.

                  The upper end of that clamp was then too big for the wider
                  screen it was written for: at 1100px the two cards sit side
                  by side with about 305px of usable width each, and "offset
                  (−R sin t, −R cos t)" is 332px of nowrap mono at 1.28rem,
                  so the card's own overflow:hidden took the closing bracket
                  off. 1.1rem fits it with room, and on a phone, where the
                  cards stack and the lower end of the clamp governs, nothing
                  changes.

                  And then the phone end was six pixels out: measured there,
                  the floor of 0.98rem draws this expression 254px wide in a
                  248px card, so the same closing bracket was clipped at the
                  other end of the range. 0.93rem draws it 241. */}
              <div className="kaus-nowrap-wide"
                style={{fontFamily:"'DM Mono',monospace",
                fontSize:"clamp(0.93rem, 3.6vw, 1.1rem)",fontWeight:800,
                color:TXT(col, dark),marginBottom:"0.35rem"}}>{eq}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        {/* THE TWO CARDS, DRAWN. See RideAndSpin: this slide talked about
            a rolling wheel for 2200px without showing one. */}
        <RideAndSpin dark={dark} pal={pal}/>
        <div style={{textAlign:"center",padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?"rgba(192,48,80,0.16)":"rgba(192,48,80,0.11)",border:"1.5px solid #c03050"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginBottom:"0.3rem"}}>{tr(<>
            add the ride to the spin
          </>, <>somma l'avanzamento alla rotazione</>)}</div>
          {/* Two formulas, and the line may break between them but never
              inside one: this used to split after "R(1". */}
          <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:"0.2rem 1.4rem",
            fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem, 5.6vw, 1.75rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.35,letterSpacing:"-0.01em"}}>
            {tr(<><span style={{whiteSpace:"nowrap"}}>x = <span style={{color:TXT("#c03050", dark)}}>R(t − sin t)</span></span>
            <span style={{whiteSpace:"nowrap"}}>y = <span style={{color:TXT("#c03050", dark)}}>R(1 − cos t)</span></span></>, <><span style={{whiteSpace:"nowrap"}}>x = <span style={{color:TXT("#c03050", dark)}}>R(t − sin t)</span></span><span style={{whiteSpace:"nowrap"}}>y = <span style={{color:TXT("#c03050", dark)}}>R(1 − cos t)</span></span></>)}
          </div>
        </div>
        {/* This used to send the reader to "the animation further down",
            which is only on the page once the wheel has been asked for, so a
            reader who taps nothing met a promise about something that is not
            there. The imperative names the same thing and is true either
            way. */}
        <div style={{marginTop:"0.75rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          So the minus signs are not decoration and not a convention: they are the point being
          dragged backwards relative to the hub while the hub marches forward. <strong style={{color:pal.warmT}}>That tug of war is
          what makes the marked point stall completely</strong> each time it comes back down to the
          track. Set the wheel rolling and that stall is the one thing worth watching for.
        </>, <>Quindi i segni meno non sono decorazione e non sono una convenzione: sono il punto che viene trascinato all'indietro rispetto al mozzo mentre il mozzo marcia in avanti. <strong style={{color:pal.warmT}}>Quel tiro alla fune è ciò che fa fermare del tutto il punto segnato</strong> ogni volta che torna giù sul binario. Fai rotolare la ruota e quella fermata è l'unica cosa che vale la pena guardare.</>)}</div>
      </div>
    </div>

      </>},
      {cue:tr("Watch the wheel roll and draw it", "Guarda la ruota rotolare e disegnarla"), node:<>
    {/* Animation card. It used to sit OUTSIDE the cycStep >= 2 fragment,
        which was empty, so the button offering it revealed nothing. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:"2px solid rgba(192,48,80,0.45)",
        boxShadow:dark?"0 8px 36px rgba(192,48,80,0.2)":"0 6px 26px rgba(192,48,80,0.1)"}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0810,#300818)":"linear-gradient(135deg,#500818,#801030)",
        padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.5)",marginBottom:"0.2rem"}}>{tr(<>cycloid</>, <>cicloide</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:"#fff",fontWeight:700}}>{tr(<>
            x = R(t − sin t)   y = R(1 − cos t)
          </>, <>x = R(t − sin t) y = R(1 − cos t)</>)}</div>
        </div>
        {/* The live t drives the whole animation, so it is not the smallest
            thing in its own header. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
          color:"#fff"}}>t = {t.toFixed(2)}</div>
      </div>

      <div style={{background:dark?"#120610":"#fdf4f6",padding:"0.5rem 0.3rem"}}>
        {/* The picture is a mechanism, so the description is the mechanism:
            the wheel turns, the marked point on its rim traces the arch, and
            the two later additions, the ramp and the race, are stated only
            once they are on screen. How far the point hangs below the track
            is given in wheel radii, because that is the unit the drawing
            itself is built in and it reaches exactly two at the bottom. */}
        <svg role="img" aria-label={tr(`A wheel rolling along a horizontal track from left to right with one point marked on its rim, and the arch that point traces hanging below the track from A at the left to B at the right. At t equals ${t.toFixed(2)} the wheel has turned ${Math.round(t/maxT*100)} per cent of one full revolution and the marked point hangs ${say(cy_y(t)/R)} wheel radii below the track, with the stretch of arch already traced drawn solid behind it.${showLine?" A dashed straight ramp runs from A down to the lowest point of the arch, the same drop taken by the shortest route.":""}${raceOn?(raceDone?` Both beads have finished, the one on the arch in ${TAU_CYC.toFixed(2)} and the one on the straight ramp in ${TAU_LINE.toFixed(2)}.`:cycLanded?" The bead on the arch is already home at the lowest point while the one on the straight ramp is still sliding.":" Two beads are racing down from A, one along the arch and one along the straight ramp."):""}`, `Una ruota che rotola lungo un binario orizzontale da sinistra a destra con un punto segnato sul bordo, e l'arco che quel punto traccia appeso sotto il binario da A a sinistra a B a destra. Con t uguale a ${t.toFixed(2).replace(".", ",")} la ruota ha fatto il ${Math.round(t/maxT*100)} per cento di un giro completo e il punto segnato pende ${say(cy_y(t)/R)} raggi della ruota sotto il binario, con il tratto di arco già tracciato disegnato pieno dietro di lui.${showLine?" Una rampa dritta tratteggiata va da A giù fino al punto più basso dell'arco, lo stesso dislivello preso per la via più corta.":""}${raceOn?(raceDone?` Entrambe le perline hanno finito, quella sull'arco in ${TAU_CYC.toFixed(2).replace(".", ",")} e quella sulla rampa dritta in ${TAU_LINE.toFixed(2).replace(".", ",")}.`:cycLanded?" La perlina sull'arco è già arrivata nel punto più basso mentre quella sulla rampa dritta sta ancora scivolando.":" Due perline corrono giù da A, una lungo l'arco e una lungo la rampa dritta."):""}`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* The wheel is tangent to two lines, and the one it rolls along is
              the upper one, through A and B. Drawing the solid line at the
              BOTTOM of the wheel reads as the ground the wheel rolls on: the
              marked point then appears to start at the top of the wheel and
              sink into the floor, against the card above saying the point
              starts at the contact point and the question saying t = π puts
              it a full diameter clear. Drawing and naming the upper line is
              the whole fix. */}
          <line x1={10} y1={oy} x2={W-10} y2={oy}
            stroke={dark?"rgba(192,48,80,0.4)":"rgba(192,48,80,0.3)"} strokeWidth={2}/>
          <text x={W-12} y={oy-7} fontSize={12} fontFamily="DM Mono"
            fill="#c03050" textAnchor="end" opacity={0.75} fontWeight={700}>{tr(<>the track</>, <>il binario</>)}</text>

          {/* The comparison line runs from A down to the lowest point of the
              arch, the same descent the cycloid bead makes, which is the
              comparison the text is about. A line from A to B joins two
              points at the same height, where a bead would never move at
              all. */}
          {showLine&&<line x1={ox} y1={oy} x2={lowX} y2={lowY}
            stroke="#a09050" strokeWidth={2.5} strokeDasharray="6,4" opacity={0.75}/>}
          {showLine&&<text x={W/2} y={H-6} fontSize={13}
            fontFamily="DM Mono" fill="#a09050" textAnchor="middle" opacity={0.9} fontWeight={700}>{tr(<>straight ramp, same drop</>, <>rampa dritta, stesso dislivello</>)}</text>}

          {/* Cycloid path (faded) */}
          <polyline points={cycloidPts.join(" ")}
            fill="none" stroke="#c03050" strokeWidth={3} opacity={0.3}/>

          {/* Travelled path (vivid) */}
          <polyline
            points={cycloidPts.slice(0,Math.floor(t/maxT*200)+1).join(" ")}
            fill="none" stroke="#c03050" strokeWidth={3} opacity={0.9}/>

          {/* The mechanism, hidden while the race is on: the roll is only
              paused, so the rim point stays wherever t left it, and a second
              crimson dot of almost the same size sitting on the same arch is
              read as a bead that is not moving. */}
          {!raceOn&&<>
            {/* Rolling circle */}
            <circle cx={circCx} cy={circCy} r={R}
              fill="none" stroke="#c03050" strokeWidth={1.5} opacity={0.4}/>
            {/* Centre dot */}
            <circle cx={circCx} cy={circCy} r={3} fill="#c03050" opacity={0.5}/>
            {/* Radius spoke */}
            <line x1={circCx} y1={circCy} x2={rimX} y2={rimY}
              stroke="#c03050" strokeWidth={1.5} opacity={0.5}/>
            {/* Point on rim */}
            <circle cx={rimX} cy={rimY} r={8} fill="#c03050" opacity={0.15}/>
            <circle cx={rimX} cy={rimY} r={6} fill="#c03050"
              stroke={dark?"#120610":"#fdf4f6"} strokeWidth={2.5}/>
          </>}

          {/* Start and end markers */}
          <circle cx={ox} cy={oy} r={5} fill="#c03050" opacity={0.6}/>
          <text x={ox} y={oy-8} fontSize={13} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight={700}>A</text>
          <circle cx={endX} cy={endY} r={5} fill="#c03050" opacity={0.6}/>
          <text x={endX} y={endY+16} fontSize={13} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight={700}>B</text>

          {/* ── The race: two beads, one drop, one winner ─────────── */}
          {raceOn&&<>
            <circle cx={lowX} cy={lowY} r={6} fill="none" stroke={pal.ink2} strokeWidth={2} opacity={0.7}/>
            <text x={lowX} y={lowY+20} fontSize={13} fontFamily="DM Mono"
              fill={pal.ink2} textAnchor="middle" fontWeight={700}>{tr(<>finish</>, <>arrivo</>)}</text>
            {/* straight-ramp bead */}
            <circle cx={beadLineX} cy={beadLineY} r={7} fill="#a09050"
              stroke={dark?"#120610":"#fdf4f6"} strokeWidth={2.5}/>
            {/* cycloid bead */}
            <circle cx={beadCycX} cy={beadCycY} r={7} fill="#c03050"
              stroke={dark?"#120610":"#fdf4f6"} strokeWidth={2.5}/>
            {cycLanded&&!raceDone&&<text x={lowX} y={lowY-14} fontSize={14}
              fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight={700}>{tr(<>
              cycloid home
            </>, <>cicloide arrivata</>)}</text>}
          </>}
        </svg>
      </div>

      {/* One line, because the picture is drawn upside down on purpose.
          Without it the reader meets a height of 2R in the question and a dip
          on the graph, and has to decide which of the two is lying. */}
      <div style={{padding:"0.5rem 1.2rem",
        background:dark?"rgba(192,48,80,0.1)":"rgba(192,48,80,0.11)",
        borderTop:"1px solid rgba(192,48,80,0.15)",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
        Drawn hanging: the wheel runs along <b style={{color:TXT("#c03050", dark)}}>the track</b> and the arch
        drops below it, because the question Bernoulli asked is about falling. So y counts how far
        the marked point has got <em>away from the track</em>, not how high it is.
      </>, <>Disegnata appesa: la ruota corre lungo <b style={{color:TXT("#c03050", dark)}}>il binario</b> e l'arco scende sotto, perché la domanda di Bernoulli riguarda la caduta. Quindi y conta quanto il punto segnato si è <em>allontanato dal binario</em>, non quanto è alto.</>)}</div>

      {/* Controls */}
      <div style={{padding:"0.65rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:"1px solid rgba(192,48,80,0.15)"}}>
        <div style={{display:"flex",gap:"0.6rem",alignItems:"center",flexWrap:"wrap",marginBottom:"0.45rem"}}>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{minHeight:44,padding:"0.4rem 0.9rem",borderRadius:6,border:"none",cursor:"pointer",
              background:"#c03050",color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"1.03rem",fontWeight:700}}>
            {playing?tr("⏸ pause", "⏸ pausa"):tr("▶ play", "▶ avvia")}
          </motion.button>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            onClick={()=>setShowLine(v=>!v)}
            style={{padding:"0.4rem 0.9rem",borderRadius:6,cursor:"pointer",
              background:showLine?"#a09050":"transparent",
              border:`1.5px solid ${showLine?"#a09050":"rgba(160,144,80,0.4)"}`,
              color:TXT(showLine?"#fff":"#a09050", dark),fontFamily:"'DM Mono',monospace",
              fontSize:"1.03rem",fontWeight:700,transition:"all 0.18s"}}>
            {showLine?tr("Hide", "Nascondi"):tr("Show", "Mostra")}{tr(<> straight ramp
          </>, <> rampa dritta</>)}</motion.button>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            animate={raceOn?{}:{boxShadow:["0 0 0 0 #c0305000","0 0 0 8px #c0305022","0 0 0 0 #c0305000"]}}
            transition={{boxShadow:{duration:2.2,repeat:Infinity,ease:"easeInOut"}}}
            onClick={startRace}
            style={{padding:"0.4rem 0.9rem",borderRadius:6,border:"none",cursor:"pointer",
              background:"#c03050",color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.93rem",fontWeight:800,letterSpacing:"0.04em"}}>
            🏁 {raceOn?tr("Race again", "Corri di nuovo"):tr("Race them", "Falle correre")}
          </motion.button>
        </div>

        {/* The payoff lives here: two clocks that fill as the beads fall,
            each in its own bead's colour. */}
        {raceOn&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.55rem"}}>
          {[
            {col:"#c03050",name:tr("cycloid", "cicloide"),arrive:TAU_CYC,clock:Math.min(raceTau,TAU_CYC)},
            {col:"#a09050",name:tr("straight ramp", "rampa dritta"),arrive:TAU_LINE,clock:raceTau},
          ].map(({col,name,arrive,clock})=>(
            <div key={name} style={{borderRadius:12,padding:"0.45rem 0.7rem",
              border:`2px solid ${col}`,background:dark?`${col}18`:`${col}0d`,textAlign:"center"}}>
              {/* These two clocks are the payoff of the whole slide, so the
                  name and the state are readable too, not only the
                  number. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:700}}>{name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:TXT(col, dark),fontWeight:800,lineHeight:1.2}}>{clock.toFixed(2)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:TXT(col, dark),fontWeight:700,opacity:0.85}}>{clock>=arrive?tr("✓ arrived", "✓ arrivata"):tr("falling", "in caduta")}</div>
            </div>
          ))}
        </motion.div>}
        {raceDone&&<motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}}
          transition={{type:"spring",stiffness:320,damping:18}}
          style={{textAlign:"center",borderRadius:12,padding:"0.5rem 0.8rem",marginBottom:"0.55rem",
            border:"2px solid #c03050",background:dark?"rgba(192,48,80,0.18)":"rgba(192,48,80,0.11)",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
          🏁 The longer, deeper path got there first.
        </>, <>🏁 Il percorso più lungo e più profondo è arrivato prima.</>)}</motion.div>}

        <TScrub dark={dark} value={t} min={0} max={maxT} step={0.01} accent="#c03050" pulse
          ariaLabel={tr("the parameter t", "il parametro t")} valueText={`t = ${t.toFixed(2)}`}
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={"#c03050"}>{tr(<>Roll it</>, <>Fallo rotolare</>)}</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT("#c03050", dark),
            background:dark?"rgba(192,48,80,0.18)":"rgba(192,48,80,0.1)",padding:"0.2rem 0.7rem",borderRadius:6}}>t = {t.toFixed(2)}</span>
        </div>
        {/* The race has a button and two clocks; this says what the result
            settles. */}
      </div>
    </motion.div>

    {/* The corners are explained above this gate, so the button named
        something the reader had already read. What it actually opens is the
        brachistochrone argument. */}
      </>},
      {cue:tr("Why going down more first makes you faster", "Perché scendere di più all'inizio ti rende più veloce"), node:<>
    {/* One lead line, then the two halves of the reason as their own cards,
        colour-matched to the two racing beads. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>
        {tr(<><strong style={{color:TXT("#c03050", dark)}}>Going down more first makes you faster overall.</strong></>, <><strong style={{color:TXT("#c03050", dark)}}>Scendere di più all'inizio ti rende più veloce nel complesso.</strong></>)}
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          {col:"#c03050",who:tr("the cycloid", "la cicloide"),why:tr("dips steeply at once, so gravity has the bead moving fast before most of the journey, then flattens out.", "scende subito ripida, così la gravità fa andare veloce la perlina prima della maggior parte del viaggio, poi si appiattisce.")},
          {col:"#a09050",who:tr("the straight ramp", "la rampa dritta"),why:tr("spends its first stretch barely accelerating, and never gets that time back.", "passa il primo tratto quasi senza accelerare, e quel tempo non lo recupera mai.")},
        ].map(({col,who,why})=>(
          <div key={who} style={{borderLeft:`4px solid ${col}`,paddingLeft:"0.9rem",
            padding:"0.5rem 0.9rem 0.5rem 0.9rem",borderRadius:"0 10px 10px 0",
            background:dark?`${col}12`:`${col}08`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
            <strong style={{color:TXT(col, dark)}}>{who}</strong> {why}
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,
        lineHeight:1.8,marginTop:"0.55rem"}}>{tr(<>
        This is the <em>brachistochrone problem</em>, from the Greek for “shortest time”.
      </>, <>È il <em>problema della brachistocrona</em>, dal greco "tempo più breve".</>)}</div>
    </div>

    {/* This card is a drop the reader sets up, calls and then watches, rather
        than a statement of the equal-time result. The prose explains what has
        just happened instead of announcing it in advance. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 8px 30px ${pal.sand}22`:`0 6px 22px ${pal.sand}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>{tr(<>
          The property nobody mentions
        </>, <>La proprietà di cui nessuno parla</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Same arch. Three beads, three heights, let go at the same instant.
        </>, <>Stesso arco. Tre perline, tre altezze, lasciate andare nello stesso istante.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.65rem"}}>{tr(<>
          The <b style={{color:TXT("#7050d0", dark)}}>purple</b> bead is pinned just under the track and
          the <b style={{color:pal.sageT}}>green</b> one nearly at the bottom, so one of them has
          almost the whole arch to cover and the other barely any of it. The
          <b style={{color:TXT("#c03050", dark)}}> crimson</b> bead is yours: put it anywhere between them.
        </>, <>La perlina <b style={{color:TXT("#7050d0", dark)}}>viola</b> è fissata appena sotto il binario e quella <b style={{color:pal.sageT}}>verde</b> quasi in fondo, quindi una ha quasi tutto l'arco da percorrere e l'altra quasi niente. La perlina<b style={{color:TXT("#c03050", dark)}}> cremisi</b> è tua: mettila dove vuoi tra le due.</>)}</div>

        {/* This figure is the control: the crimson bead is placed by dragging
            on the arch itself, which is why it cannot be role="img" as well.
            A slider makes its whole subtree presentational, so the one label
            has to carry the picture AND the thing the arrow keys do, in that
            order, because a reader needs to know what they are moving before
            being told how far along it sits. */}
        <svg ref={svgRef} viewBox={`0 0 ${W2} ${H2}`} width="100%"
          {...sliderKeys({value:relT,min:REL_MIN,max:REL_MAX,step:0.05,onChange:keyRel,disabled:dropping})}
          {...sliderAria({value:relT,min:REL_MIN,max:REL_MAX,disabled:dropping,
            label:tr(`Release point of your bead on the hanging cycloid arch, moved with the arrow keys. The arch hangs below a horizontal track, a ring marks the lowest point all three beads are headed for, and the other two releases stay marked on it: a purple one high up near the start and a green one low down near the bottom.${dropping?" The three beads are sliding now.":settled?" All three have landed.":""}`, `Punto di partenza della tua perlina sull'arco di cicloide appeso, spostato con i tasti freccia. L'arco pende sotto un binario orizzontale, un anello segna il punto più basso verso cui vanno tutte e tre le perline, e le altre due partenze restano segnate: una viola in alto vicino all'inizio e una verde in basso vicino al fondo.${dropping?" Le tre perline stanno scivolando.":settled?" Sono arrivate tutte e tre.":""}`),
            valueText:tr(`${Math.round(relDrop*100)} per cent of the way down to the lowest point`, `al ${Math.round(relDrop*100)} per cento della discesa verso il punto più basso`)})}
          onPointerDown={grabRel} onPointerMove={moveRel} onPointerUp={endRel} onPointerCancel={endRel}
          style={{display:"block",touchAction:"none",borderRadius:12,marginBottom:"0.6rem",
            cursor:dropping?"default":"grab",
            background:dark?"rgba(0,0,0,0.26)":"#fbf7ee"}}>
          <line x1={4} y1={oy2} x2={W2-4} y2={oy2} stroke={pal.ink2} strokeWidth={2} opacity={0.45}/>
          <polyline points={arch2.join(" ")} fill="none" stroke={pal.ink2} strokeWidth={3} opacity={0.6}/>
          <circle cx={botX} cy={botY} r={11} fill="none" stroke={pal.sandT} strokeWidth={2.5} opacity={0.85}/>
          {/* Release heights stay marked after the beads have left them, so
              the picture keeps saying how unequal the three starts were. */}
          {lanes.map(l=>(
            <g key={`rel-${l.key}`}>
              <line x1={cx2(l.t0)} y1={oy2} x2={cx2(l.t0)} y2={cyy2(l.t0)}
                stroke={l.col} strokeWidth={1.5} strokeDasharray="3,3" opacity={0.5}/>
              <circle cx={cx2(l.t0)} cy={cyy2(l.t0)} r={10} fill="none"
                stroke={l.col} strokeWidth={2} opacity={0.5}/>
            </g>
          ))}
          {lanes.map(l=>(
            <circle key={`bead-${l.key}`} cx={laneNow(l).x} cy={laneNow(l).y} r={7}
              fill={l.col} stroke={dark?"#0e0a08":"#fbf7ee"} strokeWidth={2.5}/>
          ))}
          {!placed&&!dropping&&(
            <motion.circle initial={{opacity:0.85,strokeWidth:2}} cx={cx2(relT)} cy={cyy2(relT)} r={14} fill="none" stroke="#c03050"
              animate={{opacity:[0.85,0.1,0.85],strokeWidth:[2,5,2]}}
              transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}/>
          )}
          {/* Two rings round the green bead that is sitting on top of the
              other two: three colours on one spot, so the stack cannot be
              mistaken for a single bead. Radii stop at 15 because the bottom
              is at y = 104 in a 120-tall viewBox. */}
          {settled&&falls&&!dropping&&dropTau>0&&[15,11].map((rr,i)=>(
            <circle key={rr} cx={botX} cy={botY} r={rr} fill="none" strokeWidth={2.5} opacity={0.95}
              stroke={["#7050d0","#c03050"][i]}/>
          ))}
        </svg>

        {!placed&&<div style={{marginBottom:"0.7rem"}}>
          <DoPill dark={dark} col={"#c03050"}>{tr(<>Drag the crimson bead</>, <>Trascina la perlina cremisi</>)}</DoPill>
        </div>}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.55rem"}}>{tr(<>
          Let go of all three at once. Which one reaches the ring at the bottom first?
        </>, <>Lasciale andare tutte e tre insieme. Quale arriva per prima all'anello in fondo?</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
          gap:"0.55rem",marginBottom:"0.7rem"}}>
          {CALLS.map(({k,col,label})=>{
            const on=call===k
            const lock=!!falls||settled
            const right=settled&&k==="tie"
            const wrong=settled&&on&&k!=="tie"
            const c=right?pal.sageT:wrong?"#A32D2D":on?col:pal.bdr
            return(
              <motion.button key={k} whileHover={lock?{}:{y:-2}} whileTap={lock?{}:{scale:0.97}}
                onClick={()=>{if(!lock)setCall(k)}}
                style={{padding:"0.75rem 0.85rem",borderRadius:12,cursor:lock?"default":"pointer",
                  border:`2.5px solid ${c}`,textAlign:"left",lineHeight:1.35,
                  background:on||right?(dark?`${c}22`:`${c}12`):pal.card,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
                {label}
              </motion.button>
            )
          })}
        </div>

        {!settled&&(
          <motion.button whileHover={dropReady?{y:-2,scale:1.01}:{}} whileTap={dropReady?{scale:0.98}:{}}
            onClick={()=>{if(dropReady)dropThem()}} disabled={!dropReady}
            style={{width:"100%",padding:"0.9rem",borderRadius:12,border:"none",
              // Same as the commit buttons in Logarithms and Integrals: the
              // label while this is off is the instruction ("Place your bead
              // first"), so it carries the dimming as a colour rather than
              // as an opacity stacked on top of one.
              cursor:dropReady?"pointer":"default",
              background:dropReady?pal.sandT:pal.bdr,
              color:dropReady?TXT("#fff", dark):mutedText(dark),
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800}}>
            {dropping?"falling…":!placed?tr("Place your bead first", "Prima piazza la tua perlina"):!call?tr("Now call it", "Ora dillo"):tr("Commit and let go", "Impegnati e lasciale andare")}
          </motion.button>
        )}

        {falls&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"0.4rem",margin:"0.7rem 0 0"}}>
            {lanes.map(l=>{
              const clock=Math.min(dropTau,l.f.tau)
              return(
                <div key={l.key} style={{borderRadius:12,padding:"0.4rem 0.3rem",textAlign:"center",
                  border:`2px solid ${l.col}`,background:dark?`${l.col}18`:`${l.col}0d`}}>
                  {/* Three clocks whose agreeing is the single strangest fact
                      on the slide, so the bead each one belongs to and its
                      state are readable rather than the smallest text
                      anywhere in the module. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:TXT(l.col, dark),fontWeight:700}}>{l.short}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                    color:TXT(l.col, dark),fontWeight:800,lineHeight:1.2}}>{clock.toFixed(2)}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:TXT(l.col, dark),fontWeight:700,opacity:0.85}}>
                    {clock>=l.f.tau?tr("✓ home", "✓ arrivata"):dropTau>0?tr("falling", "in caduta"):tr("ready", "pronta")}
                  </div>
                </div>
              )
            })}
          </motion.div>
        )}

        {settled&&(
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.8rem",padding:"1rem 1.05rem",borderRadius:16,
              border:`2px solid ${tieOk?pal.sage:"#A32D2D"}`,
              background:tieOk?(dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.11)")
                :(dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.11)"),
              display:"flex",flexDirection:"column",gap:"0.7rem"}}>
            <Coach mood={tieOk?"correct":"wrong"} size={36} showBubble autoSpeak dark={dark}
              message={tieOk
                ?tr("A dead heat, and you called it before the beads moved.", "Un arrivo alla pari, e l'avevi detto prima che le perline si muovessero.")
                :tr("Neither of them won it. All three clocks stopped on the same number.", "Nessuna delle due l'ha vinta. Tutti e tre gli orologi si sono fermati sullo stesso numero.")}/>
            {result&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.3rem,5.2vw,1.8rem)",
              fontWeight:900,color:pal.ink,textAlign:"center",padding:"0.6rem 0.4rem",
              borderRadius:12,background:dark?"rgba(0,0,0,0.24)":"rgba(255,255,255,0.72)",
              border:`2px solid ${pal.bdr}`}}>
              {result.high.toFixed(2)} = {result.mine.toFixed(2)} = {result.low.toFixed(2)}
            </div>}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
              Start higher and you have further to travel, so you should lose. But start higher and
              you are also further above the bottom, so gravity has longer to work on you and you
              are moving faster at every depth the three beads share, so you should win. On a ramp
              one of those effects beats the other; on a circle one of them beats the other. On
              <b style={{color:pal.sandT}}> this</b> curve they cancel, at every point, so what
              is left is the same clock whatever height you let go from.
            </>, <>Parti più in alto e hai più strada da fare, quindi dovresti perdere. Ma parti più in alto e sei anche più in alto rispetto al fondo, quindi la gravità ha più tempo per lavorare su di te e vai più veloce a ogni profondità che le tre perline condividono, quindi dovresti vincere. Su una rampa uno dei due effetti batte l'altro; su una circonferenza uno dei due batte l'altro. Su<b style={{color:pal.sandT}}> questa</b> curva si annullano, in ogni punto, quindi quello che resta è lo stesso orologio da qualunque altezza tu parta.</>)}</div>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
              Huygens had that in 1659, nearly forty years before Bernoulli’s challenge, and he
              wanted it for a clock: <strong style={{color:pal.warmT}}>a pendulum whose period does not drift as the swing dies away</strong>.
              He got one by forcing the bob onto a cycloid instead of a circle.
            </>, <>Huygens lo sapeva nel 1659, quasi quarant'anni prima della sfida di Bernoulli, e lo voleva per un orologio: <strong style={{color:pal.warmT}}>un pendolo il cui periodo non cambia mentre l'oscillazione si spegne</strong>. Ne ottenne uno costringendo il peso su una cicloide invece che su una circonferenza.</>)}</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(205px, 100%), 1fr))",gap:"0.5rem"}}>
              {[
                {col:"#c03050",h:tr("brachistochrone", "brachistocrona"),b:tr("fastest descent between two points, the race you ran above", "discesa più rapida tra due punti, la gara che hai fatto qui sopra")},
                {col:pal.sandT,h:tr("tautochrone", "tautocrona"),b:tr("time to the bottom independent of where you start, the drop you just ran", "tempo fino al fondo indipendente da dove parti, la discesa che hai appena fatto")},
              ].map(({col,h,b})=>(
                <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
                  border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                    letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{h}</div>
                  <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
                </div>
              ))}
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
              Two different questions, one curve answering both. If you doubt the second one, move
              your bead and drop again: the crimson clock will not budge.
            </>, <>Due domande diverse, una curva che risponde a entrambe. Se dubiti della seconda, sposta la tua perlina e lasciala di nuovo: l'orologio cremisi non si muoverà.</>)}</div>
            <motion.button whileHover={dropping?{}:{y:-2}} whileTap={dropping?{}:{scale:0.97}}
              onClick={()=>{if(!dropping)dropThem()}} disabled={dropping}
              style={{alignSelf:"center",padding:"0.7rem 1.7rem",borderRadius:12,border:"none",
                cursor:dropping?"default":"pointer",background:whiteOn(pal.sandT),color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
                opacity:dropping?0.5:1}}>
              {dropping?"falling…":tr("Move it and drop again", "Spostala e lasciala di nuovo")}
            </motion.button>
          </motion.div>
        )}
      </div>
    </div>

    {/* The pair leads, the given t is a chip, and the question asks for a
        named thing rather than where the point is, so the ask is not left
        last and in the same weight as everything else. */}
    <MCQ dark={dark}
      topic={tr("Reading the top of the arch", "Leggere la cima dell'arco")}
      accent={"#c03050"}
      /* predict: the takeaway is that a cycloid point can be read as ride
         plus spin rather than substituted blind, so the ask is to call it
         before touching the equations. */
      flavour="predict"
      coachTip={tr("t is doing two jobs: the angle turned and the road unrolled. Where is the hub? Then where is the rim on it?", "t fa due lavori: l'angolo girato e la strada srotolata. Dov'è il mozzo? E poi dov'è il bordo rispetto a lui?")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:TXT("#c03050", dark),lineHeight:1.2,marginBottom:"0.5rem",
          display:"flex",flexWrap:"wrap",justifyContent:"center",gap:"0.15rem 1.2rem"}}>
          {tr(<><span style={{whiteSpace:"nowrap"}}>x = R(t − sin t)</span>
          <span style={{whiteSpace:"nowrap"}}>y = R(1 − cos t)</span></>, <><span style={{whiteSpace:"nowrap"}}>x = R(t − sin t)</span><span style={{whiteSpace:"nowrap"}}>y = R(1 − cos t)</span></>)}</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["at t = π",tr("half a rotation", "mezzo giro")].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Where has the wheel put the <b style={{color:TXT("#c03050", dark)}}>marked rim point</b>?
        </>, <>Dove ha messo la ruota il <b style={{color:TXT("#c03050", dark)}}>punto segnato sul bordo</b>?</>)}</div>
      </>}
      /* The options state positions against the track, which is true
         whichever way the picture is turned, and the graph on this slide
         hangs. */
      /* Option balance: every option carries one clause, so the correct one
         is not the longest on the grid. The other half of it is the last
         step of the explanation. */
      options={[
        tr("(πR, 2R) : a full diameter clear of the track", "(πR, 2R) : un diametro intero sopra il binario"),
        tr("(0, 0) : back at the start", "(0, 0) : di nuovo alla partenza"),
        tr("(2πR, 0) : at the end of one full rotation", "(2πR, 0) : alla fine di un giro completo"),
        tr("(πR, 0) : back on the track", "(πR, 0) : di nuovo sul binario"),
      ]}
      wrongNotes={[
        null,
        tr("That is t = 0. By half a turn the wheel has already rolled forward by half its circumference.", "Questo è t = 0. A mezzo giro la ruota è già avanzata di metà della sua circonferenza."),
        tr("That is t = 2π, a whole turn. Half a turn is half the roll, and the marked point is at the top rather than back down on the track.", "Questo è t = 2π, un giro intero. Mezzo giro è metà del rotolamento, e il punto segnato è in cima invece che di nuovo giù sul binario."),
        tr("The forward roll is right at πR. The marked point began touching the track, so half a turn later it sits diametrically opposite, at height 2R.", "L'avanzamento è giusto, πR. Il punto segnato è partito toccando il binario, quindi mezzo giro dopo sta dalla parte diametralmente opposta, ad altezza 2R."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c03050"} steps={[
          <>{tr(<>The ride carries the centre to <strong>x = πR</strong>, and since <strong>sin π = 0</strong> the spin contributes nothing horizontally.</>, <>L'avanzamento porta il centro a <strong>x = πR</strong>, e siccome <strong>sin π = 0</strong> la rotazione non contribuisce niente in orizzontale.</>)}</>,
          <>{tr(<>Vertically, <strong>cos π = −1</strong>, so the offset flips from <strong>−R</strong> to <strong>+R</strong>.</>, <>In verticale, <strong>cos π = −1</strong>, quindi lo scostamento passa da <strong>−R</strong> a <strong>+R</strong>.</>)}</>,
          <>{tr(<>So y is <strong>2R</strong>: the point that started on the track is now a full diameter clear of it, at the very top of the arch.</>, <>Quindi y vale <strong>2R</strong>: il punto che era partito sul binario ora ne è distante un intero diametro, proprio in cima all'arco.</>)}</>,
        ]}/>
      </>}
      takeaway={<>{tr(<>Read every t on a cycloid as ride plus spin rather than substituting blind. Faster, and it is the only way to see where the cusps come from: at t = 0 and t = 2π the forward roll and the backward spin are exactly equal and opposite, so the point stops dead.</>, <>Leggi ogni t su una cicloide come avanzamento più rotazione invece di sostituire alla cieca. È più veloce, ed è l'unico modo per vedere da dove vengono le cuspidi: a t = 0 e t = 2π l'avanzamento in avanti e la rotazione all'indietro sono esattamente uguali e opposti, quindi il punto si ferma di colpo.</>)}</>}
      hint={tr("Leave the equations where they are and look at the wheel. Half a turn: how far has the hub got, and where on the rim is the mark now. Two separate questions, and the answer is the two of them added together.", "Lascia le equazioni dove sono e guarda la ruota. Mezzo giro: fin dove è arrivato il mozzo, e dove sta ora il segno sul bordo? Due domande separate, e la risposta è la loro somma.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("(πR, 0) puts the mark back on the road halfway through the turn. A rim point touches the road once per rotation, and half a turn is not that moment.", "(πR, 0) rimette il segno sulla strada a metà del giro. Un punto del bordo tocca la strada una volta per giro, e mezzo giro non è quel momento."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>(πR, 2R), the top of the arch.</b> One curve, written in two
        lines, that answers the fastest-descent question and the equal-time question at once, and
        neither answer would be reachable if you insisted on writing it as y = f(x).
      </>, <><b style={{color:pal.sageT}}>(πR, 2R), la cima dell'arco.</b> Una curva, scritta in due righe, che risponde insieme alla domanda della discesa più rapida e a quella del tempo uguale, e nessuna delle due risposte sarebbe raggiungibile se ti ostinassi a scriverla come y = f(x).</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("x=R(t−sint) y=R(1−cost) · ride + spin · brachistochrone · tautochrone", "x=R(t−sint) y=R(1−cost) · avanzamento + rotazione · brachistocrona · tautocrona")}/>
      <Next dark={dark} onClick={next} label={tr("Polar, and why it is the same thing →", "Le polari, e perché sono la stessa cosa →")}/>
    </motion.div>}
      </>},
    ]}/>
  </>
}

// ── S7: Polar coordinates ─────────────────────────────────────────────────────
function Par_S7({next,dark}){
  const pal=P(dark)
  const[t,setT]=useState(0)
  const[playing,setPlaying]=useState(true)
  const[ans,setAns]=useState(null)
  const ok=ans
  const tickRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Spiral r = θ/(2π): always positive, clear growth, no ambiguity
  const period=Math.PI*4
  const rFn=t=>t/(Math.PI*2)  // r grows from 0 to 2

  useEffect(()=>{
    if(!playing)return
    tickRef.current=setInterval(()=>setT(v=>{
      const n=v+0.018
      return n>=period?0:n
    }),30)
    return()=>clearInterval(tickRef.current)
  },[playing])

  // Only the live values are computed here. The diagram below builds its own
  // lcx/lcy/lsc, spiralPts and arcPts2 inside its IIFE, so a second ox/oy/sc
  // with a trail polyline and an angle arc at this level would be dead
  // arithmetic running on every one of the 33 frames a second this slide
  // ticks at.
  const r=rFn(t)
  const xNow=r*Math.cos(t), yNow=r*Math.sin(t)

  const xLabel=neg(xNow.toFixed(2)), yLabel=neg(yNow.toFixed(2)), rLabel=neg(r.toFixed(2))
  const tLabel=t.toFixed(2)

  // conversion formula for this t
  const xComputed=`${rLabel}·cos(${tLabel}) = ${xLabel}`
  const yComputed=`${rLabel}·sin(${tLabel}) = ${yLabel}`


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"thinking",eyebrow:"Coach Pi",text:tr("Polar coordinates were parametric equations the whole time, just wearing a different coat.", "Le coordinate polari erano equazioni parametriche da sempre, solo sotto un'altra veste.")}]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={"#7050d0"} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sand} size="0.94rem" track="0.12em">{tr(<>Polar → Parametric</>, <>Polari → Parametriche</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          Polar gives you a radius for every angle.<br/>
          <span style={{color:TXT(pal.sand, dark)}}>Parametric splits it into x and y.</span></>, <>Le polari ti danno un raggio per ogni angolo.<br/><span style={{color:TXT(pal.sand, dark)}}>Le parametriche lo dividono in x e y.</span></>)}
        </div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          A cycloid came off a rolling wheel, with t as the angle it had turned through. An
          angle driving a curve is precisely what polar coordinates do, so polar was parametric
          all along, and nobody said so.
        </>, <>Una cicloide è uscita da una ruota che rotola, con t come l'angolo di cui aveva girato. Un angolo che guida una curva è esattamente quello che fanno le coordinate polari, quindi le polari erano parametriche da sempre, e nessuno l'ha detto.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.85}}>{tr(<>
          In polar form a point is its <strong style={{color:pal.sandT}}>distance r</strong> from
          the origin plus its <strong style={{color:pal.sandT}}>angle θ</strong>. To convert,
          split r into a horizontal share and a vertical one, then rename θ as t:
        </>, <>In forma polare un punto è la sua <strong style={{color:pal.sandT}}>distanza r</strong> dall'origine più il suo <strong style={{color:pal.sandT}}>angolo θ</strong>. Per convertire, dividi r in una quota orizzontale e una verticale, poi rinomina θ come t:</>)}</div>
      </div>
    </motion.div>

    {/* The two conversion formulas are the slide, so they lead at hero size,
        each in the colour of the leg it names in the triangle below, with the
        live r sitting inside both. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{display:"flex",justifyContent:"center",flexWrap:"wrap",
        gap:"0.3rem 1.4rem",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:800,lineHeight:1.22,letterSpacing:"-0.02em"}}>
        {tr(<><span style={{color:pal.warmT}}>x = <span style={{color:pal.sandT}}>{rLabel}</span>·cos(t)</span>
        <span style={{color:TXT("#7050d0", dark)}}>y = <span style={{color:pal.sandT}}>{rLabel}</span>·sin(t)</span></>, <><span style={{color:pal.warmT}}>x = <span style={{color:pal.sandT}}>{rLabel}</span>·cos(t)</span><span style={{color:TXT("#7050d0", dark)}}>y = <span style={{color:pal.sandT}}>{rLabel}</span>·sin(t)</span></>)}
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink2,marginTop:"0.3rem"}}>
        ( <span style={{color:pal.warmT}}>{xLabel}</span>
        {", "}
        <span style={{color:TXT("#7050d0", dark)}}>{yLabel}</span> )
      </div>
    </motion.div>

    {/* The conversion is on screen at hero size; its consequence is stated
        here, and that consequence is the whole reason this slide sits inside
        a parametric module. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 8px 30px ${pal.sand}22`:`0 6px 22px ${pal.sand}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>{tr(<>
          What this actually buys you
        </>, <>Che cosa ci guadagni davvero</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Every polar curve is already a parametric one, for free.
        </>, <>Ogni curva polare è già una curva parametrica, gratis.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.75rem",
          background:dark?`${pal.sand}14`:`${pal.sand}09`,border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.3rem"}}>{tr(<>
            given any r = f(θ)
          </>, <>data qualunque r = f(θ)</>)}</div>
          <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:"0.2rem 1.4rem",
            fontFamily:"'Fraunces',serif",fontSize:"clamp(1.25rem, 5.4vw, 1.7rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            {tr(<><span style={{whiteSpace:"nowrap",color:pal.warmT}}>x = f(t)·cos t</span>
            <span style={{whiteSpace:"nowrap",color:TXT("#7050d0", dark)}}>y = f(t)·sin t</span></>, <><span style={{whiteSpace:"nowrap",color:pal.warmT}}>x = f(t)·cos t</span><span style={{whiteSpace:"nowrap",color:TXT("#7050d0", dark)}}>y = f(t)·sin t</span></>)}
          </div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
          No cleverness, no case-by-case work: rename θ as t and drop f into both slots. So{" "}
          <b style={{color:pal.sandT}}>every tool from the calculus slide works on every polar
          curve</b>, slope and arc length included. Polar has formulas of its own for both, but they
          are a second set to remember, and this way there is only one.
        </>, <>Niente furbizie, niente lavoro caso per caso: rinomina θ come t e metti f in entrambi i posti. Quindi <b style={{color:pal.sandT}}>ogni strumento della slide sul calcolo funziona su ogni curva polare</b>, pendenza e lunghezza d'arco comprese. Le polari hanno formule proprie per entrambe, ma sono un secondo gruppo da ricordare, e così ce n'è uno solo.</>)}</div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          You reach for polar when the natural description is “how far out, for the way I am
          facing”: petals, spirals, orbits, radar sweeps. Monstrous in Cartesian, one line in
          polar.
        </>, <>Ricorri alle polari quando la descrizione naturale è "quanto lontano, per la direzione in cui guardo": petali, spirali, orbite, la scansione di un radar. Mostruose in cartesiane, una riga in polari.</>)}</div>
      </div>
    </div>

      </>},
      {cue:tr("Watch the point and its two legs at once", "Guarda il punto e i suoi due cateti insieme"), node:<>
    {/* ── Main card: animation + live decomposition ── */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.sand}55`,
      boxShadow:dark?`0 8px 32px rgba(168,137,62,0.18)`:`0 6px 24px rgba(168,137,62,0.1)`}}>

      {/* Header */}
      <div style={{background:dark?"linear-gradient(135deg,#1a1408,#2e2010)":
        "linear-gradient(135deg,#5a3800,#8a6010)",
        padding:"0.75rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.45)",marginBottom:"0.12rem"}}>{tr(<>polar</>, <>polari</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:"#fff",fontWeight:700}}>r = θ / 2π</div>
        </div>
        <div style={{display:"flex",gap:"0.5rem"}}>
          <div style={{textAlign:"center",padding:"0.28rem 0.65rem",
            borderRadius:6,background:"rgba(255,255,255,0.1)"}}>
            {/* t and r are the two live values this slide is built to be
                watched for, so each chip carries its value well above its own
                label. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:"rgba(255,255,255,0.65)",marginBottom:"0.06rem"}}>t (= θ)</div>
            <motion.div key={t.toFixed(1)} initial={{scale:1.15}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:"#fff",fontWeight:800,lineHeight:1.15}}>{tLabel}</motion.div>
          </div>
          <div style={{textAlign:"center",padding:"0.28rem 0.65rem",
            borderRadius:6,background:"rgba(255,255,255,0.16)",
            boxShadow:`0 0 ${6+r*10}px rgba(255,208,96,${0.15+r*0.15})`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:"rgba(255,255,255,0.7)",marginBottom:"0.06rem"}}>{tr(<>radius r</>, <>raggio r</>)}</div>
            <motion.div key={rLabel} initial={{scale:1.22}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:TXT("#ffd060", dark),fontWeight:800,lineHeight:1.15}}>{rLabel}</motion.div>
          </div>
        </div>
      </div>

      {/* SVG: unit circle with decomposition triangle, full width */}
      <div style={{background:dark?"#100e08":"#fdf9f0"}}>
        {/* The three hero numbers above give r, t, x and y, so repeating them
            would be the slide read twice. What only the drawing has is the
            geometry that ties them: one slanted line out from the origin,
            split into the two legs the formulas name, and a circle of radius
            1 standing there to say how far out the spiral has got. */}
        <svg role="img" aria-label={tr(`A spiral growing outward from the origin, with the point at its tip resolved into a right triangle. The slanted side is the radius r, now ${rLabel}, drawn from the origin to the point at an angle of ${tLabel} radians, which is ${(t%(Math.PI*2)).toFixed(2)} radians after ${Math.floor(t/(Math.PI*2))} full turn${Math.floor(t/(Math.PI*2))===1?"":"s"}, and the small arc near the centre marks that leftover part, and it splits into a horizontal leg of ${say(xNow)} and a vertical leg of ${say(yNow)}, which are exactly x and y. A faint circle of radius 1 stands there for scale, and the spiral ${r<0.98?"is still inside it":r>1.02?"has already grown past it":"is crossing it right now"}.`, `Una spirale che cresce verso l'esterno dall'origine, con il punto in cima scomposto in un triangolo rettangolo. Il lato obliquo è il raggio r, ora ${rLabel}, tracciato dall'origine al punto con un angolo di ${tLabel} radianti, cioè ${(t%(Math.PI*2)).toFixed(2).replace(".", ",")} radianti dopo ${Math.floor(t/(Math.PI*2))} ${Math.floor(t/(Math.PI*2))===1?"giro completo":"giri completi"}, e il piccolo arco vicino al centro segna quella parte avanzata, e si divide in un cateto orizzontale di ${say(xNow)} e uno verticale di ${say(yNow)}, che sono esattamente x e y. Una circonferenza tenue di raggio 1 sta lì per dare la scala, e la spirale ${r<0.98?"ci sta ancora dentro":r>1.02?"l'ha già superata":"la sta attraversando proprio ora"}.`)}
          viewBox="0 0 300 220" width="100%" style={{display:"block"}}>
          {(()=>{
            const lcx=150, lcy=112, lsc=50

            const lpx=v=>lcx+v*lsc, lpy=v=>lcy-v*lsc
            const lx=r*Math.cos(t), ly=r*Math.sin(t)

            // Angle arc
            const tCapped=t%(Math.PI*2)
            const arcR2=30
            const arcPts2=Array.from({length:42},(_,i)=>{
              const tt=i/41*tCapped
              return`${(lcx+arcR2*Math.cos(tt)).toFixed(1)},${(lcy-arcR2*Math.sin(tt)).toFixed(1)}`
            }).join(" ")

            // The growing spiral traced so far, in this diagram's coordinates
            const spiralPts=Array.from({length:81},(_,i)=>{
              const tt=i/80*t
              const rr=rFn(tt)
              return`${lpx(rr*Math.cos(tt)).toFixed(1)},${lpy(rr*Math.sin(tt)).toFixed(1)}`
            }).join(" ")

            return<>
              {/* Axes */}
              <line x1={18} y1={lcy} x2={282} y2={lcy}
                stroke={dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.08)"} strokeWidth={1.5}/>
              {/* The vertical axis stops at 212 in a viewBox 220 tall;
                  running it to 226 cuts its last six units off against the
                  bottom edge. */}
              <line x1={lcx} y1={14} x2={lcx} y2={212}
                stroke={dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.08)"} strokeWidth={1.5}/>
              <text x={278} y={lcy-6} fontSize={12} fontFamily="DM Mono"
                fill={axisLabel(dark)}>x</text>
              <text x={lcx+5} y={18} fontSize={12} fontFamily="DM Mono"
                fill={axisLabel(dark)}>y</text>

              {/* r=1 reference circle */}
              <circle cx={lcx} cy={lcy} r={lsc}
                fill="none"
                stroke={dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.09)"}
                strokeWidth={2}/>

              {/* The spiral traced so far: r actually grows as t advances */}
              <polyline points={spiralPts} fill="none" stroke={pal.sand} strokeWidth={2} opacity={0.4}/>

              {/* Axis tick marks at ±1 */}
              {[-1,1].map(v=>[
                <line key={`xt${v}`} x1={lpx(v)} y1={lcy-5} x2={lpx(v)} y2={lcy+5}
                  stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1.5}/>,
                <text key={`xl${v}`} x={lpx(v)} y={lcy+18} fontSize={12}
                  fontFamily="DM Mono" fill={axisLabel(dark)}
                  textAnchor="middle">{v}</text>,
                <line key={`yt${v}`} x1={lcx-5} y1={lpy(v)} x2={lcx+5} y2={lpy(v)}
                  stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1.5}/>,
                <text key={`yl${v}`} x={lcx-10} y={lpy(v)+4} fontSize={12}
                  fontFamily="DM Mono" fill={axisLabel(dark)}
                  textAnchor="end">{v}</text>,
              ])}

              {/* ── Triangle ── */}
              {/* Hypotenuse r */}
              <line x1={lcx} y1={lcy} x2={lpx(lx)} y2={lpy(ly)}
                stroke={pal.sand} strokeWidth={3.5} strokeLinecap="round" opacity={0.9}/>
              {/* x leg, orange */}
              <line x1={lcx} y1={lcy} x2={lpx(lx)} y2={lcy}
                stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round" opacity={0.9}/>
              {/* y leg, purple */}
              <line x1={lpx(lx)} y1={lcy} x2={lpx(lx)} y2={lpy(ly)}
                stroke="#7050d0" strokeWidth={3.5} strokeLinecap="round" opacity={0.9}/>

              {/* Right angle marker */}
              {Math.abs(lx)>0.1&&Math.abs(ly)>0.1&&<rect
                x={lpx(lx)+(lx>0?-12:0)} y={lcy+(ly>0?-12:0)}
                width={12} height={12}
                fill="none" stroke="rgba(128,128,128,0.4)" strokeWidth={1.5}/>}

              {/* Angle arc + t label */}
              <polyline points={arcPts2}
                fill="none"
                stroke={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.35)"}
                strokeWidth={2}/>
              <text {...figHalo(dark?"#100e08":"#fdf9f0")}
                x={lcx+(arcR2+14)*Math.cos(tCapped/2)}
                y={lcy-(arcR2+14)*Math.sin(tCapped/2)+4}
                fontSize={14} fontFamily="DM Mono"
                fill={dark?"rgba(255,255,255,0.65)":"rgba(0,0,0,0.5)"}
                textAnchor="middle" fontWeight={700}>t</text>

              {/* No r label on the hypotenuse: r already appears in the
                  glowing header chip, in the growth bar and in both hero
                  equations, with the gold swatch in the legend below naming
                  the line. */}

              {/* Both readings used to sit beside the legs they measure,
                  which puts them in the tick columns whenever the point
                  passes near an axis: "x = -0.14" covered 70% of the "-1".
                  They read from the two bottom corners now, which the legs
                  never reach, and each keeps its leg's colour, which is what
                  says which reading belongs to which. */}
              <text x={6} y={214}
                fontSize={15} fontFamily="DM Mono"
                fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="start">
                x = {neg(lx.toFixed(2))}
              </text>
              <text x={294} y={214}
                fontSize={15} fontFamily="DM Mono"
                fill={TXT("#7050d0", dark)} fontWeight={700} textAnchor="end">
                y = {neg(ly.toFixed(2))}
              </text>

              {/* Moving point */}
              <circle cx={lpx(lx)} cy={lpy(ly)} r={13} fill={pal.sand} opacity={0.12}/>
              <circle cx={lpx(lx)} cy={lpy(ly)} r={8} fill={pal.sand}
                stroke={dark?"#100e08":"#fdf9f0"} strokeWidth={2.5}/>
            </>
          })()}

        </svg>
      </div>
      {/* Legend */}
      <div style={{display:"flex",gap:"1.2rem",justifyContent:"center",
        padding:"0.5rem 1rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.sand}18`}}>
        {[
          {col:pal.sand, label:tr("r = radius", "r = raggio")},
          {col:pal.warm, label:tr("x = r·cos(t)", "x = r·cos(t)")},
          {col:"#7050d0",label:tr("y = r·sin(t)", "y = r·sin(t)")},
        ].map(({col,label})=>(
          <div key={label} style={{display:"flex",gap:"0.45rem",alignItems:"center"}}>
            <div style={{width:24,height:4,borderRadius:2,background:col,flexShrink:0}}/>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(col, dark),fontWeight:700}}>{label}</span>
          </div>
        ))}
      </div>

      {/* Live computation strip */}
      <div style={{borderTop:`1px solid ${pal.sand}22`}}>
        {[
          {col:pal.warm,  label:"x(t)", formula:xComputed},
          {col:"#7050d0", label:"y(t)", formula:yComputed},
        ].map(({col,label,formula})=>(
          <div key={label} style={{padding:"0.45rem 1.1rem",
            display:"flex",gap:"0.8rem",alignItems:"baseline",
            borderBottom:`1px solid ${col}18`,
            background:dark?`${col}08`:`${col}05`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(col, dark),fontWeight:700,minWidth:42}}>{label} =</div>
            <motion.div key={formula} initial={{opacity:0.6}} animate={{opacity:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),letterSpacing:"0.01em"}}>{formula}</motion.div>
          </div>
        ))}
      </div>

      {/* Growth bar: r climbing from 0 toward its max as t advances */}
      <div style={{padding:"0.5rem 1.1rem 0",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)"}}>
        <div style={{display:"flex",justifyContent:"space-between",
          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:pal.ink2,marginBottom:"0.25rem"}}>
          {tr(<><span>r grows with t</span>
          <span style={{color:pal.sandT,fontWeight:800}}>r = {rLabel}</span></>, <><span>r cresce con t</span><span style={{color:pal.sandT,fontWeight:800}}>r = {rLabel}</span></>)}
        </div>
        <div style={{height:6,borderRadius:2,overflow:"hidden",
          background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)"}}>
          <motion.div animate={{width:`${Math.min(100,(r/2)*100)}%`}}
            transition={{type:"spring",stiffness:120,damping:20}}
            style={{height:"100%",borderRadius:2,
              background:`linear-gradient(90deg,${pal.sand},#ffd060)`}}/>
        </div>
      </div>

      {/* Controls: drive the spiral yourself, or let it auto-animate */}
      <div style={{padding:"0.55rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)"}}>
        <div style={{display:"flex",gap:"0.65rem",alignItems:"center",marginBottom:"0.55rem"}}>
          <motion.button whileHover={{scale:1.05,y:-1}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{padding:"0.4rem 1rem",borderRadius:6,border:"none",
              cursor:"pointer",background:pal.sandF,color:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,flexShrink:0,
              boxShadow:`0 3px 12px ${pal.sand}44`}}>
            {playing?tr("⏸ pause", "⏸ pausa"):tr("▶ animate", "▶ anima")}
          </motion.button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.5}}>{tr(<>
            As t grows, <span style={{color:pal.sandT,fontWeight:700}}>r grows with it</span>,
            and the two legs stretch to match.
          </>, <>Mentre t cresce, <span style={{color:pal.sandT,fontWeight:700}}>r cresce con lui</span>, e i due cateti si allungano di conseguenza.</>)}</div>
        </div>
        <TScrub dark={dark} value={t} min={0} max={period} step={0.01} accent={pal.sand} pulse
          ariaLabel={tr("the parameter t", "il parametro t")} valueText={`t = ${t.toFixed(2)}`}
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.5rem"}}>
          <DoPill dark={dark} col={pal.sand}>{tr(<>Drag t</>, <>Trascina t</>)}</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.sandT,
            background:dark?"rgba(168,137,62,0.18)":"rgba(168,137,62,0.1)",padding:"0.2rem 0.7rem",borderRadius:6}}>t = {tLabel}</span>
        </div>
        {/* A spiral to scrub, and a line saying what scrubbing it
            demonstrates. */}
      </div>
    </div>

      </>},
      {cue:tr("The same rule, for any curve", "La stessa regola, per qualunque curva"), node:<>
    {/* ── The rule generalised ── */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.bdr}`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.03)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.ink2,fontWeight:800,textTransform:"uppercase",
          letterSpacing:"0.1em",marginBottom:"0.35rem"}}>{tr(<>Three polar curves, converted</>, <>Tre curve polari, convertite</>)}</div>
        {/* A lead line for three identical-looking rows, so the reader is
            told what to notice about them. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.68,marginBottom:"0.6rem"}}>{tr(<>
          Notice that the left column is the only thing changing. Whatever sits there gets copied
          into both slots on the right, <b style={{color:pal.sandT}}>untouched</b>.
        </>, <>Nota che la colonna di sinistra è l'unica cosa che cambia. Quello che ci sta viene copiato in entrambi i posti a destra, <b style={{color:pal.sandT}}>intatto</b>.</>)}</div>
        {/* 130px plus two equal columns leaves each equation about 82px on a
            phone, and "x = cos(2t)·cos(t)" needs twice that, so the right
            half of every conversion was cut off inside a card that clips.
            Below 620px the row becomes one column and each equation gets the
            full width. A media query cannot be written in an inline style,
            so the row carries a class. */}
        <style>{`
          .pm-polar { display:grid; grid-template-columns:130px 1fr 1fr;
                      gap:0.5rem; align-items:center; }
          .pm-polar > * { min-width:0; overflow-wrap:anywhere; }
          @media (max-width:620px) {
            .pm-polar { grid-template-columns:1fr; gap:0.3rem; }
          }
        `}</style>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {polar:"r = θ",       paramX:"x = t·cos(t)",          paramY:"y = t·sin(t)",          col:pal.warm},
            {polar:"r = cos(2θ)", paramX:tr("x = cos(2t)·cos(t)", "x = cos(2t)·cos(t)"),    paramY:tr("y = cos(2t)·sin(t)", "y = cos(2t)·sin(t)"),    col:pal.sage},
            {polar:"r = 1−cos θ", paramX:tr("x = (1−cos t)·cos(t)", "x = (1−cos t)·cos(t)"), paramY:tr("y = (1−cos t)·sin(t)", "y = (1−cos t)·sin(t)"), col:"#7050d0"},
          ].map(({polar,paramX,paramY,col},i)=>(
            <div key={i} className="pm-polar" style={{
              padding:"0.75rem 0.85rem",borderRadius:12,
              background:dark?`${col}0d`:`${col}08`,
              border:`1px solid ${col}30`}}>
              {/* The whole table is equations, and the polar column the lead
                  line points at is the largest of the three rather than the
                  smallest. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:TXT(col, dark),fontWeight:800}}>{polar}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:pal.warmT,fontWeight:700}}>{paramX}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT("#7050d0", dark),fontWeight:700}}>{paramY}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
      </>},
    ]}/>

    {/* The polar equation leads, with the observation that makes it easy,
        that r does not mention θ at all, sitting beside it as a chip. */}
    <MCQ dark={dark}
      topic={tr("Converting a polar equation", "Convertire un'equazione polare")}
      accent={pal.sand}
      /* trap: x=cos(3t), y=sin(3t) is the near miss the explanation already
         names, and it is the one people reach for. */
      flavour="trap"
      coachTip={tr("Attached to r or attached to the angle, that number does completely different work. Which is it on here?", "Attaccato a r o attaccato all'angolo, quel numero ha un ruolo del tutto diverso. Qui dov'è?")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.2,marginBottom:"0.5rem"}}>r = 3</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[tr("the same distance out, whichever way you face", "la stessa distanza, da qualunque parte guardi")].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Which <b style={{color:pal.sandT}}>parametric pair</b> is this?
        </>, <>Quale <b style={{color:pal.sandT}}>coppia parametrica</b> è questa?</>)}</div>
      </>}
      /* Four bare pairs, which is also what the question asks for. An option
         carrying its own justification would make the pick a reading task. */
      options={[
        tr("x(t)=3cos(t), y(t)=3sin(t)", "x(t)=3cos(t), y(t)=3sin(t)"),
        "x(t)=3t, y(t)=3t",
        tr("x(t)=cos(3t), y(t)=sin(3t)", "x(t)=cos(3t), y(t)=sin(3t)"),
        "x(t)=3, y(t)=3",
      ]}
      wrongNotes={[
        null,
        tr("That is a straight line out through the origin: both coordinates grow together for ever and nothing brings the point back round.", "Quella è una retta che esce dall'origine: entrambe le coordinate crescono insieme per sempre e niente riporta indietro il punto."),
        tr("Radius 1, travelled three times as fast. The 3 is inside the angle, so it changes the speed and not the distance out.", "Raggio 1, percorso tre volte più veloce. Il 3 sta dentro l'angolo, quindi cambia la velocità e non la distanza."),
        tr("That is a single point standing still at (3, 3). Nothing varies with t at all.", "Questo è un solo punto fermo in (3, 3). Niente varia con t."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula={tr("x = 3cos(t),  y = 3sin(t)", "x = 3cos(t),  y = 3sin(t)")}
          caption={<>{tr(<>Drop <strong>f(t) = 3</strong> into both slots. The gold hypotenuse keeps a fixed length
            of 3 while the angle sweeps, so the point traces a circle of radius 3.</>, <>Metti <strong>f(t) = 3</strong> in entrambi i posti. L'ipotenusa dorata tiene una lunghezza fissa di 3 mentre l'angolo gira, quindi il punto traccia una circonferenza di raggio 3.</>)}</>}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("The near miss", "Quella che ci va vicino")}>
          {tr(<><strong>x=cos(3t), y=sin(3t)</strong> puts the 3 inside the angle instead of on the radius: a unit
          circle driven three times as fast, a completely different journey round a completely different circle.
        </>, <><strong>x=cos(3t), y=sin(3t)</strong> mette il 3 dentro l'angolo invece che sul raggio: una circonferenza unitaria percorsa tre volte più veloce, un viaggio del tutto diverso attorno a una circonferenza del tutto diversa.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Where a number sits changes what it does. Multiplying the trig function scales the radius, multiplying the angle inside it scales the speed, and the two are never interchangeable.</>, <>Dove sta un numero cambia quello che fa. Moltiplicare la funzione trigonometrica scala il raggio, moltiplicare l'angolo dentro di essa scala la velocità, e le due cose non sono mai intercambiabili.</>)}</>}
      hint={tr("r = 3 is still a function of the angle. It just refuses to listen to it. Feed that 3 into both slots of the table above and read off what comes out, then go to the options.", "r = 3 è comunque una funzione dell'angolo. Solo che si rifiuta di ascoltarlo. Metti quel 3 in entrambi i posti della tabella qui sopra e leggi che cosa viene, poi vai alle opzioni.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("x = cos(3t), y = sin(3t) never gets further than 1 from the origin, whatever t does. Work out √(x²+y²) for that pair and compare it with the 3 you were given.", "x = cos(3t), y = sin(3t) non va mai più lontano di 1 dall'origine, qualunque cosa faccia t. Calcola √(x²+y²) per quella coppia e confrontalo con il 3 che ti è stato dato."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        <ExBeats dark={dark} accent={pal.sage} beats={[
          {k:tr("The triangle at every angle", "Il triangolo a ogni angolo"), read:<>{tr(<><b style={{color:pal.sageT}}>r is the
            hypotenuse</b>, cos(t) takes its horizontal share and sin(t) its vertical share. That
            triangle is present at every angle, so polar-to-parametric is not a conversion to
            learn, it is the triangle being named.</>, <><b style={{color:pal.sageT}}>r è l'ipotenusa</b>, cos(t) ne prende la quota orizzontale e sin(t) quella verticale. Quel triangolo c'è a ogni angolo, quindi passare dalle polari alle parametriche non è una conversione da imparare, è il triangolo chiamato per nome.</>)}</>},
          {k:tr("And when the radius goes negative", "E quando il raggio diventa negativo"), read:<>{tr(<>The pair needs no special case: both
            coordinates flip with it and the point steps out on the opposite side, which is how
            one rising and falling radius draws a whole flower.</>, <>La coppia non ha bisogno di casi speciali: entrambe le coordinate cambiano segno con lui e il punto finisce dalla parte opposta, ed è così che un solo raggio che sale e scende disegna un fiore intero.</>)}</>},
          {k:tr("Either way", "In ogni caso"), read:<>{tr(<>No polar curve is out of reach of the calculus you already
            have.</>, <>Nessuna curva polare è fuori dalla portata dell'analisi che hai già.</>)}</>},
        ]}/>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("r=f(θ) → x=f(t)cos t, y=f(t)sin t · the triangle at every angle · polar is parametric", "r=f(θ) → x=f(t)cos t, y=f(t)sin t · il triangolo a ogni angolo · le polari sono parametriche")}/>
      <Next dark={dark} onClick={next} label={tr("Everything that moves →", "Tutto ciò che si muove →")}/>
    </motion.div>}
  </>
}

// ── S8: Applications ─────────────────────────────────────────────────────────
function Par_S8({next,dark}){
  // At 320 this frame lands on a card narrow enough that the labels fell
  // under the 11.5px floor. figPx asks for a size on screen, so every wider
  // reading is held exactly where it was and only the narrow phone grows.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  // Which of the four applications are open. The first arrives open; see the
  // note above the list.
  const[appOpen,setAppOpen]=useState(()=>new Set([0]))
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=260,H=115

  const apps=[
    {
      col:pal.warm,icon:"🚀",title:tr("Projectile motion", "Moto di un proiettile"),
      eq:tr("x=v₀cos(α)·t   y=v₀sin(α)·t − gt²/2", "x=v₀cos(α)·t   y=v₀sin(α)·t − gt²/2"),
      driver:tr("t is literally the clock: seconds since the shot.", "t è letteralmente l'orologio: i secondi dallo sparo."),
      body:tr("A cannonball’s position depends on time, and so does each of its coordinates. That is the parametric form already, with nothing to translate.", "La posizione di una palla di cannone dipende dal tempo, e così ciascuna delle sue coordinate. È già la forma parametrica, senza niente da tradurre."),
      buys:tr("The parabolic shape emerges when you eliminate t, but the parametric version is what you integrate to find range and time of flight.", "La forma di parabola emerge quando elimini t, ma è la versione parametrica quella che integri per trovare gittata e tempo di volo."),
      // Four application cards, each with its own drawing of the thing it
      // is about. The card already carries the equations and the prose, so
      // each label says only what the picture is of, which is what makes
      // the four read as four different worlds rather than four curves.
      // The card header already prints this pair, and a caption under the
      // arc printed it a second time, word for word, in the same colour. The
      // header is where all four cards carry their equations, so that is the
      // one that stays.
      svg:(col)=><svg role="img" aria-label={tr("A cannonball’s flight: a curve rising from the ground on the left, arching over, and coming back down to the ground on the right, with the ground drawn as a horizontal line under it.", "Il volo di una palla di cannone: una curva che sale dal suolo a sinistra, fa un arco e torna giù al suolo a destra, con il suolo disegnato come una linea orizzontale sotto.")}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Ground */}
        <line x1={10} y1={90} x2={W-10} y2={90} stroke={col} strokeWidth={2} opacity={0.3}/>
        {/* Parabolic arc */}
        {(()=>{
          const pts=[]
          for(let i=0;i<=60;i++){
            const u=i/60
            const x=10+u*(W-20)
            const y=90-280*(u-u*u)
            pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
          }
          return <polyline points={pts.join(" ")} fill="none" stroke={col} strokeWidth={3} opacity={0.7}/>
        })()}
        {/* Cannon */}
        <circle cx={15} cy={86} r={7} fill={col} opacity={0.6}/>
        {/* Ball, on the curve: the same u = 0.3 through the same formula */}
        <circle cx={10+0.3*(W-20)} cy={90-280*(0.3-0.3*0.3)} r={6} fill={col}/>
      </svg>,
    },
    {
      col:pal.sage,icon:"🤖",title:tr("Robotic arm kinematics", "Cinematica di un braccio robotico"),
      eq:tr("x=L₁cos(θ₁)+L₂cos(θ₁+θ₂)   y=L₁sin(θ₁)+L₂sin(θ₁+θ₂)", "x=L₁cos(θ₁)+L₂cos(θ₁+θ₂)   y=L₁sin(θ₁)+L₂sin(θ₁+θ₂)"),
      driver:tr("Two parameters here, not one: the joint angles θ₁ and θ₂.", "Qui i parametri sono due, non uno: gli angoli dei giunti θ₁ e θ₂."),
      body:tr("A two-joint robot arm: the tip position depends on two angles. This is parametric with two parameters.", "Un braccio robotico a due giunti: la posizione della punta dipende da due angoli. È parametrico con due parametri."),
      buys:tr("To reach a target point you solve the system backwards (inverse kinematics), which requires understanding the parametric structure.", "Per raggiungere un punto obiettivo risolvi il sistema al contrario (cinematica inversa), il che richiede di capire la struttura parametrica."),
      svg:(col)=><svg ref={figRef} role="img" aria-label={tr("A two-jointed robot arm: a base block on the ground, one segment rising from it to a joint, and a second segment going on from that joint at a different angle to a tip.", "Un braccio robotico a due giunti: un blocco di base sul suolo, un segmento che sale da lì fino a un giunto, e un secondo segmento che prosegue da quel giunto con un angolo diverso fino a una punta.")}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Base */}
        <rect x={115} y={85} width={30} height={12} rx={3} fill={col} opacity={0.5}/>
        {/* Arm 1 */}
        <line x1={130} y1={85} x2={95} y2={45} stroke={col} strokeWidth={6} strokeLinecap="round" opacity={0.7}/>
        <circle cx={95} cy={45} r={8} fill={col} opacity={0.5}/>
        {/* Arm 2 */}
        <line x1={95} y1={45} x2={150} y2={22} stroke={col} strokeWidth={5} strokeLinecap="round" opacity={0.7}/>
        <circle cx={150} cy={22} r={7} fill={col}/>
        {/* Angles */}
        <text x={140} y={78} fontSize={figPx(11.8, figK, 12)} fontFamily="DM Mono" fill={col} fontWeight={700}>θ₁</text>
        <text x={80} y={33} fontSize={figPx(11.8, figK, 12)} fontFamily="DM Mono" fill={col} fontWeight={700} textAnchor="end">θ₂</text>
        <text x={156} y={20} fontSize={figPx(11.8, figK, 12)} fontFamily="DM Mono" fill={col}>{tr(<>tip</>, <>punta</>)}</text>
      </svg>,
    },
    {
      col:"#7050d0",icon:"🪐",title:tr("Orbital mechanics", "Meccanica orbitale"),
      eq:tr("x=a·cos(t)   y=b·sin(t)   (elliptical orbit)", "x=a·cos(t)   y=b·sin(t)   (orbita ellittica)"),
      driver:tr("t here is the eccentric anomaly, not clock time.", "qui t è l'anomalia eccentrica, non il tempo dell'orologio."),
      body:tr("Planets follow elliptical orbits, which are parametric ellipses. The parameter t is related to the eccentric anomaly, not to time directly.", "I pianeti seguono orbite ellittiche, che sono ellissi parametriche. Il parametro t è legato all'anomalia eccentrica, non direttamente al tempo."),
      buys:tr("NASA uses these equations to compute spacecraft trajectories and satellite positions.", "La NASA usa queste equazioni per calcolare le traiettorie dei veicoli spaziali e le posizioni dei satelliti."),
      // The header carries x = a·cos(t), y = b·sin(t) already, so the
      // caption under the ellipse was the same pair twice in one card.
      svg:(col)=><svg role="img" aria-label={tr("A planet’s orbit: an ellipse with a yellow sun sitting not at its centre but off to one side, at a focus, and the planet drawn as a dot out on the ellipse.", "L'orbita di un pianeta: un'ellisse con un sole giallo che non sta al centro ma di lato, in un fuoco, e il pianeta disegnato come un punto sull'ellisse.")}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Sun, at the focus 67.2 left of centre */}
        <circle cx={62.8} cy={55} r={12} fill="#f0a020" opacity={0.9}/>
        {/* Orbit ellipse */}
        <ellipse cx={130} cy={55} rx={85} ry={52} fill="none" stroke={col} strokeWidth={2} opacity={0.5}/>
        {/* Planet, on the orbit: 130 + 85cos(40°), 55 - 52sin(40°) */}
        <circle cx={195.1} cy={21.6} r={8} fill={col} opacity={0.9}/>
        {/* Focus marker */}
        <circle cx={62.8} cy={55} r={3} fill="#f0a020"/>
      </svg>,
    },
    {
      col:"#c04000",icon:"🎮",title:tr("Animation & game physics", "Animazione e fisica dei videogiochi"),
      eq:tr("x=f(t), y=g(t)   t = frame / FPS", "x=f(t), y=g(t)   t = fotogramma / FPS"),
      driver:tr("t is the frame number divided by the frame rate.", "t è il numero del fotogramma diviso per la frequenza dei fotogrammi."),
      body:tr("Every moving object in a game or an animation is parametric, and the spline curves (Bézier) they travel along are parametric as well.", "Ogni oggetto in movimento in un videogioco o in un'animazione è parametrico, e anche le curve spline (Bézier) lungo cui viaggiano sono parametriche."),
      buys:tr("Camera paths, character animations and particle systems are all driven by t.", "Percorsi della telecamera, animazioni dei personaggi e sistemi di particelle sono tutti guidati da t."),
      svg:(col)=><>
      <svg role="img" aria-label={tr("An animation path: a smooth S-shaped curve sweeping across the frame, with control points marked along it.", "Un percorso di animazione: una curva morbida a forma di S che attraversa il riquadro, con i punti di controllo segnati lungo di essa.")}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Bezier curve */}
        {(()=>{
          const pts=[]
          // Cubic Bezier: P0=(20,85), P1=(80,15), P2=(180,90), P3=(240,20)
          for(let i=0;i<=60;i++){
            const ti=i/60
            const mt=1-ti
            const x=mt**3*20+3*mt**2*ti*80+3*mt*ti**2*180+ti**3*240
            const y=mt**3*85+3*mt**2*ti*15+3*mt*ti**2*90+ti**3*20
            pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
          }
          return <polyline points={pts.join(" ")} fill="none" stroke={col} strokeWidth={3} opacity={0.8}/>
        })()}
        {/* Control points */}
        {[[20,85],[80,15],[180,90],[240,20]].map(([x,y],i)=>(
          <circle key={i} cx={x} cy={y} r={5} fill={col} opacity={i===0||i===3?0.9:0.4}/>
        ))}
        {/* Control lines */}
        <line x1={20} y1={85} x2={80} y2={15} stroke={col} strokeWidth={1} strokeDasharray="4,3" opacity={0.3}/>
        <line x1={180} y1={90} x2={240} y2={20} stroke={col} strokeWidth={1} strokeDasharray="4,3" opacity={0.3}/>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(col, dark),
        textAlign:"center",padding:"0.3rem 0.5rem 0.45rem",opacity:0.9}}>{tr(<>
        Bézier spline · t ∈ [0, 1]
      </>, <>spline di Bézier · t ∈ [0, 1]</>)}</div>
    </>
    },
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("Same equations, now driving robots, rockets, orbits and game characters.", "Le stesse equazioni, che ora guidano robot, razzi, orbite e personaggi dei videogiochi.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">{tr(<>Parametric Equations in the World</>, <>Le equazioni parametriche nel mondo</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          {/* This was "Everything that moves through space uses parametric
              equations", which the sentence directly under it then says again
              at greater length. The end of that sentence is the thing worth
              putting at the top: in every one of these the algebra is not
              the work, finding what is playing the part of t is. */}{tr(<>
          In every one of these, the algebra is the easy half.
        </>, <>In ognuno di questi, l'algebra è la metà facile.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
          Whenever position depends on <b style={{color:pal.warmT}}>time</b>, or on any single
          parameter driving both coordinates at once, parametric equations are the natural
          language. The work in each case is the same, and it is not algebra:
          <b style={{color:pal.warmT}}> identify what is playing the part of t</b>, and everything
          else follows.
        </>, <>Ogni volta che la posizione dipende dal <b style={{color:pal.warmT}}>tempo</b>, o da un qualunque singolo parametro che guida entrambe le coordinate insieme, le equazioni parametriche sono il linguaggio naturale. Il lavoro in ogni caso è lo stesso, e non è algebra:<b style={{color:pal.warmT}}> individuare che cosa fa la parte di t</b>, e tutto il resto segue.</>)}</div>
      </div>
    </motion.div>

    {/* THE FIRST ONE OPEN, THE OTHER THREE A TAP AWAY, AND NONE OF THEM
        EVER CLOSES. This was a tile grid over a dashed box reading "pick one
        above", so the last slide of the chapter opened on nothing to read;
        that was fixed by rendering all four in full, which left it arriving
        with four hundred and eighty painted words and one multiple choice at
        the bottom as the only thing to do. The four are peers, not a
        sequence: the projectile is open on arrival, and each of the others
        keeps its name, its icon and its equations in the row, so what is
        inside is never a mystery. Nothing is gated behind anything: opening
        one is a choice, not a step. */}
    {apps.map(({col,icon,title,eq,driver,body,buys,svg},i)=>(
          <motion.div key={i}
            initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{duration:0.22,delay:0.05*i}}
            style={{borderRadius:12,overflow:"hidden",marginBottom:"1rem",
              border:`2px solid ${col}44`}}>
            {/* Header, and the way in for the three that start closed. */}
            <div role={appOpen.has(i)?undefined:"button"}
              tabIndex={appOpen.has(i)?undefined:0}
              aria-label={appOpen.has(i)?undefined:`Open ${title}`}
              onClick={appOpen.has(i)?undefined:()=>setAppOpen(o=>{const n=new Set(o);n.add(i);return n})}
              onKeyDown={appOpen.has(i)?undefined:(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setAppOpen(o=>{const n=new Set(o);n.add(i);return n})}})}
              style={{padding:"0.7rem 1.1rem",
              cursor:appOpen.has(i)?"default":"pointer",
              background:dark?`${col}14`:`${col}09`,
              borderBottom:`1px solid ${col}33`,
              display:"flex",gap:"0.8rem",alignItems:"center"}}>
              <span style={{fontSize:"1.3rem",flexShrink:0}}>{icon}</span>
              {/* minWidth:0 so this column may be narrower than the longest
                  formula in it. Without it the robot arm's pair, 25 mono
                  characters twice over, held the header 29px wider than the
                  card at 390px and the card's overflow:hidden took the
                  closing bracket off. The clamp keeps the desktop size and
                  steps the formula down on a phone instead of breaking it
                  mid-token. */}
              <div style={{minWidth:0}}>
                {/* The parametric pair is the whole reason each of these four
                    applications is on the slide, so it is not the smallest
                    text in its own card. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:TXT(col, dark),fontWeight:800,lineHeight:1.3}}>{title}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.02rem, 3.3vw, 1.25rem)",
                  overflowWrap:"anywhere",
                  color:TXT(col, dark),opacity:0.9,marginTop:"0.18rem",lineHeight:1.45}}>{eq}</div>
              </div>
            </div>
            {/* SVG illustration */}
            <div style={{background:dark?"#0e0c08":"#fafaf6",
              borderBottom:`1px solid ${col}22`}}>
              {svg(col)}
            </div>
            {!appOpen.has(i)&&<div style={{padding:"0.5rem 1.1rem 0.6rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:TXT(col, dark),letterSpacing:"0.04em"}}>{tr(<>open →</>, <>apri →</>)}</div>}
            {appOpen.has(i)&&<>
            {/* Body */}
            {/* Three zones per application rather than one four-line
                paragraph carrying three beats at once: what plays the part of
                t here, which is the thing you have to identify to use any of
                this, the description, and what the parametric form buys you
                that nothing else would. */}
            <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",
              background:dark?"rgba(0,0,0,0.05)":"transparent"}}>
              <div style={{borderRadius:12,padding:"0.6rem 0.85rem",marginBottom:"0.65rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.22rem"}}>{tr(<>
                  what plays the part of </>, <>che cosa fa la parte di </>)}<Sym>t</Sym>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45}}>{driver}</div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.78,marginBottom:buys?"0.6rem":0}}>{body}</div>
              {buys&&<div style={{paddingTop:"0.55rem",borderTop:`1px solid ${pal.bdr}`,
                display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),flexShrink:0,
                  paddingTop:"0.24rem"}}>and so</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),flexShrink:0,
                  paddingTop:"0.24rem"}}>e quindi</span></>)}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink2,lineHeight:1.72}}>{buys}</div>
              </div>}
            </div>
            </>}
          </motion.div>
    ))}

    {/* This question needs the fact that a parameter does not measure
        distance along the curve, which is taught on the calculus slide, the
        one that owns the live speed readout, where the green number visibly
        rises and falls while t ticks evenly. The claim being judged is set
        apart as the thing under test rather than buried at the end of a
        run-on sentence. */}
    <MCQ dark={dark}
      topic={tr("Parameter against distance", "Parametro contro distanza")}
      accent={"#c04000"}
      /* last: the closing question of the whole module, and the one that
         decides whether the reader has understood what t was ever for. */
      flavour="last"
      /* The tip told the reader to drag a Bézier slider. The spline on this
         slide is a still picture with no track and no pill on it, so the tip
         now works from what is actually drawn: the S and its two halves. */
      coachTip={tr("Look at the S-shaped spline in the animation card and cut it in two at t = 0.5. Before you pick, ask what would have to be true of the point’s speed along it for those two halves to come out the same length.", "Guarda la spline a forma di S nella scheda dell'animazione e tagliala in due a t = 0,5. Prima di scegliere, chiediti che cosa dovrebbe valere per la velocità del punto lungo di essa perché quelle due metà vengano della stessa lunghezza.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[tr("a Bézier curve", "una curva di Bézier"),tr("t runs from 0 to 1", "t va da 0 a 1")].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{borderLeft:`5px solid ${pal.warm}`,borderRadius:"0 12px 12px 0",
          padding:"0.7rem 1rem",marginBottom:"0.6rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,
          fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>{tr(<>
          “At t = 0.5 the point is exactly halfway along the curve.”
        </>, <>"A t = 0,5 il punto è esattamente a metà della curva."</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Is that <b style={{color:pal.warmT}}>true or false</b>, and for what reason?
        </>, <>È <b style={{color:pal.warmT}}>vero o falso</b>, e per quale ragione?</>)}</div>
      </>}
      options={[
        tr("False : t=0.5 is the parameter’s midpoint, not the curve’s", "Falso : t=0,5 è il punto medio del parametro, non della curva"),
        tr("True : t=0.5 always gives the geometric midpoint", "Vero : t=0,5 dà sempre il punto medio geometrico"),
        tr("True : Bézier curves are linear in t", "Vero : le curve di Bézier sono lineari in t"),
        tr("False : Bézier curves don’t use parametric equations", "Falso : le curve di Bézier non usano equazioni parametriche"),
      ]}
      wrongNotes={[
        null,
        tr("Only if the point travels at a steady pace, and on a Bézier it does not. It moves faster where the control points pull harder.", "Solo se il punto viaggia a passo costante, e su una Bézier non è così. Va più veloce dove i punti di controllo tirano di più."),
        tr("A cubic Bézier is cubic in t, which is exactly why equal steps of t are not equal steps of distance.", "Una Bézier cubica è cubica in t, ed è esattamente per questo che passi uguali di t non sono passi uguali di distanza."),
        tr("They are parametric through and through, which is how there is a t to ask about in the first place.", "Sono parametriche fino in fondo, ed è così che c'è un t su cui farsi la domanda."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c04000"} steps={[
          <>{tr(<>Distance along a curve is <strong>speed × time</strong>, and the speed of a Bézier curve is not constant.</>, <>La distanza lungo una curva è <strong>velocità × tempo</strong>, e la velocità di una curva di Bézier non è costante.</>)}</>,
          <>{tr(<>So halfway through t is not halfway through the distance.</>, <>Quindi a metà di t non vuol dire a metà della distanza.</>)}</>,
          <>{tr(<>The true midpoint is at whatever t makes the arc length come out at <strong>half the total</strong>, and only a constant-speed parametrisation puts that at <strong>0.5</strong>.</>, <>Il vero punto medio sta al t che fa venire la lunghezza d'arco pari a <strong>metà del totale</strong>, e solo una parametrizzazione a velocità costante lo mette a <strong>0,5</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label={tr("The other false option", "L'altra opzione falsa")}>{tr(<>
          The option claiming Bézier curves do not use parametric equations is wrong for a completely
          different reason: they are parametric, and that is their entire definition.
        </>, <>L'opzione che sostiene che le curve di Bézier non usano equazioni parametriche è sbagliata per una ragione del tutto diversa: sono parametriche, ed è tutta la loro definizione.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Any time something must move at a steady pace along a path, the parameter has to be re-fitted to the arc length first. This is the one place where the difference between a curve and its parametrisation stops being a subtlety and becomes a bug you can see on screen.</>, <>Ogni volta che qualcosa deve muoversi a passo costante lungo un percorso, il parametro va prima riadattato alla lunghezza d'arco. È l'unico posto in cui la differenza tra una curva e la sua parametrizzazione smette di essere una finezza e diventa un difetto che vedi sullo schermo.</>)}</>}
      hint={tr("Two options say true and two say false, so the verdict on its own will not get you there: the reason bolted onto each one has to survive as well. Test every reason against the ellipse you scrubbed through on the calculus slide.", "Due opzioni dicono vero e due dicono falso, quindi il verdetto da solo non ti ci porta: anche la ragione attaccata a ciascuna deve reggere. Metti alla prova ogni ragione con l'ellisse che hai fatto scorrere nella slide sul calcolo.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Picture a Bézier with both control points bunched up at one end. The point crawls through that end and races through the rest, and t counts the same either way.", "Immagina una Bézier con entrambi i punti di controllo ammassati a un'estremità. Il punto si trascina in quell'estremità e corre nel resto, e t conta allo stesso modo in entrambi i casi."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>t measures progress through the equations, not distance along
        the curve.</b> Which is why the first thing to ask about any real parametric model is what
        its parameter actually is: seconds, an angle, a frame count, or nothing physical at all.
      </>, <><b style={{color:pal.sageT}}>t misura il progresso nelle equazioni, non la distanza lungo la curva.</b> Ed è per questo che la prima cosa da chiedere a qualunque modello parametrico reale è che cos'è davvero il suo parametro: secondi, un angolo, un numero di fotogramma, o niente di fisico.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("projectile · robotics · orbits · Bézier · name the parameter first", "proiettile · robotica · orbite · Bézier · dai prima un nome al parametro")}/>
      <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>
    </motion.div>}
  </>
}

// ── Assembly ──────────────────────────────────────────────────────────────────
function buildSlides(){
  return[
    {accent:"#c8602a",content:(dark,next)=><Par_S1 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><Par_S2 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><Par_S2B dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><Par_S3 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Par_S4 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Par_S4B dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><Par_S5 dark={dark} next={next}/>},
    {accent:"#c03050",content:(dark,next)=><Par_S6 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><Par_S7 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><Par_S8 dark={dark} next={next}/>},
  ]
}

// THE TICK, DRAWN. This slide spends four thousand pixels before the reader
// can touch anything, and its whole argument is a geometric one made in
// words: let t tick once, the point moves right by (dx/dt)·dt and up by
// (dy/dt)·dt, and the slope is one over the other. Two bordered boxes said
// those two quantities and nothing showed them. A right triangle on the
// curve shows the run, the rise and the direction they make, which is the
// thing the formula is about.
function TickTriangle({ dark }) {
  const pal = P(dark)
  // THE LABELS WERE 11.9px AT 390 AND 9.1px AT 320, the smallest text in the
  // app, because a raw viewBox number shrinks with the figure: a 320-unit
  // viewBox renders at 293px in a 390 viewport and at 223px in a 320 one.
  // figPx asks for a size ON SCREEN and holds it at every width below the
  // reference one, while leaving a wide screen exactly as it was.
  const ref = useRef(null), k = useFigK(ref)
  const VIOL = "#7050d0"
  // The curve is a function rather than a hand-drawn bezier, so the two dots
  // sit exactly ON it. The first version placed them by eye and both missed
  // by several pixels, which on a picture about a point moving along a curve
  // is the one error that matters.
  const f = x => 150 - 125 / (1 + Math.exp(-(x - 160) / 42))
  const PX = 96, QX = 214
  const PY = f(PX), QY = f(QX)
  const pts = []
  for (let x = 18; x <= 302.1; x += 4) pts.push(`${x.toFixed(1)},${f(x).toFixed(1)}`)
  return (
    <svg ref={ref} viewBox="0 0 320 176" style={{width:"100%",display:"block"}} role="img"
      aria-label={tr("A curve with a point on it and the same point one tick of t later. The horizontal side of the triangle between them is the run, the vertical side is the rise, and the line joining the two points is the direction the curve is going.", "Una curva con un punto sopra e lo stesso punto uno scatto di t dopo. Il lato orizzontale del triangolo tra loro è l'avanzamento, quello verticale è la salita, e la retta che unisce i due punti è la direzione in cui va la curva.")}>
      <polyline points={pts.join(" ")} fill="none" stroke={pal.sand} strokeWidth={3}
        strokeLinecap="round" strokeLinejoin="round" opacity={0.85}/>
      <line x1={PX} y1={PY} x2={QX} y2={PY} stroke={TXT(pal.warm, dark)}
        strokeWidth={2.5} strokeDasharray="6 4"/>
      <line x1={QX} y1={PY} x2={QX} y2={QY} stroke={TXT(VIOL, dark)}
        strokeWidth={2.5} strokeDasharray="6 4"/>
      <line x1={PX} y1={PY} x2={QX} y2={QY} stroke={pal.ink} strokeWidth={2.5}
        strokeLinecap="round"/>
      <circle cx={PX} cy={PY} r={6} fill={pal.ink} stroke={dark?"#0e0c08":"#fdf8f0"} strokeWidth={2}/>
      <circle cx={QX} cy={QY} r={6} fill={pal.ink} stroke={dark?"#0e0c08":"#fdf8f0"} strokeWidth={2}/>
      <text x={(PX+QX)/2} y={PY+22} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={figPx(12.2, k, 13)} fontWeight={800} fill={TXT(pal.warmT, dark)}>(dx/dt)&#183;dt</text>
      {/* ANCHORED TO THE RIGHT EDGE, not to the dashed line. Started at
          QX+8 it ran off the picture the moment the type stopped shrinking
          with the figure: ten mono characters at 17.5 viewBox units are 105
          units wide and the box is 320. An end anchor cannot leave the box
          whatever the label is set at. */}
      {/* AND IT IS PAINTED OVER THE LINE IT NAMES. Ten characters at the
          size this is drawn at reach back to x = 211 and the dashed rise
          stands at 214, so the guide was running through the first bracket.
          The halo is the project's answer for exactly this: the dashes stop
          at the glyphs and pick up again after them, which costs one dash
          of a guide and saves the label. The two dots still show where the
          rise starts and ends. */}
      <text {...figHalo(dark ? "#0e0c08" : "#fdf8f0")}
        x={316} y={(PY+QY)/2 + 4} textAnchor="end" fontFamily="'DM Mono',monospace"
        fontSize={figPx(12.2, k, 13)} fontWeight={800} fill={TXT(VIOL, dark)}>(dy/dt)&#183;dt</text>
      <text x={PX - 10} y={PY + 5} textAnchor="end" fontFamily="'DM Mono',monospace"
        fontSize={figPx(12.2, k, 13)} fill={pal.ink2}>t</text>
      <text x={QX - 12} y={QY - 12} textAnchor="end" fontFamily="'DM Mono',monospace"
        fontSize={figPx(12.2, k, 13)} fill={pal.ink2}>{tr(<>one tick later</>, <>uno scatto dopo</>)}</text>
    </svg>
  )
}

export default function ParametricModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Such a visit opens straight into
  // Learn: Module has already skipped its own Learn/Practice intro for it,
  // and offering the same two choices again here would mean being sent
  // somewhere and then asked where you want to go.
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
  const later=useTimers()   // deferred UI steps, cleared on unmount
  // Giving the visible slide a `key={slide}` inside AnimatePresence unmounts
  // the whole subtree on every navigation and rebuilds a fresh one, with
  // fresh useState everywhere, on return, so Previous hands the slide back as
  // though it were being seen for the first time. `visited` tracks every
  // slide index reached in this Learn session; the render below keeps each of
  // those mounted permanently, hidden with `display:none` when it is not
  // current, so answered questions, revealed hints, scrubbed t values and
  // every tapped algebra step sit exactly where they were left. A slide never
  // reached is still not mounted, so nothing narrates or plays a sound ahead
  // of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` has to be extended for every route in, not only by goNext:
  // Previous, or resuming a saved session at an index nobody walked to in
  // THIS session, moves `slide` to an index the render guard below still
  // counts as unvisited, and the page comes back empty with only the header
  // on it. Tracking the current slide here fixes it once for every route in,
  // including ones added later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides()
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
  // All three deferred calls in this component, the opening line, the
  // scroll-and-narrate on Next and the scroll on Previous, go through
  // `later`. With no handle kept, leaving the module inside the delay leaves
  // them firing into a dead tree, and the 800ms one can narrate a module
  // already navigated out of.
  useEffect(()=>{piSilence();stopSpeaking()},[])

  function goNext(){
    // THE LAST NEXT ENDS THE CHAPTER, IT DOES NOT SKIP PAST IT. This
    // used to call onGoToPractice as well, which threw the reader into
    // sixteen questions the instant the last slide was done and walked
    // straight over the closing screen Module.jsx now shows. Seven of
    // the twenty-two chapters did that and fifteen did not, so the end
    // of a chapter depended on which chapter it was. The questions are
    // one press away on the screen that follows.
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const next=Math.min(slide+1,slides.length-1)
    setSlide(next)
    setVisited(v=>v.has(next)?v:new Set(v).add(next))
    scrollPageToTop()
    later(()=>{
    },80)
  }

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
      {/* THE CHAPTER NAME WAS PRINTED TWICE, FORTY PIXELS APART. The bar
          above this screen already carries it, and twenty of the twenty-two
          landings open straight on the symbol. These two repeated it in an
          eyebrow first. Gone, so every chapter opens the same way. */}
      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          <span style={{color:pal.warmT}}>x</span><span style={{color:pal.ink}}>(t), </span>
          <span style={{color:pal.sageT}}>y</span><span style={{color:pal.ink}}>(t)</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
        <svg aria-hidden="true" focusable="false" width="110" height="88" viewBox="0 0 110 88" style={{flexShrink:0,opacity:0.65}}>
          <motion.path d="M10 44 C 10 10, 55 10, 55 44 C 55 78, 100 78, 100 44 C 100 10, 55 10, 55 44 C 55 78, 10 78, 10 44"
            fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.6,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>{tr(<>Beyond y = f(x).</>, <>Oltre y = f(x).</>)}</>}
        blurb={<>{tr(<>Let x and y both depend on a hidden variable t and <strong style={{color:pal.warmT}}>the curve is suddenly allowed to loop,
        spiral and cross over itself</strong>. The reason is that the curve now carries a clock: it stops saying
        only where the path went and starts saying where you are on it at each moment.</>, <>Fai dipendere sia x sia y da una variabile nascosta t e <strong style={{color:pal.warmT}}>la curva può all'improvviso fare anelli, spirali e incrociarsi</strong>. La ragione è che ora la curva porta un orologio: smette di dire solo dove è andato il percorso e comincia a dire dove ti trovi su di esso in ogni momento.</>)}</>}/>


<ChapterDoors n={17} dark={darkMode} pal={pal}
        learnDesc={tr("Where y=f(x) runs out, and what putting a clock on the curve buys: elimination, calculus along a path, the famous curves, the cycloid, and polar.", "Dove y=f(x) non basta più, e che cosa si guadagna mettendo un orologio sulla curva: eliminazione, analisi lungo un percorso, le curve famose, la cicloide e le polari.")}
        practiceDesc={tr("Lose the third life and the run stops there.", "Perdi la terza vita e la partita si ferma lì.")}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      
  </motion.div>
  )

  

  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }

  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
          padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
          fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
          textTransform:"uppercase",cursor:"pointer",minHeight:40,
          display:"flex",alignItems:"center",gap:"0.4rem",
          boxShadow:`0 2px 8px ${pal.warm}14`}}>
        {tr(<><span aria-hidden="true">←</span> Previous
      </>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>
      {/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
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
      </div>
    </div>
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      {/* Every slide the reader has ever reached stays mounted here for the
          rest of the session, with display:none when it is not the current
          one, instead of being swapped for a fresh instance on every
          navigation, so Previous genuinely returns the slide exactly as it
          was left. Framer Motion still plays each slide's own enter
          animation, but only on its first real mount: flipping `display` on
          an already-mounted node never re-triggers initial to animate, so a
          revisit appears instantly, mid-progress, with no replayed intro and
          no replayed narration. */}
      <div style={{position:"relative"}}>
        {slides.map((s,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,x:24}} animate={{opacity:1,x:0}}
                transition={{duration:0.3}}>
                <SlideScope id={"m17s"+i}>{s.content(darkMode,goNext)}</SlideScope>
                <SlideAside n={17} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
      </div>
      <div style={{height:"3rem"}}/>
    </div>
  </div>
}
