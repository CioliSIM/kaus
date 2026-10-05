import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})
// ── Drag-based slider, in place of every native <input type="range"> in
//    this file. One continuous value, dragged or arrow-keyed along a
//    track, with no browser-chrome thumb, so it looks and behaves the
//    same in every browser. ─────────────────────────────────────────────────
function PiSlider({ dark, value, onChange, min=0, max=100, step=1, color, trackColor, ariaLabel, disabled }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const accent = color || (dark ? "#d4703a" : "#c8602a")
  const track = trackColor || (dark ? "#2a2620" : "#ddd5c8")
  const decimals = (String(step).split(".")[1] || "").length
  function clampStep(raw) {
    const stepped = Math.round((raw-min)/step)*step + min
    const c = Math.min(max, Math.max(min, stepped))
    return decimals ? Number(c.toFixed(decimals)) : c
  }
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX-rect.left)/rect.width))
    return clampStep(min + t*(max-min))
  }
  function down(e) { if (disabled||!trackRef.current) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); onChange(valAt(e.clientX)) }
  function move(e) { if (dragging && !disabled) onChange(valAt(e.clientX)) }
  function up() { setDragging(false) }
  function onKeyDown(e) {
    if (disabled) return
    let next
    if (e.key==="ArrowRight"||e.key==="ArrowUp") next = clampStep(value+step)
    else if (e.key==="ArrowLeft"||e.key==="ArrowDown") next = clampStep(value-step)
    else if (e.key==="Home") next = min
    else if (e.key==="End") next = max
    else return
    e.preventDefault(); onChange(next)
  }
  const pct = Math.max(0, Math.min(100, (value-min)/(max-min)*100))
  return (
    <div ref={trackRef}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={onKeyDown} role="slider" tabIndex={disabled?-1:0}
      aria-label={ariaLabel} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      style={{position:"relative",height:38,borderRadius:19,touchAction:"none",
        background:`linear-gradient(to right, ${accent} 0%, ${accent} ${pct}%, ${track} ${pct}%, ${track} 100%)`,
        cursor:disabled?"default":dragging?"grabbing":"pointer",
        opacity:disabled?0.55:1,outline:"none"}}>
      <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",
          background:"#fff",border:`3px solid ${accent}`,boxShadow:"0 2px 8px rgba(0,0,0,0.32)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// Small instructive bar-chart: renders a row of term magnitudes so shrinking
// (convergent) vs. growing (divergent) behaviour is visible at a glance,
// reused by both the p-series and power-series playgrounds below so the
// same visual language explains two different convergence stories.
function TermBars({ dark, values, labelFn, color, cap }) {
  const pal = P(dark)
  const ceiling = cap || Math.max(1e-6, ...values.map(v=>Math.abs(v)))
  return (
    <div style={{display:"flex",alignItems:"flex-end",gap:"0.3rem",height:78,marginBottom:"0.3rem",padding:"0 0.1rem"}}>
      {values.map((v,i)=>{
        const h = Math.max(3, Math.min(64, (Math.abs(v)/ceiling)*64))
        return (
          <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:"0.25rem",minWidth:0}}>
            <motion.div animate={{height:h}} transition={{type:"spring",stiffness:260,damping:26}}
              style={{width:"100%",maxWidth:24,borderRadius:"4px 4px 0 0",background:color}}/>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",color:pal.ink2}}>{labelFn?labelFn(i):i+1}</span>
          </div>
        )
      })}
    </div>
  )
}

// A fresh AudioContext per call does not survive this module: every tap
// makes a sound, and the bucket puzzle alone can fire a dozen before a
// slide is finished. Browsers cap how many live contexts a page may hold
// (Chrome stops at six), and past the cap construction throws, straight
// into the empty catch below, leaving the module mute for the rest of the
// session with nothing in the console. One context, made on first use and
// reused, never reaches the cap. It is created lazily rather than at module
// scope because a context built before any user gesture starts suspended,
// hence the resume on the way out.
let _audioCtx = null
function audioCtx(){
  if(!_audioCtx){
    const AC = window.AudioContext||window.webkitAudioContext
    if(!AC) return null
    _audioCtx = new AC()
  }
  if(_audioCtx.state==="suspended"){try{_audioCtx.resume()}catch{}}
  return _audioCtx
}
function playSound(type){try{const ctx=audioCtx();if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(ctx.destination);if(type==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,ctx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,ctx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.25)};o.start();o.stop(ctx.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── Deferred UI steps, cleaned up ─────────────────────────────────────────────
// A setTimeout whose handle is thrown away goes on calling setState after
// the tree that armed it has unmounted, and holds its closure alive with it.
// `later` is the same call with the handle kept and cleared on unmount.
function useTimers(){
  const handles = useRef([])
  useEffect(()=>()=>{ handles.current.forEach(clearTimeout); handles.current=[] },[])
  return (fn,ms)=>{
    const h = setTimeout(()=>{
      handles.current = handles.current.filter(x=>x!==h)
      fn()
    },ms)
    handles.current.push(h)
    return h
  }
}

// ── Anti-repeat picker for coach lines that fire from repeatable
//    (per-slide, per-tap, per-question) interactions. Pass a ref
//    (useRef(-1)) local to the one call-site: it remembers the last
//    variant shown there, so the exact same sentence never lands
//    twice in a row for that spot. ─────────────────────────────────
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Coach Pi's reaction pools for the feedback box, written about sequences
// and series (patterns, terms, rules, growth) rather than as generic praise
// or consolation that could fit any module. Picked via randomVariant above,
// so the same sentence never lands twice in a row at any one call-site. One
// short sentence each: a line that praises the answer and then explains the
// praise duplicates the reasoning panel below.
const CORRECT_LINES = [
  "You tracked how one term builds the next.",
  "You just did by eye what the formula automates.",
  "You're reading the sequence's behaviour, not guessing.",
  "That's the rule doing its job, and you caught it.",
  "You followed the growth correctly, term after term.",
  "The pattern held, and you saw where it was going.",
  "That instinct for how terms move is the whole module.",
]
const MCQ_WRONG_LINES = [
  "Are the terms adding or multiplying their way forward?",
  "Close. Compare two neighbouring terms again.",
  "Nothing lost. Walk the sequence one more step.",
  "What actually changes between consecutive terms here?",
  "Reasonable place to look. Give the rule another pass.",
  "This one gets there by a different route. Try again.",
]

// ── The challenge system ──────────────────────────────────────────────────────
// An identical banner on every question, followed by one line rolled from a
// pool of generic teases, is a dead spot: not about the lesson, not about
// the question, and by the third slide nobody reads it. There is no pool.
//
// A challenge declares instead what KIND of moment it is, with its own icon,
// wording and rule style, so two questions in a row never look alike. And
// `bridge` gives Pi a line written for THAT question, carrying over from
// what the slide has just taught, which is the hand-over a pool can only
// stand in for. A challenge either has something worth saying or Pi keeps
// quiet.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// -- Axes ---------------------------------------------------------------------
// A plot drawn as a bare hairline or two through the origin, with no ticks,
// no numbers and no letters, is a PICTURE of a curve. The same curve on a
// numbered frame is a curve you can READ.
//
// The harder half is that the frame must not compete with the curve. So,
// deliberately: recessive ink and never an accent colour, numbers in a text
// token rather than the curve's colour, a tick step that is CHOSEN so ticks
// land no closer than ~26px apart (a plot that labels every unit is a ruler,
// not a graph), nothing drawn outside the box, no grid, and a single 0 at
// the origin.
//
// `sx` and `sy` are pixels per unit and are deliberately separate: these
// plots squash one axis against the other so the shape fits, and ticks that
// ignored that would be lies.
//
// By convention every module keeps its own copy of this component.
function niceStep(pxPerUnit, minPx = 26) {
  const raw = minPx / Math.max(pxPerUnit, 0.0001)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const m of [1, 2, 2.5, 5, 10]) if (pow * m >= raw) return pow * m
  return pow * 10
}
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 11.5 }) {
  const line = dark ? "#5f574c" : "#b5aca1"
  const lab  = dark ? "#9e9080" : "#6b6258"
  const fmt  = v => (Math.round(v * 100) / 100).toString().replace("-", "−")
  const stepX = niceStep(sx, minPx), stepY = niceStep(sy, minPx)
  const xs = [], ys = []
  for (let v = stepX; ox + v * sx < W - 10; v += stepX) xs.push(v)
  for (let v = stepX; ox - v * sx > 10; v += stepX) xs.push(-v)
  for (let v = stepY; oy - v * sy > 10; v += stepY) ys.push(v)
  for (let v = stepY; oy + v * sy < H - 10; v += stepY) ys.push(-v)
  const showX = oy > 6 && oy < H - 6, showY = ox > 6 && ox < W - 6
  // A number needs room to sit in, and on a plot whose origin hugs an edge
  // there is none: the y labels are right-aligned, so an origin 10px from
  // the left clips their leading digit, and an x axis close to the floor
  // pushes its labels out of the viewBox. Rather than dropping the numbers,
  // which are the whole point of the frame, or faking the origin, which
  // would print lies, they simply move to the roomy side of the axis.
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

// Every slide in this file opens with the same eyebrow markup (DM Mono
// 0.82rem, uppercase, tracked), so it lives here once: a short colored tick
// anchors the eyebrow in a flex row, and the label itself is a touch larger
// and more widely tracked. The heading under it is enlarged inline at each
// call-site, because the headings differ per slide and the eyebrow does
// not.
function SlideEyebrow({ children, dark, color, center }) {
  const pal = P(dark)
  const col = color || pal.warm
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem",
      justifyContent:center?"center":"flex-start"}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        color:col,textTransform:"uppercase",letterSpacing:"0.15em"}}>
        {children}
      </div>
    </div>
  )
}

// Per-slide narration that blocks nothing. Pi has one short line about the
// slide's topic and never speaks on mount: it waits for the reader's own
// first move (a tap, a drag, or a scroll), then speaks once and gets out of
// the way. It never gates anything below it.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so that Previous keeps the answers on it. An intro that
  // arms its listener on `window` does not care which slide is on screen, so
  // a click on Next is a pointerdown that opens the intro of the slide being
  // left, while it is hidden, and its Coach speaks with priority, which by
  // design interrupts whatever else is talking. Two guides then advance
  // their beats against each other, each killing the other's line, and the
  // box on screen appears, dies mid sentence, and comes back. With eight or
  // nine slides per module this compounds.
  //
  // So an intro has to know whether it is the one on screen. A slide hidden
  // with display:none has no offsetParent, while a slide that is merely
  // scrolled past still has one, and that is exactly the distinction
  // needed.
  const onScreen = () => {
    const el = anchorRef.current
    return !!el && el.offsetParent !== null
  }

  useEffect(() => {
    let fired = false
    function trigger() {
      // A hidden slide stays armed and lets the visible one take this.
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

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.sage,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label||"Got it →"}</motion.button>}


// A closed hint button that sits inert until clicked is easy to miss, so it
// carries a slow looping pulse-ring and a periodic wiggle on the bulb, and
// the reveal itself is a small reward: gradient header bar, spring-in bulb
// pop, soft colored shadow. An instruction is overhead, so the affordance is
// two or three words on a pill with a looping motion cue on it, seen rather
// than read.
function ActionPill({dark,col,icon="↔",children,center=true,axis="x"}){
  const pal = P(dark)
  const c = col||pal.warm
  const anim = axis==="y" ? {y:[0,4,0]} : axis==="in" ? {scale:[1,0.78,1]} : {x:[0,5,0]}
  return <div style={{display:"flex",justifyContent:center?"center":"flex-start",marginBottom:"0.7rem"}}>
    <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
      fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:c,
      background:dark?`${c}22`:`${c}12`,border:`1.5px solid ${c}`,
      borderRadius:20,padding:"0.42rem 1rem"}}>
      <motion.span animate={anim} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
        style={{display:"inline-block"}}>{icon}</motion.span>
      {children}
    </div>
  </div>
}

// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean "correct"
// and "incorrect" everywhere in this app, and an option must not look like
// it is already telling you the answer before you have picked it.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────
// See _EXPLANATION_STANDARD.md. An `explanation` that is always ONE
// paragraph gives every explanation in the project the same shape however
// different its content. These four pieces are the vocabulary an explanation
// is built from instead; a call site picks the one or two that fit ITS idea,
// which is what keeps every explanation looking like itself rather than like
// a template.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return<div style={{display:"grid",gap:"0.6rem",marginTop:"0.2rem",
    gridTemplateColumns:`repeat(auto-fit,minmax(${items.length>2?150:200}px,1fr))`}}>
    {items.map((it,i)=>{
      const c=it.color||col
      return<motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        transition={{delay:0.1+i*0.11,type:"spring",stiffness:300,damping:24}}
        style={{borderRadius:14,padding:"0.75rem 0.85rem 0.85rem",
          border:`1.5px solid ${c}4d`,background:dark?`${c}14`:`${c}0d`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
          color:c,lineHeight:1.1,marginBottom:"0.3rem"}}>{it.term}</div>
        <div style={{fontSize:"1.22rem",color:pal.ink,fontWeight:700,lineHeight:1.35}}>{it.does}</div>
        {it.note&&<div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.25rem"}}>{it.note}</div>}
      </motion.div>
    })}
  </div>
}

