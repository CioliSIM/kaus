import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
// `useId` supplies the SVG gradient and filter ids further down, which must
// be unique per mount because every visited slide stays mounted at once.
import { piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide, FixedLayer } from "../CoachCompanion"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})
// Browsers cap how many live AudioContexts a page may hold, six in Chrome,
// and past the cap the constructor throws straight into the empty catch
// below, so sound stops for the rest of the session with nothing in the
// console. One lazily-created context, resumed if the autoplay policy
// suspended it, never reaches that cap.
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
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// The two navigation handlers in the exported component schedule a
// window.scrollTo 80ms after a slide change. A handle that is not kept lets
// the timer fire into whatever replaced the module when the reader leaves
// inside that window. `later` is setTimeout with the handle kept and cleared
// on unmount, the same contract as useTimers in SystemsModule.jsx.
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
// Custom drag-based gauge, used instead of a native <input type="range">
// everywhere in this module. Drag anywhere on the track, or click, to set a
// single continuous value; it snaps to `step`. An instruction belongs on the
// control itself, so `pulse` breathes a halo around the knob until the first
// touch, which lets a slide drop its separate "drag this" sentence and keep
// the affordance.
function DragGauge({value,onChange,min=0,max=100,step=1,dark,accent,disabled,trackBg,trackBorder,pulse}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const[touched,setTouched]=useState(false)
  const acc=accent||(dark?"#d4703a":"#c8602a")
  const bg=trackBg||(dark?"#1c1812":"#f2ede4")
  const bdr=trackBorder||(dark?"#3a342c":"#ddd5c8")
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
    const raw=min+t*(max-min)
    const snapped=Math.round(raw/step)*step
    return Math.min(max,Math.max(min,Math.round(snapped*100)/100))
  }
  function down(e){if(disabled)return;e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);setTouched(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging&&!disabled)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=(value-min)/(max-min)*100
  return<div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up}
    style={{position:"relative",height:38,borderRadius:12,touchAction:"none",background:bg,border:`1.5px solid ${bdr}`,cursor:disabled?"default":"pointer",opacity:disabled?0.6:1}}>
    <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,borderRadius:"12px 0 0 12px",background:`${acc}30`}}/>
    {pulse&&!touched&&!disabled&&<motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
      style={{position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",transform:"translate(-50%,-50%)",pointerEvents:"none"}}>
      <motion.div animate={{scale:[1,2,1],opacity:[0.7,0,0.7]}}
        transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}
        style={{width:"100%",height:"100%",borderRadius:"50%",border:`2.5px solid ${acc}`}}/>
    </motion.div>}
    <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
      style={{position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",background:acc,border:"2.5px solid #fff",boxShadow:"0 3px 10px rgba(0,0,0,0.32)",transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
  </div>
}

// The standing replacement for a sentence telling the reader which thing to
// touch: two or three words, a moving arrow, one pill.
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

// Every slide here is about one object. Hero puts that object where the eye
// lands first, at 2.2rem, with the live part in its own colour.
function Hero({dark,children,sub,subCol}){
  const pal=P(dark)
  return<div style={{textAlign:"center",marginBottom:"1rem"}}>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
      color:pal.ink,lineHeight:1.24,letterSpacing:"-0.02em"}}>{children}</div>
    {sub&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
      color:subCol||pal.ink2,marginTop:"0.32rem"}}>{sub}</div>}
  </div>
}
function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.warm,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.warm}44`}}>{label||"Got it →"}</motion.button>}
// Anti-repeat picker for Coach Pi's inline reaction lines. Pass a ref created
// with useRef(-1) local to one call site, so the same line never lands twice
// in a row at that spot. Same helper as QuadraticModule.jsx.
function randomVariant(arr,ref){if(!arr||arr.length===0)return"";if(arr.length===1)return arr[0];let idx=Math.floor(Math.random()*arr.length);if(idx===ref.current)idx=(idx+1)%arr.length;ref.current=idx;return arr[idx]}
// One sentence each, nothing the reader does not need.
const CORRECT_LINES=["Yes. You read the arrows instead of hunting for a formula, which is the whole trick in space.","That's it. The picture got there before the algebra did.","Right, and once you can see it the number stops being a surprise.","Three coordinates, one idea, no extra machinery.","Yes, and this is the exact step I refused to believe for about a week.","That's the geometry talking. The numbers only agreed with it.","Yes. Space stops being frightening the moment you start pointing at things.","You tracked where things are, not what the formula wanted.","Right. You never needed a perfect drawing, only a correct one."]
const G3D_WRONG_LINES=["No. Ask what each arrow is actually doing before you combine them.","Not this one. Go back to the picture, it disagrees with you.","That is the one everybody reaches for first. I did too. Look again.","A sign or a component slipped, which is nearly every miss in this chapter.","Nothing lost. Retrace the arrows and come back.","Something swapped between the axes. On a flat screen they all look alike.","Not it. Follow one vector at a time and see where it takes you."]
// A challenge declares what KIND of moment it is: a quick check, a trap, a
// prediction, the last one on this idea. Consecutive questions then do not
// look identical. The companion to this table is `bridge`, a line written for
// one specific question, carrying over from what the slide has just taught.
// There is no generic pool behind it: a challenge either has something worth
// saying at that moment or Pi stays quiet.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// The banner every question in this module opens with: an icon, the words for
// this flavour, the per-question topic as a filled pill, and a rule under it
// whose weight also comes from the flavour, so two questions in a row are
// told apart before a word has been read. It marks the moment the slide stops
// explaining and starts asking. `flavour` defaults to "work", so a call site
// that passes none still gets a valid shape.
function ChallengeBanner({col,topic,dark,flavour="work"}){
  const pal=P(dark)
  const c=col||pal.sand
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return <>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:c}}>{FLAV.label}</span>
      </div>
      {topic&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#14110d":"#fff",
        background:c,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${c}, ${c}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${c}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the test ABOVE the question, because the
// hand-over is about what the reader has just read rather than about a
// question not yet reached. At size 58 the portrait stays small enough to
// carry that line without taking the top of the arena before the reader has
// seen what the arena is about.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
    <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
  </div>
}

// `.mcq-explain strong` restyles every <strong> already authored into the
// explanation strings: monospace, and a coloured rule underneath in the
// value's own inline colour rather than a block behind it. A block around a
// number cuts the sentence into pieces and says only that the number is a
// number, while the words either side that give it its meaning are visually
// demoted; an underline leaves the value inside its sentence. A literal
// <style> element is the established pattern here, as in Coach.jsx. The body
// is 1.3rem, because this block is earned by answering and should not be the
// smallest type on the screen, and the header reads "How it follows" because
// Takeaway states the point itself above it.
function ExplainPanel({dark,children}){
  const pal=P(dark)
  return <div className="mcq-explain" style={{marginTop:"0.95rem"}}>
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// `takeaway` is the one generalisable sentence worth carrying past this
// question, on its own tinted strip so it is never just the last clause of a
// paragraph. It leads, at heading size, and on a wrong answer as well as a
// right one: whoever has just missed the question is the reader who most
// needs the point said outright before the working shows where it comes from.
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

// Every interactive element states, in one short line each, what it lets the
// reader change, what to watch while they change it, and what it proves. A
// playground that cannot answer the third one is a toy. Three chips, the
// third carrying the weight.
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


// The one eyebrow every slide uses, instead of repeating the same inline div:
// a small coloured tick before the words, which reads as "new section" before
// anything has been read, and larger, more widely tracked type.
function SlideEyebrow({dark,color,children}){
  const pal=P(dark)
  const col=color||pal.warm
  return <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
      color:col,textTransform:"uppercase",letterSpacing:"0.14em"}}>{children}</div>
  </div>
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic and does not speak on mount. It waits for the reader's first
// interaction (pointerdown or scroll), speaks once, then gets out of the way,
// and it never gates the content below it. Same shape as QuadraticModule.jsx.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves the reader's answers. This intro arms a listener on `window`,
  // which does not care which slide is on screen, and clicking Next is itself
  // a pointerdown: without a guard the slide being left opens ITS intro while
  // hidden, and its Coach speaks with priority, interrupting whatever else
  // is talking. A slide hidden with display:none has no offsetParent; one
  // merely scrolled past still has one. That is the distinction this guard
  // needs.
  const onScreen=()=>{const el=anchorRef.current;return !!el&&el.offsetParent!==null}
  useEffect(()=>{
    let fired=false
    function trigger(){
      if(fired||!onScreen())return   // a different slide: stay armed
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
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it has been picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ─────────────────────────────────────────────
// `explanation` as one paragraph gives every explanation in the project the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead: a call site picks the one
// or two that fit ITS idea, which is what keeps each explanation looking like
// itself rather than like a template.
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

// An accent rail with a dot on each step, not numbered boxes: the order of
// the lines already carries the sequence, and the final line, where the
// answer lands, is the one that carries the weight.
function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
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
          {/* The hint payload carries the weight here, not the button: the
              text is set at 1.23rem, it arrives one sentence at a time, and
              anything an author marked with strong gets the monospace and
              coloured underline the explanation panel already uses, so a
              formula inside a hint reads as a formula. None of that requires
              a call site to change. */}
          {/* Pi hands the hint over himself, which turns a two-sentence hint
              into visible moves instead of one grey lump. He is silent here
              on purpose: the text beside him IS the delivery, and a second
              voice reading it over the challenge coach would be two Pis at
              once. */}
          <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
            border:`1.5px solid ${col}`,borderTop:"none"}}>
            <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
            {/* No digits on the beats. A 0.72rem numeral inside a 22px filled
                disc is too small to read comfortably and too heavy to ignore,
                and it carries no information either, because two or three
                sentences read top to bottom already ARE in order.

                What stands in its place is a thread: a hairline rail with a
                dot on each beat, the same sequence expressed by position
                instead of by notation. The last dot wears a soft ring, so the
                payoff line is marked as the landing point without a word.
                Each marker sits in a cell exactly one line-height tall and
                centres inside it, so it lands on the first line at any type
                size rather than being nudged there by a hand-tuned margin
                that drifts whenever the type size changes. */}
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
// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether the reader walked straight through it or
// fought it for twenty minutes.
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour="work",bridge,accent,coachTip,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  // Pi's reaction, computed once per pick and reused as both the visible
  // header text and the embedded Coach's `message`.
  const[reaction,setReaction]=useState("")
  // A slide mounting several questions at once passes down ONE shared ref
  // pair, so two sibling questions never independently land on the same
  // reaction line. A single-question slide passes nothing and keeps its own
  // private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`, the rule that applies, the trap,
  // what to look at first, and it is rendered under the ask further down.
  // Nothing about the question is withheld from the reader while it speaks.
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  {/* The challenge is a self-contained arena rather than more page: its own
      bordered, tinted panel with a soft glow in the slide's colour, the
      question in a card of its own, and the options in a responsive grid
      with a hue per letter instead of a scrolling column of full-width
      buttons. */}
  return <div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, ABOVE the banner: it is about what the
        slide has just finished teaching, not about the question. */}
    <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question lives inside
        that card, in a block of its own, not as a second portrait below. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is destructured
          above and rendered here; without this every read written into the
          banks would be written and never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="g3d-mcq"/>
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
          onClick={()=>{if(ok)return;setSel(i);if(i===newCorrect){playSound("correct");setReaction(randomVariant(CORRECT_LINES,correctMsgRef));onAnswer(true)}else{playSound("wrong");setReaction(randomVariant(G3D_WRONG_LINES,wrongMsgRef));onAnswer(false)}}}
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
      <div style={{marginBottom:"0.7rem"}}><Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That's it.":"Not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/></div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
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
function NumQInner({onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic="Put it to work",flavour="work",bridge,accent,coachTip,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  const[reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`, the rule that applies, the trap,
  // what to look at first, and it is rendered under the ask further down.
  // Nothing about the question is withheld from the reader while it speaks.
  async function check(){if(!val.trim())return;try{const ok2=checkNumeric(val,answer);setRes(ok2);setReaction(ok2?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(G3D_WRONG_LINES,wrongMsgRef));onAnswer?.(ok2)}catch{setRes(false);setReaction(randomVariant(G3D_WRONG_LINES,wrongMsgRef))}}
  {/* The challenge is a self-contained arena rather than more page: its own
      bordered, tinted panel with a soft glow in the slide's colour, the
      question in a card of its own, and one typed answer with a Check button
      under it. */}
  return <div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, ABOVE the banner. */}
    <CoachBridge dark={dark} bridge={bridge} answered={res!==null}/>
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question lives inside
        that card, in a block of its own. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is destructured
          above and rendered here; without this every read written into the
          banks would be written and never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="g3d-numq"/>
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
      <input value={val} onChange={e=>{setVal(e.target.value);setRes(null)}}
        onKeyDown={e=>e.key==="Enter"&&check()} autoFocus placeholder="Type your answer..."
        style={{flex:1,padding:"0.75rem 1.1rem",borderRadius:12,
          border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
          background:pal.card,color:pal.ink,fontSize:"1.1rem",fontFamily:"'DM Mono',monospace",outline:"none"}}/>
      <motion.button whileHover={{scale:1.04,boxShadow:`0 6px 18px ${col}33`}} whileTap={{scale:0.97}}
        onClick={check}
        style={{background:col,border:"none",borderRadius:12,padding:"0.75rem 1.5rem",color:"#fff",
          fontSize:"1rem",fontWeight:700,cursor:"pointer"}}>Check</motion.button>
    </div>
    <AnimatePresence>{res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
        boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}><Coach mood={res?"correct":"wrong"} message={reaction||(res?"That's it.":"Not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/></div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
    </motion.div>}</AnimatePresence>
  </div>
}

const sectionLabel=(col,text)=>(
  <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.65rem"}}>
    <div style={{width:3,height:18,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,color:col,textTransform:"uppercase",letterSpacing:"0.12em"}}>{text}</div>
  </div>
)

// Tap-to-reveal fact strip: the same content, earned one tap at a time
// rather than set down in front of the reader all at once.
function FactAccordion({dark,pal,label,labelCol,items}){
  const[open,setOpen]=useState(null)
  return<div style={{marginBottom:"0.9rem"}}>
    {sectionLabel(labelCol||pal.sage,label)}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      {items.map((it,i)=>{
        const isOpen=open===i
        return<motion.div key={it.sym} layout onClick={()=>setOpen(isOpen?null:i)}
          whileHover={{scale:isOpen?1:1.008}} whileTap={{scale:0.99}}
          style={{borderRadius:12,overflow:"hidden",cursor:"pointer",
            border:`1.5px solid ${it.col}${isOpen?"70":"2c"}`,
            background:dark?`${it.col}0c`:`${it.col}07`,
            transition:"border-color 0.2s"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.6rem",padding:"0.72rem 1rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:it.col,fontWeight:700,lineHeight:1.4}}>{it.sym}</div>
            <motion.span animate={{rotate:isOpen?180:0}} transition={{duration:0.2}}
              style={{color:it.col,opacity:0.55,fontSize:"0.9rem",flexShrink:0}}>▾</motion.span>
          </div>
          <AnimatePresence initial={false}>
            {isOpen&&<motion.div initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}} transition={{duration:0.22}}>
              <div style={{padding:"0 1rem 0.85rem",fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink,lineHeight:1.7}}>{it.desc}</div>
            </motion.div>}
          </AnimatePresence>
        </motion.div>
      })}
    </div>
    {open===null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",color:pal.ink2,fontStyle:"italic",marginTop:"0.45rem"}}>Tap one open.</div>}
  </div>
}


// -- S0: module-level intro, concept only, no UI-mechanic instructions yet.
// It fills the gap between the coach-free landing page and G3D_S1's
// playground, so the chapter does not open on a control to drag.
function G3D_S0({next,dark}){
  const pal=P(dark)
  // This module is about space itself, so the intro is told as a pop-up book:
  // a flat paper net lies on the table, then folds itself into a cube. The
  // core concept, x,y,z as one triple naming one point, rides on the cover
  // face; the three real-world examples ride on the three faces that fold up
  // around it; "what you'll build" is a row of tabbed bookmarks sticking out
  // of the closed book rather than a third row of cards.
  const[folded,setFolded]=useState(false)
  const[tabsOut,setTabsOut]=useState(false)
  useEffect(()=>{
    const t1=setTimeout(()=>setFolded(true),550)
    const t2=setTimeout(()=>setTabsOut(true),1750)
    return()=>{clearTimeout(t1);clearTimeout(t2)}
  },[])

  const S=78, half=S/2
  const FACES=[
    {key:"top",   flat:{x:0,y:-S}, fold:`rotateX(90deg) translateZ(${half}px)`, delay:0.05,
     bg:dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)", bdr:pal.sage,
     icon:"🎮", label:"Video games"},
    {key:"left",  flat:{x:-S,y:0}, fold:`rotateY(-90deg) translateZ(${half}px)`, delay:0.15,
     bg:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.09)", bdr:"#7050d0",
     icon:"🛰️", label:"GPS & satellites"},
    {key:"right", flat:{x:S,y:0},  fold:`rotateY(90deg) translateZ(${half}px)`,  delay:0.25,
     bg:dark?"rgba(200,96,42,0.22)":"rgba(200,96,42,0.1)", bdr:pal.warm,
     icon:"🦾", label:"Robot arms"},
    {key:"front", flat:{x:0,y:0},  fold:`translateZ(${half}px)`, delay:0,
     bg:dark?"linear-gradient(135deg,#241c14,#1a1510)":"linear-gradient(135deg,#fffdf8,#f5ecd8)",
     bdr:pal.sand, icon:null, label:null},
  ]
  const TABS=[
    {icon:"📏",text:"Measure distance & find midpoints in 3D",col:pal.warm},
    {icon:"🧭",text:"Add, dot, and cross two vectors",col:pal.sage},
    {icon:"🎯",text:"Aim lines and planes, then find distances",col:"#7050d0"},
  ]

  return<>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Keep an eye on that flat paper. It does not stay flat."}]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Before we touch anything</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.45rem"}}>
        Everything in space is three numbers in a row. Everything.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.4rem"}}>
        That flat page underneath? Give it a second.
      </div>
    </motion.div>

    {/* ── The pop-up: a flat net folding itself into a cube ────────────────── */}
    <div style={{display:"flex",justifyContent:"center",margin:"0.4rem 0 0.5rem",
      perspective:900}}>
      <motion.div initial={{rotateX:62,rotateY:0}} animate={{rotateX:folded?-14:62,rotateY:folded?-30:0}}
        transition={{duration:1.3,ease:[0.34,1.1,0.4,1]}}
        style={{position:"relative",width:S*3,height:S*3,transformStyle:"preserve-3d"}}>
        {FACES.map(f=>(
          <div key={f.key} style={{position:"absolute",left:"50%",top:"50%",
            width:S,height:S,marginLeft:-half,marginTop:-half,
            borderRadius:8,border:`1.5px solid ${f.bdr}`,background:f.bg,
            display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
            boxShadow:dark?"0 3px 16px rgba(0,0,0,0.45)":"0 3px 14px rgba(0,0,0,0.14)",
            transformStyle:"preserve-3d",
            transform:folded
              ?f.fold
              :`translate(${f.flat.x}px, ${f.flat.y}px)`,
            transition:`transform 1.05s cubic-bezier(0.34,1.1,0.4,1) ${f.delay}s`}}>
            {f.key==="front"
              ?<>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,letterSpacing:"0.02em"}}>
                  <span style={{color:pal.warmT}}>x</span>{","}<span style={{color:pal.sageT}}>y</span>{","}<span style={{color:"#7050d0"}}>z</span>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",color:pal.ink2,marginTop:"0.15rem",letterSpacing:"0.03em",textAlign:"center",padding:"0 4px"}}>
                  one point
                </div>
              </>
              :<>
                <div style={{fontSize:"1.5rem"}}>{f.icon}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,color:pal.ink,textAlign:"center",padding:"0 4px",marginTop:"0.15rem",lineHeight:1.2}}>{f.label}</div>
              </>}
          </div>
        ))}
      </motion.div>
    </div>

    <AnimatePresence>
      {folded&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.9}}
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"1rem",padding:"0 0.5rem"}}>
        <strong style={{color:pal.warmT}}>x</strong>: left/right &nbsp;·&nbsp;
        <strong style={{color:pal.sageT}}>y</strong>: front/back &nbsp;·&nbsp;
        <strong style={{color:"#7050d0"}}>z</strong>: up/down.
        <br/>Three numbers pin down one exact point, anywhere in the room.
      </motion.div>}
    </AnimatePresence>

    {/* ── What you'll build: bookmark tabs on the closed book, not a card row ─── */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {TABS.map((t,i)=>(
        <motion.div key={i} initial={{opacity:0,x:-24}} animate={tabsOut?{opacity:1,x:0}:{}}
          transition={{delay:i*0.12,type:"spring",stiffness:280,damping:22}}
          style={{display:"flex",alignItems:"center",gap:"0.7rem",
            padding:"0.6rem 0.9rem",
            borderRadius:"0 10px 10px 0",
            borderLeft:`5px solid ${t.col}`,
            background:dark?`${t.col}14`:`${t.col}09`}}>
          <span style={{fontSize:"1.3rem",flexShrink:0}}>{t.icon}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,lineHeight:1.45}}>{t.text}</span>
        </motion.div>
      ))}
    </div>

    <div style={{textAlign:"center",fontSize:"1.08rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.4rem"}}>
      Nothing gets explained at you here. Every idea starts with you dragging something.
    </div>

    <Next dark={dark} onClick={next} label="Show me →"/>
  </>
}

// -- S1: 3D Coordinates
function G3D_S1({next,dark}){
  const pal=P(dark)
  const[bx,setBx]=useState(4),[by,setBy]=useState(3),[bz,setBz]=useState(3)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const ax=1,ay=1,az=0
  const dx=bx-ax,dy2=by-ay,dz=bz-az
  const dist=Math.sqrt(dx*dx+dy2*dy2+dz*dz)
  // The three squares under the root print from the same exact values d is
  // computed from. Rounding them to whole numbers puts a rounded sum next to
  // an unrounded answer: at B.x=3.5 the square really is 6.25, not 6. A
  // square of a 0.5 step is exact to two decimals, so trimming the trailing
  // zeros is the whole fix and the card can never disagree with the number
  // beside it.
  const sq=v=>Number((v*v).toFixed(2)).toString()
  const mid=[(ax+bx)/2,(ay+by)/2,(az+bz)/2]
  const W=300,H=280
  const iso=(x,y,z)=>[W/2+(x-y)*22,200-(x+y)*10-z*16]
  const O=iso(0,0,0),AxE=iso(4.5,0,0),AyE=iso(0,4.5,0),AzE=iso(0,0,4.5)
  const PA=iso(ax,ay,az),PB=iso(bx,by,bz),PM=iso(mid[0],mid[1],mid[2])
  const floorB=iso(bx,by,0),corner=iso(bx,ay,0)
  // With B at the far right (B.x=5, B.y=1) the Δy and Δz labels reach x=254
  // inside a 300-wide viewBox and are sliced off at the edge, exactly when
  // the reader is watching what those two legs do. Each label flips to the
  // inner side of its own leg as soon as that leg reaches the right-hand
  // third of the picture.
  const dyFlip=(corner[0]+floorB[0])/2>218
  const dzFlip=PB[0]>226
  const gridLines=[]
  for(let i=-2;i<=4;i++){gridLines.push([iso(i,-2,0),iso(i,4,0)]);gridLines.push([iso(-2,i,0),iso(4,i,0)])}

  // This slide's diagram is built entirely from plain <line> and <circle>, so
  // it carries no Arrow helper of its own; S2, S4, S5 and S6 each keep one
  // and use it.

  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Analytic Geometry · 3D</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Your phone knows exactly where you are in space. Three numbers is all that takes.
        </div>
        {/* Two beats, not one paragraph carrying the hook, the definition,
            the 2D recap, the 3D derivation and a line narrating the graph.
            The formula is the hero below and the three coloured legs label
            themselves in the picture. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          GPS satellites, air traffic control, surgical robots, game engines. All of it
          comes down to one idea: a point in space is{" "}
          <strong style={{color:pal.warmT}}>(x, y, z)</strong>. Three numbers and you are done.
          <br/><br/>
          You already know √(Δx²+Δy²) from flat land. In 3D you do Pythagoras twice:
          once across the floor, then up to the height. That is the entire upgrade.
        </div>
      </div>
      {/* The distance formula is the object of this slide, so it leads at
          hero size with each squared term already wearing the colour of the
          leg that draws it in the graph, and the live d in purple beside
          it. */}
      <Hero dark={dark}
        sub={<>d = {dist.toFixed(2)}</>} subCol={"#7050d0"}>
        d = √( <span style={{color:pal.warmT}}>Δx²</span> + <span style={{color:pal.sageT}}>Δy²</span> + <span style={{color:"#7050d0"}}>Δz²</span> )
      </Hero>

      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",border:`1.5px solid ${pal.warm}30`}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr"}}>
          {[{col:pal.warm,sym:"→",label:"x",desc:"left/right"},{col:pal.sage,sym:"↙",label:"y",desc:"front/back"},{col:"#7050d0",sym:"↑",label:"z",desc:"up/down"}].map(({col,sym,label,desc},i)=>(
            <div key={label} style={{padding:"0.65rem 0.5rem",textAlign:"center",background:dark?`${col}09`:`${col}06`,borderRight:i<2?`1px solid ${col}22`:"none"}}>
              <div style={{fontSize:"1.3rem",marginBottom:"0.1rem",lineHeight:1}}>{sym}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:col,fontWeight:700,marginBottom:"0.1rem"}}>{label}</div>
              {/* "left/right", "front/back" and "up/down" are the entire
                  meaning of the three letters above them, not a caption on a
                  decorative glyph, so they are set at body size. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,lineHeight:1.35}}>{desc}</div>
            </div>
          ))}
        </div>
        {/* The squared form of the slide's own hero formula, the version the
            three legs in the picture actually add up to, at 1.18rem rather
            than shrunk under the 2.2rem hero. */}
        <div style={{padding:"0.55rem 1rem",textAlign:"center",background:dark?"rgba(0,0,0,0.14)":"rgba(0,0,0,0.03)",borderTop:`1px solid ${pal.warm}18`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800}}>
            <span style={{color:pal.warmT}}>Δx²</span><span style={{color:pal.ink2,opacity:.4}}> + </span>
            <span style={{color:pal.sageT}}>Δy²</span><span style={{color:pal.ink2,opacity:.4}}> + </span>
            <span style={{color:"#7050d0"}}>Δz²</span><span style={{color:pal.ink2,opacity:.4}}> = d²</span>
          </span>
        </div>
      </div>
    </motion.div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.warm}55`,boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 6px 24px ${pal.warm}12`}}>
      <div style={{background:dark?"linear-gradient(135deg,#1c0a04,#341408)":"linear-gradient(135deg,#7a2800,#c04020)",padding:"0.7rem 1.1rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:"rgba(255,255,255,0.6)"}}>A=(1,1,0) fixed</div>
        <motion.div key={dist.toFixed(2)} initial={{scale:1.2}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>d = {dist.toFixed(2)}</motion.div>
      </div>
      <div style={{background:dark?"#0e0c08":"#faf8f4"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {gridLines.map(([[x1,y1],[x2,y2]],i)=><line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(128,128,128,0.07)" strokeWidth={1}/>)}
          {[[O,AxE,pal.warm,6,4,"x"],[O,AyE,pal.sage,-16,4,"y"],[O,AzE,"#7050d0",5,-5,"z"]].map(([p1,p2,col,dx,dy,l],i)=><g key={i}><line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={col} strokeWidth={1.8} opacity={0.35}/><text x={p2[0]+dx} y={p2[1]+dy} fontSize={12} fontFamily="DM Mono" fill={col} fontWeight={700} opacity={0.6}>{l}</text></g>)}
          <circle cx={O[0]} cy={O[1]} r={5} fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.28)"}/>
          {/* Δx leg, orange */}
          <line x1={PA[0]} y1={PA[1]} x2={corner[0]} y2={corner[1]} stroke={pal.warm} strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
          <text x={(PA[0]+corner[0])/2-4} y={(PA[1]+corner[1])/2+20} fontSize={15} fontFamily="DM Mono" fill={pal.warm} fontWeight={700} textAnchor="middle">Δx={dx.toFixed(1)}</text>
          {/* Δy leg, sage */}
          <line x1={corner[0]} y1={corner[1]} x2={floorB[0]} y2={floorB[1]} stroke={pal.sage} strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
          <text x={(corner[0]+floorB[0])/2+(dyFlip?-18:18)} y={(corner[1]+floorB[1])/2+5} fontSize={15} fontFamily="DM Mono" fill={pal.sage} fontWeight={700} textAnchor={dyFlip?"end":"start"}>Δy={dy2.toFixed(1)}</text>
          {/* Δz leg, purple */}
          {dz>0.01&&<><line x1={floorB[0]} y1={floorB[1]} x2={PB[0]} y2={PB[1]} stroke="#7050d0" strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
          <text x={PB[0]+(dzFlip?-16:16)} y={(floorB[1]+PB[1])/2+5} fontSize={15} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor={dzFlip?"end":"start"}>Δz={dz.toFixed(1)}</text></>}
          {/* Floor ghost lines */}
          <line x1={PA[0]} y1={PA[1]} x2={floorB[0]} y2={floorB[1]} stroke={dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"} strokeWidth={1.5} strokeDasharray="5,3"/>
          <line x1={floorB[0]} y1={floorB[1]} x2={PB[0]} y2={PB[1]} stroke="#7050d0" strokeWidth={1} strokeDasharray="3,3" opacity={0.25}/>
          {/* Distance line */}
          <line x1={PA[0]} y1={PA[1]} x2={PB[0]} y2={PB[1]} stroke={dark?"rgba(255,255,255,0.6)":"rgba(0,0,0,0.45)"} strokeWidth={2} strokeDasharray="8,4"/>
          <text x={(PA[0]+PB[0])/2-14} y={(PA[1]+PB[1])/2-8} fontSize={15} fontFamily="DM Mono" fontWeight={700} fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.4)"}>d</text>
          {/* Midpoint */}
          <circle cx={PM[0]} cy={PM[1]} r={5} fill={dark?"rgba(255,255,255,0.35)":"rgba(0,0,0,0.25)"} stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={1.5}/>
          {/* Point A */}
          <circle cx={PA[0]} cy={PA[1]} r={11} fill={pal.warm} opacity={0.12}/>
          <circle cx={PA[0]} cy={PA[1]} r={7} fill={pal.warm} stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={2.5}/>
          <text x={PA[0]-18} y={PA[1]+5} fontSize={13} fontFamily="DM Mono" fill={pal.warm} fontWeight={700} textAnchor="end">A</text>
          {/* Point B */}
          <circle cx={PB[0]} cy={PB[1]} r={11} fill="#7050d0" opacity={0.12}/>
          <circle cx={PB[0]} cy={PB[1]} r={7} fill="#7050d0" stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={2.5}/>
          <text x={PB[0]+14} y={PB[1]+5} fontSize={13} fontFamily="DM Mono" fill="#7050d0" fontWeight={700}>B</text>
        </svg>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",borderTop:`1px solid ${pal.warm}22`}}>
        <div style={{padding:"0.5rem 0.9rem",background:dark?"rgba(112,80,208,0.08)":"rgba(112,80,208,0.05)"}}>
          {/* "average of A and B" is the definition of the midpoint, the one
              piece of mathematics in this pair of cards. Both labels go up
              together so the pair stays balanced. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:"#7050d0",fontWeight:700,marginBottom:"0.1rem"}}>distance</div>
          <motion.div key={dist.toFixed(2)} initial={{scale:1.12}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:"#7050d0",fontWeight:700}}>
            √({sq(dx)}+{sq(dy2)}+{sq(dz)}) = {dist.toFixed(2)}
          </motion.div>
        </div>
        <div style={{padding:"0.5rem 0.9rem",background:dark?`${pal.sage}12`:`${pal.sage}08`,borderLeft:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.sageT,fontWeight:700,marginBottom:"0.1rem",lineHeight:1.3}}>midpoint M · average of A and B</div>
          <motion.div key={mid.join()} initial={{scale:1.12}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:pal.sageT,fontWeight:700}}>
            ({mid[0].toFixed(1)}, {mid[1].toFixed(1)}, {mid[2].toFixed(1)})
          </motion.div>
        </div>
      </div>
      <div style={{padding:"0.65rem 1rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",borderTop:`1px solid ${pal.warm}18`}}>
        {[{label:"B.x",val:bx,set:setBx,col:pal.warm},{label:"B.y",val:by,set:setBy,col:pal.sage},{label:"B.z",val:bz,set:setBz,col:"#7050d0"}].map(({label,val,set,col})=>(
          <div key={label} style={{display:"flex",gap:"0.55rem",alignItems:"center",marginBottom:"0.35rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:col,fontWeight:700,minWidth:38}}>{label}</span>
            <div style={{flex:1}}><DragGauge value={val} onChange={set} min={1} max={5} step={0.5} dark={dark} accent={col} pulse={label==="B.x"}/></div>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:"#fff",background:col,minWidth:42,textAlign:"center",padding:"0.15rem 0",borderRadius:6}}>{val}</span>
          </div>
        ))}
        <div style={{marginTop:"0.5rem"}}>
          <DoPill dark={dark} col={pal.warm}>Move B</DoPill>
        </div>
        {/* Three gauges need a line saying what moving them settles. */}
        <PlayNote dark={dark} col={pal.warm}
          change="Where B sits, one coordinate at a time."
          watch="The three coloured legs, and d in the corner."
          proves="Each coordinate contributes on its own. Change one and only its own leg moves, yet all three feed the single number d."/>
      </div>
    </div>

    {/* ── The intro says the flat formula is applied twice and the picture
        draws three legs, but the middle step, the diagonal across the floor,
        is only a faint dashed ghost with no name. Without it the formula
        looks like a rule with three terms for no reason. Spelled out, the
        third term stops being an extra and becomes the same theorem applied a
        second time, which is also why the pattern keeps going in four
        dimensions and beyond. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.warm}`,
      boxShadow:dark?`0 8px 30px ${pal.warm}22`:`0 6px 22px ${pal.warm}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>
          Why there are three terms and not some other number
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          There is a hidden step in the middle, and it is Pythagoras again.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.sage,h:"first, across the floor",eq:"f² = Δx² + Δy²",
             b:<>The dashed ghost line in the picture. Ignore height for a moment and you have an ordinary 2D problem.</>},
            {col:"#7050d0",h:"then, straight up",eq:"d² = f² + Δz²",
             b:<>That floor diagonal and the vertical rise meet at a right angle, so Pythagoras applies a second time.</>},
          ].map(({col,h,eq,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.75rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.22rem",fontWeight:800,
                color:col,marginBottom:"0.3rem"}}>{eq}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.75rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,border:`1.5px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,marginBottom:"0.25rem"}}>
            substitute the first into the second
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            d² = <span style={{color:pal.warmT}}>Δx²</span> + <span style={{color:pal.sageT}}>Δy²</span> + <span style={{color:"#7050d0"}}>Δz²</span>
          </div>
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          So the third term is not a rule bolted on for 3D. It is the same theorem, used twice.
          And the pattern never stops: a fourth coordinate just adds a fourth square, which is
          exactly how distance is measured in the thousand-dimensional spaces a language model
          lives in. Nobody said that to me at school and I am still annoyed about it.
        </div>
      </div>
    </div>

    {/* The two points lead as their own line, the asked-for quantity is
        named, and Pi points at the one observation that makes it
        arithmetic-free. */}
    {/* Flavour "work": the slide has just built the formula out of two
        applications of the right-triangle theorem, and this is the first time
        the reader runs it. The bridge carries over that exact argument rather
        than teasing a question the reader has not seen. */}
    {/* The bridge stops short of saying that the third square here is worth
        nothing at all, which is precisely the observation the hint below asks
        the reader to make for themselves. It hands over the argument and
        stops there. */}
    <NumQ dark={dark}
      topic="Distance between two points"
      flavour="work"
      bridge="You built that third square yourself, out of Pythagoras used twice. Everything these two points need is already in there."
      accent={pal.warm}
      coachTip="The formula only ever eats differences, never the coordinates themselves, and squaring throws the sign away. Only the size of a gap counts."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.25,marginBottom:"0.5rem"}}>A = (1, 2, 2)&nbsp;&nbsp;&nbsp;B = (4, 6, 2)</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          How far apart are they? There is a way to do this without touching a calculator.
        </div>
      </>}
      answer="5"
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"Δx = 3", does:"Three across", note:"the first leg on the floor" },
          { term:"Δy = 4", does:"Four along", note:"the second leg on the floor" },
          { term:"Δz = 0", does:"Contributes nothing", note:"both points sit at the same height", color:pal.sageT },
        ]}/>
        <ExFormula dark={dark} accent={pal.warm} formula="√(9 + 16 + 0) = √25 = 5"
          caption={<>The vertical term is present, it simply has nothing to add, so what is left is a plain 3-4-5 triangle lying flat on the floor.</>}/>
      </>}
      takeaway={<>A zero in one coordinate does not make the formula a special case, it makes that dimension invisible. This is why the same formula serves 2D, 3D and higher without ever being rewritten.</>}
      hint={<>Look at the third coordinate of each point before you touch anything else. They match. Ask what that does to the shape of the problem.</>}
      onAnswer={v=>{if(v){setAns(true);}}}/>
    {/* This box explains the midpoint, which otherwise sits in the playground
        readout and in the level badge below with no sentence anywhere
        covering it. It deliberately does not restate that one extra dimension
        adds one extra squared term: the panel above the question closes on
        that and the takeaway says it again in other words. */}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>The midpoint M, in the playground above, needed no formula at
        all.</b> M is halfway along the segment, so it is halfway along in every direction
        separately: average the two x values, average the two y values, average the two z values.
        Every coordinate result in this topic works like that, one axis at a time, and the distance
        formula is the one exception that has to mix them.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="d=√(Δx²+Δy²+Δz²) · Pythagoras twice · midpoint=average · GPS · robotics"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S2: Vectors
