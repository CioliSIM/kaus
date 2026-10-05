import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})
// Multi-digit unicode superscript exponents (e.g. "2³⁰") render with digits
// at inconsistent heights in most fonts, because the single-digit superscript
// codepoints are drawn from different Unicode blocks. Any run of 2+
// superscript-digit characters is split out into a real <sup> with normal
// digits, which every font aligns correctly. A single superscript digit is
// left untouched, since it renders fine.
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}

// One AudioContext for the whole module, created on first use. Browsers cap
// the number of live contexts per page (Chrome allows six); past the cap the
// constructor throws, the catch swallows it, and every sound in the module
// dies silently for the rest of the session with nothing in the console to
// say why. Eight or nine answered questions is enough to reach that cap if a
// context is built per call, so one shared context is kept and resumed when
// the browser has suspended it.
let _audioCtx=null
function audioCtx(){
  if(!_audioCtx){
    const AC=window.AudioContext||window.webkitAudioContext
    if(!AC)return null
    _audioCtx=new AC()
  }
  if(_audioCtx.state==="suspended"){try{_audioCtx.resume()}catch{}}
  return _audioCtx
}
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}



// Coach Pi's inline reaction pools: warm, varied correct-answer lines and
// never-scolding wrong-answer lines, picked with an anti-repeat helper so the
// exact same line never lands twice in a row at any one call site. One short
// sentence each, nothing the reader does not need.
const CORRECT_LINES=[
  "You turned a hard multiplication into easy addition, exactly like Napier.",
  "You read the exponent as the answer, not the mystery.",
  "That's the log-and-exponent flip clicking into place.",
  "You counted the multiplications instead of doing them.",
  "Logs are exponents in disguise, and you saw through the disguise.",
  "This is why calculators, scientists and engineers lean on logs.",
  "You treated it as a scale, not an ordinary number line.",
  "One formula, any base, and you used it like it was nothing.",
]
const LOG_WRONG_LINES=[
  "Base and exponent got swapped. Happens constantly. Look again.",
  "Check which quantity is doing the counting here.",
  "Nothing lost. Check which of the three laws applies.",
  "Try rewriting it in exponential form and see what falls out.",
  "A reasonable first guess. Have another look.",
  "Right track. Check the base again.",
  "Close in spirit. One more look before you lock it in.",
]
function randomVariant(arr,ref){
  if(!arr||arr.length===0)return""
  if(arr.length===1)return arr[0]
  let idx=Math.floor(Math.random()*arr.length)
  if(idx===ref.current)idx=(idx+1)%arr.length
  ref.current=idx
  return arr[idx]
}

// There is no generic pool of challenge intros: a question either carries a
// `bridge` written for it, handed over from the lesson above, or Pi stays
// quiet.

// -- Axes ---------------------------------------------------------------------
// These plots are drawn in the cartesian plane with the axes and the values
// on them made explicit. A curve floating on grey threads is a PICTURE of a
// curve; the same curve on a numbered frame is a curve that can be READ.
//
// The frame must not compete with the curve. So, deliberately: recessive ink
// and never an accent colour, numbers in a text token rather than the curve's
// colour, a tick step that is CHOSEN so ticks land no closer than ~26px apart
// (a plot that labels every unit is a ruler, not a graph), nothing drawn
// outside the box, no grid, and a single 0 at the origin.
//
// `sx` and `sy` are pixels per unit and are deliberately separate: these
// plots squash one axis against the other so the shape fits, and ticks that
// ignored that would be lies.
//
// Every module owns its own copy of this helper, by project convention.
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
  // the origin, which would print lies, the labels move to the roomy side of
  // the axis.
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

// Every slide's eyebrow runs through here: a small coloured tick before the
// words, which reads as "new section" before a word of it has been read, plus
// slightly larger and more widely tracked type. `center` mirrors the one
// centered hero (S0).
function SlideEyebrow({dark,color,children,center}){
  const pal=P(dark)
  const col=color||pal.sand
  return <div style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
    gap:"0.55rem",marginBottom:"0.6rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
      color:col,textTransform:"uppercase",letterSpacing:"0.16em"}}>{children}</div>
  </div>
}

// The shared "CHALLENGE" banner every question in this module opens with: an
// icon, the word itself, the per-question label as a filled pill, and a
// gradient rule underneath, so there is zero ambiguity that the slide has
// just switched from reading to being tested.
//
// ── The challenge system ─────────────────────────────────────────────────────
// Questions that all announce themselves identically and then roll a line out
// of a generic pool read as a dead spot: the line is not about the question
// and not about the slide, and by the third one it has stopped being read.
//
// Two things prevent that, and the banner is extended rather than replaced so
// its existing call sites keep working unchanged. A challenge declares what
// KIND of moment it is, a quick check, a trap, a prediction, the last one on
// this idea, so consecutive questions stop looking identical. And `bridge`
// gives Pi a line written for THAT question, carrying over from what the
// slide has just taught. There is no fallback pool: a challenge either has
// something worth saying or Pi stays quiet.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

function ChallengeBanner({col,label,dark,flavour="work"}){
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",
      gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
      </div>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
        background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{label}</span>}
    </div>
    {/* The rule under the banner carries the flavour too, so two questions on
        one slide differ even at a glance with the words out of focus. */}
    {FLAV.rule==="solid"
      ? <div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the test, ABOVE the question, because it
// is about what you have just read rather than about a question you have not
// reached yet.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return<div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
    <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
  </div>
}


// The scoped rule below turns every <strong> already written into these
// explanation strings into a tinted monospace value in ITS OWN inline colour,
// so computed values and punchlines pop out of the prose with no rewriting of
// the explanation content. A grey block around a number would cut the
// sentence into pieces and say only "this is a number", leaving the words
// that give it meaning visually demoted, so the value keeps its monospace and
// gains a coloured rule underneath instead, which holds it inside its
// sentence. The body is at reading size, and the header says How it follows
// because the point itself is stated above this panel rather than buried
// under it.
function ExplainPanel({children,dark,col}){
  const pal=P(dark)
  return<div className="mcq-explain">
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:col||pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// `takeaway` is the one generalisable sentence worth carrying past this
// question, on its own tinted strip so it is never just the last clause of a
// paragraph. It leads, at heading size, and on a wrong answer too: the reader
// who has just missed the question is the one who most needs the point stated
// outright before the working explains where it comes from.
function Takeaway({dark,children}){
  const pal=P(dark)
  if(!children)return null
  return<motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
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

// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.
function PlayNote({dark,col,change,watch,proves}){
  const pal=P(dark)
  return<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
    gap:"0.4rem",marginTop:"0.55rem"}}>
    {[
      {k:"you change",v:change,strong:false},
      {k:"watch",v:watch,strong:false},
      {k:"it proves",v:proves,strong:true},
    ].map(({k,v,strong})=>(
      <div key={k} style={{borderRadius:10,padding:"0.5rem 0.7rem",
        border:`1.5px solid ${strong?col:pal.bdr}`,
        background:strong?(dark?`${col}16`:`${col}0b`):"transparent"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.76rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",
          color:strong?col:pal.ink2,opacity:strong?1:0.75,marginBottom:"0.18rem"}}>{k}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:strong?"1.12rem":"1.02rem",
          color:strong?pal.ink:pal.ink2,lineHeight:1.5,fontWeight:strong?700:500}}>{v}</div>
      </div>
    ))}
  </div>
}


// Per-slide narration that blocks nothing. Pi never speaks on mount: it
// silently waits for the reader's own first move on the slide (a pointerdown
// or a scroll, one-shot window listeners) and only then says its one line.
// Takes {dark, beats}.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves the answers already given, while this intro arms a listener on
  // `window`, which does not care which slide is on screen. Clicking Next is
  // itself a pointerdown, so without a guard the slide being left opens ITS
  // intro while hidden and its Coach speaks with priority, interrupting
  // whatever else is talking; two guides then advance against each other and
  // the visible box dies mid sentence and comes back.
  // A slide hidden with display:none has no offsetParent; one merely scrolled
  // past still has one. That is the distinction this needs.
  const onScreen=()=>{const el=anchorRef.current;return !!el&&el.offsetParent!==null}
  useEffect(()=>{
    let fired=false
    function trigger(){
      if(fired||!onScreen())return   // off-screen slide: stay armed
      fired=true
      setOpen(true)
      window.removeEventListener("pointerdown",trigger)
      window.removeEventListener("scroll",trigger,true)
    }
    window.addEventListener("pointerdown",trigger)
    window.addEventListener("scroll",trigger,true)
    return()=>{
      window.removeEventListener("pointerdown",trigger)
      window.removeEventListener("scroll",trigger,true)
    }
  },[])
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

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}

// Custom drag-based slider: rounded filled track, larger draggable thumb,
// clear readout. Pointer-driven, with no native <input type="range">, so
// touch and mouse behaviour and styling stay controlled and consistent across
// browsers. The instruction belongs on the control, so `pulse` breathes a
// halo around the thumb until the first touch and a slide can trade its
// sentence of stage directions for a pill while the grab target still
// announces itself.
function RangeSlider({value,min,max,step=1,onChange,color,dark,pulse}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const[touched,setTouched]=useState(false)
  const clamp=v=>Math.min(max,Math.max(min,v))
  function valAt(clientX){
    if(!trackRef.current)return value
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/Math.max(1,rect.width)))
    const raw=min+t*(max-min)
    const decimals=(String(step).split(".")[1]||"").length
    return clamp(parseFloat((Math.round(raw/step)*step).toFixed(decimals)))
  }
  function down(e){e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);setTouched(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=Math.max(0,Math.min(100,(value-min)/(max-min)*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"
  return <div ref={trackRef}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    style={{position:"relative",display:"flex",alignItems:"center",width:"100%",
      height:34,touchAction:"none",cursor:dragging?"grabbing":"pointer"}}>
    <div style={{position:"absolute",left:0,right:0,height:8,borderRadius:999,
      background:`linear-gradient(to right, ${color} 0%, ${color} ${pct}%, ${trackBg} ${pct}%, ${trackBg} 100%)`}}/>
    {pulse&&!touched&&<motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
      style={{position:"absolute",top:"50%",width:24,height:24,borderRadius:"50%",
        transform:"translate(-50%,-50%)",pointerEvents:"none"}}>
      <motion.div animate={{scale:[1,2.1,1],opacity:[0.7,0,0.7]}}
        transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}
        style={{width:"100%",height:"100%",borderRadius:"50%",border:`2.5px solid ${color}`}}/>
    </motion.div>}
    <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
      style={{position:"absolute",top:"50%",width:24,height:24,borderRadius:"50%",
        background:color,border:`3px solid ${dark?"#1a1510":"#ffffff"}`,
        boxShadow:"0 2px 8px rgba(0,0,0,0.35)",transform:"translate(-50%,-50%)",
        pointerEvents:"none"}}/>
  </div>
}

// The standing replacement for a sentence of stage directions: two or three
// words, a moving arrow, one pill.
function DoPill({dark,col,icon="↔",children,center}){
  return<div style={{display:"flex",justifyContent:center?"center":"flex-start"}}>
    <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
      fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:col,
      background:dark?`${col}22`:`${col}12`,border:`1.5px solid ${col}`,
      borderRadius:20,padding:"0.4rem 1rem"}}>
      <motion.span animate={(icon==="↕"||icon==="↓")?{y:[0,4,0]}:{x:[0,4,0]}}
        transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
        style={{display:"inline-block"}}>{icon}</motion.span>
      {children}
    </div>
  </div>
}

// The object a slide is about, at hero size, with the live part in its own
// colour. A slide's equation goes here rather than at 1.05rem inside a
// paragraph.
function Hero({dark,children,sub,subCol}){
  const pal=P(dark)
  return<div style={{textAlign:"center",marginBottom:"1rem"}}>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.25rem",fontWeight:800,
      color:pal.ink,lineHeight:1.24,letterSpacing:"-0.02em"}}>{children}</div>
    {sub&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
      color:subCol||pal.ink2,marginTop:"0.32rem"}}>{sub}</div>}
  </div>
}

function Next({dark,onClick}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.sage,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>Got it →</motion.button>}

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it has been picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────
// One paragraph per explanation gives every explanation in the project the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead; a call site picks the one
// or two that fit ITS idea, which is what keeps every explanation looking
// like itself rather than like a template. See _EXPLANATION_STANDARD.md.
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

// Numbered boxes make every argument look like an assembly manual, and the
// number tells the reader nothing the order of the lines is not already
// telling them. The steps hang off one accent rail, and the final line, where
// the answer lands, carries the weight.
export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return<div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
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