export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  // Numbered boxes make every argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines is not already
  // telling them. The steps hang off one accent rail, and the final line,
  // where the answer lands, carries the weight.
  return<div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
    {steps.map((st,i)=>{
      const last=i===steps.length-1
      return(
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

export function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return<motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
    transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
    style={{marginTop:"0.75rem",borderRadius:14,overflow:"hidden",border:`1.5px solid ${col}59`}}>
    <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,
        color:col,lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
    </div>
    {caption&&<div style={{padding:"0.7rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

export function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.warm
  return<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
    style={{marginTop:"0.85rem",display:"flex",gap:"0.7rem",alignItems:"flex-start",
      borderRadius:12,padding:"0.8rem 1rem",borderLeft:`5px solid ${col}`,
      background:dark?`${col}16`:`${col}0c`}}>
    <span style={{fontSize:"1.2rem",lineHeight:1.4,flexShrink:0}}>⚠️</span>
    <div style={{minWidth:0}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{label}</div>
      <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
    </div>
  </motion.div>
}

function HintButton({hint, dark, accent, onOpen}) {
  const pal = P(dark)
  const [shown, setShown] = useState(false)
  if(!hint) return null
  const col = accent || pal.sand
  return (
    <div style={{marginBottom:"0.9rem"}}>
      {!shown ? (
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          onClick={()=>{setShown(true);onOpen&&onOpen();playSound("discover")}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,
            padding:"0.6rem 1.2rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:col,fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
          <span>Need a hint?</span>
        </motion.button>
      ) : (
        <motion.div
          initial={{opacity:0,y:-8,scale:0.94}}
          animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{borderRadius:14,overflow:"hidden",
            boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
            <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,
              padding:"0.65rem 1.15rem",
              display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* The hint payload is the reward for asking, so it is not set
                small. The body is 1.25rem, string hints arrive one sentence
                at a time with a stagger, and any <strong> an author wrote
                into a hint picks up the same monospace face and coloured
                underline the explanation panel gives its values, so a
                formula inside a hint reads as a formula. An array of JSX
                parts is also accepted, for hints that want both. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* Pi hands the hint over, and a two-sentence hint is split
                  into beats, so it reads as two moves you can make. Pi is
                  silent here on purpose: the text beside the portrait IS the
                  delivery, and a second voice over the challenge coach would
                  be two Pis at once. */}
              {/* The beats carry no numerals. A 0.72rem digit inside a 22px
                  filled disc is too small to read comfortably and too heavy
                  to ignore, so it does the worst of both: it pulls the eye
                  off the sentence without being legible itself. It also
                  carries no information, since two or three sentences read
                  top to bottom are already in order.

                  In their place, a thread: a hairline rail with a dot on
                  each beat, the same sequence expressed by position instead
                  of by notation. The last dot wears a soft ring, so the
                  payoff line is marked as the landing point without a word.
                  Each marker sits in a cell exactly one line-height tall and
                  centres inside it, so it lands on the first line at any
                  type size instead of being nudged there by a hand-tuned
                  margin. */}
              {(() => {
                const parts = (Array.isArray(hint)
                  ? hint
                  : typeof hint === "string"
                  ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
                  : [hint])
                const many = parts.length > 1
                const LINE = "2.07rem"   // 1.23rem type at 1.68 line-height
                return (
                  <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                    <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                      transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                      style={{flexShrink:0,marginTop:"-0.3rem"}}>
                      <Coach mood="thinking" size={58} showBubble={false} autoSpeak={false} dark={dark}/>
                    </motion.div>
                    <div style={{flex:1,minWidth:0,position:"relative"}}>
                      {many && (
                        <motion.span aria-hidden="true"
                          initial={{scaleY:0}} animate={{scaleY:1}}
                          transition={{duration:0.5,delay:0.22,ease:"easeOut"}}
                          style={{position:"absolute",left:5,width:2,borderRadius:2,
                            top:`calc(${LINE} / 2)`,bottom:`calc(${LINE} / 2)`,
                            background:col,opacity:0.3,transformOrigin:"top"}}/>
                      )}
                      {parts.map((part,i)=>{
                        const lastOne = i === parts.length - 1
                        return (
                          <motion.div key={i}
                            initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                            transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                            style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                              marginTop:i?"0.9rem":0}}>
                            {many && (
                              <span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                                display:"flex",alignItems:"center",justifyContent:"center"}}>
                                <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                                  background:col,display:"block",
                                  boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                              </span>
                            )}
                            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.23rem",
                              color:pal.ink,lineHeight:1.68,display:"block",flex:1,minWidth:0}}>{part}</span>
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
// The banner itself, in one place. Inlined identically into MCQ and NumQ, a
// fixed 🎯 and the fixed word CHALLENGE over a fixed gradient rule, it was
// the sameness this system exists to break. The flavour drives all three of
// the icon, the wording and the rule style, so a trap and a last-one-on-this
// are told apart before a word is read. The topic pill keeps this module's
// own colours.
function ChallengeHead({ dark, accent, topic, flavour="work" }) {
  const pal = P(dark)
  const col = accent || pal.sand
  const FLAV = CHALLENGE_FLAVOURS[flavour] || CHALLENGE_FLAVOURS.work
  return (
    <>
      <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:380,damping:16}}
            style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
        </div>
        {topic && (
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
            letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
            background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>
        )}
      </div>
      {FLAV.rule === "solid"
        ? <div style={{position:"relative",height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
            background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
        : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
            borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
    </>
  )
}

// Pi hands over from the lesson to the test, ABOVE the question, because
// it is about what you have just read rather than about a question you have
// not reached yet.
function CoachBridge({ dark, bridge, answered }) {
  if (answered || !bridge) return null
  return (
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        dark={dark}/>
    </div>
  )
}

// A line whose whole content is that the options are options earns none of
// the reader's attention however well it is drawn, so no such line is
// rendered. What the arena keeps is what pays for itself: the hand-over
// above it, because it is about the lesson just left; the hint, because the
// reader asks for it; and `coachTip`, Pi's read of the question, which the
// question card renders under the ask.

// A tiny "Quick check" label does not tell a reader that the slide has
// shifted from reading to being tested. A CHALLENGE banner (icon, word and
// gradient underline) does, with the per-call label demoted to a small
// filled pill beside it and the hand-over line opening above the first pick.
//
// `correctMsgRef`/`wrongMsgRef` are OPTIONAL shared refs. Created fresh
// inside each instance they only ever stop ONE question repeating itself; a
// slide mounting two questions answerable back to back can pass one shared
// pair, so siblings draw from the same memory of what was just said.
// Single-question slides pass nothing and keep private refs.
// ── The slide verdict ────────────────────────────────────────────────────────
// A slide that ends exactly the same way whether it was walked straight
// through or fought for twenty minutes is dead and static. Every question on
// a slide reports how it went, first try or not, hint opened or not, and Pi
// reads that back at the foot of the slide.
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
// first correct one closes the question, so going back to an
// already-answered question later never inflates the tally.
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
  const [sel,setSel]=useState(null)
  const [shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  const col=accent||pal.sand
  // Pi's reaction is computed once per pick and reused as both the visible
  // feedback header and the message handed to the embedded Coach below, so
  // whatever that attempts to say out loud always matches what is already on
  // screen. The visible text never depends on speech.
  const [reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies, the trap,
  // what to look at first. There is no fallback pool to roll when no tip is
  // given, and no gate holding the read back until the bridge has finished
  // speaking, because the read is written rather than spoken and so has
  // nothing to collide with.
  //
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and
  // the options in a responsive grid with one hue per letter, dealt in one
  // at a time. See _EXPLANATION_STANDARD.md.
  return (
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* The hand-over first, then the banner that says what kind of moment
          this is. */}
      <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>
      {/* Pi's read of the question sits BELOW the question and inside the
          card, in a block of its own: a line about how to look at a question
          means nothing to somebody who has not reached it. It is written
          rather than spoken, so it is not a second voice. */}
      <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock node={q} col={col} dark={dark}/>
        {/* Pi's read of the question, under the ask. Without this render the
            `coachTip` destructured above is written and never seen. */}
        <CoachRead tip={coachTip} dark={dark} col={col} id="seq-mcq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {sel===null?`Pick one of ${options.length}`:ok?"Solved":"Try another"}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
      </div>
      <div style={{position:"relative",display:"grid",gap:"0.65rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>
        {shuffled.map((origIdx,i)=>{
          const opt=options[origIdx]
          const hue=OPT_HUES(dark)[i%4]
          const isSelected=sel===i
          const isCorrectPick=isSelected&&ok
          const isWrongPick=isSelected&&!ok
          const dimmed=sel!==null&&!isSelected&&!ok
          let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
          if(isCorrectPick){ bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh="0 6px 20px rgba(45,90,78,0.28)" }
          if(isWrongPick){ bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)"; brd="#A32D2D"; txt="#A32D2D"; sh="0 6px 20px rgba(163,45,45,0.22)" }
          return (
            <motion.button key={i}
              initial={{opacity:0,y:14,scale:0.97}}
              animate={isWrongPick?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
              transition={isWrongPick?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
              whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
              whileTap={!ok?{scale:0.975}:{}}
              onClick={()=>{
                if(ok)return
                setSel(i)
                if(i===newCorrect){playSound("discover");setReaction(randomVariant(CORRECT_LINES,correctMsgRef));onAnswer(true)}
                else{playSound("wrong");setReaction(randomVariant(MCQ_WRONG_LINES,wrongMsgRef));onAnswer(false)}
              }}
              style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",
                fontSize:"1.18rem",lineHeight:1.4,cursor:ok?"default":"pointer",background:bg,color:txt,fontWeight:fw,
                display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
                boxShadow:sh}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
                fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                background:isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}1f`,
                border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
                color:(isCorrectPick||isWrongPick)?"#fff":hue}}>
                {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{opt}</span>
            </motion.button>
          )
        })}
      </div>
      {sel!==null&&(
        <motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
          style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
            border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <div style={{marginBottom:"0.7rem"}}>
            <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That's the one.":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          </div>
          {ok?<ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>:(
            <div style={{fontSize:"1.1rem",color:pal.ink,lineHeight:1.75}}>
              Give it another look. You can pick again.
            </div>
          )}
        </motion.div>
      )}
    </div>
  )
}

// An explanation that is small, run together and unhighlighted hides where
// the calculation stops and the prose starts. A labeled header separates the
// coach's reaction from the working, and the scoped rule below gives every
// <strong> already written into these explanations a monospace face and a
// coloured underline in ITS OWN inline colour, so computed values stand out
// of the prose with no content rewriting. A grey pill around a value cuts
// the sentence into pieces and says only "this is a number"; an underline
// leaves the value inside the sentence that gives it meaning.
//
// An explanation wants three visually distinct zones: the computed values,
// the reasoning, and the one generalisable line. `takeaway` is the third,
// and it LEADS, at heading size, so the reader gets the point before the
// working that justifies it. It is optional, so a call site without one
// still renders. The body is 1.3rem, because it is a block the reader has
// earned by answering.
function ExplainPanel({dark, children, takeaway}) {
  const pal = P(dark)
  return (
    <div className="mcq-explain" style={{display:"flex",flexDirection:"column",gap:"0.9rem"}}>
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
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
            fontWeight:700,color:pal.ink,lineHeight:1.5}}>{takeaway}</div>
        </motion.div>
      )}
      <div>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
          <span style={{fontSize:"1.05rem"}}>📐</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {children}
        </div>
      </div>
    </div>
  )
}

// Two shapes that turn out to be one. A slide's load-bearing idea gets a
// hero card plus a line on WHEN you reach for it, and a playground says what
// it lets you change, what to watch and what it proves. Same shape, so one
// component backs both.
function KeyIdea({dark,col,kicker,children,reach,reachLabel="When you reach for it"}){
  const pal=P(dark)
  const c=col||pal.sand
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
    transition={{type:"spring",stiffness:230,damping:24}}
    style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${c}`,background:dark?`${c}14`:`${c}0a`}}>
    {kicker&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
      letterSpacing:"0.12em",textTransform:"uppercase",color:c,marginBottom:"0.5rem"}}>{kicker}</div>}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
      color:pal.ink,lineHeight:1.45}}>{children}</div>
    {reach&&<div style={{marginTop:"0.85rem",paddingTop:"0.7rem",borderTop:`1.5px dashed ${c}55`,
      display:"flex",gap:"0.7rem",alignItems:"flex-start"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.06em",textTransform:"uppercase",color:c,flexShrink:0,
        paddingTop:"0.22rem",maxWidth:118,lineHeight:1.3}}>{reachLabel}</span>
      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.65}}>{reach}</span>
    </div>}
  </motion.div>
}

// The compact form: three chips under a playground saying what you change,
// what to watch, and what it proves. The third is what stops a control being
// a toy, so it carries the accent colour and heavier weight.
function PlayContract({dark,col,change,watch,proves}){
  const pal=P(dark)
  const c=col||pal.sand
  return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(168px,1fr))",
    gap:"0.5rem",marginBottom:"0.8rem"}}>
    {[
      {k:"You change", t:change, strong:false},
      {k:"Watch", t:watch, strong:false},
      {k:"What it proves", t:proves, strong:true},
    ].map(({k,t,strong})=>(
      <div key={k} style={{borderRadius:11,padding:"0.6rem 0.75rem",
        border:`${strong?2:1.5}px solid ${strong?c:pal.bdr}`,
        background:strong?(dark?`${c}16`:`${c}0b`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)")}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.76rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:strong?c:pal.ink2,
          marginBottom:"0.25rem"}}>{k}</div>
        <div style={{fontSize:"1.15rem",lineHeight:1.5,
          color:strong?pal.ink:pal.ink2,fontWeight:strong?700:400}}>{t}</div>
      </div>
    ))}
  </div>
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
  const [val,setVal]=useState("")
  const [res,setRes]=useState(null)
  const col=accent||pal.sand
  // Same reaction pattern as MCQ: a warm, encouraging line picked once per
  // check, shown as the feedback header AND handed to a small live Coach
  // embed, so the reaction is guaranteed visible without depending on the
  // corner overlay or on speech succeeding.
  const [reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // Same as MCQ: there is no generic fallback pool, and no gate holding a
  // second spoken line back, because there is no second spoken line.
  function react(isRight){ setReaction(isRight?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(MCQ_WRONG_LINES,wrongMsgRef)) }
  async function check(){if(!val.trim())return;try{const ok2=checkNumeric(val,answer);setRes(ok2);react(ok2);onAnswer?.(ok2)}catch{setRes(false);react(false)}}
  // The typed-answer twin of MCQ's arena: the same bordered, tinted panel
  // with a corner glow, the same question card, and a rail that reads "Type
  // your answer", then "Try again", then "Solved".
  return (
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* The hand-over first, then the banner that says what kind of moment
          this is. */}
      <CoachBridge dark={dark} bridge={bridge} answered={res!==null}/>
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>
      {/* Pi's read stays BELOW the question and inside the card, in a block
          of its own, written rather than spoken. */}
      <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock node={q} col={col} dark={dark}/>
        {/* Pi's read of the question, under the ask. Without this render the
            `coachTip` destructured above is written and never seen. */}
        <CoachRead tip={coachTip} dark={dark} col={col} id="seq-numq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {res===null?"Type your answer":res?"Solved":"Try again"}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
      </div>
      <div style={{position:"relative",display:"flex",gap:"0.6rem"}}>
        <input value={val} onChange={e=>{setVal(e.target.value);setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()}
          autoFocus placeholder="Type your answer..."
          style={{flex:1,padding:"0.8rem 1.1rem",borderRadius:12,
            border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
            background:pal.card,color:pal.ink,fontSize:"1.05rem",fontFamily:"'DM Mono',monospace",outline:"none"}}/>
        <motion.button whileHover={{scale:1.04,boxShadow:`0 6px 18px ${col}33`}} whileTap={{scale:0.97}} onClick={check}
          style={{background:pal.warm,border:"none",borderRadius:12,padding:"0.8rem 1.5rem",
            color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer"}}>Check</motion.button>
      </div>
      <AnimatePresence>
        {res!==null&&(
          <motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
            style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
              background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
              border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
              boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
            <div style={{marginBottom:"0.7rem"}}>
              <Coach mood={res?"correct":"wrong"} message={reaction||(res?"That's the one.":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
            </div>
            {res?<ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>:(
              <div style={{fontSize:"1.1rem",lineHeight:1.75,color:pal.ink}}>
                Give it another look. You can try again.
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── S0: the module-level concept hook, built as a staircase reveal. The
// steps climb into view one at a time, exactly the way a sequence itself is
// built, each term standing on the one before it. The real-world examples
// are tied to individual steps (rabbits, interest, audio samples all
// literally ARE step-by-step builds), the core notation rides along the
// risers, and what is ahead continues the staircase metaphor as a short
// ascending list rather than a card row.
//
// The split between SVG and HTML is by medium. A 500-unit viewBox stretched
// to fit the slide card is about 257 CSS px wide on a phone (720 max width,
// minus the card's 2.4rem padding either side, minus the plate's own
// 0.8rem), so every unit is about half a pixel and a two-line caption set at
// 12 units lands at roughly 6 px on the device this opening screen is mostly
// read on. Setting such captions larger inside the same box is not
// available: at 76 units of tread each, two lines of readable type collide
// with the term labels and with each other. So the SVG keeps only what is
// genuinely a drawing, the treads, the term labels riding on them, the
// continuation off the top and the one arrow that says a term is built from
// its predecessor, inside a viewBox shrunk to exactly that content, and
// every sentence is HTML below, where it wraps, scales with the reader's own
// type size and cannot be clipped. The tie between a tread and its example
// is carried by a numbered badge hanging under the tread rather than by a
// caption sitting on it, which is the one kind of pointing that survives the
// chips wrapping to one column on a phone. The sixth tread is the
// continuation label trailing off toward aₙ: five treads at 35 units give
// each term label room to be set at 16, and the staircase still reads as a
// run that does not stop.
function Seq_S0({next, dark}) {
  const pal = P(dark)
  // Ids in SVG are document-global, so a hardcoded marker id would be
  // defined twice as soon as a second copy of this slide is mounted (the
  // module keeps every visited slide mounted, and nothing stops a host page
  // rendering two modules), and every reference would resolve to whichever
  // was painted first.
  const arrowId = useId()
  const BUILD = [
    { icon:"🔎", text:"Tell at a glance whether a pattern adds or multiplies its way forward" },
    { icon:"♾️", text:"Tell whether an infinite sum settles down or runs away" },
    { icon:"🧮", text:"See what your calculator is really doing when it computes eˣ" },
  ]
  // Five treads, rising left→right, 35 units wide and 15 units apart, in a
  // 220-unit box. At phone width that box renders slightly ABOVE 1:1 with
  // its own units, so a 16-unit label really is a ~17px label; the 400px cap
  // stops the same label reaching 29px on a desktop, the opposite failure.
  const steps = [
    { x1:6,   x2:41,  y:96 },
    { x1:41,  x2:76,  y:81 },
    { x1:76,  x2:111, y:66 },
    { x1:111, x2:146, y:51 },
    { x1:146, x2:181, y:36 },
  ]
  const groundY = 112
  const stairPath = `M6,${groundY} L6,${steps[0].y} L${steps[0].x2},${steps[0].y} `
    + steps.slice(1).map(s=>`L${s.x1},${s.y} L${s.x2},${s.y} `).join("")
    + `L181,${groundY} Z`
  const mid = s => (s.x1+s.x2)/2
  // The three real-world examples, tied to a tread by a badge on the drawing
  // rather than by a caption printed on it. `step` is the index into `steps`
  // the badge hangs under, so a colour or a number can never drift between
  // the plate and the chip it belongs to.
  const CASES = [
    { n:"1", step:0, c:pal.warm, head:"🐇 Rabbits",  body:<>each generation is born out of the one before it</> },
    { n:"2", step:2, c:pal.sage, head:"💰 Interest", body:<>each year's balance grows out of last year's</> },
    { n:"3", step:4, c:pal.sand, head:"🎧 Audio",    body:<>each sample follows right after the one before it</> },
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A step cannot exist until the one under it does. That is the whole of what a sequence is." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Start here</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.34rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.4rem"}}>
        What even is a sequence?
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",fontWeight:700,
        color:pal.sandT,letterSpacing:"0.04em",marginBottom:"0.9rem"}}>
        a₁, a₂, a₃, … , a<sub>n</sub>, …
      </div>
    </motion.div>

    {/* The staircase, the dominant hero visual, its steps revealing one at a
        time. It draws the staircase and nothing else: anything that has to
        be READ is HTML below it. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.15}}
      style={{background:pal.card,border:`1.5px solid ${pal.bdr}`,borderRadius:16,
        padding:"0.7rem 0.8rem 0.6rem",marginBottom:"0.7rem",
        boxShadow:dark?"0 2px 16px rgba(0,0,0,0.3)":"0 2px 16px rgba(0,0,0,0.06)"}}>
      <svg viewBox="0 0 220 140" width="100%" role="img"
        aria-label="A staircase of five treads rising left to right, labelled a1 to a5, with a dashed line continuing off the top right toward a-sub-n."
        style={{display:"block",maxWidth:400,margin:"0 auto"}}>
        <path d={stairPath} fill={dark?"#221d17":"#f2ede4"} stroke={pal.bdr} strokeWidth="1.2"/>

        {steps.map((s,i)=>(
          <motion.g key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{delay:0.35+i*0.18,type:"spring",stiffness:280,damping:20}}>
            <text x={mid(s)} y={s.y-4} textAnchor="middle" fontFamily="'Fraunces',serif"
              fontSize="16" fontWeight="700" fill={pal.warm}>a<tspan fontSize="12" dy="3">{i+1}</tspan></text>
          </motion.g>
        ))}

        {/* the staircase keeps climbing, off into infinity */}
        {/* A 15-unit glyph on a baseline of 14 has its ascenders at roughly
            y=3, clear of the viewBox top edge at y=0; a baseline any higher
            lets that edge shave the tops off this label. The dashed line
            stops short of the text rather than running through it. */}
        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.35}}>
          <path d={`M181,${steps[4].y} L201,22`} stroke={pal.sand} strokeWidth="1.2" strokeDasharray="3,3" fill="none"/>
          <text x="216" y="14" textAnchor="end" fontFamily="'Fraunces',serif" fontSize="15" fontWeight="700" fill={pal.sand}>… a<tspan fontSize="11" dy="3">n</tspan></text>
        </motion.g>

        {/* One "built from the last" arrow. Its label is the HTML line under
            the plate, not a 28-character string dragged across the drawing,
            and the arc sits in the empty wedge ABOVE the first two term
            labels so it does not have to thread between them. */}
        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}>
          <path d={`M${mid(steps[0])+2},${steps[0].y-24} Q${(mid(steps[0])+mid(steps[1]))/2},${steps[0].y-44} ${mid(steps[1])-3},${steps[1].y-26}`}
            fill="none" stroke={pal.sage} strokeWidth="1.4" strokeDasharray="2,3" markerEnd={`url(#${arrowId})`}/>
        </motion.g>

        {/* The tie-points. Each badge hangs below the ground line under the
            tread it belongs to, and its number is repeated on the chip that
            carries the sentence: a number ties the two together where
            proximity cannot, and it survives the chips wrapping to a single
            column. */}
        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.65}}>
          {CASES.map(({n,step,c})=>(
            <g key={n}>
              <line x1={mid(steps[step])} y1={groundY} x2={mid(steps[step])} y2={groundY+6}
                stroke={c} strokeWidth="1" strokeDasharray="2,2"/>
              <circle cx={mid(steps[step])} cy={groundY+15} r="9" fill={pal.card} stroke={c} strokeWidth="1.4"/>
              <text x={mid(steps[step])} y={groundY+20} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize="14" fontWeight="800" fill={c}>{n}</text>
            </g>
          ))}
        </motion.g>

        <defs>
          {/* markerUnits="userSpaceOnUse": the default scales the head by
              the stroke width, which on a 220-unit plate turns a 7-unit
              arrowhead into a 10-unit one that swallows the end of its own
              arc. */}
          <marker id={arrowId} markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 Z" fill={pal.sage}/>
          </marker>
        </defs>
      </svg>

      {/* The arrow's sentence, in HTML, at a size a phone can read. The ↝ is
          the arrow's own colour, so the words and the mark on the plate
          above identify each other without a leader line. */}
      <div style={{textAlign:"center",fontSize:"1.05rem",color:pal.ink,lineHeight:1.5,
        marginTop:"0.35rem"}}>
        <span style={{color:pal.sageT,fontWeight:800}}>↝</span>{" "}
        every term is <b style={{color:pal.sageT}}>built from the one before it</b>
      </div>
    </motion.div>

    {/* The three real-world examples. Each names its domain and its badge,
        and the sentence is free to wrap to whatever width the phone gives
        it, which a 12-unit caption printed on a tread could not. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(172px,1fr))",
      gap:"0.5rem",marginBottom:"0.9rem"}}>
      {CASES.map(({n,c,head,body})=>(
        <motion.div key={n} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          transition={{delay:1.7+Number(n)*0.08}}
          style={{borderRadius:12,padding:"0.62rem 0.75rem",border:`2px solid ${c}`,
            background:dark?`${c}14`:`${c}09`,display:"flex",gap:"0.55rem",alignItems:"flex-start"}}>
          <span style={{flexShrink:0,width:22,height:22,borderRadius:"50%",
            border:`1.8px solid ${c}`,color:c,fontFamily:"'DM Mono',monospace",
            fontSize:"0.86rem",fontWeight:800,display:"flex",alignItems:"center",
            justifyContent:"center",marginTop:"0.12rem"}}>{n}</span>
          <span style={{flex:1,minWidth:0}}>
            {/* The domain name and the sentence explaining why it is a
                sequence are the content of these chips, not captions on
                something else, so both sit at the module's own type floors
                rather than below them. */}
            <span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              fontWeight:800,letterSpacing:"0.05em",textTransform:"uppercase",color:c,
              marginBottom:"0.22rem"}}>{head}</span>
            <span style={{display:"block",fontSize:"1.15rem",color:pal.ink,lineHeight:1.5}}>{body}</span>
          </span>
        </motion.div>
      ))}
    </div>

    {/* This line is the definition the staircase was built to earn, so it
        reads as the conclusion of the picture, with the two halves that
        carry it in their own colours, rather than as flat grey one step
        SMALLER than the chips above it. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.95}}
      style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.42rem",color:pal.ink,
        fontWeight:700,lineHeight:1.5,marginBottom:"1.2rem"}}>
      an <span style={{color:pal.sandT}}>infinite list of numbers</span>, following{" "}
      <span style={{color:pal.sageT}}>one consistent rule</span>
    </motion.div>

    {/* The staircase is charming and leaves a reader with nothing to write
        down. Two things belong here, and both are used by every later slide:
        a sequence is a FUNCTION whose input is a whole number (which is the
        only reason "n → ∞" means anything), and there are exactly two ways
        to pin one down, recursively or in closed form. The whole of S1 is
        the work of converting one into the other. */}
    <KeyIdea dark={dark} col={pal.sand} kicker="What a sequence actually is"
      reach={<>The instant you see n → ∞ anywhere. That arrow only makes sense because n is the input, and it is stepping through 1, 2, 3 and never stopping.</>}>
      A sequence is a <span style={{color:pal.warmT}}>function</span> whose input is a whole number:
      feed it <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>n</span>, it hands back{" "}
      <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>aₙ</span>.
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {/* A recursive rule printed with no seed does not describe a
            sequence at all: aₙ = aₙ₋₁ + 4 is satisfied by every run that
            steps by 4, while the closed form beside it assumes a₁ = 3. The
            seed is part of the card, which is what makes the two cards
            describe the SAME staircase, as the line under them claims. */}
        {[
          {c:pal.sage, head:"Recursive", ex:"a₁ = 3,  aₙ = aₙ₋₁ + 4",
            body:<>Says how to get the <b style={{color:pal.sageT}}>next</b> one. Honest about how the pattern is built, useless if you want term 500 without listing 499 first.</>},
          {c:pal.warm, head:"Closed form", ex:"aₙ = 3 + 4(n−1)",
            body:<>Says what term n <b style={{color:pal.warmT}}>is</b>, directly. Jump anywhere instantly, at the cost of hiding how the pattern grows.</>},
        ].map(({c,head,ex,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:c}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:c,margin:"0.15rem 0 0.3rem"}}>{ex}</div>
            <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>
        Same staircase, both of them. Turning the left one into the right one is most of the next
        slide, and it is the difference between climbing 500 steps and stepping straight onto the
        500th.
      </div>
    </KeyIdea>

    {/* What is ahead: a short ascending list continuing the staircase idea,
        not a card row. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.95}}
      style={{borderTop:`1px solid ${pal.bdr}`,paddingTop:"1rem",marginBottom:"0.5rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
        color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.7rem",textAlign:"center"}}>
        A few more steps ahead
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",maxWidth:460,margin:"0 auto"}}>
        {BUILD.map((c,i)=>(
          <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:2.1+i*0.12}}
            style={{display:"flex",alignItems:"center",gap:"0.7rem",paddingLeft:`${i*0.9}rem`}}>
            <div style={{flexShrink:0,width:26,height:26,borderRadius:"50%",
              background:dark?"#1a1714":"#fff",border:`2px solid ${pal.sage}`,
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:"0.85rem"}}>{c.icon}</div>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.45}}>{c.text}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* The one line that says what kind of module this is, with the
        load-bearing half highlighted, rather than a flat italic aside. */}
    <div style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,
      lineHeight:1.65,marginBottom:"0.5rem"}}>
      Nothing ahead arrives as a formula you are asked to trust:{" "}
      <b style={{color:pal.warmT}}>you build the pattern, and the formula is the name of what you built</b>.
    </div>

    <Next dark={dark} onClick={next} label="Take the first step →"/>
  </>
}

// ── S1: Arithmetic and geometric sequences ────────────────────────────────────
function Seq_S1({next, dark}) {
  const pal = P(dark)
  const [picked, setPicked] = useState(null) // "arith" | "geom"
  const [step, setStep] = useState(1)
  const [ans, setAns] = useState(null)
  const ok = ans !== null && ans

  const arith = [3,7,11,15,19,23]
  const geom  = [2,6,18,54,162,486]
  const seq = picked==="arith" ? arith : picked==="geom" ? geom : []

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"There are only two rules a sequence can follow. Only two. Pick one and watch it build." },
    ]}/>
    {/* Hero */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Sequences</SlideEyebrow>
      {/* "Mathematics is full of patterns" could open any slide in any
          module, and it throws away the hand-over the slide before this one
          sets up: recursive rule against closed form, and the promise that
          turning one into the other is what comes next. The line names that
          promise, so the slide starts from something the reader has rather
          than from nothing. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.4rem"}}>
        You have the two ways to describe a sequence. Here are the only two rules one can follow.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.69rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        Sequences are patterns<br/>that never stop.
      </div>
    </motion.div>

    {/* Who used them, in staggered chips */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",color:pal.ink2,
        fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.6rem"}}>
        Who used them, and why
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {who:"Fibonacci",what:"to model how rabbit populations grow",col:pal.warm},
          {who:"Zeno",      what:"to argue that motion is mathematically impossible",col:pal.sage},
          {who:"Newton",    what:"to invent calculus",col:pal.sand},
          {who:"Fourier",   what:"to decompose any sound into pure sine waves",col:"#7b5ea7"},
        ].map(({who,what,col},i)=>(
          <motion.div key={who}
            initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
            whileHover={{x:3,scale:1.01,boxShadow:dark?`0 4px 16px ${col}33`:`0 4px 14px ${col}22`}}
            transition={{delay:0.3+i*0.08,duration:0.35}}
            style={{display:"flex",alignItems:"center",gap:"0.8rem",
              padding:"0.6rem 0.9rem",borderRadius:10,
              background:dark?`${col}18`:`${col}0c`,
              border:`1.5px solid ${col}44`}}>
            {/* Four rows of genuine content, who used sequences and for
                what, so they sit at the prose floor and not below it. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:col,fontWeight:700,flexShrink:0,minWidth:80}}>{who}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.55}}>{what}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* The point */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.65,duration:0.4}}
      style={{padding:"0.8rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)",
        border:`2px solid ${pal.warm}44`,
        boxShadow:dark?"0 4px 20px rgba(200,96,42,0.2)":"0 4px 16px rgba(200,96,42,0.1)",
        fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
      All of them: a list of numbers, following a rule.
      And there are exactly{" "}
      <strong style={{color:pal.warmT,fontSize:"1.3rem"}}>two fundamental rules</strong>{" "}
      a sequence can follow. Everything else is a variation.
    </motion.div>

    <ActionPill dark={dark} col={pal.warm} icon="▸" axis="x">Pick a rule</ActionPill>

    {/* Choose a sequence */}
    {/* "Arithmetic" is a single unbreakable 96px word at 1.2rem, and a
        half-column on a phone leaves 87px of text width, so the name of the
        option a learner is being asked to choose overflows its own button.
        auto-fit stacks the two there. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.7rem",marginBottom:"0.9rem"}}>
      {[
        {key:"arith",label:"Arithmetic",rule:"+4 each step",ex:"3, 7, 11, 15 …",col:pal.warm,
         formula:"aₙ = a₁ + (n−1)·d"},
        {key:"geom", label:"Geometric", rule:"×3 each step",ex:"2, 6, 18, 54 …",col:pal.sage,
         formula:"aₙ = a₁ · rⁿ⁻¹"},
      ].map(({key,label,rule,ex,col,formula})=>(
        <motion.button key={key} whileHover={{scale:1.02,y:-2}} whileTap={{scale:0.97}}
          onClick={()=>{setPicked(key);setStep(1)}}
          style={{padding:"1rem",borderRadius:13,cursor:"pointer",textAlign:"left",
            border:`2px solid ${picked===key?col:pal.bdr}`,
            background:picked===key?dark?`${col}22`:`${col}10`
              :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            boxShadow:picked===key?`0 4px 20px ${col}33`:"none",
            transition:"all 0.25s"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:picked===key?col:pal.ink,fontWeight:700,marginBottom:"0.3rem"}}>{label}</div>
          {/* "+4 each step" is the thing that distinguishes the two
              families, so it is not a subtitle. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
            color:picked===key?col:pal.ink2,marginBottom:"0.4rem"}}>{rule}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",
            color:pal.ink2}}>{ex}</div>
        </motion.button>
      ))}
    </div>

    {/* Term-by-term reveal */}
    {picked&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        whileHover={{boxShadow:dark?`0 8px 28px ${picked==="arith"?pal.warm:pal.sage}33`:`0 8px 24px ${picked==="arith"?pal.warm:pal.sage}22`}}
        style={{background:dark?"#1a1510":"#faf7f2",
          border:`2px solid ${picked==="arith"?pal.warm:pal.sage}44`,
          borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
          boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
          transition:"border-color 0.3s"}}>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
          {seq.slice(0,step).map((v,i)=>(
            <motion.div key={i} initial={{scale:0.5,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:300}}
              style={{padding:"0.5rem 1rem",borderRadius:10,
                background:picked==="arith"?dark?`${pal.warm}22`:`${pal.warm}10`
                  :dark?`${pal.sage}22`:`${pal.sage}10`,
                border:`2px solid ${picked==="arith"?pal.warm:pal.sage}`,
                fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                color:picked==="arith"?pal.warmT:pal.sageT,fontWeight:700}}>
              {v}
              {i>0&&<span style={{fontSize:"0.95rem",color:pal.ink2,marginLeft:"0.35rem",fontWeight:700}}>
                {picked==="arith"?`+${seq[i]-seq[i-1]}`:`×${seq[i]/seq[i-1]}`}
              </span>}
            </motion.div>
          ))}
          {step<6&&(
            <motion.button whileHover={{scale:1.05,borderColor:picked==="arith"?pal.warm:pal.sage,color:picked==="arith"?pal.warmT:pal.sageT}} whileTap={{scale:0.95}}
              onClick={()=>setStep(s=>s+1)}
              style={{padding:"0.5rem 1rem",borderRadius:10,
                background:"transparent",cursor:"pointer",
                border:`2px dashed ${pal.bdr}`,
                // A button label says what it does, and the noun carries it:
                // this button adds a term.
                fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                color:pal.ink2,transition:"border-color 0.2s, color 0.2s"}}>+ next term</motion.button>
          )}
        </div>
        {/* "+4 each step" and "×3 each step" are words sitting over rows of
            chips that look identical, so the one thing that really separates
            the two families, the SHAPE of the growth, never reaches the
            screen. The same bars this module uses for term sizes draw it: a
            straight ramp for arithmetic, a wall for geometric. */}
        {step>=2&&(
          <div style={{marginBottom:"0.8rem"}}>
            <TermBars dark={dark} values={seq.slice(0,step)}
              color={picked==="arith"?pal.warm:pal.sage}/>
            {/* This line names the SHAPE the bars were drawn to show, which
                is the point of drawing them. */}
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,lineHeight:1.5}}>
              {picked==="arith"
                ? "Equal steps up. A straight ramp, nothing more."
                : "Each bar makes the one before it look like nothing."}
            </div>
          </div>
        )}
        {/* This box holds the slide's payoff, the closed form the chips have
            just built, so it wears the colour of the family you picked and
            steps up to slide-prose size. Grey-on-grey with a hairline border
            makes the weakest card on a slide whose every other card is
            saturated, and reads as a footnote rather than as the conclusion
            of the run above it. */}
        {step>=3&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.8rem 1rem",borderRadius:11,
              background:picked==="arith"?(dark?`${pal.warm}1c`:`${pal.warm}0e`)
                :(dark?`${pal.sage}1c`:`${pal.sage}0e`),
              border:`2px solid ${picked==="arith"?pal.warm:pal.sage}`,
              boxShadow:dark?`0 3px 16px ${picked==="arith"?pal.warm:pal.sage}33`
                :`0 3px 14px ${picked==="arith"?pal.warm:pal.sage}22`,
              fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
            {picked==="arith"?<>
              Each term = previous <strong style={{color:pal.warmT}}>+ 4</strong>.
              So term n = 3 + (n−1)·4.{" "}
              <strong style={{color:pal.warmT}}>aₙ = a₁ + (n−1)·d</strong>.
            </>:<>
              Each term = previous <strong style={{color:pal.sageT}}>× 3</strong>.
              So term n = 2 · 3ⁿ⁻¹.{" "}
              <strong style={{color:pal.sageT}}>aₙ = a₁ · rⁿ⁻¹</strong>.
            </>}
          </motion.div>
        )}
      </motion.div>
    )}

    {/* Two formulas taught as two unrelated recipes is two things to forget,
        and neither one gets a reason for the shape it has. They are the SAME
        formula: apply the step n−1 times, once by adding and once by
        multiplying. Saying that also kills the commonest error in this
        topic, the exponent n instead of n−1, because n−1 stops being an
        oddity the moment you notice you are counting GAPS between terms
        rather than terms. */}
    {picked&&(
      <KeyIdea dark={dark} col={pal.sand} kicker="Two formulas, one idea"
        reach={<>Any time you are handed a first term and a constant step. Identify whether the step is added or multiplied, and you already have the formula without recalling it.</>}>
        Getting from <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>a₁</span> to{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>aₙ</span> means crossing{" "}
        <span style={{color:pal.sandT}}>n − 1 gaps</span>, so you apply the step{" "}
        <span style={{color:pal.sandT}}>n − 1 times</span>. Both families, no exception.
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",
          gap:"0.5rem",marginTop:"0.85rem"}}>
          {[
            {c:pal.warm, head:"Step is added", f:"aₙ = a₁ + (n−1)·d",
              body:<>add d, n−1 times over</>},
            {c:pal.sage, head:"Step is multiplied", f:"aₙ = a₁ · rⁿ⁻¹",
              body:<>multiply by r, n−1 times over</>},
          ].map(({c,head,f,body})=>(
            <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:c}}>{head}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.32rem",fontWeight:800,
                color:c,margin:"0.15rem 0 0.25rem"}}>{f}</div>
              <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
          fontWeight:400,marginTop:"0.7rem"}}>
          That is also why the exponent is <b style={{color:pal.sandT}}>n−1</b> and not n, the
          mistake almost everyone makes once: a₁ is where you start, before any step has been
          taken at all.
        </div>
      </KeyIdea>
    )}

    {/* The geometric branch deliberately asks for the 7th term, one past the
        6-term cap of the reveal panel above. Asking for anything up to the
        6th would hand over the exact answer the moment the reader reveals
        that far, which is the same reason the arithmetic branch asks for the
        10th. */}
    {step>=5&&picked&&(
      /* The prompt marks the given run and the asked-for term, the label
         names the subject instead of defaulting, Pi carries the gap-counting
         reminder that decides the answer, and the explanation ends on the
         transferable line rather than on one arithmetic result. */
      /* The slide has just argued that a₁ sits before any step is taken,
         which is where the n−1 comes from, so the bridge picks that argument
         up and points it at a term nobody has listed. It is branched,
         because the two rules are taught separately and a line that covered
         both would be about neither. */
      /* The coachTip frames the question and the hint carries the move, so a
         tip repeating the hint's first beat ("where it starts, and what
         carries one term to the next") hands the reader two copies of one
         thing. This tip names where the question can go wrong without naming
         the move or the number. */
      <NumQ dark={dark} topic="Jumping to term n" accent={picked==="arith"?pal.warm:pal.sage}
        flavour="work"
        // One sentence each. A second sentence describing the question
        // sitting directly underneath adds nothing.
        bridge={picked==="arith"
          ? "You have just counted gaps rather than terms, and that is the whole of the closed form."
          : "Same counting argument, multiplying instead of adding: the exponent counts gaps, not terms."}
        coachTip="The gap between the last term printed and the one being asked for is where an off-by-one eats the answer."
        q={picked==="arith"
          ? <>Skip the listing.{" "}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.warmT}}>3, 7, 11, 15, …</span>{" "}
              What is the <b style={{color:pal.warmT}}>10th term</b>?</>
          : <>Skip the listing.{" "}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sageT}}>2, 6, 18, 54, …</span>{" "}
              What is the <b style={{color:pal.sageT}}>7th term</b>?</>}
        hint={picked==="arith"
          ? [<>Two numbers come straight off the run: the term it starts from, and the constant that carries you from each term to the next.</>,
             <>The only decision left is how many times that constant gets applied. Count what lies <strong>between</strong> the 1st term and the 10th, not how many terms there are.</>]
          : [<>Two numbers come straight off the run: the term it starts from, and the constant that carries you from each term to the next.</>,
             <>The only decision left is how many times that constant gets applied. Count what lies <strong>between</strong> the 1st term and the 7th, not how many terms there are.</>]}
        answer={picked==="arith" ? "39" : "1458"}
        explanation={picked==="arith"
          ? <>
              <ExFormula dark={dark} accent={pal.warm} formula="a₁₀ = 3 + 9×4 = 39"
                caption={<>Nine gaps between the 1st term and the 10th, so d is added nine times.</>}/>
              <ExNote dark={dark} accent={pal.warm} label="Notice what you did not do">
                You never wrote down terms 2 through 9. The closed form reached past all eight of
                them and landed on <strong>39</strong> directly.
              </ExNote>
            </>
          : <>
              <ExSteps dark={dark} accent={pal.sage} steps={[
                <>Six gaps between the 1st term and the 7th, so r multiplies in <strong>six times</strong>, not seven.</>,
                <>3⁶ is <strong>729</strong>, and the 2 out front is still there.</>,
              ]}/>
              <ExFormula dark={dark} accent={pal.sage} formula="a₇ = 2 × 3⁶ = 1458"
                caption={<>Six steps past a term you could see, and the value has already left the listed run far behind.</>}/>
            </>}
        takeaway={picked==="arith"
          ? <>A closed form buys you any term at any depth for the same effort. That is the entire reason to derive one.</>
          : <>Geometric growth outruns arithmetic growth permanently, whatever head start the arithmetic one is given.</>}
        onAnswer={v=>{ if(v){setAns(true);} }}
      />
    )}

    {/* No "✓ Key idea" strip here, on this slide or on the six others that
        carried one. With the takeaway leading the explanation panel at
        1.3rem, a strip restating the same arithmetic and the same conclusion
        at 1.08rem is that sentence a third time, one screen lower and
        smaller. The LevelBadge stays: it carries the formula, which is the
        one thing worth re-seeing. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="aₙ = a₁+(n−1)d  ·  aₙ = a₁·rⁿ⁻¹"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Geometric series sum, found by doing the shift-and-cancel ─────────────────
// No upfront equation block: build S, shift a copy of it by one slot, then
// subtract and watch almost everything cancel. The algebra is named as the
// payoff for what was just done, not read beforehand.
function GeoShiftPuzzle({dark}) {
  const pal = P(dark)
  const [n, setN] = useState(4)
  const [phase, setPhase] = useState(0) // 0 build, 1 shifted, 2 canceled + payoff
  const lastGeoMsg = useRef(-1)
  const a1 = 1, r = 2

  const S = Array.from({length:n}, (_,i)=>a1*Math.pow(r,i))
  const rowR = Array.from({length:n}, (_,i)=>a1*Math.pow(r,i+1)) // rS terms
  const sumS = S.reduce((a,b)=>a+b,0)
  const diff = a1 - rowR[n-1] // S - rS = a1 - a1*r^n

  function setLength(v){ setN(v); setPhase(0) }
  function doShift(){ playSound("discover"); setPhase(1) }
  function doCancel(){
    playSound("discover")
    setPhase(2)
    coachSay("celebrate", randomVariant([
      `Everything from ${S[1]} to ${S[n-1]} canceled. Only ${a1} and ${rowR[n-1]} survived.`,
      `${n-1} terms vanished on both sides. What's left: ${a1} up top, ${rowR[n-1]} down below.`,
      `Look what's still standing: just ${a1} and ${rowR[n-1]}. Everything in between matched up and disappeared.`,
    ], lastGeoMsg))
  }
  function reset(){ setPhase(0) }

  const blockW = 56, gap = 8

  function Block({v, survives, fade, colorBase}){
    return (
      <motion.div layout
        animate={fade?{opacity:0.12,scale:0.85}:{opacity:1,scale:survives?1.1:1}}
        transition={{duration:0.45}}
        style={{width:blockW,minWidth:blockW,flexShrink:0,textAlign:"center",
          padding:"0.5rem 0.2rem",borderRadius:9,
          background:survives?(dark?`${colorBase}33`:`${colorBase}18`):(dark?`${colorBase}1c`:`${colorBase}0c`),
          border:`2px solid ${survives?colorBase:colorBase+"55"}`,
          boxShadow:survives?`0 3px 12px ${colorBase}55`:"none",
          fontFamily:"'Fraunces',serif",fontWeight:700,fontSize:"1.15rem",color:colorBase}}>
        {v}
      </motion.div>
    )
  }

  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(45,90,78,0.3)":"0 4px 20px rgba(45,90,78,0.12)"}}>
      <div style={{background:pal.sage,padding:"0.7rem 1.1rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
          color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          Why the geometric formula works
        </span>
        <div style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:"#fff",opacity:0.9}}>n=</span>
          {[3,4,5,6].map(v=>(
            <motion.button key={v} whileHover={{scale:1.1}} whileTap={{scale:0.92}}
              onClick={()=>setLength(v)}
              style={{width:32,height:32,borderRadius:8,border:"none",cursor:"pointer",
                background:n===v?"#fff":"rgba(255,255,255,0.25)",
                color:n===v?pal.sageT:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700}}>
              {v}
            </motion.button>
          ))}
        </div>
      </div>
      <div style={{background:dark?"#0f1712":"#f6faf8",padding:"1rem 1.1rem",
        border:`1.5px solid ${pal.sage}`,borderTop:"none"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.8rem",minHeight:"2.4em"}}>
          {phase===0 && <>This row is <strong style={{color:pal.sageT}}>S</strong>: {n} terms, each {r}× the one before.</>}
          {phase===1 && <>The bottom row is <strong style={{color:pal.warmT}}>rS</strong>: the same terms, slid right by one slot.</>}
          {phase===2 && <>Only the first term of S and the new last term of rS survived. That is <em>always</em> what's left.</>}
        </div>

        {/* the two rows */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"1rem",overflowX:"auto"}}>
          <div style={{display:"flex",alignItems:"center",gap}}>
            <span style={{width:24,flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,color:pal.sageT}}>S</span>
            {S.map((v,i)=>(
              <Block key={"s"+i} v={v} colorBase={pal.sage}
                survives={phase===2 && i===0}
                fade={phase===2 && i>0}/>
            ))}
          </div>
          <AnimatePresence>
          {phase>=1 && (
            <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0}}
              style={{display:"flex",alignItems:"center",gap}}>
              <span style={{width:24,flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,color:pal.warmT}}>rS</span>
              <div style={{width:blockW,minWidth:blockW,flexShrink:0}}/>
              {rowR.map((v,i)=>(
                <Block key={"r"+i} v={v} colorBase={pal.warm}
                  survives={phase===2 && i===n-1}
                  fade={phase===2 && i<n-1}/>
              ))}
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        {/* controls */}
        {phase===0 && (
          <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.97}}
            onClick={doShift}
            style={{padding:"0.6rem 1.2rem",borderRadius:9,border:"none",cursor:"pointer",
              // The two buttons that drive this proof are sized for the job
              // they do, not left as the smallest type on the slide.
              background:pal.sage,color:"#fff",fontWeight:700,fontSize:"1.05rem"}}>
            Shift rS into place ↓
          </motion.button>
        )}
        {phase===1 && (
          <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.97}}
            onClick={doCancel}
            style={{padding:"0.6rem 1.2rem",borderRadius:9,border:"none",cursor:"pointer",
              background:pal.warm,color:"#fff",fontWeight:700,fontSize:"1.05rem"}}>
            Subtract, and cancel the matching terms →
          </motion.button>
        )}

        {/* payoff: the algebra, named after the gesture, not before it */}
        <AnimatePresence>
        {phase===2 && (
          <motion.div initial={{opacity:0}} animate={{opacity:1}}
            style={{marginTop:"1rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.15}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink}}>
              S − rS = {a1} − {rowR[n-1]} = <strong style={{color:pal.warmT}}>{diff}</strong>
            </motion.div>
            <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.4}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink}}>
              S · (1−{r}) = {diff}
            </motion.div>
            <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.65}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",color:pal.sageT,fontWeight:800,
                letterSpacing:"-0.015em",lineHeight:1.3}}>
              S = a₁(1−rⁿ)/(1−r) = {sumS}
            </motion.div>
            <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}
              style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.6rem",marginTop:"0.3rem"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>
                Shift a run by one slot and it lines up with itself. Any r except 1.
              </span>
              <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}} onClick={reset}
                style={{flexShrink:0,padding:"0.4rem 0.9rem",borderRadius:8,cursor:"pointer",
                  background:"none",border:`1.5px solid ${pal.bdr}`,color:pal.ink2,
                  fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700}}>
                ↺ redo
              </motion.button>
            </motion.div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

