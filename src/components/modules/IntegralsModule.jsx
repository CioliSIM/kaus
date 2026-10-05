import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})

// ── playSound shim ─────────────────────────────────────────────────────────────
// A single AudioContext is created on first use and reused. Building a new
// one per call leaves them open, and browsers cap the live contexts per
// document (WebKit at four to six), so past the cap the constructor throws,
// the bare catch swallows it, and every sound in the module goes silent for
// the rest of the session with nothing in the console.
let _audioCtx = null
function audioCtx(){
  if(!_audioCtx){
    const AC = window.AudioContext || window.webkitAudioContext
    if(!AC) return null
    _audioCtx = new AC()
  }
  if(_audioCtx.state==="suspended"){ try{ _audioCtx.resume() }catch{} }
  return _audioCtx
}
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
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}
// One short sentence each: no throat-clearing, no restating what is already
// on screen.
const CORRECT_LINES = [
  "You sliced, summed and took the limit in your head.",
  "That's it: area and accumulation are the same idea.",
  "You spotted the pattern instead of grinding algebra.",
  "That's the FTC instinct.",
  "Nailed it.",
  "You read the integral, not just its symbols.",
  "Accumulation is clicking now.",
  "Same question, different costume, and you saw through it.",
]
const WRONG_LINES = [
  "Not quite. Look again at what is varying.",
  "That's the classic trap here.",
  "No penalty: re-check what changes and what is fixed.",
  "The answer usually hides in whatever got treated as constant.",
  "Walk the slice, sum, limit path again.",
  "Right direction, wrong landing.",
  "Common first guess. One more pass.",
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
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, minPxX, fontSize = 11.5 }) {
  const line = dark ? "#5f574c" : "#b5aca1"
  const lab  = dark ? "#9e9080" : "#6b6258"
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
    <g aria-hidden="true" fontFamily="'DM Mono',monospace" fontSize={fontSize}>
      {showX && <line x1={0} y1={oy} x2={W} y2={oy} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {showY && <line x1={ox} y1={0} x2={ox} y2={H} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {showX && xs.map(v => (
        <g key={`x${v}`}>
          <line x1={ox + v * sx} y1={oy - 3.5} x2={ox + v * sx} y2={oy + 3.5} stroke={line} strokeWidth={1.1}/>
          <text x={ox + v * sx} y={belowOk ? oy + fontSize + 4 : oy - 6} textAnchor="middle" fill={lab} opacity={0.9}>{fmt(v)}</text>
        </g>
      ))}
      {showY && ys.map(v => (
        <g key={`y${v}`}>
          <line x1={ox - 3.5} y1={oy - v * sy} x2={ox + 3.5} y2={oy - v * sy} stroke={line} strokeWidth={1.1}/>
          <text x={leftOk ? ox - 6 : ox + 6} y={oy - v * sy + fontSize * 0.36}
            textAnchor={leftOk ? "end" : "start"} fill={lab} opacity={0.9}>{fmt(v)}</text>
        </g>
      ))}
      {showX && showY && leftOk && belowOk && (
        <text x={ox - 6} y={oy + fontSize + 4} textAnchor="end" fill={lab} opacity={0.75}>0</text>
      )}
      {showX && <text x={W - 3} y={oy - 6} textAnchor="end" fill={lab} opacity={0.75} fontStyle="italic">{xLabel}</text>}
      {showY && <text x={ox + 6} y={fontSize + 1} textAnchor="start" fill={lab} opacity={0.75} fontStyle="italic">{yLabel}</text>}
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
        fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:col,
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
function SlideEyebrow({ children, dark, color, center, size="1.07rem", track="0.1em", gap="0.7rem" }) {
  const pal = P(dark)
  const col = color || pal.sand
  return (
    <div style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
      gap:"0.55rem",marginBottom:gap}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:size,fontWeight:800,
        letterSpacing:track,textTransform:"uppercase",color:col}}>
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

  useEffect(() => {
    let fired = false
    function trigger() {
      // Another slide: stay armed and let the visible one take it.
      if (fired || !onScreen()) return
      fired = true
      setOpen(true)
      window.removeEventListener("pointerdown", trigger)
      window.removeEventListener("scroll", trigger, true)
    }
    window.addEventListener("pointerdown", trigger)
    window.addEventListener("scroll", trigger, true)
    return () => {
      window.removeEventListener("pointerdown", trigger)
      window.removeEventListener("scroll", trigger, true)
    }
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

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.sageT,fontWeight:700,textAlign:"center",lineHeight:1.5}}>{label}</div>}

function Next({dark,onClick}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.sage,border:"none",borderRadius:12,color:"#fff",fontSize:"1.15rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>Got it →</motion.button>}

// Custom drag-based replacement for a bare <input type="range">: a
// pointer-driven horizontal track with a big grabbable thumb and a prominent
// readout. No native range input anywhere. The caller still owns
// value/min/max/step/onChange, fired as {target:{value}} to match the native
// input shape, so nothing about what the control drives changes.
function PiSlider({value,min,max,step=1,onChange,color,dark,readout}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const pct=Math.max(0,Math.min(100,((value-min)/(max-min))*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"
  function valAt(clientX){
    const el=trackRef.current
    if(!el)return value
    const rect=el.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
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
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
        color,background:dark?`${color}1c`:`${color}12`,border:`1.5px solid ${color}55`,
        borderRadius:999,padding:"0.3rem 1rem"}}>{readout}</div>
    </div>}
    <div ref={trackRef}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{position:"relative",height:44,borderRadius:14,margin:"0.35rem 0",
        touchAction:"none",cursor:dragging?"grabbing":"pointer",
        background:trackBg}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,
        borderRadius:"14px 0 0 14px",background:color,opacity:dark?0.5:0.4,
        pointerEvents:"none"}}/>
      <motion.div animate={{left:`${pct}%`}}
        transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:32}}
        style={{position:"absolute",top:"50%",width:32,height:32,borderRadius:"50%",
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
function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return(
    <div style={{display:"grid",gap:"0.6rem",marginTop:"0.2rem",
      gridTemplateColumns:`repeat(auto-fit,minmax(${items.length>2?150:200}px,1fr))`}}>
      {items.map((it,i)=>{
        const c=it.color||col
        return(
          <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.11,type:"spring",stiffness:300,damping:24}}
            style={{borderRadius:14,padding:"0.75rem 0.85rem 0.85rem",
              border:`1.5px solid ${c}4d`,background:dark?`${c}14`:`${c}0d`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
              color:c,lineHeight:1.1,marginBottom:"0.3rem"}}>{it.term}</div>
            <div style={{fontSize:"1.22rem",color:pal.ink,fontWeight:700,lineHeight:1.35}}>{it.does}</div>
            {it.note&&<div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.25rem"}}>{it.note}</div>}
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
      style={{marginTop:"0.75rem",borderRadius:14,overflow:"hidden",border:`1.5px solid ${col}59`}}>
      <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,
          color:col,lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
      </div>
      {caption&&<div style={{padding:"0.7rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
    </motion.div>
  )
}

function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.warm
  return(
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      style={{marginTop:"0.85rem",display:"flex",gap:"0.7rem",alignItems:"flex-start",
        borderRadius:12,padding:"0.8rem 1rem",borderLeft:`5px solid ${col}`,
        background:dark?`${col}16`:`${col}0c`}}>
      <span style={{fontSize:"1.2rem",lineHeight:1.4,flexShrink:0}}>⚠️</span>
      <div style={{minWidth:0}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:col,marginBottom:"0.2rem"}}>{label}</div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
      </div>
    </motion.div>
  )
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
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:col,
            fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
          <span>Need a hint?</span>
        </motion.button>
      ):(
        <motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{borderRadius:14,overflow:"hidden",
            boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
            <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,
              padding:"0.65rem 1.15rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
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
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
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
                  ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
                  : [hint])
                const many=parts.length>1
                const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
                return (
                  <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                    <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                      transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                      style={{flexShrink:0,marginTop:"-0.3rem"}}>
                      <Coach mood="thinking" size={58} showBubble={false} autoSpeak={false} dark={dark}/>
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
                            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.23rem",color:pal.ink,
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

function ChallengeBanner({dark,col,topic,flavour="work"}){
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return<>
    <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
      </div>
      {topic&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
        background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{position:"relative",height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// The hand-over into a question: what has just been read, worked through and
// understood is now about to be used. This sits ABOVE the banner because it
// is about the lesson just finished, not about a question not yet reached,
// and every call site writes its own.
function CoachBridge({dark,bridge,answered,onDone}){
  if(answered||!bridge) return null
  return<div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
    <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
      onSpeechEnd={onDone} dark={dark}/>
  </div>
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
      <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
        style={{padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
          border:`2px solid ${pal.sand}`,
          background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
          letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
          The point
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          {takeaway}
        </div>
      </motion.div>
    )}
    <div className="mcq-explain" style={{marginTop:takeaway?"1rem":0}}>
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
        <span style={{fontSize:"1.05rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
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
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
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
function QuestionCard({dark,col,answered,coachTip,children}){
  // Pi's read of the question sits inside this card, under a hairline below
  // the ask itself, rather than as a second speaking portrait underneath the
  // whole card.
  return<div style={{borderRadius:15,padding:"0.95rem 1.1rem",
    border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
    marginBottom:"1rem"}}>
    <AskBlock node={children} col={col} dark={dark}/>
    {/* Pi's read of the question, rendered under the ask. `coachTip` is
        written by the call sites and this is where it reaches the screen. */}
    <CoachRead tip={coachTip} dark={dark} col={col} id="int-qcard"/>
  </div>
}

// The one-line rail above the answers: how many there are, then whether
// the reader is still hunting or done.
function PickRail({dark,label}){
  const pal=P(dark)
  return<div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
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
function SlideVerdict({ dark, accent, id }){
  const ctx = useContext(SlideCtx)
  const key = id || ctx
  const cur = SLIDE_TALLY[key]
  const n = cur ? cur.n : 0
  const [, bump] = useState(0)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const f = () => bump(x => x + 1)
    TALLY_SUBS.add(f)
    return () => { TALLY_SUBS.delete(f) }
  }, [])
  useEffect(() => {
    if (!n){ setShown(false); return }
    const r = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(r)
  }, [n])
  const pal = P(dark)
  if (!cur || n === 0) return null
  const ks = String(key)
  // A stable pick, not a random one: the same slide always says the same
  // thing, but two slides in a row never say it the same way.
  let h = 0
  for (let i = 0; i < ks.length; i++) h = (h * 31 + ks.charCodeAt(i)) % 9973
  const one = (arr) => arr[h % arr.length]
  const ring = [pal.warm, pal.sage, pal.sand].filter(Boolean)
  const col = accent || ring[h % (ring.length || 1)] || pal.ink2
  const first = cur.first, hints = cur.hints
  const missed = n - first
  const s = hints === 1 ? "" : "s"
  let mood = "idle", line = null
  if (n === 1 && first && !hints){
    mood = "correct"
    line = one([
      <>First time, no hint. Nothing on this slide was new to you.</>,
      <>One question, one answer, hint untouched. This slide asked you something you already had.</>,
      <>Straight through. Worth noticing which slides cost you nothing, because those are the ones
        you can move faster through next time.</>,
    ])
  } else if (n === 1 && first){
    mood = "correct"
    line = one([
      <>Straight through, with the hint open. Asking what a question means is not the same as not
        knowing the answer.</>,
      <>Right first time, after reading the hint. The hint told you what was being asked. The
        answer was still yours.</>,
    ])
  } else if (n === 1 && hints){
    mood = "thinking"
    line = one([
      <>Hint open, and it still took {cur.tries === 2 ? "a second go" : cur.tries + " goes"}. That
        is the most useful shape this can take: the hint was not the missing piece, so now you know
        which step was.</>,
      <>You read the hint and were still wrong first time, so the gap was not in the wording. It
        was in the step underneath it, and you have just found out where.</>,
    ])
  } else if (n === 1){
    mood = "thinking"
    line = one([
      <>You came back to it. Coming back is the part that counts: the answer you get after being
        wrong is the only one you can be sure is yours.</>,
      <>It took you more than one go, so this is the version of the slide you will still have next
        week. The ones that go straight through are the ones that fade.</>,
    ])
  } else if (missed === 0 && hints === 0){
    mood = "correct"
    line = one([
      <>All {n} first time and you never opened a hint. This slide had nothing to teach you, which
        is worth knowing before you spend an afternoon on the next one.</>,
      <><b style={{ color: col }}>{n}</b> for {n}, no hints. Nothing here was new, so the useful
        thing you just learned is that you can move quicker through this part than you thought.</>,
      <>All {n} landed first time with the hints untouched. Take the free pass, and spend what you
        saved on the slide that fights back.</>,
    ])
  } else if (missed === 0){
    mood = "correct"
    line = one([
      <>All {n} first time, with {hints} hint{s} opened. Opening a hint is asking a question, and
        asking a question is the entire activity here.</>,
      <>{n} out of {n}, with {hints} hint{s} read along the way, and{" "}
        {hints === 1 ? "it cost you nothing" : "not one of them cost you an attempt"}. A hint you
        open before answering is a question you asked, not one you failed.</>,
    ])
  } else if (first === 0){
    mood = "thinking"
    line = one([
      <>Not one of those {n} landed first time, and nothing has gone wrong. You have just found out
        precisely which step you do not have yet, which is more than most people get out of an hour
        of reading.</>,
      <>{n} questions, {cur.tries} attempts in all, and not one of them went in first time. That is
        not a bad slide. That is the slide where the thing you were missing finally showed
        itself.</>,
    ])
  } else {
    mood = "thinking"
    line = one([
      <><b style={{ color: col }}>{first}</b> of {n} first time. {missed === 1
        ? <>The one you had to come back to is the one that will still be here next week, so it is
            worth a second look before you move on.</>
        : <>The {missed} you had to come back to are the ones that will still be here next week, so
            they are the ones worth a second look before you move on.</>}</>,
      <><b style={{ color: col }}>{first}</b> landed straight away and {missed} did not. The {missed === 1
        ? "one that fought back is the only part" : "ones that fought back are the only part"} of
        this slide worth re-reading.</>,
    ])
  }
  return (
    <div style={{ display:"flex", alignItems:"flex-start", gap:"0.85rem", flexWrap:"wrap",
      margin:"1.1rem 0 0.2rem", padding:"0.9rem 1.05rem", borderRadius:15,
      border:`1.5px solid ${col}55`, background: dark ? `${col}12` : `${col}0a`,
      opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(8px)",
      transition:"opacity 0.45s ease, transform 0.45s ease" }}>
      <div style={{ flexShrink:0, marginTop:"-0.2rem" }}>
        <Coach mood={mood} size={48} showBubble={false} autoSpeak={false} dark={dark}/>
      </div>
      <div style={{ flex:"1 1 230px", minWidth:0 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.76rem", fontWeight:800,
          letterSpacing:"0.16em", textTransform:"uppercase", color:col, marginBottom:"0.25rem" }}>
          how that went
        </div>
        <div style={{ fontSize:"1.12rem", color:pal.ink2, lineHeight:1.65 }}>{line}</div>
      </div>
    </div>
  )
}


// Some slides ask their questions inline rather than through a question
// card: a list of options with their own click handler. Those call this
// instead, with a key of their own choosing, so several questions on one
// slide stay apart.
function useSlideTallies(){
  const ctx = useContext(SlideCtx)
  const st = useRef({})
  const slot = (k) => st.current[k] || (st.current[k] = { t:0, h:false, d:false })
  const hint = (k) => { slot(k).h = true }
  const mark = (k, ok) => {
    const e = slot(k)
    if (e.d) return
    e.t += 1
    if (ok){ e.d = true; record(ctx, { firstTry: e.t === 1, usedHint: e.h, tries: e.t }) }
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",accent,coachTip,
  flavour,bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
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
  // `bridge` above is about the lesson before it, two different jobs. The tip
  // is read rather than heard and is rendered inside the question card, so
  // there is nothing left for it to collide with and nothing on this slide is
  // withheld for as long as a spoken line takes to say.
  return<Arena dark={dark} col={col}>
    <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
    <ChallengeBanner dark={dark} col={col} topic={topic} flavour={flavour}/>
    <QuestionCard dark={dark} col={col} answered={sel!==null} coachTip={coachTip}>{q}</QuestionCard>
    {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    <PickRail dark={dark} label={sel===null?`Pick one of ${options.length}`:ok?"Solved":"Try another"}/>
    {/* A grid, not a column: four short options become two rows instead of
        four screens of scrolling, and a long option still claims a full row
        on its own. Every letter carries its own hue, deliberately never the
        sage or the red that mean "correct" and "incorrect" elsewhere. */}
    <div style={{display:"grid",gap:"0.65rem",gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>
      {shuffled.map((origIdx,i)=>{
        const opt=options[origIdx]
        const hue=OPT_HUES(dark)[i%4]
        const isSelected=sel===i
        const isCorrectPick=isSelected&&i===newCorrect
        const isWrongPick=isSelected&&i!==newCorrect
        const dimmed=sel!==null&&!isSelected&&!ok
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd=pal.sage;txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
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
          onClick={()=>{if(ok)return;setSel(i);const right=i===newCorrect;setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(WRONG_LINES,wrongMsgRef));if(right){playSound("correct");onAnswer(true)}else{playSound("wrong");onAnswer(false)}}}
          style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",
            fontSize:"1.18rem",cursor:ok?"default":"pointer",background:bg,color:txt,fontWeight:fw,
            display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
            lineHeight:1.4,boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
            color:(isCorrectPick||isWrongPick)?"#fff":hue}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {/* The feedback lands INSIDE the arena, so the answer never scrolls away
        from the question it belongs to. */}
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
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
function NumQInner({onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic="Put it to work",accent,coachTip,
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
  function land(ok2){setRes(ok2);setReaction(ok2?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(WRONG_LINES,wrongMsgRef));onAnswer?.(ok2)}
  async function check(){if(!val.trim()||res!==null)return;try{const ok2=checkNumeric(val,answer);land(ok2)}catch{land(false)}}
  return<Arena dark={dark} col={col}>
    <CoachBridge dark={dark} bridge={bridge} answered={res!==null}/>
    <ChallengeBanner dark={dark} col={col} topic={topic} flavour={flavour}/>
    <QuestionCard dark={dark} col={col} answered={res!==null} coachTip={coachTip}>{q}</QuestionCard>
    {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    <PickRail dark={dark} label={res===null?"Type your answer":res?"Solved":"Try again"}/>
    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{delay:0.08,type:"spring",stiffness:290,damping:22}}
      style={{display:"flex",gap:"0.6rem"}}>
      <input value={val} onChange={e=>{setVal(e.target.value);if(res===false)setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()} autoFocus placeholder="Type your answer..."
        style={{flex:1,padding:"0.85rem 1.1rem",borderRadius:14,
          border:`2px solid ${res===true?pal.sage:res===false?"#A32D2D":`${col}55`}`,
          background:dark?"rgba(255,255,255,0.03)":"#fff",color:pal.ink,fontSize:"1.18rem",
          fontFamily:"'DM Mono',monospace",fontWeight:700,outline:"none"}}/>
      <motion.button whileHover={{y:-3,scale:1.03,boxShadow:`0 10px 24px ${col}3d`}} whileTap={{scale:0.975}} onClick={check}
        style={{background:col,border:"none",borderRadius:14,padding:"0.85rem 1.5rem",color:"#fff",
          fontSize:"1.02rem",fontWeight:800,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>Check</motion.button>
    </motion.div>
    <AnimatePresence>
      {res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
        style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
          background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
          border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
          boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={res?"correct":"wrong"} message={reaction||(res?"Correct":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
        </div>
        <ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>
      </motion.div>}
    </AnimatePresence>
  </Arena>
}


// ── S1: What is an integral ───────────────────────────────────────────────────
function Int_S1({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[bars,setBars]=useState(4)
  const[ans,setAns]=useState(null)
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
    {x:100,icon:"🚗",col:pal.warm,label:"Speed → distance",
     body:"Your phone sums v·dt over every instant of the drive."},
    {x:150,icon:"💊",col:pal.sage,label:"Concentration → exposure",
     body:"The dose your body actually took over 8 hours is the area under that curve."},
    {x:200,icon:"🌊",col:waterCol,label:"Flow rate → volume",
     body:"A dam's flow never sits still. The day's volume is that whole wobble added up."},
  ]

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand} size="0.84rem" track="0.16em">The Integral</SlideEyebrow>

      {/* Phase 0: the problem statement, why integration exists */}
                  {phase===0&&(
        <motion.div initial={{opacity:0}} animate={{opacity:1}}>

          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
            fontWeight:800,letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.35,marginBottom:"0.9rem"}}>
            A rate pours in. A total rises up. That's every integral there ever was.
          </div>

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
              <svg viewBox={`0 0 ${TANK_W} ${TANK_H}`} width="100%" style={{display:"block"}}>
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
                  initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.9}}>
                  total accumulated so far
                </motion.text>
              </svg>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"0.7rem",marginTop:"0.8rem"}}>
              {PIPES.map((p,i)=>(
                <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.9+i*0.15}}
                  style={{textAlign:"center"}}>
                  <div style={{fontSize:"1.35rem"}}>{p.icon}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                    color:p.col,letterSpacing:"0.02em",marginBottom:"0.2rem",lineHeight:1.25}}>{p.label.toUpperCase()}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.45}}>{p.body}</div>
                </motion.div>
              ))}
            </div>
          </div>

          <div style={{
            borderLeft:`5px solid ${pal.warm}`,
            paddingLeft:"1.2rem",
            marginBottom:"1.3rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
              fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>
              You're in a car for one hour. The needle reads 60, then 80, then 50.
              How far did you go? Pick any one of those and multiply. Whichever you pick, it's wrong.
            </div>
            {/* Three beats, three pieces of type: why multiplying fails,
                what you need instead, and what the integral is. The
                load-bearing words carry the slide's accent colour and the
                supporting clause is demoted. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
              color:pal.ink,lineHeight:1.5,marginBottom:"0.55rem"}}>
              <span style={{color:pal.warmT}}>60 × 1 is wrong</span>, and so is 80 × 1, and so is 50 × 1.
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
              color:pal.ink2,lineHeight:1.75,marginBottom:"0.7rem"}}>
              Multiplication wants a rate that holds still. Yours never did, same as the pipes
              above. So you take the rate at{" "}
              <em style={{color:pal.ink,fontWeight:700}}>every single instant</em>, let each one
              contribute an infinitely small amount, and add the lot.
            </div>
            <div style={{borderRadius:12,padding:"0.8rem 1rem",
              background:dark?`${pal.warm}16`:`${pal.warm}0b`,
              border:`2px solid ${pal.warm}`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                color:pal.warmT,lineHeight:1.35,marginBottom:"0.25rem"}}>
                That sum is the integral.
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink2,lineHeight:1.65}}>
                It was invented for this one job: getting a total back out of a rate that won't sit still.
              </div>
            </div>
          </div>

          <motion.button whileHover={{x:4,boxShadow:`0 6px 24px ${pal.warm}44`}}
            whileTap={{scale:0.97}}
            onClick={()=>setPhase(1)}
            style={{background:pal.warm,border:"none",borderRadius:11,
              padding:"0.85rem 1.8rem",color:"#fff",fontSize:"1.15rem",
              fontWeight:700,cursor:"pointer",
              boxShadow:`0 4px 18px ${pal.warm}33`}}>
            Go on then →
          </motion.button>
        </motion.div>
      )}

{phase>=1&&(
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:700,
            color:pal.warmT,lineHeight:1.1,marginBottom:"0.6rem"}}>
            Slice. Approximate. Take the limit.
          </div>
          {/* One card per move of the method, and the instruction is a pill
              on the control itself rather than a line of prose further
              down. */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
            {[
              {n:"1",t:"Slice",b:"Chop [a,b] into pieces so narrow that f barely moves across one."},
              {n:"2",t:"Sum",b:"Every slice is worth width × height. Add the lot."},
              {n:"3",t:"Shrink",b:"Now let the slices go infinitely thin. Yes, infinitely."},
              {n:"4",t:"The limit",b:<><strong style={{color:pal.warmT}}>That limit is the definite integral.</strong></>},
            ].map(({n,t,b})=>(
              <div key={n} style={{borderRadius:12,padding:"0.7rem 0.9rem",
                border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.25rem"}}>{n} · {t}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{b}</div>
              </div>
            ))}
          </div>
          <DoPill dark={dark} color={pal.warm} cue="↔">Add more slices</DoPill>
          {/* One line naming what the sliding actually demonstrates, which
              is the only reason the definition below is allowed to say
              "lim". */}
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
            color:pal.ink2,lineHeight:1.6,marginBottom:"0.8rem"}}>
            Watch the <b style={{color:pal.warmT}}>error</b>, not the picture. It's the bit that proves the sum has
            somewhere to land: <b style={{color:pal.sageT}}>the answer stops depending on how you sliced</b>.
          </div>

          <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
            boxShadow:dark?"0 8px 40px rgba(0,0,0,0.55)":"0 8px 36px rgba(0,0,0,0.13)"}}>
            {/* Header */}
            <div style={{
              background:dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)",
              padding:"0.8rem 1.3rem",
              display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                  color:"rgba(255,255,255,0.75)"}}>f(x) = sin(x)+1.2 on [0,π]</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:"#fff",fontWeight:700}}>{bars} rectangles</div>
              </div>
              <div style={{textAlign:"right"}}>
                {/* The error is drawn below the plot as a bar with its own
                    large readout, so it is not printed here as well: a small
                    grey copy says the same number worse and competes with the
                    sum it sits above. The header keeps the two numbers being
                    compared. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
                  color:"rgba(255,255,255,0.55)"}}>
                  your sum
                </div>
                <motion.div key={bars} initial={{scale:1.18}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:18}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
                    color:"#fff",fontWeight:800,lineHeight:1}}>{approx.toFixed(3)}</motion.div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                  color:"rgba(255,255,255,0.6)"}}>true: {trueArea.toFixed(3)}</div>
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
              <svg viewBox={`0 0 ${W} ${H+16}`} width="100%" style={{display:"block"}}>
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
                  sx={(W-38)/(b-a)} sy={(H-28)/2.8} dark={dark} xLabel="x (rad)"/>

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
                  fontSize={14} fontFamily="Fraunces,serif" fill={pal.warm} fontWeight={700}>
                  f(x)
                </text>
              </svg>
            </div>

            {/* Slider */}
            <div style={{padding:"0.85rem 1.3rem",
              background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
              borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
              {/* The bar below is the error itself, drawn to scale,
                  collapsing toward nothing as the slider is pushed right.
                  "Error shrinks as n grows" is otherwise a sentence with
                  nothing on screen showing it shrink. */}
              {/* The line stating what the slider proves is set at reading
                  weight, not as the smallest text on the panel. */}
              <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                marginBottom:"0.4rem"}}>
                <motion.span key={bars} initial={{opacity:0}} animate={{opacity:1}}
                  style={{color:bars>=50?pal.sageT:pal.warmT,fontWeight:800}}>
                  {bars>=50?"converging to the true area →":"error shrinks as n grows"}
                </motion.span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.5rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                  color:pal.ink2,flexShrink:0}}>error</span>
                <div style={{flex:1,height:12,borderRadius:6,overflow:"hidden",
                  background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"}}>
                  <motion.div animate={{width:`${Math.min(100,Math.abs(approx-trueArea)/1.2*100)}%`}}
                    transition={{type:"spring",stiffness:120,damping:20}}
                    style={{height:"100%",background:bars>=50?pal.sage:pal.warm,borderRadius:6}}/>
                </div>
                <motion.span key={`e${bars}`} initial={{scale:1.2}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:18}}
                  style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:bars>=50?pal.sageT:pal.warmT,minWidth:64,textAlign:"right"}}>
                  {Math.abs(approx-trueArea).toFixed(3)}
                </motion.span>
              </div>
              <PiSlider min={1} max={80} value={bars} color={pal.warm} dark={dark}
                readout={`n = ${bars} rectangle${bars===1?"":"s"}`}
                onChange={e=>setBars(Number(e.target.value))}/>
              <motion.div key={Math.round(bars/10)} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>
                {bars<=5&&"Look at the gaps. The curve bulges over the box here and ducks under it there."}
                {bars>5&&bars<=20&&"Better. They're hugging the curve now, and the error halves every time n doubles."}
                {bars>20&&bars<=50&&"The rectangles have all but vanished and the sum has stopped wandering."}
                {bars>50&&<>The sum is now <strong style={{color:pal.sageT}}>{approx.toFixed(4)}</strong>. The true integral is {trueArea.toFixed(4)}. Push n further and that gap keeps closing. The limit of it <em>is</em> the integral, not a good guess at it.</>}
              </motion.div>
            </div>
          </div>

          {/* The formal definition */}
          <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
            boxShadow:dark?"0 4px 20px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}}>
            <div style={{background:pal.sage,padding:"0.75rem 1.2rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                color:"#fff",fontWeight:700}}>The formal definition</div>
            </div>
            <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
              padding:"0.9rem 1.2rem",border:`1.5px solid ${pal.sage}`,borderTop:"none",
              fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
              {/* The object this slide is about, at hero size. Each symbol
                  gets its own chip naming what it is, and a closing line says
                  when you reach for the definition instead of a rule, so the
                  facts under it do not run together as one grey sentence. */}
              <div style={{fontSize:"2.3rem",fontWeight:800,color:pal.sageT,
                lineHeight:1.35,letterSpacing:"-0.02em",marginBottom:"0.6rem"}}>
                ∫ₐᵇ f(x) dx = lim<sub style={{fontSize:"1rem"}}>n→∞</sub> Σ <span style={{color:pal.warmT}}>f(xᵢ)·Δx</span>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(135px,1fr))",
                gap:"0.45rem",marginBottom:"0.6rem"}}>
                {[
                  {s:"∫",c:pal.sage,t:<>An elongated <b style={{color:pal.sageT}}>S</b>, Leibniz wrote it for <i>summa</i>. Nobody ever tells you that, so the scariest symbol in the subject is really just the word sum.</>},
                  {s:"dx",c:pal.warm,t:<>The <b style={{color:pal.warmT}}>width</b> of one slice, after it has been shrunk past every finite size.</>},
                  {s:"f(xᵢ)",c:pal.warm,t:<>The <b style={{color:pal.warmT}}>height</b> of that slice. Height times width is its area.</>},
                ].map(({s,c,t})=>(
                  <div key={s} style={{borderRadius:11,padding:"0.6rem 0.75rem",
                    border:`1.5px solid ${c}66`,background:dark?`${c}12`:`${c}08`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                      color:c,marginBottom:"0.2rem"}}>{s}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
                      lineHeight:1.55}}>{t}</div>
                  </div>
                ))}
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
                <b style={{color:pal.sageT}}>Reach for this definition</b> when no rule applies: a
                function you only have as data points, a shape with no formula, a number a computer
                spat out. Every one of those is this sum, stopped early.
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>

    {phase>=1&&<>
      {/* The givens are chips, the asked-for thing is its own emphasised
          line, and the tip says the thing that actually cracks the
          question. */}
      {/* The bridge hands over from the slider just pushed to the question
          about to be asked. */}
      {/* The bridge hands over from what the slicing did, at whatever n the
          reader stopped on, into the needle the question is about. It cannot
          claim eighty rectangles have crawled across the screen, which is
          true only at maximum n, and the curve under them is sin(x)+1.2 on
          [0,π], not slivers of held-fixed speed. */}
      <MCQ dark={dark} topic="Varying rate vs constant rate"
        accent={pal.warm}
        flavour="work"
        bridge="Every rectangle held the curve's height fixed across a sliver, and the work was making the slivers thin enough that the lie stopped mattering. A speedometer needle tells that lie once, across an hour."
        coachTip="This isn't about a car. It's about when one multiplication is allowed to stand in for a whole pile of them."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.2,marginBottom:"0.5rem"}}>0 → 30 m/s in 10 s</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.6rem"}}>
            {["speed at t=0 is 0","speed at t=10 is 30","in between, unknown"].map(t=>(
              <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
            ))}
          </div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            So why isn't <b style={{color:pal.warmT}}>30 × 10</b> the distance?
          </div>
        </>}
        options={[
          "Because 30 m/s was only the final speed: it varied the whole time, and each instant contributes differently",
          "Because you need to know acceleration",
          "You can: distance = speed × time",
          "Because 10 seconds is too short",
        ]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={pal.warm} steps={[
            <>At t = 0 the speed was <strong>0</strong>, not 30.</>,
            <>So 30 × 10 bills the whole trip at a speed the car only touched in its final instant, including the stretch where it was still sitting there.</>,
          ]}/>
          <ExFormula dark={dark} accent={pal.warm} formula="∫ v(t) dt"
            caption={<>The honest answer: the sum of v(t)·dt across every instant, which is the slicing you
              just did by hand.</>}/>
        </>}
        takeaway={<>Speed × time is only ever legal when the speed holds still. The moment a rate varies, the product becomes a sum, and the sum becomes an integral.</>}
        hint="One question settles it: did the car ever hold 30 m/s, or did it only arrive at 30 m/s? Then go back to your own slices and ask what the first one was worth."
        onAnswer={v=>{if(v){setAns(true);}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* The five rate/total pairs are chips, not a comma list buried in a
            paragraph: they are the recognition pattern the whole module runs
            on, and a comma list is the one place the eye never stops. */}
        <div style={{padding:"0.95rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.65rem"}}>
            The integral answers exactly one question, asked in a hundred costumes:{" "}
            <span style={{color:pal.sageT}}>given a varying rate, what is the total?</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:"0.4rem"}}>
            {[["speed","distance"],["power","energy"],["force","work"],["density","mass"],["flow","volume"]].map(([r,t])=>(
              <div key={r} style={{borderRadius:9,padding:"0.45rem 0.6rem",textAlign:"center",
                border:`1.5px solid ${pal.sage}55`,background:dark?`${pal.sage}12`:`${pal.sage}08`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,color:pal.ink}}>
                {r} <span style={{color:pal.sageT}}>→</span> {t}
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.65rem"}}>
            Five different subjects. One arrow, and the arrow is always ∫.
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="∫ₐᵇ f(x)dx = lim(n→∞) Σ f(xᵢ)·Δx : infinitely many infinitely thin slices"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
    </>}
  </>
}



function Int_S2({next,dark}){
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

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand} size="0.84rem" track="0.16em">Signed Area</SlideEyebrow>
      {/* The integral itself is the hero, with the live b inside it, and the
          instruction is two words on a pill. The one claim that remains, that
          below the axis counts negative, is the thing the red lobe below
          actually shows. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em",marginBottom:"0.3rem"}}>
        ∫₀<motion.sup key={bVal.toFixed(2)} initial={{scale:1.35}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sandT,fontSize:"1.4rem"}}>{bVal.toFixed(2)}</motion.sup>{" "}
        sin(x) dx
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,marginBottom:"0.55rem",lineHeight:1.5}}>
        How far can the total climb before it starts losing ground?
      </div>
      <DoPill dark={dark} color={pal.sand} cue="↔">Drag b</DoPill>
      {/* What dragging PROVES: push b all the way to 2π and the running
          total comes back to where it started, which no "area" in the
          everyday sense ever does. Stating the claim is not proving it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem",textAlign:"center"}}>
        Area below the axis counts <b style={{color:"#c03050"}}>negative</b>.
        <span style={{display:"block",fontSize:"1.15rem",color:pal.ink2,marginTop:"0.2rem"}}>
          Push b the whole way and the total comes back to zero. That round trip is the proof:
          an integral is a running balance, not a quantity of paint.
        </span>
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",color:"#fff",fontWeight:800,
          letterSpacing:"-0.01em"}}>
          ∫₀^b sin(x) dx
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
            color:"rgba(255,255,255,0.6)"}}>signed total</div>
          <motion.div key={signedArea.toFixed(2)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",color:"#fff",fontWeight:800,lineHeight:1}}>
            {signedArea.toFixed(3)}
          </motion.div>
        </div>
      </div>
      <div style={{background:dark?"#0e1208":"#f4f8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Signed area is the whole point of this slide and cannot be read
              off a bare line, so the frame numbers the y axis and the +1 and
              −1 lobes become measurable rather than merely coloured. x is an
              angle in radians; the π and 2π captions along the bottom edge
              are the landmarks the narration names. y is drawn at 85/2.5 px
              per unit, x at 290/7. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H}
            sx={(W-30)/7} sy={(H/2-15)/2.5} dark={dark} xLabel="x (rad)"/>
          {/* Positive area, sage */}
          {posPts&&<polygon points={posPts} fill={pal.sage} opacity={0.4}/>}
          {/* Negative area, warm/red, only appears past π */}
          {negPts&&<polygon points={negPts} fill="#c03050" opacity={0.35}/>}
          {/* Curve */}
          <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
          {/* Draggable finish line */}
          <line x1={sx(bVal)} y1={10} x2={sx(bVal)} y2={H-10} stroke={pal.sand} strokeWidth={2} strokeDasharray="4,3"/>
          <circle cx={sx(bVal)} cy={sy(f(bVal))} r={5} fill={pal.sand} stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={2}/>
          <text x={sx(bVal)} y={22} fontSize={15} fontFamily="DM Mono" fontWeight={700}
            fill={pal.sand} textAnchor="middle">b</text>
          {["0","π","2π"].map((label,i)=>(
            <text key={i} x={sx([0,Math.PI,2*Math.PI][i])} y={H-4}
              fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a9878":"#6a8060"} textAnchor="middle">{label}</text>
          ))}
        </svg>
      </div>
      <div style={{padding:"0.85rem 1.3rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <PiSlider min={0.05} max={TWO_PI} step={0.02} value={bVal} color={pal.sand} dark={dark}
          readout={`b = ${bVal.toFixed(2)}`}
          onChange={e=>handleSlide(Number(e.target.value))}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",margin:"0.5rem 0"}}>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,textAlign:"center",
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sageT,fontWeight:700}}>above axis (green)</div>
            <motion.div key={posArea.toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:pal.sageT,fontWeight:800}}>+{posArea.toFixed(3)}</motion.div>
          </div>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,textAlign:"center",
            background:"rgba(192,48,80,0.1)",border:"1.5px solid rgba(192,48,80,0.3)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"#c03050",fontWeight:700}}>below axis (red)</div>
            <motion.div key={negArea.toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:"#c03050",fontWeight:800}}>
              {/* toFixed prints an ASCII hyphen, and prints one on a value
                  rounding to zero too, so the card would read "-0.000" the
                  instant b crosses π. The sign is decided on the value, in
                  the same true minus the rest of the module uses. */}
              {(negArea<-0.0005?"−":"")+Math.abs(negArea).toFixed(3)}</motion.div>
          </div>
        </div>
        <motion.div key={Math.round(bVal*10)} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
          {bVal<Math.PI-0.05&&"Still climbing. Every slice out here sits above the axis, so every slice adds."}
          {Math.abs(bVal-Math.PI)<=0.05&&<strong style={{color:pal.sageT}}>Peak. +2, right at b=π, and the very next step starts giving it back.</strong>}
          {bVal>Math.PI+0.05&&bVal<TWO_PI-0.05&&"Past π, sin(x) has gone negative. Every new slice now takes something off."}
          {bVal>=TWO_PI-0.05&&<strong style={{color:pal.warmT}}>Back to zero at b=2π: the red lobe ate the green one whole.</strong>}
        </motion.div>
      </div>
    </motion.div>

    {!explored&&<DoPill dark={dark} color={pal.sand} cue="→">Drag past π</DoPill>}

    {explored&&<>
      {/* The two quantities just distinguished get one bordered card each,
          in the colours they already wear in the graph above, and the rule
          that separates them is the hero line. The idea does not survive as
          one 1.03rem paragraph wearing a warning emoji, below the body floor
          and below the weight it deserves. */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"0.9rem",
          background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.07)",
          border:`2px solid ${pal.sand}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
          ⚠ This one catches everybody once
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
          "Signed area" and "area" are two different numbers, and only one of them is ∫f.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
              color:pal.sageT,marginBottom:"0.25rem"}}>∫₀²π sin x dx = 0</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
              <b style={{color:pal.sageT}}>Signed.</b> The red lobe cancels the green one exactly. This is the number the slider just landed on.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:"2px solid #c03050",background:dark?"rgba(192,48,80,0.14)":"rgba(192,48,80,0.07)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
              color:"#c03050",marginBottom:"0.25rem"}}>enclosed area = 4</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
              <b style={{color:"#c03050"}}>Unsigned.</b> 2 above plus 2 below. Paint does not cancel paint.
            </div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.8rem"}}>
          <b style={{color:pal.sandT}}>So read the question first.</b> A word like "enclosed", "total"
          or "how much paint" means unsigned: integrate <b style={{color:pal.sandT}}>|f(x)|</b>, or split at
          each zero and flip the sign of every negative piece. A word like "net", "displacement"
          or "change" means you wanted the signed one all along.
        </div>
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
      <MCQ dark={dark} topic="Cancellation over a full period"
        accent={pal.sand}
        flavour="predict"
        bridge="You dragged sine the whole way round and watched the red lobe eat the green one back to nothing. Cosine sets off from a different height."
        coachTip="Signed total and total area are two different quantities, and they agree only while the curve stays on one side of the axis. Over a full turn, cosine does not."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.sandT,lineHeight:1.2,marginBottom:"0.5rem"}}>∫₀²π cos(x) dx</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            Same full turn, different curve. What is the <b style={{color:pal.sandT}}>signed</b> total?
          </div>
        </>}
        options={["0","2","−2","4"]}
        correct={0}
        // The one idea that makes the rest obvious leads: a whole turn cannot
        // care where it was started. The three regions, which are the
        // definition's own shape, become the confirmation.
        explanation={<>
          <div style={{marginBottom:"0.85rem"}}>
            A whole turn cannot care where you started it. You just dragged sine out from zero and
            watched it hand everything back; cosine is that same wave already a quarter turn along,
            so it has exactly the same cancelling to do, only in a different order.
          </div>
          <ExFacts dark={dark} accent={pal.sand} items={[
            { term:"[0, π/2]", does:"Above the axis", note:"a positive quarter" },
            { term:"[π/2, 3π/2]", does:"Below the axis", note:"the whole negative middle hump" },
            { term:"[3π/2, 2π]", does:"Above again", note:"the matching positive quarter" },
          ]}/>
          <div style={{marginTop:"0.75rem"}}>
            The negative middle is exactly as big as the two positive ends put together, so the signed
            total is <strong>0</strong>.
          </div>
          <ExNote dark={dark} accent={pal.sand} label="Confirmed on the next slide">
            The antiderivative agrees: sin(2π) − sin(0) = 0.
          </ExNote>
        </>}
        takeaway={<>Any function that spends a full period as much below the axis as above it integrates to zero, whatever its formula. Symmetry answers these before algebra gets a chance.</>}
        hint="Nothing here needs integrating. One word in that question is doing all of the work, and the word is signed. Decide what the curve is worth while it is under the axis, then look at the full turn again."
        onAnswer={v=>{if(v){setAns(true);}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* No green strip restating that the signed area is 0 and that
            signed and unsigned area differ: the trap card makes that point
            two screens earlier and the takeaway makes it better. The badge
            below carries the formula the slide leaves you with. */}
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Signed area: above = +, below = − · unsigned: integrate |f| or split"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
    </>}
  </>
}

// ── S3: Fundamental Theorem ───────────────────────────────────────────────────
function Int_S3({next,dark}){
  const pal=P(dark)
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
      if(yv>3.8)continue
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

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">The Fundamental Theorem of Calculus</SlideEyebrow>

      {/* The hook frames the surprise without giving away which way it
          goes. Naming FTC Part 1 in plain English here, three blocks before
          the widget meant to make the reader discover it, hands over the
          result in advance. The historical setup sits here instead. */}
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          For two thousand years, two separate trades.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink2,lineHeight:1.75}}>
          Tangents on one side of mathematics, areas on the other, and no reason
          to think the two answers had anything to do with each other.
        </div>
      </div>

      {/* The reframing that makes this theorem obvious instead of memorised.
          Differentiation and integration are not two subjects that happen to
          be linked by a formula: they are the two questions you can ask about
          ONE curve, and each undoes the other. Once that is on screen, the
          two halves of the theorem stop being facts to keep straight and
          become the same fact read in two directions. */}
      <div style={{borderRadius:14,padding:"1rem 1.1rem",marginBottom:"1.1rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
          There is only <span style={{color:pal.sageT}}>one curve</span> here, and two questions you
          can ask it.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
          {[
            {q:"How steep is it right here?",a:"the derivative",c:pal.warm,
             s:"A local question. Zoom in far enough and the curve looks like a straight line: report its slope."},
            {q:"How much has piled up so far?",a:"the integral",c:pal.sage,
             s:"A global question. Sweep across the curve and report the running total underneath it."},
          ].map(({q,a,c,s})=>(
            <div key={a} style={{borderRadius:12,padding:"0.85rem 1rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",fontWeight:700,
                color:pal.ink,lineHeight:1.4,marginBottom:"0.3rem"}}>{q}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:800,
                color:c,marginBottom:"0.3rem"}}>{a}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,lineHeight:1.55}}>{s}</div>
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

    {/* The widget does not open with a control. It opens with x pinned at
        0.60 and two calls to make about what doubling x does to the shaded
        area; the sweep to 1.20 is the verdict on those calls, and the slider
        unlocks behind it. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1.1rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.5)":"0 8px 36px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)",
        padding:"0.8rem 1.3rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        {/* The integrand and the live x, the two things the reader has to
            hold while making the two calls below, are set above caption
            size. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:"rgba(255,255,255,0.72)"}}>
          f(x) = x²/2 + 1/2
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:"#fff",fontWeight:800}}>
          x = {xVal.toFixed(2)}
        </div>
      </div>
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
            sx={(X1-X0)/3} sy={(Y0-Y1)/4} dark={dark}/>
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
            fill={pal.sand} textAnchor="middle">x</text>
        </svg>
      </div>
      <div style={{padding:"0.85rem 1.3rem",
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
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sageT,fontWeight:700}}>area so far, A(x)</div>
            <motion.div key={A(xVal).toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",color:pal.sageT,fontWeight:800}}>{A(xVal).toFixed(3)}</motion.div>
          </div>
          <div style={{padding:"0.55rem 0.7rem",borderRadius:9,textAlign:"center",
            background:dark?`${pal.warm}18`:`${pal.warm}0c`,border:`1.5px solid ${pal.warm}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.warmT,fontWeight:700}}>
              {called?"growth rate of A":"curve height, f(x)"}
            </div>
            <motion.div key={f(xVal).toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",color:pal.warmT,fontWeight:800}}>{f(xVal).toFixed(3)}</motion.div>
          </div>
        </div>

        {!called ? <div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55,marginBottom:"0.8rem"}}>
            x is parked at <b style={{color:pal.sandT}}>{X_START.toFixed(2)}</b> and the shaded
            area behind it is <b style={{color:pal.sageT}}>{A(X_START).toFixed(3)}</b>. Say what
            happens when x goes out to <b style={{color:pal.sandT}}>{X_END.toFixed(2)}</b>, twice
            as far along the axis, before you are allowed to move it. The obvious answer is the wrong one.
          </div>
          {[
            {k:"pred",q:"1 · What does the shaded area do?",v:pred,set:setPred,opts:[
              {v:"double",t:`Doubles, to about ${(2*A(X_START)).toFixed(2)}`},
              {v:"more",t:"More than doubles"},
              {v:"less",t:"Less than doubles"}]},
            {k:"fast",q:"2 · And where is the area gaining fastest?",v:fast,set:setFast,opts:[
              {v:"back",t:"Back at x = 0.60"},
              {v:"out",t:"Out at x = 1.20"},
              {v:"same",t:"The same at both"}]},
          ].map(({k,q,v,set,opts})=>(
            <div key={k} style={{marginBottom:"0.8rem"}}>
              {/* These are the two questions the whole widget is gated on,
                  so they are set at reading size rather than as uppercase
                  eyebrow labels smaller than the options beneath them. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:700,
                color:pal.ink,lineHeight:1.45,marginBottom:"0.5rem"}}>{q}</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",gap:"0.5rem"}}>
                {opts.map(o=>{
                  const on=v===o.v
                  return <motion.button key={o.v} whileHover={{y:-2}} whileTap={{scale:0.97}}
                    onClick={()=>set(o.v)}
                    style={{padding:"0.7rem 0.75rem",borderRadius:12,cursor:"pointer",textAlign:"left",
                      border:`2.5px solid ${on?pal.sand:pal.bdr}`,
                      background:on?(dark?`${pal.sand}22`:`${pal.sand}12`):pal.card,
                      fontFamily:"'Fraunces',serif",fontSize:"1.1rem",
                      fontWeight:on?800:600,color:on?pal.sandT:pal.ink,lineHeight:1.35}}>
                    {o.t}
                  </motion.button>
                })}
              </div>
            </div>
          ))}
          <motion.button whileHover={ready?{y:-2,scale:1.01}:{}} whileTap={ready?{scale:0.98}:{}}
            onClick={()=>{if(!ready)return;setCalled(true);playSound(callOk?"correct":"wrong")}}
            disabled={!ready}
            style={{width:"100%",padding:"0.95rem",borderRadius:14,border:"none",
              cursor:ready?"pointer":"default",opacity:ready?1:0.45,
              background:ready?pal.ink:pal.bdr,color:ready?(dark?"#181510":"#fff"):pal.ink2,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800}}>
            {ready?"Commit, then let x move":"Answer both, then commit"}
          </motion.button>
        </div> : <>
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.95}}
            style={{padding:"1rem 1.05rem",borderRadius:16,marginBottom:"0.8rem",
              border:`2px solid ${callOk?pal.sage:"#A32D2D"}`,
              background:callOk?(dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.09)"):"rgba(163,45,45,0.1)",
              display:"flex",flexDirection:"column",gap:"0.7rem"}}>
            <Coach mood={callOk?"correct":"wrong"} size={46} showBubble autoSpeak dark={dark}
              message={callOk
                ? "Both calls good, and you made them before the picture did."
                : "The sweep has settled it. Now put those two numbers beside what you said."}/>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(135px,1fr))",gap:"0.5rem"}}>
              {[
                {l:"A at 0.60",v:A(X_START).toFixed(3),c:pal.sageT},
                {l:"A at 1.20",v:A(X_END).toFixed(3),c:pal.sageT},
                {l:"the ratio",v:`×${(A(X_END)/A(X_START)).toFixed(2)}`,c:pal.warmT},
              ].map(({l,v,c})=>(
                <div key={l} style={{borderRadius:11,padding:"0.5rem 0.6rem",textAlign:"center",
                  border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>{l}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,color:c}}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
              Twice the width, <b style={{color:pal.warmT}}>2.64 times the area</b>. The strips you
              added on the way out are taller than the ones you laid down near zero, because the
              curve is higher out there, so every new strip of the same width buys more area than
              the last one did. Which means A cannot climb at a steady speed, and it pins down the
              speed it does climb at: <b style={{color:pal.warmT}}>the height of the curve at the
              edge you are pushing</b>, {f(X_START).toFixed(2)} back at 0.60 and {f(X_END).toFixed(2)} out
              at 1.20, and nothing else.
            </div>
          </motion.div>
          <DoPill dark={dark} color={pal.sand} cue="↔">Now drag x anywhere</DoPill>
          <PiSlider min={0.05} max={2.4} step={0.02} value={xVal} color={pal.sand} dark={dark}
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
      <div style={{background:pal.warm,padding:"0.6rem 1.15rem",display:"flex",
        alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>FTC, part 1</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
          color:"rgba(255,255,255,0.92)",fontWeight:700}}>the name for what you just watched</span>
      </div>
      <div style={{padding:"1rem 1.15rem",background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
          fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em",
          marginBottom:"0.7rem"}}>
          <span style={{color:pal.sageT}}>d/dx</span>[∫₀ˣ f(t) dt] = <span style={{color:pal.warmT}}>f(x)</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.72,marginBottom:"0.7rem"}}>
          Nudge x forward by a hair dx and A picks up that orange sliver,
          <b style={{color:pal.warmT}}> f(x)·dx</b> of new area. Divide by dx and you have the rate
          A is growing at; shrink dx to nothing and the rate is exactly f(x), which is why the
          panel above stopped calling that number a height and started calling it a speed.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          <b style={{color:pal.sageT}}>So the two trades are inverse.</b> Accumulating undoes
          differentiating, do one then the other and you are back where you started, and that is
          why every antiderivative you will ever learn is just a derivative rule read right to left.
        </div>
      </div>
    </motion.div>}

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
      <div style={{background:pal.sage,padding:"0.6rem 1.15rem",display:"flex",
        alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>FTC, part 2</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
          color:"rgba(255,255,255,0.9)",fontWeight:700}}>the one you will actually compute with</span>
      </div>
      <div style={{padding:"1rem 1.15rem",background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
          fontWeight:800,color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.02em",
          marginBottom:"0.7rem"}}>
          ∫ₐᵇ f(x) dx = F(b) − F(a)
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginBottom:"0.7rem"}}>
          An infinite sum, replaced by <span style={{color:pal.sageT}}>one subtraction</span>.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(165px,1fr))",gap:"0.5rem",
          marginBottom:"0.75rem"}}>
          {[
            {n:"1",t:"Find any F with F′ = f",s:"Any one will do. Two antiderivatives differ by a constant, and the constant cancels in the subtraction."},
            {n:"2",t:"Evaluate at both ends",s:"F(b), then F(a). Two numbers, no limits, no rectangles."},
            {n:"3",t:"Subtract",s:"F(b) − F(a) is the exact area, not an approximation to it."},
          ].map(({n,t,s})=>(
            <div key={n} style={{borderRadius:11,padding:"0.6rem 0.8rem",
              border:`1.5px solid ${pal.sage}66`,background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.6)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.2rem"}}>{n} · {t}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.55}}>{s}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          <b style={{color:pal.sageT}}>What it buys you:</b> the slicing from the first slide is
          honest but hopeless by hand, since exactness needs infinitely many rectangles. Part 2
          says you never have to take that limit again, because somebody already took it, once,
          when they differentiated F. <b style={{color:pal.sageT}}>Reach for it whenever you can
          name an antiderivative</b>, and fall back to slicing only when you cannot.
        </div>
      </div>
    </motion.div>

    {/* Worked example */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.4)":"0 4px 22px rgba(0,0,0,0.1)"}}>
      <div style={{background:dark?"#141008":"#f5f0e8",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,fontWeight:700}}>
        Watch it work: ∫₀² (x²/2 + 1/2) dx
      </div>

      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
            fill={pal.warm} fontWeight={700}>f(x)</text>

          {phase>=1&&<>
            <line x1={sx(2)} y1={10} x2={sx(2)} y2={sy(0)}
              stroke={pal.sage} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.7}/>
            {/* Pinned 14px under the axis rather than to the now taller
                bottom edge, so a and b read as captions on the axis instead
                of floating in the strip below it. */}
            <text x={sx(2)} y={sy(0)+14} fontSize={13} fontFamily="DM Mono"
              fill={pal.sage} textAnchor="middle" fontWeight={700}>b=2</text>
          </>}
          <text x={sx(0)} y={sy(0)+14} fontSize={13} fontFamily="DM Mono"
            fill={dark?"#9a8a68":"#8a7a60"} textAnchor="middle">a=0</text>
          {[1,2,3].map(y=>(
            <text key={y} x={20} y={sy(y)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#9a8a68":"#8a7a60"} textAnchor="end">{y}</text>
          ))}
        </svg>
      </div>

      <div style={{padding:"0.9rem 1.2rem",
        background:dark?"rgba(0,0,0,0.15)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${pal.bdr}`}}>
        <AnimatePresence mode="wait">
          <motion.div key={phase} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            exit={{opacity:0}}>
            {phase===0&&<>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
                First you need an F whose derivative is f(x) = x²/2 + 1/2:
                <br/>
                {/* F is what this whole example is built to produce, so it
                    is not set smaller than the line asking for it. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                  color:pal.warmT,fontWeight:800,lineHeight:1.6}}>F(x) = x³/6 + x/2</span>
                <br/>
                <span style={{color:pal.ink2,fontSize:"1.15rem"}}>
                  Verify: F′(x) = x²/2 + 1/2 = f(x) ✓
                </span>
              </div>
              <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                onClick={()=>setPhase(1)}
                style={{background:pal.warm,border:"none",borderRadius:10,
                  padding:"0.6rem 1.3rem",color:"#fff",fontSize:"0.97rem",
                  fontWeight:700,cursor:"pointer"}}>
                Evaluate at a and b →
              </motion.button>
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
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                      color:pal.sageT,fontWeight:700}}>{l}</span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:i===2?"1.35rem":"1.2rem",
                      color:i===2?pal.warmT:pal.ink,fontWeight:i===2?800:500}}>{r}</span>
                  </motion.div>
                ))}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.8}}>
                The shaded area is exactly <strong style={{color:pal.warmT}}>7/3</strong>.
                Two evaluations and a subtraction. That is the whole computation, and it's exact.
              </div>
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
    <MCQ dark={dark} topic="Evaluating F, not f"
      accent={pal.sage}
      flavour="trap"
      bridge="The worked example put F in front of you and then did the subtracting itself. Part 2 is that subtraction: F at the top end, F at the bottom end, and the gap between the two values."
      coachTip="Three of these four are clean numbers reached by correct arithmetic carried out on the wrong object. Arriving somewhere tidy proves nothing here."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.6rem"}}>
          {["f(x) = x²","F(x) = x³/3","F′ = f ✓"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.2,marginBottom:"0.4rem"}}>∫₁³ x² dx</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          The antiderivative is handed to you. What is the <b style={{color:pal.sageT}}>integral</b>?
        </div>
      </>}
      options={["26/3 ≈ 8.67","9 − 1 = 8","3³ − 1³ = 26","27/3"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>F(3) = <strong>27/3</strong> and F(1) = <strong>1/3</strong>, so the integral is <strong>26/3</strong>.</>,
          <>Two evaluations and one subtraction replaced an infinite sum.</>,
        ]}/>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"9 − 1", does:"Evaluated f", note:"the original function, not F" },
          { term:"26", does:"Dropped the /3", note:"the division that F carries went missing" },
          { term:"27/3", does:"Lost the lower limit", note:"F(a) was never subtracted" },
        ]}/>
      </>}
      takeaway={<>Part 2 only ever fails you in one place: substituting into the wrong function, or dropping the lower endpoint. The integration itself is finished the moment you have F.</>}
      hint="Two functions are sitting in the chips above and only one of them is allowed anywhere near the endpoints. Pick that one, feed it 3, feed it 1, and then decide what to do with the pair it hands back."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here saying the result is found with two evaluations and
          one subtraction: that is the explanation's own second step verbatim,
          and the inverse-operations idea beside it is what the card opening
          the slide already says. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="FTC: ∫ₐᵇf = F(b)−F(a) · d/dx[∫ₐˣf] = f(x)"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Int_S4({next,dark}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const rules=[
    {f:"xⁿ",   F:"xⁿ⁺¹/(n+1) + C", col:"#d04808",
     note:"Power rule reversed. Raise exponent by 1, divide by the new exponent. Works for any n ≠ −1.",
     ex:"∫x³ dx = x⁴/4 + C"},
    // The reason the exception exists leads, because it is the shorter route
    // and makes the rest follow; naming the case first and giving the rule
    // second puts them the wrong way round.
    {f:"1/x",  F:"ln|x| + C",        col:"#7050d0",
     note:"The one exponent the power rule cannot touch: raise −1 by one and you land on 0, and then the rule wants you to divide by it. So this case needs a rule of its own, and d/dx[ln x]=1/x is that rule. The absolute value handles x<0.",
     ex:"∫(1/x) dx = ln|x| + C"},
    {f:"eˣ",   F:"eˣ + C",           col:pal.sage,
     note:"My favourite one. eˣ is its own derivative and its own antiderivative, so nothing happens to it at all.",
     ex:"∫eˣ dx = eˣ + C"},
    {f:"sin x",F:"−cos x + C",        col:"#c03050",
     note:"d/dx[−cos x] = sin x. That minus sign is the whole rule, and it's the first thing everyone drops.",
     ex:"∫sin x dx = −cos x + C"},
    {f:"cos x",F:"sin x + C",         col:"#2060c0",
     note:"d/dx[sin x] = cos x. The trig derivatives run in a loop: sin→cos→−sin→−cos→sin. Four steps and you are exactly where you began, which is why this table never needs a fifth line.",
     ex:"∫cos x dx = sin x + C"},
  ]

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">Antiderivatives</SlideEyebrow>

      {/* Hook: typographic, no dark box */}
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Every derivative rule runs in reverse.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink2,lineHeight:1.8}}>
          The antiderivative F(x) of f(x) is any function whose derivative is f.
        </div>
      </div>

      {/* The object this slide is about, at hero size. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
        fontWeight:800,color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.7rem"}}>
        ∫ f(x) dx = F(x) <span style={{color:"#7050d0"}}>+ C</span>
      </div>

      {/* The three curves are drawn, stacked, with their tangents at the
          same x: three different functions, one identical slope. "+C, because
          x², x²+5 and x²−12 all have the same derivative" is otherwise a
          claim with nothing on screen backing it, and the picture is the
          argument. */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.5rem",
        border:`2px solid #7050d055`,background:dark?"rgba(112,80,208,0.08)":"rgba(112,80,208,0.04)"}}>
        <svg viewBox="0 0 300 166" width="100%" style={{display:"block"}}>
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
          <Axes ox={150} oy={116.4} W={300} H={166} sx={52} sy={12.8} minPxX={44} dark={dark}/>
          {/* The one thing this picture exists to say is that C moves a curve
              up or down and does nothing whatever to its slope, so the three
              curves separate out of a single parabola on entry, tangents
              already drawn and staying visibly parallel the whole way. Three
              curves already apart on arrival put the claim on display instead
              of letting it happen in front of the reader. */}
          {(()=>{
            const sxc=v=>150+v*52, syc=v=>116.4-v*12.8
            const SHIFTS=[{c:4,lab:"x²+4"},{c:0,lab:"x²"},{c:-2,lab:"x²−2"}]
            const xt=1.1, slope=2*xt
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
                <text x={sxc(-2)+4} y={syc(4+c)-4} fontSize={13} fontFamily="DM Mono"
                  fill="#7050d0" fontWeight={700}>{lab}</text>
              </motion.g>
            })
          })()}
          <text x={150} y={161} fontSize={13} fontFamily="DM Mono" fill={pal.warm}
            fontWeight={700} textAnchor="middle">same slope 2x, every time</text>
        </svg>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.75,marginBottom:"1.2rem"}}>
        Three different functions, three identical tangents. Drop the{" "}
        <strong style={{color:"#7050d0"}}>+C</strong> and you silently discard
        infinitely many valid answers.
      </div>

      {/* Three notation chips: horizontal, colorful */}
      <div style={{display:"flex",gap:"0.5rem",marginBottom:"1.2rem",flexWrap:"wrap"}}>
        {[
          {sym:"∫ f(x) dx", desc:"indefinite integral", col:pal.warm},
          {sym:"+ C",        desc:"constant of integration, never omit", col:"#7050d0"},
          {sym:"F′(x)=f(x)", desc:"F is an antiderivative of f", col:pal.sage},
        ].map(({sym,desc,col})=>(
          <div key={sym} style={{
            flex:1,minWidth:90,
            borderRadius:12,padding:"0.7rem 0.9rem",
            border:`2px solid ${col}44`,
            background:dark?`${col}12`:`${col}08`,
            textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:col,fontWeight:700,marginBottom:"0.3rem"}}>{sym}</div>
            {/* Set above 0.98rem, which is under the floor for anything a
                learner is meant to read. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,lineHeight:1.45}}>{desc}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Five rule cards: vibrant colored borders */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:600,color:pal.ink,
      marginBottom:"0.5rem"}}>
      These five cover almost everything you'll meet.
    </div>
    <DoPill dark={dark} color={pal.warm} cue="▾" center={false}>Tap a rule</DoPill>
    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {rules.map(({f,F,col,note,ex},i)=>(
        <motion.div key={f}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.04*i}}
          onClick={()=>setPicked(picked===i?null:i)}
          style={{borderRadius:12,cursor:"pointer",overflow:"hidden",
            border:`2px solid ${picked===i?col:`${col}50`}`,
            background:picked===i?dark?`${col}15`:`${col}09`:"transparent",
            boxShadow:picked===i?dark?`0 4px 20px ${col}44`:`0 4px 14px ${col}25`:"none",
            transition:"all 0.2s"}}>
          {/* Rule row */}
          <div style={{padding:"0.65rem 1rem",
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{display:"flex",gap:"0.8rem",alignItems:"center"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:pal.ink2,minWidth:62}}>∫ {f} dx</span>
              <span style={{color:pal.ink2,fontSize:"0.95rem"}}>→</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:col,fontWeight:700}}>{F}</span>
            </div>
            <span style={{color:col,fontSize:"0.85rem",opacity:0.7,
              transform:picked===i?"rotate(180deg)":"rotate(0)",
              transition:"transform 0.25s",display:"inline-block"}}>▼</span>
          </div>
          {/* Expanded detail */}
          {picked===i&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{padding:"0.5rem 1rem 0.8rem",
                borderTop:`1px solid ${col}30`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.75,marginBottom:"0.4rem"}}>{note}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:col,fontWeight:700}}>{ex}</div>
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* Linearity is what turns five rules into every polynomial you will
        ever meet, and it is taught here, before it is needed, with the reason
        it is true rather than just its statement. A formula that appears only
        inside the congratulation box, which renders after the question below
        has been answered correctly, has not been taught at all. */}
    <div style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
        The rule that multiplies the other five
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
        fontWeight:800,color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.6rem"}}>
        ∫[a·f + b·g] dx = a∫f dx + b∫g dx
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.55rem"}}>
        Integration splits across plus signs, and constants walk straight out of it.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginBottom:"0.6rem"}}>
        Not a new fact: it is the slicing definition showing through. Each slice of a sum of two
        functions is the slice of one plus the slice of the other, and adding a pile of sums in
        any order gives the same total. Differentiation splits the same way, and this is that rule
        read right to left.
      </div>
      <div style={{borderRadius:11,padding:"0.7rem 0.9rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.65)",
        border:`1.5px solid ${pal.sage}55`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink,
          fontWeight:700,lineHeight:1.7}}>
          ∫(3x² − 5cos x) dx = 3·<span style={{color:pal.sageT}}>(x³/3)</span> − 5·<span style={{color:pal.sageT}}>(sin x)</span> + C = x³ − 5 sin x + C
        </div>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,marginTop:"0.6rem"}}>
        <b style={{color:pal.sageT}}>What it buys you:</b> every polynomial, and every sum of the
        five above, becomes term-by-term work. One <b style={{color:"#7050d0"}}>+C</b> at the end
        covers the lot, because a sum of constants is still one constant.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginTop:"0.5rem"}}>
        Where it does <em>not</em> apply, and this is the trap: products and quotients.
        ∫f·g is <b style={{color:pal.warmT}}>not</b> ∫f · ∫g, ever. Those need the next two slides.
      </div>
    </div>

    {/* The given and the asked-for are split apart, the topic label is real
        rather than the generic default, and the tip carries the rule that
        answers the question. */}
    {/* `quick`: one number, typed, no options to pick apart. */}
    {/* The tip names what is being tested; the hint below carries the move.
        A tip telling the reader to differentiate their own answer and see
        whether the 5 that falls out of the exponent is cancelled or left
        standing hands over the mechanism that produces the answer, which is
        the hint's job. */}
    <NumQ dark={dark} topic="Power rule in reverse"
      accent={pal.warm}
      flavour="quick"
      bridge="Five rules, and every one of them is a derivative you already knew, read from the right-hand end. This one is the power rule, and reading it backwards takes two separate moves rather than one."
      coachTip="Reversing the power rule is two moves, not one, and a wrong coefficient is what a missing second move looks like."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.45rem"}}>∫ x⁴ dx</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          The answer is some number times x⁵. What is that{" "}
          <b style={{color:pal.warmT}}>coefficient</b>, as a decimal?
        </div>
      </>}
      answer="0.2"
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="x⁵/5 + C"
          caption={<>Raise the exponent by one, then divide by that new exponent. The coefficient is
            <strong>1/5 = 0.2</strong>.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="The check is free">
          Differentiate any antiderivative and you should land back where you started:
          d/dx[x⁵/5] = 5x⁴/5 = x⁴ ✓.
        </ExNote>
      </>}
      takeaway={<>Every antiderivative you write can be checked in one line by differentiating it back. That check is free, and it catches the dropped division every time.</>}
      hint="The power rule going forwards is two moves, so backwards it is two moves as well, and the second one is where everybody stops early. There are two exponents in play here. Which of them does the dividing?"
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here restating linearity and what it covers: that is the
          whole of the card two blocks up, where every polynomial and every
          sum of the five above becomes term-by-term work. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="∫xⁿ=xⁿ⁺¹/(n+1)+C · ∫eˣ=eˣ+C · ∫sin=−cos+C · ∫cos=sin+C"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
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
    { integral:"∫ x · cos(x²) dx", col:pal.warm,
      tokens:[{t:"x",role:"leftover"},{t:" · ",role:"plain"},{t:"cos",role:"decoy"},{t:"(",role:"plain"},{t:"x²",role:"inner"},{t:")",role:"plain"},{t:" dx",role:"plain"}],
      u:"x²", du:"2x dx", relate:"x dx was already sitting in the integral, and that is exactly du/2.",
      simplified:"½ ∫ cos(u) du", integrated:"½ sin(u) + C", final:"½ sin(x²) + C",
      check:"d/dx[½ sin(x²)] = ½·cos(x²)·2x = x·cos(x²) ✓" },
    { integral:"∫ 2x · e^(x²) dx", col:pal.sage,
      tokens:[{t:"2x",role:"leftover"},{t:" · ",role:"plain"},{t:"e",role:"decoy"},{t:"^(",role:"plain"},{t:"x²",role:"inner"},{t:")",role:"plain"},{t:" dx",role:"plain"}],
      u:"x²", du:"2x dx", relate:"2x dx was already sitting in the integral: exactly du, no leftover constant needed.",
      simplified:"∫ eᵘ du", integrated:"eᵘ + C", final:"e^(x²) + C",
      check:"d/dx[e^(x²)] = e^(x²)·2x = 2x·e^(x²) ✓" },
    { integral:"∫ 3x² · sin(x³) dx", col:"#7050d0",
      tokens:[{t:"3x²",role:"leftover"},{t:" · ",role:"plain"},{t:"sin",role:"decoy"},{t:"(",role:"plain"},{t:"x³",role:"inner"},{t:")",role:"plain"},{t:" dx",role:"plain"}],
      u:"x³", du:"3x² dx", relate:"3x² dx was already sitting in the integral: exactly du.",
      simplified:"∫ sin(u) du", integrated:"−cos(u) + C", final:"−cos(x³) + C",
      check:"d/dx[−cos(x³)] = sin(x³)·3x² ✓" },
  ]

  const[round,setRound]=useState(0)
  const[step,setStep]=useState(0) // 0=find inner, 1=find leftover, 2=done
  const[wrongTok,setWrongTok]=useState(null)
  // The 450ms shake reset below keeps its timer handle, so navigating away
  // mid-shake cannot fire setState into an unmounted slide.
  const later=useTimers()
  const[ans,setAns]=useState(null)
  const ok=ans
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
    tally.mark("token"+step, tok.role===target)
    if(tok.role===target){
      playSound("correct")
      setWrongTok(null)
      setStep(s=>s+1)
    } else {
      playSound("wrong")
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
    {/* ── Header ── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">u-Substitution</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.4rem"}}>
          Spot the pattern before you touch the algebra.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink2,lineHeight:1.75}}>
          Every substitution starts the same way: something is trapped inside another function,
          and its derivative is hiding nearby, multiplied in.
        </div>
      </div>

      {/* u-substitution is the chain rule read right to left, and saying so
          turns three worked patterns into one idea. Every integrand that
          yields to substitution came out of a chain-rule differentiation, and
          the substitution is recognising the wreckage, which is also why the
          leftover factor has to be there at all. Presented only as a pattern
          you learn to recognise, it looks clever rather than inevitable. */}
      <div style={{borderRadius:14,padding:"1rem 1.1rem",marginBottom:"1rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
          This is not a new technique. It is the{" "}
          <span style={{color:pal.warmT}}>chain rule, read right to left</span>.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
              Going forwards
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.ink,lineHeight:1.5}}>d/dx F(g(x)) = f(g(x))·g′(x)</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,
              lineHeight:1.55,marginTop:"0.3rem"}}>
              Differentiating a composite always leaves that extra factor g′ behind.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>
              Going backwards
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.ink,lineHeight:1.5}}>∫ f(g(x))·g′(x) dx = F(g(x)) + C</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,
              lineHeight:1.55,marginTop:"0.3rem"}}>
              See that factor still lying there and you know what it fell off.
            </div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.8rem"}}>
          So the leftover factor is not a lucky coincidence in these exercises.{" "}
          <b style={{color:pal.warmT}}>It is the fingerprint of the chain rule</b>, and finding it is
          how you recognise that the integrand is something's derivative in disguise.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.5rem"}}>
          <b style={{color:pal.warmT}}>Reach for substitution</b> the moment you see a composite
          multiplied by something that looks like the inside's derivative, even up to a constant.
          Constants are free: you can pull a ½ out front and nothing breaks.
        </div>
      </div>

      <DoPill dark={dark} color={pal.warm} cue="↑">Tap the pieces</DoPill>
      {/* What the tapping proves, not just what it does. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink2,lineHeight:1.6,marginBottom:"0.8rem"}}>
        Three integrands that look nothing alike. Finding the same two pieces in all three proves
        the <b style={{color:pal.warmT}}>pattern is what matters</b>, not the functions wearing it.
      </div>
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
          style={{height:8,borderRadius:4}}/>
      ))}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
        color:pal.ink2,marginLeft:"0.3rem"}}>
        {done?"complete":`${round}/${ROUNDS.length}`}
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
        <span style={{fontSize:"1.15rem",color:r.col,flexShrink:0}}>✓</span>
        {/* These rows are the results the reader worked out and are kept on
            screen deliberately, so they read at body size rather than as a
            receipt. */}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink2}}>{r.integral}</span>
        <span style={{color:r.col,fontSize:"1rem"}}>→</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:r.col,fontWeight:700}}>{r.final}</span>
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
        <div style={{background:dark?`${cur.col}22`:`${cur.col}10`,
          padding:"0.9rem 1.1rem",borderBottom:`1px solid ${cur.col}33`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
            color:cur.col,fontWeight:700,textTransform:"uppercase",
            letterSpacing:"0.1em",background:dark?`${cur.col}30`:`${cur.col}18`,
            padding:"0.2rem 0.6rem",borderRadius:6,display:"inline-block",marginBottom:"0.6rem"}}>
            Pattern {round+1} of {ROUNDS.length}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            fontWeight:700,color:pal.ink,lineHeight:1.4}}>
            {step===0
              ? "Which piece is trapped inside another function?"
              : "Which piece is its derivative, up to a constant?"}
          </div>
        </div>

        {/* Clickable integrand */}
        <div style={{padding:"1.2rem 1.1rem",display:"flex",flexWrap:"wrap",
          alignItems:"center",justifyContent:"center",gap:"0.15rem",
          background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.02)"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",color:pal.ink2,marginRight:"0.4rem"}}>∫</span>
          {cur.tokens.map((tok,i)=>{
            if(tok.role==="plain")return <span key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",color:pal.ink2,whiteSpace:"pre"}}>{tok.t}</span>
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
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",fontWeight:700,
                  padding:"0.2rem 0.5rem",borderRadius:8,
                  cursor:live?"pointer":"default",
                  border:wrongTok===i?"2px solid #c83030"
                    :found?`2px solid ${cur.col}`
                    :live?`2px dashed ${cur.col}88`
                    :"2px solid transparent",
                  background:wrongTok===i?dark?"rgba(200,48,48,0.15)":"rgba(200,48,48,0.08)"
                    :found?dark?`${cur.col}25`:`${cur.col}18`
                    :"transparent",
                  color:wrongTok===i?"#c83030":found?cur.col:live?pal.ink:pal.ink2}}>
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
              <div style={{padding:"1rem 1.1rem"}}>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.45rem",marginBottom:"0.7rem"}}>
                  <div style={{padding:"0.45rem 0.7rem",borderRadius:8,
                    background:dark?`${cur.col}15`:`${cur.col}0a`,border:`1px solid ${cur.col}35`}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:cur.col,fontWeight:700}}>u = </span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,fontWeight:700}}>{cur.u}</span>
                  </div>
                  <div style={{padding:"0.45rem 0.7rem",borderRadius:8,
                    background:dark?`${cur.col}15`:`${cur.col}0a`,border:`1px solid ${cur.col}35`}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:cur.col,fontWeight:700}}>du = </span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,fontWeight:700}}>{cur.du}</span>
                  </div>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
                  lineHeight:1.7,marginBottom:"0.7rem"}}>{cur.relate}</div>
                <div style={{background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",borderRadius:10,
                  padding:"0.65rem 0.9rem",marginBottom:"0.7rem",display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink}}>{cur.simplified}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink}}>= {cur.integrated}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:cur.col,fontWeight:800,
                    borderLeft:`3px solid ${cur.col}`,paddingLeft:"0.5rem"}}>back-substitute → {cur.final}</span>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink2,
                  lineHeight:1.6,marginBottom:"0.9rem"}}>{cur.check}</div>
                <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                  onClick={nextRound}
                  style={{background:cur.col,border:"none",borderRadius:10,
                    padding:"0.6rem 1.3rem",color:"#fff",fontSize:"0.97rem",
                    fontWeight:700,cursor:"pointer"}}>
                  {round===ROUNDS.length-1?"See the signal →":"Next pattern →"}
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
        style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?`0 6px 28px ${pal.sage}44`:`0 6px 22px ${pal.sage}28`}}>
        <div style={{background:pal.sage,padding:"0.8rem 1.1rem",
          display:"flex",alignItems:"center",gap:"0.8rem"}}>
          <span style={{fontSize:"1.4rem"}}>✓</span>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
            color:"#fff",fontWeight:700}}>Three for three. The same two pieces every time, wearing different functions.</div>
        </div>
        <div style={{padding:"0.9rem 1.1rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.85}}>
            <strong style={{color:pal.sageT}}>The signal:</strong> a composite f(g(x)) multiplied by something close to g′(x).
            Spot them together, then substitute. You found that pair three times by hand, before seeing a single mechanical step.
          </div>
        </div>
      </motion.div>
    )}

    {done&&<>
      {/* `work`: three rounds of tapping have just built the pattern, and
          this is the first time it has to survive without the tokens. */}
      <MCQ dark={dark} topic="Choosing u"
        accent={pal.warm}
        flavour="work"
        bridge="You found the trapped piece and the fingerprint its derivative left behind three times running, without writing a line of algebra. Here the same pair has to be spotted with the tokens taken away."
        coachTip="Substitution only works if the whole of dx can be traded for du, and that needs the leftover factor to be a constant multiple of u′."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.2,marginBottom:"0.45rem"}}>∫ 4x³ · cos(x⁴) dx</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            Which <b style={{color:pal.warmT}}>substitution</b> unlocks it?
          </div>
        </>}
        options={[
          "u = x⁴, du = 4x³ dx → ∫cos(u) du = sin(x⁴) + C",
          "u = cos(x⁴), du = −4x³sin(x⁴) dx",
          "u = 4x³, du = 12x² dx",
          "Integration by parts needed",
        ]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={pal.warm} steps={[
            <>The trapped piece is <strong>x⁴</strong>, so u = x⁴ and du = <strong>4x³ dx</strong>, exactly the factor already sitting in front.</>,
            <>The integral collapses to <strong>∫cos(u) du = sin(u) + C</strong>.</>,
            <>Back-substituting gives <strong>sin(x⁴) + C</strong>.</>,
          ]}/>
          <ExNote dark={dark} accent={pal.warm} label="Not even a constant to adjust">
            Differentiate that answer and the chain rule hands you 4x³·cos(x⁴) straight back.
          </ExNote>
        </>}
        takeaway={<>The test for u is never "which piece looks hardest". It is: does d/dx of my u reproduce the leftover factor? If yes, substitute. If no, you have the wrong u, or this is not a substitution problem at all.</>}
        hint="Differentiate each proposed u on its own, one at a time. Then hold what comes out next to the factor already sitting in front of the cosine. Only one of the four survives that."
        onAnswer={v=>{if(v){setAns(true);}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* No third copy of "once you see the inner function and its
            derivative together, the substitution is mechanical" on one
            screen: the green signal card says it and the takeaway inside the
            answer says it sharper. */}
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="u=g(x) · du=g′(x)dx · ∫f(u)du · back-substitute"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
    </>}
  </>
}