// The closed button carries a slow looping pulse-ring, the standard cue that
// there is something here worth trying, plus a periodic wiggle on the bulb,
// and the reveal gets a gradient header, a spring-in bulb pop and a soft
// shadow, so asking for the hint reads as a small reward rather than a plain
// expand.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const[shown,setShown]=useState(false)
  if(!hint)return null
  const col=accent||pal.sand
  return<div style={{marginBottom:"0.9rem"}}>
    {!shown?<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
      animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
      transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
      onClick={()=>{setShown(true);onOpen&&onOpen()}}
      style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
        border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.15rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",color:col,fontWeight:700,letterSpacing:"0.04em"}}>
      <motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
        style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
      <span>Need a hint?</span>
    </motion.button>:<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
      transition={{type:"spring",stiffness:300,damping:20}}>
      <div style={{borderRadius:14,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
        <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,padding:"0.65rem 1.15rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
            style={{fontSize:"1.12rem",display:"inline-block"}}>💡</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
        </div>
        {/* The hint payload gets as much attention as the button that opens
            it: the text is at 1.25rem, it arrives one sentence at a time, and
            anything an author marked with strong gets the tinted monospace
            treatment the explanation panel already uses, so a log law inside
            a hint reads as a law. */}
        <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",border:`1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
          {/* Pi hands the hint over himself, and each sentence is a separate
              beat, so a two-sentence hint reads as the two moves it is. Pi is
              silent here on purpose: the text beside him IS the delivery, and
              a second voice over the challenge coach would be two Pis at
              once. */}
          {/* The beats are not numbered. A 0.72rem digit inside a 22px filled
              disc is too small to read comfortably and too heavy to ignore,
              so it does the worst of both: it takes the eye off the sentence
              without being legible itself. It carries no information either,
              since two or three sentences read top to bottom already ARE in
              order.

              What stands in its place is a thread: a hairline rail with a dot
              on each beat, the same sequence expressed by position instead of
              by notation. The last dot wears a soft ring, so the payoff line
              is marked as the landing point without a word.

              The dots align themselves. A marker nudged onto the first line
              with a hand-tuned margin drifts the moment the type size
              changes, so each marker sits in a cell exactly one line-height
              tall and centres inside it, which puts it on the first line at
              any size, and the rail runs from the first dot's centre to the
              last one's by construction. */}
          {/* An array of nodes is accepted as the beats directly. A hint
              carrying a <strong> has to be JSX, and if only plain strings
              became beats such a hint would fall to the single-node branch
              and print as one undifferentiated paragraph, losing the rail,
              the dots and the staggered entrance. */}
          {(()=>{
            const parts=(Array.isArray(hint)
              ? hint.filter(Boolean)
              : typeof hint==="string"
              ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
              : [hint])
            const many=parts.length>1
            const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
            return<div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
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
                  return<motion.div key={i}
                    initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                    transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                    style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",marginTop:i?"0.9rem":0}}>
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

// ── The slide verdict ────────────────────────────────────────────────────────
// Nothing on a slide is meant to be dead and static. A slide that ends the
// same way whether it is walked straight through or fought for twenty minutes
// says nothing back, so every question on a slide reports how it went, first
// try or not, hint opened or not, and Pi reads that back at the foot of the
// slide.
//
// It is deliberately NOT a score. The slide that had to be returned to gets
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",accent,coachTip,flavour,bridge,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and reused as both the visible
  // feedback header AND the message handed to the embedded Coach, so whatever
  // it optionally speaks always matches what is already on screen.
  const[reaction,setReaction]=useState("")
  // An anti-repeat ref born fresh inside each instance only ever stops ONE
  // question from repeating itself, never two siblings on one slide landing
  // on the same line by chance. A slide mounting several questions hands down
  // ONE shared ref pair; a single-question slide passes nothing and keeps its
  // own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the law that applies, the trap,
  // what to look at first. No generic pool stands in when no tip is given.
  // `bridge` (the hand-over from the lesson, above) and `coachTip` (the read
  // of the question, inside the card below it) are different jobs and both
  // are written per question; with neither, Pi says nothing. The read does
  // not wait on the bridge, so nothing is withheld from the reader.
  //
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and the
  // options in a responsive grid with one hue per letter, dealt in one at a
  // time. See _EXPLANATION_STANDARD.md.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    <div style={{position:"relative"}}>
      {/* The hand-over sits above the banner: it is about the slide just
          read, so it has to arrive before the moment turns into a test. */}
      <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question has to arrive after the question itself,
          inside the card, in a block of its own, as a quiet line rather than
          a second portrait with a second voice. */}
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="log-mcq"/>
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
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}} whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>{if(ok)return;setSel(i);const right=i===newCorrect;setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(LOG_WRONG_LINES,wrongMsgRef));if(right){playSound("discover");onAnswer(true)}else{playSound("wrong");onAnswer(false)}}}
          style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",
            fontFamily:"'Fraunces',serif",fontSize:"1.18rem",lineHeight:1.4,cursor:ok?"default":"pointer",
            background:bg,color:txt,fontWeight:fw,display:"flex",alignItems:"center",gap:"0.8rem",
            width:"100%",boxShadow:sh}}>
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
      transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That's the one.":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* The worked explanation shows on a wrong pick too, since nothing
          locks and another pick is always allowed. Both branches go through
          the same labeled, highlighted panel, with the takeaway leading and
          the working following it. */}
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <div style={{marginTop:takeaway?"0.9rem":0}}>
        <ExplainPanel dark={dark} col={ok?pal.sage:"#A32D2D"}>{explanation}</ExplainPanel>
      </div>
    </motion.div>}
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
function NumQInner({onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic="Put it to work",accent,coachTip,flavour,bridge,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  // The same reaction pool and anti-repeat picker as MCQ, with the same
  // optional shared-ref pair, so a slide mounting a typed question next to a
  // multiple-choice one keeps both drawing on one memory of what was just
  // said.
  const[reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the law that applies, the trap,
  // what to look at first. No generic pool stands in. `bridge` is the line
  // that speaks; `coachTip` is the read, inside the card.
  function react(ok2){setReaction(ok2?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(LOG_WRONG_LINES,wrongMsgRef))}
  async function check(){if(res===true)return;if(!val.trim())return;try{const ok2=checkNumeric(val,answer);setRes(ok2);react(ok2);onAnswer?.(ok2)}catch{setRes(false);react(false)}}
// Once answered correctly the input locks, because a further edit could clear
// `res` to null and make the already-shown feedback disappear. A wrong answer
// still clears on edit so another attempt costs nothing; only a CORRECT
// answer is permanent.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    <div style={{position:"relative"}}>
      {/* The hand-over from the lesson, above the banner. */}
      <CoachBridge dark={dark} bridge={bridge} answered={res!==null}/>
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* The read of the question, inside the card in a block of its own. */}
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="log-numq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {res===null?"Type your answer":res?"Solved":"Try another"}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"flex",gap:"0.6rem"}}>
      <input value={val} disabled={res===true} onChange={e=>{if(res===true)return;setVal(e.target.value);setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()} autoFocus placeholder="Type your answer..."
        style={{flex:1,padding:"0.8rem 1.1rem",borderRadius:12,border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
          background:pal.card,color:pal.ink,fontSize:"1.08rem",fontFamily:"'DM Mono',monospace",outline:"none",opacity:res===true?0.75:1}}/>
      <motion.button whileHover={res===true?{}:{scale:1.04,boxShadow:`0 6px 18px ${pal.warm}33`}} whileTap={res===true?{}:{scale:0.97}} onClick={check} disabled={res===true}
        style={{background:res===true?pal.sage:pal.warm,border:"none",borderRadius:12,padding:"0.8rem 1.5rem",color:"#fff",
          fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:700,letterSpacing:"0.04em",cursor:res===true?"default":"pointer"}}>{res===true?"✓ Locked in":"Check"}</motion.button>
    </div>
    <AnimatePresence>{res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
        boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={res?"correct":"wrong"} message={reaction||(res?"That's the one.":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
      </div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <div style={{marginTop:takeaway?"0.9rem":0}}>
        <ExplainPanel dark={dark} col={res?pal.sage:"#A32D2D"}>{explanation}</ExplainPanel>
      </div>
    </motion.div>}</AnimatePresence>
  </div>
}

// A row of unit ticks that grows and shrinks live. AnimatePresence plus
// layout give the entering and leaving ticks a real animated "count changed"
// feel for free, so any exponent-merge widget can change `n` and get the
// visual payoff.
function TickBar({n,color,dark,unit=24,height=30}){
  return <div style={{display:"flex",height,borderRadius:8,overflow:"hidden",
    boxShadow:`inset 0 0 0 2px ${color}55`}}>
    <AnimatePresence initial={false}>
      {Array.from({length:Math.max(0,n)}).map((_,i)=>(
        <motion.div key={i} layout
          initial={{opacity:0,scaleX:0}} animate={{opacity:1,scaleX:1}} exit={{opacity:0,scaleX:0}}
          transition={{type:"spring",stiffness:300,damping:24}}
          style={{width:unit,height:"100%",flexShrink:0,background:color,transformOrigin:"left center",
            borderRight:i<n-1?`1.5px solid ${dark?"rgba(0,0,0,0.28)":"rgba(255,255,255,0.45)"}`:"none"}}/>
      ))}
    </AnimatePresence>
  </div>
}

// A draggable pill pulled left, past a threshold, to trigger a merge. Bounded
// drag, with no elastic or momentum, means it physically cannot leave the
// track; a failed release remounts it back at the start via `attempt`.
function DragToCombine({label,color,onTrigger}){
  const[attempt,setAttempt]=useState(0)
  const fired=useRef(false)
  useEffect(()=>{fired.current=false},[attempt])
  return <motion.div key={attempt}
    drag="x" dragConstraints={{left:-92,right:0}} dragElastic={0} dragMomentum={false}
    whileDrag={{scale:1.07}}
    onDrag={(e,info)=>{if(!fired.current&&info.offset.x<=-84){fired.current=true;onTrigger()}}}
    onDragEnd={()=>{if(!fired.current)setAttempt(a=>a+1)}}
    style={{cursor:"grab",touchAction:"none",display:"inline-flex",alignItems:"center",gap:"0.4rem",
      padding:"0.5rem 0.85rem",borderRadius:10,background:color,color:"#fff",
      fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"0.92rem",
      boxShadow:`0 3px 12px ${color}55`,userSelect:"none",whiteSpace:"nowrap"}}>
    {label}<span style={{fontSize:"0.84rem",opacity:0.85}}>⇠ drag</span>
  </motion.div>
}

// S0: the module-level concept hook. Card-based, with no UI-mechanic
// instructions, just the concept of what a logarithm even is, before a single
// control has been touched.
// ── S0: Module intro, concept hook, zero UI-mechanic instructions ─────────────
// Not the shared three-cards-then-one-big-card template: this intro is a true
// mirror. The growth curve and the log curve below are the SAME set of points
// with x and y swapped, a real reflection rather than a metaphor, with the
// real-world examples pinned onto the log side, since a Richter or decibel
// scale IS that reflection doing its job, and the core definition sitting on
// the seam between the two instead of in three separate card rows.
function Log_S0({next,dark}){
  const pal=P(dark)
  const W=150,H=170,m=14
  // One family of normalized points, reused for both curves: the log curve is
  // the growth curve with its axes swapped, exactly like a real inverse
  // function reflected across the diagonal.
  const steps=36
  const raw=Array.from({length:steps+1},(_,i)=>{
    const fx=i/steps
    const fy=Math.pow(2,fx*4)/16
    return [fx,fy]
  })
  const toGrowth=([fx,fy])=>[m+fx*(W-2*m), H-m-fy*(H-2*m)]
  const toLog=([fx,fy])=>[m+fy*(W-2*m), H-m-fx*(H-2*m)]
  const growthPath=raw.map(toGrowth).map(([x,y],i)=>`${i===0?"M":"L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const logPath=raw.map(toLog).map(([x,y],i)=>`${i===0?"M":"L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const EXAMPLES=[
    {icon:"🌍",label:"Earthquakes",sub:"Richter",at:0.30},
    {icon:"🔊",label:"Sound",sub:"decibels",at:0.55},
    {icon:"🧪",label:"Acidity",sub:"pH",at:0.80},
  ]
  const PREVIEW=[
    {icon:"➕",text:"Why adding two logs multiplies the numbers"},
    {icon:"🌱",text:"e, and where it actually comes from"},
    {icon:"📏",text:"Decibels, pH and Richter, read without flinching"},
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Earthquakes, sound, acidity. Three unrelated things, one idea underneath, and it is growth read backwards."},
    ]}/>

    <div style={{marginBottom:"0.7rem"}}>
      <SlideEyebrow dark={dark} color={pal.sand} center>One idea first</SlideEyebrow>
    </div>

    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"1.2rem",textAlign:"center"}}>
      A logarithm is growth held up to a mirror. That is the whole of it.
    </motion.div>

    {/* The mirror: two panels, one seam. The right curve is the left curve
        with its axes swapped, a genuine reflection drawn from the same
        points. */}
    <div style={{position:"relative",display:"flex",alignItems:"stretch",
      gap:0,marginBottom:"0.9rem",borderRadius:18,overflow:"hidden",
      border:`1.5px solid ${pal.bdr}`}}>

      {/* left: growth */}
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.1,duration:0.5}}
        style={{flex:1,padding:"1rem 0.7rem 0.8rem",textAlign:"center",
          background:dark?`linear-gradient(135deg, ${pal.warm}1c 0%, #1a1510 80%)`:`linear-gradient(135deg, ${pal.warm}12 0%, #fffdf8 80%)`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,color:pal.warmT,
          textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.3rem"}}>Growth</div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{maxWidth:210,display:"block",margin:"0 auto"}}>
          <line x1={m} y1={H-m} x2={W-4} y2={H-m} stroke={pal.bdr} strokeWidth={1}/>
          <line x1={m} y1={H-m} x2={m} y2={4} stroke={pal.bdr} strokeWidth={1}/>
          <motion.path d={growthPath} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1.1,delay:0.3}}/>
        </svg>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,marginTop:"0.3rem"}}>
          <span style={{color:pal.warmT}}>b</span><sup>y</sup> = x
        </div>
        <div style={{fontSize:"1.02rem",color:pal.ink2,marginTop:"0.3rem",lineHeight:1.45}}>
          Keep multiplying by b. Watch it run away.
        </div>
      </motion.div>

      {/* seam */}
      <div style={{position:"relative",width:2,background:pal.bdr,flexShrink:0}}>
        <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
          fontSize:"1.1rem",background:dark?"#181510":"#fdfcf7",padding:"0.25rem",borderRadius:"50%",
          border:`1.5px solid ${pal.bdr}`}}>🪞</div>
      </div>

      {/* right: unwind, the mirrored curve, with the real-world examples
          pinned directly onto it */}
      <motion.div initial={{opacity:0,x:16}} animate={{opacity:1,x:0}} transition={{delay:0.1,duration:0.5}}
        style={{flex:1,padding:"1rem 0.7rem 0.8rem",textAlign:"center",position:"relative",
          background:dark?`linear-gradient(225deg, ${pal.sage}1c 0%, #10140f 80%)`:`linear-gradient(225deg, ${pal.sage}12 0%, #fafdf9 80%)`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,color:pal.sageT,
          textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.3rem"}}>Unwind</div>
        <div style={{position:"relative",maxWidth:210,margin:"0 auto"}}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            <line x1={m} y1={H-m} x2={W-4} y2={H-m} stroke={pal.bdr} strokeWidth={1}/>
            <line x1={m} y1={H-m} x2={m} y2={4} stroke={pal.bdr} strokeWidth={1}/>
            <motion.path d={logPath} fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
              initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1.1,delay:0.3}}/>
          </svg>
          {/* real-world examples, pinned onto the exact spot on the curve
              where each one "lives" */}
          {EXAMPLES.map((ex,i)=>{
            const idx=Math.round(ex.at*steps)
            const [px,py]=toLog(raw[idx])
            const leftPct=(px/W)*100, topPct=(py/H)*100
            return (
              <motion.div key={ex.label}
                initial={{opacity:0,scale:0.5}} animate={{opacity:1,scale:1}}
                transition={{delay:0.8+i*0.15,type:"spring",stiffness:280}}
                style={{position:"absolute",left:`${leftPct}%`,top:`${topPct}%`,
                  transform:"translate(-50%,-115%)",display:"flex",flexDirection:"column",
                  alignItems:"center",width:"3.6rem"}}>
                <div style={{width:"1.7rem",height:"1.7rem",borderRadius:"50%",display:"flex",
                  alignItems:"center",justifyContent:"center",fontSize:"0.85rem",
                  background:pal.card,border:`1.5px solid ${pal.sage}`}}>
                  {ex.icon}
                </div>
                <div style={{fontSize:"0.8rem",color:pal.ink,fontWeight:700,marginTop:"0.12rem",lineHeight:1.15}}>{ex.label}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.75rem",color:pal.sageT}}>{ex.sub}</div>
              </motion.div>
            )
          })}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,marginTop:"1.6rem"}}>
          log<sub style={{fontSize:"0.8rem",color:pal.sageT}}>b</sub>(x) = y
        </div>
        <div style={{fontSize:"1.02rem",color:pal.ink2,marginTop:"0.3rem",lineHeight:1.45}}>
          Asks back: how many multiplications got me here?
        </div>
      </motion.div>
    </div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
      style={{textAlign:"center",fontSize:"1.15rem",color:pal.ink2,marginBottom:"1.1rem"}}>
      One relationship, <strong style={{color:pal.warmT}}>read backwards</strong>. Nobody said that to me for two years.
    </motion.div>

    {/* the definition: where both sides agree, stated once and plainly */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}}
      transition={{delay:1.2,type:"spring",stiffness:240}}
      style={{textAlign:"center",padding:"1.2rem 1.1rem",borderRadius:18,marginBottom:"1.1rem",
        background:dark?`linear-gradient(135deg, ${pal.warm}20 0%, #1a1510 50%, ${pal.sage}20 100%)`:`linear-gradient(135deg, ${pal.warm}14 0%, #fffdf8 50%, ${pal.sage}14 100%)`,
        border:`2px solid ${pal.sand}55`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.25rem",fontWeight:800,color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.25}}>
        log<sub style={{fontSize:"1.3rem",color:pal.sageT}}>b</sub>(x) = y &nbsp;⟺&nbsp; <span style={{color:pal.warmT}}>b</span><sup style={{fontSize:"1.3rem"}}>y</sup> = x
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,marginTop:"0.6rem",letterSpacing:"0.02em"}}>
        one fact, written twice
      </div>
    </motion.div>

    {/* What is ahead: a loose row of tags, not equal-width matching cards */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.4}}
      style={{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {PREVIEW.map((c,i)=>(
        <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.45+i*0.1}}
          style={{display:"flex",alignItems:"center",gap:"0.5rem",padding:"0.5rem 0.9rem",
            borderRadius:999,border:`1.5px solid ${pal.bdr}`,background:pal.card}}>
          <span style={{fontSize:"1.1rem"}}>{c.icon}</span>
          <span style={{fontSize:"1.05rem",color:pal.ink,lineHeight:1.35}}>{c.text}</span>
        </motion.div>
      ))}
    </motion.div>

    {/* Two of the eight slides do not open on something to drag: the e slide
        opens on a slider that is pushed, and the equation slide opens on
        three questions answered before revealing. What every slide does keep
        is the order: act first, be told second. */}
    <div style={{textAlign:"center",fontSize:"1.15rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.4rem"}}>
      No lectures. You move something first, and I tell you what it proved after.
    </div>

    <Next dark={dark} onClick={next}/>
  </>
}

