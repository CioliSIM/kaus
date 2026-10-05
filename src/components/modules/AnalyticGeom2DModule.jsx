import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})

// Browsers cap the number of live AudioContexts per document, and this module
// fires a sound on every pick plus every preset button, so building a new
// context per call walks past the cap inside one practice run and every sound
// after that dies silently with no error anywhere. One context, created on
// first use and reused, resumed if the browser parked it while the tab sat in
// the background.
let _agAudioCtx=null
function agAudioCtx(){
  if(!_agAudioCtx){
    const AC=window.AudioContext||window.webkitAudioContext
    if(!AC)return null
    _agAudioCtx=new AC()
  }
  if(_agAudioCtx.state==="suspended"){try{_agAudioCtx.resume()}catch{}}
  return _agAudioCtx
}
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
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Warm, varied correct and wrong reaction pools for Pi's inline feedback-box
// reaction. One fires on every answer, right or wrong, from every MCQ and
// NumQ in this module.
const AG_CORRECT_LINES = [
  "Yes. A shape, settled with arithmetic. Still feels like cheating.",
  "That's it. Two numbers in, geometry out.",
  "Right. That is Descartes' whole idea, in one answer.",
  "Got it. No ruler, no protractor, nothing measured.",
  "Yes. The grid does the looking so you don't have to.",
  "That's the one. Equation and shape, the same thing twice.",
  "Right. Coordinates carry far more than two numbers should.",
  "There it is. One more point pinned by arithmetic alone.",
]
const AG_WRONG_LINES = [
  "No. Check which number went into which slot.",
  "Not that. A sign or an order slipped somewhere along the way.",
  // This pool is shared by every question in the module, including the slides
  // that draw no grid, so no line here may point at a grid. They point at the
  // two numbers instead, which every question does have.
  "Not that one. Go back to the two numbers you started from.",
  "Nope. Which distance, which slope? Name it out loud, then pick.",
  "No, and retries cost nothing here. Have another go.",
  "One step of the setup went sideways. Walk it through again.",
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
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
      </div>
      {topic&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#14110d":"#fff",
        background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the test, ABOVE the question, because it
// is about what has just been read rather than about a question not yet
// reached. One voice per challenge: the hand-over keeps its own, because it
// is about what just happened, but it renders at size 58 rather than 76 so it
// does not dominate the block it introduces.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
    <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
  </div>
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
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// The one generalisable sentence of an explanation gets its own tinted strip,
// so it is never just the last clause of a paragraph. `ExplainPanel` above
// separates the reaction from the reasoning and emphasises the computed
// values; this is the other half. Shared by `MCQ` and `NumQ` below.
function Takeaway({dark,children}){
  const pal=P(dark)
  if(!children) return null
  // The one sentence worth carrying forward leads the box, at heading size,
  // and it shows on a wrong answer too: the reader who has just missed it is
  // the one who most needs the point said outright. Last in the box, in a
  // small strip under the working and only on a correct answer, it reaches
  // nobody who needs it.
  return <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
    style={{padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
      border:`2px solid ${pal.sand}`,
      background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
      letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
      The point
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
      fontWeight:700,color:pal.ink,lineHeight:1.5}}>{children}</div>
  </motion.div>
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
  // there is none: the y labels are right-aligned, so an origin 10px from the
  // left clips their leading digit, and an x axis close to the floor pushes
  // its labels out of the viewBox. Rather than dropping the numbers or faking
  // the origin, which would print lies, they move to the roomy side of the
  // axis.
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

// Every slide in this module opens with the same eyebrow, so it lives here
// once: a small colored tick before the words, a graphic anchor that reads as
// "new section" before anything has been read, and slightly larger, more
// widely tracked type.
function SlideEyebrow({dark,color,children}){
  const pal=P(dark)
  const col=color||pal.warm
  return <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
      textTransform:"uppercase",color:col,letterSpacing:"0.14em"}}>{children}</div>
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

  useEffect(() => {
    let fired = false
    function trigger() {
      // Not this slide: stay armed and let the visible one take it.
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
function Next({dark,onClick,label="Got it →"}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.sage,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label}</motion.button>}
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it has been picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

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
function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <div style={{display:"grid",gap:"0.6rem",marginTop:"0.2rem",
    gridTemplateColumns:`repeat(auto-fit,minmax(${items.length>2?150:200}px,1fr))`}}>
    {items.map((it,i)=>{
      const c=it.color||col
      return <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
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
    style={{marginTop:"0.75rem",borderRadius:14,overflow:"hidden",border:`1.5px solid ${col}59`}}>
    <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,
        color:col,lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
    </div>
    {caption&&<div style={{padding:"0.7rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.warm
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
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
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:col,fontWeight:700,letterSpacing:"0.04em"}}>
        <motion.span animate={{rotate:[0,-14,12,-8,0]}}
          transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
          style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
        <span>Need a hint?</span>
      </motion.button>
    :
      <motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
        transition={{type:"spring",stiffness:300,damping:20}}>
        <div style={{borderRadius:14,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
          <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,padding:"0.7rem 1.2rem",
            display:"flex",alignItems:"center",gap:"0.6rem"}}>
            <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
              transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
              style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",color:"#fff",fontWeight:800,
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
          <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
            border:`1.5px solid ${col}`,borderTop:"none"}}>
            <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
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
                ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
                : [hint])
              const many=parts.length>1
              const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
              return <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                  transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                  style={{flexShrink:0,marginTop:"-0.3rem"}}>
                  <Coach mood="thinking" size={58} showBubble={false} autoSpeak={false} dark={dark}/>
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
                      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.23rem",color:pal.ink,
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
  return <div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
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
    <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question lives in here
        too, in a block of its own: it is part of the ask, it arrives with the
        ask, and nothing is withheld while a voice finishes. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="ag2d-mcq"/>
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
        const isCorrectPick=isSelected&&i===newCorrect
        const isWrongPick=isSelected&&i!==newCorrect
        const dimmed=sel!==null&&!isSelected&&!ok
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)";brd="#A32D2D";txt="#A32D2D";fw=800;sh="0 6px 20px rgba(163,45,45,0.22)"}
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
          style={{background:bg,border:`2px solid ${brd}`,borderRadius:15,padding:"0.95rem 1.05rem",
            textAlign:"left",color:txt,fontSize:"1.18rem",fontWeight:fw,cursor:ok?"default":"pointer",
            display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
            lineHeight:1.4,boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}80`}`,
            color:(isCorrectPick||isWrongPick)?"#fff":hue}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}><Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/></div>
      {/* The point leads, on right and wrong alike; the working still waits
          for a correct pick, because this question can be re-answered and the
          working would hand the answer over. */}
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
function NumQInner({onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic="Put it to work",accent,coachTip,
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
  return <div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, above the banner. */}
    <CoachBridge dark={dark} bridge={bridge} answered={res!==null}/>
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* Pi's read of the question sits inside the card, under a hairline,
        arriving with the ask instead of as a second spoken block. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="ag2d-numq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {res===true?"Solved":res===false?"Try another":"Type your answer"}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"flex",gap:"0.6rem"}}>
      <input value={val} onChange={e=>{if(res===true)return;setVal(e.target.value);setRes(null)}}
        onKeyDown={e=>e.key==="Enter"&&check()} disabled={res===true} autoFocus placeholder="Type your answer..."
        style={{flex:1,padding:"0.75rem 1.1rem",borderRadius:12,
          border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
          background:pal.card,color:pal.ink,fontSize:"1.1rem",fontFamily:"'DM Mono',monospace",outline:"none"}}/>
      <motion.button whileHover={res===true?{}:{scale:1.04,boxShadow:`0 6px 18px ${col}33`}}
        whileTap={res===true?{}:{scale:0.97}} onClick={check}
        style={{background:col,border:"none",borderRadius:12,padding:"0.75rem 1.5rem",color:"#fff",
          fontSize:"1rem",fontWeight:700,cursor:res===true?"default":"pointer",opacity:res===true?0.6:1}}>Check</motion.button>
    </div>
    <AnimatePresence>{res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
        boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}><Coach mood={res?"correct":"wrong"} message={reaction||(res?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/></div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      {res?<ExplainPanel dark={dark}>{explanation}</ExplainPanel>
        :<div style={{marginTop:"0.9rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>No working yet. It would just hand you the answer. Try another.</div>}
    </motion.div>}</AnimatePresence>
  </div>
}

// Custom drag-based slider: rounded filled track, larger thumb. No native
// <input type="range">.
function RangeSlider({value,min,max,step=1,onChange,color,dark}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const pct=Math.max(0,Math.min(100,(value-min)/(max-min)*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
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
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{
        position:"relative",width:"100%",height:30,borderRadius:15,outline:"none",
        cursor:dragging?"grabbing":"pointer",touchAction:"none",
        background:`linear-gradient(to right, ${color} 0%, ${color} ${pct}%, ${trackBg} ${pct}%, ${trackBg} 100%)`,
      }}>
      <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{
          position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",
          background:color,border:`3px solid ${dark?"#1a1510":"#ffffff"}`,
          boxShadow:"0 2px 8px rgba(0,0,0,0.35)",transform:"translate(-50%,-50%)",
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
function AG_S0({next,dark}){
  const pal=P(dark)
  const gridLine = dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)"
  const axisLine = dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.15)"
  // The right-hand pin sits at 76%, not 83%: its label is centred on the
  // point, so the longest of the three runs off the panel's right edge at
  // phone width and is cut by the card's overflow:hidden. 76% keeps all three
  // labels inside the frame without moving the pins on top of the centre
  // card.
  const PINS=[
    {icon:"🗺️",label:"Maps & GPS",coord:"(41.4, 2.2)",x:17,y:22},
    {icon:"🎮",label:"Video game worlds",coord:"(120, 340)",x:76,y:26},
    {icon:"🌉",label:"Bridge cables",coord:"(x, −0.02x²)",x:23,y:80},
  ]
  const BUILD=[
    {icon:"📏",text:"Distance & midpoints from coordinates alone"},
    {icon:"📈",text:"One line, three formulas, and when to use each"},
    {icon:"🔮",text:"Spot circles, ellipses, parabolas, hyperbolas on sight"},
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every idea in here, you are going to find yourself. That is the deal." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Before we touch anything</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.95rem"}}>
        What even is analytic geometry?
      </div>
    </motion.div>

    {/* The map: a coordinate grid with every idea pinned to a spot on it,
        connected by route lines converging on the core concept, instead of
        three cards, one big card, three more cards. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.1,duration:0.5}}
      style={{position:"relative",width:"100%",minHeight:340,borderRadius:18,overflow:"hidden",
        marginBottom:"1rem",border:`1.5px solid ${pal.bdr}`,
        background:dark?"#14110d":"#fdfcf7",
        backgroundImage:`linear-gradient(${gridLine} 1px, transparent 1px), linear-gradient(90deg, ${gridLine} 1px, transparent 1px)`,
        backgroundSize:"11% 11%"}}>

      {/* axes, like a map's fold lines */}
      <div style={{position:"absolute",left:0,right:0,top:"50%",height:1,background:axisLine}}/>
      <div style={{position:"absolute",top:0,bottom:0,left:"50%",width:1,background:axisLine}}/>

      {/* route lines: every example reports back to the same idea */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{position:"absolute",inset:0,width:"100%",height:"100%"}}>
        {PINS.map((p,i)=>(
          <motion.line key={p.label} x1={p.x} y1={p.y} x2={50} y2={47}
            stroke={pal.sand} strokeWidth={0.5} strokeDasharray="2,2" opacity={0.7}
            initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.5+i*0.15,duration:0.6}}/>
        ))}
      </svg>

      {/* the core concept, planted dead center like a capital city */}
      <motion.div initial={{opacity:0,scale:0.6}} animate={{opacity:1,scale:1}}
        transition={{delay:0.35,type:"spring",stiffness:260}}
        style={{position:"absolute",left:"50%",top:"47%",transform:"translate(-50%,-50%)",
          textAlign:"center",zIndex:2,width:"min(78%, 15rem)"}}>
        <div style={{display:"inline-block",padding:"0.85rem 1.3rem",borderRadius:14,
          background:dark?`linear-gradient(135deg, ${pal.warm}30 0%, #1a1510 75%)`:`linear-gradient(135deg, ${pal.warm}22 0%, #fffdf8 75%)`,
          border:`2px solid ${pal.warm}80`,boxShadow:`0 0 0 5px ${pal.warm}16, 0 8px 22px rgba(0,0,0,0.18)`}}>
          {/* The idea the whole module rests on, at hero weight. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,6.6vw,1.95rem)",color:pal.ink,fontWeight:800,letterSpacing:"-0.02em",whiteSpace:"nowrap",lineHeight:1.15}}>
            point = <span style={{color:pal.warmT}}>(x, y)</span>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,marginTop:"0.4rem",lineHeight:1.35}}>
            geometry becomes algebra
          </div>
        </div>
      </motion.div>

      {/* the real-world examples, pinned like map markers */}
      {PINS.map((p,i)=>(
        <motion.div key={p.label}
          initial={{opacity:0,y:-14}} animate={{opacity:1,y:0}}
          transition={{delay:0.7+i*0.15,type:"spring",stiffness:280}}
          style={{position:"absolute",left:`${p.x}%`,top:`${p.y}%`,transform:"translate(-50%,-100%)",
            display:"flex",flexDirection:"column",alignItems:"center",zIndex:2}}>
          <div style={{width:"2.4rem",height:"2.4rem",borderRadius:"50% 50% 50% 0",
            transform:"rotate(-45deg)",display:"flex",alignItems:"center",justifyContent:"center",
            background:pal.card,border:`1.5px solid ${pal.warm}`,
            boxShadow:dark?"0 3px 12px rgba(0,0,0,0.45)":"0 3px 10px rgba(0,0,0,0.15)",
            marginBottom:"0.3rem"}}>
            <span style={{transform:"rotate(45deg)",fontSize:"1.05rem"}}>{p.icon}</span>
          </div>
          <div style={{fontSize:"0.9rem",color:pal.ink,fontWeight:700,textAlign:"center",lineHeight:1.2,
            background:dark?"rgba(20,17,13,0.8)":"rgba(253,252,247,0.85)",padding:"0.05rem 0.35rem",borderRadius:6}}>
            {p.label}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sandT,marginTop:"0.12rem"}}>
            {p.coord}
          </div>
        </motion.div>
      ))}
    </motion.div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.4}}
      style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,marginBottom:"1.1rem",lineHeight:1.6}}>
      Three maps with nothing in common, and <strong style={{color:pal.warmT}}>coordinates</strong> read all three.
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.55}}
      style={{marginBottom:"1.1rem"}}>
      {/* One paragraph carrying a historical note plus three separate
          consequences reads as one lump. Lead line, then a card per
          consequence: same claims, one idea at a time. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
        In 1637 Descartes noticed that once you nail down a grid, every shape can be
        written as an equation in x and y. Every shape.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr",gap:"0.45rem"}}>
        {[
          {col:pal.warm,was:"Distance",now:"becomes Pythagoras"},
          {col:pal.sage,was:"A line",now:"becomes a formula you can rearrange"},
          {col:pal.sand,was:"A curve",now:"becomes something you can compute, not just draw"},
        ].map(({col,was,now})=>(
          <div key={was} style={{display:"flex",alignItems:"baseline",gap:"0.6rem",
            borderRadius:11,padding:"0.55rem 0.85rem",
            border:`1.5px solid ${col}66`,background:dark?`${col}10`:`${col}09`}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,color:col,flexShrink:0}}>{was}</span>
            <span style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5}}>{now}</span>
          </div>
        ))}
      </div>
    </motion.div>

    {/* What is ahead: a small legend, like the key in a map's corner */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.7}}
      style={{borderRadius:14,border:`1.5px dashed ${pal.bdr}`,padding:"0.9rem 1.1rem",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sandT,fontWeight:800,
        textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
        Map key: where we're headed
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {BUILD.map((c,i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
            <span style={{fontSize:"1.15rem",width:"1.5rem",textAlign:"center",flexShrink:0}}>{c.icon}</span>
            <span style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.45}}>{c.text}</span>
          </div>
        ))}
      </div>
    </motion.div>

    {/* "Every idea here starts with you dragging something" is not true of
        six of the eight slides, which step, open and switch rather than drag.
        A promise the module then breaks is worse than no promise, so this
        line names only the part that is kept everywhere. */}
    <div style={{textAlign:"center",fontSize:"1.05rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.4rem"}}>
      No lectures. Every idea here starts with something you do to it.
    </div>

    <Next dark={dark} onClick={next} label="Put two points on a grid →"/>
  </>
}