// ── S2: Series, adding the terms up ───────────────────────────────────────────
function Seq_S2({next, dark}) {
  const pal = P(dark)
  const [n, setN] = useState(1)
  const [type, setType] = useState("arith") // "arith" | "geom"
  const [ans, setAns] = useState(null)
  const ok = ans

  const a1=1, d=1, r=2
  const terms = Array.from({length:n},(_,i)=>
    type==="arith" ? a1+i*d : a1*Math.pow(r,i))
  const sum = terms.reduce((a,b)=>a+b,0)
  const formula_arith = `${n}(${n}+1)/2 = ${n*(n+1)/2}`
  const formula_geom  = `1·(2^${n}−1)/(2−1) = ${Math.pow(2,n)-1}`

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Nobody adds a hundred numbers one at a time. A nine-year-old worked out why. Watch." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Series</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        A sequence gives you terms. A series asks:
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        what if you add them all up?
      </div>
    </motion.div>

    {/* Gauss story, as a visual */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div style={{background:pal.warm,padding:"0.8rem 1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:"#fff",fontWeight:700}}>
          Gauss, age 9. Teacher assigns: sum 1 to 100.
        </div>
      </div>
      <div style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        padding:"0.9rem 1.1rem",border:`1.5px solid ${pal.warm}`,borderTop:"none",
        fontSize:"1.08rem",color:pal.ink,lineHeight:1.9}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:700,
          color:pal.warmT,textAlign:"center",lineHeight:1.6,marginBottom:"0.3rem"}}>
          1+100=101 &nbsp; 2+99=101 &nbsp; 3+98=101 …
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
          fontWeight:800,color:pal.warmT,letterSpacing:"-0.02em",lineHeight:1.25,marginBottom:"0.8rem"}}>
          50 × 101 = 5050
        </div>
        {/* "there are n/2 such pairs, so the total is always Sₙ =
            n(a₁+aₙ)/2" is false the moment n is odd: there is no n/2-th pair
            and the middle term is left standing. The formula is right, that
            argument for it is not, and the KeyIdea further down this same
            slide states the correct version (S added to S reversed gives n
            copies of a₁+aₙ). The card says that too, so the two agree and
            the "always" is earned. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:pal.warm, t:<>Pair the first and last term: they always sum to the same value (a₁+aₙ), and so does every pair you make working inwards. Write the run out twice, forwards under backwards, and you have that value n times over, so <strong>Sₙ = n(a₁+aₙ)/2</strong>.</>},
            {c:pal.sage, t:<>Pairing works because arithmetic terms move by a fixed <em>step</em>. Geometric terms move by a fixed <em>multiplier</em> instead, so pairing off the ends does not help. That family needs its own trick.</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:10,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* What the shift-and-cancel puzzle below is for. */}
    <PlayContract dark={dark} col={pal.sage}
      change={<>how many terms the run has</>}
      watch={<>how many blocks survive the subtraction</>}
      proves={<>only two survive, whatever n is, so the sum has a closed form</>}/>

    {/* Geometric sum: do the shift-and-cancel trick yourself, and the
        formula lands as the payoff. */}
    <GeoShiftPuzzle dark={dark}/>

    {/* Two sum formulas with two unrelated stories, a boy pairing numbers
        and a row of blocks sliding sideways, read as two tricks. They are
        the same trick: add a transformed copy of S to S, chosen so the
        middle collapses and only the ends are left. That is the idea worth
        carrying, and it is also the idea behind telescoping sums in general.
        Neither formula is changed and neither story is dropped: this names
        what they share. */}
    <KeyIdea dark={dark} col={pal.sand} kicker="The trick behind both sums"
      reach={<>Any long sum where consecutive terms are related by a fixed rule. Ask what second copy of the sum would make the middle cancel, and the closed form falls out.</>}>
      Nobody adds a long sum term by term. You pair it with{" "}
      <span style={{color:pal.sandT}}>a transformed copy of itself</span>, chosen so the whole
      middle collapses and only the two ends are left standing.
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:pal.warm, head:"Gauss, arithmetic", op:"S + S reversed",
            body:<>Every column becomes a₁ + aₙ, the same value n times over. Hence <b style={{color:pal.warmT}}>Sₙ = n(a₁+aₙ)/2</b>.</>},
          {c:pal.sage, head:"Shift, geometric", op:"S − rS",
            body:<>Every interior block has a twin one slot over and cancels. Hence <b style={{color:pal.sageT}}>Sₙ = a₁(1−rⁿ)/(1−r)</b>.</>},
        ].map(({c,head,op,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:c}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.32rem",fontWeight:800,
              color:c,margin:"0.15rem 0 0.3rem"}}>{op}</div>
            <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>
        The copy is reversed for a sequence built by adding, and shifted for one built by
        multiplying, because that is what makes the middle match up in each case. The geometric
        one needs <b style={{color:pal.sageT}}>r ≠ 1</b>, since dividing by 1−r is the last step.
      </div>
    </KeyIdea>

    {/* Toggle + slider */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${type==="arith"?pal.warm:pal.sage}33`:`0 8px 24px ${type==="arith"?pal.warm:pal.sage}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${type==="arith"?pal.warm:pal.sage}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
        transition:"border-color 0.3s"}}>

      <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[{k:"arith",label:"1+2+3+…",col:pal.warm},{k:"geom",label:"1+2+4+…",col:pal.sage}].map(({k,label,col})=>(
          <motion.button key={k} onClick={()=>setType(k)}
            whileHover={{scale:1.03}} whileTap={{scale:0.96}}
            style={{flex:1,padding:"0.6rem",borderRadius:9,cursor:"pointer",
              border:`2px solid ${type===k?col:pal.bdr}`,
              background:type===k?dark?`${col}22`:`${col}10`:"transparent",
              fontFamily:"'Fraunces',serif",fontSize:"1.05rem",
              color:type===k?col:pal.ink2,fontWeight:type===k?700:400,
              transition:"background 0.2s, border-color 0.2s, color 0.2s"}}>
            {label}
          </motion.button>
        ))}
      </div>

      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎚️</span>n =</span>
        <div style={{flex:1}}>
          <PiSlider dark={dark} value={n} onChange={setN} min={1} max={type==="arith"?12:8} step={1}
            color={type==="arith"?pal.warm:pal.sage} trackColor={pal.bdr} ariaLabel="n"/>
        </div>
        <motion.span key={n} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:type==="arith"?pal.warmT:pal.sageT,fontWeight:700,minWidth:24,display:"inline-block"}}>{n}</motion.span>
      </div>

      {/* Visual sum */}
      <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
        {terms.map((v,i)=>(
          <div key={i} style={{padding:"0.3rem 0.6rem",borderRadius:7,
            background:type==="arith"?dark?`${pal.warm}22`:`${pal.warm}0e`
              :dark?`${pal.sage}22`:`${pal.sage}0e`,
            border:`1.5px solid ${type==="arith"?pal.warm:pal.sage}66`,
            fontFamily:"'Fraunces',serif",fontSize:"1rem",
            color:type==="arith"?pal.warmT:pal.sageT,fontWeight:700}}>
            {v}
          </div>
        ))}
      </div>

      {/* Big sum display */}
      {/* A hard "1fr 1fr" readout pair is two ~120px columns on a phone,
          inside a card that is itself only ~250px wide. Subtract 1rem of
          padding either side and a 2.3rem monospace figure has 88px to live
          in, while a five-digit geometric sum needs about 125px and runs out
          of its own card. auto-fit with a 150px floor keeps the side-by-side
          comparison on any screen wide enough to hold it and drops to one
          full-width column below that, which is the only width at which
          these numbers are legible. The caption above each figure is 1rem
          for the same reason. */}
      <motion.div key={`${n}-${type}`} initial={{scale:0.95,opacity:0}} animate={{scale:1,opacity:1}}
        style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem"}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:11,
          background:dark?`${type==="arith"?pal.warm:pal.sage}18`:`${type==="arith"?pal.warm:pal.sage}0a`,
          border:`2px solid ${type==="arith"?pal.warm:pal.sage}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:type==="arith"?pal.warmT:pal.sageT,fontWeight:700,marginBottom:"0.2rem"}}>Sum</div>
          <motion.div key={sum} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"2.3rem",
            color:type==="arith"?pal.warmT:pal.sageT,fontWeight:800,lineHeight:1.05}}>{sum}</motion.div>
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:11,
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:pal.sandT,fontWeight:700,marginBottom:"0.2rem"}}>Formula check</div>
          {/* The card beside this one shows the sum at 2.3rem, and this is
              the formula that has to agree with it. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",
            color:pal.ink,lineHeight:1.6}}>
            {type==="arith"?formula_arith:formula_geom}
          </div>
        </div>
      </motion.div>
    </motion.div>

    {/* `trap` is earned rather than decorative: the slide hands over
        Sₙ = n(a₁+aₙ)/2 and this question withholds aₙ, so the formula looks
        usable a step before it is. The bridge stays on the lesson, a sum
        collapsing to its two ends; the coachTip below owns the question. */}
    <NumQ dark={dark} topic="Summing an arithmetic run" accent={pal.warm}
      flavour="trap"
      // One sentence. "with one of the ends missing" is the trap this
      // question is built on, announced before the question is read.
      bridge="You have watched a long sum collapse to its two ends, once by reversing it and once by sliding it along."
      coachTip="n is doing two jobs here: how many terms the sum formula counts, and one more than the steps to the far end."
      q={<>An arithmetic sequence with{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.warmT}}>a₁ = 2</span>{" "}and{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.warmT}}>d = 5</span>.{" "}
        What is the <b style={{color:pal.warmT}}>sum of its first four terms</b>?</>}
      hint={[
        <>The missing end is one closed form away: build a₄ out of a₁ and d before you touch the sum.</>,
        <>Then the pairing formula <strong>Sₙ = n(a₁+aₙ)/2</strong> takes both ends and n = 4.</>,
      ]}
      answer="38"
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Three gaps of 5 from 2 gives the last term, <strong>a₄ = 17</strong>. The run is 2, 7, 12, 17.</>,
          <>Pair the ends: 2 + 17 = 19, and there are four terms, so <strong>S₄ = 4·19/2 = 38</strong>.</>,
          <>Adding the four straight through also gives 38, which is the check. With four hundred terms only one of the two routes is still available.</>,
        ]}/>
      </>}
      takeaway={<>Gauss's formula needs the last term, so find aₙ from the closed form first, then pair the ends.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* The badge prints the geometric sum as a₁(1−rⁿ)/(1−r), matching
            the puzzle payoff and the KeyIdea directly above. The other form,
            a₁(rⁿ−1)/(r−1), is the same formula, but a reader who has just
            derived one and is handed the other as the thing to remember has
            to stop and check that they agree. */}
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Sₙ = n(a₁+aₙ)/2  ·  Sₙ = a₁(1−rⁿ)/(1−r)"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S3: Limits and convergence ────────────────────────────────────────────────
function Seq_S3({next, dark}) {
  const pal = P(dark)
  const [N, setN] = useState(4)
  const [ans, setAns] = useState(null)
  const ok = ans === 1
  // The three-row panel below used to print each row's verdict beside its
  // terms from the moment it appeared, so the slider only ever redrew an
  // answer already on the page: press a control, the picture agrees, nothing
  // is learned. The reader calls it first, which of the three ends up at a
  // single number, and the verdicts and the live gap readouts unlock on that
  // commitment. The terms themselves stay visible throughout, because they
  // are the evidence the call is made from.
  const [called, setCalled] = useState(null) // null | "conv" | "diverg" | "osc"

  // Three sequences: convergent, divergent, oscillating
  const seqs = {
    conv:  Array.from({length:N},(_,i)=>+(1/Math.pow(2,i+1)).toFixed(4)),
    diverg:Array.from({length:N},(_,i)=>i+1),
    osc:   Array.from({length:N},(_,i)=>Math.pow(-1,i)),
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Some settle. Some run off. Some flip back and forth for ever and never decide." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Limits of sequences</SlideEyebrow>
      {/* The slide before this one is about summing a run, this one is about
          where a run ends up, and the join is what the next slide lives on:
          a running total is itself a sequence. Saying it here makes S3 a
          consequence of S2 instead of a fresh start, and makes "an infinite
          sum converges" mean something by the time S4 needs it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        Every running total you just built is itself a term in a new sequence.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        Does it settle, or run forever?
      </div>
    </motion.div>

    {/* Two cards of running prose in fixed halves give each definition a
        ~110px measure on a phone, three or four words a line. auto-fit
        stacks them there and keeps them side by side wherever there is room
        to compare them, which is the only reason they are a pair. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(178px,1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
      <motion.div whileHover={{y:-3,boxShadow:dark?"0 6px 22px rgba(45,90,78,0.4)":"0 6px 18px rgba(45,90,78,0.22)"}}
        style={{borderRadius:12,overflow:"hidden",
        boxShadow:dark?"0 3px 16px rgba(45,90,78,0.3)":"0 3px 12px rgba(45,90,78,0.15)"}}>
        <div style={{background:pal.sage,padding:"0.7rem 0.9rem",textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:"#fff",fontWeight:700}}>
            Converges
          </div>
        </div>
        <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          padding:"0.8rem 0.9rem",border:`1.5px solid ${pal.sage}`,borderTop:"none",
          textAlign:"center"}}>
          {/* These two cards define the two words the rest of the module
              runs on. The definition sits at the prose floor and the
              notation is the object it names, rather than 1.05rem and 1rem,
              smaller than the coloured word in the card's own header. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.7,marginBottom:"0.5rem"}}>
            Terms get arbitrarily close to L, and stay there.
            However small a margin you set, eventually all terms fall inside it.
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
            color:pal.sageT,fontWeight:800,letterSpacing:"-0.01em"}}>
            lim aₙ = L as n→∞
          </div>
        </div>
      </motion.div>
      <motion.div whileHover={{y:-3,boxShadow:dark?"0 6px 22px rgba(163,45,45,0.4)":"0 6px 18px rgba(163,45,45,0.22)"}}
        style={{borderRadius:12,overflow:"hidden",
        boxShadow:dark?"0 3px 16px rgba(163,45,45,0.3)":"0 3px 12px rgba(163,45,45,0.15)"}}>
        <div style={{background:"#A32D2D",padding:"0.7rem 0.9rem",textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:"#fff",fontWeight:700}}>
            Diverges
          </div>
        </div>
        <div style={{background:dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.06)",
          padding:"0.8rem 0.9rem",border:"1.5px solid #A32D2D",borderTop:"none",
          textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.7,marginBottom:"0.5rem"}}>
            Either escapes to infinity, or flips between values forever.
            No single number it's heading toward.
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            color:"#A32D2D",fontWeight:800,letterSpacing:"-0.01em"}}>
            no limit exists
          </div>
        </div>
      </motion.div>
    </motion.div>

    {/* "Converges" asserted by two coloured cards and demonstrated by a
        shrinking readout is persuasive, and is not an argument. Convergence
        is a statement about an inequality being satisfiable, and once the
        gap |aₙ − L| is written down explicitly you can SOLVE for the n that
        beats any margin. That turns the claim from something to believe into
        something you can produce on demand, which is what makes the subject
        rigorous rather than suggestive. The worked case below is the exact
        sequence the question at the bottom of this slide asks about. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="What convergence really claims"
      reach={<>Whenever "it gets closer and closer" is not good enough: proving a limit, or showing that a plausible-looking one is wrong. The gap is the only thing you ever have to examine.</>}>
      Not "the terms get small". The real claim is about a{" "}
      <span style={{color:pal.sageT}}>gap you can beat on demand</span>.
      <div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,marginTop:"0.6rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.5}}>
          name any margin ε &gt; 0 &nbsp;→&nbsp; <span style={{color:pal.sageT}}>|aₙ − L| &lt; ε</span> from some n onward
        </div>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem",marginBottom:"0.8rem"}}>
        And for a sequence with a closed form you do not have to take that on trust: rewrite the
        term so the gap is visible, then solve the inequality for n.
      </div>
      {[
        {n:"1", c:pal.warm, t:<>Take <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>aₙ = (2n+1)/n</b>. Split the fraction: it is <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>2 + 1/n</b>.</>},
        {n:"2", c:pal.sand, t:<>So the gap to 2 is not approximately anything. It is exactly <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>|aₙ − 2| = 1/n</b>.</>},
        {n:"3", c:pal.sage, t:<>Want the gap under 0.001? Solve 1/n &lt; 0.001, so take <b style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>n &gt; 1000</b>. Under any ε at all? Take <b style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>n &gt; 1/ε</b>.</>},
      ].map(({n,c,t},i)=>(
        <div key={n} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
          marginTop:i?"0.5rem":0}}>
          <div style={{width:26,height:26,borderRadius:"50%",background:c,color:"#fff",
            flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800}}>{n}</div>
          <div style={{fontSize:"1.17rem",color:pal.ink,lineHeight:1.65,fontWeight:400}}>{t}</div>
        </div>
      ))}
      {/* "the gap to any candidate L never gets below 1" is false, and
          falsest at the one L a reader would try: take L = 1 and every odd
          term has gap 0. What is true is that whichever L you name, one of
          the two values stays a full 1 away and recurs for ever, which is
          what kills the limit. Same length, and an argument rather than a
          slogan that happens to sound like one. */}
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.8rem"}}>
        There is no margin left that you could name and I could not answer, so the limit is 2,
        and it is <b style={{color:pal.sageT}}>proved</b> rather than observed. A divergent
        sequence fails exactly here: name any candidate L for 1, −1, 1, −1 and one of those two
        values is at least <b style={{color:pal.sandT}}>1</b> away from it, and that value keeps
        coming back for ever.
      </div>
    </KeyIdea>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${pal.sage}33`:`0 8px 24px ${pal.sage}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.sage}44`,borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)"}}>
      {/* The three rows are a comparison, and this says what the comparison
          settles. */}
      <PlayContract dark={dark} col={pal.sage}
        change={<>your call first, then how many terms all three run to</>}
        watch={<>the three live readouts, once your call is in</>}
        proves={<>only one of the three gaps can be driven under any margin</>}/>
      {/* The commitment this panel takes. A verdict printed beside its own
          row from the start means the slider redraws a conclusion the reader
          has already been handed, and there is nothing left to find out. The
          call is made from the terms alone; the verdicts and the live gaps
          unlock behind it. */}
      {!called ? (
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{borderRadius:13,padding:"0.9rem 1rem",marginBottom:"0.9rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.45rem"}}>
            Call it first
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",color:pal.ink,
            lineHeight:1.55,marginBottom:"0.8rem"}}>
            One of these three ends up at a single number. <b style={{color:pal.sageT}}>Say which, before you look.</b>
          </div>
          <div style={{display:"grid",gap:"0.5rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))"}}>
            {[
              {key:"conv",  label:"1/2, 1/4, 1/8, …", col:pal.sage},
              {key:"diverg",label:"1, 2, 3, 4, …",    col:"#A32D2D"},
              {key:"osc",   label:"1, −1, 1, −1, …",  col:pal.sand},
            ].map(({key,label,col})=>(
              <motion.button key={key} whileHover={{y:-3,scale:1.03,boxShadow:`0 8px 20px ${col}44`}}
                whileTap={{scale:0.96}}
                onClick={()=>{ playSound(key==="conv"?"discover":"wrong"); setCalled(key) }}
                style={{padding:"0.75rem 0.8rem",borderRadius:12,cursor:"pointer",
                  border:`2px solid ${col}`,background:dark?`${col}1a`:`${col}0d`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,color:col}}>
                {label}
              </motion.button>
            ))}
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
          style={{borderRadius:13,padding:"0.85rem 1rem",marginBottom:"0.9rem",
            borderLeft:`5px solid ${called==="conv"?pal.sage:"#A32D2D"}`,
            background:called==="conv"?(dark?`${pal.sage}16`:`${pal.sage}0b`)
              :(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.07)"),
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          {called==="conv"
            ? <>Right, and for a sharp reason: it is the only one of the three whose distance from a fixed number can be made <b style={{color:pal.sageT}}>as small as you like</b>. Push the terms up and watch the other two refuse.</>
            : <>Not that one. Push the terms up and compare the three readouts: only one of them is being squeezed towards <b style={{color:pal.sageT}}>nothing</b>, and being squeezed towards nothing is what having a destination looks like from close up.</>}
        </motion.div>
      )}
      <ActionPill dark={dark} col={pal.sage} icon="→" axis="x">Add more terms</ActionPill>
      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎚️</span>terms =</span>
        <div style={{flex:1}}>
          <PiSlider dark={dark} value={N} onChange={setN} min={3} max={12} step={1}
            color={pal.sage} trackColor={pal.bdr} ariaLabel="terms"/>
        </div>
        <motion.span key={N} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.sageT,fontWeight:700,minWidth:24,display:"inline-block"}}>{N}</motion.span>
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
        {/* A static verdict chip ("converges → 0") next to a list of numbers
            is a label rather than something happening. Every row carries ONE
            live quantity that the terms slider above drives, and each
            quantity is the thing its own verdict is about: the gap to the
            limit for the convergent one, the newest term for the runaway
            one, the unchanging distance between the two values for the
            flipper. Add terms and the three numbers move in three different
            ways. */}
        {[
          {key:"conv",  label:"1/2, 1/4, 1/8, …",col:pal.sage,  verdict:"converges → 0",   arrow:"↘ 0",
           statLab:"|aₙ − 0|", stat:seqs.conv[N-1].toFixed(5), sub:"and still falling"},
          {key:"diverg",label:"1, 2, 3, 4, …",   col:"#A32D2D", verdict:"diverges → ∞",    arrow:"↗ ∞",
           statLab:"newest term", stat:String(seqs.diverg[N-1]), sub:"nothing above it, ever"},
          {key:"osc",   label:"1, −1, 1, −1, …", col:pal.sand,  verdict:"diverges (oscill.)",arrow:"↕",
           statLab:"gap between the two values", stat:"2", sub:"never narrows"},
        ].map(({key,label,col,verdict,arrow,statLab,stat,sub})=>(
          <div key={key} style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${col}44`}}>
            <div style={{background:dark?`${col}18`:`${col}0a`,
              padding:"0.55rem 0.9rem",display:"flex",justifyContent:"space-between",alignItems:"center",
              gap:"0.5rem",flexWrap:"wrap"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:col,fontWeight:700}}>{label}</span>
              {called&&(
                <motion.span initial={{opacity:0,x:6}} animate={{opacity:1,x:0}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    color:col,fontWeight:700}}>{verdict}</motion.span>
              )}
            </div>
            <div style={{padding:"0.5rem 0.9rem",display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
              {seqs[key].map((v,i)=>(
                <span key={i} style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",
                  color:pal.ink,padding:"0.2rem 0.5rem",borderRadius:6,
                  background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
                  {v}
                </span>
              ))}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
                color:col,fontWeight:700,alignSelf:"center"}}>{called?arrow:"…"}</span>
            </div>
            {called&&(
              <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                style={{padding:"0 0.9rem 0.6rem",display:"flex",alignItems:"baseline",
                justifyContent:"space-between",gap:"0.6rem",flexWrap:"wrap"}}>
                {/* The label is what says WHICH quantity the big number is,
                    so it cannot be caption-sized. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>{statLab}</span>
                <span style={{display:"flex",alignItems:"baseline",gap:"0.5rem"}}>
                  <motion.span key={stat} initial={{scale:1.25}} animate={{scale:1}}
                    transition={{type:"spring",stiffness:420,damping:17}}
                    style={{display:"inline-block",fontFamily:"'DM Mono',monospace",
                      fontSize:"1.6rem",fontWeight:800,color:col}}>{stat}</motion.span>
                  <span style={{fontSize:"1.08rem",color:pal.ink2}}>{sub}</span>
                </span>
              </motion.div>
            )}
          </div>
        ))}
      </div>
    </motion.div>

    {/* `listen` because the ε argument in the key idea above walked this
        exact sequence, gap and all; the question simply takes the conclusion
        back off the screen. */}
    <MCQ dark={dark} topic="Reading off the limit" accent={pal.sage}
      flavour="listen"
      // One sentence carries both halves of this.
      bridge="The gap-beating argument above walked this exact sequence, with its answer now taken back off the screen."
      coachTip="Top and bottom both run off to infinity, and the ratio of two growing things is under no obligation to do either."
      // The object leads. "Split it, do not stare at it" is the move, and
      // the move is the hint's job: the hint's first beat says exactly that.
      // A prompt that opens with a stage direction the reader has not asked
      // for leaves the hint nothing worth opening for.
      q={<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>aₙ = (2n+1)/n</span>{" "}
        <b style={{color:pal.sageT}}>settles on what value</b> as n → ∞?</>}
      hint={[
        <>Divide each piece of the numerator by n on its own and see what two terms you are left with.</>,
        <>One of those two still carries an n and one does not. Only one of them can still be moving as n grows, so ask what the other one is doing there.</>,
      ]}
      options={["2","1","∞","0"]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"2", does:"Never moves", note:"no n in it, so it is the limit itself" },
          { term:"1/n", does:"Shrinks to nothing", note:"this piece is the gap, and only this piece", color:pal.warmT },
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Why this is a proof">
          Name any margin ε you like. Every n past <strong>1/ε</strong> already sits inside it, and
          that is a guarantee rather than an impression of one.
        </ExNote>
      </>}
      takeaway={<>Rewrite a sequence as "limit plus gap" whenever you can. The limit is then read off, and the gap is what you drive under a margin.</>}
      onAnswer={v=>{if(v){setAns(1);}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="lim aₙ = L : what the sequence approaches, not arrives"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Harmonic series divergence, by building the "≥ ½" buckets ─────────────────
// No proof text upfront: tap terms into a bucket, watch the bucket's bar
// clear the ½ line every single time, and only then hear the conclusion
// this earns.
function HarmonicBucketPuzzle({dark}) {
  const pal = P(dark)
  // Buckets double in size: {1/2}, {1/3,1/4}, {1/5..1/8}, {1/9..1/16}
  const BUCKETS = [[2],[3,4],[5,6,7,8],[9,10,11,12,13,14,15,16]]
  const [bIdx, setBIdx] = useState(0)      // which bucket is currently being filled
  const [tapped, setTapped] = useState(0)  // how many terms tapped into it so far
  const [closed, setClosed] = useState([]) // [{total, terms}]
  const lastBucketMsg = useRef(-1)
  const done = bIdx >= BUCKETS.length
  const bucket = !done ? BUCKETS[bIdx] : null
  const currentPartialTotal = bucket ? bucket.slice(0,tapped).reduce((a,t)=>a+1/t,0) : 0
  const grandTotal = 1 + closed.reduce((a,c)=>a+c.total,0) + currentPartialTotal // the leading "1" is pre-banked

  function tapTerm(){
    if (done) return
    playSound("discover")
    const nextCount = tapped+1
    if (nextCount>=bucket.length){
      const total = bucket.reduce((a,t)=>a+1/t,0)
      const willBeDone = bIdx+1>=BUCKETS.length
      setClosed(cs=>[...cs, {total, terms:bucket}])
      setTapped(0)
      setBIdx(i=>i+1)
      coachSay(willBeDone?"celebrate":"correct", randomVariant([
        `${bucket.length} terms, and it still landed at ${total.toFixed(2)}: at least a half, again.`,
        `That group of ${bucket.length} adds to ${total.toFixed(2)}. Still clears the ½ line.`,
        `Bucket closed at ${total.toFixed(2)}, like every one before it.`,
      ], lastBucketMsg))
    } else {
      setTapped(nextCount)
    }
  }
  function reset(){ setBIdx(0); setTapped(0); setClosed([]) }

  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(163,45,45,0.25)":"0 4px 20px rgba(163,45,45,0.1)"}}>
      <div style={{background:"#A32D2D",padding:"0.7rem 1.1rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
          color:"#fff",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          Why the harmonic series diverges
        </span>
      </div>
      <div style={{background:dark?"#170e0e":"#fdf6f5",padding:"1rem 1.1rem",
        border:"1.5px solid #A32D2D",borderTop:"none"}}>

        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.8rem",minHeight:"2.6em"}}>
          {done
            ? "Every bucket cleared ½, and they keep doubling for ever. Sixteen terms next, then thirty-two."
            : bIdx===0
              ? <>1 is already banked. The next bucket holds one term, <strong>½</strong>, and each bucket after it doubles in size.</>
              : <>Bucket {bIdx+1}: <strong>{bucket.length}</strong> term{bucket.length>1?"s":""} this time.</>}
        </div>
        {!done && <ActionPill dark={dark} col="#A32D2D" icon="+" axis="y">Fill the bucket</ActionPill>}

        {/* closed buckets plus the current one, each with a live bar
            against the ½ line */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
          {closed.map((c,ci)=>(
            <motion.div key={ci} initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
              style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.ink2,minWidth:108,flexShrink:0}}>
                {c.terms.length===1?`1/${c.terms[0]}`:`1/${c.terms[0]}…1/${c.terms[c.terms.length-1]}`}
              </span>
              <div style={{flex:1,height:14,borderRadius:7,position:"relative",overflow:"hidden",
                background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
                <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,background:pal.ink2,opacity:0.5}}/>
                <motion.div initial={{width:0}} animate={{width:`${Math.min(100,c.total*100)}%`}}
                  transition={{duration:0.5}}
                  style={{height:"100%",background:"#A32D2D",borderRadius:7}}/>
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:"#A32D2D",fontWeight:800,minWidth:50,textAlign:"right",flexShrink:0}}>
                {c.total.toFixed(2)}
              </span>
            </motion.div>
          ))}
          {!done && (
            <div style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.ink2,minWidth:108,flexShrink:0}}>
                bucket {bIdx+1} ({tapped}/{bucket.length})
              </span>
              <div style={{flex:1,height:14,borderRadius:7,position:"relative",overflow:"hidden",
                background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
                <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,background:pal.ink2,opacity:0.5}}/>
                <motion.div animate={{width:`${Math.min(100,currentPartialTotal*100)}%`}}
                  transition={{duration:0.3}}
                  style={{height:"100%",background:pal.sand,borderRadius:7}}/>
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.sandT,fontWeight:800,minWidth:50,textAlign:"right",flexShrink:0}}>
                {currentPartialTotal.toFixed(2)}
              </span>
            </div>
          )}
        </div>

        {/* term chips for the bucket in progress */}
        {!done && (
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
            {bucket.map((t,i)=>(
              <div key={t} style={{padding:"0.4rem 0.7rem",borderRadius:8,
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
                background:i<tapped?(dark?"rgba(163,45,45,0.25)":"rgba(163,45,45,0.12)"):(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
                border:`1.5px solid ${i<tapped?"#A32D2D":pal.bdr}`,
                color:i<tapped?"#A32D2D":pal.ink2,
                opacity:i<tapped?1:0.55}}>
                1/{t}
              </div>
            ))}
          </div>
        )}

        {!done ? (
          <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.97}}
            onClick={tapTerm}
            style={{padding:"0.6rem 1.2rem",borderRadius:9,border:"none",cursor:"pointer",
              // The control this proof is built on is sized for the job it
              // does, not left as the smallest type on the slide.
              background:"#A32D2D",color:"#fff",fontWeight:700,fontSize:"1.05rem"}}>
            + add next term
          </motion.button>
        ) : (
          <motion.div initial={{opacity:0}} animate={{opacity:1}}
            style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
              Every bucket landed <strong style={{color:"#A32D2D"}}>at or above ½</strong>, however many terms it took.
              The buckets never stop doubling, so there is no ceiling on how many "at-least-½" chunks stack up.
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:"#A32D2D",fontWeight:800,
              lineHeight:1.4,letterSpacing:"-0.01em"}}>
              Infinitely many halves, added forever. The harmonic series diverges.
            </div>
            <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={reset}
              style={{alignSelf:"flex-start",padding:"0.5rem 1rem",borderRadius:9,cursor:"pointer",
                background:"none",border:`1.5px solid ${pal.bdr}`,color:pal.ink2,
                fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700}}>
              ↺ build it again
            </motion.button>
          </motion.div>
        )}

        <div style={{marginTop:"0.9rem",display:"flex",alignItems:"baseline",justifyContent:"flex-end",gap:"0.55rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2}}>running total so far</span>
          <motion.span key={grandTotal.toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
              fontWeight:800,color:"#A32D2D"}}>{grandTotal.toFixed(3)}</motion.span>
        </div>
      </div>
    </motion.div>
  )
}

// ── S4: Infinite series, converging or diverging ──────────────────────────────
function Seq_S4({next, dark}) {
  const pal = P(dark)
  const [p, setP] = useState(2)
  const [terms, setTerms] = useState(8)
  const [ans, setAns] = useState(null)
  const ok = ans

  // p-series sum approximation
  const partialSum = Array.from({length:terms},(_,i)=>1/Math.pow(i+1,p))
    .reduce((a,b)=>a+b,0)

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Terms shrinking to zero buys you nothing. The harmonic series is where I found that out the hard way." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Infinite series</SlideEyebrow>
      {/* This slide and the next three decide whether series converge, so
          what that means has to be said. It is not a new idea: the previous
          slide established that the running totals are a sequence, so an
          infinite sum converging IS that sequence settling. One line, in the
          place the reader looks first, and it sets up the same surprise a
          plain hook would rather than landing flat as a definition. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        So an infinite sum is a running total with no last term. Which ought to mean it never lands anywhere:
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        An infinite sum with a finite answer.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(45,90,78,0.3)":"0 4px 20px rgba(45,90,78,0.12)"}}>
      <div style={{background:pal.sage,padding:"0.8rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>
          1 + ½ + ¼ + ⅛ + …
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:"#fff",fontWeight:700}}>
          = 2
        </div>
      </div>
      <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        padding:"0.9rem 1.1rem",border:`1.5px solid ${pal.sage}`,borderTop:"none",
        fontSize:"1.08rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>
          Infinitely many terms, a finite answer, exactly. The terms only have to shrink fast enough.
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
          fontWeight:800,letterSpacing:"-0.02em",lineHeight:1.3,marginBottom:"0.7rem",color:pal.ink}}>
          ∑ 1/nᵖ converges <span style={{color:pal.sageT}}>⟺ p &gt; 1</span>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:"#A32D2D", t:<>The harmonic series ∑ 1/n (p=1) diverges. Slowly, relentlessly, for ever.</>},
            {c:pal.sand,  t:<>Its terms really do go to zero. Shrinking is necessary but not sufficient.</>},
            {c:pal.sage,  t:<>They must shrink <em>fast enough</em>, and p &gt; 1 is exactly the threshold.</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.55rem 0.85rem",borderRadius:10,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* What the bucket taps are for. */}
    <PlayContract dark={dark} col="#A32D2D"
      change={<>which bucket you are filling</>}
      watch={<>each bucket's bar against the ½ line</>}
      proves={<>every bucket clears ½, and buckets never run out</>}/>

    {/* Build the "always ≥ ½" buckets yourself, one tap at a time */}
    <HarmonicBucketPuzzle dark={dark}/>

    {/* A threshold p > 1 stated as a fact with a slider to confirm it is
        assert-and-illustrate. The buckets the reader has just built by hand
        do far more than show that the harmonic series diverges: the SAME
        doubling buckets explain why the threshold sits at 1 and not anywhere
        else, because bucket k holds 2^k terms each no larger than 1/(2^k)^p,
        so the bucket totals are themselves a geometric run with ratio
        2^(1−p). Below 1 that ratio is at least 1 and the buckets never die;
        above 1 it is under 1 and the whole thing is dominated by a geometric
        series. One picture, both verdicts, and the threshold stops being
        arbitrary. */}
    {/* Both bounds are given, so the bucket totals are squeezed rather than
        merely capped. An upper bound alone ("none bigger than 1/(2ᵏ)ᵖ") can
        only ever prove convergence, and the p ≤ 1 card underneath needs the
        LOWER bound for its claim that the buckets never shrink. Both cards
        below follow from what is written above them. */}
    <KeyIdea dark={dark} col={pal.sand} kicker="Why the threshold sits exactly at 1"
      reach={<>Any series whose terms are a power of n. Read p off the exponent and you have the verdict, with no test to run.</>}>
      Reuse your own buckets. Bucket k holds{" "}
      <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>2ᵏ</span> terms, none bigger
      than <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>1/(2ᵏ)ᵖ</span> and none
      smaller than <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>1/(2ᵏ⁺¹)ᵖ</span>,
      so the bucket totals are <span style={{color:pal.sandT}}>trapped between two geometric runs</span>,
      both with ratio <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>2¹⁻ᵖ</span>.
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(196px,1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:"#A32D2D", head:"p ≤ 1", ratio:"2¹⁻ᵖ ≥ 1",
            body:<>The buckets never shrink, so stacking them forever has no ceiling. Diverges.</>},
          {c:pal.sage, head:"p > 1", ratio:"2¹⁻ᵖ < 1",
            body:<>The buckets shrink geometrically, and a geometric run with ratio under 1 has a finite total. Converges.</>},
        ].map(({c,head,ratio,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:c}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.36rem",fontWeight:800,
              color:c,margin:"0.15rem 0 0.3rem"}}>{ratio}</div>
            <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>
        p = 1 is precisely where 2¹⁻ᵖ turns into 1 and the buckets stop shrinking, which is the
        ½ you watched land four times in a row. Everything hangs on the geometric series you
        already know, which is why it keeps turning up as the benchmark.
      </div>
    </KeyIdea>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${p>1?pal.sage:"#A32D2D"}33`:`0 8px 24px ${p>1?pal.sage:"#A32D2D"}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${p>1?pal.sage:"#A32D2D"}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
        transition:"border-color 0.4s, box-shadow 0.4s"}}>
      {/* The point of crossing p = 1. */}
      <PlayContract dark={dark} col={p>1?pal.sage:"#A32D2D"}
        change={<>the exponent p, and how many terms you add</>}
        watch={<>the partial sum as you add more and more terms</>}
        proves={<>past p = 1 the sum stalls at a value; below it, it never stops climbing</>}/>
      <ActionPill dark={dark} col={p>1?pal.sage:"#A32D2D"} icon="↔" axis="x">Slide p across 1</ActionPill>
      {/* These two slider labels are full readouts, not captions: at
          1.02rem monospace "🎚️ terms = 50" is about 127px and a hard
          half-column on a phone is 119px, so the number being dragged runs
          out of its own cell (the x readout on S8, which also carries its
          "(|x|≥1 ✗)" verdict, runs about 210px into the same 119px).
          auto-fit puts one slider per row there and keeps the pair side by
          side on any screen that can hold both. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
            color:pal.sandT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">📐</span>p = {p.toFixed(1)}
          </div>
          <PiSlider dark={dark} value={p} onChange={setP} min={0.5} max={3} step={0.1}
            color={p>1?pal.sage:"#A32D2D"} trackColor={pal.bdr} ariaLabel="p"/>
        </div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">🎚️</span>terms = {terms}
          </div>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={4} max={50} step={1}
            color={pal.warm} trackColor={pal.bdr} ariaLabel="terms"/>
        </div>
      </div>

      {/* Individual term sizes, which make "shrink fast enough" a visible
          fact rather than a phrase. Same bar language as the harmonic-bucket
          puzzle above, so the two playgrounds read as one visual system. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.ink2,
        fontWeight:700,marginBottom:"0.35rem",letterSpacing:"0.04em"}}>
        term sizes: 1/n^{p.toFixed(1)}, n = 1…8
      </div>
      <TermBars dark={dark} values={Array.from({length:8},(_,i)=>1/Math.pow(i+1,p))}
        color={p>1?pal.sage:"#A32D2D"} cap={1}/>

      {/* Verdict */}
      <motion.div key={p>1?"conv":"div"} initial={{scale:0.95}} animate={{scale:1}}
        style={{padding:"0.8rem 1rem",borderRadius:11,marginBottom:"0.8rem",
          background:p>1?dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)"
            :dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)",
          border:`2px solid ${p>1?pal.sage:"#A32D2D"}`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          {/* This is the live verdict the whole p slider exists to flip, so
              it outranks the partial sum printed underneath it. Set smaller,
              the number the reader was not asked to watch outranked the word
              they were. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:p>1?pal.sageT:"#A32D2D",fontWeight:800,marginBottom:"0.25rem",
            letterSpacing:"-0.015em"}}>
            ∑ 1/n^{p.toFixed(1)} {p>1?"converges":"diverges"}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.ink2}}>
            partial sum ({terms} terms) ≈{" "}
            <motion.span key={partialSum.toFixed(4)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontSize:"1.35rem",fontWeight:800,
                color:p>1?pal.sageT:"#A32D2D"}}>{partialSum.toFixed(4)}</motion.span>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
          color:p>1?pal.sageT:"#A32D2D",fontWeight:700}}>
          {p>1?"✓":"↗∞"}
        </div>
      </motion.div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
        color:p>1?pal.sageT:"#A32D2D",lineHeight:1.6,textAlign:"center"}}>
        {p===1?"p = 1: the harmonic series. Each partial sum grows without bound."
         :p<1?"p < 1: the terms shrink too slowly, so the sum diverges."
         :`p = ${p.toFixed(1)} > 1: the terms shrink fast enough, so the sum converges.`}
      </div>
    </motion.div>

    {/* `quick` because after the buckets there is genuinely one glance of
        work left, and the flavour should say so rather than dress a
        one-liner up as an ordeal. */}
    <MCQ dark={dark} topic="Reading p off the exponent" accent={pal.sage}
      flavour="quick"
      // One sentence. A second one handing over the move would be the
      // hint's first beat said twice.
      bridge="The buckets you filled by hand settled where the threshold sits, and why it sits at one rather than anywhere else."
      coachTip="The harmonic series is the p-series whose terms shrink to nothing while the sum does not. Terms going to zero proves nothing on its own."
      q={<>One comparison decides it.{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>∑ 1/n³</span>{" "}
        <b style={{color:pal.sageT}}>converges or not</b>, and on what grounds?</>}
      hint={[
        <>A p-series is <strong>∑ 1/nᵖ</strong>, and the exponent alone decides it. Nothing above the question needs recomputing.</>,
        <>The harmonic series is the borderline case, the one that sits exactly on the fence. Ask which side of it this one falls on.</>,
      ]}
      options={["Yes, p=3>1","No, it is the harmonic series","Cannot determine without ratio test","Only if we sum finitely many terms"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sage} formula="2¹⁻ᵖ = 2¹⁻³ = 1/4"
          caption={<>What each bucket of terms totals compared with the one before it.</>}/>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Read p straight off the exponent: <strong>p = 3</strong>, and 3 is past the threshold of 1.</>,
          <>A ratio of 1/4 is a geometric run well under 1, so the bucket totals add to something finite and the series <strong>converges</strong>. The harmonic series is the p = 1 case, the one where this ratio hits 1 and the totals stop shrinking.</>,
        ]}/>
      </>}
      takeaway={<>For 1/nᵖ the exponent alone settles it. Everything else in this slide is the reason the threshold sits at 1.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. The strip
        that sat here also claimed that "the extra 1/n² of decay is exactly
        enough", which makes p = 3 sound like the borderline case when this
        slide has just argued that the borderline is p = 1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="∑ 1/nᵖ converges ⟺ p > 1"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S5: Taylor series ─────────────────────────────────────────────────────────
function Seq_S5({next, dark}) {
  const pal = P(dark)
  const [terms, setTerms] = useState(1)
  const [x, setX] = useState(1)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Taylor series for e^x: sum x^n/n!
  function factorial(n){let f=1;for(let i=2;i<=n;i++)f*=i;return f}
  const partials = Array.from({length:terms},(_,k)=>Math.pow(x,k)/factorial(k))
  const partial = partials.reduce((a,b)=>a+b,0)
  const exact = Math.exp(x)

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Your calculator has never once computed eˣ. It adds polynomial terms until the error drops off the display." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Taylor series</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        Your calculator doesn't know eˣ. It knows sequences.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        Every smooth function is an infinite polynomial.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(168,137,62,0.25)":"0 4px 20px rgba(168,137,62,0.12)"}}>
      <div style={{background:dark?"#1a1208":"#fff8ee",padding:"0.8rem 1.2rem",
        borderBottom:`2px solid ${pal.sand}33`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
          color:pal.sandT,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",
          marginBottom:"0.4rem"}}>
          Taylor series for eˣ
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.15rem",letterSpacing:"-0.02em",
          color:pal.ink,fontWeight:800,lineHeight:1.35}}>
          eˣ = <span style={{color:pal.warmT}}>1</span>{" "}+{" "}
          <span style={{color:pal.sageT}}>x</span>{" "}+{" "}
          <span style={{color:pal.sandT}}>x²/2!</span>{" "}+{" "}
          <span style={{color:"#7b5ea7"}}>x³/3!</span>{" "}+ …
        </div>
      </div>
      <div style={{background:dark?"rgba(168,137,62,0.08)":"rgba(168,137,62,0.05)",
        padding:"0.8rem 1.1rem",border:`1.5px solid ${pal.sand}`,borderTop:"none",
        fontSize:"1.08rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>
          Every term cleans up the mess the one before it left.
        </div>
        {/* The errors at one, two and three terms are 1.718, 0.718 and
            0.218, so "within 1.7 / within 0.7 / within 0.2" is false every
            time, by a hair each, which is the worst kind of wrong on a slide
            about knowing your error exactly. The real numbers are stated
            instead, and they say something the rounded ones could not. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:pal.warm, t:<>At x = 1 the true value is 2.718. The lone 1 is <strong>1.718</strong> short of it; add x and the shortfall is <strong>0.718</strong>; add x²/2! and it is <strong>0.218</strong>. Every term removes more than half of whatever the one before it left.</>},
            {c:pal.sand, t:<><strong>This is literally how calculators work.</strong> Type eˣ, sin(x) or cos(x) and the chip runs a truncated Taylor series, with just enough terms that the error falls below the display precision.</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:10,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* The eˣ series printed as a given never says where 1/n! comes from,
        nor how you would build the series for any other function, which is
        the formula the whole topic is named after. The coefficient rule is
        short, it is the reason the factorials appear at all, and without it
        Taylor series look like a fact about eˣ instead of a general
        machine. */}
    <KeyIdea dark={dark} col={pal.sand} kicker="Where the coefficients come from"
      reach={<>Whenever a function is hard and a polynomial would do: solving equations numerically, estimating a physical model near an operating point, or writing the code inside a calculator.</>}>
      Build the polynomial that agrees with f at 0 in{" "}
      <span style={{color:pal.sandT}}>value, slope, curvature, and every derivative after that</span>.
      That single demand fixes every coefficient at once.
      <div style={{textAlign:"center",padding:"0.95rem 0.7rem",borderRadius:12,marginTop:"0.65rem",
        background:dark?`${pal.sand}16`:`${pal.sand}0b`,border:`1.5px solid ${pal.sand}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.45}}>
          f(x) = ∑ <span style={{color:pal.sandT}}>f⁽ⁿ⁾(0)/n!</span> · xⁿ
        </div>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem"}}>
        The <b style={{color:pal.warmT}}>n!</b> is not decoration. Differentiating xⁿ n times leaves
        exactly n! behind, so dividing by it is what cancels that and leaves the derivative you
        actually wanted to match.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.6rem"}}>
        For <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>eˣ</b> every derivative is
        eˣ again, so every f⁽ⁿ⁾(0) equals 1 and the coefficients collapse to{" "}
        <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>1/n!</b>. That is the series
        above, and it is why the terms die so fast: the factorial outruns xⁿ for every x.
      </div>
    </KeyIdea>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${pal.warm}33`:`0 8px 24px ${pal.warm}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.warm}44`,borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)"}}>
      {/* What the two sliders settle. */}
      <PlayContract dark={dark} col={pal.warm}
        change={<>how many terms you keep, and where you evaluate</>}
        watch={<>the error readout under the two values</>}
        proves={<>each extra term kills the error faster than the one before it</>}/>
      <ActionPill dark={dark} col={pal.warm} icon="+" axis="y">Add terms</ActionPill>
      {/* These two slider labels are full readouts, not captions: at
          1.02rem monospace "🎚️ terms = 50" is about 127px and a hard
          half-column on a phone is 119px, so the number being dragged runs
          out of its own cell (the x readout on S8, which also carries its
          "(|x|≥1 ✗)" verdict, runs about 210px into the same 119px).
          auto-fit puts one slider per row there and keeps the pair side by
          side on any screen that can hold both. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">🎚️</span>terms = {terms}
          </div>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={1} max={8} step={1}
            color={pal.warm} trackColor={pal.bdr} ariaLabel="terms"/>
        </div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">📍</span>x = {x.toFixed(1)}
          </div>
          <PiSlider dark={dark} value={x} onChange={setX} min={0} max={2} step={0.1}
            color={pal.sage} trackColor={pal.bdr} ariaLabel="x"/>
        </div>
      </div>

      {/* Term breakdown */}
      <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
        {/* The first two chips carry the terms as the series above prints
            them, 1, x and x²/2!, so the chips and the hero equation say the
            same thing. "x^0/1" and "x^1/1" put a denominator that is not in
            the series beside a power nobody writes. */}
        {partials.map((v,k)=>(
          <div key={k} style={{padding:"0.35rem 0.7rem",borderRadius:8,
            background:dark?`${pal.warm}18`:`${pal.warm}0a`,
            border:`1.5px solid ${pal.warm}55`,textAlign:"center"}}>
            {/* The chip's top line is the TERM, matching the hero series
                above it, so it is not a caption on the value. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.ink2,marginBottom:"0.1rem"}}>
              {k===0?"1":k===1?"x":`x^${k}/${k}!`}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              color:pal.warmT,fontWeight:800}}>{v.toFixed(3)}</div>
          </div>
        ))}
      </div>

      {/* Comparison */}
      {/* These two labels say which number is which, so they are the last
          text a reader can do without: at 0.75rem they were the smallest
          body text in the module, and they are 1rem now. The fixed halves
          become auto-fit because a six-character 1.8rem figure like 7.3891
          wants about 104px and had 88px, so on a phone the value the whole
          slider exists to move ran outside its own card. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem"}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:11,
          background:dark?`${pal.warm}18`:`${pal.warm}0a`,
          border:`2px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem"}}>Taylor ({terms} terms)</div>
          <motion.div key={partial.toFixed(4)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",
            color:pal.warmT,fontWeight:800}}>{partial.toFixed(4)}</motion.div>
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:11,
          background:dark?`${pal.sage}18`:`${pal.sage}0a`,
          border:`2px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem"}}>Exact e^{x.toFixed(1)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",
            color:pal.sageT,fontWeight:800}}>{exact.toFixed(4)}</div>
        </div>
      </div>
      {/* The whole point of the slider is that the error collapses, so the
          error is the hero readout, live: adding a term is felt as the gap
          visibly dying rather than as two numbers quietly agreeing. */}
      <div style={{textAlign:"center",marginTop:"0.8rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,
          fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase"}}>error</div>
        <motion.div key={Math.abs(exact-partial).toFixed(5)} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"2.4rem",fontWeight:800,
            color:Math.abs(exact-partial)<0.01?pal.sageT:pal.sandT,lineHeight:1.15}}>
          {Math.abs(exact-partial).toFixed(5)}
        </motion.div>
      </div>
    </motion.div>

    {/* `trap` is literal here: the option "1+1+1 = 3" is what you get by
        reading 2! as 1, and it is the mistake this question exists to
        catch. */}
    {/* The tip names what kind of decision this is and the hint keeps the
        move. A tip pointing at the denominator of the third term, as the
        hint already does, says it twice, and between them they give the
        question away. */}
    <MCQ dark={dark} topic="Truncating the series" accent={pal.warm}
      flavour="trap"
      // One sentence. A second one would be the question, reworded.
      bridge="You have watched the error collapse each time a term is added."
      coachTip="This is a reading test wearing the clothes of an arithmetic test."
      q={<>Cut it off early.{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>eˣ = 1 + x + x²/2! + …</span>{" "}
        <b style={{color:pal.warmT}}>What do the first three terms give at x = 1?</b></>}
      hint={[
        <>Write the three terms out in symbols first, <strong>1 + x + x²/2!</strong>, and do not substitute anything yet.</>,
        <>Now put x = 1 in. The one thing that can go wrong is the denominator of the third term, so work out what <strong>2!</strong> is deliberately instead of by eye.</>,
      ]}
      options={["1+1+0.5 = 2.5","1+1+1 = 3","1+0.5+0.25 = 1.75","0+1+2 = 3"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>At x = 1 the three terms are 1, 1 and 1²/2!, and that third one is <strong>0.5</strong>.</>,
          <>Their total is <strong>2.5</strong>, against a true value of e ≈ 2.718. Three terms leave you about 0.22 short.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Where the error goes next">
          The fourth term is 1/3! ≈ <strong>0.167</strong>, which swallows most of what is left. Each
          extra term is a smaller correction than the one before it, which is why truncating is
          safe at all.
        </ExNote>
      </>}
      takeaway={<>A truncated Taylor series is an approximation with a known error, not a guess. Adding terms is how you buy precision.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="eˣ = Σ xⁿ/n! : smooth functions as infinite polynomials"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Ratio test, live: drag n and watch the ratio itself settle toward the
//    limit. The algebraic reduction (n+1)/(2n) is a running readout tied
//    to the slider, not a derivation to read first. ───────────────────────────
function RatioLimitExplorer({dark}) {
  const pal = P(dark)
  const [n, setN] = useState(2)
  const an = n/Math.pow(2,n)
  const an1 = (n+1)/Math.pow(2,n+1)
  const ratio = an1/an // = (n+1)/(2n)

  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      {/* The sequence this explorer runs on is the object, not an 0.82rem
          uppercase eyebrow smaller than any number it produces. The eyebrow
          keeps the panel's name. */}
      <div style={{background:dark?"#1a1208":"#fff8ee",padding:"0.7rem 1.1rem",
        borderBottom:`2px solid ${pal.warm}33`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
          color:pal.warmT,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.12em",
          marginBottom:"0.2rem"}}>
          Ratio test in motion
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
          color:pal.ink,letterSpacing:"-0.015em",lineHeight:1.25}}>
          aₙ = <span style={{color:pal.warmT}}>n/2ⁿ</span>
        </div>
      </div>
      <div style={{background:dark?"#120e04":"#fffcf5",padding:"1.1rem 1.1rem",
        border:`1.5px solid ${pal.warm}44`,borderTop:"none"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          fontWeight:700,lineHeight:1.6,marginBottom:"0.6rem",textAlign:"center"}}>
          Where does the ratio of consecutive terms end up?
        </div>
        <ActionPill dark={dark} col={pal.warm} icon="→" axis="x">Push n up</ActionPill>

        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.warmT,
            display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎚️</span>n =</span>
          <div style={{flex:1}}>
            <PiSlider dark={dark} value={n} onChange={setN} min={1} max={30} step={1}
              color={pal.warm} trackColor={pal.bdr} ariaLabel="n"/>
          </div>
          <motion.span key={n} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:pal.warmT,fontWeight:700,minWidth:32,display:"inline-block"}}>{n}</motion.span>
        </div>

        {/* "aₙ₊₁ = 6/2^6" is twelve monospace characters at 0.98rem, about
            113px, in a half-column that leaves 91px: the label naming which
            term you are looking at overflows on a phone. auto-fit gives it
            the full width there. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem",marginBottom:"0.9rem"}}>
          <div style={{padding:"0.7rem 0.9rem",borderRadius:10,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.ink2,marginBottom:"0.15rem"}}>aₙ = {n}/2^{n}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.ink,fontWeight:800}}>{an.toFixed(5)}</div>
          </div>
          <div style={{padding:"0.7rem 0.9rem",borderRadius:10,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.ink2,marginBottom:"0.15rem"}}>aₙ₊₁ = {n+1}/2^{n+1}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.ink,fontWeight:800}}>{an1.toFixed(5)}</div>
          </div>
        </div>

        <div style={{padding:"0.9rem 1rem",borderRadius:11,
          background:dark?`${pal.warm}18`:`${pal.warm}0a`,border:`2px solid ${pal.warm}`,marginBottom:"0.7rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.5rem",flexWrap:"wrap",gap:"0.3rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.warmT,fontWeight:700}}>aₙ₊₁/aₙ = (n+1)/(2n)</span>
            <motion.span key={n} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"2.3rem",
                color:pal.warmT,fontWeight:800}}>{ratio.toFixed(4)}</motion.span>
          </div>
          <div style={{height:16,borderRadius:8,position:"relative",overflow:"hidden",
            background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
            <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,background:pal.sage,zIndex:1}}/>
            <motion.div animate={{width:`${Math.min(100,ratio*100)}%`}} transition={{duration:0.3}}
              style={{height:"100%",background:pal.warm,borderRadius:8}}/>
          </div>
          <div style={{display:"flex",justifyContent:"flex-end",marginTop:"0.2rem"}}>
            {/* The sage rule down the middle of the bar IS the limit, so the
                label saying so is the same colour as the mark and large
                enough for the two to identify each other, rather than
                0.95rem type below every figure it explains. */}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:800}}>↑ limit = 1/2</span>
          </div>
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
          color:n<15?pal.ink2:pal.sageT,textAlign:"center",lineHeight:1.6}}>
          {n<5?"Still dropping."
           :n<15?"Closing in on 1/2 now."
           :"Barely moving. It has settled on L = 1/2 < 1, so the series converges."}
        </div>
      </div>
    </motion.div>
  )
}

// ── Seq_S6: Ratio test ─────────────────────────────────────────────────────────
function Seq_S6({next, dark}) {
  const pal = P(dark)
  const [ans, setAns] = useState(null)
  const ok = ans !== null && ans

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"When nothing else fits, compare a term with the one after it. That ratio tells you almost everything." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>The ratio test</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        Filling buckets by hand does not scale. You want a faster test.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        Do consecutive terms shrink by a fixed ratio?
      </div>
    </motion.div>

    {/* Three hard columns across a ~250px card give each verdict 65px of
        text width, and "Inconclusive" is a single unbreakable word about
        108px wide at 1.15rem: it hangs out of its own card on a phone.
        auto-fit keeps the three-across comparison wherever there is room for
        it and stacks them where there is not. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {[
        {label:"L < 1",verdict:"Converges",desc:"terms shrink geometrically",col:pal.sage},
        {label:"L = 1",verdict:"Inconclusive",desc:"the test cannot decide, ever",col:pal.sand},
        {label:"L > 1",verdict:"Diverges",desc:"terms grow, sum blows up",col:"#A32D2D"},
      ].map(({label,verdict,desc,col})=>(
        <motion.div key={label} whileHover={{y:-3,boxShadow:dark?`0 6px 20px ${col}44`:`0 6px 18px ${col}33`}}
          style={{borderRadius:11,overflow:"hidden",
          boxShadow:dark?`0 3px 14px ${col}33`:`0 3px 10px ${col}22`}}>
          <div style={{background:col,padding:"0.6rem 0.7rem",textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",
              color:"#fff",fontWeight:700}}>{label}</div>
          </div>
          <div style={{background:dark?`${col}15`:`${col}08`,
            padding:"0.6rem 0.7rem",border:`1.5px solid ${col}`,borderTop:"none",
            textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:col,fontWeight:700,marginBottom:"0.2rem"}}>{verdict}</div>
            {/* The reason under each verdict is the part worth reading, so
                it is not the smallest thing on the card. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
              color:pal.ink2,lineHeight:1.4}}>{desc}</div>
          </div>
        </motion.div>
      ))}
    </motion.div>

    {/* This panel carries the slide's whole reason for existing, the
        definition of L, so it takes the sand it already uses for the formula
        and reads as the headline it is. A hairline border on a nearly
        transparent wash made it the one grey card on a slide of saturated
        ones, in both themes. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.35}}
      style={{padding:"0.95rem 1.1rem",borderRadius:14,marginBottom:"0.9rem",
        background:dark?`${pal.sand}16`:`${pal.sand}0b`,
        border:`2px solid ${pal.sand}`,
        boxShadow:dark?`0 4px 20px ${pal.sand}2e`:`0 4px 16px ${pal.sand}22`,
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
        fontWeight:800,color:pal.sandT,letterSpacing:"-0.02em",lineHeight:1.3,marginBottom:"0.7rem"}}>
        L = lim |aₙ₊₁ / aₙ|
      </div>
      {/* The one idea that makes all three cases obvious leads: L is not a
          fact about your series at all, it is the ratio of the geometric
          series yours ends up copying. The cases follow from it in a line
          each, instead of arriving as three rules to be met first. Every
          claim here is one the case-by-case version made too. */}
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>
        L is barely about your series. It is the ratio of the{" "}
        <b style={{color:pal.sandT}}>geometric series yours ends up copying</b>, and once you
        know which one that is, you already know the answer.
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          {c:pal.sage,  t:<>L &lt; 1: from some point on, each term is at most L times the one before, so a geometric series with ratio L sits over the top of yours. That one converges, so yours has nowhere else to go.</>},
          {c:"#A32D2D", t:<>L &gt; 1: the terms are growing. Nothing whose terms grow can add up to a finite number.</>},
          {c:pal.sand,  t:<>Which is why geometric series are the benchmark for everything else. Both verdicts above were really verdicts about one of them.</>},
        ].map(({c,t},i)=>(
          <div key={i} style={{padding:"0.55rem 0.85rem",borderRadius:10,borderLeft:`4px solid ${c}`,
            background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
            fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
        ))}
      </div>
    </motion.div>

    {/* What pushing n settles. */}
    <PlayContract dark={dark} col={pal.warm}
      change={<>how far out along the sequence you look</>}
      watch={<>the ratio bar against the 1/2 mark</>}
      proves={<>the ratio stops moving, so there is a genuine L to compare with 1</>}/>

    {/* Slide n yourself and watch the ratio settle. The algebra is a live
        readout, not a proof to read. */}
    <RatioLimitExplorer dark={dark}/>

    {/* "L = 1, inconclusive" sitting in a card as a word is not a reason: a
        student reads it as the test being modest rather than as a hard fact
        about the test. It is a hard fact, and this module already contains
        the two examples that prove it, from the p-series slide. Both have
        ratio 1 and they land on opposite verdicts, so no rule keyed on L
        alone could ever separate them. That is also the honest reason the
        test has the form it does: it compares against a geometric series,
        and at L = 1 there is no geometric series left to compare with. */}
    <KeyIdea dark={dark} col={pal.sand} kicker="Why L = 1 can never be salvaged"
      reach={<>Use the ratio test on factorials and exponentials, where consecutive terms simplify beautifully. Reach for the p-series rule instead when the terms are powers of n, because that is exactly where the ratio test goes silent.</>}>
      At L = 1 the test is not being cautious. It is{" "}
      <span style={{color:pal.sandT}}>provably unable to decide</span>, and here are the two
      series that prove it.
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(196px,1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:"#A32D2D", head:"∑ 1/n", ratio:"n/(n+1) → 1", verdict:"diverges",
            body:<>the harmonic series, the one whose buckets you filled</>},
          {c:pal.sage, head:"∑ 1/n²", ratio:"n²/(n+1)² → 1", verdict:"converges",
            body:<>a p-series with p = 2, comfortably past the threshold</>},
        ].map(({c,head,ratio,verdict,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",fontWeight:800,color:c}}>{head}</div>
            {/* The ratio is the shared fact these two cards exist to put
                side by side. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.14rem",color:pal.ink2,
              margin:"0.15rem 0"}}>{ratio}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,
              color:c,marginBottom:"0.25rem"}}>{verdict}</div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>
        Same L, opposite answers, so no rule that looks only at L could ever tell them apart.
        The reason is in what the test actually does: it compares your series against a geometric
        one with ratio L, and at <b style={{color:pal.sandT}}>L = 1</b> that comparison series is
        1 + 1 + 1 + …, which settles nothing.
      </div>
    </KeyIdea>

    {/* Plain `work`: the test has been derived, demonstrated on n/2ⁿ and had
        its blind spot explained, and this is the first time the reader
        drives it themselves. */}
    {/* The tip names what separates the options and the hint keeps the move.
        A tip asking "whether anything still carrying an n survives the
        cancelling" is the hint's second beat in substance. */}
    <MCQ dark={dark} topic="Factorial against exponential" accent={pal.sage}
      flavour="work"
      bridge="The explorer above ran the test on a sequence whose ratio settled politely at a half. This one has a factorial on top, and factorials do not settle politely."
      coachTip="Nothing obliges the ratio test to hand back a finite L. Whether the limit exists at all is part of the question."
      q={<>Run the test on{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>∑ n!/3ⁿ</span>.{" "}
        <b style={{color:pal.sageT}}>What is L, and what does it decide?</b></>}
      hint={[
        <>Build aₙ₊₁ by replacing every n in the term with n+1, the factorial included, then write <strong>aₙ₊₁/aₙ</strong> out unsimplified.</>,
        <>Cancel the factorials against each other and the powers of 3 against each other. Then ask one question about the leftovers: does what remains still depend on n?</>,
      ]}
      options={["∞, so it diverges","1/3, so it converges","1, inconclusive","0, so it converges"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>The factorials leave <strong>n+1</strong> and the powers of 3 leave <strong>1/3</strong>, so the whole ratio is (n+1)/3.</>,
          <>That has no finite destination: <strong>L = ∞</strong>, comfortably past 1, so the series diverges.</>,
          <>The reason is in the two growths. Each step the factorial gains a whole new factor, while the denominator only ever gains one more <strong>3</strong>, so the terms end up growing instead of shrinking.</>,
        ]}/>
      </>}
      takeaway={<>Factorial growth beats any fixed exponential in the end. The ratio test makes that visible in one line.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Ratio test: L=lim|aₙ₊₁/aₙ|, L<1→converge, L>1→diverge"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Seq_S7: Power series ───────────────────────────────────────────────────────
function Seq_S7({next, dark}) {
  const pal = P(dark)
  // Guard against leaking the answer: a default of 0.5 is exactly the value
  // the closing MCQ below asks about, so the "exact" readout in the
  // playground would reveal that answer (2) before the question is
  // attempted. Defaulting elsewhere removes the coincidence, and the slider
  // is still free to be dragged to 0.5, or anywhere, during play.
  const [x, setX] = useState(0.6)
  const [terms, setTerms] = useState(4)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Geometric series: sum x^n = 1/(1-x) for |x|<1
  const partial = Array.from({length:terms},(_,k)=>Math.pow(x,k)).reduce((a,b)=>a+b,0)
  const exact = Math.abs(x)<1 ? 1/(1-x) : null

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Add up the right terms and you do not approximate a function. You get it, exactly, inside its radius." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Power series</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        A sequence of terms can define a function.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        A power series is a function in disguise.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(200,96,42,0.25)":"0 4px 20px rgba(200,96,42,0.1)"}}>
      <div style={{background:pal.warm,padding:"0.8rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          ∑ xⁿ = 1 + x + x² + x³ + …
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          = 1/(1−x)
        </div>
      </div>
      <div style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        padding:"0.9rem 1.1rem",border:`1.5px solid ${pal.warm}`,borderTop:"none",
        fontSize:"1.08rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:pal.warm,  t:<>Inside <strong>|x| &lt; 1</strong>: every term xⁿ shrinks. The series converges and equals the function exactly.</>},
            {c:"#A32D2D", t:<>Outside it (<strong>|x| ≥ 1</strong>): the terms do not shrink, and the sum diverges.</>},
            {c:pal.sand,  t:<>The boundary |x| = 1 is the <strong>radius of convergence</strong>. Every power series has one. Inside it, perfect. Outside it, useless.</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.55rem 0.85rem",borderRadius:10,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${Math.abs(x)<1?pal.warm:"#A32D2D"}33`:`0 8px 24px ${Math.abs(x)<1?pal.warm:"#A32D2D"}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${Math.abs(x)<1?pal.warm:"#A32D2D"}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
        transition:"border-color 0.4s, box-shadow 0.4s"}}>
      {/* What crossing the radius settles. */}
      <PlayContract dark={dark} col={Math.abs(x)<1?pal.warm:"#A32D2D"}
        change={<>where x sits, inside or outside the radius</>}
        watch={<>the term bars, and whether they shrink or grow</>}
        proves={<>the same series is an exact function inside, and meaningless outside</>}/>
      <ActionPill dark={dark} col={Math.abs(x)<1?pal.warm:"#A32D2D"} icon="→" axis="x">Push x past 1</ActionPill>
      {/* These two slider labels are full readouts, not captions: at
          1.02rem monospace "🎚️ terms = 50" is about 127px and a hard
          half-column on a phone is 119px, so the number being dragged runs
          out of its own cell (the x readout on S8, which also carries its
          "(|x|≥1 ✗)" verdict, runs about 210px into the same 119px).
          auto-fit puts one slider per row there and keeps the pair side by
          side on any screen that can hold both. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">📍</span>x = {x.toFixed(2)} {Math.abs(x)<1?"(|x|<1 ✓)":"(|x|≥1 ✗)"}
          </div>
          <PiSlider dark={dark} value={x} onChange={setX} min={-1.5} max={1.5} step={0.05}
            color={Math.abs(x)<1?pal.warm:"#A32D2D"} trackColor={pal.bdr} ariaLabel="x"/>
        </div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">🎚️</span>terms = {terms}
          </div>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={1} max={12} step={1}
            color={pal.sage} trackColor={pal.bdr} ariaLabel="terms"/>
        </div>
      </div>

      {/* Each term xⁿ, as a bar: shrinking toward zero inside the radius,
          growing away from it outside. This is the whole convergence story
          made visible, not just the summary number below. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.ink2,
        fontWeight:700,marginBottom:"0.35rem",letterSpacing:"0.04em"}}>
        each term xⁿ, n = 0…{Math.min(terms,10)-1}
      </div>
      <TermBars dark={dark}
        values={Array.from({length:Math.min(terms,10)},(_,i)=>Math.pow(x,i))}
        color={Math.abs(x)<1?pal.warm:"#A32D2D"}
        cap={Math.max(1,Math.abs(Math.pow(x,Math.min(terms,10)-1)))}/>

      {/* Here the readouts are words as well as figures: "diverging" and
          "undefined" are 190px and 156px at 1.8rem against 88px of column,
          so under fixed halves the two states that make this slide's point
          were the two that overflowed. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem"}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:11,
          background:dark?`${pal.warm}18`:`${pal.warm}0a`,border:`2px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem"}}>∑ xⁿ ({terms} terms)</div>
          <motion.div key={String(partial)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",
            color:pal.warmT,fontWeight:800}}>
            {partial>1e6||partial<-1e6?"diverging...":partial.toFixed(4)}
          </motion.div>
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:11,
          background:exact!==null?dark?`${pal.sage}18`:`${pal.sage}0a`:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)",
          border:`2px solid ${exact!==null?pal.sage:"#A32D2D"}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:exact!==null?pal.sageT:"#A32D2D",fontWeight:700,marginBottom:"0.2rem"}}>
            1/(1−x) exact
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",
            color:exact!==null?pal.sageT:"#A32D2D",fontWeight:800}}>
            {exact!==null?exact.toFixed(4):"undefined"}
          </div>
        </div>
      </div>
    </motion.div>

    {/* A radius of convergence presented as a property a power series simply
        HAS, with |x| < 1 handed over for this one series, gives no way to
        find it for any other. It is not a new idea: it is the ratio test
        from the previous slide applied with x carried along, and the radius
        is exactly the set of x that makes L < 1. Saying that turns the
        radius from a fact about ∑xⁿ into something the reader can compute,
        and it repays the ratio test slide rather than leaving it stranded
        behind. It also closes the gap that the formula 1/(1−x) is the
        geometric sum formula from S2 with n → ∞, which is why it needs
        |r| < 1 in exactly the same way. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="Where the radius comes from"
      reach={<>Any power series at all. Form the ratio of consecutive terms with x still in it, force L &lt; 1, and solve for x. That inequality is the radius.</>}>
      The radius is not a new idea. It is{" "}
      <span style={{color:pal.sageT}}>last slide's ratio test, with x still in the ratio</span>.
      <div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,marginTop:"0.65rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.5}}>
          |xⁿ⁺¹ / xⁿ| = <span style={{color:pal.sageT}}>|x|</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",fontWeight:800,
          color:pal.sageT,marginTop:"0.3rem"}}>
          L &lt; 1 &nbsp;⟺&nbsp; |x| &lt; 1
        </div>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem"}}>
        So the boundary was never chosen. It fell out of the test, and for a different series it
        would fall somewhere else: the ratio for{" "}
        <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>∑ xⁿ/n!</b> is |x|/(n+1),
        which heads to 0 for <i>every</i> x, and that is exactly why the eˣ series has no
        boundary at all.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.6rem"}}>
        And <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>1/(1−x)</b> is not a new
        formula either: it is the geometric sum a₁(1−rⁿ)/(1−r) you derived by shifting blocks,
        with a₁ = 1 and rⁿ dying away as n grows. The condition |r| &lt; 1 that the sum needed
        then is the radius now.
      </div>
    </KeyIdea>

    {/* `prove` because the slide has just claimed 1/(1−x) is the
        block-shifting sum with rⁿ dying away, and this is the learner
        cashing that claim in on the one series the module opened with. */}
    <MCQ dark={dark} topic="Using the closed form" accent={pal.warm}
      flavour="prove"
      // One sentence. A third clause pointing at the question already
      // sitting under it adds nothing.
      bridge="Two slides back you cancelled blocks to get a₁(1−rⁿ)/(1−r), and a moment ago it came back wearing an x."
      coachTip="The closed form starts its sum at n = 0, so that leading 1 is the x⁰ term, not something parked outside the series."
      q={<>You have{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.warmT}}>∑ xⁿ = 1/(1−x)</span>.{" "}
        What does <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sageT}}>1 + ½ + ¼ + ⅛ + …</span>{" "}
        <b style={{color:pal.warmT}}>add up to</b>?</>}
      hint={[
        <>Line 1, ½, ¼, ⅛ up against <strong>∑ xⁿ</strong> term by term and read off what x has to be.</>,
        <>Check that x against |x| &lt; 1 first, then substitute it into <strong>1/(1−x)</strong>.</>,
      ]}
      options={["2","1","1/2","∞"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="1/(1 − ½) = 1/(½) = 2"
          caption={<>x = 1/2 sits safely inside |x| &lt; 1, so the closed form applies and one substitution finishes it.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="Why this is the point">
          This is Zeno's arrow written as a sum: infinitely many steps with a <strong>finite</strong> total,
          and the total is reached exactly, not approximately.
        </ExNote>
      </>}
      takeaway={<>Check x against the radius before using a closed form. Outside it the formula is not inaccurate, it is meaningless.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="∑ xⁿ = 1/(1−x) for |x|<1 : a power series defines a function"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Seq_S8: Fourier series ─────────────────────────────────────────────────────
function Seq_S8({next, dark, onGoToPractice}) {
  const pal = P(dark)
  const [terms, setTerms] = useState(1)
  const [ans, setAns] = useState(null)
  const ok = ans

  const W=300, H=120
  // Square wave approximation: 4/π * sum sin((2k-1)x)/(2k-1)
  function squareApprox(xVal, nTerms) {
    let s=0
    for(let k=1;k<=nTerms;k++) s += Math.sin((2*k-1)*xVal)/(2*k-1)
    return (4/Math.PI)*s
  }
  const pts = Array.from({length:80},(_,i)=>{
    const xVal = (i/79)*2*Math.PI
    return {x:20+i*3.3, y:H/2 - squareApprox(xVal,terms)*35}
  })
  const path = pts.map((p,i)=>`${i===0?"M":"L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every jagged signal you have ever heard is built out of perfectly smooth sine waves. Nothing about that is obvious." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Fourier series</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        1807. Joseph Fourier made a claim so radical, mathematicians laughed.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>
        Any signal is a sum of sine waves.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      <div style={{padding:"0.85rem 1.1rem",borderRadius:12,
        background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
        border:`2px solid ${pal.sand}44`,
        boxShadow:dark?"0 4px 20px rgba(168,137,62,0.22)":"0 4px 16px rgba(168,137,62,0.1)",
        fontSize:"1.05rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>
          Every periodic function, however jagged, is an infinite sum of pure sines and cosines.
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2rem",
          fontWeight:800,color:pal.warmT,letterSpacing:"-0.02em",lineHeight:1.35,marginBottom:"0.7rem"}}>
          f(x) = a₀ + ∑ [aₙcos(nx) + bₙsin(nx)]
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:pal.sand, t:<>A sine wave is as smooth as a curve gets. A square wave is nothing but corners. Those two facts are about to collide.</>},
            {c:pal.warm, t:<>Each new harmonic sharpens the approximation a little further.</>},
            {c:pal.sage, t:<>However far you push the slider, something is still left sitting at each corner. What that something is, and why it refuses to leave, is the question at the end of this slide.</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.55rem 0.85rem",borderRadius:10,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
        {[
          "MP3 and audio compression",
          "MRI machines imaging the brain",
          "Signal processing and radio",
          "JPEG image compression",
        ].map((use,i)=>(
          <motion.div key={use}
            initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            whileHover={{x:3,background:dark?`${pal.warm}14`:`${pal.warm}0c`}}
            transition={{delay:0.35+i*0.07,duration:0.3}}
            style={{display:"flex",alignItems:"center",gap:"0.7rem",
              padding:"0.45rem 0.9rem",borderRadius:9,
              background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"}}>
            <div style={{width:7,height:7,borderRadius:"50%",
              background:pal.warm,flexShrink:0}}/>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink}}>{use}</span>
          </motion.div>
        ))}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${pal.warm}33`:`0 8px 24px ${pal.warm}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.warm}44`,borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,marginBottom:"0.55rem",textAlign:"center",lineHeight:1.5}}>
        How many sine waves does one square corner take?
      </div>
      {/* What stacking harmonics settles. */}
      <PlayContract dark={dark} col={pal.warm}
        change={<>how many harmonics are stacked</>}
        watch={<>the ripple sitting right at each corner</>}
        proves={<>the corners sharpen forever without the ripple ever going away</>}/>
      <ActionPill dark={dark} col={pal.warm} icon="+" axis="y">Stack harmonics</ActionPill>
      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.warmT,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎵</span>terms =</span>
        <div style={{flex:1}}>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={1} max={15} step={1}
            color={pal.warm} trackColor={pal.bdr} ariaLabel="terms"/>
        </div>
        <motion.span key={terms} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.warmT,fontWeight:700,minWidth:24,display:"inline-block"}}>{terms}</motion.span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",maxWidth:320,margin:"0 auto",borderRadius:8,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
        {/* A real numbered frame, not one unlabelled hairline. The curve's
            own mapping is px = 20 + i*3.3 for xVal = (i/79)*2π, so x runs at
            79*3.3/(2π) px per radian from an origin at x = 20, and y is
            py = H/2 − value*35, so 35 px per unit. That second number is the
            one that earns its keep: with the y axis numbered, the dashed
            target reads as exactly ±1 and the Gibbs ripple becomes visibly a
            curve that climbs PAST 1 and stays there. */}
        <Axes ox={20} oy={H/2} W={W} H={H} sx={79*3.3/(2*Math.PI)} sy={35} dark={dark}/>
        <path d={path} fill="none" stroke={pal.warm} strokeWidth={2.5}/>
        {/* Target square wave */}
        <path d={`M20,${H/2-35} L${W/2},${H/2-35} L${W/2},${H/2+35} L${W-6},${H/2+35}`}
          fill="none" stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.6}/>
        <text x={W-46} y={H/2-42} fontSize={14} fontFamily="DM Mono" fontWeight="bold" fill={pal.sage} opacity={0.9}>target</text>
      </svg>

      <div style={{textAlign:"center",marginTop:"0.6rem",fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",fontWeight:700,color:terms>7?pal.sageT:pal.ink2,lineHeight:1.6}}>
        {terms===1?"One sine: a smooth wave."
         :terms<=3?"Corners starting to show up."
         :terms<=7?"Sharper, and the Gibbs ripple is now visible at the corners."
         :"High frequency, closing in on the square wave."}
      </div>
    </motion.div>

    {/* f(x) = a₀ + ∑[aₙcos + bₙsin] with a harmonic stacker under it never
        says where a single coefficient comes from, and without that Fourier
        reads as a slogan. The mechanism is one idea, and a beautiful one:
        different frequencies cancel each other out over a full period, so
        multiplying by the wave you are hunting for and averaging deletes
        everything except its own amount. That is what the integral below
        does, and naming it is the difference between "any signal is a sum of
        sines" as a claim and as a method. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="How you find the coefficients"
      reach={<>Any time a signal has to be taken apart: the compression formats above all run this, and an equaliser's sliders are literally the aₙ and bₙ being edited before the sum is put back together.</>}>
      Two waves of <span style={{color:pal.sageT}}>different frequencies cancel out</span> when
      averaged over a full period. So to measure how much of one particular wave is in f,
      multiply f by that wave and take the average: every other frequency deletes itself.
      <div style={{textAlign:"center",padding:"0.95rem 0.7rem",borderRadius:12,marginTop:"0.65rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.42rem",fontWeight:800,
          color:pal.ink,lineHeight:1.6}}>
          <span style={{color:pal.warmT}}>aₙ</span> = (1/π) ∫ f(x)·cos(nx) dx
          <br/>
          <span style={{color:pal.sandT}}>bₙ</span> = (1/π) ∫ f(x)·sin(nx) dx
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.ink2,
          marginTop:"0.35rem"}}>over one full period, −π to π</div>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem"}}>
        An integral over a period is just an average, so each formula reads: "multiply f by the
        wave you are hunting, and see what is left". Nothing is left except that wave's own
        amount, which is why each coefficient can be found{" "}
        <b style={{color:pal.sageT}}>on its own</b>, without knowing any of the others.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.6rem"}}>
        That independence is the whole reason this is practical. A thousand coefficients are a
        thousand separate measurements, not one enormous simultaneous system, and it is what
        makes the transform fast enough to run inside your phone on every second of audio.
      </div>
    </KeyIdea>

    {/* `last` is accurate rather than flattering: this is the final question
        of the Learn track, and the button under the key idea below goes to
        Practice. */}
    {/* The bridge and the prompt state the fact instead of telling the
        reader what they did. "you pushed it to fifteen" is false for anyone
        who left the slider where it started, and reads as the slide talking
        past them. */}
    <MCQ dark={dark} topic="Smooth pieces, sharp whole" accent={pal.sand}
      flavour="last"
      // One sentence. A second one about the curriculum rather than about
      // the mathematics adds nothing.
      bridge="Run that slider all the way to fifteen harmonics and the corner still refuses to come to a point."
      coachTip="The overshoot narrows as harmonics pile up but never gets shorter. That is a difference of kind, not of patience."
      q={<>Even at fifteen harmonics the corner is still not sharp.{" "}
        <b style={{color:pal.sandT}}>Why does a perfect square wave need infinitely many terms?</b></>}
      hint={[
        <>Look at the dashed target: it has a place where the value changes with no horizontal distance at all. Name what a sine wave never has that this does.</>,
        <>Then ask whether adding finitely many things that all share a property could ever produce something without it.</>,
      ]}
      options={["A square wave has sharp corners, and a discontinuity needs infinitely many frequencies","Because sin and cos are irrational","Square waves have no Fourier representation","Only 4 terms are needed for a square wave"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Every term you added was a sine wave, and a finite pile of smooth curves is itself <strong>smooth</strong>.</>,
          <>A genuine jump is not smooth, so no finite pile can ever contain one. Building it needs <strong>arbitrarily high frequencies</strong>, which is another way of saying infinitely many terms.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="That wobble has a name">
          The overshoot still sitting at the corners at fifteen harmonics is the <strong>Gibbs phenomenon</strong>.
          It keeps narrowing as you add terms, but its height never goes to zero.
        </ExNote>
      </>}
      takeaway={<>The sharper the feature, the higher the frequencies needed to build it. That single trade is what every compression format is tuning.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Fourier: every periodic function = sum of sine waves"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.95rem",background:pal.warm,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 24px ${pal.warm}44`}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}
  </>
}