// ── S1: What is a logarithm ───────────────────────────────────────────────────
function Log_S1({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[base,setBase]=useState(2)
  const[exp,setExp]=useState(3)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",8000)},[])
  const result=Math.pow(base,exp)

  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"All a logarithm does is count how many times you multiplied. That is the whole job."},
    ]}/>

    {/* ── PHASE 0: the hook ─────────────────────────────────────────── */}
    {phase===0&&(
      <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
        transition={{duration:0.55,ease:[0.25,0.46,0.45,0.94]}}>

        {/* Label */}
        <div style={{marginBottom:"0.8rem"}}>
          <SlideEyebrow dark={dark} color={pal.sage}>The Logarithm</SlideEyebrow>
        </div>

        {/* The provocative opening: full width, no box */}
        <div style={{marginBottom:"1.4rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"3rem",fontWeight:800,letterSpacing:"-0.015em",
            color:pal.ink,lineHeight:1.14,marginBottom:"0.9rem"}}>
            Multiplication is counting, and logarithms count the counting.
          </div>
          {/* Four uniform lines at one weight and one colour cannot be picked
              up by skimming, so the trade at the heart of the historical case
              is the highlighted fragment, the 350 years is marked as the
              figure that makes it remarkable, and the closing line steps up a
              size because it is the hand-over into the exercise rather than
              another clause of the paragraph. No claim changes. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.9}}>
            In 1614 John Napier published a table that turned{" "}
            <b style={{color:pal.warmT}}>weeks of multiplication into hours of addition</b>.
            Fleets navigated by his numbers. Scientists used his method for{" "}
            <b style={{color:pal.sageT}}>350 years</b>, and only the pocket calculator retired it.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
            color:pal.ink,lineHeight:1.6,marginTop:"0.6rem"}}>
            The idea underneath is almost insulting in how simple it is.
          </div>
        </div>

        {/* The visual question: stark, typographic */}
        <div style={{
          borderLeft:`4px solid ${pal.sage}`,
          paddingLeft:"1.4rem",
          marginBottom:"1.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,marginBottom:"0.4rem",fontStyle:"italic"}}>
            Here is the bit that got me.
          </div>
          {/* The mathematical object of the hook is at hero size, clamped,
              because the chain is long and must not force the page sideways
              on a phone, and 1024, the number the question is about, takes
              the slide's live colour. At 1.6rem under a 3rem sentence the
              prose would be the hero and the object it names would not. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem, 5.8vw, 2.3rem)",
            fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem",
            letterSpacing:"-0.015em",overflowWrap:"anywhere"}}>
            2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 = <span style={{color:pal.sageT}}>1024</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.7}}>
            How many 2s is that? Count them by hand, like I did, or use the number
            Napier invented and have it in one step.
          </div>
        </div>

        <motion.button
          whileHover={{x:6}} whileTap={{scale:0.97}}
          onClick={()=>setPhase(1)}
          style={{
            display:"flex",alignItems:"center",gap:"0.6rem",
            background:"none",border:`2px solid ${pal.sage}`,
            borderRadius:12,padding:"0.85rem 1.6rem",
            color:pal.sageT,fontSize:"1.1rem",fontWeight:700,
            cursor:"pointer",fontFamily:"'Fraunces',serif",
            letterSpacing:"0.01em"}}>
          <span>Go on, show me</span>
          <span style={{fontSize:"1.3rem"}}>→</span>
        </motion.button>
      </motion.div>
    )}

    {/* ── PHASE 1: the answer ───────────────────────────────────────── */}
    {phase===1&&(
      <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
        transition={{duration:0.5,ease:[0.25,0.46,0.45,0.94]}}>

        <div style={{marginBottom:"0.8rem"}}>
          <SlideEyebrow dark={dark} color={pal.sage}>The Logarithm</SlideEyebrow>
        </div>

        {/* The answer: big, clean, satisfying */}
        <div style={{display:"flex",alignItems:"baseline",gap:"1rem",
          marginBottom:"0.7rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:pal.ink2,fontWeight:400}}>log₂(1024) =</div>
          <motion.div
            initial={{scale:0.5,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:260,damping:18,delay:0.1}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"5rem",
              color:pal.sageT,fontWeight:700,lineHeight:1}}>
            10
          </motion.div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem"}}>
          Ten multiplications, and you never did one of them, because{" "}
          <strong style={{color:pal.ink}}>log₂(x) asks: how many times must I multiply 2 to get x?</strong>
          <br/>
          It is the inverse of the exponent. 2<sup>10</sup> = 1024 and log₂(1024) = 10
          are the same fact, read in opposite directions.
        </div>

        {/* The playground: clean, purposeful */}
        <div style={{borderTop:`1px solid ${pal.bdr}`,paddingTop:"1.2rem",marginBottom:"1rem"}}>
          {/* The pill says in two words what a sentence of stage directions
              would spend a line on; the pulsing thumbs point at the controls,
              and the two cards below do the showing. */}
          <div style={{marginBottom:"0.9rem"}}>
            <DoPill dark={dark} col={pal.sage}>Move both</DoPill>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
            gap:"0.8rem",marginBottom:"1rem"}}>
            {[{label:"base",val:base,set:setBase,min:2,max:10,col:pal.warm},
              {label:"exponent",val:exp,set:setExp,min:0,max:8,col:pal.sage}
            ].map(({label,val,set,min,max,col})=>(
              <div key={label} style={{background:dark?`${col}12`:`${col}08`,
                border:`1.5px solid ${col}33`,borderRadius:12,padding:"0.7rem 0.85rem"}}>
                <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
                  marginBottom:"0.5rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                    color:pal.ink2,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em"}}>
                    {label}
                  </span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                    color:col,fontWeight:700,lineHeight:1}}>
                    {val}
                  </span>
                </div>
                <RangeSlider value={val} min={min} max={max} step={1} onChange={set} color={col} dark={dark} pulse/>
              </div>
            ))}
          </div>

          <motion.div key={`${base}-${exp}`}
            initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{display:"grid",gridTemplateColumns:"1fr 36px 1fr",
              gap:"0.5rem",alignItems:"stretch"}}>
            {[
              // The log card prints log₂ with a real subscript rather than a
              // flat "log2(64)": the base is the thing this card is about,
              // and every other logarithm in the module is written that way.
              {label:"Exponential",node:<>{base}<sup>{exp}</sup> = {result}</>,
               sub:`"${base} to the power ${exp}"`,col:pal.warm},
              null,
              {label:"Logarithm",node:<>log<sub style={{fontSize:"0.72em"}}>{base}</sub>({result}) = {exp}</>,
               sub:`"power of ${base} that gives ${result}"`,col:pal.sage},
            ].map((item,i)=>item===null
              ? <div key={i} style={{display:"flex",flexDirection:"column",
                  alignItems:"center",justifyContent:"center",gap:"0.15rem"}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink2}}>⇄</div>
                  {/* This is the claim that joins the two cards, so it cannot
                      sit below the caption floor. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
                    color:pal.ink2,textAlign:"center",lineHeight:1.4}}>same<br/>fact</div>
                </div>
              : <div key={i} style={{padding:"0.85rem 0.9rem",borderRadius:12,minWidth:0,
                  background:dark?`${item.col}14`:`${item.col}08`,
                  border:`2px solid ${item.col}55`,textAlign:"center"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                    color:item.col,fontWeight:700,marginBottom:"0.4rem",
                    textTransform:"uppercase",letterSpacing:"0.08em"}}>{item.label}</div>
                  {/* A grid track of `1fr` will not shrink below its
                      content's min-content width, so at base 10 and exponent
                      8 the nine-digit result pushes the whole three-column
                      row wider than the slide and puts the page into
                      horizontal scroll on a phone. minWidth:0 lets the track
                      give way, and the long results step down a size so they
                      wrap instead of breaking mid-number. */}
                  <div style={{fontFamily:"'Fraunces',serif",
                    fontSize:String(result).length>5?"1.06rem":"1.3rem",
                    color:item.col,fontWeight:700,marginBottom:"0.3rem",
                    lineHeight:1.25,overflowWrap:"anywhere"}}>
                    {item.node}
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1rem",
                    color:pal.ink2,lineHeight:1.45}}>{item.sub}</div>
                </div>
            )}
          </motion.div>

          {/* Two sliders and a pill saying to move them need a line saying
              what moving them settles. */}
          <PlayNote dark={dark} col={pal.sage}
            change="The base you are multiplying by, and how many times you do it."
            watch="Both cards. The number after the equals on the right is always the exponent on the left. Always."
            proves="These are not two facts to learn. One fact, with the unknown moved to the other side."/>

          {/* Live insight */}
          <motion.div key={exp}
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.1}}
            style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.15rem",color:pal.ink2,lineHeight:1.75,
              borderLeft:`3px solid ${pal.sage}`,paddingLeft:"0.9rem"}}>
            {exp===0
              ? <>Anything to the power 0 is 1. So the log of 1 is 0, whatever base you are in.</>
              : exp===1
              ? <>{base}¹ = {base}. The log of the base itself is always 1, because you multiply just once.</>
              : <>Right side equals the exponent on the left: <strong style={{color:pal.sageT}}>{exp}</strong>. Every time. Counting multiplications is all it ever does.</>}
          </motion.div>
        </div>
      </motion.div>
    )}

    {/* The prompt says in words what the notation is asking, which is the
        whole content of this slide, so the question tests the reading rather
        than recall. */}
    {phase>=1&&<MCQ dark={dark}
      topic="Reading log notation"
      accent={pal.sage}
      flavour="work"
      // The bridge is the instruction alone, with no clauses of preamble.
      bridge="The sliders have been doing the counting for you. Read one without them."
      coachTip="Read log₂ as a verb, not a label. It is asking for something neither of those two numbers is."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.2,marginBottom:"0.45rem"}}>log₂(64) = ?</div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>
          Said out loud: <b style={{color:pal.sageT}}>how many times must you multiply 2 to reach 64</b>?
        </div>
      </>}
      options={["6","8","5","32"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Counting the doublings: 2, 4, 8, 16, 32, <strong>64</strong>, which is <strong>6</strong> multiplications.</>,
          <>And indeed <strong>2⁶ = 64</strong>, so the count and the power say the same thing.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="The tempting wrong answer">
          <strong>32</strong> is half of 64, so it answers "what number". A logarithm only ever answers "how many times".
        </ExNote>
      </>}
      takeaway={<>A logarithm never hands back a size. It hands back a count. If your answer looks like it belongs on the same scale as the input, you answered a different question.</>}
      hint="Two of these four are numbers you walk past on the way up to 64. Two are counts of steps. Sort them into those two piles, then ask which pile log₂ was ever asking for."
      onAnswer={v=>{if(v){setAns(true)}}}
    />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* One paragraph carrying three beats leaves the beat that matters, the
          shrinking, as a clause in the middle at body weight. The two pairs
          are shown as the shrinking rather than described as it, and what the
          shrinking IS is named instead of promising a later slide. */}
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        fontFamily:"'Fraunces',serif",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>log₂(64) = 6 because 2⁶ = 64.</b> One fact, two directions.
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",margin:"0.6rem 0 0.55rem"}}>
          {[["64","6"],["1024","10"]].map(([big,small])=>(
            <span key={big} style={{display:"inline-flex",alignItems:"baseline",gap:"0.45rem",
              padding:"0.35rem 0.85rem",borderRadius:12,
              border:`1.5px solid ${pal.sand}`,background:dark?`${pal.sand}1a`:`${pal.sand}10`,
              fontFamily:"'DM Mono',monospace",fontWeight:800}}>
              <span style={{fontSize:"1.5rem",color:pal.ink}}>{big}</span>
              <span style={{fontSize:"1.05rem",color:pal.ink2}}>→</span>
              <span style={{fontSize:"1.5rem",color:pal.sandT}}>{small}</span>
            </span>
          ))}
        </div>
        A logarithm hands back the <b style={{color:pal.sandT}}>count</b>, and a count is always
        tiny beside the size it counts. That shrinking is what the laws on the next slide run on.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="logb(bˣ) = x · log and exponent undo each other"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Log_S2({next,dark}){
  const pal=P(dark)
  const[tab,setTab]=useState("prod")
  const[everMerged,setEverMerged]=useState(false)

  // Product: two independent tiles; dragging B onto the running bar grows it.
  const[pA,setPA]=useState(3), [pB,setPB]=useState(3), [pMerged,setPMerged]=useState(false)
  // Quotient: B gets dragged in and "eats" pB ticks off the end of A's bar.
  const[qA,setQA]=useState(7), [qB,setQB]=useState(3), [qMerged,setQMerged]=useState(false)
  useEffect(()=>{if(qB>=qA)setQB(Math.max(1,qA-1))},[qA])
  // Power: a bar of length wx gets stacked wm times.
  const[wx,setWx]=useState(2), [wm,setWm]=useState(3), [wMerged,setWMerged]=useState(false)
  const[wMult,setWMult]=useState(1)

  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Guards the power-rule "re-stack" interval so it can never outlive the
  // component (or a reset/re-trigger) and leak a running timer.
  const wIntervalRef=useRef(null)
  useEffect(()=>()=>{if(wIntervalRef.current)clearInterval(wIntervalRef.current)},[])

  function triggerProd(){setPMerged(true);setEverMerged(true);playSound("discover")}
  function triggerQuot(){setQMerged(true);setEverMerged(true);playSound("discover")}
  function triggerPow(){
    if(wIntervalRef.current)clearInterval(wIntervalRef.current)
    setWMerged(true);setEverMerged(true);playSound("discover")
    let m=1
    wIntervalRef.current=setInterval(()=>{
      m++;setWMult(m)
      if(m>=wm){clearInterval(wIntervalRef.current);wIntervalRef.current=null}
    },170)
  }
  function resetProd(){setPMerged(false)}
  function resetQuot(){setQMerged(false)}
  function resetPow(){
    if(wIntervalRef.current){clearInterval(wIntervalRef.current);wIntervalRef.current=null}
    setWMerged(false);setWMult(1)
  }

  const tabs=[{key:"prod",label:"Product",col:pal.warm},{key:"quot",label:"Quotient",col:pal.sage},{key:"pow",label:"Power",col:pal.sand}]

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>The Three Log Laws</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.4rem"}}>
        Three laws. One idea underneath all of them:
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.6rem"}}>
        logs are exponents in disguise.
      </div>
      {/* The teaching sentence stays and the stage directions are a pill: the
          payoff panel under each merge already puts the two sides side by
          side. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
        Each block below is one 2 in a chain of multiplications. Blocks are the
        thing a log counts.
      </div>
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={pal.warm} icon="⇠">Drag to merge</DoPill>
      </div>
    </motion.div>

    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.8rem"}}>
      {tabs.map(({key,label,col})=>(
        <motion.button key={key} whileTap={{scale:0.97}}
          onClick={()=>setTab(key)}
          style={{flex:1,padding:"0.65rem 0.5rem",borderRadius:11,cursor:"pointer",
            border:`2px solid ${tab===key?col:pal.bdr}`,
            background:tab===key?dark?`${col}28`:`${col}12`:"transparent",
            fontFamily:"'Fraunces',serif",fontSize:"1rem",fontWeight:tab===key?700:400,
            color:tab===key?col:pal.ink2,transition:"all 0.2s"}}>
          {label}
        </motion.button>
      ))}
    </div>

    {tab==="prod"&&(
      <motion.div key="prod" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.warm}44`}}>
        <div style={{background:dark?"rgba(200,80,20,0.13)":"rgba(200,80,20,0.07)",padding:"0.6rem 1.1rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,color:pal.warmT,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>Product rule</div>
        <div style={{padding:"1.1rem 1.2rem"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.8rem",marginBottom:"1.1rem",
            opacity:pMerged?0.4:1,pointerEvents:pMerged?"none":"auto",transition:"opacity 0.2s"}}>
            {[{label:"a",val:pA,set:setPA,min:2,max:5,col:pal.warm},{label:"b",val:pB,set:setPB,min:2,max:4,col:pal.sage}].map(o=>(
              <div key={o.label}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:o.col,fontWeight:700,marginBottom:"0.3rem"}}>exponent {o.label} = {o.val}</div>
                <RangeSlider value={o.val} min={o.min} max={o.max} step={1} onChange={o.set} color={o.col} dark={dark}/>
              </div>
            ))}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"0.9rem",justifyContent:"center",flexWrap:"wrap",minHeight:110}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
                color:pMerged?pal.sandT:pal.warmT,marginBottom:"0.35rem"}}>
                2<sup>{pMerged?pA+pB:pA}</sup> = {Math.pow(2,pMerged?pA+pB:pA)}
              </div>
              <TickBar n={pMerged?pA+pB:pA} color={pMerged?pal.sand:pal.warm} dark={dark}/>
            </div>
            {!pMerged&&<>
              <div style={{fontSize:"1.6rem",color:pal.ink2,fontFamily:"'Fraunces',serif"}}>×</div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.sageT,marginBottom:"0.35rem"}}>2<sup>{pB}</sup> = {Math.pow(2,pB)}</div>
                <TickBar n={pB} color={pal.sage} dark={dark}/>
                <div style={{marginTop:"0.55rem"}}><DragToCombine label={`2^${pB}`} color={pal.sage} onTrigger={triggerProd}/></div>
              </div>
            </>}
          </div>
          {pMerged&&(
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
              style={{marginTop:"1rem",padding:"0.85rem 1rem",borderRadius:12,textAlign:"center",
                background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",border:`1.5px solid ${pal.sand}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sandT,fontWeight:700,lineHeight:1.7}}>
                log₂({Math.pow(2,pA)}) + log₂({Math.pow(2,pB)}) = log₂({Math.pow(2,pA)}×{Math.pow(2,pB)}) = log₂({Math.pow(2,pA+pB)}) = {pA}+{pB} = {pA+pB}
              </div>
              <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
                The bar grew by {pB} blocks. The logs grew by {pB}. One merge, told from both sides.
              </div>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={resetProd}
                style={{marginTop:"0.6rem",background:"none",border:`1.5px solid ${pal.sand}`,borderRadius:9,
                  padding:"0.4rem 1rem",color:pal.sandT,fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.95rem"}}>
                ↺ Try new numbers
              </motion.button>
            </motion.div>
          )}
        </div>
      </motion.div>
    )}

    {tab==="quot"&&(
      <motion.div key="quot" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.sage}44`}}>
        <div style={{background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.08)",padding:"0.6rem 1.1rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,color:pal.sageT,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>Quotient rule</div>
        <div style={{padding:"1.1rem 1.2rem"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.8rem",marginBottom:"1.1rem",
            opacity:qMerged?0.4:1,pointerEvents:qMerged?"none":"auto",transition:"opacity 0.2s"}}>
            {[{label:"a",val:qA,set:setQA,min:4,max:8,col:pal.warm},{label:"b",val:qB,set:setQB,min:1,max:qA-1,col:pal.sage}].map(o=>(
              <div key={o.label}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:o.col,fontWeight:700,marginBottom:"0.3rem"}}>exponent {o.label} = {o.val}</div>
                <RangeSlider value={o.val} min={o.min} max={o.max} step={1} onChange={o.set} color={o.col} dark={dark}/>
              </div>
            ))}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"0.9rem",justifyContent:"center",flexWrap:"wrap",minHeight:110}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
                color:qMerged?pal.sandT:pal.warmT,marginBottom:"0.35rem"}}>
                2<sup>{qMerged?qA-qB:qA}</sup> = {Math.pow(2,qMerged?qA-qB:qA)}
              </div>
              <TickBar n={qMerged?qA-qB:qA} color={qMerged?pal.sand:pal.warm} dark={dark}/>
            </div>
            {!qMerged&&<>
              <div style={{fontSize:"1.6rem",color:pal.ink2,fontFamily:"'Fraunces',serif"}}>÷</div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.sageT,marginBottom:"0.35rem"}}>2<sup>{qB}</sup> = {Math.pow(2,qB)}</div>
                <TickBar n={qB} color={pal.sage} dark={dark}/>
                <div style={{marginTop:"0.55rem"}}><DragToCombine label={`÷2^${qB}`} color={pal.sage} onTrigger={triggerQuot}/></div>
              </div>
            </>}
          </div>
          {qMerged&&(
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
              style={{marginTop:"1rem",padding:"0.85rem 1rem",borderRadius:12,textAlign:"center",
                background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",border:`1.5px solid ${pal.sand}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sandT,fontWeight:700,lineHeight:1.7}}>
                log₂({Math.pow(2,qA)}) − log₂({Math.pow(2,qB)}) = log₂({Math.pow(2,qA)}/{Math.pow(2,qB)}) = log₂({Math.pow(2,qA-qB)}) = {qA}−{qB} = {qA-qB}
              </div>
              <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
                {qB} blocks fell off the end of the bar, and the logs shrank by {qB}. Same event, two accounts.
              </div>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={resetQuot}
                style={{marginTop:"0.6rem",background:"none",border:`1.5px solid ${pal.sand}`,borderRadius:9,
                  padding:"0.4rem 1rem",color:pal.sandT,fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.95rem"}}>
                ↺ Try new numbers
              </motion.button>
            </motion.div>
          )}
        </div>
      </motion.div>
    )}

    {tab==="pow"&&(
      <motion.div key="pow" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.sand}44`}}>
        <div style={{background:dark?"rgba(168,137,62,0.16)":"rgba(168,137,62,0.08)",padding:"0.6rem 1.1rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,color:pal.sandT,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>Power rule</div>
        <div style={{padding:"1.1rem 1.2rem"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.8rem",marginBottom:"1.1rem",
            opacity:wMerged?0.4:1,pointerEvents:wMerged?"none":"auto",transition:"opacity 0.2s"}}>
            {[{label:"x",val:wx,set:setWx,min:1,max:3,col:pal.warm},{label:"n",val:wm,set:setWm,min:2,max:4,col:pal.sand}].map(o=>(
              <div key={o.label}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:o.col,fontWeight:700,marginBottom:"0.3rem"}}>{o.label} = {o.val}</div>
                <RangeSlider value={o.val} min={o.min} max={o.max} step={1} onChange={o.set} color={o.col} dark={dark}/>
              </div>
            ))}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"0.9rem",justifyContent:"center",flexWrap:"wrap",minHeight:110}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
                color:wMerged?pal.sandT:pal.warmT,marginBottom:"0.35rem"}}>
                2<sup>{wMerged?wx*wMult:wx}</sup> = {Math.pow(2,wMerged?wx*wMult:wx)}
              </div>
              <TickBar n={wMerged?wx*wMult:wx} color={pal.warm} dark={dark}/>
            </div>
            {!wMerged&&<>
              <div style={{fontSize:"1.4rem",color:pal.ink2,fontFamily:"'Fraunces',serif"}}>raised to the</div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.sandT,marginBottom:"0.35rem"}}>{wm}</div>
                <DragToCombine label={`^${wm}`} color={pal.sand} onTrigger={triggerPow}/>
              </div>
            </>}
          </div>
          {wMerged&&(
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:wm*0.17+0.2}}
              style={{marginTop:"1rem",padding:"0.85rem 1rem",borderRadius:12,textAlign:"center",
                background:dark?"rgba(200,80,20,0.1)":"rgba(200,80,20,0.06)",border:`1.5px solid ${pal.warm}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.warmT,fontWeight:700,lineHeight:1.7}}>
                log₂(2<sup>{wx}</sup>) = {wx}, so log₂((2<sup>{wx}</sup>)<sup>{wm}</sup>) = {wx}·{wm} = {wx*wm}
              </div>
              <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
                The bar stacked {wm} copies of itself, and the log scaled by {wm}. Same factor, both sides.
              </div>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={resetPow}
                style={{marginTop:"0.6rem",background:"none",border:`1.5px solid ${pal.warm}`,borderRadius:9,
                  padding:"0.4rem 1rem",color:pal.warmT,fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.95rem"}}>
                ↺ Try new numbers
              </motion.button>
            </motion.div>
          )}
        </div>
      </motion.div>
    )}

    {/* One note covers all three merge playgrounds at once. */}
    <PlayNote dark={dark} col={pal.warm}
      change="The two exponents, and which of the three laws you merge under."
      watch="The length of the bar, then the line of logs that shows up after the merge."
      proves="Multiplying the numbers only ever adds blocks to the bar. The laws are not three rules, they are three readings of that one fact."/>

    {/* ── The spine this whole module hangs from ──────────────────────────────
        The three laws are not three things to remember: quotient and power
        both fall out of the product rule in one line apiece, and the product
        rule itself is the single reason logarithms were invented at all. Both
        derivations below are checkable on screen and nothing new is asserted:
        log(a/b) = log(a·b⁻¹) = log a + log(b⁻¹), and log(b⁻¹) = −log b
        because log b + log(b⁻¹) = log 1 = 0. The power rule is the product
        rule used n times on n identical copies. */}
    <div style={{borderRadius:16,overflow:"hidden",margin:"0.95rem 0",
      border:`2px solid ${pal.warm}`,
      boxShadow:dark?`0 8px 30px ${pal.warm}22`:`0 6px 22px ${pal.warm}18`}}>
      <div style={{padding:"0.85rem 1.1rem",background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>
          There are not three laws
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3}}>
          There is one, and the other two are it, used twice.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.9rem",borderRadius:12,marginBottom:"0.85rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,border:`1.5px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em"}}>
            log(<span style={{color:pal.warmT}}>a</span>·<span style={{color:pal.sageT}}>b</span>) =
            log <span style={{color:pal.warmT}}>a</span> + log <span style={{color:pal.sageT}}>b</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.3rem"}}>
            multiplication goes in, addition comes out
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:"0.5rem",
          marginBottom:"0.85rem"}}>
          {[
            {col:pal.sage,h:"the quotient rule is it, once",
             steps:["log(a/b) = log(a · b⁻¹)","= log a + log(b⁻¹)","and log(b⁻¹) = −log b","so log(a/b) = log a − log b"],
             why:<>That middle claim is not a new rule either: <b style={{color:pal.sageT}}>log b + log(b⁻¹) = log 1 = 0</b>, so the two must be opposites.</>},
            {col:pal.sand,h:"the power rule is it, n times",
             steps:["log(aⁿ) = log(a · a · … · a)","= log a + log a + … + log a","n copies of the same thing","so log(aⁿ) = n · log a"],
             why:<>Which is why the exponent comes down <b style={{color:pal.sandT}}>as a multiplier</b>: repeated addition is multiplication, and that is all that happened.</>},
          ].map(({col,h,steps,why})=>(
            // "the quotient rule is it, once" is the claim each card exists
            // to make, so it is not an 0.88rem uppercase eyebrow, and the
            // argument under it (`why`) sits at the module's 1.15rem floor
            // for prose that carries the mathematics. The derivation lines go
            // up with them so the card still reads top-heavy to light rather
            // than flat.
            <div key={h} style={{borderRadius:12,padding:"0.8rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:col,marginBottom:"0.45rem"}}>{h}</div>
              {steps.map((st,i)=>(
                <div key={st} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:i===steps.length-1?800:600,
                  color:i===steps.length-1?col:pal.ink,lineHeight:1.65}}>{st}</div>
              ))}
              <div style={{marginTop:"0.5rem",paddingTop:"0.45rem",borderTop:`1px solid ${col}44`,
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>{why}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.75}}>
          So there is one thing to hold on to and two things you can rebuild in ten seconds if you
          ever doubt a sign. And that one thing is not a convenience: it is
          <b style={{color:pal.warmT}}> the reason logarithms exist at all</b>.
        </div>
      </div>
    </div>

    {/* What the master fact actually bought, and still buys. Without the
        trade shown on screen, the product rule reads as a formula rather than
        as a discovery. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sage}`,
      boxShadow:dark?`0 8px 30px ${pal.sage}22`:`0 6px 22px ${pal.sage}18`}}>
      <div style={{padding:"0.85rem 1.1rem",background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
          The trade Napier made
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Multiplying is hard. Adding is easy. So stop multiplying.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,
          marginBottom:"0.8rem"}}>
          To multiply two awkward numbers by hand, you never touch them. You take the logs, you
          <b style={{color:pal.sageT}}> add</b>, and you come back.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {n:"①",col:pal.warm,t:"look up",b:"log of each number"},
            {n:"②",col:pal.sage,t:"add",b:"two numbers, by hand, in seconds"},
            {n:"③",col:pal.sand,t:"look back",b:"the number whose log is that sum"},
          ].map(({n,col,t,b})=>(
            <div key={n} style={{borderRadius:12,padding:"0.72rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:col,marginBottom:"0.15rem"}}>{n} {t}</div>
              {/* The body floor is 1.15rem, and this line is what each
                  numbered step actually means. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{b}</div>
            </div>
          ))}
        </div>
        {/* One paragraph carrying four beats at one weight hides all four.
            The slide rule keeps its sentence, the three later slides this
            trade pays for become three chips, and the closing claim is its
            own line instead of a trailing clause. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7,
          paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>
          That is what a slide rule is: two log scales sliding past each other, so that sliding one
          distance onto another <em>adds</em> the lengths and therefore multiplies the numbers.
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginTop:"0.65rem"}}>
          {[
            {c:pal.sage, t:<>a log scale turns <b style={{color:pal.sageT}}>ratios into differences</b></>},
            {c:pal.warm, t:<>change of base turns one base into another by <b style={{color:pal.warmT}}>a single division</b></>},
            {c:pal.sand, t:<>fitting an exponential model turns <b style={{color:pal.sandT}}>a curve into a straight line</b></>},
          ].map(({c,t},i)=>(
            <span key={i} style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,
              lineHeight:1.5,padding:"0.42rem 0.85rem",borderRadius:999,
              border:`1.5px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",fontWeight:700,color:pal.ink,
          lineHeight:1.6,marginTop:"0.65rem"}}>
          Every one of them is this same trade, in disguise.
        </div>
      </div>
    </div>

    {!everMerged
      ? <div style={{padding:"0.8rem 1rem",borderRadius:10,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,textAlign:"center"}}>
          Merge one bar up there and this unlocks.
        </div>
      /* The expression leads and the question names the move being tested,
         rather than a bare instruction with the expression at body weight. */
      : <MCQ dark={dark}
          topic="Adding two logs"
          accent={pal.warm}
          flavour="trap"
          // One pointer, with no sentences of recap in front of it.
          bridge="Same merge, with the blocks taken away. That is the only form it turns up in on paper."
          coachTip="The whole question is what a plus sign between two logs lets you do to the numbers inside."
          q={<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.25,marginBottom:"0.45rem"}}>log₂(32) + log₂(4)</div>
            <div style={{fontSize:"1.25rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
              Fold this into <b style={{color:pal.warmT}}>one logarithm</b>, then evaluate it.
            </div>
          </>}
          options={["log₂(128) = 7","log₂(128) = 8","log₂(36)","log₂(8) = 3"]}
          correct={0}
          explanation={<>
            <ExFormula dark={dark} accent={pal.warm} formula="log₂(32) + log₂(4) = log₂(32 × 4) = log₂(128)"
              caption={<>The product rule folds the sum into one log. Then count the doublings: <strong>2⁷ = 128</strong>, so the answer is <strong>7</strong>.</>}/>
            <ExNote dark={dark} accent={pal.sand} label="The trap">
              <strong>log₂(36)</strong> adds the numbers inside instead of multiplying them. The addition lives outside the logs. Never inside.
            </ExNote>
          </>}
          takeaway={<>Adding logs multiplies their arguments, and there is no rule at all for log(a + b). Every log law converts between one level of operation and the next, which is exactly why the whole subject works.</>}
          hint="Two logs, same base, plus sign between them. That is the exact shape one of the three laws was built for. Fold first. Count doublings only once the folding is done."
          onAnswer={v=>{if(v){setAns(true)}}}
        />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
        <b style={{color:pal.sageT}}>log₂(32) + log₂(4) = log₂(128) = 7.</b> You never multiplied
        128 by anything, and you never had to: the addition did it. That is Napier's whole method
        in one line, and it is the fact the rest of this module keeps cashing in.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="log(ab)=log a+log b is THE law · quotient and power fall out of it · multiplication → addition"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S3: The number e ──────────────────────────────────────────────────────────
function Log_S3({next,dark}){
  const pal=P(dark)
  const[n,setN]=useState(10)
  const[ans,setAns]=useState(null)
  const[step,setStep]=useState(0)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])
  const approx=Math.pow(1+1/n,n)

  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"e grows at exactly its own size. That is not a quirk, that is the definition."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The number e</SlideEyebrow>
      {/* One line joins this slide to the two slides of base-2 counting
          behind it, naming what changes: the base stops being a free
          choice. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.7,marginBottom:"0.35rem"}}>
        Every log you have counted so far sat in base 2, because doublings are easy
        to see, and not one of the three laws ever cared which base it was.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.15,marginBottom:"0.6rem"}}>
        One base was never ours to pick.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.9rem"}}>
        Most numbers are quantities. <strong style={{color:pal.sandT}}>e is defined by a
        behaviour</strong> instead: it is the one base that grows at exactly its own size,
        and that is a fact about growth, not a convention. Three steps and you will see it.
      </div>
    </motion.div>

    {/* Three steps */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
      {[
        {
          n:0,
          col:pal.warm,
          icon:"①",
          title:"What 'rate of growth' actually means",
          // That bacteria, populations and radioactive atoms all change this
          // way is the opening premise of the growth-and-decay slide, spelled
          // out there in three lines, so it is said once, there.
          body:<>
            £100 growing at 5% a year gains £5. The same account, once it holds £1,000,
            gains £50 in a year, and the rate has not changed at all. The{" "}
            <strong style={{color:pal.warmT}}>rate is proportional to the current size</strong>,
            so the gain accelerates while the percentage sits still.
            <br/><br/>
            Which raises the question this whole slide answers: is there a base whose
            exponential captures that behaviour <em>exactly</em>, with no constant hanging off it?
          </>
        },
        {
          n:1,
          col:pal.sage,
          icon:"②",
          title:"What is actually special about e",
          // Listing "at x=0 / x=1 / x=2, value = rate" would say in flat text
          // exactly what the annotated eˣ plot below draws dot by dot, twice
          // on one slide. The plot keeps that job. This card carries what the
          // plot cannot show: EVERY exponential is proportional to its own
          // rate, the constant of proportionality is ln(b), and e is simply
          // the base that makes that constant 1, which turns "e is special"
          // from an assertion into a value that can be read off.
          body:<>
            For <strong style={{color:pal.sageT}}>f(x) = eˣ</strong>, the rate of growth
            at any point equals the value at that point. The plot further down marks
            three of those points, so it is checkable rather than claimed.
            <br/><br/>
            Here is the part that makes e inevitable. <em>Every</em> exponential grows in
            proportion to itself. They differ only in the constant, and that constant is{" "}
            <strong style={{color:pal.sageT}}>ln(b)</strong>:
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(112px,1fr))",
              gap:"0.45rem",margin:"0.75rem 0 0.7rem"}}>
              {[{sym:"2ˣ",m:"0.69 × value",n:"lags behind itself",c:pal.warm},
                {sym:"eˣ",m:"1.00 × value",n:"exactly itself",c:pal.sage},
                {sym:"3ˣ",m:"1.10 × value",n:"outruns itself",c:pal.sand}].map(({sym,m,n,c})=>(
                <div key={sym} style={{borderRadius:11,padding:"0.6rem 0.65rem",textAlign:"center",
                  border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}0e`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                    color:c,lineHeight:1.1}}>{sym}</div>
                  {/* "rate = 0.69 × value" IS the fact that makes e
                      inevitable, so it sits at the module's 1.15rem prose
                      floor. */}
                  <div style={{fontSize:"1.15rem",fontWeight:700,color:pal.ink,lineHeight:1.35,
                    marginTop:"0.25rem"}}>rate = {m}</div>
                  <div style={{fontSize:"1.06rem",color:pal.ink2,lineHeight:1.4}}>{n}</div>
                </div>
              ))}
            </div>
            So e is not the base that happens to behave nicely. It is the base that makes
            that constant exactly <strong style={{color:pal.sageT}}>1</strong>, and ln(e) = 1
            is the same statement written as a logarithm.
          </>
        },
        {
          n:2,
          col:pal.sand,
          icon:"③",
          title:"Why this makes it the natural base",
          // That e is irrational, like π, and like π emerges from geometry is
          // already said by the slide's closing card and by the ExNote in the
          // answer below, so this card does not say it a third time. It
          // carries instead the thing nothing else on the slide says: why the
          // word natural is a claim about the world rather than a compliment
          // about notation.
          body:<>
            Nobody put e into compound interest, or radioactive decay, or a cooling cup
            of coffee. It arrives on its own, every time a quantity changes{" "}
            <strong style={{color:pal.sandT}}>continuously rather than in steps</strong>,
            because a continuous version of "grow by a fixed fraction" has nowhere else
            to land.
            <br/><br/>
            Which is the whole of why ln is called <em>natural</em>. It is not a tidier
            notation for log: it is the logarithm whose base the world keeps choosing
            without being asked.
          </>
        }
      ].map(({n:sn,col,icon,title,body},i)=>(
        <motion.div key={sn}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.15+i*0.08}}
          style={{borderRadius:13,overflow:"hidden",
            boxShadow:step===sn?(dark?`0 4px 20px ${col}44`:`0 4px 16px ${col}33`):"none",
            transition:"box-shadow 0.3s"}}>
          <button onClick={()=>setStep(step===sn?-1:sn)}
            style={{width:"100%",textAlign:"left",background:"none",border:"none",cursor:"pointer",
              padding:0}}>
            <div style={{
              background:step===sn
                ?dark?`linear-gradient(135deg,${col}33,${col}18)`:col
                :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
              border:`2px solid ${step===sn?col:pal.bdr}`,
              borderBottom:step===sn?"none":"",
              borderRadius:step===sn?"13px 13px 0 0":13,
              padding:"0.8rem 1rem",
              display:"flex",alignItems:"center",gap:"0.8rem",
              transition:"all 0.2s"}}>
              {/* The open card's numeral is white against a header whose
                  background IS `col`. Testing `col` against the darker T
                  variants is false on every card, since `col` here is always
                  pal.warm, pal.sage or pal.sand, and the numeral then comes
                  out in `col` itself and is invisible in light mode, which is
                  also the mode in which the ① ② ③ are the only thing saying
                  which of the three steps is being read. */}
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
                color:step===sn?"#fff":col,
                fontWeight:700,flexShrink:0,opacity:step===sn?0.9:1}}>{icon}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:step===sn?"#fff":pal.ink,
                fontWeight:700,lineHeight:1.3}}>{title}</span>
            </div>
          </button>
          {step===sn&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{padding:"1rem 1.2rem",
                background:dark?`${col}0e`:`${col}08`,
                border:`2px solid ${col}`,borderTop:"none",
                borderRadius:"0 0 13px 13px",
                fontFamily:"'Fraunces',serif",
                color:pal.ink}}>
              {/* 1.08rem at line-height 2 is below the module's own 1.15rem
                  floor for slide prose, and this is the only place in the
                  module where the mathematics is carried by prose alone. */}
              <div style={{fontSize:"1.15rem",lineHeight:1.8}}>{body}</div>
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* Playground: watch (1+1/n)^n converge to e as n grows */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}44`}}>
      <div style={{background:dark?"rgba(168,137,62,0.15)":"rgba(168,137,62,0.08)",
        padding:"0.7rem 1.1rem",fontFamily:"'Fraunces',serif",fontSize:"1rem",
        color:pal.sandT,fontWeight:700}}>
        Watch e get born out of a limit
      </div>
      <div style={{padding:"0.7rem 1.1rem 0",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <DoPill dark={dark} col={pal.sand}>Push n up</DoPill>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.9rem",marginBottom:"0.9rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
            color:pal.sandT,fontWeight:700,flexShrink:0}}>n =</span>
          <div style={{flex:1}}>
            <RangeSlider value={n} min={1} max={2000} step={1} onChange={setN} color={pal.sand} dark={dark} pulse/>
          </div>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:"#fff",fontWeight:700,minWidth:76,textAlign:"center",
            background:pal.sand,borderRadius:9,padding:"0.25rem 0.6rem",flexShrink:0}}>{n}</span>
        </div>
        {/* The expression is hero-sized with the value live inside it, and
            the distance to e is its own number, shrinking as the slider
            moves. A limit printed at 1.15rem under a promise that the gap
            will close leaves the gap itself off screen, with nothing to
            watch. */}
        <div style={{textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em"}}>
            (1 + 1/{n})<sup style={{fontSize:"1.2rem"}}>{n}</sup> ={" "}
            <motion.span key={approx.toFixed(4)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.sandT}}>{approx.toFixed(6)}</motion.span>
          </div>
          <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.55rem",marginTop:"0.5rem",
            padding:"0.3rem 0.9rem",borderRadius:12,
            background:dark?`${pal.sage}20`:`${pal.sage}10`,border:`1.5px solid ${pal.sage}`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2}}>gap to e</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sageT}}>
              {(Math.E-approx).toFixed(6)}
            </span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginTop:"0.45rem"}}>
            e ≈ 2.718282. The gap keeps narrowing forever and never reaches zero.
          </div>
        </div>
        {/* What the convergence playground changes, shows and proves. */}
        <PlayNote dark={dark} col={pal.sand}
          change="n, the number of times a year the interest is added on."
          watch="The gap to e, not the value itself."
          proves="Compounding more often does not run away. The gap shrinks towards zero, so there is a ceiling, and e is it. Continuous growth is a limit, not an infinity."/>
      </div>
    </motion.div>

    {/* The graph of eˣ: static, clean */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.65rem 1rem",borderBottom:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,fontWeight:700}}>
        {/* The header carries only the function, at a size that lets it be
            the object it is, and the claim that value and growth rate are
            always equal is made once, at 1.15rem, under the picture that
            proves it, rather than twice with the smaller copy first. */}
        f(x) = e<sup style={{fontSize:"0.72em"}}>x</sup>
      </div>
      {/* ── The three annotations, negotiated ─────────────────────────────────
          A box that takes its own escape hatch alone, measured against the
          viewBox only, never looks at the curve or at the other two, and all
          three then come to rest ON the curve: on a 320×180 frame the x=0 box
          covered the curve from px 107 to 161, the x=1 box from 177 to 199
          and the x=2 box from 222 to 233. The label text overflowed too,
          since "val=7.39 = rate" at fontSize 13 mono is 117px wide inside a
          box declared 100 wide, so each of the three ran 22px past its own
          border. Three things answer that, in order. (1) The chip is narrow
          and stacked, "val" over "rate", labels left and numbers
          right-aligned, so the two identical numbers line up under each other
          and the equality is the shape of the chip rather than a sentence
          inside it. (2) The frame is 250 tall instead of 180, which is free:
          the viewBox still renders at the container's width, so 320 across
          keeps 12px type at 12px and the extra height is simply room. (3)
          Placement is a negotiation. Each chip is scored against every
          candidate offset for leaving the viewBox, for landing on the curve,
          for landing on the axis labels or the eˣ tag, and for landing on a
          chip already placed; the cheapest survivor wins, and the three are
          placed most-constrained first. The results are checked numerically
          below the component. */}
      {(()=>{
        const W=320,H=250
        const ML=34,MR=10,MT=14,MB=28
        const XLO=-1,XHI=3,YHI=8
        const sx=v=>ML+(v-XLO)/(XHI-XLO)*(W-ML-MR)
        const sy=u=>(H-MB)-u/YHI*(H-MB-MT)
        const ux=px=>XLO+(px-ML)/(W-ML-MR)*(XHI-XLO)
        // The curve is drawn only while it is at least CLIP from the top, so
        // it stops at u = 7.923, i.e. x = 2.0697, i.e. px = 245.8. Those
        // three numbers are what every collision test below is measured
        // against.
        const CLIP=16
        const CVU=(H-MB-CLIP)/(H-MB-MT)*YHI
        const CVV=Math.log(CVU)
        const CX0=sx(XLO), CX1=sx(CVV)
        const curveY=px=>sy(Math.exp(ux(px)))
        const pts=Array.from({length:160},(_,i)=>{
          const v=XLO+i/159*(CVV-XLO)
          return{x:sx(v),y:sy(Math.exp(v))}
        })
        const toPath=ps=>ps.map((p,i)=>`${i===0?"M":"L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
        const tipX=Math.min(CX1+8,W-32)
        const tipY=Math.min(Math.max(sy(CVU)+15,20),H-MB-6)

        const BW=84,BH=48
        const overlap=(a,b,p)=>!(a.x1+p<=b.x0||b.x1+p<=a.x0||a.y1+p<=b.y0||b.y1+p<=a.y0)
        // The curve falls monotonically as px rises, so its whole y-range
        // over a rect's x-span is [curveY(right), curveY(left)]: one
        // comparison, exact.
        const onCurve=(r,p)=>{
          const a=Math.max(r.x0-p,CX0), b=Math.min(r.x1+p,CX1)
          return b>a && curveY(b)<=r.y1+p && curveY(a)>=r.y0-p
        }
        const RESERVED=[
          {x0:0,y0:0,x1:ML-6,y1:H},          // the y-axis numbers' gutter
          {x0:0,y0:H-MB+2,x1:W,y1:H},        // the x-axis numbers' band
          {x0:tipX-4,y0:tipY-15,x1:tipX+26,y1:tipY+6}, // the eˣ tag
        ]
        const CAND=[[12,-BH-12],[12,12],[-BW-12,-BH-12],[-BW-12,12],[12,-BH/2],[-BW-12,-BH/2],
                    [-BW/2,-BH-16],[-BW/2,16],[30,-BH-30],[-BW-30,30],[-BW-34,-BH/2],[34,-BH/2],
                    [-BW-46,-BH-14],[46,14],[-BW-60,-BH/2],[-BW/2,-BH-40],[-BW/2,40]]
        const chips=[]
        // x=2 sits highest and has the least room, so it chooses first and
        // the other two work around it rather than the other way about.
        ;[2,1,0].forEach(xv=>{
          const dx=sx(xv), dy=sy(Math.exp(xv))
          let best=null
          CAND.forEach(([ox,oy])=>{
            const r={x0:dx+ox,y0:dy+oy,x1:dx+ox+BW,y1:dy+oy+BH}
            let pen=0
            if(r.x0<4||r.y0<4||r.x1>W-4||r.y1>H-4)pen+=1000
            if(onCurve(r,5))pen+=400
            RESERVED.forEach(q=>{if(overlap(r,q,2))pen+=300})
            chips.forEach(q=>{if(overlap(r,q.r,8))pen+=250})
            const cost=pen+Math.hypot((r.x0+r.x1)/2-dx,(r.y0+r.y1)/2-dy)*0.25
            if(!best||cost<best.cost)best={cost,r}
          })
          chips.push({xv,dx,dy,r:best.r})
        })
        chips.sort((a,b)=>a.xv-b.xv)

        return <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Grid */}
          {[2,4,6,8].map(u=><line key={u} x1={ML} y1={sy(u)} x2={W-MR} y2={sy(u)}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>)}
          {[-1,0,1,2,3].map(v=><line key={v} x1={sx(v)} y1={MT} x2={sx(v)} y2={H-MB}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>)}
          {/* Axes */}
          <line x1={ML} y1={sy(0)} x2={W-MR} y2={sy(0)} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={MT} x2={sx(0)} y2={sy(0)} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
          {/* X labels, on their own band under the axis */}
          {[-1,0,1,2,3].map(v=><text key={v} x={sx(v)} y={sy(0)+15} fontSize={12} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="middle">{v}</text>)}
          {/* Y labels, right-aligned to x = 26 inside a 28px gutter */}
          {[2,4,6,8].map(u=><text key={u} x={ML-8} y={sy(u)+4} fontSize={12} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="end">{u}</text>)}

          {/* Leaders are drawn first so the curve and the chips both paint
              over them; each runs from the point of its chip nearest the
              dot. */}
          {chips.map(({dx,dy,r,xv})=>{
            const lx=Math.max(r.x0,Math.min(dx,r.x1))
            const ly=Math.max(r.y0,Math.min(dy,r.y1))
            return <line key={`l${xv}`} x1={lx} y1={ly} x2={dx} y2={dy}
              stroke={pal.sage} strokeWidth={1.5} strokeDasharray="3,3" opacity={0.65}/>
          })}

          {/* Curve */}
          <path d={toPath(pts)} fill="none" stroke={pal.warm} strokeWidth={2.8}
            strokeLinecap="round"/>
          {/* The curve's own name hangs off the last point that survives the
              top clip, which is where it really leaves the frame. */}
          <text x={tipX} y={tipY} fontSize={15}
            fontFamily="Fraunces,serif" fill={pal.warm} fontWeight={700}>eˣ</text>

          {/* The chips: at each key x, the height and the steepness, stacked
              so the two identical numbers sit one under the other. */}
          {chips.map(({xv,dx,dy,r})=>{
            const yv=Math.exp(xv).toFixed(2)
            return <g key={xv}>
              <circle cx={dx} cy={dy} r={5}
                fill={pal.sage} stroke={dark?"#1a1510":"#fff"} strokeWidth={2}/>
              <rect x={r.x0} y={r.y0} width={BW} height={BH} rx={7}
                fill={dark?"rgba(26,20,12,0.96)":"rgba(255,255,255,0.97)"}
                stroke={pal.sage} strokeWidth={1.5}/>
              {/* This label says WHICH point the chip belongs to, so it sits
                  at the 12px SVG floor rather than at 10px. The chip is 84
                  wide with 8px of padding each side, so "x = 2" at 12px mono
                  (~36px) still clears its own border by 40px. */}
              <text x={r.x0+8} y={r.y0+14} fontSize={12} fontFamily="DM Mono"
                fill={pal.ink2} fontWeight={700}>{`x = ${xv}`}</text>
              <line x1={r.x0+8} y1={r.y0+19} x2={r.x0+BW-8} y2={r.y0+19}
                stroke={pal.sage} strokeWidth={1} opacity={0.4}/>
              {[["val",r.y0+32],["rate",r.y0+45]].map(([lab,ty])=>(
                <g key={lab}>
                  <text x={r.x0+8} y={ty} fontSize={12} fontFamily="DM Mono"
                    fill={pal.ink2}>{lab}</text>
                  {/* sageT, not sage: on the chip's near-black dark-mode fill
                      #4a8070 sits at about 3.7:1 against 12px bold type, and
                      #569182 lifts it past 5:1. In light mode the two are the
                      same colour, so nothing changes there. */}
                  {/* The two identical numbers ARE the point of the chip, so
                      they outrank their own labels. 13px bold mono is ~37px
                      against a 68px inner width shared with a 22px label, and
                      the y=45 baseline keeps its descenders inside BH=48. */}
                  <text x={r.x0+BW-8} y={ty} fontSize={13} fontFamily="DM Mono"
                    fill={pal.sageT} fontWeight={800} textAnchor="end">{yv}</text>
                </g>
              ))}
            </g>
          })}
        </svg>
      })()}
      <div style={{padding:"0.7rem 1rem",borderTop:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        textAlign:"center",lineHeight:1.8}}>
        At every point on eˣ: <strong style={{color:pal.warmT}}>value = slope</strong>.
        The function is its own rate of change, always, exactly.
      </div>
    </motion.div>

    {/* The word doing the work, exactly, is flagged: three of the options are
        decent approximations and one is an exact definition, so without that
        flag the question gives no handle on why one of four qualifies. */}
    {/* The prompt states the criterion rather than commenting on its own
        wording, and the tip names the trap. Opening the tip on "a number you
        can write down and stop writing is a rational number" would be false,
        since 1/3 is rational and never stops, and calling e's definitions
        "processes and behaviours" would hand over the correct option's
        category before the options are read. */}
    <MCQ dark={dark}
      topic="Defining e"
      accent={pal.sand}
      flavour="listen"
      // Pi's tip stays on the mathematics: a sentence about the question
      // itself is a sentence Pi may not spend.
      bridge="The gap to e kept shrinking as you pushed n up, and it never once closed."
      coachTip="Another digit of a number with no last digit gets you nearer and never gets you there. That gap is the whole question."
      q={<>
        <div style={{fontSize:"1.35rem",fontWeight:700,color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>
          Which of these gives <b style={{color:pal.sandT}}>exactly</b> e?
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>
          Not close to e. Not close enough to print. Equal, with no error left over.
        </div>
      </>}
      options={["lim (1 + 1/n)ⁿ as n→∞","2.71828 exactly","10^0.4343","e is just a convention"]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sand} items={[
          {term:"lim (1 + 1/n)ⁿ", does:"The process", note:"as n goes to infinity, which is what you just watched converge"},
          {term:"1 + 1 + 1/2! + 1/3! + …", does:"The series", note:"the very same number, written as an endless sum"},
          {term:"d/dx eˣ = eˣ", does:"The behaviour", note:"e is the unique base whose own derivative is itself", color:P(dark).sageT},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Why both decimals fail">
          The other two numerical options are approximations. e is irrational, so like π it has no finite decimal and no neat power of 10. Three descriptions, one number.
        </ExNote>
      </>}
      takeaway={<>Some numbers are defined by a value and some by a behaviour. e is the second kind, which is why it turns up uninvited in problems that never mentioned it: anything growing at its own rate has to land on it.</>}
      hint={[
        <>Cover everything but the word <strong>exactly</strong>.</>,
        <>Then take the options one at a time and ask of each: does this leave any error behind at all, however small?</>,
      ]}
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
        {/* This card carries the one thing neither the ExNote above it nor
            the third accordion says, which is what e buys the moment it is
            used, and hands over to the slide that draws it. */}
        <b style={{color:pal.sageT}}>e is defined by a behaviour, not a value.</b> Of all the
        bases you could count in, it is the one that makes the constant ln(b) equal to 1,
        which is why physics, biology and finance write ln rather than log and never explain
        themselves. The next slide is that same relationship drawn, with eˣ and ln folded
        onto each other.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="eˣ is its own derivative · the natural base for continuous growth"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Log_S4({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const[sel,setSel]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=320, H=280
  const LO=-0.2, HI=3.1
  const sx=v=>36+(v-LO)/(HI-LO)*(W-46)
  const sy=v=>H-30-(v-LO)/(HI-LO)*(H-40)

  // Clickable points on eˣ, at 0, 0.3, 0.65 and 1. On this frame two points
  // at x = 1 and x = 1.1 are 8px apart across and 21px up, against a radius
  // of 10 (13 when selected), so they overlap: the later one paints on top
  // and the lower one cannot be tapped at all. This spacing keeps the point
  // that matters, (1, e) mirroring to (e, 1), that is ln(e) = 1, and leaves
  // at least 35px between any two centres.
  const dots=[
    {x:0,    col:"#e06020"},
    {x:0.3,  col:"#c84898"},
    {x:0.65, col:"#2878d8"},
    {x:1,    col:"#20a060"},
  ]

  const expPts=Array.from({length:100},(_,i)=>{
    const xv=LO+i/99*(HI-LO); const yv=Math.exp(xv)
    return yv>HI+0.1?null:`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`
  }).filter(Boolean).join(" ")

  const lnPts=Array.from({length:100},(_,i)=>{
    const yv=LO+i/99*(HI-LO); const xv=Math.exp(yv)
    return xv>HI+0.1?null:`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`
  }).filter(Boolean).join(" ")

  const sd=sel!==null?dots[sel]:null

  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"eˣ and ln(x) are one curve folded along y = x. See it once and you cannot unsee it."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Inverse Functions</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        Two functions. One line of symmetry.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.64rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        eˣ and ln(x) are perfect mirrors.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.9rem"}}>
        Fold the graph along y = x and the two curves land exactly on each other.
        A point (a, b) on eˣ becomes (b, a) on ln(x): the{" "}
        <strong style={{color:pal.warmT}}>coordinates swap</strong>. That is what
        ln(eˣ)=x and e^(ln x)=x mean <em>geometrically</em>.
      </div>
    </motion.div>

    {/* The pill says in two words what the card header below would otherwise
        spend its line on; the header keeps only the live readout of whichever
        pair is selected. */}
    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={pal.warm} icon="→">Tap a dot</DoPill>
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.45)":"0 4px 22px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
        {sel===null
          ? <>Every dot on eˣ has a twin waiting on ln(x).</>
          : <>Dot at <strong style={{color:sd.col}}>({sd.x}, {Math.exp(sd.x).toFixed(3)})</strong> on eˣ mirrors to <strong style={{color:sd.col}}>({Math.exp(sd.x).toFixed(3)}, {sd.x})</strong> on ln(x). Coordinates swapped.</>}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {[0,1,2,3].map(v=>[
          <line key={`gx${v}`} x1={sx(v)} y1={20} x2={sx(v)} y2={H-20}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>,
          <line key={`gy${v}`} x1={26} y1={sy(v)} x2={W-8} y2={sy(v)}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>
        ])}
        <line x1={26} y1={sy(0)} x2={W-8} y2={sy(0)} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
        <line x1={sx(0)} y1={20} x2={sx(0)} y2={H-20} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
        {[1,2,3].map(v=><g key={v}>
          <text x={sx(v)} y={sy(0)+17} fontSize={12} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="middle">{v}</text>
          <text x={sx(0)-7} y={sy(v)+4} fontSize={12} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="end">{v}</text>
        </g>)}

        {/* y=x */}
        <line x1={sx(LO)} y1={sy(LO)} x2={sx(HI)} y2={sy(HI)}
          stroke={pal.sand} strokeWidth={1.5} strokeDasharray="7,4" opacity={0.65}/>
        <text x={sx(2.7)} y={sy(2.9)} fontSize={14} fontFamily="Fraunces,serif"
          fill={pal.sand} fontWeight={700} opacity={0.9}>y = x</text>

        {/* curves */}
        {/* Each curve name sits on the empty side of its own curve and is
            anchored so it grows away from the curve rather than across it.
            Pinned where a dot sits, eˣ prints straight through the (1, e) dot
            and ln(x) lands on that dot's mirror twin. */}
        <path d={expPts} fill="none" stroke={pal.warm} strokeWidth={2.8} strokeLinecap="round"/>
        <text x={sx(0.45)} y={sy(Math.exp(0.45))-14} fontSize={16} fontFamily="Fraunces,serif"
          textAnchor="end" fill={pal.warm} fontWeight={700}>eˣ</text>
        <path d={lnPts} fill="none" stroke={pal.sage} strokeWidth={2.8} strokeLinecap="round"/>
        <text x={sx(2.4)} y={sy(Math.log(2.4))+21} fontSize={16} fontFamily="Fraunces,serif"
          fill={pal.sage} fontWeight={700}>ln(x)</text>

        {/* Mirror line when selected */}
        {sd&&(
          <motion.line
            x1={sx(sd.x)} y1={sy(Math.exp(sd.x))}
            x2={sx(Math.exp(sd.x))} y2={sy(sd.x)}
            stroke={sd.col} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.7}
            initial={{pathLength:0}} animate={{pathLength:1}}
            transition={{duration:0.4}}/>
        )}

        {/* Clickable dots on eˣ */}
        {dots.map((d,i)=>{
          const px=sx(d.x), py=sy(Math.exp(d.x))
          if(py<15||py>H-15) return null
          return <motion.circle initial={{r:sel===i?13:10}} key={i}
            cx={px} cy={py} r={sel===i?13:10}
            fill={d.col} stroke="#fff" strokeWidth={sel===i?3:2}
            style={{cursor:"pointer"}}
            whileHover={{scale:1.25}}
            whileTap={{scale:0.9}}
            animate={{r:sel===i?13:10}}
            transition={{type:"spring",stiffness:300,damping:20}}
            onClick={()=>setSel(sel===i?null:i)}/>
        })}

        {/* Mirror dot on ln(x) */}
        {sd&&(()=>{
          const mx=sx(Math.exp(sd.x)), my=sy(sd.x)
          if(mx>W-10||my<10||my>H-10) return null
          return <motion.circle
            cx={mx} cy={my} r={11}
            fill={sd.col} stroke="#fff" strokeWidth={3}
            opacity={0.85}
            initial={{scale:0,opacity:0}} animate={{scale:1,opacity:0.85}}
            transition={{type:"spring",stiffness:260,damping:18,delay:0.2}}/>
        })()}
      </svg>

      {/* Coordinate display */}
      {sd&&(
        <motion.div key={sel} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{padding:"0.8rem 1.1rem",borderTop:`1px solid ${pal.bdr}`,
            display:"grid",gridTemplateColumns:"1fr auto 1fr",
            alignItems:"center",gap:"0.5rem"}}>
          <div style={{textAlign:"center",padding:"0.6rem",borderRadius:10,
            background:dark?`${sd.col}20`:`${sd.col}10`,border:`2px solid ${sd.col}`}}>
            {/* These two labels are what says which curve each pair belongs
                to, so they are not captions. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
              color:sd.col,fontWeight:700,marginBottom:"0.2rem"}}>on eˣ</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
              color:sd.col,fontWeight:700}}>({sd.x}, {Math.exp(sd.x).toFixed(2)})</div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"1.5rem",color:pal.sandT}}>⇄</div>
          <div style={{textAlign:"center",padding:"0.6rem",borderRadius:10,
            background:dark?`${sd.col}20`:`${sd.col}10`,border:`2px solid ${sd.col}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
              color:sd.col,fontWeight:700,marginBottom:"0.2rem"}}>on ln(x)</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
              color:sd.col,fontWeight:700}}>({Math.exp(sd.x).toFixed(2)}, {sd.x})</div>
          </div>
        </motion.div>
      )}
    </motion.div>

    {/* The mirror graph is the proof of the question below it, so it says
        so. */}
    <PlayNote dark={dark} col={pal.warm}
      change="Which point on the exponential curve you are looking at."
      watch="Its twin appearing on the other curve, and the two coordinate cards."
      proves="Every point on one curve is a point on the other with its coordinates swapped. That swap IS ln(eˣ)=x, drawn rather than asserted."/>

    {/* The prompt names the structure being tested, which is the thing that
        transfers, rather than being four characters long. */}
    <MCQ dark={dark}
      topic="Inverses cancelling"
      accent={pal.sage}
      flavour="prove"
      // One sentence, and the pointer is the whole of it.
      bridge="You watched the coordinates swap in the picture. Check the symbols agree."
      coachTip="ln 5 is a power, not a number to look up. It is defined by what it does to e, and the rest follows from that alone."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.2,marginBottom:"0.45rem"}}>e<sup style={{fontSize:"1.3rem"}}>ln 5</sup> = ?</div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>
          One function, applied immediately after <b style={{color:pal.sageT}}>its own inverse</b>.
        </div>
      </>}
      options={["5","ln 5","e·5","1"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Read it inside out. <strong>ln 5</strong> is the power you must raise e to in order to get 5.</>,
          <>The expression then raises e to precisely that power, so you get <strong>5</strong> back, by definition rather than by calculation.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="On the graph above">
          Up on the graph, this is (ln 5, 5) on eˣ mirroring to (5, ln 5) on ln(x).
        </ExNote>
      </>}
      // A takeaway is the line worth carrying away, so it does not end on a
      // trailer for the next slide.
      takeaway={<>Whenever a function meets its own inverse, the pair disappears and the input comes back untouched. That is the move that solves every exponential equation.</>}
      hint="Cover the e with your thumb and look only at the exponent sitting on it. Ask what that exponent was built to do, then uncover the e and ask what is left of the job."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>e^(ln 5) = 5.</b> Two inverse operations always hand the input
        straight back, the way squaring and then rooting do. Which means that if a variable is stuck
        somewhere algebra cannot reach it, applying the right inverse is not a trick, it is the only
        move available.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="ln(eˣ)=x  ·  e^(ln x)=x  ·  inverses cancel"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Log_S5({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const[revealed,setRevealed]=useState([false,false,false])
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Step 2 leads with the exponent ceasing to BE an exponent, which is the
  // thing that makes the rest obvious, and the power rule follows as the
  // reason for it. Step 3 is not split along the definition's three cases,
  // which would hide the one fact that makes the choice easy: every log lands
  // on the same x, so the choice is only ever about arithmetic. No case is
  // dropped.
  const steps=[
    {
      q:"1. What's blocking you?",
      a:"x is sitting up in the exponent, where none of your usual moves can reach it. Divide, subtract, do your worst: none of it touches an exponent.",
      col:pal.warm,
    },
    {
      q:"2. What does 'taking a log' do to an exponent?",
      a:'It stops being an exponent. The power rule, log(aⁿ) = n·log(a), drags the n down to the front where it is an ordinary multiplier, and a multiplier is something algebra can move. That is the entire trick.',
      col:pal.sage,
    },
    {
      q:"3. Which log should I take?",
      a:"Any of them. Every base gives back the same x, so the only thing you are choosing is how much arithmetic to do afterwards. Match the base and one factor collapses to 1 and vanishes: log₂(2)=1 for a base of 2, ln(e)=1 for a base of e. No match? Take ln and divide.",
      col:pal.sand,
    },
  ]

  const reveal = i => {
    const next2=[...revealed]; next2[i]=true; setRevealed(next2)
  }

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Solving Exponentials</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        The variable is in the exponent. Now what?
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.64rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        Think before you calculate.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
        Every exponential equation is the same three thoughts. Every single one.
      </div>
      {/* The whole mechanic of the cards below, answer each question first
          and then reveal, in two words. */}
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={pal.sand} icon="↓">Answer, then reveal</DoPill>
      </div>
    </motion.div>

    {/* Three questions to reason through */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
      {steps.map(({q,a,col},i)=>(
        <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.1+i*0.08}}
          style={{borderRadius:13,overflow:"hidden",
            border:`2px solid ${revealed[i]?col:pal.bdr}`,
            transition:"border-color 0.3s"}}>
          <div style={{padding:"0.85rem 1.1rem",
            background:revealed[i]
              ?dark?`${col}18`:`${col}09`
              :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.01)"}}>
            {/* These three questions and their answers are the whole method
                this slide teaches, so they sit at the module's own 1.15rem
                floor for slide prose. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:revealed[i]?col:pal.ink,fontWeight:700,
              lineHeight:1.4,marginBottom:revealed[i]?"0.6rem":"0"}}>
              {q}
            </div>
            {revealed[i]&&(
              <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.8}}>
                {a}
              </motion.div>
            )}
          </div>
          {!revealed[i]&&(
            <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>reveal(i)}
              // A button label says what the button DOES. The instruction is
              // already carried by the pill above the three cards ("Answer,
              // then reveal"), so the label does not repeat it.
              style={{width:"100%",padding:"0.6rem",border:"none",
                borderTop:`1px solid ${pal.bdr}`,cursor:"pointer",
                background:"transparent",
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
                color:pal.ink2}}>
              Reveal the answer →
            </motion.button>
          )}
        </motion.div>
      ))}
    </div>

    {/* One worked example, after reasoning is established */}
    {revealed[2]&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.1)"}}>
        {/* The equation the whole card works through is the hero and the
            instruction is an eyebrow: inside a 1.1rem sentence the equation
            would be smaller than the three lines of working beneath it. */}
        <div style={{background:pal.warm,padding:"0.8rem 1.2rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:"rgba(255,255,255,0.85)",
            marginBottom:"0.25rem"}}>
            Apply the method
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",color:"#fff",
            fontWeight:800,letterSpacing:"-0.02em",lineHeight:1.2}}>
            3<sup style={{fontSize:"1.2rem"}}>x</sup> = 20
          </div>
        </div>
        <div style={{background:dark?"rgba(200,80,20,0.08)":"rgba(200,80,20,0.04)",
          padding:"0.9rem 1.2rem",border:`2px solid ${pal.warm}`,borderTop:"none"}}>
          {[
            ["Base isn't 2 or e, so take ln of both sides:","ln(3ˣ) = ln(20)"],
            ["Power rule drags x down:","x · ln(3) = ln(20)"],
            ["Divide to isolate x:","x = ln(20) / ln(3) ≈ 2.996/1.099 ≈ 2.727 ✓"],
          ].map(([l,r],i)=>(
            <div key={i} style={{display:"grid",gridTemplateColumns:"1fr auto",
              gap:"0.8rem",alignItems:"baseline",
              padding:"0.5rem 0",
              borderBottom:i<2?`1px solid ${pal.warm}22`:"none"}}>
              {/* These rows carry the method, so they belong at the 1.15rem
                  prose floor, and `whiteSpace:"nowrap"` on a min-content
                  `auto` track would set the last line's column wider than a
                  phone and push the page sideways. Letting it wrap is what
                  buys the size. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{l}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.warmT,fontWeight:700,textAlign:"right",minWidth:0,overflowWrap:"anywhere"}}>{r}</div>
            </div>
          ))}
        </div>
      </motion.div>
    )}

    {/* The beat is a pill rather than a full bordered card: the challenge
        panel directly below already announces itself with a banner. */}
    <div style={{marginBottom:"0.5rem"}}>
      <DoPill dark={dark} col={pal.sand} icon="✎">Your turn</DoPill>
    </div>
    {/* The equation leads, and the question names the quantity being asked
        for rather than trailing it. */}
    <NumQ dark={dark}
      topic="Freeing a trapped exponent"
      accent={pal.sand}
      flavour="work"
      bridge="Those three thoughts just took 3 to the power x equals 20 apart for the price of one division. Same three here, and this base is kinder."
      coachTip="Nothing you do to 128 will free x. What moves an exponent is a law, not arithmetic."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.45rem"}}>2<sup style={{fontSize:"1.3rem"}}>x</sup> = 128</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Free the exponent. What is <b style={{color:pal.warmT}}>x</b>?
        </div>
      </>}
      answer="7"
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Take <strong>log₂</strong> of both sides, because it is the log that matches the base.</>,
          <>The power rule drags x down: <strong>x · log₂(2) = log₂(128)</strong>.</>,
          <><strong>log₂(2) = 1</strong>, so the left side collapses to x alone and <strong>x = 7</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Notice what you were free to do">
          A matching base is never required. It is just the choice that leaves you the least arithmetic to do.
        </ExNote>
      </>}
      takeaway={<>The three thoughts never change: the exponent is what blocks you, the power rule is what frees it, and the base tells you which log costs you least. Every exponential equation you will meet is that sequence.</>}
      hint={[
        <>Look at the base on the left and ask whether you own a logarithm that treats that exact base kindly.</>,
        <>The right choice leaves one factor equal to <strong>1</strong> and nothing else to compute.</>,
      ]}
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>Three thoughts, every time:</b> what is blocking you, which rule
        frees it, which log costs least. And notice what the power rule actually did here: it took
        an exponent and turned it into a multiplier, which is the same multiplication-into-addition
        trade the product rule makes, one level up.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Method: take log → power rule → solve linearly"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Log_S6({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const[num,setNum]=useState(64) // the number whose log is computed
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // ── The translator dial ──────────────────────────────────────────
  // Fixed fact the student already trusts: log₂(64)=6, by counting the
  // doublings. Dial `c` picks which base to route the ratio through.
  // Algebraically log_c(64)/log_c(2) is ALWAYS 6, whatever c is, and the
  // student finds that out by dragging rather than by being told.
  const DIAL_MIN=1.5, DIAL_MAX=40
  const[dialC,setDialC]=useState(20)
  const[visited,setVisited]=useState(()=>new Set())
  // There is no `slide` in this scope, so an effect adding `slide` to
  // `visited` here throws a ReferenceError on every render and takes the
  // whole Change of Base slide down with it. `visited` here is the set of
  // DIAL CHECKPOINT LABELS ("log₂", "ln", "log₁₀"), and `discovered` below
  // only asks for size >= 2, so slide indices in it would also unlock the
  // challenge before the dial's fixed point had been found at all. The real
  // blank-slide guard lives in the module's own render, where
  // `if(!visited.has(i) && i!==slide) return null` always renders the current
  // slide.
  const checkpoints=[{v:2,label:"log₂",col:pal.warm},{v:Math.E,label:"ln",col:pal.sage},{v:10,label:"log₁₀",col:pal.sand}]
  useEffect(()=>{
    checkpoints.forEach(cp=>{
      if(Math.abs(dialC-cp.v)<0.6)setVisited(prev=>prev.has(cp.label)?prev:new Set(prev).add(cp.label))
    })
  },[dialC])
  const discovered=visited.size>=2
  const dialNumer=Math.log(64)/Math.log(dialC)
  const dialDenom=Math.log(2)/Math.log(dialC)
  const dialRatio=dialNumer/dialDenom

  // Show log of `num` in bases 2, e and 10. The base-2 card counts doublings
  // upward, as every other screen in this module does. Reading it as halving
  // is equally true, but flipping the direction silently on the one slide
  // that compares three bases side by side makes a reader think they have
  // misunderstood the definition.
  const bases=[
    {b:2,  label:"log₂",  col:"#d04808", note:"How many doublings?"},
    {b:Math.E, label:"ln", col:"#2878d8", note:"How many multiplications by e?"},
    {b:10, label:"log₁₀", col:"#20a060", note:"Roughly the digit count, less one"},
  ]

  const nums=[8,16,32,64,100,128,256,1000,1024]

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Change of Base</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        Your calculator only knows log₁₀ and ln.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.64rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        Any base? One formula.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
        Or so the claim goes. You already know log₂(64)=6 from counting doublings,
        so make the formula keep up with something you checked by hand.
      </div>
    </motion.div>

    {/* The formula this whole slide exists to test leads, and the instruction
        is a pill, rather than the formula being a bolded phrase inside body
        text with the stage directions tacked on after it. */}
    <Hero dark={dark}>
      <span style={{color:pal.warmT}}>log_b(x)</span> = ln(x) / ln(b)
    </Hero>
    <div style={{marginBottom:"0.9rem"}}>
      <DoPill dark={dark} col={pal.warm}>Sweep the dial</DoPill>
    </div>

    {/* The translator dial: discovery, not derivation. Fixed fact log₂(64)=6.
       Routing the ratio through any base c should always land back on 6. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.warm}44`,
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 18px rgba(0,0,0,0.1)"}}>
      {/* "route log₂(64) through any base c" is what the dial is FOR, so it
          is a line that can be read rather than an 0.8rem uppercase eyebrow
          sharing space with the dial's name. The name stays an eyebrow. */}
      <div style={{background:dark?"rgba(200,80,20,0.13)":"rgba(200,80,20,0.07)",
        padding:"0.65rem 1.1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
          fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,
          marginBottom:"0.2rem"}}>
          The translator dial
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>
          Route <span style={{color:pal.warmT}}>log₂(64)</span> through any base c
        </div>
      </div>
      <div style={{padding:"1.1rem 1.2rem"}}>
        <div style={{position:"relative",marginBottom:"1.3rem"}}>
          {/* log₂ (v=2) and ln (v=e≈2.72) both sit near the low end of this
              1.5-to-40 dial, so their pct positions land within ~2% of each
              other and their labels would print on top of one another. Any
              checkpoint that close to its predecessor is staggered onto a
              second row instead: the dot stays at its true position, only the
              text label drops down clear of its neighbour. */}
          <div style={{position:"relative",height:44}}>
            {checkpoints.map((cp,i)=>{
              const pct=(cp.v-DIAL_MIN)/(DIAL_MAX-DIAL_MIN)*100
              const hit=Math.abs(dialC-cp.v)<0.6
              const prevPct=i>0?(checkpoints[i-1].v-DIAL_MIN)/(DIAL_MAX-DIAL_MIN)*100:null
              const crowded=prevPct!==null&&(pct-prevPct)<6
              return <div key={cp.label} style={{position:"absolute",left:`${pct}%`,top:crowded?18:0,
                transform:"translateX(-50%)",
                display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
                  color:hit?cp.col:pal.ink2}}>{cp.label}</div>
                <div style={{width:8,height:8,borderRadius:"50%",background:hit?cp.col:"transparent",
                  border:`1.5px solid ${cp.col}`}}/>
              </div>
            })}
          </div>
          <RangeSlider value={dialC} min={DIAL_MIN} max={DIAL_MAX} step={0.1} onChange={setDialC} color={pal.warm} dark={dark} pulse/>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem",marginBottom:"0.9rem"}}>
          <div style={{textAlign:"center",padding:"0.65rem",borderRadius:10,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2}}>log_{dialC.toFixed(1)}(64)</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,color:pal.ink}}>{dialNumer.toFixed(3)}</div>
          </div>
          <div style={{textAlign:"center",padding:"0.65rem",borderRadius:10,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2}}>log_{dialC.toFixed(1)}(2)</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,color:pal.ink}}>{dialDenom.toFixed(3)}</div>
          </div>
        </div>

        <div style={{textAlign:"center",padding:"1rem",borderRadius:14,
          background:discovered?(dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.09)"):(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)"),
          border:`2px solid ${discovered?pal.sage:pal.bdr}`,transition:"all 0.3s"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",color:discovered?pal.sageT:pal.ink2,
            fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em"}}>the ratio, numerator ÷ denominator</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"3rem",fontWeight:700,color:discovered?pal.sageT:pal.ink}}>{dialRatio.toFixed(3)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2}}>
            {discovered
              ? "Still 6. Whatever base you route it through, still 6."
              : `The two numbers above swing wildly. This one does not.`}
          </div>
        </div>

        {discovered&&(
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
              lineHeight:1.8,borderLeft:`3px solid ${pal.sage}`,paddingLeft:"0.9rem"}}>
            The base you route through cancels out of the ratio, which is why{" "}
            <strong style={{color:pal.sageT}}>log_b(x) = log_c(x)/log_c(b)</strong> works for <em>any</em> c,
            not just ln. Your calculator only ships ln and log₁₀, and now you can reach every other base.
          </motion.div>
        )}
        {/* What the dial changes, what to watch, and what it proves. */}
        <PlayNote dark={dark} col={pal.warm}
          change="c, the base you route the calculation through."
          watch="The two numbers on top and bottom, and then the ratio underneath them."
          proves="Both parts swing wildly and their ratio does not move. So the base you pass through is scaffolding, and can be whichever one your calculator happens to have."/>
      </div>
    </motion.div>

    {/* Interactive: pick a number, see its log in all three bases, which
        applies the discovery elsewhere */}
    {discovered&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.4)":"0 4px 22px rgba(0,0,0,0.1)"}}>

      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`}}>
        {/* A pill, not a sentence of stage direction: the three cards below
            already say the same thing by existing. */}
        <div style={{marginBottom:"0.6rem"}}>
          <DoPill dark={dark} col={pal.warm} icon="⌾" center={false}>Pick a number</DoPill>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {nums.map(n=>(
            <motion.button key={n} whileTap={{scale:0.95}}
              onClick={()=>setNum(n)}
              style={{padding:"0.4rem 0.75rem",borderRadius:9,cursor:"pointer",
                border:`2px solid ${num===n?pal.warm:pal.bdr}`,
                background:num===n?dark?`${pal.warm}25`:`${pal.warm}12`:"transparent",
                fontFamily:"'Fraunces',serif",fontSize:"1rem",fontWeight:num===n?700:400,
                color:num===n?pal.warmT:pal.ink2,transition:"all 0.18s"}}>
              {n}
            </motion.button>
          ))}
        </div>
      </div>

      <div style={{padding:"1rem 1.1rem"}}>
        {/* Three base cards */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
          {bases.map(({b,label,col,note})=>{
            const result=Math.log(num)/Math.log(b)
            const barPct=Math.min(result/10,1)
            return(
              <motion.div key={label} layout
                style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${col}44`,
                  background:dark?`${col}10`:`${col}07`}}>
                <div style={{padding:"0.7rem 1rem",
                  display:"grid",gridTemplateColumns:"auto 1fr auto",
                  alignItems:"center",gap:"0.8rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    color:col,fontWeight:700,minWidth:52}}>{label}({num})</div>
                  <div style={{height:12,borderRadius:6,overflow:"hidden",
                    background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)"}}>
                    <motion.div
                      animate={{width:`${barPct*100}%`}}
                      transition={{type:"spring",stiffness:100,damping:18}}
                      style={{height:"100%",background:col,borderRadius:6,opacity:0.85}}/>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                    color:col,fontWeight:700,minWidth:52,textAlign:"right"}}>
                    {result.toFixed(3)}
                  </div>
                </div>
                {/* This line is what each base MEANS plus the check that
                    makes it verifiable, not a caption. */}
                <div style={{padding:"0.3rem 1rem 0.6rem",fontFamily:"'Fraunces',serif",
                  fontSize:"1.15rem",color:pal.ink2,lineHeight:1.5}}>
                  {note} · verify: {b===Math.E?"e":b}^{result.toFixed(3)} ≈ {num}
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* Key insight */}
        <motion.div key={num} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{padding:"0.8rem 1rem",borderRadius:11,
            background:dark?"rgba(200,80,20,0.1)":"rgba(200,80,20,0.06)",
            border:`1.5px solid ${pal.warm}44`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.8,textAlign:"center"}}>
          ln({num}) / ln(2) = {(Math.log(num)/Math.log(2)).toFixed(3)} = log₂({num}).
          <strong style={{color:pal.warmT}}> The ratio of two natural logs gives any base's log.</strong>
        </motion.div>
      </div>
    </motion.div>}

    {/* The givens are chips and the wanted log is the emphasised line, rather
        than all of it buried in a sentence with the wanted quantity last. The
        options are all plausible things to do with two numbers, so the
        question tests which operation the formula actually calls for. */}
    {discovered
      ? <MCQ dark={dark}
          topic="Using change of base"
          accent={pal.warm}
          flavour="quick"
          bridge="The dial refused to budge off 6 whichever base you routed it through. Spend that fact on a base your calculator has never heard of, and it is one division."
          coachTip="The arithmetic is one keystroke. The real question is which level of the formula those two printed numbers sit on."
          q={<>
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
              {["log(75) = 1.875","log(5) = 0.699"].map(t=>(
                <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
                  color:pal.warmT,padding:"0.32rem 0.8rem",borderRadius:10,
                  border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}18`:`${pal.warm}0d`}}>{t}</span>
              ))}
            </div>
            <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
              Your calculator has no base-5 button. What is <b style={{color:pal.warmT}}>log₅(75)</b>?
            </div>
          </>}
          options={["1.875/0.699 ≈ 2.68","1.875−0.699","1.875×0.699","log(75/5)"]}
          correct={0}
          explanation={<>
            <ExFormula dark={dark} accent={pal.warm} formula="log₅(75) = log(75) / log(5) = 1.875 / 0.699 ≈ 2.68"
              caption={<>And the check is quick: <strong>5^2.68 ≈ 75</strong> ✓.</>}/>
            <ExNote dark={dark} accent={pal.sand} label="The wrong answer with a real law behind it">
              Subtracting logs is a real law, but it answers <strong>log(75/5)</strong>, which is the log of 15 in base 10 and has nothing to do with base 5.
            </ExNote>
          </>}
          takeaway={<>Dividing two logs changes the base. Subtracting two logs divides the numbers. They look alike on the page and mean entirely different things, so read which level the operation sits at before you reach for it.</>}
          hint={[
            <>The same two numbers turn up in option after option, so the arithmetic is not the test.</>,
            <>Ask which combination could change a logarithm's <strong>base</strong> rather than the number sitting inside it.</>,
          ]}
          onAnswer={v=>{if(v){setAns(true)}}}
        />
      : <div style={{padding:"0.8rem 1rem",borderRadius:10,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,textAlign:"center"}}>
          Find the number the dial refuses to move and this unlocks.
        </div>}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>log₅(75) = log(75)/log(5) ≈ 2.68.</b> One formula, any base,
        any number. And notice what it really says: changing base only ever multiplies every
        logarithm by a fixed constant, so all logarithms are the same shape and differ by nothing
        but a choice of ruler.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="log_b(x) = ln(x)/ln(b) · any base, one formula"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function fmtRatio(n){
  if(n>=1e12)return(n/1e12).toFixed(n>=1e13?0:1)+" trillion"
  if(n>=1e9)return(n/1e9).toFixed(n>=1e10?0:1)+" billion"
  if(n>=1e6)return(n/1e6).toFixed(n>=1e7?0:1)+" million"
  if(n>=1e3)return(n/1e3).toFixed(n>=1e4?0:1)+" thousand"
  if(n>=1)return n<10?n.toFixed(2):n.toFixed(0)
  return n.toFixed(4)
}

function Log_S7({next,dark}){
  const pal=P(dark)
  const[scale,setScale]=useState("decibel")
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Each scale's slider variable IS the log-scale reading's exponent count
  // (L). Dragging it a short, comfortable distance swings the raw physical
  // ratio by orders of magnitude, and that gap, felt directly, is the whole
  // lesson.
  const[Ldb,setLdb]=useState(6)   // dB = 10L
  const[LpH,setLpH]=useState(0)  // pH = 7-L
  const[Lri,setLri]=useState(5)  // Richter M = L
  const seenDb=useRef({lo:false,hi:false})
  const seenPh=useRef({lo:false,hi:false})
  const seenRi=useRef({lo:false,hi:false})
  const[expDb,setExpDb]=useState(false)
  const[expPh,setExpPh]=useState(false)
  const[expRi,setExpRi]=useState(false)
  useEffect(()=>{if(Ldb<2)seenDb.current.lo=true;if(Ldb>11)seenDb.current.hi=true;if(seenDb.current.lo&&seenDb.current.hi)setExpDb(true)},[Ldb])
  useEffect(()=>{if(LpH<-4)seenPh.current.lo=true;if(LpH>4)seenPh.current.hi=true;if(seenPh.current.lo&&seenPh.current.hi)setExpPh(true)},[LpH])
  useEffect(()=>{if(Lri<2)seenRi.current.lo=true;if(Lri>8)seenRi.current.hi=true;if(seenRi.current.lo&&seenRi.current.hi)setExpRi(true)},[Lri])
  const anyExplored=expDb||expPh||expRi

  const scales={
    decibel:{
      label:"Decibels", col:"#1a7a6a",
      formula:"dB = 10·log₁₀(I/I₀)",
      items:[
        {name:"Rustling leaves", val:20, icon:"🍃"},
        {name:"Whisper",         val:30, icon:"🤫"},
        {name:"Conversation",   val:60, icon:"🗣️"},
        {name:"Lawnmower",      val:90, icon:"🌿"},
        {name:"Rock concert",   val:110,icon:"🎸"},
        {name:"Jet engine",     val:130,icon:"✈️"},
      ],
      L:Ldb, setL:setLdb, lMin:0, lMax:13,
      controlLabel:"sound intensity ratio (I / I₀)",
      reading:L=>10*L, readingUnit:"dB",
      physical:L=>({value:Math.pow(10,L),suffix:"× the quietest audible sound"}),
      explored:expDb,
      conclusion:"Every +10 dB is another ×10 in intensity. A rock concert isn't \"a bit louder\" than a lawnmower: it carries about 100× the sound energy.",
    },
    pH:{
      label:"pH", col:"#2060c0",
      formula:"pH = −log₁₀([H⁺])",
      items:[
        {name:"Battery acid",  val:1,  icon:"⚡"},
        {name:"Lemon juice",   val:2,  icon:"🍋"},
        {name:"Coffee",        val:5,  icon:"☕"},
        {name:"Pure water",    val:7,  icon:"💧"},
        {name:"Baking soda",   val:9,  icon:"🧪"},
        {name:"Bleach",        val:13, icon:"🧴"},
      ],
      L:LpH, setL:setLpH, lMin:-6, lMax:6,
      controlLabel:"H⁺ concentration, relative to pure water",
      reading:L=>7-L, readingUnit:"pH",
      physical:L=>({value:Math.pow(10,Math.abs(L)),
        suffix:L>0.05?"× more H⁺ ions than pure water":L<-0.05?"× fewer H⁺ ions than pure water":"· exactly neutral, pure water"}),
      explored:expPh,
      conclusion:"Every pH unit down is another ×10 in acidity. Lemon juice at pH 2 against water at pH 7 isn't 5 units worse: it has 100,000× more hydrogen ions.",
    },
    richter:{
      label:"Richter", col:"#805010",
      formula:"M = log₁₀(A/A₀)",
      items:[
        {name:"Imperceptible", val:1, icon:"😴"},
        {name:"Felt slightly",  val:3, icon:"😐"},
        {name:"Minor damage",   val:5, icon:"🏠"},
        {name:"Major damage",   val:7, icon:"🏚️"},
        {name:"Catastrophic",   val:8, icon:"💥"},
        {name:"Chile 1960",     val:9.5,icon:"🌍"},
      ],
      L:Lri, setL:setLri, lMin:0, lMax:10,
      controlLabel:"seismic amplitude ratio (A / A₀)",
      reading:L=>L, readingUnit:"magnitude",
      physical:L=>({value:Math.pow(10,L),suffix:"× the ground movement of a barely-felt tremor"}),
      explored:expRi,
      conclusion:"Each whole magnitude point is ×10 amplitude, and energy scales even faster (about ×31.6 per point). That is why a magnitude-8 quake is catastrophic while a magnitude-6 only damages buildings.",
    },
  }

  const sc=scales[scale]
  const maxVal=scale==="pH"?14:scale==="richter"?10:140
  const readingVal=sc.reading(sc.L)
  const phys=sc.physical(sc.L)
  const nearest=sc.items.reduce((best,it)=>{
    const d=Math.abs(it.val-readingVal)
    return(!best||d<best.d)?{...it,d}:best
  },null)
  const energyRi=scale==="richter"?Math.pow(10,1.5*sc.L):null

  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Decibels, pH, Richter. Three fields that never talk to each other, all squashing a huge range the same way."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Log Scales</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        Some things are too big for ordinary numbers.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.64rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.sageT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        The log scale tames the infinite.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
        A whisper and a jet engine differ in intensity by a factor of{" "}
        <strong style={{color:pal.sageT}}>10,000,000,000</strong>.
        Plot that on a straight line and the whisper is invisible.
      </div>
      {/* Two words instead of a paragraph: the two cards under the dial
          already show, live and side by side, what a described drag would
          only promise. */}
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={pal.sage}>Sweep a dial</DoPill>
      </div>
    </motion.div>

    {/* Scale selector */}
    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.8rem"}}>
      {Object.entries(scales).map(([k,{label,col}])=>(
        <motion.button key={k} whileTap={{scale:0.97}}
          onClick={()=>setScale(k)}
          style={{flex:1,padding:"0.65rem 0.5rem",borderRadius:11,cursor:"pointer",
            border:`2px solid ${scale===k?col:pal.bdr}`,
            background:scale===k?dark?`${col}28`:`${col}12`:"transparent",
            fontFamily:"'Fraunces',serif",fontSize:"1rem",fontWeight:scale===k?700:400,
            color:scale===k?col:pal.ink2,transition:"all 0.2s"}}>
          {label}
        </motion.button>
      ))}
    </div>

    <motion.div key={scale} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?`0 4px 24px ${sc.col}30`:`0 4px 18px ${sc.col}18`}}>
      {/* The decibel definition, ten times the base-10 log of the intensity
          ratio, is the whole mathematical object of this panel, so it leads
          at hero size with a small eyebrow saying which scale it defines,
          rather than sitting at 0.92rem under its own bar labels. */}
      <div style={{background:sc.col,padding:"0.8rem 1.2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
          letterSpacing:"0.13em",textTransform:"uppercase",color:"rgba(255,255,255,0.82)",
          marginBottom:"0.2rem"}}>how the reading is defined</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem, 5.6vw, 1.95rem)",
          color:"#fff",fontWeight:800,letterSpacing:"-0.015em",lineHeight:1.25,
          overflowWrap:"anywhere"}}>{sc.formula}</div>
      </div>
      <div style={{padding:"1rem 1.1rem",
        background:dark?`${sc.col}0e`:`${sc.col}07`,
        border:`2px solid ${sc.col}`,borderTop:"none"}}>
        {/* Bar chart of scale items: the one nearest the dial lights up */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
          {sc.items.map(({name,val,icon})=>{
            const pct=val/maxVal
            const isNear=nearest&&nearest.name===name&&nearest.d<maxVal*0.05
            return(
              <div key={name} style={{display:"grid",
                gridTemplateColumns:"24px 1fr auto auto",
                alignItems:"center",gap:"0.5rem",padding:"0.15rem 0.3rem",borderRadius:7,
                background:isNear?dark?`${sc.col}22`:`${sc.col}14`:"transparent",
                transition:"background 0.2s"}}>
                <span style={{fontSize:"1rem",textAlign:"center"}}>{icon}</span>
                <div style={{height:18,borderRadius:5,overflow:"hidden",
                  background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)"}}>
                  <motion.div
                    initial={{width:0}}
                    animate={{width:`${pct*100}%`}}
                    transition={{type:"spring",stiffness:80,damping:18,delay:0.05}}
                    style={{height:"100%",background:sc.col,borderRadius:5,opacity:isNear?1:0.6}}/>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",
                  color:isNear?sc.col:pal.ink,fontWeight:isNear?700:400,minWidth:96,textAlign:"right",lineHeight:1.3}}>{name}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                  color:sc.col,fontWeight:700,minWidth:38,textAlign:"right"}}>{val}</div>
              </div>
            )
          })}
        </div>

        {/* The dial: drag the physical quantity, watch the compact reading
            keep pace */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${sc.col}44`}}>
          <div style={{padding:"0.6rem 0.9rem",background:dark?`${sc.col}20`:`${sc.col}10`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:600,
            color:pal.ink,lineHeight:1.5}}>
            {sc.controlLabel}
          </div>
          <div style={{padding:"1rem 0.9rem",background:dark?`${sc.col}0c`:`${sc.col}06`}}>
            <RangeSlider value={sc.L} min={sc.lMin} max={sc.lMax} step={0.05} onChange={sc.setL} color={sc.col} dark={dark} pulse/>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem",marginTop:"0.9rem"}}>
              <div style={{textAlign:"center",padding:"0.6rem 0.4rem",borderRadius:10,
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,fontWeight:700,
                  textTransform:"uppercase",letterSpacing:"0.05em"}}>the raw number</div>
                <motion.div key={fmtRatio(phys.value)} initial={{scale:1.14}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:18}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",fontWeight:800,color:pal.ink,lineHeight:1.2}}>
                  {fmtRatio(phys.value)}
                </motion.div>
                {/* This line is what the raw number is measured AGAINST, so
                    without it the figure means nothing. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,lineHeight:1.45}}>{phys.suffix}</div>
              </div>
              <div style={{textAlign:"center",padding:"0.6rem 0.4rem",borderRadius:10,
                background:dark?`${sc.col}22`:`${sc.col}12`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:sc.col,fontWeight:700,
                  textTransform:"uppercase",letterSpacing:"0.05em"}}>the log-scale reading</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",fontWeight:800,color:sc.col,lineHeight:1.2}}>
                  {readingVal.toFixed(1)} {sc.readingUnit}
                </div>
                {/* The figure is measured against the same barely-felt tremor
                    the card beside it uses as its baseline, and it says so.
                    "the energy" with no second thing named leaves the figure
                    with no referent at all. */}
                {energyRi!==null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",color:pal.ink2,lineHeight:1.45}}>≈ {fmtRatio(energyRi)}× that tremor's energy</div>}
              </div>
            </div>
            <div style={{marginTop:"0.6rem",textAlign:"center",fontFamily:"'Fraunces',serif",
              fontSize:"1.08rem",color:pal.ink2,minHeight:"1.4em"}}>
              {nearest&&nearest.d<maxVal*0.08
                ? <>≈ {nearest.icon} {nearest.name}</>
                : "Keep going. Familiar things are sitting in here somewhere."}
            </div>
          </div>
          {sc.explored&&(
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{padding:"0.8rem 0.9rem",
                background:dark?`${sc.col}18`:`${sc.col}0c`,borderTop:`1.5px solid ${sc.col}44`,
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.75}}>
              💡 {sc.conclusion}
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>

    {/* What the scale dial changes, what to watch, and what it proves. */}
    <PlayNote dark={dark} col={sc.col}
      change="The physical quantity: sound intensity, acidity or ground movement."
      watch="Both cards at once, the raw number and the reading beside it."
      proves="A short, even sweep of the reading drags the raw number through orders of magnitude. The scale is not compressing the truth, it is counting the zeros."/>

    {/* ── The product rule from slide two in a different hat ───────────────────
        The question below is answered fastest by subtracting two readings and
        reading the result as a ratio, so that connection is taught here,
        before it is needed, rather than only after the question in the
        closing card. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sage}`,
      boxShadow:dark?`0 8px 30px ${pal.sage}22`:`0 6px 22px ${pal.sage}18`}}>
      <div style={{padding:"0.85rem 1.1rem",background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
          How to read any log scale
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          A gap between two readings is a ratio between two realities.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.85rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?`${pal.sage}14`:`${pal.sage}09`,border:`1.5px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.65rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            log A − log B = log(<span style={{color:pal.sageT}}>A/B</span>)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,marginTop:"0.3rem"}}>
            the quotient rule with a day job
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,
          marginBottom:"0.8rem"}}>
          So you never need the two readings separately. Subtract them and you have the log of the
          ratio directly, which means <b style={{color:pal.sageT}}>a difference of 2 always means a
          factor of 100</b>, on every base-10 scale there is, regardless of where on the scale you
          started.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.warm,g:"+1 step",r:"×10"},
            {col:pal.sage,g:"+2 steps",r:"×100"},
            {col:pal.sand,g:"+3 steps",r:"×1000"},
          ].map(({col,g,r})=>(
            <div key={g} style={{borderRadius:12,padding:"0.7rem 0.9rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                color:pal.ink2,marginBottom:"0.15rem"}}>{g}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,color:col}}>{r}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7,
          paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>
          This is why a log scale is worth the confusion it causes. Equal distances along it mean
          equal multiplying factors, so a whisper and a jet engine can share one axis and the
          whisper is still visible.
        </div>
      </div>
    </div>

    {!anyExplored
      ? <div style={{padding:"0.8rem 1rem",borderRadius:10,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,textAlign:"center"}}>
          Run one dial end to end and this unlocks.
        </div>
      /* The prompt separates the formula, the two amplitudes and the question
         instead of carrying all three in one run-on line at one weight. */
      : <MCQ dark={dark}
          topic="Difference as a ratio"
          accent={"#805010"}
          flavour="trap"
          // Pi's tip does not tell the reader to hand back the gap rather
          // than the ratio, which would separate the correct option from its
          // decoy before the options have been read.
          bridge="A gap between two readings is a ratio between two realities, as that dial just showed."
          coachTip="Both amplitudes arrive as multiples of the same A₀, which is the one cancellation this formula was built to hand you for free."
          q={<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
              color:"#805010",lineHeight:1.25,marginBottom:"0.5rem"}}>M = log₁₀(A / A₀)</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
              {["quake A: 500 × A₀","quake B: 50,000 × A₀"].map(t=>(
                <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
                  color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                  border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{t}</span>
              ))}
            </div>
            <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
              What is the <b style={{color:"#805010"}}>difference in magnitude</b> between them?
            </div>
          </>}
          options={["2","100","3","50,000/500"]}
          correct={0}
          explanation={<>
            <ExFormula dark={dark} accent={"#805010"} formula="log₁₀(50,000 / 500) = log₁₀(100) = 2"
              caption={<>Subtracting the two magnitudes is the same as taking the log of their ratio, so you never needed either magnitude on its own.</>}/>
            <ExNote dark={dark} accent={pal.warm} label="Why 100 is on the list">
              <strong>100</strong> is the ratio itself, left un-logged. That is precisely the confusion a log scale exists to prevent: 100 times the shaking is 2 points of magnitude.
            </ExNote>
          </>}
          takeaway={<>On any log scale, subtract the readings and you get the log of the ratio for free. That is the quotient rule doing real work, and it is why scientists quote differences rather than values.</>}
          hint="Some of these options are sizes of shaking. The rest are positions on the magnitude scale. Sort them into those two piles, then check which pile the question asked for."
          onAnswer={v=>{if(v){setAns(true)}}}
        />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>Differences on a log scale are ratios in reality.</b> +20 dB
        means ×100 in intensity, and a magnitude gap of 2 means 100 times the shaking. Every log
        scale ever built is the same trade you made on slide two, sold to the public as a unit.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="log A − log B = log(A/B) · +1 step = ×base · equal distance means equal factor"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Log_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  const[type,setType]=useState("growth")
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // ── The growth/decay toggle asks before it answers ──────────────────────────
  // A toggle that redraws the same two curves with k's sign flipped, under a
  // note that has already announced the verdict, reveals nothing that was
  // hidden: the picture confirms a sentence instead of settling a question.
  // The reader is dealt both settings, same A₀, same |k|, same straight line
  // through the start at the same starting rate, and has to say WHICH of the
  // two ends up further from that line at t = 10 and by HOW MUCH, before
  // either curve is drawn. The intuition worth getting wrong is symmetry: +k
  // and −k look like mirror images and are not, because the curve going down
  // is pinned between the line and zero while the curve going up has nothing
  // above it. The toggle unlocks on commit and becomes the instrument that
  // settles it.
  const[pickWhich,setPickWhich]=useState(null)   // growth, decay or same
  const[pickGap,setPickGap]=useState(null)       // index into GAP_OPTS
  const[committed,setCommitted]=useState(false)

  const K=0.15, T=10
  const k = type==="growth"?K:-K
  const col=type==="growth"?pal.sage:"#c83030"

  // The two numbers the whole call is about, at t = 10:
  //   growth  e^(+1.5) = 4.4817 against a line at 1 + 1.5 = 2.50  → gap 1.982
  //   decay   e^(−1.5) = 0.2231 against a line at 1 − 1.5 = −0.50 → gap 0.723
  const expEndV=Math.exp(k*T)
  const linEndV=1+k*T
  const gapNow=expEndV-linEndV
  const GAP_OPTS=[
    {v:"0.7", note:"about three quarters of the starting amount"},
    {v:"2",   note:"about twice the starting amount"},
    {v:"4.5", note:"about four and a half times the starting amount"},
  ]
  const GAP_RIGHT=1
  const callOk = pickWhich==="growth" && pickGap===GAP_RIGHT

  // The frame. Scaling everything by yTop and clamping the decay straight
  // line at +0.01 draws a lie: the line 1 − 0.15t is worth −0.5 at t = 10 and
  // that negative value IS the point being made, so the decay frame runs from
  // −0.7 to 1.15 and the line is allowed to cross the axis. Growth runs 0 to
  // 4.75, which clears e^1.5 = 4.4817 by a quarter of a unit.
  const W=300, H=170
  const PL=34, PR=14, PT=12, PB=18
  const yHi=type==="growth"?4.75:1.15
  const yLo=type==="growth"?0:-0.7
  const gx=t=>PL+t/T*(W-PL-PR)
  const gy=v=>PT+(yHi-v)/(yHi-yLo)*(H-PT-PB)

  const expPts=Array.from({length:64},(_,i)=>{
    const t=i/63*T
    return{x:gx(t),y:gy(Math.exp(k*t))}
  })
  const linPts=[{x:gx(0),y:gy(1)},{x:gx(T),y:gy(linEndV)}]
  const toPath=pts=>pts.map((p,i)=>`${i===0?"M":"L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
  const doublingTime=(Math.log(2)/Math.abs(k)).toFixed(1)

  const commit=()=>{
    if(committed||pickWhich===null||pickGap===null)return
    setCommitted(true)
    playSound(callOk?"discover":"wrong")
  }

  // Real-world examples
  const examples={
    growth:[
      {icon:"🦠",label:"Bacteria",desc:"Double every 20 min. After 10h: 2³⁰ = 1 billion."},
      {icon:"💰",label:"Compound interest",desc:"7% per year. Doubles every 10 years (Rule of 72)."},
      {icon:"🌡️",label:"CO₂ in atmosphere",desc:"Growing exponentially since the industrial revolution."},
    ],
    decay:[
      {icon:"☢️",label:"Carbon-14",desc:"Half-life 5,730 years. Used to date ancient artefacts."},
      {icon:"💊",label:"Medicine in body",desc:"Concentration halves every few hours, which is why you dose regularly."},
      {icon:"🔊",label:"Sound with distance",desc:"Intensity falls as 1/r², which is exponential in log distance."},
    ],
  }

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Exponential Models</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        Whenever growth is proportional to current size,
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.64rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        e appears. Always.
      </div>
      {/* No bullets here saying that bacteria, money and radioactive atoms
          each change in proportion to their current size: the three example
          cards further down this same slide say it with numbers attached, and
          the opening line above already carries the premise. This slide gains
          a commitment gate below and must not get longer for it. */}
    </motion.div>

    {/* Formula breakdown */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 18px rgba(0,0,0,0.1)"}}>
      <div style={{background:pal.warm,padding:"1rem 1.3rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
          color:"rgba(255,255,255,0.85)",fontWeight:700,letterSpacing:"0.1em",
          textTransform:"uppercase",marginBottom:"0.3rem"}}>one formula for all of it</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
          color:"#fff",fontWeight:800,letterSpacing:"-0.01em",lineHeight:1.2}}>
          A(t) = A₀ · e<sup style={{fontSize:"1.3rem"}}>kt</sup>
        </div>
      </div>
      {/* These four cells say what every symbol in the model MEANS, so they
          belong at the prose floor. Four hard columns give each one about
          70px on a phone, where "rate (+ growth, − decay)" breaks a word a
          line; auto-fit drops them to two rows there, which is what pays for
          the size. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(132px,1fr))",
        background:dark?"rgba(200,80,20,0.07)":"rgba(200,80,20,0.04)",
        border:`2px solid ${pal.warm}`,borderTop:"none"}}>
        {[["A(t)","amount at time t","#e06020"],
          ["A₀","starting amount",pal.warm],
          ["k","rate (+ growth, − decay)",pal.sage],
          ["t","time",pal.sand]].map(([sym,desc,col])=>(
          <div key={sym} style={{padding:"0.65rem 0.5rem",
            borderLeft:"1px solid rgba(200,80,20,0.15)",textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
              color:col,fontWeight:700,marginBottom:"0.22rem"}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:pal.ink2,lineHeight:1.45}}>{desc}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* ── The call, then the toggle ─────────────────────────────────────────
        The reader is handed the setting rather than choosing it: same
        starting amount, same size of rate, same straight line drawn through
        the start at that same starting rate, ten time units. Two decisions,
        both made before a curve exists: which of the two settings ends up
        further from that line, and how far. Only then does the picture draw,
        with the gap bracketed and measured, and only then does the toggle
        become live, so flipping it is the verdict on the prediction rather
        than a redraw of a stated fact. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.28}}
      style={{borderRadius:18,marginBottom:"0.9rem",padding:"1.05rem 1.05rem 1.15rem",
        background:pal.card,border:`2px solid ${committed?pal.bdr:pal.warm}`,
        boxShadow:dark?"0 6px 26px rgba(0,0,0,0.3)":"0 6px 26px rgba(0,0,0,0.07)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.55rem"}}>
        Call it before the curve does
      </div>

      {/* the deal: dealt, not chosen */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(128px,1fr))",
        gap:"0.55rem",marginBottom:"0.85rem"}}>
        {[{lab:"going up",big:"k = +0.15",c:pal.sage,ct:pal.sageT},
          {lab:"coming down",big:"k = −0.15",c:"#c83030",ct:"#c83030"},
          {lab:"both, for ten units",big:"A₀ = 1",c:pal.sand,ct:pal.sandT}].map(({lab,big,c,ct})=>(
          <div key={lab} style={{borderRadius:13,padding:"0.6rem 0.55rem",textAlign:"center",
            border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
              marginBottom:"0.25rem"}}>{lab}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:ct,lineHeight:1.15}}>{big}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        Beside each curve runs the straight line that leaves the same point at the same
        starting rate: <strong style={{color:pal.ink2}}>1 + kt</strong>, the honest linear
        stand-in for the model. At t = 10 the curve and its line have parted company by some
        amount, and they have parted by a different amount in the two directions.
      </div>

      {/* decision 1: which */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.26rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>
        Which one has pulled further from its own straight line?
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
        gap:"0.5rem",marginBottom:"0.95rem"}}>
        {[{v:"growth",t:"📈 The one going up"},
          {v:"decay",t:"📉 The one coming down"},
          {v:"same",t:"= Neither. Same |k|, so the two gaps match."}].map(({v,t})=>{
          const on=pickWhich===v
          const right=committed&&v==="growth"
          const wrong=committed&&on&&v!=="growth"
          const c=right?pal.sage:wrong?"#A32D2D":on?pal.warm:pal.bdr
          return <motion.button key={v}
            whileHover={committed?{}:{y:-2}} whileTap={committed?{}:{scale:0.97}}
            onClick={()=>{if(!committed){setPickWhich(v);playSound("tick")}}}
            style={{padding:"0.75rem 0.85rem",borderRadius:13,textAlign:"left",
              border:`2.5px solid ${c}`,cursor:committed?"default":"pointer",
              background:on||right?(dark?`${c}22`:`${c}12`):pal.card,
              fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
              color:pal.ink,lineHeight:1.35}}>
            {t}
          </motion.button>
        })}
      </div>

      {/* decision 2: how much */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.26rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>
        And that bigger gap, measured in starting amounts?
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(132px,1fr))",
        gap:"0.5rem"}}>
        {GAP_OPTS.map(({v,note},i)=>{
          const on=pickGap===i
          const right=committed&&i===GAP_RIGHT
          const wrong=committed&&on&&i!==GAP_RIGHT
          const c=right?pal.sage:wrong?"#A32D2D":on?pal.warm:pal.bdr
          return <motion.button key={v}
            whileHover={committed?{}:{y:-2}} whileTap={committed?{}:{scale:0.97}}
            onClick={()=>{if(!committed){setPickGap(i);playSound("tick")}}}
            style={{padding:"0.7rem 0.6rem",borderRadius:13,textAlign:"center",
              border:`2.5px solid ${c}`,cursor:committed?"default":"pointer",
              background:on||right?(dark?`${c}22`:`${c}12`):pal.card,
              fontFamily:"inherit"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
              color:right?pal.sageT:wrong?"#A32D2D":on?pal.warmT:pal.ink,lineHeight:1.15}}>
              {v} × A₀
            </div>
            {/* This line is what "2 × A₀" MEANS, which is the whole of what
                makes the three options separable. */}
            <div style={{fontSize:"1.06rem",color:pal.ink2,lineHeight:1.35,
              marginTop:"0.2rem"}}>{note}</div>
          </motion.button>
        })}
      </div>

      {!committed&&(
        <motion.button
          whileHover={pickWhich!==null&&pickGap!==null?{y:-2,scale:1.01}:{}}
          whileTap={pickWhich!==null&&pickGap!==null?{scale:0.98}:{}}
          onClick={commit} disabled={pickWhich===null||pickGap===null}
          style={{width:"100%",marginTop:"1rem",padding:"0.95rem",borderRadius:14,border:"none",
            cursor:pickWhich!==null&&pickGap!==null?"pointer":"default",
            opacity:pickWhich!==null&&pickGap!==null?1:0.45,
            background:pickWhich!==null&&pickGap!==null?pal.ink:pal.bdr,
            color:pickWhich!==null&&pickGap!==null?(dark?pal.bg2:"#fff"):pal.ink2,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800}}>
          {pickWhich!==null&&pickGap!==null?"Commit to it":"Answer both, then commit"}
        </motion.button>
      )}
    </motion.div>

    {/* Toggle + graph */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?`0 4px 24px ${col}30`:`0 4px 18px ${col}18`}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr"}}>
        {[{k:"growth",label:"📈 Growth"},
          {k:"decay",label:"📉 Decay"}].map(({k:kt,label})=>(
          <button key={kt} onClick={()=>{if(committed&&type!==kt){setType(kt);playSound("tick")}}}
            disabled={!committed}
            style={{padding:"0.75rem",border:"none",
              cursor:committed?"pointer":"not-allowed",
              opacity:committed?1:0.5,
              background:type===kt
                ?dark?`${col}30`:`${col}15`
                :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              borderBottom:`3px solid ${type===kt?col:pal.bdr}`,
              fontFamily:"'Fraunces',serif",fontSize:"1rem",fontWeight:type===kt?700:400,
              color:type===kt?col:pal.ink2,transition:"all 0.2s"}}>
            {committed?label:`🔒 ${label}`}
          </button>
        ))}
      </div>

      {/* The two curve names are an HTML legend, not SVG <text> positioned by
          clamped ternaries at the right edge: it reads at full size on a
          phone, it names the dashed line properly instead of calling it
          "linear", and it frees the right edge of the frame for the gap
          bracket. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem 1.1rem",
        padding:"0.6rem 1rem",alignItems:"center",
        background:dark?"rgba(0,0,0,0.15)":"rgba(250,247,242,0.8)",
        borderBottom:`1px solid ${pal.bdr}`}}>
        {[{c:col,dash:false,t:<>A₀ · e<sup>kt</sup>, the model</>},
          {c:dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.35)",dash:true,
           t:<>1 + kt, the straight line through the same start</>}].map(({c,dash,t},i)=>(
          <span key={i} style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'Fraunces',serif",fontSize:"1rem",color:pal.ink2,lineHeight:1.4}}>
            <svg width={26} height={8} style={{flexShrink:0}} aria-hidden="true">
              <line x1={1} y1={4} x2={25} y2={4} stroke={c} strokeWidth={dash?2:3}
                strokeDasharray={dash?"5,3":"none"} strokeLinecap="round"/>
            </svg>
            {t}
          </span>
        ))}
      </div>

      {/* SVG geometry: x = PL + t/10·(W−PL−PR) so t=0 is at 34 and t=10 at
          286; y = PT + (yHi−v)/(yHi−yLo)·(H−PT−PB). The growth frame spans
          0 to 4.75 at 29.47 px/unit with the origin at y = 152; the decay
          frame spans −0.7 to 1.15 at 75.68 px/unit with the origin at
          y = 99.0, which is what lets the decay straight line cross the axis
          and be seen reaching −0.5 instead of being clamped at zero. Every
          plotted point is inside the frame by construction: the highest is
          e^1.5 = 4.4817 (y = 19.9) and the lowest is 1 − 1.5 = −0.5
          (y = 136.9), against a drawing band of y from 12 to 152. Nothing is
          filtered, so no curve can silently vanish. */}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",background:dark?"rgba(0,0,0,0.15)":"rgba(250,247,242,0.8)"}}>
        {/* the straight line is part of the deal, so it is drawn from the
            start. It goes UNDER the axes rather than over them: in the decay
            frame the line crosses the row of t numbers at t = 7.9, which is
            x ≈ 233, right where the "8" is printed, and the numeral has to
            win that overlap. Nothing else on this plot touches an axis
            label. */}
        <path d={toPath(linPts)} fill="none"
          stroke={dark?"rgba(255,255,255,0.28)":"rgba(0,0,0,0.22)"}
          strokeWidth={2} strokeDasharray="5,3"/>

        <Axes ox={gx(0)} oy={gy(0)} W={W} H={H}
          sx={(W-PL-PR)/T} sy={(H-PT-PB)/(yHi-yLo)}
          // Axis numbers sit at 12px minimum, and this frame is the one the
          // whole prediction is read off.
          dark={dark} xLabel="t" yLabel="A/A₀" fontSize={12}/>

        <line x1={gx(T)} y1={PT} x2={gx(T)} y2={H-PB}
          stroke={pal.ink2} strokeWidth={1} strokeDasharray="2,4" opacity={0.5}/>
        <circle cx={gx(T)} cy={gy(linEndV)} r={3.5}
          fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.35)"}/>

        {committed?(
          <g>
            <motion.path d={toPath(expPts)} fill="none"
              stroke={col} strokeWidth={3} strokeLinecap="round"
              initial={{pathLength:0}} animate={{pathLength:1}}
              transition={{duration:0.85,ease:"easeOut"}}/>
            <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.8}}>
              <circle cx={gx(T)} cy={gy(expEndV)} r={4.5}
                fill={col} stroke={dark?"#1a1510":"#fff"} strokeWidth={2}/>
              {/* the gap, bracketed at t = 10 and nowhere near the right
                  edge: the caps run x from 281 to 291 in a 300-wide frame */}
              <line x1={gx(T)} y1={gy(expEndV)} x2={gx(T)} y2={gy(linEndV)}
                stroke={col} strokeWidth={2.5}/>
              {[gy(expEndV),gy(linEndV)].map((yy,i)=>(
                <line key={i} x1={gx(T)-5} y1={yy} x2={gx(T)+5} y2={yy}
                  stroke={col} strokeWidth={2.5} strokeLinecap="round"/>
              ))}
            </motion.g>
          </g>
        ):(
          <text x={gx(T)-10} y={PT+18} textAnchor="end" fontSize={17}
            fontFamily="'DM Mono',monospace" fontWeight={800} fill={pal.ink2} opacity={0.6}>?</text>
        )}
      </svg>

      {committed&&(
        <motion.div key={type} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{padding:"0.75rem 1.1rem",
            background:dark?`${col}18`:`${col}0a`,
            borderTop:`2px solid ${col}44`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.7,textAlign:"center"}}>
          <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.55rem",
            marginBottom:"0.35rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",color:pal.ink2}}>
              gap at t = 10
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",fontWeight:800,
              color:col}}>{gapNow.toFixed(2)} × A₀</span>
          </div>
          <div>
            {type==="growth"
              ?<>Doubles every <strong style={{color:col,fontSize:"1.25rem"}}>{doublingTime}</strong> time units.
                <span style={{color:pal.ink2,fontSize:"1.05rem"}}> Rule of 72: ≈ 72/rate.</span></>
              :<>Halves every <strong style={{color:col,fontSize:"1.25rem"}}>{doublingTime}</strong> time units.
                <span style={{color:pal.ink2,fontSize:"1.05rem"}}> Carbon-14: half-life = 5,730 years.</span></>}
          </div>
        </motion.div>
      )}
    </motion.div>

    {/* the verdict on what was called, and the chain that explains it */}
    {committed&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,marginBottom:"0.9rem",padding:"1.05rem 1.1rem",
          border:`2px solid ${callOk?pal.sage:"#A32D2D"}`,
          background:callOk?(dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.07)")
                           :(dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.07)")}}>
        <Coach mood={callOk?"correct":"wrong"} size={46} showBubble autoSpeak dark={dark}
          message={callOk
            ? "Growth, by about two whole starting amounts. You had that before the curve was drawn."
            : "Not that. Flip the toggle now and read the two brackets against each other."}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
          letterSpacing:"0.13em",textTransform:"uppercase",color:pal.ink2,
          margin:"0.85rem 0 0.3rem"}}>The point</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
          The same rate read upwards and downwards is not a mirror. Up pulls away by
          1.98 × A₀; down manages 0.72.
        </div>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>e<sup>kt</sup> bends upward whichever sign k carries, so both curves leave the
            straight line on the <strong>same side</strong> of it, ahead of it going up,
            and short of the fall coming down.</>,
          <>Going up there is nothing above the curve to hold it back. By t = 10 it has
            multiplied A₀ by <strong>e<sup>1.5</sup> = 4.48</strong> while the line has only added its
            way to 2.50, so the gap is <strong>1.98 × A₀</strong> and still opening.</>,
          <>Coming down the curve is pinned between the line and zero, because a quantity
            cannot fall past nothing: it is still worth <strong>0.22 × A₀</strong>. The line
            is under no such obligation and reaches <strong>−0.5</strong>, which is less than
            none at all, so the gap is only <strong>0.72 × A₀</strong>.</>,
          <>So the straight line does not merely lose accuracy on the way down. It predicts
            an impossibility, and it gets there at t = 6.7, which is why a decay model needs
            the exponential even more badly than a growth model does.</>,
        ]}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
          lineHeight:1.7,marginTop:"0.7rem",paddingTop:"0.7rem",
          borderTop:`1px solid ${pal.bdr}`}}>
          The toggle is live now. Flip it and read the two brackets off the same frame.
        </div>
      </motion.div>
    )}

    {/* Real examples */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {examples[type].map(({icon,label,desc})=>(
        <motion.div key={label}
          initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
          style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
            padding:"0.65rem 0.9rem",borderRadius:10,
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            border:`1px solid ${pal.bdr}`}}>
          <span style={{fontSize:"1.3rem",flexShrink:0}}>{icon}</span>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:col,fontWeight:700,marginBottom:"0.12rem"}}>{label}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.6}}>{fixExp(desc)}</div>
          </div>
        </motion.div>
      ))}
    </div>

    {/* No note here printing the verdict before the toggle is touched.
        Telling the reader where to look, and that the gap between the two
        lines keeps widening, is the whole of the question the gate above
        asks, so it cannot also be stated here. */}

    {/* ── The module's last cash-in on its own master fact ───────────────────
        A(t)=A₀eᵏᵗ raises the obvious question of how anybody finds k from
        real data. Taking logs of both sides is the answer, and it is the same
        multiplication-into-addition trade from slide two doing a job nobody
        could do without it. The algebra is one line: A = A₀eᵏᵗ gives
        ln A = ln A₀ + kt, a straight line in t with slope k and intercept
        ln A₀. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sage}`,
      boxShadow:dark?`0 8px 30px ${pal.sage}22`:`0 6px 22px ${pal.sage}18`}}>
      <div style={{padding:"0.85rem 1.1rem",background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
          How anyone finds k in the first place
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Take the log of the whole model, and the curve becomes a straight line.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {c:pal.warm,h:"the model",e:"A = A₀ · eᵏᵗ",b:<>A curve. Nobody can read a growth rate off a curve by eye, and fitting one is real work.</>},
            {c:pal.sage,h:"take ln of both sides",e:"ln A = ln A₀ + k·t",b:<>A <b style={{color:pal.sageT}}>straight line</b> in t: slope k, intercept ln A₀. Both are now readable with a ruler.</>},
          ].map(({c,h,e,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.8rem 0.95rem",
              border:`2px solid ${c}`,background:dark?`${c}12`:`${c}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:c,marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:800,
                color:c,marginBottom:"0.35rem",lineHeight:1.3}}>{e}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,
          marginBottom:"0.6rem"}}>
          The product rule split the product into a sum, and that is the entire manoeuvre: the
          multiplying part of the model, <b style={{color:pal.warmT}}>eᵏᵗ</b>, becomes the adding
          part of a line, <b style={{color:pal.sageT}}>k·t</b>.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7,
          paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>
          It is also why half of the charts in science are drawn on a log axis. Plot the data that
          way, and if it comes out straight the process really is exponential, and the slope hands
          you the rate. Carbon-14 dating, epidemic curves and Moore's law were all read off
          straight lines that were not straight until somebody took a logarithm.
        </div>
      </div>
    </div>

    {/* The prompt sets the given and the question at different weights
        rather than running them together on one line. */}
    <MCQ dark={dark}
      topic="Counting doublings"
      accent={pal.sage}
      flavour="last"
      // The pointer alone, with no inventory of the slide in front of it:
      // only the pointer does any work.
      bridge="This one works through A₀·eᵏᵗ, or on your fingers, and the two had better agree."
      coachTip="Short enough to do in your head, which is what makes it dangerous. A slightly off instinct for doubling gives a very plausible number."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["doubles every 3 hours","9 hours have passed"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.35rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          How many times <b style={{color:pal.sageT}}>larger</b> is the colony now?
        </div>
      </>}
      options={["8×","6×","9×","3×"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Three doubling periods fit into nine hours, so the colony doubles <strong>3</strong> times: <strong>2³ = 8</strong>.</>,
          <>In the model this is A(t) = A₀·e^(kt) with <strong>k = ln(2)/3</strong>, and it agrees exactly.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="The wrong answer worth naming">
          <strong>6×</strong> multiplies 2 by 3 instead of doubling three times. Repeated doubling is a power. Never a product.
        </ExNote>
      </>}
      takeaway={<>Doublings add while sizes multiply, which is exactly the swap a logarithm performs. Counting periods is not a shortcut around the exponential model, it is the model read on the log side.</>}
      hint="Count how many whole doubling periods fit inside the nine hours. Then apply that many doublings one after another, rather than hunting for a single multiplication."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>3 doublings, so 2³ = 8×.</b> Exponential growth is deceptively
        fast, e is the language it speaks, and the logarithm is the only thing that makes it
        readable: it is what turns doubling into counting, a curve into a line, and a ratio into a
        difference. One trade, every slide.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="A(t)=A₀·eᵏᵗ · ln A = ln A₀ + kt straightens it · slope is the rate"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2}} whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warm},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.1rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}55`,letterSpacing:"0.01em"}}>
        Go to Practice →
      </motion.button>
    </motion.div>}
  </>
}






// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that runs is PracticeSession; a second
// question bank, scoring and set of coach lines in this file would drift away
// from it with nobody able to see the drift.


function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.sand,content:({next,dark})=><Log_S0 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Log_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Log_S2 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Log_S3 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Log_S4 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Log_S5 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Log_S6 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Log_S7 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark,onGoToPractice})=><Log_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function LogarithmsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Without it, Module skips its own
  // Learn/Practice intro for such a visit and this component then opens its
  // OWN landing page offering the same two choices again, and being sent
  // somewhere and then asked where to go is not a deep link.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0)
  // Giving the visible slide's whole subtree a `key={slide}` inside
  // AnimatePresence makes React unmount it completely on leaving and build a
  // brand new one, with fresh useState everywhere, on coming back, so every
  // answered question and every drag resets. `visited` tracks every slide
  // index reached in this Learn session, and the render below keeps each
  // visited slide mounted forever afterward, merely hidden via CSS `display`
  // when it is not the current one, so its internal state (answered
  // questions, revealed steps, drag positions) sits there untouched. A slide
  // never reached stays unmounted, so nothing narrates or plays a sound ahead
  // of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  const slides=buildSlides(darkMode)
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
  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      setTimeout(()=>{
        window.scrollTo({top:0,behavior:"smooth"})
        document.documentElement.scrollTo({top:0,behavior:"smooth"})
        document.body.scrollTo({top:0,behavior:"smooth"})
      },80)
    }else{
      setView("landing")
    }
  }
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}><div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}><span style={{color:pal.warmT}}>log</span><span style={{color:pal.sandT}}>ᵦ</span><span style={{color:pal.ink}}>(</span><span style={{color:pal.sageT}}>x</span><span style={{color:pal.ink}}>)</span></div><svg width="150" height="80" viewBox="0 0 150 80" style={{flexShrink:0,opacity:0.6}}><motion.path d="M 12 76 Q 40 76 65 42 T 142 8" fill="none" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1.2,ease:"easeInOut",delay:0.25}}/></svg></div><h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:700,color:pal.ink,marginBottom:"0.6rem",lineHeight:1.2}}>The mathematics of scale.</h1><p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.9,marginBottom:"1.6rem",maxWidth:560}}>From Napier's invention of logarithms to decibels and the Richter scale, logs are how anybody makes sense of quantities that span many orders of magnitude. They turn multiplication into addition, and explosive growth into a straight line.</p><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>{[{icon:"🔊",label:"Decibels (sound)"},{icon:"🌍",label:"Richter scale (earthquakes)"},{icon:"🧪",label:"pH scale (chemistry)"},{icon:"💾",label:"Binary search & compression"}].map((app,i)=><motion.div key={app.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}} style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center"}}><div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div><div style={{fontSize:"0.95rem",color:pal.ink2,lineHeight:1.35}}>{app.label}</div></motion.div>)}</div>{/* the one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={10} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>A logarithm answers exactly one question: <b style={{color:pal.ink}}>what exponent gets me there?</b> Every rule in this chapter is that question asked about a product, a power or a quotient.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>{[{key:"learn",icon:"📖",label:"Learn",accent:pal.warm,desc:"Log laws, e, graphs, equations, change of base, applications, growth and decay."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Fourteen questions, three lives, no timer. Points climb faster while a streak is alive."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div></motion.div>
  
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.72rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div><div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>{slides.map((s,i)=>{
    if(!visited.has(i) && i!==slide) return null
    return <div key={i} style={{display:i===slide?"block":"none"}}>
      <motion.div
        initial={{opacity:0,y:24,scale:0.98}}
        animate={{opacity:1,y:0,scale:1}}
        transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
        style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:18,padding:"2.2rem 2.4rem",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
        <SlideScope id={"m10s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
      </motion.div>
    </div>
  })}</div></div>
}