// ── S1: Coordinates & distance ───────────────────────────────────────────────
function AG_S1({next,dark}){
  const pal=P(dark)
  const[a,setA]=useState([1,4])
  const[b,setB]=useState([5,2])
  const[dragging,setDragging]=useState(null) // 'A' | 'B' | null
  // The affordance is visual: both handles breathe until the first drag, so
  // no sentence has to say which dots are grabbable.
  const[touchedPt,setTouchedPt]=useState(false)
  const svgRef=useRef(null)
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

  // Special triangle detection. Nothing here computes a slope or a
  // right-angle flag: neither is read anywhere on this slide.
  const is345=Math.abs(dist-5)<0.05&&((Math.abs(dx)===3&&Math.abs(dy)===4)||(Math.abs(dx)===4&&Math.abs(dy)===3))

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Distance between two points is Pythagoras wearing a different hat." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Analytic Geometry</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          In 1637 Descartes had one idea, and mathematics never went back.
        </div>
        {/* The drag instruction is a pill on the grid below, not the last
            sentence of a teaching paragraph. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          Give every point two numbers and every shape becomes an equation.
          Distance? Pythagoras. Midpoint? Average the coordinates. Slope? Rise over run.
        </div>
      </div>

      {/* Three formulas, typographic */}
      <div style={{display:"flex",flexDirection:"column",gap:0,marginBottom:"1rem"}}>
        {[
          {col:pal.warm,sym:"d = √(Δx² + Δy²)",idea:"Distance: Pythagoras on the gap between the coordinates. The diagram below builds it live, right triangle and all."},
          {col:pal.sage,sym:"M = ((x₁+x₂)/2, (y₁+y₂)/2)",idea:`Midpoint: not a new idea, just an old one done twice. Halfway between two numbers is their average, so halfway between ${a[0]} and ${b[0]} is (${a[0]}+${b[0]})/2 = ${mx}. Do that separately for x and for y and you land exactly on M, the dot on the grid below.`},
          {col:"#7050d0",sym:"m = Δy / Δx",idea:"Slope: rise over run, in that order. Zero means flat, undefined means straight up."},
        ].map(({col,sym,idea},i)=>(
          <div key={i} style={{padding:"0.75rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* The formula is the object each row is about. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",color:col,fontWeight:800,marginBottom:"0.3rem",letterSpacing:"-0.01em"}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{idea}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {!touchedPt&&(
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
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
      <div style={{
        background:dark?"linear-gradient(135deg,#1a1208,#2e1a08)":"linear-gradient(135deg,#7a3010,#b04820)",
        padding:"0.85rem 1.2rem 0"}}>

        {/* Row 1: coordinates of A and B */}
        <div style={{display:"flex",gap:"0.5rem",alignItems:"stretch",marginBottom:"0.7rem"}}>
          {/* Point A */}
          <div style={{flex:1,background:"rgba(0,0,0,0.18)",borderRadius:10,
            padding:"0.55rem 0.8rem",border:"1.5px solid rgba(212,112,58,0.5)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700,
              color:"rgba(255,255,255,0.68)",marginBottom:"0.22rem",letterSpacing:"0.1em"}}>
              POINT A
            </div>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"baseline"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"rgba(255,255,255,0.6)"}}>x</div>
                <motion.div key={`ax${a[0]}`} initial={{scale:1.35,color:"#ffcc88"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
                  {a[0]}
                </motion.div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:"rgba(255,255,255,0.4)",alignSelf:"center"}}>·</div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"rgba(255,255,255,0.6)"}}>y</div>
                <motion.div key={`ay${a[1]}`} initial={{scale:1.35,color:"#ffcc88"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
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
              background:"rgba(0,0,0,0.25)",borderRadius:10,
              padding:"0.4rem 0.7rem",border:"2px solid rgba(255,255,255,0.35)",
              textAlign:"center",minWidth:56}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
                color:"rgba(255,255,255,0.65)",letterSpacing:"0.1em",marginBottom:"0.15rem"}}>dist</div>
              <motion.div key={`d${dist.toFixed(1)}`}
                initial={{scale:1.3,color:"#ffe066"}} animate={{scale:1,color:"#fff"}}
                transition={{duration:0.3}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
                  lineHeight:1,color:"#fff"}}>
                {dist.toFixed(2)}
              </motion.div>
            </div>
            <div style={{width:1,flex:1,background:"rgba(255,255,255,0.12)"}}/>
          </div>

          {/* Point B */}
          <div style={{flex:1,background:"rgba(0,0,0,0.18)",borderRadius:10,
            padding:"0.55rem 0.8rem",border:"1.5px solid rgba(112,80,208,0.5)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700,
              color:"rgba(255,255,255,0.68)",marginBottom:"0.22rem",letterSpacing:"0.1em"}}>
              POINT B
            </div>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"baseline"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"rgba(255,255,255,0.6)"}}>x</div>
                <motion.div key={`bx${b[0]}`} initial={{scale:1.35,color:"#c8a8ff"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
                  {b[0]}
                </motion.div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:"rgba(255,255,255,0.4)",alignSelf:"center"}}>·</div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"rgba(255,255,255,0.6)"}}>y</div>
                <motion.div key={`by${b[1]}`} initial={{scale:1.35,color:"#c8a8ff"}} animate={{scale:1,color:"#fff"}}
                  transition={{duration:0.25}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,lineHeight:1,color:"#fff"}}>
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
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"rgba(255,255,255,0.72)"}}>d =</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"rgba(255,255,255,0.8)"}}>√(</span>
          <motion.span key={`dx2${dx*dx}`}
            initial={{scale:1.25}} animate={{scale:1}} transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,color:"#ffb870"}}>
            {dx*dx}
          </motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"rgba(255,255,255,0.6)"}}>+</span>
          <motion.span key={`dy2${dy*dy}`}
            initial={{scale:1.25}} animate={{scale:1}} transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,color:"#8fd8b8"}}>
            {dy*dy}
          </motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"rgba(255,255,255,0.8)"}}>)</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"rgba(255,255,255,0.6)"}}>= √</span>
          <motion.span key={`sum${dx*dx+dy*dy}`}
            initial={{scale:1.25}} animate={{scale:1}} transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,color:"rgba(255,255,255,0.95)"}}>
            {dx*dx+dy*dy}
          </motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"rgba(255,255,255,0.6)"}}>= </span>
          <motion.span key={`res${dist.toFixed(2)}`}
            initial={{scale:1.2,color:"#ffe066"}} animate={{scale:1,color:"#fff"}} transition={{duration:0.3}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,color:"#fff"}}>
            {dist.toFixed(2)}
          </motion.span>
        </div>
      </div>

      {/* SVG, draggable */}
      <div style={{background:dark?"#110e06":"#fdf8f0",cursor:dragging?"grabbing":"default"}}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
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
            <text key={`x${v}`} x={sx(v)} y={sy(0)+17} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#a09070"} textAnchor="middle">{v}</text>,
            <text key={`y${v}`} x={sx(0)-9} y={sy(v)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#a09070"} textAnchor="end">{v}</text>,
          ])}

          {/* Right-angle helper lines (dashed) */}
          <line x1={sx(a[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(a[1])}
            stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.5}/>
          <line x1={sx(b[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(b[1])}
            stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.5}/>

          {/* Δx and Δy labels */}
          <text x={sx((a[0]+b[0])/2)} y={sy(a[1])+(a[1]>b[1]?14:-6)}
            fontSize={19} fontFamily="DM Mono" fill={pal.warm} textAnchor="middle" fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
            Δx={dx}
          </text>
          <text x={sx(b[0])+(b[0]<4?14:-14)} y={sy((a[1]+b[1])/2)+4}
            fontSize={19} fontFamily="DM Mono" fill={pal.sage}
            textAnchor={b[0]<4?"start":"end"} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
            Δy={dy}
          </text>

          {/* Line AB */}
          <line x1={sx(a[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(b[1])}
            stroke="#7050d0" strokeWidth={2.5} opacity={0.8}/>

          {/* Midpoint. Sage already means Δy on this grid, so the midpoint
              takes sand, and every M value in the text below is tinted sand
              to match this dot. */}
          <circle cx={sx(mx)} cy={sy(my)} r={6}
            fill={pal.sand} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
          <text x={sx(mx)+11} y={sy(my)-7} fontSize={16} fontFamily="DM Mono"
            fill={pal.sand} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">M</text>

          {/* 345 badge */}
          {is345&&<>
            <rect x={sx(mx)-30} y={sy(my)+10} width={60} height={20} rx={5}
              fill={pal.sage} opacity={0.95}/>
            <text x={sx(mx)} y={sy(my)+24} fontSize={13} fontFamily="DM Mono"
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
            style={{cursor:"grab",transition:"r 0.1s"}}/>
          <text x={sx(a[0])} y={sy(a[1])-15} fontSize={16} fontFamily="Fraunces,serif"
            fill={pal.warm} textAnchor="middle" fontWeight={700}>A</text>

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
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          {dx===0&&dy===0&&"A and B are the same point, so distance is 0."}
          {dx===0&&dy!==0&&<>Vertical line, so slope is undefined: Δx=0 means division by zero.</>}
          {dy===0&&dx!==0&&<>Horizontal line, so slope is exactly 0. No rise at all.</>}
          {is345&&<><strong style={{color:pal.sageT}}>3-4-5 Pythagorean triple.</strong> d=√(9+16)=√25=5. Midpoint M sits at (<strong style={{color:pal.sandT}}>{mx}</strong>, <strong style={{color:pal.sandT}}>{my}</strong>): average the x's, average the y's.</>}
          {!is345&&dx!==0&&dy!==0&&<>d = √({dx*dx}+{dy*dy}) = <strong style={{color:pal.warmT}}>{dist.toFixed(3)}</strong>. Pythagoras on coordinates. Midpoint M = (<strong style={{color:pal.sandT}}>{mx}</strong>, <strong style={{color:pal.sandT}}>{my}</strong>), just the average of the two x's and the average of the two y's.</>}
        </motion.div>
      </div>
    </motion.div>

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
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        The idea the whole module rests on
      </div>
      <div style={{padding:"1.1rem 1.25rem",
        background:dark?"rgba(112,80,208,0.09)":"rgba(112,80,208,0.05)"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.85rem"}}>
          A <b style={{color:"#7050d0",fontWeight:800}}>dictionary</b> between two languages that had
          nothing to say to each other.
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"0.6rem",
          marginBottom:"0.85rem"}}>
          {[
            {col:pal.warm,side:"Shape",ex:["a point","a line","a circle"],note:"things you draw"},
            {col:pal.sage,side:"Equation",ex:["a pair of numbers","y = mx + b","x² + y² = r²"],note:"things you compute with"},
          ].map(({col,side,ex,note})=>(
            <div key={side} style={{borderRadius:13,padding:"0.85rem 1rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                letterSpacing:"0.09em",textTransform:"uppercase",color:col}}>{side}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
                lineHeight:1.75,marginTop:"0.35rem"}}>
                {ex.map((e,i)=><div key={i}>{e}</div>)}
              </div>
              <div style={{fontSize:"1.02rem",color:pal.ink2,marginTop:"0.35rem"}}>{note}</div>
            </div>
          ))}
        </div>

        <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
          Once a shape has an equation, a question about the shape becomes a question about{" "}
          <b style={{color:"#7050d0",fontWeight:800}}>numbers</b>, and numbers can be pushed around by
          rules. That is why the formulas above are not three facts to collect: they are the first three
          entries in a dictionary you keep extending for the rest of this module.
        </div>

        {/* The distance formula, made inevitable by the triangle already on
            screen. */}
        <div style={{borderRadius:13,padding:"0.9rem 1.05rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
            The first entry, and why it is forced
          </div>
          <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
            Look back at the two dashed segments on the grid. They meet at a right angle, and the line AB
            is their <b style={{color:pal.warmT,fontWeight:800}}>hypotenuse</b>. There is nothing else the
            distance could be.
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
            color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em"}}>
            d² = <span style={{color:pal.warmT}}>Δx</span>² + <span style={{color:pal.sageT}}>Δy</span>²
          </div>
          <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.55rem"}}>
            Reach for it whenever a question mentions how far, how long, or a radius. It is the only tool
            here that turns two points into a single number.
          </div>
        </div>
      </div>
    </motion.div>

    {/* The two coordinate pairs are the only content in a three-line
        paragraph of stage directions, so they are tappable presets and the
        prose is gone. */}
    <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>Land it on a whole number</span>
      {/* Only presets that fit inside this grid's 0..7 range: parking B at
          (5,12) would put the handle off the visible canvas. The 5-12-13 case
          is the question's job instead. */}
      {/* "3-4-5" and "3-4-5 again" name a fact, not an action, so neither
          label tells the reader that tapping it moves the two handles. Both
          say what the tap DOES, and the second one carries the point the row
          exists to make. */}
      {[[[0,0],[3,4],"Snap to 3-4-5"],[[1,1],[4,5],"Shift it, still 3-4-5"]].map(([pa,pb,lbl])=>(
        <motion.button key={lbl} whileHover={{y:-2,scale:1.04}} whileTap={{scale:0.96}}
          onClick={()=>{setA(pa);setB(pb);setTouchedPt(true);playSound("correct")}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,cursor:"pointer",
            color:"#7050d0",background:dark?"rgba(112,80,208,0.16)":"rgba(112,80,208,0.09)",
            border:"1.5px solid #7050d0",borderRadius:20,padding:"0.35rem 0.95rem"}}>
          {lbl}
        </motion.button>
      ))}
      <span style={{fontSize:"1.08rem",color:pal.ink2}}>
        the gaps decide the answer, not where the pair sits
      </span>
    </div>

    {/* `work`: this is the first time the distance formula leaves the
        playground and has to stand on its own. The ask is its own closing
        line, so the last thing read is the question rather than a coordinate
        pair. */}
    <NumQ dark={dark} topic="Two points into one number" accent={pal.warm} flavour="work"
      /* The pointer is the whole bridge. Narrating back to the reader what
         they have just spent a minute doing is throat-clearing and is not
         here. */
      bridge="This pair sits well off the grid, so the right triangle has to go up in your head."
      coachTip="Both gaps are squared and added before any root is taken; rooting each one separately gives 5 + 12, the walk along the legs rather than the direct line."
      q={<>Take <b style={{color:pal.warmT,fontWeight:800}}>A = (0, 0)</b> and{" "}
        <b style={{color:"#7050d0",fontWeight:800}}>B = (5, 12)</b>.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          How far apart are they?
        </span></>}
      answer="13"
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>The two points give the legs directly: Δx = <strong>5</strong> across, Δy = <strong>12</strong> up.</>,
          <>Square and add before anything else: 25 + 144 = <strong>169</strong>.</>,
          <>Only now the root, and d = <strong>13</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Why it came out whole">
          5, 12 and 13 is a Pythagorean triple, exactly like 3-4-5. Most pairs of points
          give an ugly root, so a tidy answer usually means you landed on one of these.
        </ExNote>
      </>}
      takeaway={<>Distance is never negative and never smaller than either leg on its own. If your answer breaks either of those, you added before squaring.</>}
      hint="Draw the right triangle the two points make: one leg flat, one leg upright. Ask what each leg measures, and then which side of that triangle the distance actually is."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        13. Two numbers per point is all it takes to make geometry computable.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="d=√(Δx²+Δy²) · M=average coords · m=Δy/Δx"/>
      <Next dark={dark} onClick={next}/>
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
  const isVert=dx===0
  const m=isVert?null:dy/dx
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
  const mainPts=isVert?clipLine(null,null,p1[0]):clipLine(m,b)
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
      eq:isVert?`x = ${p1[0]}`:`y = ${mStr}x${bSign}${bAbs}`,
      why:<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Take point-slope and choose the y-intercept itself as the known point, so (x₁, y₁) = <strong>(0, b)</strong>.</>,
          <>That gives y − b = m(x − 0), and it tidies straight down to <strong>y = mx + b</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="When to reach for it">
          Slope and y-intercept both sit in plain sight, so this is the form you want when the job
          is to <strong>draw the line</strong>.
        </ExNote>
      </>},
    ps:{label:"Point-slope",tag:"y − y₁ = m(x − x₁)",col:pal.sage,
      eq:isVert?`x = ${p1[0]}`:`y − ${p1[1]} = ${mStr}(x − ${p1[0]})`,
      why:<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Pick any point (x, y) that lies on the line, alongside the known point (x₁, y₁).</>,
          <>Being the same straight line forces one thing: <strong>(y − y₁)/(x − x₁) = m</strong>.</>,
          <>Clear the fraction by multiplying through by (x − x₁), and the form falls out: <strong>y − y₁ = m(x − x₁)</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Nothing to memorize">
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
      eq:isVert?`x = ${p1[0]}`:`${neg(-mr)}x + y = ${neg(br)}`,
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

  // Contextual insight based on slope value
  const slopeInsight=(()=>{
    if(isVert)return"Straight up, so there is no slope to report. m=Δy/Δx with Δx=0, and nothing divides by zero."
    if(mr===0)return"Dead flat, slope 0. Walk as far right as you like and y never hears about it."
    if(mr===1)return"Slope 1, the 45° diagonal. One step right, one step up. Rise and run are the same length."
    if(mr===-1)return"Slope −1, the same 45° diagonal going the other way. One step right, one step down."
    if(mr>0)return`Slope ${mStr}: for every 1 step right, y rises by ${mStr}. Positive means it climbs left to right.`
    return`Slope ${mStr}: for every 1 step right, y drops by ${Math.abs(mr)}. Negative means it falls left to right.`
  })()

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One line, three costumes, and all three rewrite themselves as you drag." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Lines</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          One line. Three algebraic faces.
        </div>
        {/* The drag instruction is a pill on the playground. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
          Same geometry every time. Each form puts one thing in plain sight and
          keeps the other two quiet.
        </div>
      </div>
    </motion.div>

    {!touchedLinePt&&(
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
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
        transition={{duration:0.35}} style={{padding:"0.9rem 1.2rem 0"}}>

        {/* Tag + equation */}
        <div style={{marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:"rgba(255,255,255,0.6)",letterSpacing:"0.12em",marginBottom:"0.35rem"}}>
            {cur.tag}
          </div>
          {/* The equation is the thing this slide is about, so it is the
              biggest thing in the card. */}
          <motion.div key={cur.eq} initial={{opacity:0,scale:1.12}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:340,damping:22}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2.25rem",
              color:"#fff",fontWeight:800,lineHeight:1.12,letterSpacing:"-0.02em"}}>
            {cur.eq}
          </motion.div>
        </div>

        {/* Three form tabs */}
        <div style={{display:"flex",gap:"0.25rem"}}>
          {Object.entries(forms).map(([key,{label,col}])=>(
            <button key={key} onClick={()=>setForm(key)}
              style={{flex:1,padding:"0.5rem 0.3rem",border:"none",cursor:"pointer",
                borderRadius:"8px 8px 0 0",textAlign:"center",
                background:form===key?"rgba(255,255,255,0.13)":"rgba(0,0,0,0.18)",
                borderBottom:form===key?`3px solid ${col}`:"3px solid transparent",
                transition:"all 0.18s"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                color:form===key?"#fff":"rgba(255,255,255,0.55)",
                fontWeight:form===key?800:600}}>{label}</div>
            </button>
          ))}
        </div>
      </motion.div>

      {/* SVG */}
      <div style={{background:dark?"#0d110a":"#f0f6ec"}}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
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
          {[1,2,3,4,5,6,7,8,9].map(v=>[
            <text key={`x${v}`} x={sx(v)} y={sy(0)+16} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#6a8060":"#8aaa70"} textAnchor="middle">{v}</text>,
            <text key={`y${v}`} x={sx(0)-8} y={sy(v)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#6a8060":"#8aaa70"} textAnchor="end">{v}</text>,
          ])}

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
              stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={3} paintOrder="stroke">Δx={dx}</text>
            <text x={sx(p2[0])+(p2[0]>=5?-13:13)} y={sy((p1[1]+p2[1])/2)+4}
              fontSize={18} fontFamily="DM Mono" fill={pal.sage}
              textAnchor={p2[0]>=5?"end":"start"} fontWeight="bold"
              stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={3} paintOrder="stroke">Δy={dy}</text>
          </>}

          {/* y-intercept dot */}
          {!isVert&&br!==null&&br>=0&&br<=GRID&&<>
            <circle cx={sx(0)} cy={sy(br)} r={7}
              fill={pal.warm} stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={2.5}/>
            <text x={sx(0)+13} y={sy(br)-8} fontSize={18} fontFamily="DM Mono"
              fill={pal.warm} fontWeight="bold"
              stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={3} paintOrder="stroke">b={br}</text>
          </>}

          {/* Draggable points */}
          {[['p1',p1,pal.warm],['p2',p2,"#7050d0"]].map(([key,pt,col])=>(
            <g key={key} style={{cursor:"grab"}} onPointerDown={e=>onPtrDown(e,key)}>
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
              <text x={sx(pt[0])} y={sy(pt[1])-16} fontSize={17} fontFamily="DM Mono"
                fill={col} textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0d110a":"#f0f6ec"} strokeWidth={3} paintOrder="stroke">({pt[0]},{pt[1]})</text>
            </g>
          ))}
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
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              color:cur.col,fontWeight:800,marginBottom:"0.08rem"}}>slope m</div>
            <motion.div key={mStr} initial={{scale:1.3,color:cur.col}} animate={{scale:1}}
              transition={{duration:0.2}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,color:pal.ink}}>
              {mStr}
            </motion.div>
          </div>
          {!isVert&&<div style={{textAlign:"center",minWidth:50,padding:"0.4rem 0.7rem",borderRadius:9,
            background:dark?`${pal.warm}12`:`${pal.warm}09`,border:`1.5px solid ${pal.warm}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              color:pal.warmT,fontWeight:800,marginBottom:"0.08rem"}}>y-int b</div>
            <motion.div key={br} initial={{scale:1.3}} animate={{scale:1}} transition={{duration:0.2}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,color:pal.ink}}>
              {br}
            </motion.div>
          </div>}
          <div style={{flex:1,fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
            color:pal.ink2,lineHeight:1.55}}>
            {!isVert&&<motion.span key={`${dy}${dx}`}
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.2}}>
              m = <span style={{color:pal.sageT}}>Δy</span>/<span style={{color:pal.warmT}}>Δx</span>
              {" "}= <span style={{color:pal.sageT}}>{dy}</span>/<span style={{color:pal.warmT}}>{dx}</span>
              {" "}= <strong style={{color:cur.col}}>{mStr}</strong>
            </motion.span>}
            {isVert&&<span style={{color:pal.ink2}}>Δx = 0, so m is undefined</span>}
          </div>
        </div>

        {/* Row 2: what this slope means (contextual) */}
        <div style={{padding:"0.65rem 1.2rem",
          borderBottom:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.06)"}`}}>
          <motion.div key={slopeInsight} initial={{opacity:0,x:4}} animate={{opacity:1,x:0}}
            transition={{duration:0.22}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
            {slopeInsight}
          </motion.div>
        </div>

        {/* Row 3: current form explanation */}
        <div style={{padding:"0.65rem 1.2rem",
          borderBottom:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.06)"}`}}>
          <motion.div key={form} initial={{opacity:0,x:4}} animate={{opacity:1,x:0}}
            transition={{duration:0.22}}
            style={{display:"flex",gap:"0.7rem",alignItems:"flex-start"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
              color:cur.col,fontWeight:800,padding:"0.24rem 0.65rem",borderRadius:6,
              background:dark?`${cur.col}18`:`${cur.col}0c`,flexShrink:0,marginTop:"0.1rem"}}>
              {cur.label}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.7}}>{cur.why}</div>
          </motion.div>
        </div>

        {/* Row 4: perpendicular */}
        {!isVert&&mPerp!==null&&<div style={{padding:"0.6rem 1.2rem",
          display:"flex",alignItems:"center",gap:"0.8rem"}}>
          {/* Only one `border` is declared in this style object: a second one
              silently wins and leaves the first as noise. The coloured border
              is the one that says whether ⊥ is on. */}
          <button onClick={()=>setShowPerp(v=>!v)}
            style={{padding:"0.35rem 0.9rem",borderRadius:8,cursor:"pointer",
              background:showPerp?"#c03050":"transparent",
              border:`1.5px solid ${showPerp?"#c03050":"rgba(192,48,80,0.35)"}`,
              color:showPerp?"#fff":"#c03050",
              fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              transition:"all 0.18s",flexShrink:0}}>
            {/* The label says a second line appears on the grid. "⊥ perp."
                names a symbol, not an action. */}
            {showPerp?"Hide ⊥ line":"Show ⊥ line"}
          </button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
            {/* The perpendicular slope is exactly −Δx/Δy, so this line says
                where the −1 comes from: the two gaps cancel. Multiplying the
                two DISPLAYED slopes, both already rounded to 2dp, prints
                readouts such as "0.22 × −4.5 = −0.99 (= −1 ✓)", which
                contradicts its own tick in the same breath. The card further
                down draws the same argument in full. */}
            {showPerp
              ?<>Perp. slope = −Δx/Δy = <strong style={{color:"#c03050"}}>{mPerp}</strong>
                {" · "}multiply it by m and the Δy cancels the Δy, the Δx cancels the Δx,
                and only the <strong style={{color:"#c03050"}}>minus</strong> is left</>
              :"Perpendicular: slope flips sign and inverts. m₁ × m₂ = −1."}
          </div>
        </div>}
      </div>
    </motion.div>

    {/* ── Three-form comparison, typographic, no cards ── */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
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
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:col,fontWeight:800,marginBottom:"0.22rem",
              textTransform:"uppercase",letterSpacing:"0.06em"}}>{tag}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.22rem",
              color:col,fontWeight:800}}>{eq}</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.6,paddingTop:"0.15rem"}}>{note}</div>
        </div>
      ))}
      {isVert&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,padding:"0.5rem 0",lineHeight:1.7}}>
        You have just broken two of the three forms. There is no m to put in{" "}
        <b style={{color:pal.warm,fontWeight:800}}>y = mx + b</b> or in{" "}
        <b style={{color:pal.sage,fontWeight:800}}>y − y₁ = m(x − x₁)</b>, so only{" "}
        <b style={{color:"#7050d0",fontWeight:800}}>standard form</b> survives, as x = {p1[0]}.
        Move a point back off the vertical to get all three again.
      </div>}
    </div>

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
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        Why perpendicular slopes multiply to −1
      </div>
      <div style={{padding:"1.05rem 1.2rem",background:dark?"rgba(192,48,80,0.08)":"rgba(192,48,80,0.045)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.42,marginBottom:"0.8rem"}}>
          Turn the slope triangle a <b style={{color:"#c03050",fontWeight:800}}>quarter turn</b> and read
          it again.
        </div>

        <svg viewBox="0 0 280 150" width="100%" style={{display:"block",maxWidth:330,margin:"0 auto 0.75rem"}}>
          {/* original triangle: run 3 across, rise 2 up */}
          <line x1={20} y1={120} x2={95} y2={120} stroke={pal.warm} strokeWidth={3}/>
          <line x1={95} y1={120} x2={95} y2={70} stroke={pal.sage} strokeWidth={3}/>
          <line x1={20} y1={120} x2={95} y2={70} stroke={pal.ink2} strokeWidth={2.5}/>
          <text x={57} y={137} fontSize={15} fontFamily="DM Mono" fill={pal.warm} textAnchor="middle" fontWeight="bold">run</text>
          <text x={103} y={99} fontSize={15} fontFamily="DM Mono" fill={pal.sage} fontWeight="bold">rise</text>

          {/* the turn */}
          <path d="M 130 95 Q 152 78 174 95" fill="none" stroke="#c03050" strokeWidth={2.5}/>
          <polygon points="174,95 166,89 168,99" fill="#c03050"/>
          <text x={152} y={72} fontSize={14} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight="bold">90°</text>

          {/* rotated triangle: run 2 across, rise 3 DOWN */}
          <line x1={200} y1={55} x2={250} y2={55} stroke={pal.sage} strokeWidth={3}/>
          <line x1={250} y1={55} x2={250} y2={130} stroke={pal.warm} strokeWidth={3}/>
          <line x1={200} y1={55} x2={250} y2={130} stroke={pal.ink2} strokeWidth={2.5}/>
          <text x={225} y={48} fontSize={15} fontFamily="DM Mono" fill={pal.sage} textAnchor="middle" fontWeight="bold">run</text>
          <text x={256} y={97} fontSize={15} fontFamily="DM Mono" fill={pal.warm} fontWeight="bold">rise</text>
          <text x={225} y={146} fontSize={12} fontFamily="Fraunces,serif" fill={dark?"#8a7a58":"#a09070"}
            textAnchor="middle">same two lengths, swapped, one now downward</text>
        </svg>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.75rem"}}>
          {[
            {lab:"Original",eq:<>m₁ = <span style={{color:pal.sageT}}>rise</span> / <span style={{color:pal.warmT}}>run</span></>},
            {lab:"Turned 90°",eq:<>m₂ = −<span style={{color:pal.warmT}}>run</span> / <span style={{color:pal.sageT}}>rise</span></>},
          ].map(({lab,eq})=>(
            <div key={lab} style={{borderRadius:11,padding:"0.65rem 0.8rem",textAlign:"center",
              border:"1.5px solid rgba(192,48,80,0.45)",
              background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:pal.ink2}}>{lab}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.ink,marginTop:"0.2rem"}}>{eq}</div>
            </div>
          ))}
        </div>

        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75}}>
          Multiply them and the rise cancels the rise, the run cancels the run, and all that survives is
          the <b style={{color:"#c03050",fontWeight:800}}>minus sign</b> the turn introduced. That is the
          entire content of m₁ · m₂ = −1.
        </div>
        <div style={{marginTop:"0.5rem",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          It also explains the one exception: a horizontal line has no rise to swap in, so its
          perpendicular is vertical and has no slope at all.
        </div>
      </div>
    </div>

    {/* `prove`: the slide has just asserted that two points fix one line and
        no other, and the working checks it by feeding the unused point back
        in. The question is that claim being put to the test. */}
    {/* The bridge names the two ingredients rather than pointing at the grid:
        "already sitting in front of you" is only true until a handle is
        dragged, and dragging is the first thing this slide asks for. The ask
        sits on its own closing line, as on S1. */}
    <MCQ dark={dark} topic="Two points to an equation" accent={pal.sage} flavour="prove"
      bridge="The slide fixed a line from two ingredients: the slope between two points, and then one of those points to pin the height. Nothing else was ever needed, and neither ingredient is an equation."
      coachTip="An equation can pass through one of these points and miss the other, so the substitution that settles it uses the point you did not build from."
      q={<>A line passes through <b style={{color:pal.warmT,fontWeight:800}}>(1, 3)</b> and{" "}
        <b style={{color:"#7050d0",fontWeight:800}}>(4, 9)</b>.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          Which equation is it?
        </span></>}
      /* All four options are equations, so none is pickable on length alone.
         A correct option carrying the whole derivation against three bare
         distractors gives itself away without a symbol being read. The slope
         step and the substitution check are in the ExSteps below, which is
         where working belongs. */
      options={[
        "y = 2x + 1",
        "y = 3x",
        "y = 2x + 3",
        "y = x + 2",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sage} formula="y = 2x + 1"
          caption={<>Everything below collapses into this one line, and it is the only line both points can sit on.</>}/>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Slope before anything else: Δy/Δx = 6/3 = <strong>2</strong>.</>,
          <>Point-slope with (1, 3): y − 3 = 2(x − 1), which tidies to <strong>y = 2x + 1</strong>.</>,
          <>Feed x = 4 back in and it returns <strong>9</strong>, which is exactly where B sits.</>,
        ]}/>
      </>}
      takeaway={<>Two points always fix one line, so you can substitute the point you did not use as a free check. An equation that fails it is wrong no matter how the algebra looked.</>}
      hint="Find the slope from the two coordinate gaps before anything else. Then ask which of the line forms you have been given takes a slope and a single point as its two ingredients."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Three forms, one line. Each was built to show you a different thing, and each hides the rest.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="y=mx+b · y−y₁=m(x−x₁) · parallel: same m · perp: m₁m₂=−1"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function AG_S3({next,dark}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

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
        return <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Subtle grid */}
          {[-1,0,1].map(v=>[
            <line key={`h${v}`} x1={20} y1={cy+r*v} x2={W-20} y2={cy+r*v} stroke="rgba(128,128,128,0.08)" strokeWidth={1}/>,
            <line key={`v${v}`} x1={cx+r*v} y1={16} x2={cx+r*v} y2={H-12} stroke="rgba(128,128,128,0.08)" strokeWidth={1}/>
          ])}
          {/* Axes */}
          <line x1={20} y1={cy} x2={W-20} y2={cy} stroke="rgba(128,128,128,0.2)" strokeWidth={1.5}/>
          <line x1={cx} y1={16} x2={cx} y2={H-12} stroke="rgba(128,128,128,0.2)" strokeWidth={1.5}/>
          {/* Circle */}
          <circle cx={cx} cy={cy} r={r} fill={`${col}12`} stroke={col} strokeWidth={2.5}/>
          {/* Radius */}
          <line x1={cx} y1={cy} x2={cx+r} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.7}/>
          <text x={cx+r/2} y={cy-10} fontSize={17} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight="bold">r</text>
          {/* Centre */}
          <circle cx={cx} cy={cy} r={5} fill={col}/>
          <text x={cx+11} y={cy-9} fontSize={15} fontFamily="Fraunces,serif" fill={col} fontWeight={700}>(h, k)</text>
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
      origin:"Two pins and a slack loop of string: a pencil pulled taut against the loop keeps that sum fixed for you, and traces the curve. Push the same condition through the algebra and it settles into x²/a²+y²/b²=1, where a is the reach along the long axis and b the reach along the short one. Divide each coordinate by its own reach, square, add, and the total is always 1.",
      fact:"Kepler 1609: every planet orbits in an ellipse with the Sun at one focus. This shattered the assumption of perfect circular orbits.",
      real:"Planetary orbits, whispering galleries, lithotripsy (breaking kidney stones with focused sound waves).",
      svg:(col)=>{
        const W=280,H=180,cx=140,cy=92,a=108,b=62
        const c2=Math.sqrt(a*a-b*b)
        return <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <line x1={16} y1={cy} x2={W-16} y2={cy} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          <line x1={cx} y1={14} x2={cx} y2={H-12} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          {/* Ellipse */}
          <ellipse cx={cx} cy={cy} rx={a} ry={b} fill={`${col}10`} stroke={col} strokeWidth={2.5}/>
          {/* Semi-axes */}
          <line x1={cx} y1={cy} x2={cx+a} y2={cy} stroke={col} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.6}/>
          <line x1={cx} y1={cy} x2={cx} y2={cy-b} stroke={col} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.6}/>
          <text x={cx+a/2} y={cy+17} fontSize={17} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight="bold">a</text>
          <text x={cx+11} y={cy-b/2} fontSize={17} fontFamily="DM Mono" fill={col} fontWeight="bold">b</text>
          {/* Foci */}
          {[-1,1].map(s=>(
            <g key={s}>
              <circle cx={cx+s*c2} cy={cy} r={5} fill={col} opacity={0.75}/>
              <text x={cx+s*c2} y={cy+18} fontSize={13} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">F{s>0?'₂':'₁'}</text>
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
            <text x={(px+cx-c2)/2-4} y={(py+cy)/2-6} fontSize={13} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">d₁</text>
            <text x={(px+cx+c2)/2+8} y={(py+cy)/2-2} fontSize={13} fontFamily="DM Mono"
              fill={col} fontWeight="bold">d₂</text>
            {/* The caption names the sum without printing it. (d1+d2) is a
                count of SVG pixels, so "d₁ + d₂ = 216 = 2a" dresses a pixel
                count as a mathematical constant, and at 13px monospace it
                runs about 330px wide inside a 280-wide viewBox, clipped at
                both ends. */}
            <text x={cx} y={H-6} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">d₁ + d₂ = 2a, the same everywhere</text>
          </>})()}
        </svg>
      },
    },
    {
      key:"parabola",col:"#d04808",label:"Parabola",
      formula:"y = ax²  ·  (x−h)² = 4p(y−k)",
      origin:"Set those two distances equal to each other and the algebra collapses straight down to y=ax², with no extra assumptions anywhere: the definition worked out, and nothing else. It is also the only conic whose rule mentions a line, which is what gives it a single focus instead of a matched pair.",
      fact:"Drop a ball, fire a cannon, throw a stone: uniform gravity produces a perfect parabola every time, with no approximation.",
      real:"Projectile motion, satellite dishes, telescope mirrors, suspension bridge cables, car headlights.",
      svg:(col)=>{
        const W=280,H=188,cx=140,base=170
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
        return <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <line x1={cx} y1={14} x2={cx} y2={H-8} stroke="rgba(128,128,128,0.18)" strokeWidth={1.5}/>
          {/* Directrix */}
          <line x1={20} y1={directY} x2={W-20} y2={directY} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" opacity={0.5}/>
          <text x={W-18} y={directY-7} fontSize={13} fontFamily="DM Mono" fill={col} textAnchor="end" opacity={0.9} fontWeight="bold">directrix</text>
          {/* Parabola */}
          <polyline points={pts.join(" ")} fill="none" stroke={col} strokeWidth={3} strokeLinecap="round"/>
          {/* Vertex */}
          <circle cx={cx} cy={base} r={5} fill={col}/>
          <text x={cx+11} y={base-7} fontSize={13} fontFamily="DM Mono" fill={col} fontWeight="bold">vertex</text>
          {/* Focus */}
          <circle cx={cx} cy={focusY} r={5} fill={col} opacity={0.8}/>
          {/* The true focal distance sits the focus close to the vertex, so
              this label goes to the left of the axis rather than crowding
              "vertex" on the right. */}
          <text x={cx-11} y={focusY+4} fontSize={13} fontFamily="DM Mono" fill={col} textAnchor="end" opacity={0.9} fontWeight="bold">focus</text>
          {/* Equal-distance lines */}
          {/* "Equidistant from the focus and the directrix" is the
              definition, so both distances are drawn and named equal. */}
          {(()=>{const px=cx+2.2*UX,py=base-2.2*2.2*KY;if(py<14)return null;return<>
            <line x1={px} y1={py} x2={cx} y2={focusY} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.7}/>
            <line x1={px} y1={py} x2={px} y2={directY} stroke={col} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.7}/>
            <circle cx={px} cy={py} r={4.5} fill={col}/>
            <text x={(px+cx)/2} y={(py+focusY)/2-5} fontSize={13} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">d</text>
            <text x={px+8} y={(py+directY)/2} fontSize={13} fontFamily="DM Mono"
              fill={col} fontWeight="bold">d</text>
            {/* Baseline above H−2: at H−2 the descenders of the caption are
                cut off by the viewBox edge. */}
            <text x={cx} y={H-6} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
              fill={col} fontWeight="bold">same d, everywhere on the curve</text>
          </>})()}
        </svg>
      },
    },
    {
      key:"hyperbola",col:"#7050d0",label:"Hyperbola",
      formula:"x²/a² − y²/b² = 1",
      origin:"A sum cannot tell you which focus you are nearer, but a difference can, and that is exactly why this one comes in two branches: one for each focus you end up closer to. Push the condition through the same algebra as the ellipse and you land on x²/a²−y²/b²=1, the identical skeleton with a minus where the two curves pull apart.",
      // This card carries the fact only a hyperbola has, that it is the curve
      // you can build out of straight lines. The GPS story belongs to the
      // Applications slide, which tells it and then puts it to work in its
      // own question; a third telling here would be one idea three times.
      fact:"Every cooling tower you have seen is built from straight steel rods. Lean two families of straight lines against each other and the shell they sweep out is hyperbolic, so the one curve here that comes in two pieces is also the one you can build without bending anything.",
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
        return <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
          <text x={178} y={cy-40*b/a-6} fontSize={12} fontFamily="DM Mono" fill={col} textAnchor="end" opacity={0.85} fontWeight="bold"
            stroke={dark?"#0e0c08":"#fafaf6"} strokeWidth={3} paintOrder="stroke">asymptote</text>
          {/* Two branches */}
          {ptsR.length>2&&<polyline points={ptsR.join(" ")} fill="none" stroke={col} strokeWidth={3} strokeLinecap="round"/>}
          {ptsL.length>2&&<polyline points={ptsL.join(" ")} fill="none" stroke={col} strokeWidth={3} strokeLinecap="round"/>}
          {/* Foci */}
          {[-1,1].map(s=>(
            <g key={s}>
              <circle cx={cx+s*c2} cy={cy} r={5} fill={col} opacity={0.75}/>
              <text x={cx+s*c2} y={cy+18} fontSize={13} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">F{s>0?'₂':'₁'}</text>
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
              <text x={(px+cx-c2)/2} y={(py+cy)/2-6} fontSize={13} fontFamily="DM Mono" textAnchor="middle"
                fill={col} fontWeight="bold" opacity={0.95}>d₁</text>
              <text x={(px+cx+c2)/2+9} y={(py+cy)/2+4} fontSize={13} fontFamily="DM Mono"
                fill={col} fontWeight="bold" opacity={0.95}>d₂</text>
              {/* As on the ellipse, (d1−d2) is a pixel count rather than a
                  number the reader can use, and a caption that prints it
                  overruns the viewBox at both ends. */}
              <text x={cx} y={H-6} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
                fill={col} fontWeight="bold">d₁ − d₂ = 2a, all along the branch</text>
            </>
          })()}
        </svg>
      },
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Four curves, and every one of them is a single distance rule that refuses to change." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Conic Sections</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Slice a cone at different angles. Get four of the most useful curves in all of mathematics.
        </div>
        {/* The "tap each curve" line lives in the pill below. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          The Greeks studied these for the sheer pleasure of it, with no use in mind at all.
          Two thousand years later they turned out to describe{" "}
          <strong style={{color:pal.warmT}}>planetary orbits, satellite signals, projectile paths and GPS</strong>.
        </div>
      </div>
    </motion.div>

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
      <div style={{background:`linear-gradient(120deg, ${pal.sand}, ${pal.sand}bb)`,
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        One sentence, read four ways
      </div>
      <div style={{padding:"1.1rem 1.25rem",background:dark?`${pal.sand}10`:`${pal.sand}07`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
          color:pal.ink,lineHeight:1.42,marginBottom:"0.85rem"}}>
          Every conic is the set of points whose <b style={{color:pal.sandT,fontWeight:800}}>distances</b> to
          something fixed obey a rule that never varies.
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem",
          marginBottom:"0.9rem"}}>
          {[
            {col:pal.warm,name:"Circle",rule:<>distance to <b style={{fontWeight:800}}>one point</b> stays equal</>},
            {col:pal.sage,name:"Ellipse",rule:<>distances to <b style={{fontWeight:800}}>two points</b>, added, stay equal</>},
            {col:"#d04808",name:"Parabola",rule:<>distance to a <b style={{fontWeight:800}}>point</b> equals distance to a <b style={{fontWeight:800}}>line</b></>},
            {col:"#7050d0",name:"Hyperbola",rule:<>distances to <b style={{fontWeight:800}}>two points</b>, subtracted, stay equal</>},
          ].map(({col,name,rule})=>(
            <div key={name} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                letterSpacing:"0.09em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{name}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{rule}</div>
            </div>
          ))}
        </div>

        <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
          Those sentences are not descriptions of the equations. Written with the distance formula, they{" "}
          <b style={{color:pal.sandT,fontWeight:800}}>are</b> the equations, once you square away the root.
        </div>

        {/* The circle, worked end to end, because it is the shortest of the
            four. */}
        <div style={{borderRadius:13,padding:"0.9rem 1.05rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.5rem"}}>
            The circle, all the way through
          </div>
          {[
            {t:"every point is a distance r from (h, k)",s:"the sentence"},
            {t:"√((x − h)² + (y − k)²) = r",s:"the same sentence, with the distance formula"},
            {t:"(x − h)² + (y − k)² = r²",s:"square both sides, and that is the standard form"},
          ].map(({t,s},i)=>(
            <div key={i} style={{marginBottom:i<2?"0.55rem":0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.14rem",lineHeight:1.55,
                fontWeight:i===2?800:600,color:i===2?pal.warmT:pal.ink,
                paddingLeft:i===2?"0.65rem":0,
                borderLeft:i===2?`3px solid ${pal.warm}`:"none"}}>{t}</div>
              <div style={{fontSize:"1.05rem",color:pal.ink2,fontStyle:"italic",marginTop:"0.1rem"}}>{s}</div>
            </div>
          ))}
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.7,marginTop:"0.7rem"}}>
            Nothing was invented in those three lines. The squaring is there only to get rid of a square
            root, which is also why every conic equation is full of <b style={{color:pal.warmT,fontWeight:800}}>squares</b>.
          </div>
        </div>
      </div>
    </motion.div>

    {picked===null&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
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
            border:`2px solid ${picked===key?col:`${col}45`}`,
            boxShadow:picked===key?dark?`0 6px 32px ${col}44`:`0 5px 24px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          {/* Collapsed header */}
          <button onClick={()=>setPicked(picked===key?null:key)}
            style={{width:"100%",textAlign:"left",border:"none",cursor:"pointer",
              padding:"0.9rem 1.1rem",
              background:picked===key?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",transition:"background 0.2s"}}>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                color:col,fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.32rem"}}>{label}</div>
              {/* The conic's own equation is the object, at hero weight. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
                color:picked===key?col:pal.ink,fontWeight:800,letterSpacing:"-0.01em",transition:"color 0.2s"}}>{formula}</div>
            </div>
            <motion.span animate={{rotate:picked===key?180:0}} transition={{duration:0.25}}
              style={{color:col,opacity:0.7,fontSize:"0.9rem",flexShrink:0,display:"inline-block"}}>▼</motion.span>
          </button>

          {/* Expanded */}
          <AnimatePresence>
            {picked===key&&(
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
                <div style={{padding:"0.85rem 1.1rem 1rem",
                  background:picked===key?dark?`${col}06`:"transparent":"transparent"}}>
                  {[
                    {heading:"Where it comes from",text:origin},
                    {heading:"The beautiful fact",text:fact},
                    {heading:"In the real world",text:real},
                  ].map(({heading,text},i)=>(
                    <div key={heading} style={{marginBottom:i<2?"0.75rem":"0"}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                        color:col,fontWeight:800,textTransform:"uppercase",
                        letterSpacing:"0.1em",marginBottom:"0.32rem"}}>{heading}</div>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                        color:pal.ink,lineHeight:1.78}}>{text}</div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* `listen`: the four distance rules are stated in the panel above, names
        attached. This checks whether one of them stuck. */}
    <MCQ dark={dark} topic="Identify it from its rule" accent={"#d04808"} flavour="listen"
      bridge="You have just read the four distance rules with their names printed beside them. This one turns up without its name, wearing a telescope mirror, and putting the name back is the whole job."
      coachTip="What each distance is measured to decides it: one fixed point, two of them, or something that is not a point. What is then done with the distances comes second."
      q={<>A telescope mirror is shaped by this rule: every point on it is the{" "}
        <b style={{color:"#d04808",fontWeight:800}}>same distance</b> from one fixed{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>point</b> as from one fixed{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>line</b>.
        <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
          Which conic is that?
        </span></>}
      options={[
        "Parabola (a point-to-line definition)",
        "Circle (equidistant from a single centre point)",
        "Ellipse (constant sum of distances to two foci)",
        "Hyperbola (constant difference of distances to two foci)",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#d04808"} items={[
          { term:"Circle, ellipse, hyperbola", does:"Measure to points only", note:"one fixed point, or two, and nothing else" },
          { term:"Parabola", does:"Brings in a line", note:"a distance to a point set equal to a distance to a line" },
        ]}/>
        <ExNote dark={dark} accent={"#d04808"} label="Why this is the point">
          That one extra ingredient is what gives a parabola a <strong>focus</strong> everything reflects
          through. It is the entire reason a telescope dish is that shape and not simply round.
        </ExNote>
      </>}
      takeaway={<>You can identify any conic from its rule alone by asking what the distances are measured to, and whether they are compared, added or subtracted.</>}
      hint="Go through the four rules one at a time and note only what each measures a distance TO. Then ask which of them brings in something that is not a point at all."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Parabola. Four conics, four different distance rules, and each rule alone explains where its curve shows up in the real world.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="circle: r² · ellipse: x²/a²+y²/b²=1 · parabola: y=ax² · hyperbola: x²/a²−y²/b²=1"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function AG_S4({next,dark}){
  const pal=P(dark)
  const[h,setH]=useState(2), [k,setK]=useState(2), [r,setR]=useState(3)
  const[phase,setPhase]=useState(0)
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
  // The range runs −3..10 for the same reason: at r=5 the demonstration
  // circle reaches x=−2, which a −1 floor cuts off at the left edge.
  const W=300,H=300
  const mn=-3, mx=10
  const UNIT=(W-40)/(mx-mn)      // px per unit, identical in both directions
  const sx=v=>20+(v-mn)*UNIT
  const sy=v=>H-20-(v-mn)*UNIT
  const sr=v=>v*UNIT

  // Does point (0,0) lie on the circle?
  const d00=Math.sqrt(h*h+k*k)
  const onCircle=Math.abs(d00-r)<0.1

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Moving the circle and writing its equation turn out to be the same act." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Circles</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          A circle is just the distance formula, set equal to r.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          "All points at distance r from (h, k)." Set that equal to the distance
          formula, square both sides, and there is nothing new left: it is
          Pythagoras in disguise.
        </div>
      </div>

      {/* The circle equation, at hero size, with each letter in the colour of
          the control and the marker that sets it. */}
      <div style={{textAlign:"center",padding:"0.9rem 0.6rem",marginBottom:"1rem",
        borderRadius:14,background:dark?`${pal.warm}12`:`${pal.warm}09`,
        border:`2px solid ${pal.warm}55`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.15rem",fontWeight:800,
          color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
          (x−<span style={{color:pal.warmT}}>h</span>)² + (y−<span style={{color:"#7050d0"}}>k</span>)² = <span style={{color:pal.sageT}}>r</span>²
        </div>
      </div>

      {/* Guided steps */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {col:pal.warm,
           title:"Where the formula comes from",
           body:<>
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
               Distance from any point (x,y) to centre (h,k) = r:
             </div>
             <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.7rem"}}>
               {[
                 {s:"√((x−h)² + (y−k)²) = r",note:"distance formula = radius"},
                 {s:"(x−h)² + (y−k)² = r²",note:"square both sides for a cleaner form"},
               ].map(({s,note},i)=>(
                 <div key={i} style={{padding:"0.6rem 0.9rem",borderRadius:9,
                   background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
                   border:`1px solid ${pal.warm}25`}}>
                   <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:i===1?pal.warmT:pal.ink,fontWeight:i===1?700:400}}>{s}</div>
                   <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,marginTop:"0.25rem"}}>{note}</div>
                 </div>
               ))}
             </div>
             {/* A different centre from the "completing the square" card
                 below. Two cards apart, the same centre with a different
                 radius leaves a reader who opens both to work out that they
                 are not the same circle. */}
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.78}}>
               Reading backwards:{" "}
               <strong style={{color:pal.warmT}}>(x−5)²+(y+1)²=49</strong>{" "}
               means centre (5, −1), r=7. Only the y bracket needed rewriting, because y+1 is y−(−1).
             </div>
           </>},
          {col:pal.sage,
           title:"Completing the square",
           body:<>
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
               Sometimes a circle turns up expanded, with the brackets already multiplied out. Complete the square and it hands the centre and the radius straight back:
             </div>
             <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
               {[
                 {s:"x²+y²+4x−6y = 3",note:"the circle in expanded form"},
                 {s:"(x²+4x+4)+(y²−6y+9) = 3+4+9",note:"add (b/2)² to both sides for each variable"},
                 {s:"(x+2)² + (y−3)² = 16",note:"centre (−2,3), r=4, done"},
               ].map(({s,note},i)=>(
                 <div key={i} style={{padding:"0.6rem 0.9rem",borderRadius:9,
                   background:i===2?dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)":dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
                   border:`1px solid ${i===2?pal.sage+"66":pal.sage+"25"}`}}>
                   <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:i===2?pal.sageT:pal.ink,fontWeight:i===2?700:400}}>{s}</div>
                   <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,marginTop:"0.25rem"}}>{note}</div>
                 </div>
               ))}
             </div>
           </>},
        ].map(({col,title,body},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:0.07*i}}
            style={{borderRadius:13,overflow:"hidden",
              border:`2px solid ${phase===i?col:`${col}44`}`,
              boxShadow:phase===i?dark?`0 4px 20px ${col}33`:`0 4px 14px ${col}18`:"none",
              transition:"border-color 0.2s,box-shadow 0.2s"}}>
            {/* `background` is declared once in this object: a duplicate
                means only the later one renders and the first is dead
                weight. */}
            <button onClick={()=>setPhase(phase===i?-1:i)}
              style={{width:"100%",textAlign:"left",border:"none",
                cursor:"pointer",padding:"0.8rem 1.1rem",
                background:phase===i?dark?`${col}18`:`${col}0c`:"transparent",
                display:"flex",justifyContent:"space-between",alignItems:"center",
                transition:"background 0.2s"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",
                color:phase===i?col:pal.ink,fontWeight:700}}>{title}</div>
              <motion.span animate={{rotate:phase===i?180:0}} transition={{duration:0.25}}
                style={{color:col,opacity:0.7,display:"inline-block",flexShrink:0}}>▼</motion.span>
            </button>
            <AnimatePresence>
              {phase===i&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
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
        padding:"0.8rem 1.3rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",color:"#fff",fontWeight:800,
          lineHeight:1.15,letterSpacing:"-0.015em"}}>
          (x−<motion.span key={`h${h}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:"#f0a060"}}>{h}</motion.span>)² + (y−
          <motion.span key={`k${k}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:"#c8a8ff"}}>{k}</motion.span>)² ={" "}
          <motion.span key={`r${r}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:"#80e0b0"}}>{r*r}</motion.span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:"rgba(255,255,255,0.7)"}}>
          centre ({h},{k}) · r={r}
        </div>
      </div>
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[-2,0,2,4,6,8,10].map(v=>[
            <line key={`h${v}`} x1={sx(mn)} y1={sy(v)} x2={sx(mx)} y2={sy(v)} stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`v${v}`} x1={sx(v)} y1={sy(mn)} x2={sx(v)} y2={sy(mx)} stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ])}
          {/* Axes: k moves the circle up and down, so the vertical axis has
              to carry numbers too. Both get the same UNIT, which is the
              point. */}
          <Axes ox={sx(0)} oy={sy(0)} W={W} H={H} sx={UNIT} sy={UNIT} dark={dark}/>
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
            fill={pal.warm} fontWeight="bold">h={h}</text>
          <line x1={sx(mn)} y1={sy(k)} x2={sx(mx)} y2={sy(k)}
            stroke="#7050d0" strokeWidth={1.5} strokeDasharray="4,4" opacity={0.6}/>
          <text x={sx(mx)-4} y={sy(k)-6} fontSize={14} fontFamily="DM Mono" textAnchor="end"
            fill="#7050d0" fontWeight="bold">k={k}</text>
          {/* Radius line */}
          <motion.line initial={{x1:sx(h),y1:sy(k),x2:sx(h)+sr(r),y2:sy(k)}} x1={sx(h)} y1={sy(k)} x2={sx(h)+sr(r)} y2={sy(k)}
            stroke={pal.sage} strokeWidth={2.5} strokeDasharray="5,4" opacity={0.9}
            animate={{x1:sx(h),y1:sy(k),x2:sx(h)+sr(r),y2:sy(k)}}
            transition={{type:"spring",stiffness:80,damping:16}}/>
          {/* Static x and y are shipped alongside the animated ones: without
              them framer-motion reads the SVG default of 0 on mount and the
              "r=" label flies in from the top-left corner of the picture
              every time the slide appears. Same class of fault as a
              motion.circle animating r without shipping one. */}
          <motion.text x={sx(h)+sr(r)/2} y={sy(k)-9}
            animate={{x:sx(h)+sr(r)/2,y:sy(k)-9}}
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
          <text x={sx(0)+11} y={sy(0)-9} fontSize={15} fontFamily="DM Mono"
            fill={onCircle?pal.sage:pal.ink2} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
            {onCircle?"(0,0) ON circle ✓":"(0,0)"}
          </text>
        </svg>
      </div>
      <div style={{padding:"0.85rem 1.3rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[[h,setH,"h (centre x)",0,7,1,pal.warm],[k,setK,"k (centre y)",0,7,1,"#7050d0"],[r,setR,"r (radius)",1,5,1,pal.sage]].map(([val,set,lbl,mn2,mx2,step,col])=>(
          <div key={lbl}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:col,fontWeight:800,marginBottom:"0.3rem"}}>
              <span>{lbl}</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800}}>{val}</span>
            </div>
            <RangeSlider value={val} min={mn2} max={mx2} step={step} onChange={set} color={col} dark={dark}/>
          </div>
        ))}
        {/* The test the slide is really about, pinned and live: the distance
            from the origin to the centre, next to r, so "on the circle" is a
            number watched meeting another number. */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.45rem",
          flexWrap:"wrap",padding:"0.6rem 0.8rem",borderRadius:12,marginTop:"0.2rem",
          background:onCircle?(dark?"rgba(74,128,112,0.18)":"rgba(45,90,78,0.09)"):(dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)"),
          border:`1.5px solid ${onCircle?pal.sage:pal.bdr}`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>
            (0,0) to centre =
          </span>
          <motion.span key={d00.toFixed(2)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
              fontWeight:800,color:onCircle?pal.sageT:pal.ink}}>
            {d00.toFixed(2)}
          </motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>vs r =</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,color:pal.sageT}}>{r}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",fontWeight:700,
            color:onCircle?pal.sageT:pal.ink2}}>
            {onCircle?"equal, so the origin is on the circle ✓":d00<r?"inside":"outside"}
          </span>
        </div>
        {/* The playground names what it proves. Three sliders and a live
            comparison say nothing about why the comparison matters: it is the
            whole membership test for a circle, and it is the only test there
            is. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          Move the centre or the radius however you like: whether a point belongs to the circle is
          decided by <b style={{color:pal.sageT,fontWeight:800}}>one comparison</b>, its distance
          against r. Equal is on, smaller is inside, larger is outside, and there is no fourth case.
        </div>
        {/* The instruction is the button. Asking the reader to drive three
            sliders by hand to reach the one configuration the slide is built
            around, and then saying what they will find when they get there,
            spends the sentence on the steps; it keeps only the part that
            teaches, which is why those three numbers work. */}
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap"}}>
          <motion.button whileHover={{y:-2,scale:1.03}} whileTap={{scale:0.96}}
            onClick={()=>{setH(3);setK(4);setR(5);playSound("correct")}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,cursor:"pointer",
              flexShrink:0,color:pal.sageT,background:dark?`${pal.sage}20`:`${pal.sage}12`,
              border:`1.5px solid ${pal.sage}`,borderRadius:20,padding:"0.35rem 0.95rem"}}>
            Put the origin on it
          </motion.button>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.65}}>
            h=3, k=4, r=5 works because 3² + 4² = 5².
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
      bridge="The sliders let you set h, k and r and watch the equation rewrite itself around them. Now it runs the other way, and the equation arrives first with both of its usual disguises already in place."
      coachTip="Nothing here has to be calculated. The only question is whether you read this equation as it is written, or as the standard form insists it must be."
      /* Colour and option balance.
         The prompt tints "centre" with the warm of the centre dot and
         "radius" with the sage of the radius line. On this slide sage is r
         and violet is k, so tinting centre sage and radius violet points both
         coloured words at the wrong mark in the picture just dragged.
         All four options are a coordinate pair and a radius, so the correct
         one is not identifiable by shape before a bracket is read; the sign
         argument is in the ExFacts. */
      q={<>A circle is written <b style={{color:pal.warmT,fontWeight:800}}>(x + 1)² + (y − 4)² = 9</b>.
        Where is its <b style={{color:pal.warmT,fontWeight:800}}>centre</b>, and what is its{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>radius</b>?</>}
      options={[
        "(−1, 4), r=3",
        "(1, 4), r=9",
        "(1, −4), r=3",
        "(−1, −4), r=9",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"x + 1", does:"Rewrites as x − (−1)", note:"the form only ever subtracts, so h = −1" },
          { term:"y − 4", does:"Already matches", note:"k = 4, read off with nothing to change" },
          { term:"= 9", does:"That is r², not r", note:"r = √9 = 3", color:P(dark).sageT },
        ]}/>
      </>}
      takeaway={<>Two traps live in this one form: a plus sign means a negative coordinate, and the right side is always the radius squared.</>}
      hint="Write the standard form on top of this equation and line them up term by term. Ask two things: what has to happen to x + 1 before it matches, and whether the right side is r or r squared."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        The sign flip is the one trap. Everything else follows directly from the distance formula.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="(x−h)²+(y−k)²=r² · centre (h,k) · r=√(right side) · signs flip"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S5: Parabola ─────────────────────────────────────────────────────────────