function Int_S6({next,dark}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const examples=[
    {
      label:"∫ x·eˣ dx",col:"#d04808",
      u:"x",du:"dx",dv:"eˣ dx",v:"eˣ",
      result:"xeˣ − eˣ + C = eˣ(x−1) + C",
      steps:["uv = x·eˣ","∫v du = ∫eˣ dx = eˣ","Result: xeˣ − eˣ + C"],
      lesson:"The one everybody meets first. x differentiates down to a constant, eˣ refuses to change at all, so the trade costs you nothing on either side.",
    },
    {
      label:"∫ ln(x) dx",col:pal.sage,
      u:"ln(x)",du:"dx/x",dv:"dx",v:"x",
      result:"x·ln(x) − x + C",
      steps:["uv = x·ln(x)","∫v du = ∫x·(1/x)dx = ∫1 dx = x","Result: x·ln(x) − x + C"],
      lesson:"There is no product here at all, and that is the trick: take dv=dx and you have manufactured one. LIATE puts L first, ln(x) differentiates to 1/x, v is x, and the two cancel each other on the way out.",
    },
    {
      label:"∫ eˣ·sin(x) dx",col:"#7050d0",
      u:"sin(x)",du:"cos(x)dx",dv:"eˣ dx",v:"eˣ",
      result:"eˣ(sin x − cos x)/2 + C",
      steps:["First IBP: eˣ·sin x − ∫eˣ·cos x dx","Second IBP on ∫eˣ·cos x dx: eˣ·cos x + ∫eˣ·sin x dx","Let I = ∫eˣ·sin x dx → 2I = eˣ(sin x − cos x) → I = eˣ(sin x−cos x)/2 + C"],
      lesson:"The integral you started with comes back. That looks like failure and it isn't: call it I, apply IBP twice, then collect the I from both sides like an ordinary equation.",
    },
  ]

  return <>
    {/* ── Header ── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"} size="1.07rem" track="0.09em">Integration by Parts</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.4rem"}}>
          The product rule, run backwards.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink2,lineHeight:1.8}}>
          You choose which factor gets differentiated, and that choice is the whole technique.
        </div>
      </div>

      {/* The derivation is shown in three lines rather than compressed into
          a subordinate clause, so the formula below arrives as something that
          had to be true and can be rebuilt from memory rather than stored.
          This is a derivation, not a solving procedure: it is shown once,
          here, and never asked for again. */}
      <div style={{borderRadius:14,padding:"0.95rem 1.1rem",marginBottom:"1rem",
        border:"2px solid rgba(112,80,208,0.45)",
        background:dark?"rgba(112,80,208,0.09)":"rgba(112,80,208,0.05)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:"#7050d0",marginBottom:"0.55rem"}}>
          Where it comes from, in three lines
        </div>
        {[
          {l:"d/dx (uv) = u′v + uv′",s:"The product rule. Nothing new."},
          {l:"uv = ∫u′v dx + ∫uv′ dx",s:"Integrate every term. The left side undoes its own derivative."},
          {l:"∫u dv = uv − ∫v du",s:"Move one integral across the equals sign. That is the whole formula."},
        ].map(({l,s},i)=>(
          <div key={i} style={{display:"flex",gap:"0.7rem",alignItems:"baseline",
            marginBottom:i<2?"0.5rem":0}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
              color:"#7050d0",flexShrink:0}}>{i+1}</span>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                color:i===2?"#7050d0":pal.ink,lineHeight:1.5}}>{l}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
                lineHeight:1.55}}>{s}</div>
            </div>
          </div>
        ))}
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,marginTop:"0.65rem"}}>
          It is the <b style={{color:"#7050d0"}}>product rule with one term moved</b>, which is why
          you never have to memorise it: if you can write the product rule, you can rebuild this
          in ten seconds.
        </div>
      </div>

      {/* Formula: big, centered, vivid */}
      <div style={{
        textAlign:"center",padding:"1rem 1rem 0.8rem",
        marginBottom:"1.1rem",borderRadius:16,
        background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.07)",
        border:"2px solid rgba(112,80,208,0.4)",
        boxShadow:dark?"0 4px 24px rgba(112,80,208,0.3)":"0 4px 18px rgba(112,80,208,0.15)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
          color:"#7050d0",marginBottom:"0.4rem",lineHeight:1.2,letterSpacing:"-0.02em"}}>
          ∫ u dv = uv − ∫ v du
        </div>
        {/* What it MEANS and when you reach for it, not a restatement of its
            symbols. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>
          You do not solve the integral. You <span style={{color:"#7050d0"}}>trade it</span> for a
          different one, and you pick the trade.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
          <b style={{color:"#7050d0"}}>Reach for it</b> when the integrand is a product of two
          unrelated kinds of function, a polynomial times a trig or exponential, or a logarithm
          sitting on its own. Substitution fails on those because neither factor is the other's
          derivative. The trade is only worth making if <b style={{color:"#7050d0"}}>∫v du</b> is
          genuinely simpler, so if it comes out worse, swap your u and dv and try the other way.
        </div>
      </div>

      {/* LIATE + goal: two side-by-side chips */}
      {/* The judgement comes first and LIATE second: the judgement is the
          thing that transfers, and LIATE is that judgement already sorted
          into an order, which the chips say. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"1.1rem"}}>
        {[
          {title:"What decides it",col:pal.sage,
           body:"u is the factor that gets simpler when you differentiate it. dv is the one you can still integrate to find v."},
          {title:"LIATE",col:"#d04808",
           body:"That same judgement, pre-sorted: Logarithm, Inverse trig, Algebraic, Trig, Exponential. Whichever comes first is your u."},
        ].map(({title,col,body})=>(
          <div key={title} style={{borderRadius:12,padding:"0.75rem 0.9rem",
            border:`2px solid ${col}44`,
            background:dark?`${col}12`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:col,fontWeight:800,marginBottom:"0.4rem"}}>{title}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.65}}>{body}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* ── Three examples ── */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:600,color:pal.ink,
      marginBottom:"0.5rem"}}>Three examples, each with its own twist.</div>
    <DoPill dark={dark} color={"#7050d0"} cue="▾" center={false}>Open one</DoPill>

    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {examples.map(({label,col,u,du,dv,v,result,steps,lesson},i)=>(
        <motion.div key={label}
          initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${picked===i?col:`${col}50`}`,
            boxShadow:picked===i?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          {/* Header row, always visible. The style object carries no dead
              `background:"none"` ahead of the conditional that always
              overwrote it. */}
          <button onClick={()=>setPicked(picked===i?null:i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.8rem 1.1rem",
              background:picked===i?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",justifyContent:"space-between",alignItems:"center",
              transition:"background 0.2s"}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem"}}>
              <div style={{width:8,height:8,borderRadius:"50%",
                background:col,flexShrink:0,
                boxShadow:`0 0 6px ${col}`}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
                color:picked===i?col:pal.ink,fontWeight:700,
                transition:"color 0.2s"}}>{label}</span>
            </div>
            <motion.span
              animate={{rotate:picked===i?180:0}}
              transition={{duration:0.25}}
              style={{color:col,opacity:0.8,display:"inline-block",fontSize:"0.9rem"}}>▼</motion.span>
          </button>

          {/* Expanded content */}
          <AnimatePresence>
            {picked===i&&(
              <motion.div
                initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>

                  {/* u/dv table */}
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
                    gap:"0.45rem",margin:"0.8rem 0 0.75rem"}}>
                    {[{k:"u",val:u},{k:"du",val:du},{k:"dv",val:dv},{k:"v",val:v}].map(({k,val})=>(
                      <div key={k} style={{padding:"0.45rem 0.7rem",borderRadius:8,
                        background:dark?`${col}15`:`${col}0a`,
                        border:`1px solid ${col}35`,
                        display:"flex",gap:"0.5rem",alignItems:"baseline"}}>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                          color:col,fontWeight:700}}>{k} =</span>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                          color:pal.ink,fontWeight:700}}>{val}</span>
                      </div>
                    ))}
                  </div>

                  {/* Steps */}
                  <div style={{background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",
                    borderRadius:10,padding:"0.65rem 0.9rem",marginBottom:"0.65rem",
                    display:"flex",flexDirection:"column",gap:"0.35rem"}}>
                    {steps.map((s,j)=>(
                      <motion.div key={j}
                        initial={{opacity:0,x:-6}} animate={{opacity:1,x:0}}
                        transition={{delay:j*0.08}}
                        style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                          color:j===steps.length-1?col:pal.ink,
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
                    fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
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

    {/* `trap`: "either works equally well" is the option that feels
        reasonable and costs you the whole problem. */}
    <MCQ dark={dark} topic="Picking u and dv"
      accent={"#7050d0"}
      flavour="trap"
      bridge="LIATE is four seconds of memorising standing in for a judgement you can make yourself. This one is a plain polynomial times a trig function."
      coachTip="Parts is a trade, and the instinct is to hand over the more frightening factor. What decides it is what a factor does under repeated differentiation."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:"#7050d0",lineHeight:1.2,marginBottom:"0.45rem"}}>∫ x · sin(x) dx</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which factor is <b style={{color:"#7050d0"}}>u</b>, and why that one?
        </div>
      </>}
      options={[
        "u = x, because Algebraic comes before Trig in LIATE and du=dx simplifies perfectly",
        "u = sin(x), because trig functions are easier to integrate",
        "Either works equally well",
        "u = x·sin(x), keeping them together",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#7050d0"} items={[
          { term:"u = x", does:"Dies when differentiated", note:"du = dx and v = −cos(x), so the trade lands on ∫(−cos x)dx, which is immediate" },
          { term:"u = sin(x)", does:"Makes it worse", note:"x becomes x²/2, so the new integral is harder than the one you started with" },
        ]}/>
        <ExFormula dark={dark} accent={"#7050d0"} formula="−x·cos(x) + sin(x) + C"
          caption={<>LIATE puts Algebraic before Trig, and that is only a shortcut for the real test: the
            trade has to leave you with an integral you can actually do.</>}/>
      </>}
      takeaway={<>A good u is one that gets simpler when you differentiate it, and a polynomial is the only kind of factor that eventually dies. Trig and exponentials cycle forever, so they belong in dv.</>}
      hint="Differentiate x a few times in a row. Now do the same thing to sin(x). One of the two gives up and the other never will, and only one of those behaviours is any use in the slot that keeps getting differentiated."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here printing the result the ExFormula has just printed
          and then the takeaway's sentence in weaker words: that would be a
          third copy of one idea inside two screens. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="∫u dv = uv − ∫v du · LIATE for u · verify by differentiating"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Int_S7({next,dark}){
  const pal=P(dark)
  const[xVal,setXVal]=useState(0.5)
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

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The gap between the two curves, summed up, is the whole answer." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">Area Between Curves</SlideEyebrow>

      {/* Hook */}
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        {/* The headline says what the subtraction is FOR and stops counting:
            there are two integrals and one subtraction, so "two integrals
            minus one integral equals the gap" does not parse into any
            arithmetic. The sentence under it already states the idea. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Take the whole area, then give back the part you did not want.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.8}}>
          The area under g(x) reaches all the way down to the x-axis, and the area
          under f(x) is the part you do not want. Subtract:{" "}
          <strong style={{color:pal.sageT}}>∫g − ∫f = ∫(g−f)</strong>. The formula is
          nothing but that subtraction.
        </div>
      </div>

      {/* Formula */}
      <div style={{textAlign:"center",padding:"0.9rem 1rem 0.7rem",marginBottom:"1.1rem",
        borderRadius:14,background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
        border:`2px solid ${pal.sage}55`,
        boxShadow:dark?`0 4px 20px ${pal.sage}33`:`0 4px 14px ${pal.sage}18`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
          color:pal.sageT,marginBottom:"0.3rem",lineHeight:1.2,letterSpacing:"-0.02em"}}>
          A = ∫ₐᵇ [<span style={{color:pal.sageT}}>g(x)</span> − <span style={{color:pal.warmT}}>f(x)</span>] dx
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2}}>
          where g(x) ≥ f(x) throughout [a, b]
        </div>
      </div>
      <DoPill dark={dark} color={pal.sand} cue="↔">Drag the strip</DoPill>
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
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:"rgba(255,255,255,0.72)",marginBottom:"0.2rem"}}>
            g(x) = x  ·  f(x) = x²  ·  [0, 1]
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:"#fff",fontWeight:700}}>
            One vertical strip, measured as you drag it
          </div>
        </div>
        <div style={{textAlign:"right"}}>
          {/* This readout IS the length of the sand strip drawn on the plot,
              so it wears the strip's colour, as the insight line under the
              slider already does. Printed in plain white, the only way to
              pair the number with the thing it measures is the label. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:"rgba(255,255,255,0.7)"}}>gap at x={stripX.toFixed(2)}</div>
          <motion.div key={gap.toFixed(3)} initial={{scale:1.18}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
              color:pal.sand,fontWeight:800,lineHeight:1}}>{gap.toFixed(3)}</motion.div>
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e1208":"#f4f8f0"}}>
        {/* With the axis 18px off the floor the x numbers have nowhere to go
            and land inside the shaded region between the curves, so the frame
            gets sixteen more pixels below the axis, scales untouched. */}
        <svg viewBox={`0 0 ${W} ${H+16}`} width="100%" style={{display:"block"}}>
          {[0,0.5,1].map(y=>(
            <line key={y} x1={22} y1={sy(y)} x2={W-8} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>
          ))}
          {/* The slide asks you to read a gap (g − f) off the picture, so
              the picture carries the ruler that makes a gap readable. x runs
              270/1.15 px per unit and y 172/1.3, which is why the two scales
              are passed separately. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H+16}
            sx={(W-30)/1.15} sy={(H-28)/1.3} dark={dark}/>

          {/* Filled area */}
          <polygon points={fillPts} fill={pal.sage} opacity={0.28}/>

          {/* Curves */}
          <path d={gPts} fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"/>
          <path d={fPts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>

          {/* Curve labels */}
          <text x={sx(0.88)} y={sy(g(0.88))-10} fontSize={14} fontFamily="Fraunces,serif"
            fill={pal.sage} fontWeight={700}>g=x</text>
          <text x={sx(0.88)} y={sy(f(0.88))+20} fontSize={14} fontFamily="Fraunces,serif"
            fill={pal.warm} fontWeight={700}>f=x²</text>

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
        </svg>
      </div>

      {/* Slider + live insight */}
      <div style={{padding:"0.85rem 1.3rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <PiSlider min={0.02} max={0.98} step={0.01} value={xVal} color={pal.sage} dark={dark}
          readout={`x = ${stripX.toFixed(2)}`}
          onChange={e=>setXVal(Number(e.target.value))}/>
        <motion.div key={Math.round(stripX*20)} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.7}}>
          At x={stripX.toFixed(2)}: gap = {stripX.toFixed(2)} − {(stripX*stripX).toFixed(3)} ={" "}
          <strong style={{color:pal.sandT}}>{gap.toFixed(3)}</strong>.
          {gap<0.05&&" Near the endpoints the gap vanishes: the curves meet at x=0 and x=1."}
          {gap>=0.05&&Math.abs(stripX-0.5)>=0.05&&stripX<0.5&&" The gap is widening."}
          {Math.abs(stripX-0.5)<0.05&&<strong style={{color:pal.sageT}}> Widest gap at x=0.5.</strong>}
          {gap>=0.05&&Math.abs(stripX-0.5)>=0.05&&stripX>=0.5&&" Past the midpoint, the gap narrows back toward zero."}
        </motion.div>
      </div>
    </motion.div>

    {/* Computation: clean, readable */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}44`,
      boxShadow:dark?`0 4px 20px ${pal.sage}22`:`0 4px 14px ${pal.sage}14`}}>
      <div style={{background:dark?`${pal.sage}18`:`${pal.sage}0c`,
        padding:"0.7rem 1.2rem",borderBottom:`1px solid ${pal.sage}30`}}>
        {/* The integral being computed, announcing the block that computes
            it, is set larger than the captions around it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
          color:pal.sageT,fontWeight:800}}>Compute ∫₀¹ (x − x²) dx</div>
      </div>
      <div style={{padding:"0.9rem 1.2rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {l:"Antiderivative:",r:"x²/2 − x³/3"},
          {l:"At x = 1:","r":"1/2 − 1/3 = 1/6"},
          {l:"At x = 0:","r":"0"},
          {l:"Area =",r:"1/6 ≈ 0.167",hi:true},
        ].map(({l,r,hi})=>(
          <div key={l} style={{display:"flex",gap:"1rem",alignItems:"baseline",
            padding:hi?"0.5rem 0.7rem":"0",borderRadius:hi?9:0,
            background:hi?dark?`${pal.sage}18`:`${pal.sage}0a`:"transparent",
            border:hi?`1px solid ${pal.sage}33`:"none"}}>
            {/* The antiderivative and both evaluations are the actual
                computation this slide leaves you with, so they are not set at
                0.95rem below an answer at 1.1rem. */}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
              color:pal.sageT,fontWeight:700,minWidth:132,flexShrink:0}}>{l}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:hi?"1.45rem":"1.2rem",
              color:hi?pal.warmT:pal.ink,fontWeight:hi?800:500,lineHeight:1.45}}>{r}</span>
          </div>
        ))}
      </div>
    </div>

    {/* The question below turns entirely on deciding which of two curves is
        on top, so the procedure for settling it, and the reason it is safe,
        is taught here before it is needed. Asserting the condition (g(x) ≥
        f(x)) without teaching how you settle it leaves a reader guessing from
        the shape, and x and x³ swap places at x = 1, so guessing is wrong
        outside [0,1]. */}
    <div style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
        Before you integrate: which one is on top?
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
        Test <span style={{color:pal.sandT}}>one single point</span> between the crossings, and it
        settles the whole interval.
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>
        Two continuous curves can only change places where they actually meet. So between two
        consecutive intersections, whichever is on top at any one x is on top at{" "}
        <b style={{color:pal.sandT}}>every</b> x in that stretch. Pick the easiest point in the
        middle and evaluate both. No sketching, no guessing from the shape.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"0.55rem"}}>
        <div style={{borderRadius:11,padding:"0.7rem 0.85rem",
          border:`1.5px solid ${pal.sage}66`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
            color:pal.sageT,marginBottom:"0.2rem"}}>Solve g = f first</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.55}}>
            Those roots are your limits a and b, and also the only places the order can flip.
          </div>
        </div>
        <div style={{borderRadius:11,padding:"0.7rem 0.85rem",
          border:`1.5px solid ${pal.warm}66`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
            color:pal.warmT,marginBottom:"0.2rem"}}>If they cross inside</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.55}}>
            Split the integral at the crossing and do each stretch with its own top curve.
          </div>
        </div>
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.6rem"}}>
        Get the order backwards and you will not get an error, you will get the right number with
        a minus sign in front of it. That is the same signed-area bookkeeping from earlier,
        catching you again.
      </div>
    </div>

    {/* `listen`: the one-point test was just stated in the card above, and
        this question exists to find out whether it was read. */}
    {/* The third option is the same two integrals ADDED, the genuine slip it
        is meant to represent. Integrating them separately and adding IS the
        correct setup by linearity and evaluates to the same 1/4, which gives
        the question two defensible answers. The fourth option is a symmetry
        assumption rather than a restatement of the method, and the tip does
        not say that cubing a number below one makes it smaller, which is the
        fact the question asks for. */}
    <MCQ dark={dark} topic="Setting up top minus bottom"
      accent={pal.sage}
      flavour="listen"
      bridge="Nothing flipped over while you dragged that strip: x stays above x squared across the whole interval. Trade the square for a cube and the picture barely changes."
      coachTip="Swapping the two curves over changes nothing but a sign, so reading the shape off memory is what puts people on the wrong one of a pair."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["y = x","y = x³","on [0, 1]"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which <b style={{color:pal.sageT}}>setup</b> gives the area between them?
        </div>
      </>}
      options={[
        "∫₀¹ (x − x³) dx, because x ≥ x³ on [0,1]",
        "∫₀¹ (x³ − x) dx, integrating bottom minus top",
        "∫₀¹ x dx + ∫₀¹ x³ dx, adding the area under each curve",
        "∫₀¹ (x − x³) dx only as far as x = 0.5, then double it",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>They meet at x = 0 and x = 1, so those are the limits.</>,
          <>Test the midpoint: at x = 0.5, x gives <strong>0.5</strong> while x³ gives <strong>0.125</strong>, so the line is on top throughout.</>,
          <>Top minus bottom: <strong>∫₀¹(x − x³)dx = [x²/2 − x⁴/4]₀¹ = 1/2 − 1/4 = 1/4</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Why you cannot do half and double it">
          The gap x − x³ is not symmetric about the middle. It is widest at x = 1/√3, which sits
          nearer 1 than 0, so the first half is worth only <strong>0.219</strong> doubled.
        </ExNote>
      </>}
      takeaway={<>Between two crossings the order never changes, so one test point decides the whole integral. That is the only reason "top minus bottom" is allowed to be a single formula.</>}
      hint="Both curves meet at both ends, so the ends are no help whatever. Pick any x strictly between them and compare the two heights there. Then ask why that one point is allowed to speak for the whole interval."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here saying to identify which curve is on top before
          integrating: that is the heading of the card directly above the
          question and the substance of its takeaway. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="A = ∫ₐᵇ [top − bottom] dx · check which is on top first"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Int_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const apps=[
    {
      icon:"🚀",col:"#d04808",
      label:"Physics",
      formula:"W = ∫ F(x) dx",
      title:"Force, work and displacement",
      body:<>
        A constant force is nothing, just multiply. But real forces never hold still: springs get harder to stretch, gravity weakens with distance, rocket thrust changes as the fuel burns off.
        <br/><br/>
        Integrating F(x) over distance gives total <strong style={{color:"#d04808"}}>work</strong>.
        Integrating velocity gives displacement. Integrating acceleration gives velocity.
        Every equation of motion is an integral somewhere.
      </>,
    },
    {
      icon:"🎲",col:"#2060c0",
      label:"Probability",
      formula:"P(a≤X≤b) = ∫ₐᵇ f(x) dx",
      title:"Continuous distributions",
      body:<>
        Flip a coin and you get two outcomes you can count. Now ask the odds that somebody is exactly 1.7500000 metres tall. Zero. Height is continuous, and that answer still bothers me.
        <br/><br/>
        For continuous quantities, probability <strong style={{color:"#2060c0"}}>is</strong> area.
        The normal distribution, the exponential and the uniform are all defined by their density functions f(x), where the integral over all x equals 1.
      </>,
    },
    {
      icon:"💹",col:pal.sage,
      label:"Economics",
      formula:"CS = ∫₀^Q* [D(q) − P*] dq",
      title:"Consumer surplus and welfare",
      body:<>
        The demand curve shows what people would pay. The market price is what they actually pay.
        The difference (what they would have paid, minus what they paid) is{" "}
        <strong style={{color:pal.sageT}}>consumer surplus</strong>.
        <br/><br/>
        It is, genuinely, a patch of a graph. Every welfare calculation in economics is an integral.
        Profit maximisation, deadweight loss and tax incidence are all areas under curves.
      </>,
    },
    {
      icon:"📐",col:"#7050d0",
      label:"Geometry",
      formula:"L = ∫√(1 + [f′(x)]²) dx",
      title:"Arc length, volumes, surfaces",
      body:<>
        How long is a bendy road? Not the distance between its ends, the length you actually drive.
        <br/><br/>
        {/* The reason comes before the formula. */}
        Zoom in far enough and any stretch of curve is a straight line, which means it is the
        hypotenuse of a triangle you already know how to measure. Add up every one of those tiny
        hypotenuses and you have <strong style={{color:"#7050d0"}}>∫√(1+f′²)dx</strong>. It is
        Pythagoras, repeated until the curve runs out.
        The same idea gives volumes of revolution (π∫f²dx) and surface areas.
        The integral <em>builds</em> geometry from scratch.
      </>,
    },
  ]

  return <>
    {/* ── Header ── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">Applications</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Anywhere something piles up continuously, this is the answer.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.8}}>
          Four fields that share no vocabulary and one idea underneath all of them.
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.4rem",marginBottom:"0.7rem"}}>
        {[{i:"🚀",t:"Physics",c:"#d04808"},{i:"🎲",t:"Probability",c:"#2060c0"},
          {i:"💹",t:"Economics",c:pal.sage},{i:"📐",t:"Geometry",c:"#7050d0"}].map(({i,t,c})=>(
          <div key={t} style={{textAlign:"center",borderRadius:11,padding:"0.5rem 0.25rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}08`}}>
            <div style={{fontSize:"1.4rem"}}>{i}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
              letterSpacing:"0.04em",textTransform:"uppercase",color:c,lineHeight:1.2}}>{t}</div>
          </div>
        ))}
      </div>
      <DoPill dark={dark} color={pal.warm} cue="▾" center={false}>Open a field</DoPill>
    </motion.div>

    {/* ── Four application cards ── */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {apps.map(({icon,col,label,formula,title,body},i)=>(
        <motion.div key={label}
          initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${picked===i?col:`${col}50`}`,
            boxShadow:picked===i?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          {/* Header row. No dead `background:"none"` ahead of the
              conditional, same as on the parts slide. */}
          <button onClick={()=>setPicked(picked===i?null:i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked===i?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",
              transition:"background 0.2s"}}>
            {/* Icon in colored circle */}
            <div style={{width:44,height:44,borderRadius:"50%",
              background:dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}55`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1.4rem",flexShrink:0}}>
              {icon}
            </div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
                color:col,fontWeight:700,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.15rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
                color:picked===i?col:pal.ink,fontWeight:700,
                transition:"color 0.2s"}}>{title}</div>
            </div>
            <div style={{textAlign:"right",flexShrink:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:col,fontWeight:700,marginBottom:"0.2rem"}}>{formula}</div>
              <motion.span animate={{rotate:picked===i?180:0}}
                transition={{duration:0.25}}
                style={{color:col,opacity:0.7,display:"inline-block",fontSize:"0.85rem"}}>▼</motion.span>
            </div>
          </button>

          {/* Expanded body */}
          <AnimatePresence>
            {picked===i&&(
              <motion.div
                initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0.8rem 1.2rem 1rem",
                  borderTop:`1px solid ${col}33`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.9}}>
                  {body}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* ── Closing insight ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{padding:"1rem 1.2rem",borderRadius:14,marginBottom:"0.9rem",
        background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        border:`1.5px solid ${pal.warm}55`,
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.85}}>
      The integral isn't a thing that lives inside a calculus class.
      It's what{" "}
      <strong style={{color:pal.warmT}}>accumulation</strong> looks like written down, and accumulation is everywhere.
      Once you have seen it you cannot stop seeing it, and nobody tells you that until after the exam.
    </motion.div>

    {/* Every distractor here is a real misconception rather than a
        near-miss number, so the explanation names each one: this is the
        module's closing question and it earns the space. */}
    {/* `last`: the closing question of the Learn track, and it deliberately
        closes the loop back to the opening slide. */}
    <MCQ dark={dark} topic="Rate back to total"
      accent={pal.warm}
      flavour="last"
      bridge="Four fields, four formulas, and underneath every one the same arrow running from a rate to a total. Last time, on a velocity that refuses to hold still."
      coachTip="Velocity here is 3t², a different number at every instant of the two seconds. A wrong method is one that quietly replaces it with a single one."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.45rem"}}>v(t) = 3t²</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          What is the <b style={{color:pal.warmT}}>displacement</b> from t = 0 to t = 2?
        </div>
      </>}
      options={["8, by integrating: [t³]₀² = 8","12, by multiplying 3×4","6, average velocity × time","4, area of a triangle"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="∫₀² 3t² dt = [t³]₀² = 8"
          caption={<>Velocity is a rate, so displacement is its integral.</>}/>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"12", does:"Never left velocity", note:"3·2² is v(2) itself, a speed, and a speed is not a distance" },
          { term:"6", does:"Averaged a curve", note:"took v at the halfway time as if it were the average of the trip" },
          { term:"4", does:"Made it a triangle", note:"a parabola has no straight side to measure" },
        ]}/>
        <div style={{marginTop:"0.75rem"}}>
          Only the integral follows a rate that keeps changing. The others either stop at a velocity
          or measure a straight-sided stand-in that this graph does not have.
        </div>
      </>}
      takeaway={<>Whenever a rate varies, reach for the antiderivative rather than any shortcut through averages or areas of simple shapes. Those shortcuts only ever work on straight lines.</>}
      hint="Before you read a single option, work out what v is doing at t = 0 and what it is doing at t = 2. Then hold each method up and ask whether it measures the curve, or a straight-sided stand-in that is not on this graph."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        8. A velocity that never held still, turned back into a distance.
        That's the move a GPS makes every second it follows you down a road,
        and it's the move the whole module has been building toward.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="∫ accumulates: velocity→distance, force→work, density→probability"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}55`}}
        whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warm},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.15rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}44`,letterSpacing:"0.01em"}}>
        Go to Practice →
      </motion.button>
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
    setTimeout(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){stopSpeaking();piSilence();if(slide>0){setSlide(s=>Math.max(s-1,0));setTimeout(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)}else{setView("landing")}}
    if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}><div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}><span style={{color:pal.warmT}}>∫</span><span style={{color:pal.ink}}> f(</span><span style={{color:pal.sandT}}>x</span><span style={{color:pal.ink}}>) d</span><span style={{color:pal.sandT}}>x</span></div><svg width="150" height="70" viewBox="0 0 150 70" style={{flexShrink:0,opacity:0.6}}><motion.path d="M 8 55 Q 75 -5 142 55" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1.1,ease:"easeInOut",delay:0.25}}/><motion.g initial={{opacity:0}} animate={{opacity:0.5}} transition={{delay:0.9}}>{[0,1,2,3,4,5,6].map(i=>{const x=20+i*18.7,t=(x-8)/134,y=55-4*(1-Math.pow(2*t-1,2))*50;return <rect key={i} x={x} y={y} width={10} height={55-y} fill={pal.warm}/>})}</motion.g></svg></div><h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>The mathematics of accumulation.</h1><p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>How do you add up infinitely many things that are each infinitely small? Archimedes spent his life on it. Newton and Leibniz answered it. The integral is that answer, and it turns out to be the exact reverse of the derivative.</p><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>{[{icon:"📐",label:"Area & volume"},{icon:"🚗",label:"Distance from speed"},{icon:"⚡",label:"Electrical charge"},{icon:"🌊",label:"Fluid flow"}].map((app,i)=><motion.div key={app.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}} style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center"}}><div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div><div style={{fontSize:"0.8rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div></motion.div>)}</div>{/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={22} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>An integral is what a sum of tiny pieces settles on as you make the pieces smaller. The remarkable part, and the reason this chapter exists at all, is that <b style={{color:pal.ink}}>what it settles on is differentiation run backwards</b>.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>{[{key:"learn",icon:"∫",label:"Learn",accent:pal.warm,desc:"Riemann sums, FTC, antiderivatives, substitution, integration by parts, area between curves."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Sixteen questions, three lives, no clock. The difficulty tracks how you are doing, question by question."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",color:accent,marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div></motion.div>
  
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.72rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div>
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
              style={{background:pal.card,border:`1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:18,
                padding:"2.2rem 2.4rem",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m22s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