function G3D_S2({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[show3D,setShow3D]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const ax=3,ay=0,bx=1,by=3,sx=ax+bx,sy=ay+by
  const dot=ax*bx+ay*by,magA=3,magB=Math.sqrt(10)
  const angle=Math.round(Math.acos(dot/(magA*magB))*180/Math.PI)
  const projX=(dot/(magA*magA))*ax,projY=(dot/(magA*magA))*ay

  const ox=80,oy=170,sc=36
  const px=v=>ox+v*sc,py=v=>oy-v*sc

  function Arrow({x1,y1,x2,y2,col,w,op}){
    const dx=x2-x1,dy=y2-y1,l=Math.sqrt(dx*dx+dy*dy)||1,ux=dx/l,uy=dy/l,s=11
    const lx=x2-ux*s*.65,ly=y2-uy*s*.65
    return<><line x1={x1} y1={y1} x2={lx} y2={ly} stroke={col} strokeWidth={w||3.5} strokeLinecap="round" opacity={op||1}/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`} fill={col} opacity={op||1}/></>
  }

  const W2=300,H2=220
  const isoS=(x,y,z)=>[W2/2+(x-y)*22,190-(x+y)*10-z*18]
  const PO=isoS(0,0,0),PA3=isoS(3,0,0),PB3=isoS(1,3,2),PS3=isoS(4,3,2)

  const stepColors=[pal.warm,pal.sage,pal.sage,"#7050d0"]
  const stepLabels=["1 · Vector a","2 · Vector b","3 · Tip-to-tail","4 · Dot product"]

  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Vectors</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          A vector is not a point. It's a move.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          {/* The example is b, the green arrow in the picture below, so the
              sentence and the arrow are the same object. A vector that
              appears nowhere else on the slide sends the reader hunting
              through two arrows that are nearly it. */}
          <strong style={{color:pal.sageT}}>(1, 3)</strong> doesn't tell you <em>where</em> you
          are, it tells you <em>how</em> to get somewhere: one right, three up, from anywhere at
          all. A vector is a relationship, not a position, which is why that same pair is the
          green arrow below no matter where on the grid you start drawing it.
        </div>
      </div>
    </motion.div>

    {/* The two operations are cards, each in the colour of the arrow that
        draws it in the graph, and the instruction is a pill, instead of one
        paragraph carrying the definition, the point about relationships, both
        operations and a line of stage directions for the tabs below. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.8rem"}}>
      {/* Three questions in this module, here, on the dot-product slide and
          in the closing challenge, require computing a·b from components.
          Both operations state how they are actually computed, permanently on
          screen, before any question asks for it, rather than only inside a
          collapsed accordion and one phase of the player. */}
      {[
        {col:pal.sage,tag:"a + b",eq:"(a₁+b₁, a₂+b₂, a₃+b₃)",
         text:<>chains two moves into one. <b style={{color:pal.sageT}}>Add component by component</b>, and the answer is another vector.</>},
        {col:"#7050d0",tag:"a · b",eq:"a₁b₁ + a₂b₂ + a₃b₃",
         text:<>measures how much two moves agree. <b style={{color:"#7050d0"}}>Multiply matching components and add them up</b>, and the answer is a single number, not a vector.</>},
      ].map(({col,tag,eq,text})=>(
        <div key={tag} style={{padding:"0.65rem 0.95rem",borderRadius:12,
          background:dark?`${col}12`:`${col}08`,border:`1.5px solid ${col}55`}}>
          <div style={{display:"flex",gap:"0.9rem",alignItems:"baseline",flexWrap:"wrap",
            marginBottom:"0.3rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              fontWeight:800,color:col,flexShrink:0}}>{tag}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              fontWeight:700,color:col,opacity:0.92}}>= {eq}</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.66}}>{text}</div>
        </div>
      ))}
    </div>

    <div style={{marginBottom:"0.7rem"}}>
      <DoPill dark={dark} col={stepColors[phase]} icon="→">Build it in four</DoPill>
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${stepColors[phase]}55`,boxShadow:dark?`0 8px 32px ${stepColors[phase]}22`:`0 6px 24px ${stepColors[phase]}12`,transition:"border-color 0.3s,box-shadow 0.3s"}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr"}}>
        {stepLabels.map((lbl,n)=>(
          <motion.button key={n} whileHover={phase===n?{}:{backgroundColor:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.09)"}} whileTap={{scale:0.96}} onClick={()=>{setPhase(n);setShow3D(false)}}
            style={{padding:"0.52rem 0.2rem",border:"none",cursor:"pointer",fontSize:"0.84rem",fontFamily:"'DM Mono',monospace",fontWeight:700,lineHeight:1.3,textAlign:"center",background:phase===n?stepColors[n]:(dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.05)"),color:phase===n?"#fff":(dark?"rgba(255,255,255,0.38)":"rgba(0,0,0,0.32)"),borderRight:n<3?"1px solid rgba(128,128,128,0.12)":"none",transition:"all 0.18s"}}>{lbl}</motion.button>
        ))}
      </div>

      <div style={{background:dark?"#0c100e":"#f2faf5"}}>
        <AnimatePresence mode="wait">
          <motion.div key={show3D?"3d":"2d"} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.22}}>
            {show3D?<svg viewBox={`0 0 ${W2} 200`} width="100%" style={{display:"block"}}>
              {/* 3D iso view */}
              {Array.from({length:7},(_,i)=>i-1).flatMap(i=>[[isoS(i,-1,0),isoS(i,5,0)],[isoS(-1,i,0),isoS(5,i,0)]]).map(([p1,p2],i)=><line key={i} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="rgba(45,90,78,0.05)" strokeWidth={1}/>)}
              {/* These three axis names sit at 13px, the floor for a label
                  that carries meaning, and this is the one view where the
                  third axis is the whole point of looking. */}
              {[[PO,isoS(4.5,0,0),pal.warm,6,4,"x"],[PO,isoS(0,4.5,0),pal.sage,-16,4,"y"],[PO,isoS(0,0,4),"#7050d0",5,-6,"z"]].map(([p1,p2,col,dx,dy,l],i)=><g key={i}><line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={col} strokeWidth={1.8} opacity={0.35}/><text x={p2[0]+dx} y={p2[1]+dy} fontSize={13} fontFamily="DM Mono" fill={col} fontWeight={700} opacity={0.6}>{l}</text></g>)}
              <circle cx={PO[0]} cy={PO[1]} r={5} fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.28)"}/>
              {/* a with Δx Δy legs */}
              <line x1={PO[0]} y1={PO[1]} x2={isoS(3,0,0)[0]} y2={isoS(3,0,0)[1]} stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <line x1={isoS(3,0,0)[0]} y1={isoS(3,0,0)[1]} x2={PA3[0]} y2={PA3[1]} stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <Arrow x1={PO[0]} y1={PO[1]} x2={PA3[0]} y2={PA3[1]} col={pal.warm} w={4}/>
              <text x={PA3[0]+12} y={PA3[1]-6} fontSize={14} fontFamily="DM Mono" fill={pal.warm} fontWeight={700}>a</text>
              {/* b with Δy Δz legs */}
              <line x1={PO[0]} y1={PO[1]} x2={isoS(0,3,0)[0]} y2={isoS(0,3,0)[1]} stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <line x1={isoS(0,3,0)[0]} y1={isoS(0,3,0)[1]} x2={PB3[0]} y2={PB3[1]} stroke="#7050d0" strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <Arrow x1={PO[0]} y1={PO[1]} x2={PB3[0]} y2={PB3[1]} col={pal.sage} w={4}/>
              <text x={PB3[0]-20} y={PB3[1]-8} fontSize={14} fontFamily="DM Mono" fill={pal.sage} fontWeight={700} textAnchor="end">b</text>
              {/* sum */}
              <polygon points={`${PO[0]},${PO[1]} ${PA3[0]},${PA3[1]} ${PS3[0]},${PS3[1]} ${PB3[0]},${PB3[1]}`} fill="#7050d0" opacity={0.07}/>
              <Arrow x1={PO[0]} y1={PO[1]} x2={PS3[0]} y2={PS3[1]} col="#7050d0" w={4.5}/>
              <text x={PS3[0]} y={PS3[1]-14} fontSize={13} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor="middle">a+b</text>
              <rect x={8} y={8} width={62} height={20} rx={5} fill={dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.12)"}/>
              <text x={39} y={22} fontSize={12} fontFamily="DM Mono" fill="#7050d0" textAnchor="middle" fontWeight={700}>3D view</text>
            </svg>:<svg viewBox={`0 0 300 ${H2}`} width="100%" style={{display:"block"}}>
              {[-1,1,2,3,4,5].map(v=>[<line key={`h${v}`} x1={12} y1={py(v)} x2={290} y2={py(v)} stroke="rgba(45,90,78,0.05)" strokeWidth={1}/>,<line key={`v${v}`} x1={px(v)} y1={8} x2={px(v)} y2={H2-8} stroke="rgba(45,90,78,0.05)" strokeWidth={1}/>])}
              <line x1={10} y1={oy} x2={290} y2={oy} stroke="rgba(45,90,78,0.18)" strokeWidth={1.5}/>
              <line x1={ox} y1={8} x2={ox} y2={H2-8} stroke="rgba(45,90,78,0.18)" strokeWidth={1.5}/>
              <text x={285} y={oy-6} fontSize={12} fontFamily="DM Mono" fill="rgba(45,90,78,0.45)" textAnchor="end">x</text>
              <text x={ox+5} y={16} fontSize={12} fontFamily="DM Mono" fill="rgba(45,90,78,0.45)">y</text>
              <circle cx={ox} cy={oy} r={5} fill={dark?"rgba(255,255,255,0.42)":"rgba(0,0,0,0.28)"}/>
              {/* Phase 0+: a */}
              {phase>=0&&<>{phase===0&&<><line x1={ox} y1={oy} x2={px(ax)} y2={oy} stroke={pal.warm} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><line x1={px(ax)} y1={oy} x2={px(ax)} y2={py(ay)} stroke={pal.warm} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><text x={(ox+px(ax))/2} y={oy+20} fontSize={12} fontFamily="DM Mono" fill={pal.warm} fontWeight={700} textAnchor="middle">Δx=3</text><text x={px(ax)+13} y={(oy+py(ay))/2+4} fontSize={12} fontFamily="DM Mono" fill={pal.warm} fontWeight={700}>Δy=0</text><text x={px(ax)+13} y={py(ay)-10} fontSize={13} fontFamily="DM Mono" fill={pal.warm} opacity={0.8}>|a|=3</text></>}
              <Arrow x1={ox} y1={oy} x2={px(ax)} y2={py(ay)} col={pal.warm} w={4}/>
              <text x={(ox+px(ax))/2-14} y={(oy+py(ay))/2-14} fontSize={16} fontFamily="DM Mono" fill={pal.warm} fontWeight={700} textAnchor="end">a</text></>}
              {/* Phase 1+: b */}
              {phase>=1&&<>{phase===1&&<><line x1={ox} y1={oy} x2={px(bx)} y2={oy} stroke={pal.sage} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><line x1={px(bx)} y1={oy} x2={px(bx)} y2={py(by)} stroke={pal.sage} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><text x={(ox+px(bx))/2} y={oy+20} fontSize={12} fontFamily="DM Mono" fill={pal.sage} fontWeight={700} textAnchor="middle">Δx=1</text>
              {(()=>{const dax=px(bx)-ox,day=py(by)-oy,dl=Math.sqrt(dax*dax+day*day)||1,px2=-day/dl,py2=dax/dl;return<text x={(ox+px(bx))/2+px2*26} y={(oy+py(by))/2+py2*26} fontSize={12} fontFamily="DM Mono" fill={pal.sage} fontWeight={700} textAnchor="middle">Δy=3</text>})()}
              <text x={px(bx)+10} y={py(by)-10} fontSize={13} fontFamily="DM Mono" fill={pal.sage} opacity={0.8}>|b|≈3.16</text></>}
              <Arrow x1={ox} y1={oy} x2={px(bx)} y2={py(by)} col={pal.sage} w={4}/>
              <text x={px(bx)+10} y={py(by)+4} fontSize={16} fontFamily="DM Mono" fill={pal.sage} fontWeight={700}>b</text></>}
              {/* Phase 2: tip-to-tail */}
              {phase>=2&&<><circle cx={px(ax)} cy={py(ay)} r={8} fill={pal.warm} stroke={dark?"#0c100e":"#f2faf5"} strokeWidth={2.5}/>
              <rect x={px(ax)-82} y={py(ay)-30} width={74} height={22} rx={5} fill={dark?"rgba(200,96,42,0.22)":"rgba(200,96,42,0.14)"}/>
              <text x={px(ax)-45} y={py(ay)-14} fontSize={12} fontFamily="DM Mono" fill={pal.warm} textAnchor="middle" fontWeight={700}>tip of a</text>
              <Arrow x1={px(ax)} y1={py(ay)} x2={px(sx)} y2={py(sy)} col={pal.sage} w={3.5} op={0.9}/>
              <text x={(px(ax)+px(sx))/2-14} y={(py(ay)+py(sy))/2-14} fontSize={14} fontFamily="DM Mono" fill={pal.sage} fontWeight={700} textAnchor="end">b</text></>}
              {/* Phase 3: sum + angle + projection */}
              {phase>=3&&<><polygon points={`${ox},${oy} ${px(ax)},${py(ay)} ${px(sx)},${py(sy)} ${px(bx)},${py(by)}`} fill="#7050d0" opacity={0.07}/>
              <line x1={px(bx)} y1={py(by)} x2={px(sx)} y2={py(sy)} stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.3}/>
              <line x1={px(ax)} y1={py(ay)} x2={px(sx)} y2={py(sy)} stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.3}/>
              <Arrow x1={ox} y1={oy} x2={px(sx)} y2={py(sy)} col="#7050d0" w={4.5}/>
              <text x={px(sx)} y={py(sy)-18} fontSize={13} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor="middle">a+b=({sx},{sy})</text>
              {(()=>{const a1=Math.atan2(ay,ax),a2=Math.atan2(by,bx),r=40,pts=Array.from({length:22},(_,i)=>{const a=a1+(a2-a1)*i/21;return`${(ox+r*Math.cos(a)).toFixed(1)},${(oy-r*Math.sin(a)).toFixed(1)}`}).join(" "),mid=(a1+a2)/2;return<><polyline points={pts} fill="none" stroke={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.35)"} strokeWidth={1.8}/><text x={ox+(r+14)*Math.cos(mid)} y={oy-(r+14)*Math.sin(mid)+4} fontSize={12} fontFamily="DM Mono" fontWeight={700} fill={dark?"rgba(255,255,255,0.65)":"rgba(0,0,0,0.5)"} textAnchor="middle">{angle}°</text></>})()}
              <line x1={px(bx)} y1={py(by)} x2={px(projX)} y2={py(projY)} stroke={dark?"rgba(255,255,255,0.28)":"rgba(0,0,0,0.18)"} strokeWidth={1.5} strokeDasharray="4,3"/>
              <circle cx={px(projX)} cy={py(projY)} r={4} fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.32)"}/>
              <rect x={8} y={H2-50} width={120} height={42} rx={8} fill={dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.12)"} stroke={pal.sage} strokeWidth={1.5}/>
              <text x={68} y={H2-30} fontSize={14} fontFamily="DM Mono" fill={pal.sage} textAnchor="middle" fontWeight={700}>a · b = {dot}</text>
              <text x={68} y={H2-13} fontSize={13} fontFamily="DM Mono" fill={pal.sage} textAnchor="middle" opacity={0.85}>θ = {angle}° (acute)</text></>}
              <rect x={8} y={8} width={58} height={20} rx={5} fill={dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.12)"}/>
              <text x={37} y={22} fontSize={12} fontFamily="DM Mono" fill={pal.sage} fontWeight={700} textAnchor="middle">2D view</text>
            </svg>}
          </motion.div>
        </AnimatePresence>
      </div>

      <div style={{padding:"0.75rem 1.1rem",minHeight:90,background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",borderTop:`1px solid ${stepColors[phase]}25`}}>
        {/* The phase-3 readout is driven from sx/sy and dot, so it can never
            disagree with the a+b=({sx},{sy}) label on the arrow in the SVG
            above it. With a=(3,0) and b=(1,3) the sum is (4,3). */}
        {/* Each of the five headline strips below is at body size, not under
            it. They are not captions: they carry the step's claim, and the
            last one carries the three live results this four-step build
            exists to produce (a+b, a·b and θ). */}
        <AnimatePresence mode="wait">
          <motion.div key={`${phase}-${show3D}`} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:0.18}}>
            {show3D?<><div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:"#7050d0",fontWeight:700,marginBottom:"0.25rem"}}>same vectors, now in 3D</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>a=(3,0,<strong style={{color:"#7050d0"}}>0</strong>) lies on the floor. b=(1,3,<strong style={{color:"#7050d0"}}>2</strong>) climbs. Add each component and a+b=(4,3,2). The dot product does not flinch either: a·b=(3)(1)+(0)(3)+(0)(2)=3.</div></>
            :phase===0?<><div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.warmT,fontWeight:700,marginBottom:"0.25rem"}}>a=(3,0) · horizontal, Δy=0</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>One arrow, two independent steps: 3 right, 0 up. The dashed lines are those two steps. Length |a|=√(3²+0²)=3.</div></>
            :phase===1?<><div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:700,marginBottom:"0.25rem"}}>b=(1,3) · mainly upward</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>Different direction, almost the same length (3 against ≈3.16). b goes mostly up, so Δy dominates. The angle between them: {angle}°.</div></>
            :phase===2?<><div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:700,marginBottom:"0.25rem"}}>tip-to-tail: place b's tail at a's tip</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>Walk a, then keep going along b. Where you stop is a+b. Swap the order and you land in the same place: a+b = b+a.</div></>
            :<><div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:"#7050d0",fontWeight:700,marginBottom:"0.25rem"}}>a+b=({sx},{sy}) · a·b={dot} · θ={angle}°</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>The purple arrow is the diagonal of the parallelogram. a·b=(3)(1)+(0)(3)=<strong>3</strong>, and positive means the angle is acute. The dashed drop is b's shadow on a.<br/><span style={{color:pal.sageT,fontWeight:600}}>In 3D you add a third component. Nothing else changes.</span></div></>}
          </motion.div>
        </AnimatePresence>
      </div>

      <div style={{display:"flex",gap:"0.5rem",padding:"0.5rem 1rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",borderTop:"1px solid rgba(128,128,128,0.1)"}}>
        {!show3D&&<>
          <motion.button whileHover={{x:-2}} whileTap={{scale:0.97}} onClick={()=>setPhase(p=>Math.max(0,p-1))} disabled={phase===0}
            style={{padding:"0.38rem 0.9rem",border:`1.5px solid ${pal.sage}55`,borderRadius:8,background:"none",cursor:phase===0?"default":"pointer",color:phase===0?pal.bdr:pal.sageT,fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,opacity:phase===0?0.25:1}}>← back</motion.button>
          {phase<3?<motion.button
            whileHover={{scale:1.03,y:-2}}
            whileTap={{scale:0.96}}
            onClick={()=>setPhase(p=>p+1)}
            style={{flex:1,padding:"0.52rem",border:"none",borderRadius:10,
              background:`linear-gradient(135deg,${stepColors[Math.min(phase+1,3)]},${stepColors[Math.min(phase+1,3)]}dd)`,
              cursor:"pointer",color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.9rem",fontWeight:700,letterSpacing:"0.02em",
              boxShadow:`0 4px 14px ${stepColors[Math.min(phase+1,3)]}44`,
              transition:"box-shadow 0.2s"}}>
            {phase===0?"add b →":phase===1?"tip-to-tail →":"show sum & dot →"}</motion.button>
          :<motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}} onClick={()=>setShow3D(true)}
            style={{flex:1,padding:"0.38rem",border:"none",borderRadius:8,background:"linear-gradient(135deg,#4030a0,#7050d0)",cursor:"pointer",color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,boxShadow:"0 4px 14px rgba(112,80,208,0.4)"}}>✦ now see it in 3D →</motion.button>}
        </>}
        {show3D&&<><motion.button whileHover={{x:-2}} whileTap={{scale:0.97}} onClick={()=>setShow3D(false)}
          style={{padding:"0.38rem 0.9rem",border:"1.5px solid rgba(112,80,208,0.4)",borderRadius:8,background:"none",cursor:"pointer",color:"#7050d0",fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700}}>← back to 2D</motion.button>
        <div style={{flex:1,display:"flex",alignItems:"center",paddingLeft:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,fontStyle:"italic"}}>same logic · one extra component</div></>}
      </div>
      {/* Four tabs and a 3D switch need a line saying what walking through
          them establishes. */}
      <div style={{padding:"0.15rem 1.1rem 0.8rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)"}}>
        <PlayNote dark={dark} col={stepColors[phase]}
          change="Which step of the construction you are looking at, and 2D against 3D."
          watch="Where b's tail sits in step 3, and what the numbers do when the third component appears."
          proves="Adding vectors is walking one then the other, and going to 3D adds a component without changing a single rule."/>
      </div>
    </div>

    <FactAccordion dark={dark} pal={pal} label="Three operations" labelCol={pal.sage} items={[
      {col:pal.warm,sym:"a + b",desc:"Walk one, then walk the other. Add slot by slot: (a₁+b₁, a₂+b₂, a₃+b₃). The rule is the same in two dimensions or in two hundred."},
      {col:pal.sage,sym:"a · b = a₁b₁+a₂b₂+a₃b₃",desc:"Hands back one number, and that number is about the angle. Zero means square on. It powers every GPU lighting calculation and every AI similarity search."},
      {col:"#7050d0",sym:"a × b = (a₂b₃−a₃b₂, a₃b₁−a₁b₃, a₁b₂−a₂b₁)",desc:"Hands back a whole new vector instead, perpendicular to both, and its length is the area of the parallelogram they open up."},
    ]}/>

    {/* The two vectors lead instead of carrying no weight inside a fragment,
        and the question names what it is really testing. */}
    {/* Flavour "trap": "unit vectors always dot to 1" is a genuinely
        attractive wrong answer, not a filler option. The bridge points back
        at the operations card at the top of this slide, where the reader was
        told what a dot product actually returns. */}
    <MCQ dark={dark}
      topic="Dot product from components"
      flavour="trap"
      bridge="The card up there told you the whole recipe: multiply the matching slots, add them up, and what comes back is a number, not an arrow."
      accent={pal.sage}
      coachTip="Having length one and dotting to one are different claims. Length is a fact about a single vector; a dot product is never about one vector on its own."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.25,marginBottom:"0.5rem"}}>a = (1, 0, 0)&nbsp;&nbsp;&nbsp;b = (0, 1, 0)</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[{t:"a is the x axis",c:pal.warmT},{t:"b is the y axis",c:pal.sageT}].map(({t,c})=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:c,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${c}`,background:dark?`${c}22`:`${c}11`}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          What is <b style={{color:pal.sageT}}>a · b</b>?
        </div>
      </>}
      options={/* Every option names a reason in three or four words. The
          correct one must not also carry the finished multiplication: that
          makes it the longest line on the grid and pickable on shape without
          reading a value. The hint going in names the component form and the
          ExSteps coming out runs exactly that arithmetic. */
        ["0 : perpendicular","1 : unit vectors always dot to 1","2 : sum of components","√2 : diagonal"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Line the two triples up and multiply position by position: <strong>(1)(0) + (0)(1) + (0)(0)</strong>.</>,
          <>Every product carries a zero, so the sum is <strong>0</strong> without any thought about angles.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Two roads, one answer">
          These two vectors are the x and y axes, which meet at a right angle, and <strong>cos(90°) = 0</strong>.
          The component form and the angle form agree here, as they always do.
        </ExNote>
      </>}
      takeaway={<>A dot product of zero is the algebraic test for perpendicular, and it is the cheapest test in all of geometry: three multiplications, two additions, no square roots, no angles, no trigonometry anywhere.</>}
      hint={<>Use the component form, not the angle form: <strong>a₁b₁ + a₂b₂ + a₃b₃</strong>. Then line the two triples up slot by slot and look at what each of the three products is actually made of.</>}
      onAnswer={v=>{if(v){setAns(true);}}}/>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>Dot product zero means perpendicular.</b> That one equivalence
        is doing more work than any other fact in this module: it is how a renderer finds a shadow
        edge, how a physics engine splits a force, and how a search engine decides two things are
        unrelated. The next slide is one of those in full.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="vector=displacement · tip-to-tail · a·b=|a||b|cosθ · zero=perpendicular"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S3: Dot product, the GPU's secret weapon
function G3D_S3({next,dark}){
  const pal=P(dark)
  const[lightAngle,setLightAngle]=useState(30)
  // The call the reader commits to before touching the lamp, read back by
  // the strip below the hero.
  const[call,setCall]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // The three SVG ids below (sg, lg, glow) come from useId rather than being
  // hardcoded. This module keeps every visited slide MOUNTED, so a
  // document-wide id that generic is one collision away from every
  // url(#glow) on the page resolving to somebody else's filter.
  const uid=useId()
  const ID={sg:`sg-${uid}`,lg:`lg-${uid}`,glow:`glow-${uid}`}

  const rad=lightAngle*Math.PI/180
  const brightness=Math.max(0,Math.cos(rad))

  const W=300,H=200,cx=150,cy=95,R=62,orbitR=80
  const lsx=cx+orbitR*Math.sin(rad)
  const lsy=cy-orbitR*Math.cos(rad)
  const ldx=cx-lsx,ldy=cy-lsy,ll=Math.sqrt(ldx*ldx+ldy*ldy)
  const Lx=ldx/ll,Ly=ldy/ll
  const br=brightness
  const litColor=`rgb(${Math.round(30+br*225)},${Math.round(50+br*200)},${Math.round(80+br*175)})`

  // Brightness percentage for display
  const pct=Math.round(brightness*100)

  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Dot Product</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>
          Hold your hand under a lamp. Flat, it's bright. Edge-on, it's dark.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,lineHeight:1.8}}>
          That's it. That's the dot product.
        </div>
      </div>
    </motion.div>

    {/* Three beats, one hero and one pill, instead of one paragraph carrying
        the definition of the normal, the aligned case, the perpendicular
        case, the formula and a stage direction. The live cosine is gold, the
        same gold as the lamp and the brightness bar it drives. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
      {[
        // Two readings of L are available, towards the lamp and the way the
        // light travels; they differ by a sign, and the 0°=bright gauge, the
        // sign panel and the question at the bottom all assume the first.
        // Saying which one, once, here, is what makes every sign below
        // checkable.
        {n:"①",text:<>Your hand has a direction it faces, and mathematicians call it the <em>normal</em>, <strong style={{color:"#7050d0"}}>N</strong>. <strong style={{color:"#c09030"}}>L</strong> points from the hand out <em>towards</em> the lamp, not the way the light travels: turn that round and every sign below flips.</>},
        // This list keeps only what the lamp cannot show: what the two
        // letters mean, and how far the formula reaches. Align them and
        // brightness is maximum, perpendicular and there is none, is the
        // verdict on a call taken first, in the strip below the hero. As a
        // beat standing above the lamp it would hand the reader the result
        // the lamp exists to produce.
        {n:"②",text:"Every surface in every 3D game, film and simulation runs this for every pixel, every frame. One dot product, billions of times a second."},
      ].map(({n,text},i)=>(
        <div key={i} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
            color:"#7050d0",fontWeight:700,flexShrink:0,lineHeight:1.65}}>{n}</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.72}}>{text}</div>
        </div>
      ))}
    </div>

    <Hero dark={dark}
      sub={<>L · N = cos({lightAngle}°) = {Math.cos(rad).toFixed(3)}</>} subCol={"#c09030"}>
      brightness = max( <span style={{color:"#c09030"}}>L</span> · <span style={{color:"#7050d0"}}>N</span> , 0 )
    </Hero>

    {/* The gate that pays for the beat left out above. The headline already
        gives the two ends of the swing in words, bright and dark, so asking
        for them again would be a question with its answer printed at the top
        of the slide. What the headline leaves genuinely open is WHERE the
        darkness arrives, and "the light thins out gradually until the lamp is
        behind me" is a reading a careful person can hold, because it is how a
        lamp feels in a room. The lamp settles it in one drag, and the two
        clauses arrive afterwards as the verdict, with the cosine values that
        make them exact rather than qualitative. */}
    <div style={{borderRadius:14,marginBottom:"0.8rem",padding:"0.8rem 1rem 0.9rem",
      border:"2px solid #c09030",
      background:dark?"rgba(192,144,48,0.14)":"rgba(192,144,48,0.08)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:"#c09030",marginBottom:"0.35rem"}}>
        Commit before the lamp answers
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
        You are going to swing the lamp a half turn, from straight in front of your hand round to
        behind it. Bright at one end, dark at the other, but <em>where on the way</em> does the
        light actually run out?
      </div>
      {call===null
        ?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:"0.5rem"}}>
          {[{k:"quarter",t:"At the quarter turn, edge-on, with nothing left for the rest of the swing"},
            {k:"gradual",t:"Not until the far end: it keeps thinning the whole way round"}].map(({k,t})=>(
            <motion.button key={k} whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>setCall(k)}
              style={{padding:"0.75rem 0.85rem",borderRadius:11,cursor:"pointer",
                border:"2px solid #c09030",background:dark?"rgba(192,144,48,0.22)":"rgba(192,144,48,0.11)",
                color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.14rem",fontWeight:700,
                lineHeight:1.4,textAlign:"left"}}>{t}</motion.button>
          ))}
        </div>
        :<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
            lineHeight:1.6,marginBottom:"0.6rem"}}>
            {call==="quarter"
              ?<>That is the call. Take the lamp round and stop at 90°: the meter is already at
                nothing there, and the whole second half of the swing adds no more darkness because
                there is none left to add.</>
              :<>Not how it goes. Take the lamp to 90° and read the meter before you go any further:
                it is at nothing already, at the quarter turn, and the rest of the swing is that same
                nothing rather than a longer fade.</>}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
            {[
              {col:"#c09030",head:"face-on · θ = 0°",
               text:<>L and N point the same way, cos 0 = <strong>1</strong>, and all of the light lands. Nothing beats it.</>},
              {col:"#7050d0",head:"edge-on · θ = 90°",
               text:<>L and N are square, cos 90° = <strong>0</strong>, and none of it lands. Exactly none, not merely dim.</>},
            ].map(({col,head,text})=>(
              <div key={head} style={{borderRadius:11,padding:"0.6rem 0.8rem",
                border:`2px solid ${col}`,background:dark?`${col}20`:`${col}12`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  color:col,marginBottom:"0.2rem"}}>{head}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
                  color:pal.ink,lineHeight:1.5}}>{text}</div>
              </div>
            ))}
          </div>
        </motion.div>}
    </div>

    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={"#c09030"}>Move the lamp</DoPill>
    </div>

    {/* ── Playground ── */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:"2px solid rgba(112,80,208,0.55)",
      boxShadow:"0 12px 40px rgba(112,80,208,0.2), 0 4px 16px rgba(0,0,0,0.35)"}}>

      {/* SVG, just three things: sphere, sun, brightness */}
      <div style={{background:"linear-gradient(180deg,#12092a 0%,#1a1230 100%)"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <defs>
            <radialGradient id={ID.sg}
              cx={`${50+36*Math.sin(rad)}%`}
              cy={`${50-36*Math.cos(rad)}%`} r="62%">
              <stop offset="0%" stopColor={litColor}/>
              <stop offset="58%" stopColor={`rgb(${Math.round(30+br*60)},${Math.round(20+br*50)},${Math.round(50+br*60)})`}/>
              <stop offset="100%" stopColor="#0a0618"/>
            </radialGradient>
            <radialGradient id={ID.lg} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff8d0" stopOpacity="1"/>
              <stop offset="40%" stopColor="#ffd060" stopOpacity="0.5"/>
              <stop offset="100%" stopColor="#ffaa00" stopOpacity="0"/>
            </radialGradient>
            <filter id={ID.glow} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          {/* Background */}
          <rect x={0} y={0} width={W} height={H} fill="#12092a"/>

          {/* Orbit guide, subtle */}
          <circle cx={cx} cy={cy} r={orbitR}
            fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={1.5}
            strokeDasharray="4,6"/>

          {/* Light beam, dashed ray toward sphere */}
          <line x1={lsx} y1={lsy}
            x2={cx+(-Lx)*R*0.88} y2={cy+(-Ly)*R*0.88}
            stroke="#ffd060" strokeWidth={1.5} opacity={0.2} strokeDasharray="6,5"/>

          {/* Sphere ground shadow */}
          <ellipse cx={cx+2} cy={cy+R+6} rx={R*0.75} ry={7}
            fill="rgba(0,0,0,0.4)"/>

          {/* Sphere */}
          <circle cx={cx} cy={cy} r={R} fill={`url(#${ID.sg})`}/>
          <circle cx={cx} cy={cy} r={R} fill="none"
            stroke="rgba(255,255,255,0.05)" strokeWidth={1}/>

          {/* ── Both vectors are drawn at the top of the sphere, where the
              surface faces straight up: N is the fixed purple arrow, L is the
              gold one that swings round to follow the lamp, and the arc
              between them is the θ the gauge reports. The hero reads
              "brightness = max( L · N , 0 )" and the first beat spends three
              lines pinning down which way each letter points, so a lamp, a
              ball and a percentage on their own leave the reader taking the
              number on trust. The angle between those two arrows IS
              lightAngle, exactly, because the lamp orbits the centre at that
              angle from vertical, so cos of the drawn angle is the number in
              the meter. Past 90° the two arrows visibly splay past square,
              which is the frame where the dot product goes negative and the
              clamp takes over, and that is the whole argument of the sign
              panel below made visible instead of asserted.
              The pair is drawn before the sun so that at θ = 0, where L and N
              coincide by definition, the lamp covers the overlap rather than
              fighting it. Gold is the light and only the light, purple is the
              normal and only the normal, and the arc stays neutral so neither
              hue is borrowed for a third meaning. #a890ff is #7050d0 read on
              this slide's near-black sky, the same move the module already
              makes with #80ffb0 for sage. */}
          {(()=>{
            const Tx=cx, Ty=cy-R              // the surface faces straight up
            const LEN=30, ARC=19
            const head=(x1,y1,x2,y2,col)=>{
              const ddx=x2-x1,ddy=y2-y1,l=Math.sqrt(ddx*ddx+ddy*ddy)||1
              const ux=ddx/l,uy=ddy/l,sz=9
              return<><line x1={x1} y1={y1} x2={x2-ux*sz*0.6} y2={y2-uy*sz*0.6}
                  stroke={col} strokeWidth={3} strokeLinecap="round"/>
                <polygon points={`${x2},${y2} ${x2-(ux-uy*0.45)*sz},${y2-(uy+ux*0.45)*sz} ${x2-(ux+uy*0.45)*sz},${y2-(uy-ux*0.45)*sz}`} fill={col}/></>
            }
            const nTip=[Tx,Ty-LEN]
            const lTip=[Tx+LEN*Math.sin(rad),Ty-LEN*Math.cos(rad)]
            const arcPts=Array.from({length:22},(_,i)=>{
              const a=rad*i/21
              return`${(Tx+ARC*Math.sin(a)).toFixed(1)},${(Ty-ARC*Math.cos(a)).toFixed(1)}`
            }).join(" ")
            const midA=rad/2
            const labA=[Tx+(ARC+13)*Math.sin(midA),Ty-(ARC+13)*Math.cos(midA)]
            return<g>
              {lightAngle>6&&<polyline points={arcPts} fill="none"
                stroke="rgba(255,255,255,0.5)" strokeWidth={2}/>}
              {head(Tx,Ty,lTip[0],lTip[1],"#ffd060")}
              {head(Tx,Ty,nTip[0],nTip[1],"#a890ff")}
              <circle cx={Tx} cy={Ty} r={3.5} fill="#fff" opacity={0.85}/>
              <text x={nTip[0]-11} y={nTip[1]+2} fontSize={16} fontFamily="DM Mono"
                fill="#a890ff" fontWeight={700} textAnchor="end"
                stroke="#12092a" strokeWidth={3} paintOrder="stroke">N</text>
              {lightAngle>6&&<text x={lTip[0]+(lightAngle>90?4:10)} y={lTip[1]+(lightAngle>90?14:2)}
                fontSize={16} fontFamily="DM Mono"
                fill="#ffd060" fontWeight={700}
                stroke="#12092a" strokeWidth={3} paintOrder="stroke">L</text>}
              {lightAngle>18&&<text x={labA[0]} y={labA[1]+5} fontSize={15} fontFamily="DM Mono"
                fill="rgba(255,255,255,0.75)" fontWeight={700} textAnchor="middle"
                stroke="#12092a" strokeWidth={3} paintOrder="stroke">θ</text>}
            </g>
          })()}

          {/* Sun */}
          <circle cx={lsx} cy={lsy} r={30} fill={`url(#${ID.lg})`}/>
          <circle cx={lsx} cy={lsy} r={11} fill="#ffd060" filter={`url(#${ID.glow})`}/>
          <circle cx={lsx} cy={lsy} r={7} fill="#fff8d0"/>
          {[0,45,90,135,180,225,270,315].map(a=>{
            const ar=a*Math.PI/180
            return<line key={a}
              x1={lsx+Math.cos(ar)*13} y1={lsy+Math.sin(ar)*13}
              x2={lsx+Math.cos(ar)*20} y2={lsy+Math.sin(ar)*20}
              stroke="#ffd060" strokeWidth={2.2} strokeLinecap="round" opacity={0.9}/>
          })}

          {/* Shadow label when fully dark */}
          {brightness<0.04&&<text x={cx} y={cy+5}
            fontSize={13} fontFamily="DM Mono"
            fill="rgba(255,255,255,0.45)" textAnchor="middle" fontWeight={700}>
            shadow
          </text>}

        </svg>
      </div>

      {/* Brightness readout, big, clear, one thing */}
      <div style={{padding:"0.8rem 1.1rem",
        background:"#140e26",
        borderTop:"1px solid rgba(112,80,208,0.25)"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.9rem"}}>
          {/* Big percentage */}
          <motion.div key={pct} initial={{scale:1.2}} animate={{scale:1}}
            style={{fontFamily:"'DM Mono',monospace",
              fontSize:"2.2rem",fontWeight:700,lineHeight:1,
              color:br>0.6?"#ffd060":br>0.1?"#c0a050":"rgba(255,255,255,0.3)",
              textShadow:br>0.4?"0 0 20px rgba(255,208,96,0.5)":"none",
              minWidth:72,textAlign:"right"}}>
            {pct}%
          </motion.div>
          {/* Bar */}
          <div style={{flex:1}}>
            <div style={{height:18,borderRadius:9,overflow:"hidden",
              background:"rgba(255,255,255,0.07)",
              border:"1px solid rgba(255,255,255,0.12)"}}>
              <motion.div
                animate={{width:`${pct}%`}}
                transition={{type:"spring",stiffness:150,damping:18}}
                style={{height:"100%",borderRadius:9,
                  background:br>0.01
                    ?"linear-gradient(90deg,#5020a0,#9050d0,#ffd060)"
                    :"transparent",
                  boxShadow:br>0.3?"0 0 12px rgba(255,208,96,0.4)":"none"}}/>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:"rgba(255,255,255,0.8)",marginTop:"0.35rem",lineHeight:1.45}}>
              {lightAngle===0?"Direct hit: L·N = 1.000":
               lightAngle===90?"Edge-on: L·N = 0, the shadow edge.":
               lightAngle===180?"Behind: clamped to 0, full shadow.":
               br>0.6?`L·N = cos(${lightAngle}°) = ${Math.cos(rad).toFixed(3)}`:
               br>0.01?`L·N = cos(${lightAngle}°) = ${Math.cos(rad).toFixed(3)}, dim.`:
               `L·N = cos(${lightAngle}°) = ${Math.cos(rad).toFixed(3)} → clamped to 0.`}
            </div>
          </div>
        </div>
      </div>

      {/* Slider */}
      <div style={{padding:"0.6rem 1.1rem 0.75rem",
        background:"#140e26",
        borderTop:"1px solid rgba(255,255,255,0.06)"}}>
        <div style={{display:"flex",justifyContent:"space-between",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
          color:"rgba(255,255,255,0.6)",marginBottom:"0.25rem"}}>
          <span>direct (0°)</span>
          <span style={{fontWeight:800,fontSize:"1.1rem",color:"rgba(255,200,80,0.95)"}}>θ = {lightAngle}°</span>
          <span>behind (180°)</span>
        </div>
        <DragGauge value={lightAngle} onChange={setLightAngle} min={0} max={180} step={5} pulse
          dark accent="#ffd060" trackBg="#0d0a1a" trackBorder="rgba(255,255,255,0.14)"/>
        {/* Three chips: what the gauge changes, what to watch, what it
            proves. */}
        <PlayNote dark={dark} col={"#c09030"}
          change="The angle between the light and the surface it is falling on."
          /* The line that says what to watch names the two arrows drawn in
             the picture above, not only their readout. */
          watch="The gold L swinging away from the purple N, and the percentage falling as they part."
          proves="Brightness here is not about distance or intensity, it is cos of the angle. It reaches zero at 90° and would go negative past it, which is why the formula has to clamp."/>
      </div>
    </div>

    {/* ── The question at the bottom of this slide needs L·N to come out
        NEGATIVE and then be clamped, so the sign is taught here as this
        slide's load-bearing idea rather than left inside a hint: nothing else
        in the module says a dot product can be negative or what a negative
        one means, and the playground clamps the display at zero and only ever
        reports "clamped". Read as a sign, the dot product stops being a
        formula and becomes a detector that needs no angle computed at
        all. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #7050d0",
      boxShadow:dark?"0 8px 30px rgba(112,80,208,0.22)":"0 6px 22px rgba(112,80,208,0.16)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(112,80,208,0.16)":"rgba(112,80,208,0.09)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:"#7050d0",marginBottom:"0.4rem"}}>
          What the dot product detects
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Before the number, read the sign. The sign is most of the answer.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(175px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.sage, sign:"a · b > 0",head:"broadly the same way",
             b:<>The angle is under 90°. For the lamp, some light lands.</>},
            {col:pal.sand, sign:"a · b = 0",head:"exactly perpendicular",
             b:<>Dead on 90°, the knife edge. For the lamp, the shadow boundary.</>},
            {col:"#A32D2D",sign:"a · b < 0",head:"broadly opposite",
             b:<>The angle is over 90°. For the lamp, it is behind the surface, so the number comes out negative and is meaningless as a brightness.</>},
          ].map(({col,sign,head,b})=>(
            <div key={sign} style={{borderRadius:12,padding:"0.72rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                color:col,marginBottom:"0.25rem"}}>{sign}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,
                color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>{head}</div>
              <div style={{fontSize:"1.05rem",color:pal.ink2,lineHeight:1.6}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
          All three come from one place: <b style={{color:"#7050d0"}}>a · b = |a||b| cos θ</b>, and
          a length is never negative. So the sign of the whole thing is the sign of
          <b style={{color:"#7050d0"}}> cos θ</b>, and cosine changes sign at exactly 90°.
        </div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          Which is what the <b style={{color:"#c09030"}}>max( … , 0)</b> in the brightness formula is
          for. The dot product is perfectly happy to hand back a negative number when the lamp is
          behind the surface, and light is not. The clamp throws that case away rather than
          pretending it cannot arise.
        </div>
      </div>
    </div>

    {/* Three concepts, no yellow, readable colors */}
    <FactAccordion dark={dark} pal={pal} label="The dot product in three roles" labelCol="#7050d0" items={[
      {col:"#7050d0",sym:"Lighting: max(L·N, 0)",
       desc:"The formula above. L is where the light comes from, N is the way the surface faces. The clamp is there because negative brightness is not a thing. Every GPU runs this for every visible surface pixel, every frame."},
      // The example leads and the formula follows: leading with the formula
      // buries the one case that makes it obvious four clauses deep.
      {col:pal.sage,sym:"Projection: how much of b lies along a",
       desc:"Every time you split a force into a horizontal part and a vertical part, you are projecting. proj = (a·b)/|a| is that split written down, and physics, signal processing and linear systems all run on it."},
      {col:"#9060c0",sym:"Cosine similarity (language models)",
       desc:"Inside a language model every word is a vector with thousands of dimensions. Two words count as similar when their dot product (normalized) is close to 1. Same formula, absurdly different scale."},
    ]}/>

    {/* The two directions lead as labelled chips, the formula sits apart as
        the thing being evaluated, and the clamp is visible, because the clamp
        is the whole point of the question. */}
    {/* Flavour "prove": the sign panel above claims the clamp is the seam
        where geometry hands over to physics rather than a fudge. This
        question is the one case that claim is made for, so the reader is
        checking an argument, not just executing a formula. */}
    <MCQ dark={dark}
      topic="When the lamp is behind"
      flavour="prove"
      bridge="The panel above claimed the clamp is not a fudge, it is the seam where geometry hands over to physics. This is the case it was built for."
      accent={"#7050d0"}
      coachTip="That max( , 0 ) around the dot product is a second operation. Brightness is what comes out of it, not what goes in."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {/* The pair sits on z, the module's own up/down axis: slide one
              establishes y as front/back and z as up/down, and every picture
              since draws z vertical. The second chip says where the lamp is,
              because L in this slide points towards the lamp. Naming the
              direction light travels instead would turn the setup into the
              brightest case there is while the marked answer says shadow. */}
          {[{t:"N = (0, 0, 1)",c:"#7050d0",s:"surface faces up"},
            {t:"L = (0, 0, −1)",c:"#c09030",s:"the lamp is below it"}].map(({t,c,s})=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              color:c,padding:"0.35rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${c}`,background:dark?`${c}18`:`${c}0d`}}>
              {t}<span style={{fontWeight:600,opacity:0.8}}> · {s}</span>
            </span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3,marginBottom:"0.45rem"}}>
          brightness = max( <span style={{color:"#c09030"}}>L</span> · <span style={{color:"#7050d0"}}>N</span> , 0 )
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          What does this surface <b style={{color:"#7050d0"}}>actually render as</b>?
        </div>
      </>}
      options={/* Every option is about the same length and none of them
          prints the working. An option carrying both the dot product and the
          clamp ends the question before the grid has been read. The hint asks
          for the components, the ExSteps below runs them and the ExFormula
          states max(-1,0)=0. */
        [
        "0 : full shadow",
        "1 : opposite vectors give maximum brightness",
        "0.5 : halfway",
        "−1 : negative brightness",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#7050d0"} formula="max(−1, 0) = 0"
          caption={<>Full shadow. The clamp is the whole second half of this question.</>}/>
        <ExSteps dark={dark} accent={"#7050d0"} steps={[
          <>Component by component, <strong>L·N = (0)(0) + (0)(0) + (−1)(1) = −1</strong>.</>,
          <>A negative dot product means the two directions point broadly opposite, so the light is arriving from <strong>behind</strong> the surface and never reaches it.</>,
          <>Picking <strong>−1</strong> is the interesting mistake: the dot product really is −1, so the slip is not in the arithmetic, it is in stopping one step early.</>,
        ]}/>
      </>}
      takeaway={<>A raw dot product can be negative, and the physical quantity it is standing in for often cannot. Clamping is not a fudge, it is the exact place where the geometry hands off to the physics.</>}
      hint={<>Work the components first and leave brightness out of it: <strong>L·N = LxNx + LyNy + LzNz</strong>. Then look at what the formula wraps around that number, and ask what <strong>max( something , 0 )</strong> is capable of returning and what it never is.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        Lambert published this formula in 1760, working with a candle and a sheet of paper.
        <b style={{color:pal.sageT}}> Every shadow edge you have ever seen in a game is the set of
        points where L·N crosses zero</b>, and everything darker than that edge is where it went
        negative and got clamped.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="a·b=|a||b|cosθ · sign: same way / ⊥ / opposite · max(L·N,0) · projection · cosine similarity"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function G3D_S4({next,dark}){
  const pal=P(dark)
  const[theta,setTheta]=useState(45)
  const[guess,setGuess]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=250
  const iso=(x,y,z)=>[W/2+(x-y)*24,200-(x+y)*11-z*20]
  const rad=theta*Math.PI/180
  const bx3=Math.cos(rad)*3,by3=Math.sin(rad)*3
  const crossMag=Math.abs(Math.sin(rad))
  const crossZ=crossMag*3.2
  const area=(crossMag*9).toFixed(2)

  const O=iso(0,0,0),A=iso(3,0,0),B=iso(bx3,by3,0)
  const AB=iso(3+bx3,by3,0),CROSS=iso(0,0,crossZ)
  const AxE=iso(4.5,0,0),AyE=iso(0,4,0),AzE=iso(0,0,4.5)

  function Arrow({x1,y1,x2,y2,col,w,op}){
    const dx=x2-x1,dy=y2-y1,l=Math.sqrt(dx*dx+dy*dy)||1,ux=dx/l,uy=dy/l,s=11
    const lx=x2-ux*s*.65,ly=y2-uy*s*.65
    return<><line x1={x1} y1={y1} x2={lx} y2={ly} stroke={col} strokeWidth={w||3.5} strokeLinecap="round" opacity={op||1}/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`} fill={col} opacity={op||1}/></>
  }

  const gridLines=[]
  for(let i=-1;i<=5;i++){gridLines.push([iso(i,-1,0),iso(i,4,0)]);gridLines.push([iso(-1,i,0),iso(4,i,0)])}

  const dax=A[0]-O[0],day=A[1]-O[1],dal=Math.sqrt(dax*dax+day*day)||1
  const dcx=CROSS[0]-O[0],dcy=CROSS[1]-O[1],dcl=Math.sqrt(dcx*dcx+dcy*dcy)||1
  const sq=9
  const sq1=[O[0]+dax/dal*sq,O[1]+day/dal*sq]
  const sq2=[sq1[0]+dcx/dcl*sq,sq1[1]+dcy/dcl*sq]
  const sq3=[O[0]+dcx/dcl*sq,O[1]+dcy/dcl*sq]

  return<>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"This is the one that hands you back an arrow instead of a number."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>Cross Product</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Two vectors lie in a plane, and a third one rises out of it.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          The dot product gave you a <em>number</em>. The cross product gives you a{" "}
          <em>vector</em>, always perpendicular to both inputs: if{" "}
          <strong style={{color:pal.warmT}}>a</strong> and <strong style={{color:pal.sageT}}>b</strong> lie
          flat on the floor, <strong style={{color:"#7050d0"}}>a×b</strong> points straight up.
        </div>
      </div>
    </motion.div>

    {/* The magnitude formula leads, with the live area under it in the colour
        of the parallelogram it measures. The "parallel gives none,
        perpendicular gives the maximum" clauses are the pair of end-cards
        below, and dragging is a pill. */}
    <Hero dark={dark} sub={<>= {area}</>} subCol={"#c04000"}>
      | <span style={{color:pal.warmT}}>a</span> × <span style={{color:pal.sageT}}>b</span> | = |a||b| sin<span style={{color:pal.sandT}}>θ</span>
    </Hero>

    {/* These two end-cards are the verdict on the drag below, not an
        announcement above it: stating that parallel gives nothing and
        perpendicular gives the maximum before the gauge is touched leaves the
        drag with nothing left to find. The parallel card carries a real hue,
        because in pal.ink2 it reads as a disabled brown-grey panel beside a
        hot orange one rather than as the other end of the same curve. */}
    <div style={{borderRadius:14,marginBottom:"0.8rem",padding:"0.8rem 1rem 0.9rem",
      border:"2px solid #c04000",
      background:dark?"rgba(192,64,0,0.13)":"rgba(192,64,0,0.07)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:"#c04000",marginBottom:"0.35rem"}}>
        Call it before you drag
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
        You are about to swing <span style={{color:pal.sageT}}>b</span> around{" "}
        <span style={{color:pal.warmT}}>a</span>. Where does the parallelogram they span grow biggest?
      </div>
      {guess===null
        ?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:"0.5rem"}}>
          {[{k:"parallel",t:"When they line up"},{k:"perp",t:"When they are square to each other"}].map(({k,t})=>(
            <motion.button key={k} whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>setGuess(k)}
              style={{padding:"0.75rem 0.85rem",borderRadius:11,cursor:"pointer",
                border:"2px solid #c04000",background:dark?"rgba(192,64,0,0.2)":"rgba(192,64,0,0.1)",
                color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.14rem",fontWeight:700,
                lineHeight:1.4,textAlign:"left"}}>{t}</motion.button>
          ))}
        </div>
        :<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.6rem"}}>
            {[
              {col:pal.sage,head:"parallel",text:"nothing between them, so no parallelogram and no cross product",picked:guess==="parallel"},
              {col:"#c04000",head:"perpendicular",text:"biggest parallelogram, biggest cross product",picked:guess==="perp"},
            ].map(({col,head,text,picked})=>(
              <div key={head} style={{borderRadius:11,padding:"0.6rem 0.8rem",
                border:`2px solid ${col}`,background:dark?`${col}20`:`${col}12`,
                boxShadow:picked?`0 0 0 2.5px ${col}66`:"none"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  color:col,marginBottom:"0.2rem"}}>{head}{picked?" · your call":""}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
                  color:pal.ink,lineHeight:1.5}}>{text}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
            {guess==="perp"
              ?<>Right. Now take θ across the whole range and find the exact angle where the shaded area peaks, then keep going and watch it come back down.</>
              :<>Not this time. Take θ up from 0 and watch the shading: lining up is the one case where there is no parallelogram left to measure.</>}
          </div>
        </motion.div>}
    </div>

    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={"#c04000"}>Rotate b</DoPill>
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:"2px solid rgba(192,64,0,0.45)",boxShadow:dark?"0 8px 32px rgba(192,64,0,0.18)":"0 6px 24px rgba(192,64,0,0.1)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#1c0800,#341408)":"linear-gradient(135deg,#6a1c00,#a03010)",padding:"0.6rem 1.1rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:"rgba(255,255,255,0.6)"}}>a=(3,0,0) fixed</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"#fff",fontWeight:700}}>θ={theta}°</div>
      </div>
      <div style={{background:dark?"#100a06":"#fdf8f4"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {gridLines.map(([[x1,y1],[x2,y2]],i)=><line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(128,128,128,0.055)" strokeWidth={1}/>)}
          {[[O,AxE,pal.warm],[O,AyE,pal.sage],[O,AzE,"#7050d0"]].map(([p1,p2,col],i)=><line key={i} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={col} strokeWidth={1.8} opacity={0.32}/>)}
          <circle cx={O[0]} cy={O[1]} r={5} fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.28)"}/>
          {crossMag>0.03&&<polygon points={`${O[0]},${O[1]} ${A[0]},${A[1]} ${AB[0]},${AB[1]} ${B[0]},${B[1]}`} fill="#c04000" opacity={0.05+crossMag*0.12}/>}
          {crossMag>0.03&&<><line x1={A[0]} y1={A[1]} x2={AB[0]} y2={AB[1]} stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.28}/><line x1={B[0]} y1={B[1]} x2={AB[0]} y2={AB[1]} stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.28}/></>}
          {/* The slide is built around θ: the readout names it, the formula
              uses it, the slider sets it, so something on screen has to draw
              it or θ is a number with no referent and the growing
              parallelogram looks unrelated to it. The arc is the real angle,
              a genuine arc in the z=0 plane from a's direction to b's, run
              through the same iso projection, and it wears pal.sand, which
              means "the angle" and nothing else on this slide. */}
          {(()=>{
            const arcR=1.35
            const pts=Array.from({length:26},(_,i)=>{
              const ang=rad*i/25
              const p=iso(arcR*Math.cos(ang),arcR*Math.sin(ang),0)
              return`${p[0].toFixed(1)},${p[1].toFixed(1)}`
            }).join(" ")
            const lp=iso(1.95*Math.cos(rad/2),1.95*Math.sin(rad/2),0)
            return<>
              <polyline points={pts} fill="none" stroke={pal.sand} strokeWidth={2.2} opacity={0.9}/>
              <text x={lp[0]} y={lp[1]+5} fontSize={15} fontFamily="DM Mono"
                fill={pal.sand} fontWeight={700} textAnchor="middle">{theta}°</text>
            </>
          })()}
          <Arrow x1={O[0]} y1={O[1]} x2={B[0]} y2={B[1]} col={pal.sage} w={4}/>
          <Arrow x1={O[0]} y1={O[1]} x2={A[0]} y2={A[1]} col={pal.warm} w={4}/>
          {crossMag>0.03&&<>
            <line x1={O[0]} y1={O[1]} x2={iso(0,0,3.5)[0]} y2={iso(0,0,3.5)[1]} stroke="#7050d0" strokeWidth={1} strokeDasharray="3,4" opacity={0.2}/>
            <Arrow x1={O[0]} y1={O[1]} x2={CROSS[0]} y2={CROSS[1]} col="#7050d0" w={crossMag>0.5?5:4} op={0.35+crossMag*0.65}/>
            {crossMag>0.28&&<polyline points={`${sq1[0]},${sq1[1]} ${sq2[0]},${sq2[1]} ${sq3[0]},${sq3[1]}`} fill="none" stroke="#7050d0" strokeWidth={1.5} opacity={0.5}/>}
          </>}
          <text x={A[0]+12} y={A[1]+5} fontSize={15} fontFamily="DM Mono" fill={pal.warm} fontWeight={700}>a</text>
          <text x={iso(0,0,3.8)[0]+12} y={iso(0,0,3.8)[1]+4} fontSize={13} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} opacity={crossMag>0.1?1:0.15}>a×b</text>
          <text x={B[0]+(B[0]>O[0]?14:-38)} y={B[1]+(B[1]<O[1]?-8:14)} fontSize={15} fontFamily="DM Mono" fill={pal.sage} fontWeight={700}>b</text>
          {[[AxE,7,5,"x",pal.warm],[AyE,-18,5,"y",pal.sage],[AzE,6,-5,"z","#7050d0"]].map(([pt,dx,dy,l,col],i)=><text key={i} x={pt[0]+dx} y={pt[1]+dy} fontSize={12} fontFamily="DM Mono" fill={col} fontWeight={700} opacity={0.6}>{l}</text>)}
        </svg>
      </div>
      {/* Area and |a×b| are one object, with a gradient seam running orange
          to purple and an = sitting on it, and they flash together on every
          change because they can never disagree; the line underneath says
          what the join means. Split into three equal cells, two of them print
          the same number under two different headings and the one identity
          this slide exists to demonstrate reads as a duplicated column. The
          angle keeps its own cell. */}
      <div style={{borderTop:"1px solid rgba(192,64,0,0.2)",padding:"0.5rem 0.6rem 0.55rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.025)"}}>
        <div style={{display:"flex",alignItems:"stretch",gap:"0.45rem"}}>
          <div style={{flex:"0 0 76px",borderRadius:10,padding:"0.4rem 0.25rem",textAlign:"center",
            background:dark?`${pal.sand}14`:`${pal.sand}0d`,border:`1.5px solid ${pal.sand}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",color:pal.sandT,fontWeight:700,opacity:0.85,marginBottom:"0.06rem"}}>angle θ</div>
            <motion.div key={theta} initial={{scale:1.18}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.sandT,fontWeight:800}}>{theta}°</motion.div>
          </div>
          <motion.div key={area}
            initial={{boxShadow:"0 0 0 3px rgba(192,64,0,0.5)"}}
            animate={{boxShadow:"0 0 0 3px rgba(192,64,0,0)"}}
            transition={{duration:0.55}}
            style={{flex:1,borderRadius:11,padding:1.5,
              background:"linear-gradient(90deg,#c04000,#7050d0)"}}>
            <div style={{position:"relative",borderRadius:9.5,display:"grid",gridTemplateColumns:"1fr 1fr",
              background:dark?"#140d08":"#fffaf6"}}>
              {[{col:"#c04000",label:"area"},{col:"#7050d0",label:"|a×b|"}].map(({col,label})=>(
                <div key={label} style={{padding:"0.4rem 0.2rem",textAlign:"center"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",color:col,fontWeight:700,opacity:0.85,marginBottom:"0.06rem"}}>{label}</div>
                  <motion.div key={area} initial={{scale:1.18}} animate={{scale:1}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:col,fontWeight:800}}>{area}</motion.div>
                </div>
              ))}
              {/* The centring lives on a plain wrapper: framer builds its own
                  transform from scale and would drop a translate(-50%,-50%)
                  written into the animated element's style. */}
              <div style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)"}}>
                <motion.div key={area} initial={{scale:1.35}} animate={{scale:1}}
                  style={{width:24,height:24,borderRadius:12,display:"flex",alignItems:"center",justifyContent:"center",
                    background:"linear-gradient(90deg,#c04000,#7050d0)",
                    fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,color:"#fff",
                    boxShadow:dark?"0 0 0 2.5px #140d08":"0 0 0 2.5px #fffaf6"}}>=</motion.div>
              </div>
            </div>
          </motion.div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,
          lineHeight:1.5,marginTop:"0.42rem",padding:"0 0.15rem"}}>
          One number under two names: the length of that arrow is not close to the area of the patch
          below it, it <em>is</em> that area, which is why the two cells can only ever move together.
        </div>
      </div>
      <div style={{padding:"0.65rem 1rem",background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",borderTop:"1px solid rgba(192,64,0,0.1)"}}>
        <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:"rgba(192,64,0,0.7)",marginBottom:"0.22rem"}}><span>0° parallel</span><span style={{fontWeight:800,fontSize:"1.1rem",color:pal.sandT}}>θ={theta}°</span><span>180°</span></div>
        <DragGauge value={theta} onChange={setTheta} min={0} max={180} step={3} dark={dark} accent="#c04000" pulse/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginTop:"0.3rem",lineHeight:1.5}}>
          {theta===0?"Lined up. No parallelogram, nothing to measure.":theta===90?"90°. Biggest parallelogram there is, biggest cross product. ✓":theta===180?"Pointing opposite ways, and it collapses to nothing again.":theta<90?`sin(${theta}°)=${Math.sin(rad).toFixed(3)}, growing.`:`sin(${theta}°)=${Math.sin(rad).toFixed(3)}, shrinking.`}
        </div>
        {/* Three chips: what the slider changes, what to watch, what it
            proves. */}
        <PlayNote dark={dark} col={"#c04000"}
          change="The angle between the two vectors, from parallel through to anti-parallel."
          watch="The shaded parallelogram, and the purple arrow rising out of the floor."
          proves="The cross product vanishes exactly when the two vectors line up, at 0° and at 180°, and peaks at 90°. It is a measure of how much plane they manage to span."/>
      </div>
    </div>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {[{col:"#c04000",label:"magnitude",val:"|a×b|=|a||b|sinθ",desc:"area of the parallelogram"},{col:"#7050d0",label:"direction",val:"right-hand rule",desc:"⊥ to both a and b"}].map(({col,label,val,desc})=>(
        <div key={label} style={{borderRadius:12,padding:"0.75rem 0.95rem",background:dark?`${col}0d`:`${col}08`,border:`1.5px solid ${col}35`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:col,fontWeight:700,opacity:0.75,textTransform:"uppercase",marginBottom:"0.2rem"}}>{label}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:col,fontWeight:700,marginBottom:"0.18rem"}}>{val}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.5}}>{desc}</div>
        </div>
      ))}
    </div>

    {/* ── Dot and cross are one measurement split in two: both are built from
        |a||b| and the angle, one takes the cosine and one takes the sine.
        Taught as two separate machines on two separate slides, the two "zero"
        cases look arbitrary; together, that single observation explains every
        fact the module states about either of them and turns "which one
        applies" from a recalled rule into a question about what is being
        detected. The identity below is (a·b)² + |a×b|² = |a|²|b|²(cos²θ +
        sin²θ) = |a|²|b|². */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 8px 30px ${pal.sand}22`:`0 6px 22px ${pal.sand}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
          Dot and cross are not two tools
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          They are one measurement, split into its cosine half and its sine half.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:"#7050d0",eq:"a · b = |a||b| cos θ",q:"how much do they agree?",
             zero:"zero when perpendicular",out:"gives a number",
             use:"Reach for it to test alignment: lighting, similarity, projecting one thing onto another."},
            {col:"#c04000",eq:"|a × b| = |a||b| sin θ",q:"how much do they differ?",
             zero:"zero when parallel",out:"gives a vector",
             use:"Reach for it to test spread: areas, surface normals, torque, anything needing a fresh perpendicular direction."},
          ].map(({col,eq,q,zero,out,use})=>(
            <div key={eq} style={{borderRadius:12,padding:"0.8rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:col,marginBottom:"0.35rem"}}>{eq}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:800,
                color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem"}}>{q}</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem",marginBottom:"0.45rem"}}>
                {[zero,out].map(t=>(
                  <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                    fontWeight:700,color:col,padding:"0.2rem 0.6rem",borderRadius:999,
                    border:`1.5px solid ${col}66`}}>{t}</span>
                ))}
              </div>
              <div style={{fontSize:"1.08rem",color:pal.ink2,lineHeight:1.6}}>{use}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          Read side by side, the two "zero" rules stop being a pair of things to keep straight.
          <b style={{color:pal.sandT}}> Cosine is zero where sine is largest and the other way round</b>,
          so a dot product of zero and a cross product of zero can never happen at the same time
          for two vectors that are actually there.
        </div>
        <div style={{textAlign:"center",padding:"0.8rem 0.9rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?`${pal.sand}14`:`${pal.sand}09`,border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,marginBottom:"0.25rem"}}>
            and because cos²θ + sin²θ = 1, the two halves always add back up
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            (<span style={{color:"#7050d0"}}>a · b</span>)² + |<span style={{color:"#c04000"}}>a × b</span>|² = |a|²|b|²
          </div>
        </div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          So knowing both tells you everything there is to know about how two vectors sit relative
          to each other, and knowing only one never quite does. That is why graphics code so often
          computes both about the same pair.
        </div>
      </div>
    </div>

    {/* The right-hand rule is spelled out rather than printed as a two-word
        label, and the order-matters consequence, which is the thing that
        actually catches people out, is stated. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #7050d0",
      boxShadow:dark?"0 8px 30px rgba(112,80,208,0.2)":"0 6px 22px rgba(112,80,208,0.14)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(112,80,208,0.14)":"rgba(112,80,208,0.08)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:"#7050d0",marginBottom:"0.4rem"}}>
          Up, or down? The rule that decides
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Two vectors leave exactly two perpendicular directions open, and the order picks one.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          Point the fingers of your <b style={{color:"#7050d0"}}>right</b> hand along
          <b style={{color:pal.warmT}}> a</b>, curl them towards <b style={{color:pal.sageT}}>b</b>,
          and your thumb points along <b style={{color:"#7050d0"}}>a × b</b>. Do it again with the
          two in the other order and your thumb ends up pointing the opposite way.
        </div>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?"rgba(112,80,208,0.14)":"rgba(112,80,208,0.09)",border:"1.5px solid #7050d0"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            a × b = −( b × a )
          </div>
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          Which makes the cross product the first operation here where <b style={{color:"#7050d0"}}>order
          matters</b>: addition and the dot product do not care, this one flips sign. The area is
          identical either way, so the sine formula above is unaffected. Only the direction turns
          around, which is exactly why a 3D model rendered with two of its triangle corners swapped
          comes out lit from the wrong side.
        </div>
      </div>
    </div>

    <FactAccordion dark={dark} pal={pal} label="Where it appears" labelCol="#c04000" items={[
      {col:"#c04000",sym:"Surface normals",desc:"Two edge vectors of a triangle → cross product → the face normal, on every 3D mesh. Then brightness = normal · light (dot product). Both operations, every frame."},
      {col:pal.warm,sym:"Torque",desc:"τ=r×F. The lever arm and the force define a plane, and torque points along the rotation axis. This is why a wrench works."},
      {col:"#7050d0",sym:"Magnetic force",desc:"F=qv×B. A charged particle in a magnetic field: force perpendicular to both velocity and field. The Lorentz force is a cross product."},
    ]}/>

    {/* Same two vectors the dot-product question used, which is the point, so
        the prompt says so explicitly and asks for the contrast. The
        distractor "dot product zero so cross product zero" is the exact
        confusion the pair card above exists to prevent. */}
    {/* Flavour "listen": the cosine and sine pairing card a few paragraphs up
        already answers this in words. The reader is being asked whether they
        were reading, not whether they can compute a sine. */}
    {/* The bridge names where the argument is written down and leaves the
        reader to run it. Walking it out loud, from "cosine is zero where sine
        is largest" to "this pair dots to nothing", would deliver every step
        of the answer before the options are read. */}
    <MCQ dark={dark}
      topic="Cross product of two axes"
      flavour="listen"
      bridge="The pairing card a few paragraphs up set the two products against each other, and you have already settled what this exact pair does to one of them. The other half is sitting there waiting."
      accent={"#c04000"}
      coachTip="A cross product measures an area, not an agreement: its magnitude is how much parallelogram the two vectors manage to open up between them."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:"#c04000",lineHeight:1.25,marginBottom:"0.5rem"}}>a = (1, 0, 0)&nbsp;&nbsp;&nbsp;b = (0, 1, 0)</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["the same pair as before","a · b was 0"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:"#c04000",padding:"0.3rem 0.75rem",borderRadius:999,
              border:"1.5px solid #c04000",background:dark?"rgba(192,64,0,0.2)":"rgba(192,64,0,0.1)"}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Now what is <b style={{color:"#c04000"}}>|a × b|</b>?
        </div>
      </>}
      options={["1 : perpendicular unit vectors, sin(90°)=1","0 : dot product zero, so cross product zero","√2 : diagonal of the unit square","2 : sum of magnitudes"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#c04000"} formula="|a×b| = 1·1·sin(90°) = 1"
          caption={<>The parallelogram these two span is a unit square of area 1, and the cross product vector itself is (0,0,1), pointing straight up the z axis.</>}/>
        <ExNote dark={dark} accent={"#c04000"} label="The wrong answer worth looking at">
          One option reasons that a dot product of zero forces a cross product of zero. The dot product
          really is zero, and that is precisely <strong>why</strong> the cross product is as large as it
          can possibly be.
        </ExNote>
      </>}
      takeaway={<>Zero dot product and zero cross product are opposite verdicts, never the same one. If one of them vanishes on a pair of real vectors, the other one is at its maximum.</>}
      hint={<>The magnitude form is <strong>|a×b| = |a||b| sinθ</strong>. Work out each of its three pieces from the two vectors in front of you, and notice carefully which trig function it is asking you for.</>}
      onAnswer={v=>{if(v){setAns(true);}}}/>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>i×j=k, j×k=i, k×i=j.</b> The three axes form a right-handed
        system, each one the cross product of the other two taken in order. Reverse any of those
        pairs and you get the axis pointing backwards, which is the anti-commutativity rule showing
        up in the most basic case there is.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="|a×b|=|a||b|sinθ · area · ⊥ to both · zero ⟺ parallel · a×b=−(b×a) · normals · torque"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S5: Lines in 3D
function G3D_S5({next,dark}){
  const pal=P(dark)
  const[dirAngle,setDirAngle]=useState(120)
  const[hitCount,setHitCount]=useState(new Set())
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // "laser", "hit" and "src" would be document-wide filter ids on a slide
  // that stays mounted alongside every other slide the reader has visited,
  // so useId makes them unique per mount.
  const uid=useId()
  const ID={laser:`laser-${uid}`,hit:`hit-${uid}`,src:`src-${uid}`}

  const W=300,H=260
  const iso=(x,y,z)=>[W/2+(x-y)*26,200-(x+y)*12-z*22]
  const rad=dirAngle*Math.PI/180
  const dx=Math.cos(rad),dy=Math.sin(rad),dz=-1
  const tFloor=2  // Az=2, dz=-1 → t=2
  const hx=2+tFloor*dx, hy=1+tFloor*dy

  const O=iso(0,0,0)
  const A=iso(2,1,2)
  const HIT=iso(hx,hy,0)
  const P1=iso(2+dx,1+dy,2+dz)
  const AxE=iso(5,0,0),AyE=iso(0,5,0),AzE=iso(0,0,4)

  const targets=[
    {x:0,y:0,label:"T1",col:"#e04020"},
    {x:4,y:0,label:"T2",col:"#20a060"},
    {x:4,y:2,label:"T3",col:"#4060e0"},
    {x:1,y:3,label:"T4",col:"#c04090"},
    {x:0,y:2,label:"T5",col:"#c08020"},
  ].map(t=>({...t,iso:iso(t.x,t.y,0)}))

  const hitTarget=targets.find(t=>Math.sqrt((t.x-hx)**2+(t.y-hy)**2)<0.6)
  useEffect(()=>{
    if(hitTarget)setHitCount(s=>new Set([...s,hitTarget.label]))
  },[hitTarget?.label])

  // Floor grid
  const gridLines=[]
  for(let i=-1;i<=5;i++){
    gridLines.push([iso(i,-1,0),iso(i,5,0)])
    gridLines.push([iso(-1,i,0),iso(5,i,0)])
  }

  function Arrow({x1,y1,x2,y2,col,w,op}){
    const dx2=x2-x1,dy2=y2-y1,l=Math.sqrt(dx2*dx2+dy2*dy2)||1
    const ux=dx2/l,uy=dy2/l,s=10
    return<><line x1={x1} y1={y1} x2={x2-ux*s*.65} y2={y2-uy*s*.65}
      stroke={col} strokeWidth={w||3} strokeLinecap="round" opacity={op||1}/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`}
        fill={col} opacity={op||1}/></>
  }

  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Lines in 3D</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>
          A line in 3D is a laser beam. Aim it, fire it, see where it lands.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.9}}>
          In 2D you write y = mx + c. In 3D there is <b style={{color:pal.sageT}}>no single
          slope</b> to write down, because rising while going forward and rising while going
          sideways are two different things. So a line gets built out of three pieces instead.
        </div>
      </div>
    </motion.div>

    {/* The line's equation leads, each part in the colour it wears in the
        picture below: a is the green cannon, d the orange arrow, t the count
        the slider drives. */}
    <Hero dark={dark}>
      <span style={{color:"#7050d0"}}>r(t)</span> = <span style={{color:pal.sageT}}>a</span> + <span style={{color:"#7050d0"}}>t</span>·<span style={{color:pal.warmT}}>d</span>
    </Hero>

    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {[
        {col:pal.sage,tag:"a",text:"a starting point, here (2,1,2)."},
        {col:pal.warm,tag:"d",text:"a direction to travel in."},
        {col:"#7050d0",tag:"t",text:"how many steps of d you have taken. That is all t ever is."},
      ].map(({col,tag,text})=>(
        <div key={tag} style={{display:"flex",gap:"0.85rem",alignItems:"baseline",
          padding:"0.45rem 0.9rem",borderRadius:10,
          background:dark?`${col}12`:`${col}08`,border:`1.5px solid ${col}35`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:col,minWidth:20}}>{tag}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.55}}>{text}</span>
        </div>
      ))}
    </div>

    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={pal.sage}>Aim, hit five</DoPill>
    </div>

    {/* Playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${hitTarget?hitTarget.col+"88":pal.sage+"55"}`,
      boxShadow:hitTarget
        ?`0 12px 40px ${hitTarget.col}50`
        :(dark?`0 8px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}12`),
      transition:"border-color 0.3s,box-shadow 0.4s"}}>

      {/* Header */}
      <div style={{background:dark?"linear-gradient(135deg,#0c1a10,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6040)",
        padding:"0.75rem 1.2rem"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"0.5rem"}}>
          {/* Formula, big and clear */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
            color:"rgba(255,255,255,0.92)",fontWeight:700,letterSpacing:"0.01em"}}>
            r(t) = <span style={{color:"#80ffb0"}}>a</span> + t · <span style={{color:"#ffd060"}}>d</span>
          </div>
          {/* Hit badge */}
          <motion.div key={hitTarget?.label||"none"}
            initial={{scale:1.5,opacity:0}} animate={{scale:1,opacity:1}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:700,
              color:hitTarget?hitTarget.col:"rgba(255,255,255,0.25)",
              textShadow:hitTarget?`0 0 20px ${hitTarget.col}`:"none"}}>
            {hitTarget?`✓ ${hitTarget.label}`:"·  ·  ·"}
          </motion.div>
        </div>
        {/* Second line: angle + score */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
            color:"rgba(255,255,255,0.6)"}}>
            <span style={{color:"rgba(255,255,255,0.85)"}}>θ = </span>
            <span style={{color:"#80ffb0",fontWeight:700,fontSize:"1rem"}}>{dirAngle}°</span>
          </div>
          {/* Targets hit counter */}
          <div style={{display:"flex",gap:"0.3rem",alignItems:"center"}}>
            {targets.map(t=>(
              <motion.div key={t.label}
                animate={{scale:hitCount.has(t.label)?1:0.8,
                  opacity:hitCount.has(t.label)?1:0.25}}
                transition={{type:"spring",stiffness:300}}
                style={{width:10,height:10,borderRadius:"50%",
                  background:hitCount.has(t.label)?t.col:"rgba(255,255,255,0.3)"}}>
              </motion.div>
            ))}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
              color:"rgba(255,255,255,0.6)",marginLeft:4}}>
              {hitCount.size}/5
            </span>
          </div>
        </div>
      </div>

      {/* SVG, dark space with glowing laser */}
      <div style={{background:dark?"#0a120c":"#f0f8f2"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <defs>
            <filter id={ID.laser} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <filter id={ID.hit} x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="6" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <filter id={ID.src} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          {/* Dark floor grid */}
          {gridLines.map(([[x1,y1],[x2,y2]],i)=>(
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
              stroke={dark?"rgba(45,160,80,0.07)":"rgba(45,90,78,0.07)"} strokeWidth={1}/>
          ))}

          {/* Axes, glowing faintly */}
          {[[O,AxE,pal.warm,8,4,"x"],[O,AyE,pal.sage,-18,4,"y"],[O,AzE,"#7050d0",6,-6,"z"]].map(([p1,p2,col,ddx,ddy,l],i)=>(
            <g key={i}>
              <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]}
                stroke={col} strokeWidth={1.8} opacity={dark?0.3:0.22}/>
              <text x={p2[0]+ddx} y={p2[1]+ddy} fontSize={12}
                fontFamily="DM Mono" fill={col} fontWeight={700} opacity={0.5}>{l}</text>
            </g>
          ))}

          {/* Impact zone on floor */}
          <circle cx={HIT[0]} cy={HIT[1]} r={22}
            fill={hitTarget?`${hitTarget.col}20`:"rgba(45,160,80,0.06)"}
            stroke={hitTarget?hitTarget.col:pal.sage}
            strokeWidth={1.5} strokeDasharray={hitTarget?"none":"5,4"}
            opacity={0.8}/>

          {/* Targets */}
          {targets.map(t=>{
            const isHit=hitTarget?.label===t.label
            return<g key={t.label}>
              {isHit&&<circle cx={t.iso[0]} cy={t.iso[1]} r={22}
                fill={`${t.col}18`} filter={`url(#${ID.hit})`}/>}
              <circle cx={t.iso[0]} cy={t.iso[1]} r={isHit?13:9}
                fill={isHit?t.col:`${t.col}25`}
                stroke={t.col} strokeWidth={isHit?2.5:1.5}
                filter={isHit?`url(#${ID.hit})`:undefined}/>
              <text x={t.iso[0]} y={t.iso[1]+4} fontSize={12}
                fontFamily="DM Mono"
                fill={isHit?"#fff":t.col}
                fontWeight={700} textAnchor="middle">{t.label}</text>
            </g>
          })}

          {/* Laser beam, glowing green */}
          <line x1={A[0]} y1={A[1]} x2={HIT[0]} y2={HIT[1]}
            stroke={hitTarget?pal.sage:pal.sage}
            strokeWidth={hitTarget?3:2}
            filter={`url(#${ID.laser})`}
            opacity={0.9} strokeLinecap="round"/>

          {/* t=1 marker */}
          <circle cx={P1[0]} cy={P1[1]} r={4}
            fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.3)"}
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.1)"} strokeWidth={1}/>
          <text x={P1[0]+9} y={P1[1]-5} fontSize={13}
            fontFamily="DM Mono" fill={dark?"rgba(255,255,255,0.6)":"rgba(0,0,0,0.5)"} fontWeight={700}>t=1</text>

          {/* Source, bright green cannon */}
          <circle cx={A[0]} cy={A[1]} r={16}
            fill="rgba(45,160,80,0.12)" filter={`url(#${ID.src})`}/>
          <circle cx={A[0]} cy={A[1]} r={9}
            fill={pal.sage} filter={`url(#${ID.src})`}/>
          <circle cx={A[0]} cy={A[1]} r={6}
            fill={dark?"#80ffb0":pal.sage}/>
          <text x={A[0]+18} y={A[1]-8} fontSize={16}
            fontFamily="DM Mono" fill={dark?"#80ffb0":pal.sage} fontWeight={700}>a</text>

          {/* Direction arrow */}
          {(()=>{
            const diso=iso(2+dx*.9,1+dy*.9,2+dz*.9)
            const ddx=diso[0]-A[0],ddy=diso[1]-A[1]
            const dl=Math.sqrt(ddx*ddx+ddy*ddy)||1
            const ux=ddx/dl,uy=ddy/dl,len=30,s=9
            const ex=A[0]+ux*len,ey=A[1]+uy*len
            return<>
              <line x1={A[0]} y1={A[1]} x2={ex-ux*s*.6} y2={ey-uy*s*.6}
                stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round" opacity={0.9}/>
              <polygon points={`${ex},${ey} ${ex-(ux-uy*.42)*s},${ey-(uy+ux*.42)*s} ${ex-(ux+uy*.42)*s},${ey-(uy-ux*.42)*s}`}
                fill={pal.warm} opacity={0.9}/>
              <text x={ex+ux*13} y={ey+uy*13} fontSize={16}
                fontFamily="DM Mono" fill={pal.warm} fontWeight={700}
                textAnchor="middle">d</text>
            </>
          })()}

          {/* Hit flash */}
          {hitTarget&&<text x={HIT[0]} y={HIT[1]-30}
            fontSize={17} fontFamily="DM Mono"
            fill={hitTarget.col} fontWeight={700}
            textAnchor="middle" filter={`url(#${ID.hit})`}>✓ hit!</text>}

        </svg>
      </div>

      {/* Formula + slider */}
      <div style={{padding:"0.8rem 1.2rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.sage}22`}}>
        {/* Live formula, big */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
          color:pal.sageT,fontWeight:700,marginBottom:"0.14rem"}}>
          r(t) = (2,1,2) + t·({Math.cos(rad).toFixed(2)}, {Math.sin(rad).toFixed(2)}, −1)
        </div>
        {/* Hit / miss result */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
          color:hitTarget?hitTarget.col:dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)",
          marginBottom:"0.75rem",fontWeight:hitTarget?700:400}}>
          {hitTarget
            ?`t=2 → (${hx.toFixed(1)},${hy.toFixed(1)},0) → HIT ${hitTarget.label}!`
            :`t=2 → (${hx.toFixed(1)},${hy.toFixed(1)},0) → miss`}
        </div>
        {/* Slider with big angle display */}
        <div style={{display:"flex",alignItems:"center",gap:"0.75rem",marginBottom:"0.3rem"}}>
          <div style={{flex:1}}><DragGauge value={dirAngle} onChange={setDirAngle} min={0} max={359} step={3} dark={dark} accent={pal.sage} pulse/></div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            color:pal.sageT,fontWeight:700,minWidth:52,textAlign:"right"}}>
            {dirAngle}°
          </div>
        </div>
        {/* Caption */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:dark?"rgba(255,255,255,0.8)":pal.ink,lineHeight:1.6}}>
          {hitCount.size===5?"🎯 All five hit. One anchor, one direction, one number."
            :hitTarget?`${hitTarget.label} is at (${hitTarget.x},${hitTarget.y},0). The ray lands there after exactly two steps of d.`
            :`${5-hitCount.size} target${5-hitCount.size!==1?"s":""} left.`}
        </div>
        {/* A shooting gallery is fun, and fun on its own is a toy. This says
            what hitting five of them establishes. */}
        <PlayNote dark={dark} col={pal.sage}
          change="Only d, the direction. The anchor a never moves."
          watch="Where the beam meets the floor, and the fact that t stays at 2 for every single hit."
          proves="One fixed point plus one direction reaches an entire plane of targets. Changing d changes the whole line at once, which is why a line needs no slope in 3D."/>
      </div>
    </div>

    <FactAccordion dark={dark} pal={pal} label="Three key ideas" labelCol={pal.sage} items={[
      {col:pal.sage,sym:"r(t) = a + t·d",
       desc:"One anchor, one direction, one number. At t=0 you're at a. At t=1 you've moved one full step in direction d. The whole infinite line is one sliding number."},
      {col:pal.warm,sym:"d scales, not the line",
       desc:"Double d and t halves itself: same points, same line. Which way d points is the whole of what it contributes, and how long it is changes nothing but the bookkeeping."},
      {col:"#7050d0",sym:"Ray casting: how games see",
       desc:"Every pixel in a ray-traced scene has a ray r(t) = camera + t·direction. The renderer finds the smallest t where the ray hits something. That surface gets drawn."},
    ]}/>

    {/* The anchor and the direction lead as two labelled pieces, so the
        structure of r = a + t·d is visible in the question itself. */}
    {/* Flavour "quick": one multiplication and one addition, and the
        direction vector gives two of the three coordinates away for free. The
        bridge notes that the shooting gallery froze t and swung d, and this
        question does the opposite. */}
    <MCQ dark={dark}
      topic="Walking along a line"
      flavour="quick"
      bridge="In that shooting gallery the anchor stood still and you swung the direction around it. Now the direction is the thing holding still and t does the walking, which is the other half of the same formula."
      accent={pal.sage}
      coachTip="Three steps does not mean three added on. It means three of something, and d is the thing that says what that something is."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[{t:"a = (1, 0, 2)",c:pal.sage,s:"start here"},
            {t:"d = (0, 1, 0)",c:pal.warm,s:"step this way"}].map(({t,c,s})=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              color:c,padding:"0.35rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${c}`,background:dark?`${c}18`:`${c}0d`}}>
              {t}<span style={{fontWeight:600,opacity:0.8}}> · {s}</span>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Where are you after <b style={{color:"#7050d0"}}>three steps</b>?
        </div>
      </>}
      options={[
        "(1,3,2) : only y changes, 0+3·1=3",
        "(1,0,5) : z increases instead",
        "(4,0,2) : x increases instead",
        "(1,1,2) : everything increases by 1",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"x", does:"Frozen at 1", note:"d's x component is 0, so nothing can move it" },
          { term:"y", does:"0 + 3 = 3", note:"the only slot d is able to touch" },
          { term:"z", does:"Frozen at 2", note:"d's z component is 0 as well" },
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="The trap worth naming">
          t <strong>multiplies</strong> d, it is not added onto each coordinate. Three steps of d is
          3·(0,1,0) = (0,3,0), which lands the anchor (1,0,2) on <strong>(1,3,2)</strong>.
        </ExNote>
      </>}
      takeaway={<>A zero in the direction vector is a coordinate that is locked forever, so you can often read off what a line looks like without computing a single point.</>}
      hint={<>Read d before you touch t at all: two of its three slots are zero. Ask which coordinates of the answer are therefore incapable of changing, whatever number t turns out to be.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>r = a + t·d works in 2D, 3D and any dimension at all</b>, which
        y = mx + c never did: slope needs exactly two coordinates to be the ratio of. Trading slope
        for a direction vector is what buys you every dimension above the second.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="r=a+t·d · t counts steps of d · d scales not the line · ray casting"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function G3D_S6({next,dark}){
  const pal=P(dark)
  // Which walls are active
  const[showFloor,setFloor]=useState(true)
  const[showFront,setFront]=useState(false)
  const[showLeft,setLeft]=useState(false)
  const[showCeil,setCeil]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=240
  const iso=(x,y,z)=>[W/2+(x-y)*28,190-(x+y)*13-z*24]
  const O=iso(0,0,0)

  // Room surfaces, each is a plane equation
  const planes=[
    {id:"floor", label:"Floor",    eq:"z = 0",    n:"(0,0,1)", col:"#c08030",
     active:showFloor, set:setFloor,
     pts:[[0,0,0],[4,0,0],[4,4,0],[0,4,0]],
     normal:{base:[2,2,0],dir:[0,0,1]}},
    {id:"front", label:"Front wall",eq:"y = 0",   n:"(0,1,0)", col:"#2d6a8a",
     active:showFront, set:setFront,
     pts:[[0,0,0],[4,0,0],[4,0,3],[0,0,3]],
     normal:{base:[2,0,1.5],dir:[0,1,0]}},
    {id:"left",  label:"Left wall", eq:"x = 0",   n:"(1,0,0)", col:"#7050d0",
     active:showLeft,  set:setLeft,
     pts:[[0,0,0],[0,4,0],[0,4,3],[0,0,3]],
     normal:{base:[0,2,1.5],dir:[1,0,0]}},
    // The ceiling's normal is (0,0,1), matching the coefficients of its
    // equation z = 3, rather than (0,0,-1) pointing down into the room. The
    // panel directly above this playground tells the reader that the arrows
    // marked n in the picture below are those coefficients drawn, so an
    // inward-pointing set would quietly disprove that claim for one of the
    // four arrows.
    {id:"ceil",  label:"Ceiling",   eq:"z = 3",   n:"(0,0,1)", col:"#2d8a6a",
     active:showCeil,  set:setCeil,
     pts:[[0,0,3],[4,0,3],[4,4,3],[0,4,3]],
     normal:{base:[2,2,3],dir:[0,0,1]}},
  ]

  const activePlanes=planes.filter(p=>p.active)
  const count=activePlanes.length

  // Intersection lines between active planes
  // Floor ∩ Front: x-axis segment (y=0,z=0)
  // Floor ∩ Left:  y-axis segment (x=0,z=0)
  // Front ∩ Left:  z-axis segment (x=0,y=0)
  // Ceiling ∩ Front: z=3,y=0 segment
  // Ceiling ∩ Left: z=3,x=0 segment
  const intersections=[]
  const ids=new Set(activePlanes.map(p=>p.id))
  if(ids.has("floor")&&ids.has("front"))
    intersections.push({pts:[[0,0,0],[4,0,0]],col:"#ff8040"})
  if(ids.has("floor")&&ids.has("left"))
    intersections.push({pts:[[0,0,0],[0,4,0]],col:"#ff40a0"})
  if(ids.has("front")&&ids.has("left"))
    intersections.push({pts:[[0,0,0],[0,0,3]],col:"#40d0ff"})
  if(ids.has("ceil")&&ids.has("front"))
    intersections.push({pts:[[0,0,3],[4,0,3]],col:"#80ff80"})
  if(ids.has("ceil")&&ids.has("left"))
    intersections.push({pts:[[0,0,3],[0,4,3]],col:"#ffff60"})

  // All four three-plane choices are recognised, not only the floor corner.
  // Two of the other three pair the floor with the ceiling, which are
  // parallel and share no point at all, and the remaining one, both walls and
  // the ceiling, does meet at a point up at (0,0,3). The parallel case is the
  // most useful thing this playground can show: it is the no-solution system,
  // standing in the room with the reader.
  const parallelPair=ids.has("floor")&&ids.has("ceil")
  const cornerActive=ids.has("floor")&&ids.has("front")&&ids.has("left")
  const topCorner=ids.has("front")&&ids.has("left")&&ids.has("ceil")
  const corners=[]
  if(cornerActive)corners.push({at:[0,0,0],label:"(0,0,0)"})
  if(topCorner)corners.push({at:[0,0,3],label:"(0,0,3)"})

  // Grid on floor
  const gridLines=[]
  for(let i=0;i<=4;i++){
    gridLines.push([iso(i,0,0),iso(i,4,0)])
    gridLines.push([iso(0,i,0),iso(4,i,0)])
  }

  function Arrow({x1,y1,x2,y2,col}){
    const dx=x2-x1,dy=y2-y1,l=Math.sqrt(dx*dx+dy*dy)||1,ux=dx/l,uy=dy/l,s=9
    return<><line x1={x1} y1={y1} x2={x2-ux*s*.6} y2={y2-uy*s*.6}
      stroke={col} strokeWidth={2.5} strokeLinecap="round"/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`}
        fill={col}/></>
  }

  // Status message
  const msg=count===0?"No planes yet. Tap one above."
    :count===1?`One plane: ${activePlanes[0].eq}. Infinite flat surface.`
    :count===2?(parallelPair
        ? "Floor and ceiling are parallel, so they never meet at all. Two equations, and not one point satisfies both."
        : `Two planes intersect in a line: ${intersections.length} edge${intersections.length===1?"":"s"} formed.`)
    :count===3?(parallelPair
        ? "Floor and ceiling are in here together, and parallel, so no point lies on all three. Three equations, no solution."
        : `Three planes meet at exactly one point, ${corners[0]?corners[0].label:"the corner"}, and that point is the single solution of the three equations.`)
    :"Full room: four planes, five edges, two corners. Floor and ceiling stay parallel, so nothing at all satisfies all four at once."

  return<>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"A plane is nothing but everything perpendicular to one arrow."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Planes in 3D</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>
          You're inside planes right now. Floor, walls, ceiling: one equation each.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.9}}>
          Whatever room you are in: the floor is z=0, the front wall y=0, the left wall x=0.
          Pick a corner, call it the origin, and you have written three equations without noticing.
        </div>
      </div>
    </motion.div>

    {/* The plane equation leads instead of sitting as one bolded phrase
        mid-paragraph. Two cards carry one claim each, two planes give a line
        and three give a point, which the picture below then performs, and the
        closing instruction is a pill. */}
    <Hero dark={dark}>
      <span style={{color:"#7050d0"}}>ax + by + cz = d</span>
    </Hero>

    {/* ── The equation is written as a dot product, so the connection to the
        slide's own coach line, that a plane is everything perpendicular to
        one arrow, is immediate: the arrows already drawn on every plane in
        the picture below become the coefficients themselves, and the
        numerator of the distance formula on the next slide stops being
        arbitrary. Nothing new is claimed, since ax+by+cz is the definition of
        n·r with n=(a,b,c). */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #7050d0",
      boxShadow:dark?"0 8px 30px rgba(112,80,208,0.22)":"0 6px 22px rgba(112,80,208,0.16)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(112,80,208,0.16)":"rgba(112,80,208,0.09)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:"#7050d0",marginBottom:"0.4rem"}}>
          Read the equation again, as a dot product
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          The three coefficients are not three numbers. They are one arrow.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.8rem 0.9rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(112,80,208,0.14)":"rgba(112,80,208,0.09)",border:"1.5px solid #7050d0"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4}}>
            ax + by + cz&nbsp; is exactly &nbsp;<span style={{color:"#7050d0"}}>n · r</span>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:pal.ink2,marginTop:"0.35rem"}}>
            with n = (a, b, c) &nbsp;and&nbsp; r = (x, y, z)
          </div>
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          So the equation is saying something very simple: <b style={{color:"#7050d0"}}>collect every
          point whose dot product with n comes out the same</b>. And you already know what a fixed
          dot product with n means, because you spent a whole slide on it: a fixed amount of
          agreement with that one direction.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem",
          marginBottom:"0.7rem"}}>
          {[
            {col:pal.sage,h:"n · r = 0",b:<>every point <b style={{color:pal.sageT}}>perpendicular to n</b>, through the origin. A flat sheet, because perpendicularity to one arrow leaves two directions free to move in.</>},
            {col:"#7050d0",h:"n · r = d",b:<>the same sheet, <b style={{color:"#7050d0"}}>slid along n</b> until it sits where d says. Changing d never tilts a plane, it only shifts it.</>},
          ].map(({col,h,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.72rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,
                color:col,marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          Which is why you can read a plane's orientation straight off its equation with no work at
          all. In <b style={{color:"#7050d0"}}>2x + 0y + 0z = 6</b> the normal is (2, 0, 0), pointing
          along x, so the plane is a wall standing across the x axis. The arrows marked n in the
          picture below are those coefficients, drawn.
        </div>
      </div>
    </div>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.8rem"}}>
      {[
        {col:"#5080d0",head:"two planes",text:"meet in a line, the way two walls meet in an edge."},
        {col:"#3090a0",head:"three planes",text:"meet at a point, the way three walls meet in a corner."},
      ].map(({col,head,text})=>(
        <div key={head} style={{borderRadius:11,padding:"0.6rem 0.8rem",
          border:`1.5px solid ${col}66`,background:dark?`${col}14`:`${col}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            color:col,marginBottom:"0.2rem"}}>{head}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
            color:pal.ink,lineHeight:1.55}}>{text}</div>
        </div>
      ))}
    </div>

    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={"#7050d0"} icon="↓">Build the room</DoPill>
    </div>

    {/* Playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:"2px solid rgba(112,80,208,0.5)",
      boxShadow:dark?"0 8px 32px rgba(112,80,208,0.2)":"0 6px 24px rgba(112,80,208,0.1)"}}>

      {/* Surface buttons */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr"}}>
        {planes.map((p,i)=>(
          <motion.button key={p.id} whileHover={{scale:1.02,backgroundColor:p.active?p.col:(dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.1)")}} whileTap={{scale:0.96}} onClick={()=>p.set(v=>!v)}
            style={{padding:"0.55rem 0.2rem",border:"none",cursor:"pointer",
              textAlign:"center",transition:"all 0.18s",
              background:p.active?p.col:(dark?"rgba(0,0,0,0.3)":"rgba(0,0,0,0.06)"),
              borderRight:i<3?"1px solid rgba(128,128,128,0.15)":"none"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
              fontWeight:700,color:p.active?"#fff":(dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.4)"),
              marginBottom:"0.12rem"}}>{p.label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
              color:p.active?"rgba(255,255,255,0.7)":(dark?"rgba(255,255,255,0.22)":"rgba(0,0,0,0.22)")}}>
              {p.eq}
            </div>
          </motion.button>
        ))}
      </div>

      {/* SVG */}
      <div style={{background:dark?"#100c1a":"#f6f2ff"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>

          {/* Floor grid (always shown faintly) */}
          {gridLines.map(([[x1,y1],[x2,y2]],i)=>(
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}

          {/* Axes */}
          {[[iso(4.5,0,0),pal.warm,7,4,"x"],[iso(0,4.5,0),pal.sage,-16,4,"y"],[iso(0,0,3.8),"#7050d0",6,-5,"z"]].map(([pt,col,dx,dy,l],i)=>(
            <g key={i}>
              <line x1={O[0]} y1={O[1]} x2={pt[0]} y2={pt[1]}
                stroke={col} strokeWidth={1.5} opacity={0.3}/>
              <text x={pt[0]+dx} y={pt[1]+dy} fontSize={13}
                fontFamily="DM Mono" fill={col} fontWeight={700} opacity={0.6}>{l}</text>
            </g>
          ))}

          {/* Active planes */}
          {planes.filter(p=>p.active).map(p=>(
            <polygon key={p.id}
              points={p.pts.map(([x,y,z])=>{const pt=iso(x,y,z);return`${pt[0].toFixed(0)},${pt[1].toFixed(0)}`}).join(" ")}
              fill={`${p.col}20`} stroke={p.col} strokeWidth={2} strokeOpacity={0.7}/>
          ))}

          {/* Intersection lines, bright, labeled */}
          {intersections.map(({pts,col},i)=>{
            const p1=iso(...pts[0]),p2=iso(...pts[1])
            const mx=(p1[0]+p2[0])/2,my=(p1[1]+p2[1])/2
            return<g key={i}>
              <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]}
                stroke={col} strokeWidth={4} strokeLinecap="round"
                opacity={0.9}/>
              <text x={mx+9} y={my-7} fontSize={13}
                fontFamily="DM Mono" fill={col} fontWeight={700}>line</text>
            </g>
          })}

          {/* This block draws from `corners`, so the second corner at (0,0,3)
              appears as well as the floor one, and switching the floor, the
              front wall and the left wall on together cannot throw a
              ReferenceError and take the whole slide down at the moment it is
              meant to pay off. The marker wears the slide's purple, because a
              white dot is invisible against the light theme's near-white
              panel. */}
          {corners.map(c=>{
            const cp=iso(...c.at)
            return<g key={c.label}>
              <circle cx={cp[0]} cy={cp[1]} r={14}
                fill="rgba(112,80,208,0.18)" stroke="#7050d0" strokeWidth={1.5}/>
              <circle cx={cp[0]} cy={cp[1]} r={7}
                fill="#7050d0" stroke={dark?"#100c1a":"#f6f2ff"} strokeWidth={2}/>
              <text x={cp[0]+39} y={cp[1]-10} fontSize={14}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor="middle">point</text>
              <text x={cp[0]+39} y={cp[1]+6} fontSize={13}
                fontFamily="DM Mono" fill={dark?"#9070e0":"#5b3fb0"} textAnchor="middle" fontWeight={700}>{c.label}</text>
            </g>
          })}

          {/* Normal arrows for active planes */}
          {planes.filter(p=>p.active).map(p=>{
            const {base,dir}=p.normal
            const b=iso(...base)
            const t=iso(base[0]+dir[0]*1.1,base[1]+dir[1]*1.1,base[2]+dir[2]*1.1)
            return<g key={p.id+"n"}>
              <Arrow x1={b[0]} y1={b[1]} x2={t[0]} y2={t[1]} col={p.col}/>
              <text x={t[0]+9} y={t[1]-4} fontSize={14}
                fontFamily="DM Mono" fill={p.col} fontWeight={700}>n</text>
            </g>
          })}

        </svg>
      </div>

      {/* Status */}
      <div style={{padding:"0.65rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
        borderTop:"1px solid rgba(112,80,208,0.18)"}}>
        <AnimatePresence mode="wait">
          <motion.div key={`${count}-${intersections.length}-${corners.length}`}
            initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            transition={{duration:0.2}}>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"center",marginBottom:"0.25rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                color:"#7050d0",fontWeight:700,
                background:dark?"rgba(112,80,208,0.15)":"rgba(112,80,208,0.1)",
                padding:"0.15rem 0.5rem",borderRadius:5}}>
                {count} plane{count!==1?"s":""}
                {intersections.length>0?` → ${intersections.length} line${intersections.length>1?"s":""}`:""}{corners.length>0?` → ${corners.length} point${corners.length>1?"s":""}`:""}
              </div>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.55}}>{msg}</div>
          </motion.div>
        </AnimatePresence>
        {/* Three chips: what the buttons change, what to watch, what it
            proves. */}
        <PlayNote dark={dark} col={"#7050d0"}
          change="Which of the four surfaces exist at the same time."
          watch="What appears where two of them overlap, and what appears when a third joins."
          proves="Each plane is one equation, and each equation removes one degree of freedom: two leave a line, three leave a point. Put the floor and the ceiling in together and there is no solution at all, which is what an unsolvable system looks like from inside the room."/>
      </div>
    </div>

    {/* Three reveals, not a list, a progression */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
      border:`1px solid ${dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)"}`}}>
      {[
        {n:"1 plane",col:"#7050d0",
         left:"ax+by+cz=d",
         right:"Infinite flat surface: a floor, a wall, a boundary. The normal vector (a,b,c) is perpendicular to it, and that is what the equation encodes."},
        {n:"2 planes",col:"#5080d0",
         left:"Two equations",
         right:"The intersection is a line, and a parametric one: r=a+t·d, the same form as the laser you aimed a moment ago. Two constraints leave one degree of freedom."},
        {n:"3 planes",col:"#3090a0",
         left:"Three equations",
         right:"The intersection is a point, the single solution of a 3×3 system. This is Gaussian elimination in disguise: three constraints, zero degrees of freedom."},
        // The two rows above state the happy case flatly, and the playground
        // directly above them performs the case that breaks it: floor and
        // ceiling face the same way and never meet. This row is where the
        // "no solution" half of solving a system gets named, so the picture
        // and the text do not contradict each other.
        {n:"parallel",col:"#a05090",
         left:"Same normal",
         right:"Unless two of them face the same way. Equal normals and different d means the planes never meet, so the system has no solution at all: the floor and the ceiling you just switched on together."},
      ].map(({n,col,left,right},i)=>(
        <div key={n} style={{display:"grid",gridTemplateColumns:"auto 1fr",
          borderBottom:i<3?`1px solid ${dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)"}`:undefined}}>
          <div style={{padding:"0.75rem 0.85rem",
            background:dark?`${col}18`:`${col}10`,
            borderRight:`2px solid ${col}40`,
            display:"flex",flexDirection:"column",justifyContent:"center",gap:"0.2rem",
            minWidth:0,whiteSpace:"nowrap"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              color:col,fontWeight:700,opacity:0.9}}>{n}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
              color:col,fontWeight:700}}>{left}</div>
          </div>
          <div style={{padding:"0.75rem 0.9rem",
            display:"flex",alignItems:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.7}}>{right}</div>
          </div>
        </div>
      ))}
    </div>

    {/* The equation leads, and the observation that its normal points purely
        along x is offered as a chip, since that is the reading that makes the
        question answerable at a glance. */}
    {/* Flavour "trap": (6,0,0) reads the right-hand side as the x coordinate,
        which is the mistake this equation is shaped to invite. The bridge
        moves from the room the reader just switched on and off to the plane
        equation as a membership test. */}
    {/* The bridge stops short of adding that this plane lets two of its three
        coordinates wander wherever they like, which is the whole observation
        the question exists to draw out. The two chips wear the slide's
        purple, the colour the normal is drawn in above, rather than grey text
        inside a grey hairline. */}
    <MCQ dark={dark}
      topic="Testing a point against a plane"
      flavour="trap"
      bridge="Switching those surfaces on and off made a plane feel like something you could lean against. On paper it is one equation that every point in space either satisfies or does not."
      accent={"#7050d0"}
      coachTip="The right-hand side is what the whole left side must come to, not any one coordinate, and the coefficient in front of x still has to be dealt with."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
          color:"#7050d0",lineHeight:1.25,marginBottom:"0.5rem"}}>2x + 0y + 0z = 6</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["n = (2, 0, 0)","the normal points along x"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:"#7050d0",padding:"0.3rem 0.75rem",borderRadius:999,
              border:"1.5px solid #7050d0",background:dark?"rgba(112,80,208,0.18)":"rgba(112,80,208,0.09)"}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which point <b style={{color:"#7050d0"}}>lies on this plane</b>?
        </div>
      </>}
      options={[
        "(3, 7, −4)",
        "(6, 0, 0)",
        "(0, 6, 0)",
        "(1, 1, 1)",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#7050d0"} formula="2(3) + 0 + 0 = 6 ✓"
          caption={<>The wild-looking y and z meet coefficients of 0 and are multiplied away, so the plane is simply x = 3: a wall standing across the x axis, holding every point whose x is 3.</>}/>
        <div style={{marginTop:"0.75rem"}}>The near miss is <strong>(6,0,0)</strong>, which mistakes the
        6 on the right for the x coordinate itself.</div>
      </>}
      takeaway={<>A zero coefficient means that coordinate is completely unconstrained, so a plane equation tells you as much by what it leaves out as by what it contains.</>}
      /* The hint leads with the coefficients in front of y and z, which
         settle the question before any arithmetic starts, and substitution
         becomes the check rather than the long way round. */
      hint={<>Read the coefficients sitting in front of y and z before you substitute anything, and ask how much those two coordinates are allowed to matter. Whatever survives that, drop into the left side and see which one lands on 6.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>Every equation you impose costs one degree of freedom.</b> One
        plane leaves two, so you get a surface. Two leave one, so you get a line. Three leave none,
        so you get a point. Every room you have ever stood in is three simultaneous plane equations,
        and the corner you are looking at is their unique solution.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="ax+by+cz=d is n·r=d · (a,b,c) is the normal · 2 planes→line · 3 planes→point"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function G3D_S7({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  const[predicted,setPredicted]=useState(null)
  const[kMult,setKMult]=useState(1)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // All positions pre-calculated, nothing overlaps
  // W=300, H=220, iso=(x,y,z)=>[W/2+(x-y)*26, 180-(x+y)*14-z*26]
  const W=300,H=220
  const iso=(x,y,z)=>[W/2+(x-y)*26,180-(x+y)*14-z*26]
  const O=iso(0,0,0)
  const PP=iso(2,2,2)       // (150,72)
  const FOOT=iso(1,1,1)     // (150,126), plane centroid: label at corner
  const CORN=iso(3,0,0)     // (228,138), diagonal path end
  const planePoly=[iso(3,0,0),iso(0,3,0),iso(0,0,3)]
    .map(([x,y])=>`${x.toFixed(0)},${y.toFixed(0)}`).join(" ")
  const axPts=[[iso(4,0,0),pal.warm,8,4,"x"],[iso(0,4,0),pal.sage,-18,4,"y"],[iso(0,0,3.5),"#7050d0",6,-6,"z"]]

  // Step 2 right-angle box at foot (pre-computed: sq1,sq2,sq3)
  const sq="150,115 161,115 161,126"

  const stepCols=[pal.sand,"#c04000","#7050d0"]

  return<>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Everyone forgets the last step here: divide by the length of the normal."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Distances in 3D</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>
          The shortest path to a plane is always perpendicular, because every other
          path is the hypotenuse.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.9}}>
          Below, <strong style={{color:"#7050d0"}}>P=(2,2,2)</strong> sits off the plane
          x+y+z=3. A diagonal path to the plane's corner runs 3.00 units; drop straight
          down instead, perpendicular, and it is only 1.73.
        </div>
      </div>
    </motion.div>

    {/* The distance formula leads, with its two halves in the two colours the
        steps below take them apart in: the sand numerator, the purple
        normalising denominator. */}
    <Hero dark={dark}>
      D = <span style={{color:pal.sandT}}>|ax₀+by₀+cz₀−k|</span>
      {" / "}
      <span style={{color:"#7050d0"}}>√(a²+b²+c²)</span>
    </Hero>
    <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
      color:pal.ink2,marginTop:"-0.7rem",marginBottom:"0.9rem"}}>
      for the plane ax+by+cz=k
    </div>

    {/* Both halves of the formula are named, so it does not read as two
        things to remember in the right order. Both are things the previous
        slide already built: the numerator is n·P compared against the k that
        defines the plane, and the denominator is the length of that same
        n. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:"0.5rem",
      marginBottom:"0.95rem"}}>
      {[
        {col:pal.sand,h:"the top: |n·P − k|",t:"how badly P misses",
         b:<>Feed P into the plane's own equation. A point on the plane gives exactly k, so this is the <b style={{color:pal.sandT}}>amount by which P fails to satisfy it</b>. Bigger miss, further away.</>},
        {col:"#7050d0",h:"the bottom: |n|",t:"the unit conversion",
         b:<>That miss is measured in whatever units n happens to be scaled in. Dividing by its length <b style={{color:"#7050d0"}}>converts it into real distance</b>, and that is the step everybody forgets.</>},
      ].map(({col,h,t,b})=>(
        <div key={h} style={{borderRadius:12,padding:"0.8rem 0.95rem",
          border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:800,
            color:col,marginBottom:"0.25rem"}}>{h}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem"}}>{t}</div>
          <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.62}}>{b}</div>
        </div>
      ))}
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${stepCols[step]}55`,
      boxShadow:dark?`0 8px 32px ${stepCols[step]}22`:`0 6px 24px ${stepCols[step]}12`,
      transition:"border-color 0.3s,box-shadow 0.3s"}}>

      {/* Tabs */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr"}}>
        {["1 · Setup","2 · Why ⊥?","3 · Formula"].map((lbl,n)=>(
          <motion.button key={n} whileHover={step===n?{}:{backgroundColor:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.09)"}} whileTap={{scale:0.96}} onClick={()=>setStep(n)}
            style={{padding:"0.52rem 0.2rem",border:"none",cursor:"pointer",
              fontSize:"0.86rem",fontFamily:"'DM Mono',monospace",fontWeight:700,
              background:step===n?stepCols[n]:(dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.05)"),
              color:step===n?"#fff":(dark?"rgba(255,255,255,0.38)":"rgba(0,0,0,0.32)"),
              borderRight:n<2?"1px solid rgba(128,128,128,0.12)":"none",
              transition:"all 0.18s"}}>
            {lbl}
          </motion.button>
        ))}
      </div>

      {/* SVG */}
      <div style={{background:dark?"#100e08":"#fdfaf4"}}>
        <AnimatePresence mode="wait">
          <motion.svg key={step}
            initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            transition={{duration:0.22}}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>

            {/* Axes, always faint */}
            {axPts.map(([pt,col,dx,dy,l],i)=>(
              <g key={i}>
                <line x1={O[0]} y1={O[1]} x2={pt[0]} y2={pt[1]}
                  stroke={col} strokeWidth={1.5} opacity={0.18}/>
                <text x={pt[0]+dx} y={pt[1]+dy} fontSize={13}
                  fontFamily="DM Mono" fill={col} fontWeight={700} opacity={0.35}>{l}</text>
              </g>
            ))}

            {/* Plane, always */}
            <polygon points={planePoly}
              fill={`${pal.sand}15`} stroke={pal.sand}
              strokeWidth={2} strokeOpacity={0.55}/>
            {/* Plane label: near the (3,0,0) corner, NOT at the centroid,
                which is FOOT */}
            <text x={238} y={152} fontSize={14} fontFamily="DM Mono"
              fill={pal.sand} fontWeight={700}>x+y+z=3</text>

            {/* ── STEP 0: just P, just the question ── */}
            {step===0&&<>
              {/* P dot */}
              <circle cx={PP[0]} cy={PP[1]} r={9}
                fill="#7050d0" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2.5}/>
              {/* P label, to the left, clear */}
              <text x={PP[0]-16} y={PP[1]+5} fontSize={16}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700}
                textAnchor="end">P</text>
              {/* "how far?", bottom center, no overlap */}
              <text x={W/2} y={H-10} fontSize={15} fontFamily="DM Mono" textAnchor="middle"
                fontWeight={700}
                fill={dark?"rgba(255,255,255,0.55)":"rgba(0,0,0,0.45)"}>
                how far is P from the plane?
              </text>
            </>}

            {/* ── STEP 1: two paths, nothing else ── */}
            {step===1&&<>
              {/* Red diagonal, PP → CORNER */}
              <line x1={PP[0]} y1={PP[1]} x2={CORN[0]} y2={CORN[1]}
                stroke="#e05030" strokeWidth={3}
                strokeDasharray="8,5" strokeLinecap="round" opacity={0.9}/>
              {/* Green perpendicular, PP → FOOT */}
              <line x1={PP[0]} y1={PP[1]} x2={FOOT[0]} y2={FOOT[1]}
                stroke="#40c070" strokeWidth={4} strokeLinecap="round"/>
              {/* Right angle at foot, pre-computed sq points */}
              <polyline points={sq}
                fill="none" stroke="#40c070" strokeWidth={2} opacity={0.85}/>
              {/* Labels, pre-placed, no overlaps */}
              {/* "3.00 longer", RIGHT of red line, clear of green */}
              <text x={201} y={84} fontSize={16} fontFamily="DM Mono"
                fill="#e05030" fontWeight={700} textAnchor="start">3.00</text>
              <text x={201} y={99} fontSize={13} fontFamily="DM Mono"
                fill="#e05030" opacity={0.85} textAnchor="start" fontWeight={700}>longer ✗</text>
              {/* "1.73 shortest", left of green line, clear */}
              <text x={130} y={99} fontSize={16} fontFamily="DM Mono"
                fill="#40c070" fontWeight={700} textAnchor="end">1.73</text>
              <text x={130} y={114} fontSize={13} fontFamily="DM Mono"
                fill="#40c070" opacity={0.9} textAnchor="end" fontWeight={700}>shortest ✓</text>
              {/* P dot */}
              <circle cx={PP[0]} cy={PP[1]} r={8}
                fill="#7050d0" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2.5}/>
              <text x={PP[0]+14} y={PP[1]+5} fontSize={14}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700}>P</text>
              {/* CORNER dot + label, right side */}
              <circle cx={CORN[0]} cy={CORN[1]} r={5}
                fill={pal.sand} stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={1.5}/>
              {/* FOOT dot, no text label: the right-angle box speaks
                  for itself */}
              <circle cx={FOOT[0]} cy={FOOT[1]} r={6}
                fill="#40c070" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2}/>
            </>}

            {/* ── STEP 2: perpendicular + formula box only ── */}
            {step===2&&<>
              {/* Perpendicular line */}
              <line x1={PP[0]} y1={PP[1]} x2={FOOT[0]} y2={FOOT[1]}
                stroke="#7050d0" strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
              {/* Right angle */}
              <polyline points={sq}
                fill="none" stroke="#7050d0" strokeWidth={1.8} opacity={0.5}/>
              {/* Formula box, top right, where no plane corner can
                  overlap it */}
              <rect x={180} y={14} width={112} height={96} rx={10}
                fill={dark?"rgba(112,80,208,0.18)":"rgba(112,80,208,0.1)"}
                stroke="#7050d0" strokeWidth={1.5} strokeOpacity={0.45}/>
              <text x={236} y={36} fontSize={13} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" opacity={0.8} fontWeight={700}>d =</text>
              <text x={236} y={57} fontSize={14} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" fontWeight={700}>|2+2+2 − 3|</text>
              <line x1={188} y1={64} x2={284} y2={64}
                stroke="#7050d0" strokeWidth={1.5} opacity={0.4}/>
              <text x={236} y={81} fontSize={14} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" fontWeight={700}>√3</text>
              <text x={236} y={103} fontSize={18} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" fontWeight={700}>= 1.732</text>
              {/* P dot, label to the left */}
              <circle cx={PP[0]} cy={PP[1]} r={8}
                fill="#7050d0" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2.5}/>
              <text x={PP[0]-14} y={PP[1]+5} fontSize={15}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700}
                textAnchor="end">P=(2,2,2)</text>
              {/* FOOT dot, label to the left */}
              <circle cx={FOOT[0]} cy={FOOT[1]} r={6}
                fill={pal.sand} stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2}/>
              <text x={FOOT[0]-14} y={FOOT[1]+5} fontSize={13}
                fontFamily="DM Mono" fill={pal.sand} textAnchor="end" fontWeight={700}>(1,1,1)</text>
            </>}

          </motion.svg>
        </AnimatePresence>
      </div>

      {/* Caption */}
      <div style={{padding:"0.8rem 1.1rem",minHeight:78,
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${stepCols[step]}22`}}>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            exit={{opacity:0}} transition={{duration:0.18}}>
            {step===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.7}}>
              P=(2,2,2) floats above the plane x+y+z=3. Infinitely many paths run from
              P down to it, each a different length. Which one is shortest?
            </div>}
            {step===1&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.7}}>
              The red diagonal (3.00) against the green perpendicular (1.73). Any path
              that is not perpendicular forms a right triangle with the perpendicular,
              which makes it the hypotenuse, so it is always longer. Pythagoras guarantees it.
            </div>}
            {step===2&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.7}}>
              <strong>Numerator</strong> |2+2+2−3|=3: how badly P misses satisfying the equation.
              {" "}<strong>Denominator</strong> √3=|n|: it divides out how you happened to write
              that equation, so every version of the plane gives the same answer.
            </div>}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Nav */}
      <div style={{display:"flex",gap:"0.5rem",padding:"0.5rem 1rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:"1px solid rgba(128,128,128,0.08)"}}>
        <motion.button whileHover={{x:-2}} whileTap={{scale:0.97}}
          onClick={()=>setStep(s=>Math.max(0,s-1))} disabled={step===0}
          style={{padding:"0.38rem 0.9rem",border:`1.5px solid ${pal.sand}55`,
            borderRadius:8,background:"none",cursor:step===0?"default":"pointer",
            color:step===0?pal.bdr:pal.sandT,fontFamily:"'DM Mono',monospace",
            fontSize:"0.82rem",fontWeight:700,opacity:step===0?0.25:1}}>
          ← back
        </motion.button>
        <motion.button
          whileHover={step<2?{scale:1.03,y:-1}:{}}
          whileTap={step<2?{scale:0.97}:{}}
          onClick={()=>setStep(s=>Math.min(2,s+1))} disabled={step===2}
          style={{flex:1,padding:"0.55rem 0.5rem",border:"none",borderRadius:10,
            background:step===2
              ?"rgba(128,128,128,0.1)"
              :`linear-gradient(135deg,${stepCols[Math.min(step+1,2)]},${stepCols[Math.min(step+1,2)]}cc)`,
            cursor:step===2?"default":"pointer",
            color:step===2?(dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.18)"):"#fff",
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
            letterSpacing:"0.02em",
            boxShadow:step<2?`0 4px 16px ${stepCols[Math.min(step+1,2)]}55`:"none",
            transition:"box-shadow 0.2s"}}>
          {step===0?"why perpendicular? →":step===1?"show the formula →":"done ✓"}
        </motion.button>
      </div>
    </div>

    {/* Predict-then-confirm: does scaling the equation change the real
        distance? */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.sand}55`,
      boxShadow:dark?`0 8px 32px ${pal.sand}22`:`0 6px 24px ${pal.sand}12`}}>
      <div style={{background:dark?"linear-gradient(135deg,#241a06,#3a2c0a)":"linear-gradient(135deg,#7a5c18,#a8893e)",
        padding:"0.7rem 1.1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:"rgba(255,255,255,0.95)",fontWeight:700,letterSpacing:"0.02em"}}>
          Same plane, rewritten. Call it before you drag
        </div>
      </div>
      <div style={{padding:"1rem 1.1rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.03)"}}>
        {predicted===null?<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75,marginBottom:"1rem"}}>
            {/* The multiplier is m, not k: the hero formula two blocks up
                defines k as the plane's right-hand side, and one letter
                meaning two different things within a screen of each other is
                what this avoids. */}
            x+y+z=3 and 2x+2y+2z=6 describe the exact same plane: same surface, same position.
            Multiply the whole equation through by any m and it is still that plane.
            Does the <strong>real</strong> distance from P=(2,2,2) to it change when you do that?
          </div>
          <div style={{display:"flex",gap:"0.6rem"}}>
            <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}} onClick={()=>setPredicted("changes")}
              style={{flex:1,padding:"0.75rem",borderRadius:10,border:`1.5px solid ${pal.sand}`,background:"none",color:pal.sandT,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"0.92rem",cursor:"pointer"}}>Yes, it changes</motion.button>
            <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}} onClick={()=>setPredicted("same")}
              style={{flex:1,padding:"0.75rem",borderRadius:10,border:`1.5px solid ${pal.sand}`,background:"none",color:pal.sandT,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"0.92rem",cursor:"pointer"}}>No, stays the same</motion.button>
          </div>
        </>:<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.9rem"}}>
            {/* This call site says m, the same name the rest of the panel
                uses for the multiplier. Saying k here would point at the
                plane's right-hand side instead. */}
            You called: "{predicted==="changes"?"it changes":"it stays the same"}." Drag m and watch both readouts.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.85rem"}}>
            <div style={{borderRadius:10,padding:"0.7rem 0.8rem",background:dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.07)",border:"1.5px solid rgba(163,45,45,0.35)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"#A32D2D",fontWeight:700,opacity:0.9,marginBottom:"0.25rem",textTransform:"uppercase",letterSpacing:"0.04em"}}>raw · forgot to ÷|n|</div>
              <motion.div key={kMult} initial={{scale:1.2}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",color:"#A32D2D",fontWeight:800}}>{3*kMult}</motion.div>
            </div>
            <div style={{borderRadius:10,padding:"0.7rem 0.8rem",background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",border:`1.5px solid ${pal.sage}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sageT,fontWeight:700,opacity:0.9,marginBottom:"0.25rem",textTransform:"uppercase",letterSpacing:"0.04em"}}>real distance · ÷|n|</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",color:pal.sageT,fontWeight:800}}>√3 ≈ 1.73</div>
            </div>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,marginBottom:"0.4rem"}}>
            equation: {kMult}x+{kMult}y+{kMult}z = {3*kMult} &nbsp;·&nbsp; |n| = {kMult}√3
          </div>
          <DragGauge value={kMult} onChange={setKMult} min={1} max={5} step={1} dark={dark} accent={pal.sand} pulse/>
          {/* A predict-then-drag is the best kind of playground here, and it
              still needs one line saying what the drag settles. */}
          <PlayNote dark={dark} col={pal.sand}
            change="How the same plane is written, by multiplying its equation through by m."
            watch="The two columns: the raw number, and the number after dividing by |n|."
            proves="The raw numerator is not a distance, it moves when you rewrite the equation. Only after dividing by |n| does the answer depend on the geometry alone."/>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75,marginTop:"0.75rem"}}>
            {kMult===1
              ?"m=1: the plane's original form, where both numbers happen to agree."
              :`At m=${kMult} the raw number climbs to ${3*kMult}, `+
               (predicted==="changes"
                 ?"looks like you were onto something, until you check the right-hand column."
                 :"exactly the trap you were right to distrust.")+
               ` The real distance, after dividing by |n|=${kMult}√3, `+
               (predicted==="same"?"holds exactly where you called it: ":"refuses to move, unlike what you guessed: ")+
               "√3, always. The denominator is what cancels out how you happened to write the equation."}
          </div>
        </>}
      </div>
    </div>

    {/* Point and plane lead, and the question asks for the distance outright
        rather than for what is true about it with the two givens buried
        inside the sentence. */}
    {/* Flavour "work": the predict-then-drag above has already shown that the
        numerator moves and the real distance does not. All that is left is to
        run both steps on a fresh point, division included. */}
    {/* The "1" option divides by 3 instead of by |n|=√3, which is the slip
        this question is shaped around. Justifying it with "P is one unit from
        x+y+z=3" would be false, since P sums to 3 and so lies ON that plane,
        and it would contradict the option below it, which says the same thing
        correctly. The tip does not name the normal and compute with it: that
        is the explanation arriving before the options. */}
    <MCQ dark={dark}
      topic="Point to plane, both steps"
      flavour="work"
      bridge="Up there the raw numerator climbed and climbed, and the real distance just sat there refusing to move."
      accent={pal.sand}
      coachTip="The danger here is a number that looks finished. The numerator is a complete, correct, meaningful quantity, and it still is not a distance."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[{t:"P = (2, 1, 0)",c:"#7050d0",s:"the point"},
            {t:"x + y + z = 6",c:pal.sand,s:"the plane"}].map(({t,c,s})=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:800,
              color:c,padding:"0.35rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${c}`,background:dark?`${c}18`:`${c}0d`}}>
              {t}<span style={{fontWeight:600,opacity:0.8}}> · {s}</span>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          How far is P from the plane, <b style={{color:pal.sandT}}>after both steps</b>?
        </div>
      </>}
      options={/* Every option names its method in a short clause and none of
          them does the sum. An option that names its method and then finishes
          the arithmetic is the only long line on the grid, which picks it out
          by shape. The arithmetic stays in the ExSteps directly below, which
          already runs it step by step. */
        [
        "It equals √3 ≈ 1.73 : the miss, divided by the length of the normal",
        "It equals 3 : plug into the numerator and stop",
        "It equals 1 : the miss is 3, and there are three coordinates to share it between",
        "It equals 0 : P satisfies x+y+z=3, which is close to 6",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>First the miss: <strong>|2 + 1 + 0 − 6| = 3</strong>, how far P is from satisfying the equation.</>,
          <>Then the conversion. The normal is (1,1,1), so <strong>|n| = √3</strong>, and <strong>3 ÷ √3 = √3 ≈ 1.73</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Why the answer shrank">
          The normal (1,1,1) is itself about <strong>1.73</strong> units long, so one unit of equation-miss
          buys you less than one unit of space. That is why 3 became <strong>1.73</strong>, and why
          answering 3 is the most common error in this whole topic.
        </ExNote>
      </>}
      takeaway={<>Any formula with a normal vector in it will have |n| somewhere underneath. A numerator on its own answers "how far off the equation is", never "how far away in space".</>}
      hint={<>Write the whole formula out before a single number goes into it, and notice that it has <strong>two</strong> steps and not one. Then read the plane's equation and see what the thing underneath the line is built from.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>The denominator is what makes the answer belong to the geometry
        rather than to the notation.</b> Two people who wrote the same plane differently will
        disagree about the numerator and agree about the distance, every time.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="perpendicular=shortest · hypotenuse · D=|n·P−k|/|n| · divide by |n|"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function G3D_S8({next,dark}){
  const pal=P(dark)
  const[open,setOpen]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const cards=[
    {
      col:"#c07000",
      icon:"🎮",
      label:"Game engines",
      formula:"max(N·L, 0)",
      formulaDesc:"brightness of every pixel",
      hook:"Every shadow in every video game\nis a dot product equal to zero.",
      stat:"~10,000,000,000",
      statContext:[
        {line:"That's 10 billion.", bold:true},
        {line:"A modern GPU runs max(N·L,0) for every visible surface fragment, potentially millions of them, every single frame."},
        {line:"At 60 frames per second, that's billions of dot products per second just for lighting."},
        {line:"Lambert derived this formula in 1760 with a candle and a piece of paper. It now runs on every gaming GPU ever made."},
      ],
      detail:"Cross products compute every surface normal, parametric lines cast every camera ray, planes handle every collision. The maths you learned here is what renders the worlds you play in.",
    },
    {
      col:"#2d8a55",
      icon:"🤖",
      label:"Language models",
      formula:"king − man + woman ≈ queen",
      formulaDesc:"vector arithmetic on meaning",
      hook:"Words are vectors. You can do\narithmetic on human meaning itself.",
      stat:"1,536",
      statContext:[
        {line:"A widely used embedding model pins each word down with 1,536 numbers.", bold:true},
        {line:"Not hand-crafted: the model learned these numbers from reading half the internet."},
        {line:"The dot product of two word-vectors measures how much they 'agree'. Words with similar meaning end up pointing in similar directions."},
        {line:"So you can literally subtract 'man' from 'king', add 'woman', and the nearest vector in that 1,536-dimensional space is 'queen'."},
        {line:"Same formula as the dot product you learned. Just 512 times more dimensions."},
      ],
      detail:"Cosine similarity, nearest-neighbour search, decision boundaries: all of it is dot products and planes in very high dimensions. The geometry is identical to what you built here.",
    },
    {
      col:"#5040c0",
      icon:"🧲",
      label:"MRI & physics",
      // The cross product that aligns hydrogen in an MRI is the torque
      // τ = μ × B, not the magnetic force on a moving charge, F = qv × B.
      // The torque leads; F = qv × B keeps its place in the closing line,
      // where the claim made about it is right.
      formula:"τ = μ × B",
      formulaDesc:"the twist a field puts on a tiny magnet",
      hook:"A cross product is why you can see\ninside your own body without cutting it open.",
      stat:"3 Tesla",
      statContext:[
        {line:"3 Tesla is 60,000 times stronger than Earth's magnetic field.", bold:true},
        {line:"Every hydrogen nucleus in your body is a minute magnet, μ. Put it in a field B and it feels a torque τ = μ × B, so it does not line up so much as topple into a wobble around the field."},
        {line:"Then a pulse knocks them off that wobble. As they settle back, they emit a radio signal whose frequency encodes exactly where they were."},
        {line:"A computer turns those signals into a 3D image of your organs, using Fourier transforms that themselves rely on dot products."},
        {line:"Every step: cross product, dot product, parametric lines for signal paths. All of it."},
      ],
      detail:"The same shape governs the force on a moving charge, F=qv×B: particle accelerators, plasma reactors and electric motors all run on it. The cross product is why magnetism and motion together produce rotation.",
    },
    {
      col:"#b02800",
      icon:"🚀",
      label:"Mars rover",
      formula:"r = a + t·d",
      formulaDesc:"every joint of Perseverance's arm",
      hook:"A robot is drilling Mars right now,\n225 million km away, with this formula.",
      stat:"225,000,000 km",
      statContext:[
        {line:"At that distance, a radio signal takes 20 minutes to arrive.", bold:true},
        {line:"You cannot remote-control a robot arm in real time when every command takes 20 minutes to arrive and 20 more to confirm. The rover must be autonomous."},
        {line:"Each joint of the arm is a parametric line r=a+t·d. Chain six of them and forward kinematics tells you exactly where the drill tip is."},
        {line:"Inverse kinematics runs the calculation backwards: given a target rock, find the joint angles. Pure 3D analytic geometry, no GPS, no external reference."},
        {line:"Running on a radiation-hardened computer slower than a 2005 laptop. On Mars."},
      ],
      detail:"From factory robots to surgical systems, every robotic arm solves the same chain of parametric lines. The maths is identical, only the stakes differ.",
    },
  ]

  return<>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Every shadow, every word a model reads, every rover joint. Six tools, and you have all of them."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>Applications</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Six concepts. Four centuries of science. One language, and you just learned it.
        </div>
      </div>
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={"#c04000"} icon="↓">Open each one</DoPill>
      </div>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"1rem"}}>
      {cards.map((card,i)=>{
        const isOpen=open===i
        return<motion.div key={i} layout
          onClick={()=>setOpen(isOpen?null:i)}
          style={{borderRadius:16,overflow:"hidden",cursor:"pointer",
            border:`2px solid ${card.col}${isOpen?"70":"28"}`,
            boxShadow:isOpen
              ?(dark?`0 12px 40px ${card.col}50`:`0 8px 28px ${card.col}30`)
              :"none",
            transition:"border-color 0.3s,box-shadow 0.3s"}}>

          {/* Header */}
          <div style={{display:"flex",alignItems:"center",gap:"0.8rem",
            padding:"0.8rem 1rem",
            background:isOpen
              ?(dark?`linear-gradient(135deg,${card.col}28,${card.col}08)`:`linear-gradient(135deg,${card.col}16,${card.col}04)`)
              :(dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)")}}>
            <span style={{fontSize:"1.75rem",lineHeight:1,flexShrink:0}}>{card.icon}</span>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:card.col,fontWeight:700,marginBottom:"0.3rem",opacity:0.9}}>
                {card.label}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",
                fontSize:isOpen?"1.22rem":"1.05rem",
                color:card.col,fontWeight:700,lineHeight:1.2,
                transition:"font-size 0.25s"}}>
                {card.formula}
              </div>
              <AnimatePresence>
                {isOpen&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                  exit={{opacity:0,height:0}} transition={{duration:0.2}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink2,fontStyle:"italic",marginTop:"0.14rem"}}>
                  {card.formulaDesc}
                </motion.div>}
              </AnimatePresence>
            </div>
            <motion.div animate={{rotate:isOpen?180:0}} transition={{duration:0.22}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:card.col,opacity:0.5,flexShrink:0}}>▾</motion.div>
          </div>

          {/* Expanded */}
          <AnimatePresence>
            {isOpen&&<motion.div
              initial={{height:0,opacity:0}}
              animate={{height:"auto",opacity:1}}
              exit={{height:0,opacity:0}}
              transition={{duration:0.3,ease:"easeInOut"}}>

              {/* Hook */}
              <div style={{padding:"1rem 1.1rem 0.9rem",
                background:dark?`${card.col}14`:`${card.col}08`,
                borderTop:`1px solid ${card.col}22`}}>
                <div style={{fontFamily:"'Fraunces',serif",
                  fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.5,
                  whiteSpace:"pre-line",marginBottom:"0.9rem"}}>
                  {card.hook}
                </div>

                {/* Stat + rich explanation */}
                <div style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${card.col}40`,
                  background:dark?`${card.col}1a`:`${card.col}0e`}}>
                  {/* Big number */}
                  <div style={{padding:"0.7rem 0.9rem",
                    background:dark?`${card.col}25`:`${card.col}14`,
                    display:"flex",alignItems:"center",gap:"0.6rem",
                    borderBottom:`1px solid ${card.col}30`}}>
                    <motion.div
                      initial={{scale:0.8,opacity:0}}
                      animate={{scale:1,opacity:1}}
                      transition={{delay:0.15,type:"spring",stiffness:200}}
                      style={{fontFamily:"'DM Mono',monospace",
                        fontSize:"1.55rem",color:card.col,fontWeight:700,
                        letterSpacing:"-0.03em",lineHeight:1}}>
                      {card.stat}
                    </motion.div>
                  </div>
                  {/* Explanation bullets */}
                  <div style={{padding:"0.7rem 0.9rem",
                    display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                    {card.statContext.map((item,j)=>(
                      <motion.div key={j}
                        initial={{opacity:0,x:-8}}
                        animate={{opacity:1,x:0}}
                        transition={{delay:0.1+j*0.07}}>
                        <div style={{fontFamily:item.bold?"'DM Mono',monospace":"'Fraunces',serif",
                          fontSize:item.bold?"1.02rem":"1.15rem",
                          color:item.bold?card.col:pal.ink,
                          fontWeight:item.bold?700:400,
                          lineHeight:1.6}}>
                          {item.line}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Closing line */}
              <div style={{padding:"0.7rem 1.1rem 0.9rem",
                background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.65)",
                borderTop:`1px solid ${card.col}18`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.75}}>
                  {card.detail}
                </div>
              </div>

            </motion.div>}
          </AnimatePresence>

        </motion.div>
      })}
    </div>

    <div style={{textAlign:"center",padding:"0.2rem 0.5rem 0.9rem",
      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:pal.ink2,fontStyle:"italic",lineHeight:1.7}}>
      Shadows, meaning, MRI, Mars: six formulas, one language.<br/>
      You have all of them now.
    </div>

    {/* ── The closing challenge tests choosing the right tool rather than
        executing a known one, and every option is a tool this module actually
        taught. Repeating the dot-product question from three slides earlier,
        same vectors, same answer, same explanation, leaves a reader arriving
        here with nothing left to think about. Each operation answers a
        specific geometric question, so the pick is made by what is needed at
        the other end. */}
    {/* Flavour "last": the closing question of the whole module, and the only
        one that asks the reader to choose an operation rather than execute
        one. The bridge ties it to the four application cards just opened,
        each of which picked a tool before it computed anything. */}
    <MCQ dark={dark}
      topic="Choosing the tool"
      flavour="last"
      bridge="Shadows, word vectors, magnets and a drill on Mars, and every one of those four picked an operation before it computed a single number. Choosing is the last thing left to ask you about."
      accent={"#c04000"}
      coachTip="Nothing here wants computing. The question is whether those operations are distinct shapes in your head or formulas in a row."
      q={<>
        <div style={{borderLeft:"5px solid #c04000",borderRadius:"0 12px 12px 0",
          padding:"0.75rem 1rem",marginBottom:"0.65rem",
          background:dark?"rgba(192,64,0,0.14)":"rgba(192,64,0,0.08)",
          fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          A renderer has a triangle's three corners and has to light it. Before it can use
          max(N·L, 0) at all, it needs <b style={{color:"#c04000"}}>N</b>: the direction the
          surface faces.
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which of these tools <b style={{color:"#c04000"}}>produces N</b> from those corners?
        </div>
      </>}
      options={[
        "The cross product of two edge vectors : it returns a vector perpendicular to both, which is what facing means",
        "The dot product of two edge vectors : it returns a number, and a number cannot point anywhere",
        "The distance formula between two corners : it returns a length, which says nothing about orientation",
        "r = a + t·d along one edge : it returns a line lying in the surface, not a direction out of it",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#c04000"} items={[
          { term:"Cross product", does:"Returns a direction", note:"perpendicular to both edges, which is exactly what facing means" },
          { term:"The other three", does:"Return the wrong object", note:"two of them a plain number, one of them a whole line" },
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label="The chain this module has been building">
          Two edges of the triangle are two vectors lying in its surface, so a perpendicular to both is
          a perpendicular to the surface itself. Cross product gives you <strong>N</strong>, and dot
          product turns N into <strong>brightness</strong>.
        </ExNote>
      </>}
      takeaway={<>Choose an operation by what it hands back. Need a number measuring agreement, take a dot product. Need a fresh perpendicular direction or an area, take a cross product. Need a set of points, write a line or a plane.</>}
      hint={<>Do not ask which formula looks familiar, ask what each one <strong>returns</strong>. A facing direction is a vector, so any operation whose output is a single number is disqualified before you compute anything.</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>Every shadow, every word a language model reads, every MRI scan,
        every Mars sample.</b> Six formulas, and the skill that matters is not recalling them, it is looking
        at a problem and knowing whether it wants a number, a direction, or a set of points.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="N·L=0→shadow · king−man+woman=queen · τ=μ×B · r=a+td on Mars"/>
      <Next dark={dark} onClick={next} label="Practice →"/>
    </motion.div>}
  </>
}




function buildSlides(){
  return[
    {accent:"#c8602a",content:(dark,next)=><G3D_S0 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><G3D_S1 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><G3D_S2 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><G3D_S3 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><G3D_S4 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><G3D_S5 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><G3D_S6 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><G3D_S7 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><G3D_S8 dark={dark} next={next}/>},
  ]
}

// -- Export
export default function Geom3DModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Without it this component opens its
  // own landing page offering the same two choices the shell has just
  // skipped, and being sent somewhere and then asked where to go is not a
  // deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` remembers every slide index reached this session and the render
  // keeps each one mounted from then on, hidden with CSS `display`, so
  // answered questions, rotated views, dragged gauges and revealed hints sit
  // there untouched. Giving the visible slide a `key={slide}` inside
  // AnimatePresence instead unmounts its whole subtree on every navigation
  // and rebuilds a fresh one, with fresh useState everywhere, on the way
  // back. A slide never reached is still not mounted at all, so nothing
  // narrates ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Both navigation handlers below schedule a window.scrollTo 80ms after the
  // slide changes. Leaving the module inside that window, by Previous from
  // slide 0 back to the landing page or by the app unmounting the module
  // outright, would let a timer with no handle fire into whatever replaced
  // it. `later` keeps the handle and clears it on unmount.
  const later=useTimers()
  // Tracking the current slide here extends `visited` for every route in,
  // including ones added later, rather than patching each navigation
  // callback. Extending it only in goNext leaves any other arrival, Previous
  // or resuming a saved session at an index nobody walked to in THIS session,
  // on an index the render guard below counts as unvisited, and the page
  // comes back empty with only the header on it.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides()
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  // The module's own per-slide `SlideIntro` is the only source of slide
  // narration, and it waits for the reader's first interaction before
  // speaking. This effect fires plain silence instead of ambient narration on
  // a fixed timer: that ran on first mount, before Learn or Practice had been
  // chosen, so it spoke over the coach-free landing page and twice over the
  // same slide transition.
  useEffect(()=>{piSilence();stopSpeaking()},[])

  function goNext(){
    if(slide===slides.length-1){onComplete?.();onGoToPractice?.();return}
    stopSpeaking()
    const next=Math.min(slide+1,slides.length-1)
    setSlide(next)
    setVisited(v=>v.has(next)?v:new Set(v).add(next))
    later(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)
  }

  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
      marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
        <span style={{color:pal.ink}}>(</span><span style={{color:pal.warmT}}>x</span>
        <span style={{color:pal.ink}}>,</span><span style={{color:pal.sageT}}>y</span>
        <span style={{color:pal.ink}}>,</span><span style={{color:pal.sandT}}>z</span>
        <span style={{color:pal.ink}}>)</span>
      </div>
      <svg width="120" height="88" viewBox="0 0 120 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 60 78 L 60 10" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.25}}/>
        <motion.path d="M 60 78 L 112 60" fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.4}}/>
        <motion.path d="M 60 78 L 12 60" fill="none" stroke={pal.sand} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.55}}/>
      </svg>
    </div>

    <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>Two numbers were never going to be enough.</h1>
    <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>Vectors, dot and cross products, parametric lines, normal planes. Six tools, and every 3D game, robot and AI model on the planet is built out of them.</p>

    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
      {[
        {icon:"🎮",label:"3D game engines"},
        {icon:"🖨️",label:"3D printing"},
        {icon:"🏗️",label:"Architecture"},
        {icon:"🛰️",label:"Satellite design"},
      ].map((app,i)=>(
        <motion.div key={app.label}
          initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
          style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,
            padding:"0.7rem 0.4rem",textAlign:"center"}}>
          <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
          <div style={{fontSize:"0.85rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div>
        </motion.div>
      ))}
    </div>

    {/* The one strip on this screen that knows who is arriving. */}
    <ChapterVoice n={18} dark={darkMode} style={{marginBottom:"1.8rem"}}
      first={<>Adding one coordinate changes every question you can ask. Two lines in a plane either meet or run parallel; <b style={{color:pal.ink}}>in space they can do neither</b>, and this chapter is about what that costs you.</>}/>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
      {[{key:"learn",icon:"📐",label:"Learn",accent:pal.warm,desc:"Nine slides, start to finish: the intro, 3D coordinates, vectors, dot product, cross product, lines, planes, distances, and what people build out of it."},{key:"practice",icon:"✏️",label:"Practice",accent:pal.sage,desc:"Sixteen questions, three lives. No explanation until you commit to an answer, which is the point."}].map(({key,icon,label,desc,accent})=>(
        <motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",color:accent,marginBottom:"0.5rem"}}>{icon}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
          <div style={{fontSize:"0.9rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
        </motion.button>
      ))}
    </div>
  </motion.div>

  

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
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.76rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button>
      <div style={{flex:1}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",letterSpacing:"0.08em",color:pal.ink2}}>{slide+1} / {slides.length}</div>
    </div>
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, with display:none when it is not the current one,
          instead of being swapped for a fresh instance on every navigation,
          so Previous returns the slide exactly as it was left. Framer Motion
          still plays each slide's enter animation, but only on its first real
          mount: flipping `display` on an already-mounted node never
          re-triggers initial to animate, so revisiting shows it instantly,
          mid-progress, with no replayed intro or replayed narration. */}
      <div style={{position:"relative"}}>{slides.map((sl,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return <div key={i} style={{display:i===slide?"block":"none"}}>
          <motion.div initial={{opacity:0,x:24}} animate={{opacity:1,x:0}} transition={{duration:0.3}}>
            <SlideScope id={"m18s"+i}>{sl.content(darkMode,goNext)}</SlideScope>
          </motion.div>
        </div>
      })}</div>
      <div style={{height:"3rem"}}/>
    </div>
  </div>
}