function AG_S5({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The <strong style={{color:"#d04808"}}>vertex</strong> is the turning point: the
          one place where the parabola changes direction.
          If it opens upward, the vertex is the <strong style={{color:"#d04808"}}>lowest point</strong>.
          If it opens downward, it's the <strong style={{color:"#7050d0"}}>highest point</strong>.
        </div>
        <div style={{padding:"0.75rem 1rem",borderRadius:11,marginBottom:"0.75rem",
          background:dark?"rgba(208,72,8,0.1)":"rgba(208,72,8,0.07)",
          border:"1.5px solid rgba(208,72,8,0.4)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
            color:"#d04808",fontWeight:800,marginBottom:"0.25rem"}}>y = 0.25·(x − 0)² + 0</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>
            Vertex sits at <strong>(0, 0)</strong>, the origin.
            a = <strong>¼</strong> is the one width that puts the{" "}
            <strong style={{color:pal.sageT}}>focus</strong> exactly one square
            above the vertex, so you can count it rather than take it on trust.
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7}}>
          The next steps show you how <strong style={{color:pal.warmT}}>h</strong> moves it left/right,
          {" "}<strong style={{color:pal.sageT}}>k</strong> moves it up/down,
          and <strong style={{color:"#7050d0"}}>a</strong> changes its shape entirely.
        </div>
      </>,
    },
    {
      title:"Move the vertex: h shifts horizontally",
      col:pal.warm,
      a:0.25, h:2, k:0,
      highlight:"h",
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The grey ghost is <strong>y = 0.25x²</strong>, vertex at (0, 0).
          Now watch what happens when we write <strong style={{color:pal.warmT}}>(x − 2)</strong> instead of x:
        </div>

        {/* Before → After */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)",
            border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:pal.ink2,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>Before</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.ink}}>y = 0.25x²</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,marginTop:"0.15rem"}}>
              vertex at x = 0
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.1rem",color:pal.warmT}}>↓  replace x with (x − 2)</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?`${pal.warm}14`:`${pal.warm}09`,
            border:`1.5px solid ${pal.warm}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:pal.warmT,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>After</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.warmT,fontWeight:700}}>
              y = 0.25(x − 2)²
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink,marginTop:"0.15rem"}}>
              vertex slides to x = 2: <strong style={{color:pal.warmT}}>shifted right by 2</strong>
            </div>
          </div>
        </div>

        {/* Same claim, said once and said directly: no emoji inside a
            teaching sentence, and no "Keep this in mind", which is the
            "Remember:" this project rules out. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.75,
          padding:"0.65rem 0.9rem",borderRadius:10,
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`}}>
          The shape is <em>exactly the same</em>: no stretching, no flipping.
          Only the position changed.
          <br/>
          <span style={{color:pal.ink2,fontSize:"1.08rem"}}>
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The ghost is <strong>y = 0.25(x−2)²</strong>, vertex sitting on the x-axis at (2, 0).
          Now watch what happens when we add <strong style={{color:pal.sageT}}>+ 3</strong> at the end:
        </div>

        {/* Before → After */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)",
            border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:pal.ink2,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>Before</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.ink}}>y = 0.25(x−2)²</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,marginTop:"0.15rem"}}>
              vertex at (2, 0), sitting on the x-axis
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.1rem",color:pal.sageT}}>↓  add + 3 at the end</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?`${pal.sage}14`:`${pal.sage}09`,
            border:`1.5px solid ${pal.sage}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:pal.sageT,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>After</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.sageT,fontWeight:700}}>
              y = 0.25(x−2)² + 3
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink,marginTop:"0.15rem"}}>
              vertex rises to (2, 3): <strong style={{color:pal.sageT}}>lifted up by 3</strong>.
              The green arrow on the graph shows exactly how much.
            </div>
          </div>
        </div>

        <div style={{padding:"0.7rem 1rem",borderRadius:11,
          background:dark?`${pal.sage}0e`:`${pal.sage}08`,
          border:`1.5px solid ${pal.sage}44`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
            color:pal.sageT,fontWeight:800,marginBottom:"0.28rem"}}>y = a(x − h)² + k</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
            This is <strong>vertex form</strong>. You can read the vertex (h, k) straight off the equation,
            with no algebra needed. What's subtracted from x is h. What's added at the end is k.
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The ghost is <strong>y = 0.25(x−2)²+3</strong>, vertex (2,3), opens upward.
          The vertex does not move here. Only a does, from <strong>+0.25</strong> to{" "}
          <strong style={{color:"#7050d0"}}>−0.125</strong>: halved, then flipped.
        </div>

        {/* Before → After */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)",
            border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:pal.ink2,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>Before, a = +0.25</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.ink}}>y = 0.25(x−2)² + 3</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,marginTop:"0.15rem"}}>
              Opens upward. Vertex (2,3) is the <strong>minimum</strong>, focus one square above it.
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.1rem",color:"#7050d0"}}>↓  halve a, then flip its sign</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.07)",
            border:"1.5px solid rgba(112,80,208,0.45)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:"#7050d0",fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.08em",marginBottom:"0.25rem"}}>After, a = −0.125</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:"#7050d0",fontWeight:700}}>
              y = −0.125(x−2)² + 3
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink,marginTop:"0.15rem"}}>
              Flipped. Opens downward. Vertex (2,3) is now the{" "}
              <strong style={{color:"#7050d0"}}>maximum</strong>, like the peak of a ball's arc.
            </div>
          </div>
        </div>

        {/* Halving |a| is drawn twice over on this step: the curve widens AND
            its focus walks out from one square to two. p = 1/(4a) is the
            link, and the graph shows it rather than asserting it, so the
            sentence can afford to be one line. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.75,
          marginBottom:"0.7rem",padding:"0.65rem 0.9rem",borderRadius:10,
          background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.06)",
          border:"1px solid rgba(112,80,208,0.4)"}}>
          Halving |a| did two things at once: the arms opened out, and the{" "}
          <strong style={{color:pal.sageT}}>focus</strong> walked from one square
          off the vertex to <strong style={{color:"#7050d0"}}>two</strong>. Both come
          from the same place: <strong style={{color:"#7050d0"}}>p = 1/(4a)</strong>,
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
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:col,fontWeight:800,marginBottom:"0.25rem"}}>{sym}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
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
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One change at a time. It is the only way you ever see what h, k and a really do." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#d04808"}>Parabola</SlideEyebrow>
      <div style={{borderLeft:"5px solid #d04808",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          The shape of projectiles, dishes, and bridge cables.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
          Four steps, and each one moves <em>one thing</em>. The grey ghost is the curve
          you had a moment ago, so nothing changes without you seeing it change.
        </div>
      </div>
    </motion.div>

    {/* Step progress dots */}
    <div style={{display:"flex",gap:"0.5rem",alignItems:"center",marginBottom:"0.8rem"}}>
      {steps.map((_,i)=>(
        <motion.button key={i} onClick={()=>setStep(i)}
          animate={{
            width:i===step?40:10,
            background:i===step?s.col:i<step?`${s.col}60`:dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)",
          }}
          transition={{type:"spring",stiffness:300,damping:24}}
          style={{height:8,borderRadius:4,border:"none",cursor:"pointer",padding:0}}/>
      ))}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
        color:pal.ink2,marginLeft:"0.3rem"}}>{step+1}/{steps.length}</span>
    </div>

    {/* Main card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${s.col}55`,
        boxShadow:dark?`0 8px 40px ${s.col}22`:`0 8px 32px ${s.col}14`,
        transition:"border-color 0.4s,box-shadow 0.4s"}}>

      {/* Header */}
      <div style={{
        background:dark?"linear-gradient(135deg,#1c0a04,#341408)":"linear-gradient(135deg,#6a1c08,#a03010)",
        padding:"0.85rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:"rgba(255,255,255,0.6)",marginBottom:"0.28rem"}}>vertex form</div>
          {/* The equation of the step is the hero of the card. */}
          <motion.div key={step} initial={{opacity:0,scale:1.1}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:320,damping:22}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,color:"#fff",
              lineHeight:1.15,letterSpacing:"-0.02em"}}>
            {/* s.a is formatted, not printed raw: a raw negative a arrives as
                an ASCII hyphen next to the proper minus signs the rest of the
                equation is built from. */}
            y = {s.a<0?`−${Math.abs(s.a)}`:s.a}(x{s.h>0?`−${s.h}`:s.h<0?`+${Math.abs(s.h)}`:""})²
            {s.k>0?` + ${s.k}`:s.k<0?` − ${Math.abs(s.k)}`:""}
          </motion.div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:"rgba(255,255,255,0.6)",marginBottom:"0.12rem"}}>vertex</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
            color:"#fff",fontWeight:800}}>({s.h}, {s.k})</div>
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e0804":"#fef8f4"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[-3,-2,-1,0,1,2,3,4,5].map(i=>[
            <line key={`h${i}`} x1={8} y1={svgY(i)} x2={W-8} y2={svgY(i)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`v${i}`} x1={svgX(i)} y1={6} x2={svgX(i)} y2={H-6}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
          ])}
          <line x1={8} y1={oy} x2={W-8} y2={oy} stroke={dark?"#6a5030":"#c0a880"} strokeWidth={2}/>
          <line x1={ox} y1={6} x2={ox} y2={H-6} stroke={dark?"#6a5030":"#c0a880"} strokeWidth={2}/>
          {[-2,-1,1,2,3,4,5].map(v=>[
            <text key={`x${v}`} x={svgX(v)} y={oy+15} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7050":"#a09070"} textAnchor="middle">{v}</text>,
            v>=-3&&v<=5&&<text key={`y${v}`} x={ox-8} y={svgY(v)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7050":"#a09070"} textAnchor="end">{v}</text>,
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
          <text x={vx+(s.h<3?13:-15)} y={vy-15} fontSize={18} fontFamily="DM Mono"
            fill={s.col} textAnchor={s.h<3?"start":"end"} fontWeight="bold"
            stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">
            ({s.h},{s.k})
          </text>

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
              <text x={(qpx+vx)/2} y={(qpy+fy)/2-5} fontSize={13} fontFamily="DM Mono" textAnchor="middle"
                fill={pal.sage} fontWeight="bold"
                stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">d</text>
              <text x={qpx+7} y={(qpy+dirY)/2} fontSize={13} fontFamily="DM Mono"
                fill="#7050d0" fontWeight="bold"
                stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">d</text>
            </>}
          </>}

          {/* Highlight annotation per step */}
          {s.highlight==="h"&&step>0&&<>
            <line x1={svgX(0)} y1={hLaneY} x2={svgX(s.h)} y2={hLaneY}
              stroke={pal.warm} strokeWidth={2} markerEnd="none" opacity={0.7}/>
            <text x={svgX(s.h/2)} y={hLaneY+16} fontSize={18} fontFamily="DM Mono"
              fill={pal.warm} textAnchor="middle" fontWeight="bold"
              stroke={dark?"#0e0804":"#fef8f4"} strokeWidth={3} paintOrder="stroke">h = +{s.h}</text>
          </>}
          {s.highlight==="k"&&<>
            <line x1={svgX(s.h)+18} y1={svgY(0)} x2={svgX(s.h)+18} y2={vy}
              stroke={pal.sage} strokeWidth={2} opacity={0.7}/>
            <text x={svgX(s.h)+28} y={svgY(s.k/2)+4} fontSize={18} fontFamily="DM Mono"
              fill={pal.sage} textAnchor="start" fontWeight="bold"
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
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,color:pal.sageT}}>
            <span style={{width:11,height:11,borderRadius:"50%",background:pal.sage,flexShrink:0}}/>
            focus (h, k+p)
          </span>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,color:"#7050d0"}}>
            <span style={{width:18,height:0,flexShrink:0,
              borderTop:"2px dashed #7050d0"}}/>
            directrix y = k−p
          </span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
            color:pal.ink,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.045)",
            borderRadius:7,padding:"0.15rem 0.5rem"}}>
            p = 1/(4a) = {pDist>0?pDist:`−${Math.abs(pDist)}`}
          </span>
        </div>
      </div>

      {/* Step explanation */}
      <div style={{padding:"0.9rem 1.2rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:s.col,fontWeight:800,letterSpacing:"-0.01em",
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
          style={{padding:"0.45rem 1rem",borderRadius:8,border:"none",cursor:step===0?"default":"pointer",
            background:step===0?"transparent":dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
            color:step===0?pal.ink2:pal.ink,fontFamily:"'DM Mono',monospace",
            fontSize:"0.95rem",fontWeight:700,opacity:step===0?0.3:1,transition:"all 0.15s"}}>
          ← prev
        </motion.button>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",color:pal.ink2}}>
          {step<steps.length-1?"next: "+steps[step+1].title.split(":")[0]:"all done"}
        </div>
        <motion.button whileHover={{x:2}} whileTap={{scale:0.96}}
          onClick={()=>setStep(s=>Math.min(steps.length-1,s+1))}
          disabled={step===steps.length-1}
          style={{padding:"0.45rem 1rem",borderRadius:8,border:"none",
            cursor:step===steps.length-1?"default":"pointer",
            background:step===steps.length-1?"transparent":`${s.col}`,
            color:"#fff",fontFamily:"'DM Mono',monospace",
            fontSize:"0.95rem",fontWeight:700,opacity:step===steps.length-1?0.3:1,
            transition:"all 0.15s"}}>
          next →
        </motion.button>
      </div>
    </motion.div>

    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        fontWeight:800,marginBottom:"0.5rem"}}>Focus and directrix</div>
      {/* The graph above shows the focus and the directrix with the two
          distances measured, so this paragraph only names what is already on
          screen rather than asserting the equal-distance definition against a
          picture that carries neither. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.55rem"}}>
        Every point of the curve is equally far from the{" "}
        <strong style={{color:pal.sageT}}>focus</strong> and the{" "}
        <strong style={{color:"#7050d0"}}>directrix</strong>: the two dashed
        measurements on the graph above are always the same length.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.8,borderRadius:11,padding:"0.6rem 0.9rem",
        border:`1.5px solid ${pal.sage}55`,background:dark?`${pal.sage}0e`:`${pal.sage}08`}}>
        {/* The equal distance just established above IS the mechanism, so it
            leads and the dishes follow from it, rather than the application
            leading and the optics being asserted. */}
        And that equality is the whole reason satellite dishes and telescope
        mirrors are parabolic. Two parallel rays striking the curve in different
        places still cover the same total distance down to the{" "}
        <strong style={{color:pal.sageT}}>focus</strong>, so they arrive in step
        rather than smeared, and the lot of them lands on one point.
      </div>
    </div>

    {/* `work`: four steps moved one letter at a time; this is the first
        equation where all three arrive together and unannounced. Pi names
        what makes the question awkward rather than starting it: reading the
        bracket for the reader is the question's own first step, and the hint
        already says to line the two forms up symbol by symbol. */}
    <MCQ dark={dark} topic="Reading vertex form" accent={"#d04808"} flavour="work"
      bridge="Four steps moved one letter at a time until h, k and a each had a job you could point at on the graph. Here all three turn up at once, in an equation nobody walked you through."
      coachTip="Where the curve sits and which way it turns come out of different parts of the equation, so getting one of them right says nothing about the other."
      /* Colour and option balance.
         Vertex takes the slide's own accent and "open" carries weight alone:
         on this slide sage is the focus dot and warm is the h measurement, so
         tinting "vertex" sage and "open" warm names neither of the things
         those colours stand for.
         All four options state a vertex and a direction, so the correct one
         is not the visibly complete answer in a row of fragments. Why a=2
         settles the direction is in the ExSteps, and the minimum is named
         there too. */
      q={<>A parabola is written <b style={{color:"#d04808",fontWeight:800}}>y = 2(x − 3)² + 1</b>.
        Where is its <b style={{color:"#d04808",fontWeight:800}}>vertex</b>, and which way does it{" "}
        <b style={{color:pal.ink,fontWeight:800}}>open</b>?</>}
      options={[
        "Vertex (3,1) · opens upward",
        "Vertex (3,1) · opens downward",
        "Vertex (−3,1) · opens upward",
        "Vertex (3,−1) · opens upward",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#d04808"} formula="y = a(x − h)² + k"
          caption={<>The template you hold against the given equation, term by term. Nothing else is needed.</>}/>
        <ExSteps dark={dark} accent={"#d04808"} steps={[
          <>The bracket subtracts, so h = <strong>3</strong>, and the constant added is k = <strong>1</strong>. The vertex is <strong>(3, 1)</strong>.</>,
          <>Where it sits and which way it opens are two separate readings: a = <strong>2</strong> is positive, so the arms rise and that vertex is the lowest point on the curve.</>,
        ]}/>
      </>}
      takeaway={<>Vertex form is arranged so the vertex is readable with no algebra at all, which is exactly why you convert to it before asking for a maximum or minimum.</>}
      hint="Write the general vertex form directly above this equation and match them symbol by symbol. Then notice that the four options disagree in three different places, so all three readings have to come out right."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Vertex form makes the turning point immediate: a controls shape, (h,k) controls position.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="y=a(x−h)²+k · vertex (h,k) · a>0 upward · |a| controls width"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function AG_S6({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=240,ox=60,oy=180,sc=28

  const svgX=x=>ox+x*sc
  const svgY=y=>oy-y*sc

  // Four focused steps, each teaching one vector concept.
  const steps=[
    {
      title:"A vector is direction + magnitude",
      col:"#2060c0",
      v:[4,3], w:null,
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The point (4, 3) is a <em>location</em>. The vector (4, 3) is a{" "}
          <strong style={{color:"#2060c0"}}>displacement</strong>: move 4 right and 3 up.
          Same numbers, completely different meaning.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.65rem 1rem",borderRadius:10,
            background:dark?"rgba(32,96,192,0.12)":"rgba(32,96,192,0.07)",
            border:"1.5px solid rgba(32,96,192,0.4)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
              color:"#2060c0",fontWeight:700,marginBottom:"0.2rem"}}>‖v‖ = √(vₓ² + vᵧ²)</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
              The <strong>magnitude</strong> is its length: Pythagoras on the components.
              <br/>
              v = (4, 3) → ‖v‖ = √(16+9) = √25 = <strong style={{color:"#2060c0"}}>5</strong>
            </div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7}}>
          The dashed lines on the graph are those two components, 4 across and 3 up, and the
          arrow closing that right triangle is the magnitude: 5.
        </div>
      </>,
    },
    {
      title:"Vector addition: chain the arrows",
      col:pal.warm,
      v:[3,1], w:[1,3],
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          Adding two vectors means <strong style={{color:pal.warmT}}>following one, then the other</strong>.
          Algebraically: add the components separately.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
              v = (3, 1)  +  w = (1, 3)
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.1rem",color:pal.warmT}}>↓  add component by component</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?`${pal.warm}14`:`${pal.warm}09`,
            border:`1.5px solid ${pal.warm}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              color:pal.warmT,fontWeight:800,marginBottom:"0.25rem"}}>
              v + w = (3+1, 1+3) = (4, 4)
            </div>
            {/* Each colour name wears the colour of the arrow it refers to.
                Three names printed in the same ink make the reader match
                "orange" to an arrow by hunting rather than by looking. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
              On the graph: follow <b style={{color:pal.warmT,fontWeight:800}}>v</b>, then follow{" "}
              <b style={{color:pal.sageT,fontWeight:800}}>w</b> from where v stopped.{" "}
              <b style={{color:"#9060e8",fontWeight:800}}>v + w</b> is the arrow straight to where you end up.
            </div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7}}>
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          {/* The angle comes out of a multiply and an add, with no
              trigonometry run at all, and that is what makes the rest
              obvious, so it leads rather than a definition of the dot
              product. */}
          Multiply the matching components, add them up, and back comes a{" "}
          <strong style={{color:pal.sageT}}>single number</strong> that already knows the angle
          between the two arrows. No trig function is evaluated anywhere in that.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
              v = (4, 0)  ·  w = (2, 2)
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.1rem",color:pal.sageT}}>↓  multiply pairs, then sum</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?`${pal.sage}14`:`${pal.sage}09`,
            border:`1.5px solid ${pal.sage}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              color:pal.sageT,fontWeight:800,marginBottom:"0.25rem"}}>
              v·w = 4·2 + 0·2 = 8 + 0 = 8
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
              Also equals ‖v‖·‖w‖·cosθ = 4·√8·cos45° = 8 ✓
            </div>
          </div>
        </div>
        <div style={{padding:"0.65rem 1rem",borderRadius:10,
          background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.sageT,
            fontWeight:800,marginBottom:"0.25rem"}}>What that number tells you</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
            <strong style={{color:pal.sageT}}>dot = 0</strong> → perpendicular (90°).{" "}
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          These two look square on the graph. Looking is not proof, so put the dot product on them:
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.04)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
              v = (3, 4)  ·  w = (−4, 3)
            </div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.1rem",color:"#c03050"}}>↓  multiply pairs, then sum</div>
          <div style={{padding:"0.6rem 1rem",borderRadius:10,
            background:dark?"rgba(192,48,80,0.12)":"rgba(192,48,80,0.07)",
            border:"1.5px solid rgba(192,48,80,0.45)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              color:"#c03050",fontWeight:800,marginBottom:"0.25rem"}}>
              v·w = 3·(−4) + 4·3 = −12 + 12 = 0 ✓
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
              Zero, so they are exactly perpendicular. The eye was right, and now it does not have to be.
            </div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.75,
          padding:"0.65rem 1rem",borderRadius:10,
          background:dark?"rgba(192,48,80,0.07)":"rgba(192,48,80,0.04)",
          border:"1px solid rgba(192,48,80,0.3)"}}>
          This test (multiply, add, check if zero) is how 3D engines check collision normals,
          how physics engines test forces, and how machine learning measures similarity.
          Much faster than computing any angle.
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
  function Arrow({x,y,col,label,dashed,fromX,fromY}){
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
      {label&&<text x={ex+(x>0?11:-11)} y={ey+(y>0?-9:16)} fontSize={18}
        fontFamily="Fraunces,serif" fill={col} textAnchor={x>0?"start":"end"} fontWeight="bold"
        stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">
        {label}
      </text>}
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
        {/* The point and vector contrast is the beat that matters, and it
            reads far harder as prose than as two cards side by side. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.55rem"}}>
          {[
            {col:pal.ink2,head:"point (4, 3)",body:"a location on the plane"},
            {col:"#2060c0",head:"vector (4, 3)",body:"a movement: 4 right and 3 up, from wherever you are"},
          ].map(({col,head,body})=>(
            <div key={head} style={{borderRadius:12,padding:"0.7rem 0.85rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:col}}>{head}</div>
              <div style={{fontSize:"1.08rem",color:pal.ink,lineHeight:1.5,marginTop:"0.25rem"}}>{body}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          Same numbers, entirely different concept.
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
           idea:"Dot product: a single number. Zero means perpendicular. It encodes the angle between two vectors without any trigonometry."},
        ].map(({col,sym,idea},i)=>(
          <div key={i} style={{padding:"0.85rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* The formula leads, its sentence follows. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
              color:col,fontWeight:800,marginBottom:"0.32rem",letterSpacing:"-0.01em"}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.6}}>{idea}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Progress dots */}
    <div style={{display:"flex",gap:"0.5rem",alignItems:"center",marginBottom:"0.8rem"}}>
      {steps.map((_,i)=>(
        <motion.button key={i} onClick={()=>setStep(i)}
          animate={{width:i===step?40:10,
            background:i===step?s.col:i<step?`${s.col}60`:dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"}}
          transition={{type:"spring",stiffness:300,damping:24}}
          style={{height:8,borderRadius:4,border:"none",cursor:"pointer",padding:0}}/>
      ))}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
        color:pal.ink2,marginLeft:"0.3rem"}}>{step+1}/{steps.length}</span>
    </div>

    {/* Main card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${s.col}55`,
        boxShadow:dark?`0 8px 40px ${s.col}22`:`0 8px 32px ${s.col}14`,
        transition:"border-color 0.4s,box-shadow 0.4s"}}>

      {/* Header */}
      <div style={{
        background:dark?"linear-gradient(135deg,#0e1428,#1a2048)":"linear-gradient(135deg,#1a2848,#2a3868)",
        padding:"0.85rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:"rgba(255,255,255,0.6)",marginBottom:"0.22rem"}}>step {step+1} of {steps.length}</div>
          <motion.div key={step} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,color:"#fff",lineHeight:1.2}}>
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
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
                color:"rgba(255,255,255,0.6)"}}>{l}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",
                color:col,fontWeight:800}}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e1218":"#f0f4ff"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
                stroke="rgba(32,96,192,0.07)" strokeWidth={1}/>}
              {gx>10&&gx<W-10&&<line x1={gx} y1={10} x2={gx} y2={H-10}
                stroke="rgba(32,96,192,0.07)" strokeWidth={1}/>}
            </g>
          })}
          {/* Axes: the slide reads vₓ and vᵧ off the picture, so both of them
              need numbers, not just the horizontal one. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc} dark={dark}/>

          {/* Step-specific rendering */}
          {step===0&&<>
            {/* Component dashes */}
            <line x1={ox} y1={oy} x2={svgX(v[0])} y2={oy}
              stroke={pal.warm} strokeWidth={2} strokeDasharray="5,4" opacity={0.7}/>
            <line x1={svgX(v[0])} y1={oy} x2={svgX(v[0])} y2={svgY(v[1])}
              stroke={pal.sage} strokeWidth={2} strokeDasharray="5,4" opacity={0.7}/>
            <text x={svgX(v[0]/2)} y={oy+18} fontSize={18} fontFamily="DM Mono"
              fill={pal.warm} textAnchor="middle" fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">vₓ={v[0]}</text>
            <text x={svgX(v[0])+14} y={svgY(v[1]/2)+4} fontSize={18} fontFamily="DM Mono"
              fill={pal.sage} fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke">vᵧ={v[1]}</text>
            <Arrow x={v[0]} y={v[1]} col="#2060c0" label="v"/>
            {/* Magnitude annotation */}
            <text x={svgX(v[0]/2)-12} y={svgY(v[1]/2)-8} fontSize={18} fontFamily="DM Mono"
              fill="#2060c0" fontWeight="bold"
              stroke={dark?"#0e1218":"#f0f4ff"} strokeWidth={3} paintOrder="stroke" transform={`rotate(-36,${svgX(v[0]/2)-12},${svgY(v[1]/2)-8})`}>
              ‖v‖=5
            </text>
          </>}

          {step===1&&w&&<>
            <Arrow x={v[0]} y={v[1]} col={pal.warm} label="v"/>
            {/* w translated to tip of v */}
            <Arrow x={w[0]} y={w[1]} col={pal.sage} label="w" fromX={v[0]} fromY={v[1]}/>
            {/* Sum arrow */}
            {vsum&&<Arrow x={vsum[0]} y={vsum[1]} col="#9060e8" label="v+w" dashed={false}/>}
            {/* w from origin dashed */}
            <Arrow x={w[0]} y={w[1]} col={pal.sage} dashed/>
          </>}

          {step===2&&w&&<>
            <Arrow x={v[0]} y={v[1]} col={pal.warm} label="v"/>
            <Arrow x={w[0]} y={w[1]} col={pal.sage} label="w"/>
            {/* Angle arc */}
            {/* The arc closes on w's own direction, +45°, and w = (2, 2) sits
                at exactly that. Computed at MINUS 45° the one mark
                identifying the angle between v and w sweeps BELOW the x-axis
                while w climbs above it. */}
            <path d={`M ${ox+40},${oy} A 40,40 0 0,0 ${(ox+40*Math.cos(Math.PI/4)).toFixed(1)},${(oy-40*Math.sin(Math.PI/4)).toFixed(1)}`}
              fill="none" stroke={pal.sage} strokeWidth={2} opacity={0.75}/>
            <text x={ox+48} y={oy-20} fontSize={17} fontFamily="DM Mono"
              fill={pal.sage} fontWeight="bold"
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
        </svg>
      </div>

      {/* Explanation */}
      <div style={{padding:"0.9rem 1.2rem",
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
          style={{padding:"0.45rem 1rem",borderRadius:8,border:"none",
            cursor:step===0?"default":"pointer",
            background:step===0?"transparent":dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
            color:step===0?pal.ink2:pal.ink,fontFamily:"'DM Mono',monospace",
            fontSize:"0.95rem",fontWeight:700,opacity:step===0?0.3:1,transition:"all 0.15s"}}>
          ← prev
        </motion.button>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",color:pal.ink2}}>
          {step<steps.length-1?"next: "+steps[step+1].title.split(":")[0].split(",")[0].trim():"all done"}
        </div>
        <motion.button whileHover={{x:2}} whileTap={{scale:0.96}}
          onClick={()=>setStep(s=>Math.min(steps.length-1,s+1))}
          disabled={step===steps.length-1}
          style={{padding:"0.45rem 1rem",borderRadius:8,border:"none",
            cursor:step===steps.length-1?"default":"pointer",
            background:step===steps.length-1?"transparent":s.col,
            color:"#fff",fontFamily:"'DM Mono',monospace",
            fontSize:"0.95rem",fontWeight:700,opacity:step===steps.length-1?0.3:1,
            transition:"all 0.15s"}}>
          next →
        </motion.button>
      </div>
    </motion.div>

    {/* `quick`: multiply, add, read the sign. The arithmetic really is a
        one-liner, and the card says so rather than pretending otherwise. */}
    <MCQ dark={dark} topic="The dot product as a test" accent={"#2060c0"} flavour="quick"
      bridge="Multiply the matching components, add the two results, and a right angle either shows up as zero or it does not. Two vectors now, and no picture to lean on."
      coachTip="A negative component makes one of the two products negative, and that product is still added rather than quietly dropped."
      q={<>Take <b style={{color:"#2060c0",fontWeight:800}}>v = (2, 6)</b> and{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>w = (3, −1)</b>. What is{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>v · w</b>, and what does it tell you?</>}
      options={[
        "v·w = 0, so the vectors are perpendicular (90° apart)",
        "v·w = 20, so they point in the same direction",
        "v·w = 12, so they form a 45° angle",
        "v·w = −12, so they point in opposite directions",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#2060c0"} formula="v · w = 2·3 + 6·(−1) = 0"
          caption={<>Matching components multiply, then the two products add. A total of zero means exactly 90°.</>}/>
        <ExNote dark={dark} accent={"#2060c0"} label="Notice what you did not do">
          You never drew the vectors, never measured anything and never touched a trig function.
          Perpendicular was settled by <strong>one arithmetic line</strong>.
        </ExNote>
      </>}
      takeaway={<>The sign of the dot product is already an answer: positive means the two point broadly the same way, negative broadly opposite, zero exactly square.</>}
      hint="You do not need an angle here, you need one number. Work out what that number has to be for two vectors to sit exactly square, then see whether these two reach it."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Dot product zero means perpendicular. Faster than computing any angle: just multiply and add.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="‖v‖=√(vₓ²+vᵧ²) · v+w add components · v·w=0 means 90°"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function AG_S7({next,dark}){
  const pal=P(dark)
  // The translate arrowhead below takes a useId-generated marker id. A
  // document-global id such as <marker id="arw"> is a hazard in a module that
  // deliberately keeps every visited slide mounted: any second instance of
  // the marker anywhere in the page wins the lookup and the arrow silently
  // takes the wrong head.
  const arwId=`arw-${useId()}`
  const[mode,setMode]=useState("translate")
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
      what:"Preserves: shape, angles. Changes: lengths ×2, area ×4."},
    rotate:{col:"#7050d0",label:"Rotate 90°",tag:"(x,y) → (−y, x)",
      fn:([x,y])=>[-y,x],
      // The swap is what makes this case readable, so it leads rather than
      // the general machinery of applying sin and cos.
      annotation:"A quarter turn swaps the two coordinates and negates one of them. The general rotation runs on sin and cos, and at 90° those collapse to 0 and 1, leaving exactly that.",
      detail:"A=(0,0)→(0,0)  B=(3,0)→(0,3)  C=(0,2)→(−2,0)",
      what:"Preserves: shape, size, distances. Changes: orientation only."},
  }

  const cur=transforms[mode]
  const tfmd=orig.map(cur.fn)
  const polyPts=pts=>pts.map(([x,y])=>`${svgX(x).toFixed(1)},${svgY(y).toFixed(1)}`).join(" ")

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One triangle, three completely different kinds of change done to it." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Transformations</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Move, scale and rotate, all as operations on coordinates.
        </div>
        {/* The three operations are the substance and become chips; the
            sentence about switching between tabs is the tab row itself. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>
          Every animation, every 3D game, every robot arm runs on three operations. Three.
        </div>
        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
          {[
            {col:pal.warm,n:"translate",op:"add"},
            {col:pal.sage,n:"scale",op:"multiply"},
            {col:"#7050d0",n:"rotate",op:"sin and cos"},
          ].map(({col,n,op})=>(
            <span key={n} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:col,background:dark?`${col}1c`:`${col}12`,
              border:`1px solid ${col}77`,borderRadius:16,padding:"0.25rem 0.7rem"}}>
              {n} <span style={{opacity:0.7}}>({op})</span>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.08rem",color:pal.ink2,marginTop:"0.5rem",lineHeight:1.6}}>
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
            onClick={()=>setMode(key)}
            whileTap={{scale:0.97}}
            style={{flex:1,padding:"0.75rem 0.5rem",border:"none",cursor:"pointer",
              textAlign:"center",
              background:mode===key
                ?dark?"rgba(0,0,0,0.35)":"rgba(0,0,0,0.08)"
                :dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
              borderBottom:mode===key?`3px solid ${col}`:"3px solid transparent",
              transition:"all 0.2s"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:mode===key?col:pal.ink2,
              fontWeight:mode===key?800:600,
              transition:"color 0.2s"}}>{label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              color:mode===key?col:pal.ink2,marginTop:"0.12rem",
              opacity:mode===key?0.9:0.5}}>
              {key==="translate"?"add":key==="scale"?"multiply":"sin/cos"}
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
        {/* The transformation rule is the object of the slide. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",
          color:cur.col,fontWeight:800,letterSpacing:"-0.01em"}}>{cur.tag}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
          color:cur.col,opacity:0.7,textAlign:"right",maxWidth:120,lineHeight:1.3}}>
          {cur.what.split(".")[0]}
        </div>
      </motion.div>

      {/* SVG */}
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
            <text key={v} x={svgX(v)} y={oy+16} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#a09070"} textAnchor="middle">{v<0?`−${-v}`:v}</text>
          ))}
          {[1,2,3,4].map(v=>(
            <text key={v} x={ox-8} y={svgY(v)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#a09070"} textAnchor="end">{v}</text>
          ))}

          {/* Original, always visible as ghost */}
          <polygon points={polyPts(orig)}
            fill="none"
            stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.15)"}
            strokeWidth={2} strokeDasharray="5,4"/>
          <text x={svgX(1)} y={svgY(-0.4)} fontSize={13} fontFamily="DM Mono"
            fill={dark?"rgba(255,255,255,0.35)":"rgba(0,0,0,0.3)"} textAnchor="middle">
            original
          </text>

          {/* Translate: arrow showing displacement */}
          {mode==="translate"&&<>
            <defs>
              <marker id={arwId} markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                <path d="M0,0 L0,6 L8,3 z" fill={pal.warm} opacity={0.65}/>
              </marker>
            </defs>
            <line x1={svgX(1.5)} y1={svgY(0.6)} x2={svgX(3.2)} y2={svgY(1.4)}
              stroke={pal.warm} strokeWidth={1.5} strokeDasharray="4,3"
              markerEnd={`url(#${arwId})`} opacity={0.65}/>
            <text x={svgX(2.2)} y={svgY(0.85)} fontSize={17} fontFamily="DM Mono"
              fill={pal.warm} fontWeight="bold"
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
            <text x={svgX(1.8)} y={svgY(1.5)} fontSize={17} fontFamily="DM Mono"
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
                fontSize={17} fontFamily="DM Mono" fill={cur.col}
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
            fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:pal.ink,lineHeight:1.7}}>
          {cur.annotation}
        </motion.div>

        {/* Row 2: vertex detail */}
        <motion.div key={`det${mode}`} initial={{opacity:0}} animate={{opacity:1}}
          transition={{duration:0.25,delay:0.1}}
          style={{padding:"0.6rem 1.2rem",
            background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.03)",
            fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
            color:cur.col,fontWeight:700,lineHeight:1.6}}>
          {cur.detail}
        </motion.div>
      </div>
    </motion.div>

    {/* What each preserves, typographic table */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        fontWeight:800,marginBottom:"0.6rem"}}>What each operation preserves</div>
      <div style={{display:"flex",flexDirection:"column",gap:0}}>
        {[
          {col:pal.warm,name:"Translate",keep:"shape · size · angles · distances",changes:"position"},
          {col:pal.sage,name:"Scale",keep:"shape · angles",changes:"size (×factor²) · distances"},
          {col:"#7050d0",name:"Rotate",keep:"shape · size · angles · distances",changes:"orientation"},
        ].map(({col,name,keep,changes},i)=>(
          <div key={name} style={{display:"grid",gridTemplateColumns:"80px 1fr 1fr",
            gap:"0.8rem",alignItems:"start",padding:"0.65rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
              color:col,fontWeight:800}}>{name}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
              color:pal.ink,lineHeight:1.5}}>
              <span style={{color:pal.sageT,fontWeight:700}}>✓ </span>{keep}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
              color:pal.ink2,lineHeight:1.5}}>
              <span style={{color:"#c03050",fontWeight:700}}>↻ </span>{changes}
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
      bridge="The rotate tab swung a whole triangle round to (−y, x), relabelling the vertices as it went. One point this time, and the rule has to be applied from memory rather than watched."
      coachTip="Every option is built from the same two digits, so nothing can be recognised on sight; the rule has to be applied and then believed."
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
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        (−4,3). Every frame on your screen is these three operations, billions of times per second.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="translate: +offset · scale: ×factor · rotate: (xcosθ−ysinθ, xsinθ+ycosθ)"/>
      <Next dark={dark} onClick={next}/>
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
  return <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
    color:pal.ink,lineHeight:1.34,letterSpacing:"-0.012em",marginBottom:"0.8rem",
    borderLeft:`4px solid ${col}`,paddingLeft:"0.8rem"}}>{children}</div>
}