// ── No module-local practice mode ────────────────────────────────────────────
// There is deliberately no `PracticeMode` component and no view==="practice"
// branch in this file. `view` is seeded from the `mode` prop, so it can hold
// "practice", but Module.jsx mounts every chapter as <ModuleComponent
// mode="learn"> and nothing renders a practice view here, so every route into
// practice, in every chapter, lands in PracticeSession instead.
//
// A module-local practice mode is not merely inert. It carries its own
// question bank, its own scoring and its own coach lines, all of which drift
// away from the real practice engine where nobody can see the drift, and an
// editing pass over it is spent on rows no learner can ever be shown. The
// only practice in this project is the one that actually runs.


function buildSlides(dark) {
  const pal = P(dark)
  return [
    {accent:pal.warm, content:({next,dark})=><Seq_S0 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S1 next={next} dark={dark}/>},
    {accent:pal.sage, content:({next,dark})=><Seq_S2 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S3 next={next} dark={dark}/>},
    {accent:pal.sage, content:({next,dark})=><Seq_S4 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S5 next={next} dark={dark}/>},
    {accent:pal.sage, content:({next,dark})=><Seq_S6 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S7 next={next} dark={dark}/>},
    {accent:pal.sand, content:({next,dark,onGoToPractice})=><Seq_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
  ]
}

export default function SequencesModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Such a visit opens the Learn view
  // directly: Module has already skipped its own Learn/Practice intro, and a
  // landing page here offering the same two choices again would mean being
  // sent somewhere and then asked where you want to go.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // A `key={slide}` on the visible slide's subtree inside AnimatePresence
  // makes React unmount it completely on the way out and build a brand new
  // one, with fresh useState everywhere, on the way back, so Previous brings
  // a slide back with every answered question and every playground drag
  // reset. `visited` tracks every slide index the reader has reached in this
  // Learn session, and the render below keeps each of those mounted forever
  // afterward, hidden with CSS `display` when it is not the current one, so
  // its internal state sits there untouched until the reader comes back. A
  // slide never reached is still not mounted at all, so nothing narrates
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Extending `visited` only in goNext leaves every other way of arriving at
  // a slide behind: Previous, or resuming a saved session at an index nobody
  // walked to in THIS session, moves `slide` to an index the render guard
  // below still treats as unvisited, and the page comes back empty with only
  // the header on it. Tracking the current slide here covers every route in,
  // including ones added later, instead of patching each navigation
  // callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) },[slide, view])
  useEffect(()=>{ piSilence(); stopSpeaking() },[])
  // The two scroll-to-top timers below (here and in goPrevOrExit) keep no
  // handle of their own, so leaving the module inside the 80 ms delay would
  // fire a smooth scroll at whatever screen replaced it. `later` keeps the
  // handle and clears it on unmount.
  const later=useTimers()
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    later(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
        marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
          <span style={{color:pal.warmT}}>Σ</span>
          <span style={{fontSize:"1.1rem",color:pal.ink2,verticalAlign:"sub"}}>n=1</span>
          <span style={{color:pal.ink}}> a</span><span style={{color:pal.sandT}}>ₙ</span>
        </div>
        <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 78 C 40 78 55 20 90 20 C 110 20 120 20 142 20" fill="none" stroke={pal.warm} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
          <motion.line x1="8" y1="20" x2="142" y2="20" stroke={pal.bdr} strokeWidth={1.5} strokeDasharray="4 4"
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:700,color:pal.ink,
        marginBottom:"0.6rem",lineHeight:1.2}}>Infinite sums,<br/>finite answers.</h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>
        From plain number patterns to Taylor series and Fourier analysis. Sequences are the
        language of calculus, signal processing and computation.
      </p>

      {/* Four hard columns across a 328px phone give each chip about 62px of
          text at 0.8rem, so "Fibonacci in nature" comes apart over three
          cramped lines under an emoji. auto-fit lands on two columns at
          phone width and four on a desktop, and the label is 1rem now that
          there is room for it. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(138px,1fr))",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🐚",label:"Fibonacci in nature"},
          {icon:"💰",label:"Compound growth"},
          {icon:"📡",label:"Signal sampling"},
          {icon:"🎵",label:"Fourier & music"},
        ].map((app,i)=>(
          <motion.div key={app.label}
            initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
            style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,
              padding:"0.7rem 0.4rem",textAlign:"center"}}>
            <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
            <div style={{fontSize:"1rem",color:pal.ink2,lineHeight:1.35}}>{app.label}</div>
          </motion.div>
        ))}
      </div>

      {/* The two mode buttons further down carry a full sentence each inside
          1.2rem of padding, which on a phone leaves a ~117px measure.
          auto-fit stacks them there. */}
      {/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={6} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>A sequence is an ordered list with a rule behind it. This chapter is about the moment you stop listing terms and start <b style={{color:pal.ink}}>asking the rule directly</b> what the thousandth one is.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"1rem"}}>
        {[
          {key:"learn",icon:"📖",label:"Learn",accent:pal.warm,
           desc:"Arithmetic & geometric sequences, series, limits, convergence, Taylor, Fourier."},
          {key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,
           desc:"Fourteen questions, three lives. A streak raises the points per answer, and it raises the difficulty with them."},
        ].map(({key,icon,label,desc,accent})=>(
          <motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}}
            onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}}
            style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,
              borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
            <div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )
  
  function goPrevOrExit(){
    stopSpeaking(); piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      later(()=>{
        window.scrollTo({top:0,behavior:"smooth"})
        document.documentElement.scrollTo({top:0,behavior:"smooth"})
        document.body.scrollTo({top:0,behavior:"smooth"})
      },80)
    }else{
      setView("landing")
    }
  }
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.72rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.1em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}>← Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div>
    {/* See the `visited` note near this component's useState calls. Every
        slide the reader has reached stays mounted here permanently
        (display:none when it is not the current one) instead of being
        swapped for a fresh instance on every navigation, so Previous returns
        to exactly how that slide was left. Framer Motion still plays each
        slide's enter animation, but only the ONE time it first mounts:
        flipping `display` on an already-mounted node never re-triggers
        initial→animate, so a revisit shows instantly, mid-progress, with no
        replayed intro and no replayed narration. */}
    <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
      {slides.map((s,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return (
          <div key={i} style={{display:i===slide?"block":"none"}}>
            <motion.div id={i===slide?"kaus-slide":undefined}
              initial={{opacity:0,y:24,scale:0.98}}
              animate={{opacity:1,y:0,scale:1}}
              transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
              style={{background:pal.card,border:`1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:18,
                padding:"2.2rem 2.4rem",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m6s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