function AG_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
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
         It tells you which <strong style={{color:"#2060c0"}}>curve</strong> you are on.
       </AppClaim>
       <ExSteps dark={dark} accent="#2060c0" steps={[
         <>Two satellites send the same tick; it reaches you at two different
           moments. That gap is not really about time, it is a{" "}
           <strong>difference of distances</strong> to two fixed points.</>,
         <>Hold that difference constant and you have drawn a{" "}
           <strong style={{color:"#2060c0"}}>hyperbola</strong> with the satellites as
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
           exactly, so the Golden Gate's cables are parabolas, and one number, a,
           sets every hanger's length.</>,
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
         <>Equal distance means they arrive in step and reinforce: one point of light
           instead of a blur. The f in <strong style={{color:pal.sageT}}>y = x²/4f</strong>{" "}
           is that focal distance, the p you counted off the grid two slides back,
           and 2.4 metres of this curve is Hubble's primary mirror.</>,
       ]}/>
     </>},
    {icon:"🎮",col:"#7050d0",label:"Computer Graphics",
     formula:"R·v and n·l",
     title:"Every pixel on screen",
     body:<>
       <AppClaim dark={dark} col="#7050d0">
         A GPU has no idea what a dragon looks like. It multiplies{" "}
         <strong style={{color:"#7050d0"}}>coordinates</strong>, very fast.
       </AppClaim>
       <ExSteps dark={dark} accent="#7050d0" steps={[
         <>Move, turn and scale are each a matrix, and matrices{" "}
           <strong>compose</strong>: a whole chain of them collapses into one before a
           single vertex is touched. Each corner then costs one multiply.</>,
         <>Shading costs a <strong style={{color:"#7050d0"}}>dot product</strong>:
           n · l is the cosine between the surface normal and the light, so “how lit
           is this face” is a multiply-and-add. Hundreds of millions of triangles a
           frame, and the mathematics never outgrows the last two slides.</>,
       ]}/>
     </>},
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"No new maths on this one. Just where every bit of it actually lands." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Applications</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Descartes's one idea is still running the world.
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
            <span key={n} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:col,background:dark?`${col}1c`:`${col}12`,
              border:`1px solid ${col}77`,borderRadius:16,padding:"0.25rem 0.7rem"}}>{n}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          Four fields, and not one of them reaches for a formula you have not already
          met on this module. Not one.
        </div>
      </div>
    </motion.div>

    {picked===null&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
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
          style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${picked===i?col:`${col}50`}`,
            boxShadow:picked===i?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          {/* `background` is declared once in this object: a duplicate means
              the flat "none" never applies. */}
          <button onClick={()=>setPicked(picked===i?null:i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked===i?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",transition:"background 0.2s"}}>
            <div style={{width:44,height:44,borderRadius:"50%",
              background:dark?`${col}25`:`${col}15`,border:`2px solid ${col}55`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1.4rem",flexShrink:0}}>{icon}</div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:col,fontWeight:800,
                textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.18rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
                color:picked===i?col:pal.ink,fontWeight:700,transition:"color 0.2s"}}>{title}</div>
            </div>
            <div style={{textAlign:"right",flexShrink:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:col,fontWeight:700,marginBottom:"0.2rem",maxWidth:130}}>{formula}</div>
              <motion.span animate={{rotate:picked===i?180:0}} transition={{duration:0.25}}
                style={{color:col,opacity:0.7,display:"inline-block",fontSize:"0.85rem"}}>▼</motion.span>
            </div>
          </button>
          <AnimatePresence>
            {picked===i&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0.8rem 1.2rem 1rem",borderTop:`1px solid ${col}33`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>{body}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{padding:"1rem 1.2rem",borderRadius:14,marginBottom:"0.9rem",
        background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        border:`1.5px solid ${pal.warm}55`,
        fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
      You started with two numbers per point. You've arrived at the mathematics that steers satellites, renders game worlds, and holds bridges up.
      <strong style={{color:pal.warmT}}> That's what Descartes set in motion.</strong>
    </motion.div>

    {/* `last`: the final question of the Learn track, and the one that sends
        the GPS card's claim back through actual numbers. Pi names what the
        four options actually disagree about, rather than repeating the hint's
        move of turning the time into a distance. */}
    <MCQ dark={dark} topic="From a measurement to a curve" accent={pal.warm} flavour="last"
      bridge="The GPS card claimed that one timing difference between two satellites pins you to a whole curve, and then left the claim there. Here are the numbers behind it."
      coachTip="Every option pairs a curve with the rule that defines it, so the question is which of those rules your one measurement actually states."
      q={<>Two satellites reach you <b style={{color:pal.warmT,fontWeight:800}}>0.00001 s</b> apart, and the
        signal travels at <b style={{color:pal.sageT,fontWeight:800}}>3×10⁸ m/s</b>. That single
        measurement puts you somewhere on which <b style={{color:"#7050d0",fontWeight:800}}>curve</b>?</>}
      options={[
        "A hyperbola (the points where the distance difference to two foci is constant)",
        "A circle (equidistant from both satellites)",
        "A parabola (one focus at each satellite)",
        "An ellipse (the sum of distances is constant)",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="0.00001 × 3×10⁸ = 3000 m"
          caption={<>The time gap, turned into the only thing it can honestly become: a gap in distance.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="What you actually learned">
          Not either satellite's range, but the <strong>difference</strong> between the two. A constant
          difference of distances to two fixed points is precisely a <strong>hyperbola</strong>, so the
          measurement hands you that whole curve at once.
        </ExNote>
      </>}
      takeaway={<>A timing measurement never gives you a position, it gives you a curve. Position is what you get where several of those curves intersect, which is why a fix needs more than one satellite pair.</>}
      hint="Turn the time gap into a distance gap before thinking about shapes at all. Then ask what that number is a distance of: one satellite's range, or something that involves both of them."
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.1rem",color:pal.ink,lineHeight:1.85}}>
        A hyperbola: the conic the Greeks studied for pure beauty now navigates the world.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="GPS=hyperbolas · bridges=parabolas · telescopes=parabolas · graphics=matrices"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}55`}} whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warm},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.1rem",fontWeight:700,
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
  {accent:pal.sage,content:({next,dark})=><AG_S4 next={next} dark={dark}/>},
  {accent:"#d04808",content:({next,dark})=><AG_S5 next={next} dark={dark}/>},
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
  // The mount greeting and the two scroll-then-speak delays below keep their
  // handles, so navigating away inside them cannot fire coachSay and a scroll
  // into a tree that no longer exists.
  const later=useTimers()
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  const MSGS=[
    "Two numbers per point is the entire trick.",
    "Descartes looked at geometry and said it needed numbers.",
    "Three ways to write the same line: pick the one you like.",
    "One ellipse is the reason Earth does not drift into the sun.",
    "Here's the circle's whole secret: it's just the distance formula wearing a costume.",
    "Parabolas bend light on purpose. That's not a metaphor, that's literally your satellite dish.",
    "Vectors only care where you are headed, and how hard.",
    "Every zoom, flip and pan on your screen is one of these three moves.",
    "Your phone is doing hyperbola maths right now to locate you.",
  ]
  useEffect(()=>{piSilence();stopSpeaking();later(()=>{if(MSGS[0])coachSay("exploring",MSGS[0])},800)},[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    later(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
      if(MSGS[nextSlide])coachSay("exploring",MSGS[nextSlide])
    },80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){
    stopSpeaking();piSilence()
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
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
        <span style={{color:pal.ink}}>y=</span><span style={{color:pal.warmT}}>m</span><span style={{color:pal.ink}}>x+</span><span style={{color:pal.sageT}}>b</span>
      </div>
      <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.line x1="10" y1="72" x2="140" y2="14" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.1,ease:"easeInOut",delay:0.25}}/>
        <circle cx="75" cy="43" r="4.5" fill={pal.sage}/>
      </svg>
    </div>

    <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>Where algebra and geometry became one.</h1>
    <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>In 1637 Descartes wanted one thing: every shape written as an equation, every equation drawn as a shape. What came out of it was the coordinate plane, and with it the whole physical world turned into something you calculate rather than something you draw.</p>

    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
      {[
        {icon:"🎯",label:"GPS coordinates"},
        {icon:"🖥️",label:"Computer graphics"},
        {icon:"🛰️",label:"Satellite orbits"},
        {icon:"🏗️",label:"Architecture blueprints"},
      ].map((app,i)=>(
        <motion.div key={app.label}
          initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
          style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,
            padding:"0.7rem 0.4rem",textAlign:"center"}}>
          <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
          <div style={{fontSize:"0.8rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div>
        </motion.div>
      ))}
    </div>

    {/* The one strip on this screen that knows who is arriving. */}
    <ChapterVoice n={9} dark={darkMode} style={{marginBottom:"1.8rem"}}
      first={<>Descartes' idea was that a shape and an equation can be <b style={{color:pal.ink}}>the same object seen twice</b>. Accept that and geometry becomes something you can compute instead of something you have to see.</>}/>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>{[{key:"learn",icon:"⊕",label:"Learn",accent:pal.warm,desc:"Coordinates, lines, conics, circles, parabolas, vectors, transformations, and where all of it turns up."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Sixteen questions, three lives, two hints. A score at the end, and an explanation after every single answer."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",color:accent,marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"1.05rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div></motion.div>
  
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.72rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div><div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>{slides.map((sl,i)=>{
    if(!visited.has(i) && i!==slide) return null
    return <div key={i} style={{display:i===slide?"block":"none"}}>
      <motion.div initial={{opacity:0,y:24,scale:0.98}} animate={{opacity:1,y:0,scale:1}}
        transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
        style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderTop:`3px solid ${sl.accent}`,
          borderRadius:18,padding:"2.2rem 2.4rem",
          boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
        <SlideScope id={"m9s"+i}>{sl.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
      </motion.div>
    </div>
  })}</div></div>
}
