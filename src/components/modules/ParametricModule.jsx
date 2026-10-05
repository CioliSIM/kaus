import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})
// ── playSound ──────────────────────────────────────────────────────────────
// A single AudioContext is built on first use and reused. One Learn pass
// through this module fires playSound dozens of times, every tapped OpRow,
// every answer, the cycloid race finishing, and browsers cap live contexts
// per document, WebKit at four to six. Past the cap the constructor throws,
// the bare catch swallows it, and every sound in the module goes silent for
// the rest of the session with nothing in the console.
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
function randomVariant(arr,ref){if(!arr||arr.length===0)return"";if(arr.length===1)return arr[0];let idx=Math.floor(Math.random()*arr.length);if(idx===ref.current)idx=(idx+1)%arr.length;ref.current=idx;return arr[idx]}
// Warm, varied correct-answer lines for Pi's in-box reaction, picked through
// randomVariant so a run of right answers never repeats a sentence.
const CORRECT_LINES=["Yes. You tracked the point, not the trail it leaves behind.","That is t doing the steering, and you caught it doing it.","You read motion straight out of an equation, which is the whole chapter.","You kept x(t) and y(t) apart in your head. That is the entire skill.","Yes, and it took me embarrassingly long to stop staring at the curve instead.","That is it. The curve is only the trail. The point is the thing.","Right. Time was the missing variable and you put it back in.","Nothing on that graph told you t. You worked it out anyway."]
// Encouraging, never-scolding wrong-answer lines, shared by every MCQ and
// NumQ in this module so a wrong pick always gets a real if brief human
// reaction instead of one repeated static line.
const WRONG_LINES=["No. Follow x and y one at a time as t ticks forward.","Are you reading the shape, or following the point? Those are different questions.","Not this one. t is nowhere on the graph, it is driving the graph.","Picture the point sliding as t counts up, then come back to it.","Easy mix-up. Pin one coordinate down first and the other stops arguing.","Fair guess. The parameter trips everybody right here, me included.","No. Look again at where t actually sits inside x(t) and y(t)."]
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
  // there is none: the y labels are right-aligned, so an origin ten pixels
  // from the left clips their leading digit, and an x axis close to the floor
  // pushes its labels out of the viewBox. Rather than dropping the numbers,
  // or faking the origin, which would print lies, they move to the roomy side
  // of the axis.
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

// The eyebrow above each slide heading carries a short coloured tick before
// it, sits a touch larger and more widely tracked, and reads as a real
// section marker. `size`/`track` keep each slide's own baseline, and this
// module runs three eyebrow scales, so each keeps its own proportions instead
// of being flattened to one.
function SlideEyebrow({children,dark,color,center,size="1.07rem",track="0.09em",gap="0.7rem"}){
  const pal=P(dark)
  const col=color||pal.sand
  return(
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
  useEffect(()=>{
    let fired=false
    function trigger(){
      if(fired||!onScreen())return   // another slide: stay armed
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
function TScrub({dark,value,onChange,min=0,max,step=0.01,accent,disabled,onDragStart,pulse}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const[touched,setTouched]=useState(false)
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const frac=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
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
    <div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{position:"relative",height:30,borderRadius:15,touchAction:"none",
        cursor:disabled?"default":dragging?"grabbing":"grab",
        background:dark?"rgba(255,255,255,0.09)":"rgba(0,0,0,0.08)",
        opacity:disabled?0.5:1,margin:"0.3rem 0"}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,
        borderRadius:15,background:accent,opacity:0.32,pointerEvents:"none"}}/>
      {pulse&&!touched&&!disabled&&(
        <motion.div animate={{left:`${pct}%`}}
          transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
          style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",
            transform:"translate(-50%,-50%)",pointerEvents:"none"}}>
          <motion.div animate={{scale:[1,2.1,1],opacity:[0.7,0,0.7]}}
            transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}
            style={{width:"100%",height:"100%",borderRadius:"50%",
              border:`2.5px solid ${accent}`}}/>
        </motion.div>
      )}
      <motion.div animate={{left:`${pct}%`}}
        transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",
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
        fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:col,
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
function PlayNote({dark,col,change,watch,proves}){
  const pal=P(dark)
  return(
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
      gap:"0.4rem",marginTop:"0.55rem"}}>
      {[
        {k:"you change",v:change,c:pal.ink2,strong:false},
        {k:"watch",v:watch,c:pal.ink2,strong:false},
        {k:"it proves",v:proves,c:col,strong:true},
      ].map(({k,v,c,strong})=>(
        <div key={k} style={{borderRadius:10,padding:"0.5rem 0.7rem",
          border:`1.5px solid ${strong?col:pal.bdr}`,
          background:strong?(dark?`${col}16`:`${col}0b`):"transparent"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.76rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:c,opacity:strong?1:0.75,
            marginBottom:"0.18rem"}}>{k}</div>
          {/* The "you change" and "watch" chips tell the reader what a
              playground is for, so they are set at body size rather than
              under it, with the "it proves" chip larger again. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:strong?"1.18rem":"1.12rem",
            color:strong?pal.ink:pal.ink2,lineHeight:1.5,
            fontWeight:strong?700:500}}>{v}</div>
        </div>
      ))}
    </div>
  )
}
// A slide's load-bearing result gets hero treatment, a plain statement of
// what it MEANS, and a line on when to reach for it. This is the house shape
// for that: nothing about it is decorative.
function KeyIdea({dark,col,eyebrow,formula,means,use,size="2.3rem"}){
  const pal=P(dark)
  return(
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${col}`,
      boxShadow:dark?`0 8px 30px ${col}22`:`0 6px 22px ${col}18`}}>
      <div style={{padding:"0.9rem 1.1rem 1rem",textAlign:"center",
        background:dark?`${col}16`:`${col}0b`}}>
        {eyebrow&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:col,marginBottom:"0.45rem"}}>{eyebrow}</div>}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:size,fontWeight:800,
          color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>{formula}</div>
      </div>
      <div style={{padding:"0.85rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.72,marginBottom:use?"0.6rem":0}}>
          {means}
        </div>
        {use&&<div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start",
          paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:col,flexShrink:0,
            paddingTop:"0.22rem"}}>reach for it</span>
          <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.68}}>{use}</div>
        </div>}
      </div>
    </div>
  )
}
function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.warm,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.warm}44`}}>{label||"Got it →"}</motion.button>}
// ── OPTION HUES ────────────────────────────────────────────────────────────
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already telling you the answer before you have picked it.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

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
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:col,
            fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.12rem",display:"inline-block"}}>💡</motion.span>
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
                style={{fontSize:"1.12rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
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
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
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
      ?<div style={{position:"relative",height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      :<div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// No line sits above the options announcing that the options are options:
// content of that kind earns none of the reader's attention however well it
// is drawn, and a slide is judged by what it makes the reader read. What
// survives is what pays for itself, the hand-over above the arena, because it
// is about the lesson just left, and the hint, because the reader asks for
// it. `coachTip` is a different thing and is live: QuestionCard renders it
// through CoachRead, under the ask.

// A bridge is written for ONE question and sits ABOVE it: it is about what
// the reader has just read, not about a question not yet reached. A line that
// fits any slide refers to none of them, which is why nothing general stands
// in for this.
function CoachBridge({dark,bridge,answered,onDone}){
  if(answered||!bridge) return null
  return<div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
    <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
      onSpeechEnd={onDone} dark={dark}/>
  </div>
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
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// An optional `takeaway`, the one generalisable sentence worth carrying past
// this question, set apart on its own tinted strip so it is never just the
// last clause of a paragraph. It is the second half of separating the
// reaction from the reasoning; the labelled header and the auto-highlighted
// values above are the first.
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

// ── The challenge arena ────────────────────────────────────────────────────
// A banner, a line of prose and a vertical stack of full-width buttons, all
// on the same background as the lesson above, reads as more page rather than
// as a moment. The challenge is a self-contained panel instead: bordered,
// tinted in the slide's accent, with a soft radial glow in one corner, so the
// reader can SEE where the reading stops and the test starts without reading
// a word. Everything inside sits on `position:relative` so the glow stays
// behind it.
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
// mistaken for one more paragraph of the lesson. Pi's read of the question
// lives inside this card, under the ask and under a hairline, rather than as
// a second talking portrait below it.
function QuestionCard({dark,col,children,answered,coachTip}){
  const pal=P(dark)
  return<div style={{borderRadius:15,padding:"0.95rem 1.1rem",
    border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
    marginBottom:"1rem"}}>
    <AskBlock node={children} col={col} dark={dark}/>
    {/* Pi's read of the question: `coachTip` is rendered here through
        CoachRead, under the ask, so a tip written into a question bank is
        actually seen. */}
    <CoachRead tip={coachTip} dark={dark} col={col} id="param-qcard"/>
  </div>
}

// The one-line rail above the answers: how many there are, then whether the
// reader is still hunting or done.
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
  flavour,bridge,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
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
    {/* The bridge sits above the header because it hands over from the
        lesson, then the question card. Pi's read of the question sits inside
        that card, under the ask, so nothing is withheld and nothing is
        stacked on top. */}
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
        const isSpent=tried.has(i)&&!isSelected
        const dimmed=isSpent||(sel!==null&&!isSelected&&!ok)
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
          whileHover={!ok&&!tried.has(i)?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok&&!tried.has(i)?{scale:0.975}:{}}
          onClick={()=>{if(ok||tried.has(i))return;setSel(i);if(i===newCorrect){playSound("correct");setReaction(randomVariant(CORRECT_LINES,correctMsgRef));onAnswer(true)}else{playSound("wrong");setTried(prev=>new Set(prev).add(i));setReaction(randomVariant(WRONG_LINES,wrongMsgRef));onAnswer(false)}}}
          style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",
            fontSize:"1.18rem",cursor:(ok||tried.has(i))?"default":"pointer",background:bg,color:txt,fontWeight:fw,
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
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That's it.":"Not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/>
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
function NumQInner({onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic="Put it to work",accent,coachTip,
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
  function react(ok2){setReaction(ok2?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(WRONG_LINES,wrongMsgRef))}
  async function check(){if(!val.trim()||res!==null)return;try{const ok2=checkNumeric(val,answer);setRes(ok2);react(ok2);onAnswer?.(ok2)}catch{setRes(false);react(false)}}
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
          <Coach mood={res?"correct":"wrong"} message={reaction||(res?"That's it.":"Not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/>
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
  return<motion.div layout style={{borderRadius:12,overflow:"hidden",
    border:`2px solid ${done?col:enabled?`${col}70`:pal.bdr}`,marginBottom:"0.6rem",
    opacity:enabled||done?1:0.45,transition:"opacity 0.25s"}}>
    <div style={{padding:"0.75rem 1rem",
      background:done?(dark?`${col}18`:`${col}0d`):dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.03)",
      display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.8rem",flexWrap:"wrap"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flex:1,minWidth:200}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:700,
          color:col,textTransform:"uppercase",letterSpacing:"0.08em",flexShrink:0}}>{label}</div>
        {/* The equation below is the thing the reader transforms with their
            own taps and the only part of the row that changes, so it is the
            hero of the builder and is sized like one, well clear of the
            0.86rem label beside it. */}
        <AnimatePresence mode="wait">
          <motion.div key={done?"after":"before"} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            transition={{duration:0.22}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
              color:done?col:pal.ink2,lineHeight:1.35}}>
            {done?after:before}
          </motion.div>
        </AnimatePresence>
      </div>
      {!done&&<motion.button whileHover={enabled?{scale:1.05}:{}} whileTap={enabled?{scale:0.95}:{}}
        onClick={onClick} disabled={!enabled}
        style={{padding:"0.45rem 1rem",borderRadius:8,border:"none",
          cursor:enabled?"pointer":"default",
          background:enabled?col:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)",
          color:enabled?"#fff":pal.ink2,fontFamily:"'DM Mono',monospace",
          fontSize:"0.95rem",fontWeight:700,flexShrink:0}}>
        {enabled?"Do it →":"locked"}
      </motion.button>}
      {done&&<span style={{fontSize:"1.2rem",color:col,flexShrink:0}}>✓</span>}
    </div>
    {done&&doneNote&&<div style={{padding:"0.55rem 1rem",
      background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.6)",
      fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,lineHeight:1.6}}>{doneNote}</div>}
  </motion.div>
}

// ── S1: What is a parametric equation, told as a film reel ───────────────────
// This intro is a guided, button-advanced walkthrough rather than the generic
// three-card template. A persistent filmstrip strip up top, five numbered
// frames with sprocket holes, tracks progress through the story, a viewfinder
// bezel frames whichever beat is live, and the real-world examples live as
// their own small frames in a mini reel, anchored to the idea instead of
// decorating it.
const PAR_FRAMES=[
  {label:"STILL",sub:"y = x²"},
  {label:"RETAKE",sub:"x²+y²=1"},
  {label:"t ENTERS",sub:"the clock"},
  {label:"ROLLING",sub:"t: 0→2π"},
  {label:"THE REEL",sub:"out there"},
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
  function goStep(n){setStep(n);later(()=>stepRef.current?.scrollIntoView({behavior:"smooth",block:"start"}),60)}

  const W=300,H=200,cx=W/2,cy=H/2,R=76

  // Scan
  const scanSVGx=18+scanX*(W-36)
  const cartX=(scanSVGx-cx)/R
  const absX=Math.abs(cartX)
  const hasTwo=absX<0.98
  const yTop=hasTwo?cy-R*Math.sqrt(Math.max(0,1-cartX*cartX)):null
  const yBot=hasTwo?cy+R*Math.sqrt(Math.max(0,1-cartX*cartX)):null
  const yCartTop=hasTwo?Math.sqrt(Math.max(0,1-cartX*cartX)).toFixed(2):null
  const yCartBot=hasTwo?(-Math.sqrt(Math.max(0,1-cartX*cartX))).toFixed(2):null
  // The scan line runs out to x ≈ ±1.56, so for a large part of its travel it
  // misses the circle altogether, which is neither two crossings nor an edge.
  // A vertical line outside the circle meets it ZERO times, the other half of
  // why x²+y²=1 is not a function of x, so the badge names three honest
  // states.
  const scanVerdict=absX<0.98?"two y here ✗":absX<=1.04?"edge: one y":"no y here"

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
  const circlePts=Array.from({length:361},(_,i)=>{
    const a=i/360*Math.PI*2-Math.PI/2
    return`${(cx+R*Math.cos(a)).toFixed(1)},${(cy+R*Math.sin(a)).toFixed(1)}`
  }).join(" ")
  const drawnPts=circT>0?Array.from({length:Math.ceil(circT/(Math.PI*2)*360)+1},(_,i)=>{
    const a=i/360*Math.PI*2-Math.PI/2
    return`${(cx+R*Math.cos(a)).toFixed(1)},${(cy+R*Math.sin(a)).toFixed(1)}`
  }).join(" "):""
  const cptX=cx+R*Math.cos(circT-Math.PI/2)
  const cptY=cy+R*Math.sin(circT-Math.PI/2)
  const cxVal=Math.cos(circT-Math.PI/2).toFixed(2)
  const cyVal=(-Math.sin(circT-Math.PI/2)).toFixed(2)

  // Shared card style, a viewfinder cell: rounded like a frame of film, with
  // a faint inner border standing in for the emulsion edge.
  const card=(col)=>({borderRadius:14,overflow:"hidden",
    border:`2px solid ${col}50`,marginBottom:"0.8rem",
    boxShadow:dark?`0 4px 24px ${col}18`:`0 4px 18px ${col}10`})

  // Slate: a small clapperboard-style marker rather than a plain coloured
  // bar, a diagonal-striped strip carrying the clapper pattern, with the
  // scene label in mono type beside it.
  const slate=(col,text)=>(
    <div style={{display:"flex",alignItems:"center",gap:"0.65rem",marginBottom:"0.65rem"}}>
      <div style={{width:26,height:14,borderRadius:3,flexShrink:0,
        background:`repeating-linear-gradient(-45deg, ${col} 0 4px, ${dark?"#000":"#fff"} 4px 8px)`,
        border:`1px solid ${col}80`}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
        color:col,textTransform:"uppercase",letterSpacing:"0.12em"}}>{text}</div>
    </div>
  )

  return <>
  <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Every function you've drawn so far is a still photo; this one is a whole reel."}]}/>

  {/* ── Filmstrip header: topic + a persistent 5-frame reel tracking progress ── */}
  <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"0.6rem"}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="0.91rem" track="0.15em" gap="0">🎞️ Parametric Equations</SlideEyebrow>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",color:pal.ink2,opacity:0.7}}>
        FRAME {step+1} / {PAR_FRAMES.length}
      </div>
    </div>
    <div style={{borderRadius:12,padding:"0.5rem 0.6rem 0.35rem",
      background:dark?"#0c0a08":"#f4efe6",border:`1px solid ${pal.bdr}`}}>
      <ParSprockets dark={dark}/>
      <div style={{display:"flex",gap:"0.4rem"}}>
        {PAR_FRAMES.map((f,i)=>{
          const active=i===step, done=i<step
          return <div key={f.label} style={{flex:1,textAlign:"center",padding:"0.4rem 0.2rem",
            borderRadius:8,transition:"opacity 0.2s",
            opacity:active?1:done?0.75:0.35,
            background:active?(dark?`${pal.warm}22`:`${pal.warm}14`):"transparent",
            border:active?`1.5px solid ${pal.warm}`:"1.5px solid transparent"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,
              color:active?pal.warmT:pal.ink2,letterSpacing:"0.06em"}}>{f.label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:pal.ink2,opacity:0.8}}>{f.sub}</div>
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
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>
        Every function you've ever written describes a{" "}
        <em style={{color:pal.ink2}}>shape</em>.
        Parametric equations describe a{" "}
        <strong style={{color:pal.warmT}}>journey</strong>.
      </div>
      {/* A lead line and two cards, one idea each: the rule y = x² fixes, and
          the moving things that follow time instead. One paragraph here would
          carry four beats at once. */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {col:pal.ink2,tag:"y = x²",
           text:"Fixes a rule: one horizontal position, exactly one height. Perfect for a curve that just sits there and never goes anywhere."},
          {col:pal.warm,tag:"a planet, a robot arm, a loop",
           text:<>These follow <strong style={{color:pal.warmT}}>time</strong>, not a static rule. Where they are at each moment is the whole point, and that is what parametric equations record, one frame at a time.</>},
        ].map(({col,tag,text},i)=>(
          <div key={i} style={{borderLeft:`4px solid ${col}`,paddingLeft:"0.95rem",
            padding:"0.55rem 0.9rem 0.55rem 0.95rem",borderRadius:"0 10px 10px 0",
            background:dark?`${col}10`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
              color:col,marginBottom:"0.22rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.72}}>{text}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The core shift, as a clean two-column table */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      transition={{delay:0.3}}
      style={{...card(pal.warm),marginBottom:"0.9rem"}}>
      <div style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.07)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.warm}25`}}>
        {slate(pal.warm,"The shift")}
      </div>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.95)"}}>
        {[
          {old:"y = f(x)",  nw:"x(t) = f(t)   y(t) = g(t)", col:pal.warm},
          {old:"one equation → one curve", nw:"two equations, one parameter t", col:pal.sage},
          {old:"position depends on position", nw:"position depends on time (or angle, or...)", col:"#7050d0"},
        ].map(({old,nw,col},i)=>(
          <div key={i} style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",
            gap:"0.6rem",alignItems:"center",
            paddingBottom:i<2?"0.55rem":"0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none",
            marginBottom:i<2?"0.55rem":"0"}}>
            {/* This table IS the shift the whole module turns on, one
                equation in x becoming two equations in t, so all three
                columns sit at body size rather than under it, with the new
                form carrying the weight because that is the thing being
                learned. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
              color:dark?"rgba(255,255,255,0.32)":"rgba(0,0,0,0.32)",
              textDecoration:"line-through",lineHeight:1.45}}>{old}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              color:col,opacity:0.6}}>→</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              color:col,fontWeight:700,lineHeight:1.45}}>{nw}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Three things y=f(x) can't do: a 3-frame storyboard, not a card row */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      transition={{delay:0.55}} style={{marginBottom:"0.9rem"}}>
      {slate(pal.ink2,"Three shots y = f(x) can never film")}
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {col:"#c03030",sym:"○",
           text:"A full circle: at x=0 the height is +1 or −1. Two answers, and y=f(x) allows only one."},
          // The glyph is an upright 8, not ∞: a vertical line meets the
          // sideways eight twice, and the claim beside it is about four
          // heights.
          {col:"#7050d0",sym:"8",
           text:"An upright figure-8 crosses itself. A vertical line just off centre meets it at four different heights."},
          {col:pal.sage,sym:"⟳",
           text:"An orbit: a planet's position depends on when it is, not just where x is."},
        ].map(({col,sym,text},i)=>(
          <div key={i} style={{display:"flex",gap:"0.65rem",alignItems:"flex-start",
            padding:"0.55rem 0.85rem",borderRadius:10,
            background:dark?`${col}0d`:`${col}07`,
            border:`1.5px solid ${col}30`}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
              color:col,flexShrink:0,lineHeight:1.45,fontWeight:700,
              minWidth:"1.4rem",textAlign:"center"}}>{sym}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.72}}>{text}</div>
          </div>
        ))}
      </div>
    </motion.div>

    <motion.button
      initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.85}}
      whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}40`}} whileTap={{scale:0.97}}
      onClick={()=>goStep(1)}
      style={{width:"100%",padding:"0.88rem",background:pal.warm,border:"none",
        borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
        fontSize:"1.05rem",fontWeight:700,cursor:"pointer"}}>
      Frame 2: the retake →
    </motion.button>
  </motion.div>

  {/* ── FRAME 2: Two takes of the same idea ─────────────────────────────────── */}
  {step>=1&&<motion.div ref={step===1?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate(pal.warm,"Two takes, one scanning line")}

    {/* Two SVGs side by side, framed like two takes on a contact sheet */}
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.75rem"}}>

      {/* Take 1 ✓ */}
      <div style={{...card(pal.sage),marginBottom:0}}>
        <div style={{padding:"0.5rem 0.9rem",
          background:dark?`${pal.sage}15`:`${pal.sage}0a`,
          borderBottom:`1px solid ${pal.sage}30`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
            color:pal.sageT,fontWeight:700}}>TAKE 1 · y = x²</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.75rem",
            color:pal.sageT,fontWeight:700,opacity:0.85}}>KEEP ✓</div>
        </div>
        <div style={{background:dark?"#0a120a":"#f3faf3"}}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            <line x1={cx} y1={8} x2={cx} y2={H-8} stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>
            <line x1={8} y1={H-22} x2={W-8} y2={H-22} stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>
            <polyline points={parPts} fill="none" stroke={pal.sage} strokeWidth={3} opacity={0.9}/>
            <text x={cx} y={H-5} fontSize={12} fontFamily="DM Mono"
              fill={pal.sage} textAnchor="middle" fontWeight={700} opacity={0.8}>
              one x → one y · always
            </text>
          </svg>
        </div>
      </div>

      {/* Take 2 ✗ with scan */}
      <div style={{...card("#c03030"),marginBottom:0}}>
        <div style={{padding:"0.5rem 0.9rem",
          background:dark?"rgba(192,48,48,0.15)":"rgba(192,48,48,0.08)",
          borderBottom:"1px solid rgba(192,48,48,0.25)",
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
            color:"#c03030",fontWeight:700}}>TAKE 2 · x²+y²=1</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.75rem",
            color:"#c03030",fontWeight:700,opacity:0.85}}>CUT ✗</div>
        </div>
        <div style={{background:dark?"#130a0a":"#fff5f5"}}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            <Axes ox={cx} oy={cy} W={W} H={H} sx={R} sy={R} dark={dark}/>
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
                    fill="#c03030" fontWeight={700}>y={yCartTop}</text>
                  <text x={scanSVGx+10} y={yBot+15} fontSize={15} fontFamily="DM Mono"
                    fill="#c03030" fontWeight={700}>y={yCartBot}</text>
                </>
                :<>
                  <text x={scanSVGx-10} y={yTop-4} fontSize={15} fontFamily="DM Mono"
                    fill="#c03030" fontWeight={700} textAnchor="end">y={yCartTop}</text>
                  <text x={scanSVGx-10} y={yBot+15} fontSize={15} fontFamily="DM Mono"
                    fill="#c03030" fontWeight={700} textAnchor="end">y={yCartBot}</text>
                </>
              }
            </>}
            <rect x={W-110} y={6} width={104} height={20} rx={5}
              fill={dark?"rgba(192,48,48,0.25)":"rgba(192,48,48,0.12)"}/>
            <text x={W-58} y={20} fontSize={12} fontFamily="DM Mono"
              fill="#c03030" textAnchor="middle" fontWeight={700}>
              {scanVerdict}
            </text>
          </svg>
        </div>
      </div>
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
      color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem",
      paddingLeft:"0.5rem",borderLeft:`3px solid rgba(192,48,48,0.4)`}}>
      Inside the circle the scan line finds <strong style={{color:"#c03030"}}>two</strong> heights,
      on the rim exactly one, outside it none at all. A function is allowed at most one everywhere,
      and take 2 breaks that across its whole middle. Circles, spirals and orbits all
      need something y = f(x) hasn't got:
      <strong style={{color:pal.warmT}}> a third variable.</strong>
    </div>

    <motion.button
      whileHover={{y:-2,boxShadow:`0 8px 24px #7050d040`}} whileTap={{scale:0.97}}
      onClick={()=>{setScanning(false);goStep(2)}}
      style={{width:"100%",padding:"0.85rem",background:"#7050d0",border:"none",
        borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
        fontSize:"1.05rem",fontWeight:700,cursor:"pointer"}}>
      Frame 3: t enters →
    </motion.button>
  </motion.div>}

  {/* ── FRAME 3: t, the clock that drives every frame ───────────────────────── */}
  {step>=2&&<motion.div ref={step===2?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate("#7050d0","t enters, off to the side")}

    <div style={{...card("#7050d0"),marginBottom:"0.8rem"}}>
      <div style={{background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.07)",
        padding:"0.8rem 1.1rem",borderBottom:"1px solid rgba(112,80,208,0.15)"}}>
        {/* t is what this beat is about, so t is the biggest thing in it, and
            the point below it is three one-line cards rather than one
            four-beat paragraph. */}
        <div style={{textAlign:"center",marginBottom:"0.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
            x and y answer to <span style={{color:"#7050d0"}}>t</span>, and to nothing else.
          </div>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            {n:"①",text:<>t is fully independent: a clock behind every frame, an angle, a counter. It doesn't care about x or y, it just <em>runs</em>.</>},
            {n:"②",text:"As it runs it tells x where to go and y where to go, at the same time and separately."},
            {n:"③",text:<><strong style={{color:"#7050d0"}}>One value of t gives exactly one point (x, y)</strong>. One frame, one position, no ambiguity.</>},
          ].map(({n,text},i)=>(
            <div key={i} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
                color:"#7050d0",fontWeight:700,flexShrink:0,lineHeight:1.6}}>{n}</span>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.72}}>{text}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{padding:"0.85rem 1.1rem",
        background:dark?"rgba(0,0,0,0.12)":"rgba(255,255,255,0.95)"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.9rem",flexWrap:"wrap"}}>
          <div style={{padding:"0.6rem 1rem",borderRadius:11,
            background:dark?"rgba(200,96,42,0.18)":"rgba(200,96,42,0.1)",
            border:`2px solid ${pal.warm}`,textAlign:"center",minWidth:64}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
              color:pal.warmT,opacity:0.65,marginBottom:"0.1rem",
              textTransform:"uppercase",letterSpacing:"0.1em"}}>parameter</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
              color:pal.warmT,fontWeight:700,lineHeight:1}}>t</div>
          </div>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",
              color:"#7050d0",fontWeight:700,marginBottom:"0.1rem"}}>drives</div>
            <div style={{fontSize:"1.5rem",color:"#7050d0",lineHeight:1}}>→</div>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {col:pal.warm, label:"x(t)", desc:"horizontal position"},
              {col:"#7050d0",label:"y(t)", desc:"vertical position"},
            ].map(({col,label,desc})=>(
              <div key={label} style={{display:"flex",gap:"0.65rem",alignItems:"center",
                padding:"0.38rem 0.9rem",borderRadius:9,
                background:dark?`${col}14`:`${col}0a`,
                border:`1.5px solid ${col}45`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                  color:col,fontWeight:700}}>{label}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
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
      style={{width:"100%",padding:"0.85rem",background:pal.sage,border:"none",
        borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
        fontSize:"1.05rem",fontWeight:700,cursor:"pointer"}}>
      Frame 4: roll the take t couldn't cut →
    </motion.button>
  </motion.div>}

  {/* ── FRAME 4: t rolling, frame by frame, around the circle ───────────────── */}
  {step>=3&&<motion.div ref={step===3?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate(pal.sage,"Rolling: t draws what take 2 couldn't")}

    <div style={{...card(pal.sage),marginBottom:"0.8rem"}}>
      <div style={{background:dark
        ?"linear-gradient(135deg,#0c1a12,#1a3020)"
        :"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.72rem 1.1rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
            color:"rgba(255,255,255,0.55)",marginBottom:"0.1rem"}}>
            the same circle as x²+y²=1, without breaking
          </div>
          {/* This is the first parametrisation the module writes down and the
              answer to the take that had to be cut, so it is at hero size
              rather than header-strip size. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
            color:"#fff",fontWeight:800,lineHeight:1.25,letterSpacing:"-0.01em"}}>
            x(t) = cos(t) &nbsp;&nbsp; y(t) = sin(t)
          </div>
        </div>
        <div style={{textAlign:"center",padding:"0.28rem 0.65rem",
          borderRadius:8,background:"rgba(255,255,255,0.1)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
            color:"rgba(255,255,255,0.55)",marginBottom:"0.05rem"}}>frame t</div>
          <motion.div key={circT.toFixed(1)} initial={{scale:1.18}} animate={{scale:1}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
              color:"#fff",fontWeight:800}}>{circT.toFixed(2)}</motion.div>
        </div>
      </div>

      <div style={{background:dark?"#0e1208":"#f4faf6"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <Axes ox={cx} oy={cy} W={W} H={H} sx={R} sy={R} dark={dark}/>
          <polyline points={circlePts} fill="none" stroke={pal.sage} strokeWidth={1.5} opacity={0.13}/>
          {circT>0&&<polyline points={drawnPts} fill="none" stroke={pal.sage} strokeWidth={3.5} opacity={0.92}/>}
          {circPlaying&&<>
            <line x1={cptX} y1={cptY} x2={cptX} y2={cy}
              stroke={pal.warm} strokeWidth={1.8} strokeDasharray="5,3" opacity={0.6}/>
            <line x1={cptX} y1={cptY} x2={cx} y2={cptY}
              stroke="#7050d0" strokeWidth={1.8} strokeDasharray="5,3" opacity={0.6}/>
            <circle cx={cptX} cy={cy} r={5} fill={pal.warm}/>
            {/* These two are the live values the whole animation exists to be
                watched for, so they are set clear of the 12px axis-number
                floor. */}
            <text x={cptX} y={cy+18} fontSize={16} fontFamily="DM Mono"
              fill={pal.warm} textAnchor="middle" fontWeight={700}>x={cxVal}</text>
            <circle cx={cx} cy={cptY} r={5} fill="#7050d0"/>
            <text x={cx-9} y={cptY+5} fontSize={16} fontFamily="DM Mono"
              fill="#7050d0" textAnchor="end" fontWeight={700}>y={cyVal}</text>
          </>}
          {circT>0&&circT<Math.PI*2&&<>
            <circle cx={cptX} cy={cptY} r={11} fill={pal.sage} opacity={0.12}/>
            <circle cx={cptX} cy={cptY} r={7} fill={pal.sage}
              stroke={dark?"#0e1208":"#f4faf6"} strokeWidth={2.5}/>
          </>}
          {circDone&&<>
            <polyline points={circlePts} fill="none" stroke={pal.sage} strokeWidth={3.5} opacity={0.92}/>
            <text x={cx} y={H-7} fontSize={12} fontFamily="DM Mono"
              fill={pal.sage} textAnchor="middle" fontWeight={700}>
              ✓ t: 0 → 2π · full circle · no splitting
            </text>
          </>}
        </svg>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
        borderTop:`1px solid ${pal.sage}22`}}>
        {[
          {col:pal.warm,label:"x = cos(t)",val:circT>0?cxVal:"·"},
          {col:"#7050d0",label:"y = sin(t)",val:circT>0?cyVal:"·"},
        ].map(({col,label,val})=>(
          <div key={label} style={{padding:"0.48rem 0.9rem",textAlign:"center",
            background:dark?`${col}10`:`${col}07`,
            borderRight:col===pal.warm?`1px solid ${pal.sage}20`:"none"}}>
            {/* The readout strip for the two equations the slide has just
                introduced: the label sits at the caption floor and the value
                at live-value size, so neither is the smallest thing in its
                own card. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
              color:col,fontWeight:700,marginBottom:"0.1rem"}}>{label}</div>
            <motion.div key={val} initial={{scale:1.14}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                color:col,fontWeight:800,lineHeight:1.15}}>{val}</motion.div>
          </div>
        ))}
      </div>

      <div style={{padding:"0.58rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.sage}20`}}>
        <div style={{display:"flex",gap:"0.65rem",alignItems:"center",marginBottom:"0.4rem"}}>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            onClick={startCirc} disabled={circPlaying}
            style={{padding:"0.4rem 1rem",borderRadius:8,border:"none",
              cursor:circPlaying?"default":"pointer",
              background:circPlaying?"rgba(128,128,128,0.18)":pal.sage,
              color:circPlaying?pal.ink2:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700,flexShrink:0}}>
            {circPlaying?"…":circDone?"↺ replay reel":"▶ roll film"}
          </motion.button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.5}}>
            {!circPlaying&&!circDone&&"Any frame, any order."}
            {circPlaying&&`t=${circT.toFixed(2)} → (${cxVal}, ${cyVal})`}
            {circDone&&"One t, one point. Every time."}
          </div>
        </div>
        <TScrub dark={dark} value={circT} min={0} max={Math.PI*2} step={0.01} accent={pal.sage} pulse
          onDragStart={()=>{setCircPlaying(false)}}
          onChange={v=>{setCircT(v);setCircDone(v>=Math.PI*2-0.005)}}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={pal.sage}>Drag t</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.sageT,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",padding:"0.2rem 0.7rem",borderRadius:8}}>t = {circT.toFixed(2)}</span>
        </div>
      </div>
    </div>

    <motion.button
      whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.sand}40`}} whileTap={{scale:0.97}}
      onClick={()=>goStep(4)}
      style={{width:"100%",padding:"0.85rem",background:pal.sand,border:"none",
        borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
        fontSize:"1.05rem",fontWeight:700,cursor:"pointer"}}>
      Frame 5: the reel, out in the world →
    </motion.button>
  </motion.div>}

  {/* ── FRAME 5: the reel, real-world examples as small frames ─────────────── */}
  {step>=4&&<motion.div ref={step===4?stepRef:null}
    initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
    style={{marginBottom:"1rem"}}>

    {slate(pal.sand,"The reel: t is already running everywhere")}

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
      gap:"0.6rem",marginBottom:"0.9rem"}}>
      {[
        {col:pal.warm, icon:"🚀",label:"Physics",
         text:"x(t)=v₀cos(α)·t, y(t)=v₀sin(α)·t−½gt². Cannonball, rocket, satellite: both positions from one clock, t."},
        {col:pal.sage, icon:"🎮",label:"Games & animation",
         text:"Every moving object has x(t) and y(t). t is the frame number divided by frame rate."},
        {col:"#7050d0",icon:"🪐",label:"Orbital mechanics",
         text:"x=a·cos(t), y=b·sin(t). Compact and exact. Try writing a planetary orbit as y=f(x): you can't."},
        {col:"#c04000",icon:"🤖",label:"Robotics & design",
         text:"Bézier splines, robot arm trajectories, camera rails. Parametric, all of it."},
      ].map(({col,icon,label,text},i)=>(
        <motion.div key={label} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
          transition={{delay:0.06*i,type:"spring",stiffness:280}}
          style={{borderRadius:12,padding:"0.5rem 0.5rem 0.6rem",
          background:dark?"#0c0a08":"#f4efe6",border:`1px solid ${pal.bdr}`}}>
          <div style={{padding:"0 4px",marginBottom:"0.3rem"}}>
            <ParSprockets dark={dark}/>
          </div>
          <div style={{borderRadius:8,padding:"0.7rem 0.6rem",
            background:dark?`${col}14`:`${col}0a`,border:`1.5px solid ${col}40`,height:"100%"}}>
            <div style={{fontSize:"1.3rem",marginBottom:"0.3rem"}}>{icon}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
              color:col,fontWeight:700,marginBottom:"0.3rem"}}>{label}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:pal.ink,lineHeight:1.62}}>{text}</div>
          </div>
        </motion.div>
      ))}
    </div>

    {/* The prompt states the ONE test the five frames above establish,
        whether a third variable drives both coordinates, as its own
        emphasised line, so the question names the criterion it is actually
        testing instead of leaving the options to carry all the weight. */}
    <MCQ dark={dark}
      topic="Spotting the third variable"
      /* trap: one distractor draws the identical circle to the winner and is
         still not parametric, which is the whole point. */
      flavour="trap"
      bridge="Five frames to say one thing: a journey needs a driver that is neither x nor y. Everything below is notation, and the driver is either written into it or it is not."
      coachTip="Identical circles can come out of equations built on completely different plans, so read what each line does with its letters, not what it would draw."
      q={<>
        <div style={{fontSize:"1.35rem",fontWeight:600,color:pal.ink,lineHeight:1.55,marginBottom:"0.45rem"}}>
          One of these is a journey. Three are shapes.
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>
          Which one has a <b style={{color:pal.warmT}}>third variable driving both coordinates</b>?
        </div>
      </>}
      /* Option balance: every option describes its own form, the correct one
         included. An annotation restating the criterion the prompt asks for
         would answer the question on the reader's behalf; as written, the
         reader still has to notice that the letter doing the driving is a
         third one. */
      options={[
        "x(t) = cos(t), y(t) = sin(t) : two equations, written separately",
        "y = x² : height as a function of position",
        "x² + y² = 1 : shape defined implicitly",
        "y = 2x + 1 : a linear function",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sand} items={[
          { term:"x(t), y(t)", does:"Brings in a third letter", note:"t is neither x nor y, and it tells both of them where to go" },
          { term:"The other three", does:"Tie x and y to each other", note:"no letter left over to play the clock" },
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Why the picture cannot decide it">
          <strong>x²+y²=1</strong> draws the very same circle as the winner and still is not parametric.
          Same picture, different plan. The test is the form of the equations, never the drawing they end up making.
        </ExNote>
      </>}
      takeaway={<>Parametric is not a kind of curve, it is a way of writing one. Any curve can be written this way, and some curves can be written no other way.</>}
      hint="Count the letters. Three of these get by on two. One needs a third, and the third one is the driver."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.88rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        <strong style={{color:pal.warmT}}>A parametric equation is a journey, not a shape.</strong>{" "}
        t is the clock, x(t) and y(t) say where you are at each tick, and the curve
        is the trail left behind.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="t = parameter · x(t) y(t) · motion not shape · any curve"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </motion.div>}

  </>
}

// ── S2: Reading parametric equations, t as time ──────────────────────────────
function Par_S2({next,dark}){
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

  // x(t) and y(t) mini-graphs
  const xPts=Array.from({length:100},(_,i)=>{
    const tt=i/99*Math.PI*2
    const gx=RX+(tt/(Math.PI*2))*RW
    const gy=(RH/2+4)-Math.cos(tt)*(RH/2-6)
    return`${gx.toFixed(1)},${gy.toFixed(1)}`
  }).join(" ")
  const yPts=Array.from({length:100},(_,i)=>{
    const tt=i/99*Math.PI*2
    const gx=RX+(tt/(Math.PI*2))*RW
    const gy=(RH/2+4+RH+10)-Math.sin(tt)*(RH/2-6)
    return`${gx.toFixed(1)},${gy.toFixed(1)}`
  }).join(" ")
  const tFrac=t/(Math.PI*2)
  const xDotGx=RX+tFrac*RW, xDotGy=(RH/2+4)-Math.cos(t)*(RH/2-6)
  const yDotGx=RX+tFrac*RW, yDotGy=(RH/2+4+RH+10)-Math.sin(t)*(RH/2-6)

  return <>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Watch t drive x and y at the same moment. That is the whole trick, there is no second one."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">The Parameter t</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          t is the hidden clock. x and y are its projections.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          One point goes round a circle. Its <strong style={{color:pal.warmT}}>x</strong> swings
          as a cosine, its <strong style={{color:"#7050d0"}}>y</strong> swings as a sine, and
          both answer to the same t: the angle of rotation.
        </div>
      </div>
    </motion.div>

    {/* This slide is about one pair of equations, so they are the biggest
        thing on it, with the live t sitting inside them and the pair of
        coordinates they produce right underneath, in the same colours as the
        two projections in the graph. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{display:"flex",justifyContent:"center",flexWrap:"wrap",
        gap:"0.3rem 1.4rem",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
        fontWeight:700,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        <span>x = cos(<span style={{color:pal.sageT,fontWeight:800}}>{t.toFixed(2)}</span>)</span>
        <span>y = sin(<span style={{color:pal.sageT,fontWeight:800}}>{t.toFixed(2)}</span>)</span>
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink2,marginTop:"0.35rem"}}>
        ( <span style={{color:pal.warmT}}>{x.toFixed(2)}</span>
        {", "}
        <span style={{color:"#7050d0"}}>{y.toFixed(2)}</span> )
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
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",
            color:"rgba(255,255,255,0.5)",marginBottom:"0.2rem"}}>unit circle</div>
          {/* The equations are this card's subject and t is the value the
              reader watches, so neither is set smaller than the chrome around
              them. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
            color:"#fff",fontWeight:700}}>x = cos(t)   y = sin(t)</div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:"rgba(255,255,255,0.6)",marginBottom:"0.1rem"}}>t</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",color:"#fff",fontWeight:800,lineHeight:1.1}}>{t.toFixed(2)}</div>
        </div>
      </div>

      {/* SVG: circle left + x(t)/y(t) graphs right */}
      <div style={{background:dark?"#0e1208":"#f2f8f0",padding:"0.5rem 0.6rem"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* ── Circle (left) ── */}
          {/* Axes bounded at the divider, so the frame stays inside the
              circle's own panel and never runs under the x(t)/y(t)
              graphs. */}
          <Axes ox={ox} oy={oy} W={RX-6} H={H} sx={sc} sy={sc} dark={dark}/>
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
          <circle cx={px(x)} cy={oy} r={4} fill={pal.warm}/>
          <text x={Math.max(34,Math.min(122,px(x)))} y={oy+17} fontSize={14} fontFamily="DM Mono"
            fill={pal.warm} textAnchor="middle" fontWeight={700}>x={x.toFixed(2)}</text>
          {/* y label on axis */}
          <circle cx={ox} cy={py(y)} r={4} fill="#7050d0"/>
          <text x={ox-6} y={py(y)+5} fontSize={14} fontFamily="DM Mono"
            fill="#7050d0" textAnchor="end" fontWeight={700}>y={y.toFixed(2)}</text>

          {/* ── Divider ── */}
          <line x1={RX-6} y1={10} x2={RX-6} y2={H-10}
            stroke="rgba(128,128,128,0.12)" strokeWidth={1}/>

          {/* ── x(t) graph ── */}
          {/* A label that carries meaning sits at the 13px floor. */}
          <text x={RX} y={14} fontSize={13} fontFamily="DM Mono"
            fill={pal.warm} fontWeight={700}>x(t) = cos(t)</text>
          <line x1={RX} y1={RH/2+4} x2={RX+RW} y2={RH/2+4}
            stroke="rgba(128,128,128,0.18)" strokeWidth={1}/>
          <polyline points={xPts} fill="none" stroke={pal.warm} strokeWidth={2} opacity={0.8}/>
          <circle cx={xDotGx} cy={xDotGy} r={5} fill={pal.warm}
            stroke={dark?"#0e1208":"#f2f8f0"} strokeWidth={2}/>
          {/* Vertical cursor */}
          <line x1={xDotGx} y1={4} x2={xDotGx} y2={RH+4}
            stroke={pal.warm} strokeWidth={1} strokeDasharray="3,3" opacity={0.45}/>

          {/* ── y(t) graph ── */}
          <text x={RX} y={RH+18} fontSize={13} fontFamily="DM Mono"
            fill="#7050d0" fontWeight={700}>y(t) = sin(t)</text>
          <line x1={RX} y1={RH/2+4+RH+10} x2={RX+RW} y2={RH/2+4+RH+10}
            stroke="rgba(128,128,128,0.18)" strokeWidth={1}/>
          <polyline points={yPts} fill="none" stroke="#7050d0" strokeWidth={2} opacity={0.8}/>
          <circle cx={yDotGx} cy={yDotGy} r={5} fill="#7050d0"
            stroke={dark?"#0e1208":"#f2f8f0"} strokeWidth={2}/>
          <line x1={yDotGx} y1={RH+14} x2={yDotGx} y2={H-8}
            stroke="#7050d0" strokeWidth={1} strokeDasharray="3,3" opacity={0.45}/>
        </svg>
      </div>

      {/* Info strip */}
      <div style={{padding:"0.7rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${pal.sage}22`,
        display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem"}}>
        {[
          {col:pal.sage,  label:"point",val:`(${x.toFixed(2)}, ${y.toFixed(2)})`},
          {col:pal.warm,  label:"x = cos(t)",val:x.toFixed(3)},
          {col:"#7050d0", label:"y = sin(t)",val:y.toFixed(3)},
        ].map(({col,label,val})=>(
          <div key={label} style={{textAlign:"center",padding:"0.35rem 0.4rem",
            borderRadius:8,background:dark?`${col}15`:`${col}0a`,
            border:`1px solid ${col}33`}}>
            {/* Three live readouts the slide asks the reader to watch move
                together, so each label is readable beside its own value. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:col,fontWeight:700,marginBottom:"0.08rem"}}>{label}</div>
            <motion.div key={val} initial={{scale:1.15}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                color:col,fontWeight:800,lineHeight:1.2}}>{val}</motion.div>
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
            style={{padding:"0.4rem 1rem",borderRadius:8,border:"none",cursor:"pointer",
              background:pal.sage,color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.85rem",fontWeight:700}}>
            {playing?"⏸ pause":"▶ play"}
          </motion.button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2}}>
            Two waves, a quarter turn apart, tracing one circle.
          </div>
        </div>
        <TScrub dark={dark} value={t} min={0} max={Math.PI*2} step={0.01} accent={pal.sage} pulse
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.5rem"}}>
          <DoPill dark={dark} col={pal.sage}>Drag t</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.sageT,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",padding:"0.2rem 0.7rem",borderRadius:8}}>t = {t.toFixed(2)}</span>
        </div>
        {/* The scrubber's pill says to drag it; this says what dragging it
            settles. */}
        <PlayNote dark={dark} col={pal.sage}
          change="One number, t, and nothing else."
          watch="Three dots move at once: one on the circle, one on each wave."
          proves="A single t fixes x and y together, so the circle is not drawn by a rule linking x to y, it is drawn by a clock."/>
      </div>
    </motion.div>

    {/* This slide's load-bearing result leads, with what it MEANS and when to
        reach for it, because the question below and the one on the
        famous-curves slide both lean on it. */}
    <KeyIdea dark={dark} col={pal.sage} eyebrow="The pair that makes a circle"
      formula={<>x = cos(t)&nbsp;&nbsp;&nbsp;y = sin(t)</>}
      means={<>Two ordinary waves, each perfectly harmless on its own, become a
        <b style={{color:pal.sageT}}> closed loop</b> the moment one drives the horizontal and the
        other drives the vertical. The quarter-turn gap between them is the whole reason
        the point never doubles back: when <b style={{color:pal.warmT}}>x</b> is standing still
        at its extreme, <b style={{color:"#7050d0"}}>y</b> is moving fastest, and the other way round.</>}
      use={<>Any time something goes round: a wheel, an angle, a phase, an oscillation with two
        perpendicular components. Scale them differently and you get an ellipse, speed one of
        them up and you get a Lissajous figure, so this one pair is the seed of the whole slide five.</>}/>

    {/* The reframing that stops parametric form from looking like a second
        spelling of the same curve: the curve is what you see, the
        parametrisation is how it was driven, and they are genuinely different
        pieces of information. Everything below is checkable by hand against
        the pair above, so no new claim is smuggled in. */}
    <div style={{marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.65rem"}}>
        The same circle, driven four different ways.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem"}}>
        {[
          {col:pal.sage, eq:"x=cos t, y=sin t",  note:<>The original. One lap over <b style={{color:pal.sageT}}>t: 0 → 2π</b>, anticlockwise, starting at the right.</>},
          {col:pal.warm, eq:"x=cos 2t, y=sin 2t",note:<>Same circle, <b style={{color:pal.warmT}}>twice the speed</b>. A full lap is done by t = π, and by 2π it has gone round twice.</>},
          {col:"#7050d0",eq:"x=cos t, y=−sin t", note:<>Same circle, <b style={{color:"#7050d0"}}>clockwise</b>. Flipping the sign on y reverses the direction of travel.</>},
          {col:"#c04000",eq:"x=sin t, y=cos t",  note:<>Same circle, <b style={{color:"#c04000"}}>different starting point</b>: at t = 0 this one sits at the top instead of the right.</>},
        ].map(({col,eq,note})=>(
          <div key={eq} style={{borderRadius:12,padding:"0.7rem 0.85rem",
            border:`1.5px solid ${col}55`,background:dark?`${col}0d`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:col,marginBottom:"0.3rem"}}>{eq}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,lineHeight:1.62}}>{note}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.65rem",borderLeft:`5px solid ${pal.sage}`,borderRadius:"0 12px 12px 0",
        padding:"0.7rem 1rem",background:dark?`${pal.sage}14`:`${pal.sage}09`,
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        Four different journeys, one identical trail. A parametric pair therefore carries
        <b style={{color:pal.sageT}}> more information than the curve it draws</b>: speed, direction
        and starting point live in the equations and nowhere in the picture.
      </div>
    </div>

    {/* Key insight prose */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
        How to read a parametric equation
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:0}}>
        {[
          {col:pal.warm,sym:"x = f(t)",desc:"The horizontal position at time t. For the circle: it oscillates left and right as a cosine."},
          {col:"#7050d0",sym:"y = g(t)",desc:"The vertical position at time t. For the circle: it oscillates up and down as a sine."},
          {col:pal.sage, sym:"t ∈ [0, 2π]",desc:"The domain of t tells you how far the curve goes. One full loop: t from 0 to 2π."},
        ].map(({col,sym,desc},i)=>(
          <div key={sym} style={{display:"grid",gridTemplateColumns:"120px 1fr",
            gap:"0.8rem",alignItems:"start",padding:"0.7rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* The three symbols this table exists to name are set larger
                than the prose explaining them, not smaller. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:col,fontWeight:700}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.65}}>{desc}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The pair is the hero of its own question, the given value of t sits
        apart as a chip, and the asked-for thing is the last, emphasised line.
        Pi hands over the actual method, evaluate the two coordinates
        separately, rather than a tease. */}
    <MCQ dark={dark}
      topic="Evaluating at one t"
      accent={pal.sage}
      /* work: plain application of what the scrubber has been doing for the
         reader, with no trick in it, so the banner says so. */
      flavour="work"
      bridge="You have watched the clock hand that point its two coordinates a few hundred times by now. Your turn to be the clock, once, at a quarter turn."
      coachTip="The same t feeds both lines, so a pair that no single t can produce at once is simply not on the curve."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.2,marginBottom:"0.5rem"}}>x = cos(t)&nbsp;&nbsp;&nbsp;y = sin(t)</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["t = π/2","a quarter turn"].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which <b style={{color:pal.sageT}}>point (x, y)</b> does the clock hand you here?
        </div>
      </>}
      /* All four options are bare points. An option carrying its own working
         could be picked on shape alone without evaluating anything, and the
         working belongs in the explanation, which already has it. */
      options={[
        "(0, 1)",
        "(1, 0)",
        "(0, −1)",
        "(1, 1)",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Feed the same t into both: <strong>cos(π/2) = 0</strong> and <strong>sin(π/2) = 1</strong>.</>,
          <>Staple the two answers together and the point is <strong>(0, 1)</strong>, the top of the circle.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="The giveaway option">
          <strong>(1, 1)</strong> is off the circle entirely, because no single t can make cosine and sine
          both equal 1. They never peak together, which is exactly why the point keeps going round
          instead of heading off into the corner.
        </ExNote>
      </>}
      takeaway={<>Evaluating a parametric pair is never harder than evaluating two ordinary functions. One at a time, then staple the two answers together into a point.</>}
      hint="A quarter turn from the right lands you at the top. That is the whole question. If you want it checked, drag t up to about 1.57 and read the two numbers off."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>One t in, one point out, always.</b> That is what makes the
        pair a legitimate description of a curve even when no y = f(x) exists. And since the
        clock can be run fast, backwards, or from a different start, the same trail can come
        from many different pairs.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="x=f(t) y=g(t) · t as angle · one t → one point · many parametrisations, one curve"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


// ── S3: Eliminating the parameter ────────────────────────────────────────────
// The algebra is performed BY the student, one operation at a time, square x,
// square y, add, apply the identity, rather than read off a fixed sequence of
// before/after cards with prev/next arrows. Each tap actually transforms the
// on-screen equation.
function Par_S3({next,dark}){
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

  const card=(col)=>({borderRadius:14,overflow:"hidden",
    border:`2px solid ${col}50`,marginBottom:"0.8rem",
    boxShadow:dark?`0 4px 24px ${col}18`:`0 4px 18px ${col}10`})

  return <>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"t got you here, and now it does not have to stay in the answer."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"} size="1.07rem" track="0.09em">Eliminating the Parameter</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Make t disappear, with your own hands.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          You have x = cos(t) and y = sin(t). You want one equation in x and y alone,
          with no t anywhere. You get exactly one tool:
        </div>
      </div>
    </motion.div>

    {/* The identity IS this slide, so it is the hero rather than a bolded
        phrase inside a sentence. The instruction to tap the four operations
        in order lives in the pill under it and in the locked state of the
        rows themselves, not in a paragraph. */}
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{type:"spring",stiffness:300,damping:20,delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
        color:pal.warmT,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        cos²(t) + sin²(t) = 1
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        marginTop:"0.3rem",marginBottom:"0.7rem"}}>true for every single t</div>
      {/* The hero names the identity; this says WHY it is the tool of choice
          here, which is the one sentence that turns it from a fact into a
          method. */}
      <div style={{maxWidth:520,margin:"0 auto 0.75rem",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.72}}>
        An identity is the only kind of equation you are allowed to use here, because it holds
        for <b style={{color:pal.warmT}}>every</b> t at once. That is exactly what lets you throw
        t away: whatever value it had, the identity was already true of it.
      </div>
      <DoPill dark={dark} col={"#7050d0"} icon="↓" center>Tap in order</DoPill>
    </motion.div>

    {/* Goal diagram: the framing, not the derivation */}
    <div style={{...card(pal.warm)}}>
      <svg viewBox="0 0 300 180" width="100%" style={{display:"block",
        background:dark?"#0e0c08":"#faf8f4"}}>
        {/* Axes */}
        <line x1={22} y1={90} x2={178} y2={90}
          stroke={dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.08)"} strokeWidth={1.5}/>
        <line x1={100} y1={12} x2={100} y2={168}
          stroke={dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.08)"} strokeWidth={1.5}/>
        <text x={173} y={86} fontSize={12} fontFamily="DM Mono"
          fill={dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.22)"}>x</text>
        <text x={104} y={18} fontSize={12} fontFamily="DM Mono"
          fill={dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.22)"}>y</text>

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
            <text x={px} y={106} fontSize={13} fontFamily="DM Mono"
              fill={pal.warm} textAnchor="middle" fontWeight={700}>x=cos(t)</text>
            <text x={82} y={py+4} fontSize={13} fontFamily="DM Mono"
              fill="#7050d0" textAnchor="end" fontWeight={700}>y=sin(t)</text>
            <circle cx={px} cy={py} r={9} fill={pal.warm} opacity={0.12}/>
            <circle cx={px} cy={py} r={7} fill={pal.warm}
              stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={2.5}/>
          </>
        })()}

        {/* Divider */}
        <line x1={196} y1={14} x2={196} y2={166}
          stroke={dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>

        {/* Right panel: the goal, updated as the student completes it */}
        <text x={248} y={38} fontSize={12} fontFamily="DM Mono"
          fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.35)"}
          textAnchor="middle">we know</text>
        <text x={248} y={60} fontSize={13} fontFamily="DM Mono"
          fill={pal.warm} textAnchor="middle" fontWeight={700}>x = cos(t)</text>
        <text x={248} y={78} fontSize={13} fontFamily="DM Mono"
          fill="#7050d0" textAnchor="middle" fontWeight={700}>y = sin(t)</text>

        <line x1={210} y1={94} x2={286} y2={94}
          stroke={dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)"} strokeWidth={1}/>

        <text x={248} y={114} fontSize={12} fontFamily="DM Mono"
          fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.35)"}
          textAnchor="middle">we want</text>
        <text x={248} y={136} fontSize={13} fontFamily="DM Mono"
          fill={simplified?pal.sage:dark?"rgba(255,255,255,0.3)":"rgba(0,0,0,0.28)"}
          textAnchor="middle" fontWeight={700}>{simplified?"x² + y² = 1":"f(x, y) = 0"}</text>
        <text x={248} y={154} fontSize={12} fontFamily="DM Mono"
          fill={pal.sage} textAnchor="middle" opacity={0.7}>{simplified?"✓ solved, no t":"no t"}</text>
      </svg>
    </div>

    {/* ── Interactive builder: the student performs each step ─── */}
    <div style={{marginBottom:"0.3rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.55rem"}}>
        Build the elimination
      </div>
      <OpRow dark={dark} col={pal.warm} label="1 · square x" before="x = cos(t)"
        after="x² = cos²(t)" done={sqX} enabled={!sqX} onClick={doSquareX}/>
      <OpRow dark={dark} col="#7050d0" label="2 · square y" before="y = sin(t)"
        after="y² = sin²(t)" done={sqY} enabled={!sqY} onClick={doSquareY}/>
      <OpRow dark={dark} col={pal.sage} label="3 · add both"
        before={bothSquared?"x² = cos²(t)   +   y² = sin²(t)":"locked: square both first"}
        after="x² + y² = cos²(t) + sin²(t)" done={added} enabled={bothSquared&&!added} onClick={doAdd}/>
      <OpRow dark={dark} col="#c04000" label="4 · apply the identity"
        before={added?"cos²(t) + sin²(t) = 1, always":"locked: add them first"}
        after="x² + y² = 1" done={simplified} enabled={added&&!simplified} onClick={doSimplify}
        doneNote="t is gone. What's left is a plain Cartesian equation: a circle of radius 1. Same curve, completely different way of writing it."/>
    </div>

    {simplified&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* General method */}
      <div style={{margin:"0.9rem 0"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
          Other elimination strategies
        </div>
        {[
          {col:pal.warm,tag:"cos²t + sin²t = 1",desc:"What you just did: square both equations and add. The identity kills t immediately."},
          {col:pal.sage,tag:"Solve one, substitute",desc:"Get t on its own out of x=f(t), then feed it into y=g(t). Only available when f can be undone."},
          {col:"#7050d0",tag:"t already isolated",desc:"If x=t+1, then t=x−1. Substitute directly into y=g(t)."},
        ].map(({col,tag,desc},i)=>(
          <div key={tag} style={{display:"grid",gridTemplateColumns:"180px 1fr",
            gap:"0.8rem",alignItems:"start",padding:"0.65rem 0",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none"}}>
            {/* Each tag names a whole elimination method, and the identity
                one is a formula, so the tags are not set below the prose
                beside them. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:col,fontWeight:700,lineHeight:1.35}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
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
        <div style={{padding:"0.75rem 1.1rem",background:dark?"rgba(192,64,0,0.16)":"rgba(192,64,0,0.09)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:"#c04000",marginBottom:"0.4rem"}}>
            The part that gets skipped
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
            color:pal.ink,lineHeight:1.3}}>
            Killing t can hand you back a bigger curve than you started with.
          </div>
        </div>
        <div style={{padding:"0.85rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.55rem",
            marginBottom:"0.75rem"}}>
            <div style={{borderRadius:12,padding:"0.75rem 0.9rem",border:`2px solid ${pal.sage}`,
              background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
                you started with
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>x = sin t,&nbsp; y = sin t</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
                Sine never leaves <b style={{color:pal.sageT}}>[−1, 1]</b>, so the point only ever
                slides back and forth along a short segment.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.75rem 0.9rem",border:"2px solid #c04000",
              background:dark?"rgba(192,64,0,0.12)":"rgba(192,64,0,0.07)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:"#c04000",marginBottom:"0.3rem"}}>
                elimination gives
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
                color:"#c04000",marginBottom:"0.3rem"}}>y = x</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
                An <b style={{color:"#c04000"}}>infinite line</b>, most of which the original point
                never visits. True, and too generous.
              </div>
            </div>
          </div>
          <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>
            The Cartesian equation says which points are <b style={{color:"#c04000"}}>allowed</b>.
            The parametric pair says which points are <b style={{color:pal.sageT}}>actually visited</b>.
            Elimination keeps the first and quietly drops the second.
          </div>
          <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
            fontSize:"1.15rem",color:pal.ink2,lineHeight:1.68}}>
            So a complete answer carries the range with it: <b style={{color:"#c04000"}}>y = x,
            with −1 ≤ x ≤ 1</b>. In the circle you just built nothing was lost, because
            cos and sin between them do reach every point of the full circle as t runs over
            one lap. That is luck of the example, not a rule.
          </div>
        </div>
      </div>

      {/* The pair leads at hero size and the question is its own emphasised
          sentence, rather than setup, instruction and asked-for quantity
          running together in one flat line. */}
      <NumQ dark={dark}
        topic="Radius from the constant"
        accent="#7050d0"
        /* prove: the slide claims square-and-add is elimination's sharpest
           tool, and this is the learner running that claim on a pair the
           slide did not do for them. */
        flavour="prove"
        bridge="You tapped that elimination through four moves and t vanished on the last one. Same four moves here, except somebody has left a 2 sitting in front of both coordinates."
        coachTip="The identity is only worth 1 when the bracket is exactly cos²t + sin²t, so whatever multiplies the coordinates has to sit outside it first."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:"#7050d0",lineHeight:1.2,marginBottom:"0.5rem"}}>x = 2cos(t)&nbsp;&nbsp;&nbsp;y = 2sin(t)</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            Square, add, and use the identity. What does <b style={{color:"#7050d0"}}>x² + y²</b> come out as?
          </div>
        </>}
        answer="4"
        explanation={<>
          <ExSteps dark={dark} accent="#7050d0" steps={[
            <>Square each one on its own: <strong>x² = 4cos²(t)</strong> and <strong>y² = 4sin²(t)</strong>.</>,
            <>Add, and the common factor comes out: <strong>x² + y² = 4(cos²t + sin²t)</strong>.</>,
            <>The bracket is the identity, worth 1, so the whole thing is <strong>4</strong>.</>,
          ]}/>
          <ExNote dark={dark} accent="#7050d0" label="Why 4 and not 2">
            It is a circle of radius <strong>2</strong>, and the radius arrives already squared, because the
            squaring happens before the identity ever gets a look in.
          </ExNote>
        </>}
        /* The takeaway leads with the general form rather than with the rule
           about constants, because the form is the thing worth carrying: once
           x = a·cos t, y = a·sin t gives x² + y² = a², why a arrives squared
           is a footnote to it, not the lesson. */
        takeaway={<>x = a·cos t, y = a·sin t is always the circle x² + y² = a². The a arrives already squared, because you squared before the identity ever got a look in, and that is the whole of it.</>}
        hint="The identity only pays out on exactly cos²t + sin²t, with nothing else attached. So the real job is getting whatever multiplies the coordinates outside that bracket, and the squaring is what decides how big it comes out."
        onAnswer={v=>{if(v){setAns(true)}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
          <b style={{color:pal.sageT}}>x² + y² = 4</b>, a circle of radius 2. An identity is
          parametric elimination's sharpest tool, because it is the one equation that is true
          of every t you might have had. And whatever method you use, check the range of t
          before you call the Cartesian form the answer.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="cos²t+sin²t=1 · square and add · solve for t · substitution · carry the range"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
    </motion.div>}
  </>
}

// ── S4: Calculus, slope and velocity ─────────────────────────────────────────
function Par_S4({next,dark}){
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
  const W=300,H=210,ox=150,oy=105,sx=38,sy=42
  const px2=v=>ox+v*sx, py2=v=>oy-v*sy

  const x=3*Math.cos(t), y=2*Math.sin(t)
  const dxdt=-3*Math.sin(t), dydt=2*Math.cos(t)
  const slope=Math.abs(dxdt)<0.01?null:dydt/dxdt
  const speed=Math.sqrt(dxdt*dxdt+dydt*dydt)
  const slopeStr=slope===null?"undefined":(Math.abs(slope)>20?"very steep":slope.toFixed(2))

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

  return <>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"dy/dx looks impossible here. dy/dt and dx/dt are easy. So divide them and watch what cancels."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#c04000"} size="0.94rem" track="0.12em">Calculus with Parametric Curves</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          How do you find the slope of a parametric curve?
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.85}}>
          With y = f(x) you differentiate and you are done. Here there is no f: x and y
          only ever talk to <b style={{color:"#c04000"}}>t</b>, never to each other. So the
          slope has to be rebuilt out of the two things you <em>can</em> differentiate.
        </div>
      </div>
    </motion.div>

    {/* The chain-rule formula is the hero here, and the live slope sits
        inside it in the same orange as the tangent line in the graph below,
        so the number and the line the reader watches rotate are visibly the
        same thing. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        <span style={{color:"#ff7030"}}>dy/dx</span> = dy/dt ÷ dx/dt
      </div>
      {showSlope&&(
        <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.5rem",marginTop:"0.4rem",
          padding:"0.3rem 0.95rem",borderRadius:12,
          background:dark?"rgba(255,112,48,0.16)":"rgba(255,112,48,0.1)",
          border:"1.5px solid #ff7030"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>right now</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,color:"#ff7030"}}>
            {slope===null?"∞":slope.toFixed(2)}
          </span>
        </div>
      )}
    </motion.div>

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
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(255,112,48,0.14)":"rgba(255,112,48,0.08)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:"#ff7030",marginBottom:"0.4rem"}}>
          Why dividing two derivatives gives a slope
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Let the clock tick once. The tick cancels itself out.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",
          gap:"0.5rem",marginBottom:"0.8rem"}}>
          {[
            {col:pal.warm,  k:"in that tick, it moves right by", v:"(dx/dt) · dt"},
            {col:"#7050d0", k:"and it rises by",                 v:"(dy/dt) · dt"},
          ].map(({col,k,v})=>(
            <div key={k} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{k}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:col}}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{textAlign:"center",marginBottom:"0.75rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
            slope is rise over run, so
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,letterSpacing:"-0.01em"}}>
            <span style={{color:"#ff7030"}}>dy/dx</span> ={" "}
            <span style={{color:"#7050d0"}}>(dy/dt)</span>
            <span style={{color:pal.ink2,opacity:0.55,textDecoration:"line-through"}}>·dt</span>
            {" ÷ "}
            <span style={{color:pal.warmT}}>(dx/dt)</span>
            <span style={{color:pal.ink2,opacity:0.55,textDecoration:"line-through"}}>·dt</span>
          </div>
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
          The two ticks are the same tick, so they divide out and the answer never mentions
          time again. That is the point: <b style={{color:"#ff7030"}}>the slope belongs to the
          curve, not to the journey</b>. Drive the same ellipse twice as fast and both
          derivatives double, while their ratio does not move.
        </div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          It also tells you exactly when the formula breaks. Nothing goes wrong when
          <b style={{color:"#7050d0"}}> dy/dt = 0</b>: the run is fine, the rise is zero,
          the curve is flat there. But when <b style={{color:pal.warmT}}>dx/dt = 0</b> the run
          itself vanishes and there is no ratio to take, which on screen is the moment the
          orange line stands straight up.
        </div>
      </div>
    </div>

    {/* ── Derivation card ── */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
      border:"2px solid rgba(192,64,0,0.4)"}}>

      {/* Build the slope formula: tap each step. Revealed rows keep tracking
          the live t below. */}
      <div style={{background:dark?"rgba(192,64,0,0.08)":"rgba(192,64,0,0.05)",
        padding:"0.85rem 1.1rem",borderBottom:"1px solid rgba(192,64,0,0.15)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
          color:"#c04000",fontWeight:700,textTransform:"uppercase",
          letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
          Build dy/dx yourself, in order
        </div>
        <OpRow dark={dark} col={pal.warm} label="differentiate x" before="x = 3cos(t)"
          after={`dx/dt = −3sin(t) = ${dxdt.toFixed(2)}`} done={showDx} enabled={!showDx} onClick={revDx}/>
        <OpRow dark={dark} col="#7050d0" label="differentiate y" before="y = 2sin(t)"
          after={`dy/dt = 2cos(t) = ${dydt.toFixed(2)}`} done={showDy} enabled={!showDy} onClick={revDy}/>
        {/* The un-done text tracks the unlocked state: once both derivatives
            are revealed and the button reads "Do it", the row shows the
            division waiting to be performed rather than still saying
            locked. */}
        <OpRow dark={dark} col="#c04000" label="divide"
          before={showDx&&showDy?"dy/dt ÷ dx/dt = ?":"locked: differentiate both first"}
          after={`dy/dx = dy/dt ÷ dx/dt = ${slope===null?"undefined (vertical tangent)":slope.toFixed(2)}`}
          done={showSlope} enabled={showDx&&showDy&&!showSlope} onClick={revSlope}
          doneNote="The orange tangent line below rotates as t changes, and its slope is exactly this number, live."/>
      </div>

      {/* ── Animated graph ── */}
      <div style={{background:dark?"#0e0804":"#fef8f4"}}>

        {/* Main ellipse SVG, full width */}
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Faint grid */}
          {[-2,-1,1,2].map(v=>[
            <line key={`gv${v}`} x1={px2(v)} y1={8} x2={px2(v)} y2={H-8}
              stroke="rgba(192,64,0,0.05)" strokeWidth={1}/>,
            <line key={`gh${v}`} x1={12} y1={py2(v)} x2={W-12} y2={py2(v)}
              stroke="rgba(192,64,0,0.05)" strokeWidth={1}/>,
          ])}
          {/* Axes */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sx} sy={sy} dark={dark}/>

          {/* Ellipse */}
          <polyline points={ellipsePts} fill="none"
            stroke="#c04000" strokeWidth={2.5} opacity={0.38}/>

          {/* Tangent line */}
          {/* The tangent is always drawn. Gating it on slope!==null makes the
              line VANISH at exactly the four moments the card above tells the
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

          {/* t label, following the point on the INNER side of it */}
          {/* Pushed outward from a point that reaches x = 264 in a 300-wide
              box, "t=0.00" starts at 276 and runs 26px past the edge. The
              ends of an ellipse are where the reader is most likely to park
              the scrubber, so the label is placed toward the centre, where
              there is always room. */}
          <text
            x={px2(x)+(px2(x)>ox?-12:12)}
            y={py2(y)+(py2(y)<oy?-10:18)}
            fontSize={14} fontFamily="DM Mono" fill="#c04000"
            textAnchor={px2(x)>ox?"end":"start"}
            fontWeight={700} opacity={0.9}>
            t={t.toFixed(2)}
          </text>

          {/* Legend bottom-right */}
          <rect x={W-108} y={H-34} width={100} height={28} rx={6}
            fill={dark?"rgba(0,0,0,0.3)":"rgba(255,255,255,0.7)"}/>
          <line x1={W-100} y1={H-20} x2={W-78} y2={H-20}
            stroke="#ff7030" strokeWidth={2.5} strokeLinecap="round"/>
          {/* A label that carries meaning sits at the 13px floor. */}
          <text x={W-74} y={H-16} fontSize={13} fontFamily="DM Mono"
            fill="#ff7030" fontWeight={700}>tangent</text>
          <line x1={W-100} y1={H-10} x2={W-82} y2={H-10}
            stroke="#40b870" strokeWidth={2.5} strokeLinecap="round"/>
          <text x={W-78} y={H-6} fontSize={13} fontFamily="DM Mono"
            fill="#40b870" fontWeight={700}>velocity</text>
        </svg>

        {/* Three indicators below the graph, as horizontal bars */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",
          gap:0,borderTop:`1px solid rgba(192,64,0,0.12)`}}>
          {[
            {col:pal.warm,   label:"dx/dt", formula:"−3sin(t)",
             val:dxdt, max:3,
             meaning:Math.abs(dxdt)<0.15?"x stops":dxdt>0?"x→ right":"x← left"},
            {col:"#7050d0",  label:"dy/dt", formula:"2cos(t)",
             val:dydt, max:2,
             meaning:Math.abs(dydt)<0.15?"y stops":dydt>0?"y↑ up":"y↓ down"},
            // This card is the tangent line's number, so it wears the tangent
            // line's colour, #ff7030, not the card frame's.
            {col:"#ff7030",  label:"slope", formula:"dy/dx",
             val:slope??0, max:4, isSlope:true,
             meaning:slope===null?"vertical":Math.abs(slope??0)<0.15?"≈ flat":
               (slope??0)>0?"rising":"falling"},
          ].map(({col,label,formula,val,max,meaning,isSlope},i)=>{
            const frac=Math.min(1,Math.abs(val)/max)
            const pct=frac*100
            return<div key={label} style={{
              padding:"0.6rem 0.75rem",
              borderRight:i<2?`1px solid rgba(192,64,0,0.1)`:"none",
              background:dark?`${col}09`:`${col}06`}}>
              {/* Label + value */}
              <div style={{display:"flex",justifyContent:"space-between",
                alignItems:"baseline",marginBottom:"0.3rem"}}>
                {/* This strip is the slide's live instrument panel, so its
                    labels and captions sit at the readable floor too, not
                    only the number. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                  color:col,fontWeight:700}}>{label}</div>
                <motion.div key={(isSlope?slope??0:val).toFixed(1)}
                  initial={{scale:1.2}} animate={{scale:1}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
                    color:col,fontWeight:800}}>
                  {slope===null&&isSlope?"∞":(isSlope?slope??0:val).toFixed(2)}
                </motion.div>
              </div>
              {/* Bar */}
              <div style={{height:6,borderRadius:3,marginBottom:"0.28rem",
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
                  borderRadius:3,
                  opacity:0.8,
                  transition:"all 0.04s linear"}}/>
              </div>
              {/* Formula + meaning */}
              <div style={{display:"flex",justifyContent:"space-between"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                  color:col,opacity:0.7}}>{formula}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",
                  color:col,fontWeight:700}}>{meaning}</div>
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
            style={{padding:"0.38rem 0.9rem",borderRadius:8,border:"none",
              cursor:"pointer",background:"#c04000",color:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,flexShrink:0}}>
            {/* A bare glyph is not a label, so the button says what it
                does. */}
            {playing?"⏸ pause":"▶ play"}
          </motion.button>
          {/* The formula list below calls speed the length of the green
              vector, so the number sits here in the arrow's own colour and
              visibly peaks where the arrow is longest. Renaming the two
              colours the SVG legend already names would add nothing. */}
          <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
            <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.45rem",
              padding:"0.24rem 0.75rem",borderRadius:10,
              background:dark?"rgba(64,184,112,0.16)":"rgba(64,184,112,0.1)",
              border:"1.5px solid #40b870"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:"#40b870"}}>speed</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,color:"#40b870"}}>
                {speed.toFixed(2)}
              </span>
            </div>
            {slope===null&&<span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
              color:"#ff7030",fontWeight:700}}>dx/dt = 0: vertical tangent here.</span>}
          </div>
        </div>
        <TScrub dark={dark} value={t} min={0} max={Math.PI*2} step={0.01} accent="#c04000" pulse
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={"#c04000"}>Drag t</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:"#c04000",
            background:dark?"rgba(192,64,0,0.18)":"rgba(192,64,0,0.1)",padding:"0.2rem 0.7rem",borderRadius:8}}>t = {t.toFixed(2)}</span>
        </div>
        {/* Two things are proved here at once: the tangent line is the ratio
            of the two bars, and the green speed number is not constant. The
            second is what the Bezier question on the applications slide
            depends on. */}
        <PlayNote dark={dark} col={"#c04000"}
          change="t, the clock driving the point round the ellipse."
          watch="The two bars, the orange line's tilt, and the green speed number."
          proves="The slope is the ratio of the bars, and it blows up exactly when the orange bar hits zero. Meanwhile the speed keeps changing, so equal steps of t are not equal steps of distance."/>
      </div>
    </div>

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
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        marginBottom:"0.55rem"}}>The three things calculus asks of a moving point</div>
      <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
        All three of these are built out of the same two numbers,{" "}
        <b style={{color:"#ff7030"}}>dx/dt</b> and <b style={{color:"#40b870"}}>dy/dt</b>. Get
        those and the rest is arithmetic: divide them for direction, Pythagoras them for speed,
        integrate the speed for distance. One pair of derivatives, three answers.
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {col:"#ff7030",sym:"dy/dx = (dy/dt) / (dx/dt)",what:"which way it is pointing",
           desc:<>The slope of the curve at any t, and the one quantity here that is
             <b style={{color:"#ff7030"}}> blind to the speed</b>. Undefined exactly when dx/dt = 0,
             which is the vertical tangent you can park the scrubber on.</>},
          {col:"#40b870",sym:"speed = √( (dx/dt)² + (dy/dt)² )",what:"how fast it is going",
           desc:<>Pythagoras on the two components of the velocity: the length of the green arrow,
             and the green number. It is <b style={{color:"#40b870"}}>constant only by accident</b>,
             and on this ellipse it plainly is not.</>},
          {col:"#c080f0",sym:"arc length = ∫ speed dt",what:"how far it has actually gone",
           desc:<>Add up speed × time over the whole run. This is where parametric form earns its
             keep: <b style={{color:"#c080f0"}}>arc length is nearly always impossible in y = f(x)
             form</b> and routine here, because both components are already functions of one
             variable you can integrate over.</>},
        ].map(({col,sym,what,desc})=>(
          <div key={sym} style={{borderRadius:12,padding:"0.75rem 0.95rem",
            border:`1.5px solid ${col}44`,borderLeft:`5px solid ${col}`,
            background:dark?`${col}0c`:`${col}07`}}>
            <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.5rem 0.8rem",
              marginBottom:"0.3rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:col,fontWeight:800}}>{sym}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",
                color:pal.ink2,fontStyle:"italic"}}>{what}</div>
            </div>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.68}}>{desc}</div>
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
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(64,184,112,0.14)":"rgba(64,184,112,0.08)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:"#40b870",marginBottom:"0.4rem"}}>
          What t is not
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Halfway through t is not halfway along the curve.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          Distance covered is speed × time, and you have just watched the speed
          <b style={{color:"#40b870"}}> rise and fall</b> while t advanced at a perfectly even
          rate. So a tick of t near the flat ends of the ellipse buys a lot of curve, and a tick
          near the top buys much less.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem"}}>
          {[
            {col:"#c04000",h:"t measures",b:"progress through the equations. It is whatever variable you chose to write the curve with."},
            {col:"#40b870",h:"arc length measures",b:"progress along the curve itself. The only parametrisation where the two agree is the one with speed exactly 1."},
          ].map(({col,h,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.7rem",paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          Rewriting a curve so that its parameter finally does measure distance is called
          <b style={{color:"#40b870"}}> arc-length reparametrisation</b>, and animators reach for
          it whenever an object following a path must not appear to speed up and slow down on its own.
        </div>
      </div>
    </div>

    {/* The curve leads at hero size, the value of t is a chip, and all four
        options have the same shape: an expression for dy/dx and what it gives
        at t = 2. The three wrong ones are real mistakes, the ratio inverted,
        the ratio not taken at all, and the division only half done, so the
        pick tests the reasoning rather than the reading. */}
    <MCQ dark={dark}
      topic="Slope of a curve with no f"
      accent={"#ff7030"}
      /* work: the chain-rule split has just been derived and drawn, and this
         is the first curve the reader has to run it on unaided. */
      flavour="work"
      bridge="That ellipse never once told you y in terms of x, and you got its slope out of it anyway. Now a curve with no picture attached and no tangent line to peek at."
      coachTip="Neither coordinate is written against the other here, only against t, so a slope has to be assembled out of two separate rates."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:"#c04000",lineHeight:1.2,marginBottom:"0.5rem"}}>x = t²&nbsp;&nbsp;&nbsp;y = t³</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["at t = 2","no y = f(x) needed"].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          What is <b style={{color:"#ff7030"}}>dy/dx</b>?
        </div>
      </>}
      options={[
        "3t/2, so 3 at t = 2",
        "2/(3t), so 1/3 at t = 2",
        "t², so 4 at t = 2",
        "3t²/2, so 6 at t = 2",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#ff7030"} steps={[
          <>Differentiate each coordinate against t on its own: <strong>dx/dt = 2t</strong> and <strong>dy/dt = 3t²</strong>.</>,
          <>Divide rise by run: <strong>dy/dx = 3t² ÷ 2t = 3t/2</strong>.</>,
          <>At t = 2 that is <strong>3</strong>.</>,
        ]}/>
        {/* 3t²/2 comes from dividing dy/dt by the 2 in dx/dt and leaving the
            t behind, which is the division half done rather than a confusion
            about which variable was differentiated. */}
        <ExNote dark={dark} accent={"#ff7030"} label="The tempting wrong answer">
          <strong>3t²/2</strong> is the division half done: <strong>3t²</strong> divided by the 2 in dx/dt,
          with the t left sitting underneath unused.
        </ExNote>
      </>}
      takeaway={<>You never need to eliminate t to do calculus on a parametric curve. Differentiate the two coordinates separately, divide, and the parameter falls out of the answer by itself.</>}
      hint="Two easy derivatives, and then the only decision in the whole question: which of them goes underneath. Rise over run, same as it always was. Two of the wrong options are that one decision going wrong."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>dy/dx = 3.</b> One hard derivative became two easy ones and a
        division, and the tick of the clock cancelled itself out on the way. The same trick is
        why speed and arc length are reachable here: everything you want about the curve is built
        out of dx/dt and dy/dt.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="dy/dx=(dy/dt)/(dx/dt) · the dt cancels · dx/dt=0 → vertical · speed=|v| · t ≠ distance"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S5: Famous curves ─────────────────────────────────────────────────────────
function Par_S5({next,dark}){
  const pal=P(dark)
  const[curve,setCurve]=useState("lissajous")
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
      col:pal.warm,label:"Lissajous",
      period:Math.PI*2,periodLabel:"2π",sc:80,
      x:t=>Math.sin(3*t), y:t=>Math.sin(2*t+Math.PI/4),
      eq:"x=sin(3t)   y=sin(2t+π/4)",
      named:"Jules Antoine Lissajous, 1857",
      key:"The ratio of the two frequencies, here 3:2, is what fixes the shape.",
      story:"These figures appear on oscilloscopes when two sine waves are fed to the x and y axes. Engineers use them to compare signal frequencies.",
      real:"Used in oscilloscopes, signal analysis, and the design of the Jules Verne moon rocket trajectory."
    },
    rose:{
      col:pal.sage,label:"Rose curve",
      // The rose closes at π, not 2π: r = cos(3t) with an odd number of
      // petals finishes the whole flower by t = π and then retraces it. The
      // dot comes home to the start ring at t = π, so a chip naming 2π would
      // refuse to light at the one moment on this slide the learner is being
      // asked to trust, and π is also the honest number for the closure rule
      // taught two cards below.
      period:Math.PI,periodLabel:"π",sc:80,
      x:t=>Math.cos(3*t)*Math.cos(t), y:t=>Math.cos(3*t)*Math.sin(t),
      eq:"x=cos(3t)cos(t)   y=cos(3t)sin(t)",
      named:"Named rhodonea by Guido Grandi, 1723",
      key:"n petals when n is odd, 2n petals when n is even. Here n = 3, so three petals.",
      story:"It is the polar curve r = cos(nθ) written out parametrically, which is why the pattern from the polar slide is already visible in it: a radius that rises and falls while the angle turns.",
      real:"Appears in antenna radiation patterns, petal-shaped solar panels, and gear tooth profiles."
    },
    hypotrochoid:{
      col:"#7050d0",label:"Spirograph",
      period:Math.PI*6,periodLabel:"6π",sc:15,
      x:t=>(7-3)*Math.cos(t)+2*Math.cos((7-3)/3*t),
      y:t=>(7-3)*Math.sin(t)-2*Math.sin((7-3)/3*t),
      eq:"x=(R−r)cos(t)+d·cos((R−r)/r·t)",
      named:"A hypotrochoid, and the whole of the Spirograph toy",
      key:"The path of one point on a small circle rolling inside a large one.",
      story:"R=7, r=3, d=2 here. Change any one of the three and the shape transforms completely, which is exactly what swapping the plastic wheels does.",
      real:"Spirograph art, gear systems, pantograph mechanisms, and the path of planets in Ptolemy's epicycle model."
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

  return <>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Three famous curves, and every one of them is two lines of sine and cosine."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage} size="1.07rem" track="0.09em">Famous Curves</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Three curves worth knowing by name, and none of them is complicated.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          Each one is <b style={{color:"#c03030"}}>impossible to write as y = f(x)</b>: they all
          cross themselves, and a function is not allowed to. In parametric form each is
          <b style={{color:pal.sageT}}> two short lines of sine and cosine</b>, and the curve draws
          itself as t advances.
        </div>
      </div>
    </motion.div>

    {/* Three toggle buttons */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {Object.entries(curves).map(([key,{col,label}])=>(
        <motion.button key={key} whileHover={{y:-1}} whileTap={{scale:0.97}}
          onClick={()=>{setCurve(key);setT(0)}}
          style={{flex:1,padding:"0.55rem 0.3rem",borderRadius:11,cursor:"pointer",
            background:curve===key?col:dark?`${col}12`:`${col}09`,
            border:`2px solid ${curve===key?col:`${col}44`}`,
            color:curve===key?"#fff":col,
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
            transition:"all 0.2s",boxShadow:curve===key?`0 4px 16px ${col}44`:"none"}}>
          {label}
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
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
          color:cv.col,fontWeight:700,textTransform:"uppercase",
          letterSpacing:"0.1em",marginBottom:"0.3rem"}}>equation</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
          color:cv.col,fontWeight:800,lineHeight:1.35,letterSpacing:"-0.01em"}}>{cv.eq}</div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e0c08":"#fafaf6",padding:"0.3rem"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Axes: each curve carries its own scale, and the frame is what
              shows that the spirograph is six units wide where the Lissajous
              figure is barely one. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={cv.sc} sy={cv.sc} dark={dark}/>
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
            <text x={startPx} y={startPy-16} fontSize={13} fontFamily="DM Mono"
              fill={cv.col} textAnchor="middle" fontWeight={700}
              opacity={atStart?1:0.7}>{atStart?"back to start":"start · t=0"}</text>
          </>}
          {/* Moving dot */}
          {cx>4&&cx<W-4&&cy2>4&&cy2<H-4&&<>
            <circle cx={cx} cy={cy2} r={12} fill={cv.col} opacity={0.1}/>
            <circle cx={cx} cy={cy2} r={7} fill={cv.col}
              stroke={dark?"#0e0c08":"#fafaf6"} strokeWidth={2.5}/>
          </>}
        </svg>
      </div>

      {/* Controls: drive t yourself instead of only watching it trace */}
      <div style={{padding:"0.55rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${cv.col}22`}}>
        <div style={{display:"flex",gap:"0.65rem",alignItems:"center",marginBottom:"0.4rem"}}>
          <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{padding:"0.38rem 0.9rem",borderRadius:8,border:"none",cursor:"pointer",
              background:cv.col,color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.85rem",fontWeight:700,flexShrink:0}}>
            {playing?"⏸ pause":"▶ play"}
          </motion.button>
          {/* The closing chip names the exact t the dot returns home at, and
              lights up the moment it does. */}
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            padding:"0.26rem 0.8rem",borderRadius:10,
            border:`1.5px solid ${atStart?cv.col:pal.bdr}`,
            background:atStart?(dark?`${cv.col}26`:`${cv.col}14`):"transparent",
            fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
            color:atStart?cv.col:pal.ink2,transition:"all 0.2s"}}>
            {atStart?"✓ closed":`closes at t = ${cv.periodLabel}`}
          </div>
        </div>
        <TScrub dark={dark} value={tMod} min={0} max={cv.period} step={0.01} accent={cv.col} pulse
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={cv.col}>Drag t</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:cv.col,
            background:dark?`${cv.col}22`:`${cv.col}14`,padding:"0.2rem 0.7rem",borderRadius:8}}>t = {tMod.toFixed(2)}</span>
        </div>
        {/* Three curves to flip between, and a line saying what the flipping
            is for. */}
        <PlayNote dark={dark} col={cv.col}
          change="The curve, and where t sits on its run."
          watch="The ringed start point, and the chip beside the play button."
          proves="All three are two lines of sine and cosine, and all three come home to the ring at a t you can name in advance."/>
      </div>

      {/* Story + real world */}
      {/* Three zones per curve instead of a four-line block of uniform prose:
          who named it, the one fact that governs the shape at hero weight,
          and the rest under it. */}
      <div style={{borderTop:`1px solid ${cv.col}22`}}>
        <div style={{padding:"0.8rem 1.2rem",borderBottom:`1px solid ${cv.col}15`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
            color:cv.col,fontWeight:700,textTransform:"uppercase",
            letterSpacing:"0.1em",marginBottom:"0.4rem"}}>{cv.named}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.45rem"}}>{cv.key}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.8}}>{cv.story}</div>
        </div>
        <div style={{padding:"0.8rem 1.2rem",background:dark?`${cv.col}07`:`${cv.col}04`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
            color:cv.col,fontWeight:700,textTransform:"uppercase",
            letterSpacing:"0.1em",marginBottom:"0.4rem"}}>Where it appears</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.75,fontStyle:"italic"}}>{cv.real}</div>
        </div>
      </div>
    </motion.div>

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
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
          When does a curve close?
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Two clocks, and the question of whether they ever chime together again.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.75rem"}}>
          A curve closes when the point returns to where it started <em>and</em> is heading the
          same way. For x and y both built from sines, that means each coordinate must have
          finished a <b style={{color:pal.sandT}}>whole number of its own cycles</b> at the same
          moment.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.warm, h:"x = sin(3t)", p:"repeats every 2π/3", n:"three laps by t = 2π"},
            {col:"#7050d0",h:"y = sin(2t + π/4)", p:"repeats every π", n:"two laps by t = 2π"},
          ].map(({col,h,p,n})=>(
            <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                color:col,marginBottom:"0.25rem"}}>{h}</div>
              <div style={{fontSize:"1.1rem",color:pal.ink,lineHeight:1.55}}>{p}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
                color:col,marginTop:"0.25rem"}}>{n}</div>
            </div>
          ))}
        </div>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?`${pal.sand}16`:`${pal.sand}0b`,border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            Both come home at <span style={{color:pal.sandT}}>t = 2π</span>, so the curve closes there.
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem"}}>
          {[
            {col:pal.sage,h:"rational ratio",b:<>3 to 2, 5 to 4, 1 to 1: there is always a first t where both counts land on whole numbers, so the curve <b style={{color:pal.sageT}}>closes</b> and then repeats itself forever.</>},
            {col:"#c03030",h:"irrational ratio",b:<>1 to √2 and the like: no t ever makes both counts whole at once, so the curve <b style={{color:"#c03030"}}>never closes</b>. It keeps missing its own trail and gradually fills the box.</>},
          ].map(({col,h,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.75rem",paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          This is why an oscilloscope can compare two frequencies by eye. A steady, closed figure
          means the ratio is a simple fraction. A pattern that drifts and never settles means it is not.
        </div>
      </div>
    </div>

    {/* The criterion just taught is named in the question, so the ask is not
        a bare "which statement is true". */}
    <MCQ dark={dark}
      topic="Closing a Lissajous figure"
      accent={pal.sand}
      /* listen: the card directly above counts both sets of laps and names t
         = 2π out loud, and this asks whether that landed. */
      flavour="listen"
      bridge="The card above counted the laps for you and brought both clocks home at 2π. Same figure below, with the counting taken away again."
      coachTip="A curve that never closes and one that closes very late look identical on screen, so settle this out of the equations rather than off the picture."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.5rem"}}>x = sin(3t)&nbsp;&nbsp;&nbsp;y = sin(2t + π/4)</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["frequency ratio 3 : 2","phase shift π/4"].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which statement about this curve is <b style={{color:pal.sandT}}>true</b>?
        </div>
      </>}
      /* All four options are claim-plus-reason and of a similar length, so
         the true one does not read as the answer before any thinking starts.
         The fourth is the misreading the takeaway exists to kill, that a
         phase shift decides closure. */
      options={[
        "The curve closes after a finite t, because 3 and 2 share a common period",
        "The curve spirals outward forever, because t keeps growing",
        "The curve is identical to a circle, because both coordinates are sines",
        "The curve never closes, because the π/4 shift stops the two waves agreeing",
      ]}
      correct={0}
      explanation={<>
        Both coordinates finish whole numbers of cycles at the same moment: x completes <strong>3</strong> and
        y completes <strong>2</strong> by <strong>t = 2π</strong>, and the dot lands back on the ring marked start.
        <ExFacts dark={dark} accent={pal.sand} items={[
          { term:"3 : 2", does:"Decides everything", note:"a rational ratio, so the two clocks can agree" },
          { term:"π/4 shift", does:"Turns it on the spot", note:"no say at all in whether they ever agree" },
        ]}/>
      </>}
      takeaway={<>Whether a figure built from two oscillations ever closes is decided by one thing only: is the ratio of their frequencies a fraction of whole numbers. Amplitudes and phase shifts change how it looks, never whether it closes.</>}
      hint="Forget the drawing and count laps. Both coordinates must have finished a whole number of cycles at the very same t. Ask whether 3 and 2 allow that, and then ask whether shifting one wave sideways could ever change the answer."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>Rational ratio, closed curve.</b> The chip under the graph
        names the exact t where it happens, and you can work that t out yourself from the two
        periods before the animation ever gets there. An irrational ratio has no such t, so the
        figure fills a rectangle densely and never repeats exactly.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Lissajous · rose curve · hypotrochoid · closes ⟺ frequency ratio is rational"/>
      <Next dark={dark} onClick={next}/>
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
  function dropThem(){
    const mk=t0=>fallTable(sAtT(t0),CYC_ACC,4)
    setFalls({high:mk(T_HIGH),mine:mk(relT),low:mk(T_LOW)})
    setResult(null)
    setDropTau(0)
    setDropping(true)
  }
  const lanes=[
    {key:"high",col:"#7050d0",short:"from high",t0:T_HIGH,f:falls&&falls.high},
    {key:"mine",col:"#c03050",short:"yours",t0:relT,f:falls&&falls.mine},
    {key:"low", col:pal.sageT,short:"from low", t0:T_LOW,f:falls&&falls.low},
  ]
  // At τ = 0 every bead sits at its live release point, so dragging moves the
  // crimson bead itself and not just a marker it has walked away from.
  const laneNow=l=>{
    const tt=(l.f&&dropTau>0)?tAtS(l.f.s(dropTau)):l.t0
    return{x:cx2(tt),y:cyy2(tt)}
  }
  const CALLS=[
    {k:"high",col:"#7050d0",label:"The one from high up"},
    {k:"low", col:pal.sageT,label:"The one from low down"},
    {k:"tie", col:pal.sandT,label:"All three together"},
  ]
  const dropReady=placed&&call&&!dropping

  return <>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Bernoulli's 1696 question: the fastest way down is not the straight line."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c03050"} size="1.07rem" track="0.09em">The Cycloid</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c03050",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          1696. Bernoulli challenges the world's mathematicians.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          "Given two points, find the curve of <b style={{color:"#c03050"}}>fastest descent</b> for
          a bead sliding under gravity." <em>Not</em> the straight line, and not the circular arc.
          Newton, Leibniz and l'Hôpital each found the same answer within a day:
        </div>
      </div>
    </motion.div>

    {/* The cycloid's own equations are the object this slide is about, so
        they lead at hero size, with the word itself above them. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
        color:"#c03050",lineHeight:1.15,letterSpacing:"-0.02em",marginBottom:"0.3rem"}}>
        the cycloid
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4}}>
        x = R(t − sin t)&nbsp;&nbsp;&nbsp;y = R(1 − cos t)
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginTop:"0.3rem"}}>
        the path of one point on the rim of a rolling circle
      </div>
    </motion.div>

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
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(192,48,80,0.14)":"rgba(192,48,80,0.08)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:"#c03050",marginBottom:"0.4rem"}}>
          Where those two lines come from
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          A point on a wheel is doing two things at once.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.sage,h:"it rides along",eq:"centre at ( Rt , R )",
             b:<>The wheel cannot slip, so after turning through an angle <b style={{color:pal.sageT}}>t</b> it has moved forward by exactly the arc it unrolled, <b style={{color:pal.sageT}}>R·t</b>. Its height never changes.</>},
            {col:"#7050d0",h:"and it spins",eq:"offset ( −R sin t , −R cos t )",
             b:<>Our marked point began at the wheel's <b style={{color:"#7050d0"}}>contact point</b> with the track and turns with the wheel, so its position relative to the centre goes round a circle of radius R starting there, a whole R away.</>},
          ].map(({col,h,eq,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.75rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,
                color:col,marginBottom:"0.35rem"}}>{eq}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{textAlign:"center",padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?"rgba(192,48,80,0.16)":"rgba(192,48,80,0.09)",border:"1.5px solid #c03050"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.3rem"}}>
            add the ride to the spin
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,letterSpacing:"-0.01em"}}>
            x = <span style={{color:"#c03050"}}>R(t − sin t)</span>
            &nbsp;&nbsp;&nbsp;
            y = <span style={{color:"#c03050"}}>R(1 − cos t)</span>
          </div>
        </div>
        <div style={{marginTop:"0.75rem",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          So the minus signs are not decoration and not a convention: they are the point being
          dragged backwards relative to the hub while the hub marches forward. That tug of war is
          what makes the marked point stall completely each time it comes back to the track, which
          is exactly where A and B sit on the graph below.
        </div>
      </div>
    </div>

    {/* Animation card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:"2px solid rgba(192,48,80,0.45)",
        boxShadow:dark?"0 8px 36px rgba(192,48,80,0.2)":"0 6px 26px rgba(192,48,80,0.1)"}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0810,#300818)":"linear-gradient(135deg,#500818,#801030)",
        padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",color:"rgba(255,255,255,0.5)",marginBottom:"0.2rem"}}>cycloid</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:"#fff",fontWeight:700}}>
            x = R(t − sin t)   y = R(1 − cos t)
          </div>
        </div>
        {/* The live t drives the whole animation, so it is not the smallest
            thing in its own header. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
          color:"#fff"}}>t = {t.toFixed(2)}</div>
      </div>

      <div style={{background:dark?"#120610":"#fdf4f6",padding:"0.5rem 0.3rem"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
            fill="#c03050" textAnchor="end" opacity={0.75} fontWeight={700}>the track</text>

          {/* The comparison line runs from A down to the lowest point of the
              arch, the same descent the cycloid bead makes, which is the
              comparison the text is about. A line from A to B joins two
              points at the same height, where a bead would never move at
              all. */}
          {showLine&&<line x1={ox} y1={oy} x2={lowX} y2={lowY}
            stroke="#a09050" strokeWidth={2.5} strokeDasharray="6,4" opacity={0.75}/>}
          {showLine&&<text x={W/2} y={H-6} fontSize={13}
            fontFamily="DM Mono" fill="#a09050" textAnchor="middle" opacity={0.9} fontWeight={700}>straight ramp, same drop</text>}

          {/* Cycloid path (faded) */}
          <polyline points={cycloidPts.join(" ")}
            fill="none" stroke="#c03050" strokeWidth={3} opacity={0.3}/>

          {/* Travelled path (vivid) */}
          <polyline
            points={cycloidPts.slice(0,Math.floor(t/maxT*200)+1).join(" ")}
            fill="none" stroke="#c03050" strokeWidth={3} opacity={0.9}/>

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

          {/* Start and end markers */}
          <circle cx={ox} cy={oy} r={5} fill="#c03050" opacity={0.6}/>
          <text x={ox} y={oy-8} fontSize={13} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight={700}>A</text>
          <circle cx={endX} cy={endY} r={5} fill="#c03050" opacity={0.6}/>
          <text x={endX} y={endY+16} fontSize={13} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight={700}>B</text>

          {/* ── The race: two beads, one drop, one winner ─────────── */}
          {raceOn&&<>
            <circle cx={lowX} cy={lowY} r={6} fill="none" stroke={pal.ink2} strokeWidth={2} opacity={0.7}/>
            <text x={lowX} y={lowY+20} fontSize={13} fontFamily="DM Mono"
              fill={pal.ink2} textAnchor="middle" fontWeight={700}>finish</text>
            {/* straight-ramp bead */}
            <circle cx={beadLineX} cy={beadLineY} r={7} fill="#a09050"
              stroke={dark?"#120610":"#fdf4f6"} strokeWidth={2.5}/>
            {/* cycloid bead */}
            <circle cx={beadCycX} cy={beadCycY} r={7} fill="#c03050"
              stroke={dark?"#120610":"#fdf4f6"} strokeWidth={2.5}/>
            {cycLanded&&!raceDone&&<text x={lowX} y={lowY-14} fontSize={14}
              fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight={700}>
              cycloid home
            </text>}
          </>}
        </svg>
      </div>

      {/* One line, because the picture is drawn upside down on purpose.
          Without it the reader meets a height of 2R in the question and a dip
          on the graph, and has to decide which of the two is lying. */}
      <div style={{padding:"0.5rem 1.2rem",
        background:dark?"rgba(192,48,80,0.1)":"rgba(192,48,80,0.06)",
        borderTop:"1px solid rgba(192,48,80,0.15)",
        fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,lineHeight:1.6}}>
        Drawn hanging: the wheel runs along <b style={{color:"#c03050"}}>the track</b> and the arch
        drops below it, because the question Bernoulli asked is about falling. So y counts how far
        the marked point has got <em>away from the track</em>, not how high it is.
      </div>

      {/* Controls */}
      <div style={{padding:"0.65rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:"1px solid rgba(192,48,80,0.15)"}}>
        <div style={{display:"flex",gap:"0.6rem",alignItems:"center",flexWrap:"wrap",marginBottom:"0.45rem"}}>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{padding:"0.4rem 0.9rem",borderRadius:8,border:"none",cursor:"pointer",
              background:"#c03050",color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.95rem",fontWeight:700}}>
            {playing?"⏸ pause":"▶ play"}
          </motion.button>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            onClick={()=>setShowLine(v=>!v)}
            style={{padding:"0.4rem 0.9rem",borderRadius:8,cursor:"pointer",
              background:showLine?"#a09050":"transparent",
              border:`1.5px solid ${showLine?"#a09050":"rgba(160,144,80,0.4)"}`,
              color:showLine?"#fff":"#a09050",fontFamily:"'DM Mono',monospace",
              fontSize:"0.95rem",fontWeight:700,transition:"all 0.18s"}}>
            {showLine?"Hide":"Show"} straight ramp
          </motion.button>
          <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}}
            animate={raceOn?{}:{boxShadow:["0 0 0 0 #c0305000","0 0 0 8px #c0305022","0 0 0 0 #c0305000"]}}
            transition={{boxShadow:{duration:2.2,repeat:Infinity,ease:"easeInOut"}}}
            onClick={startRace}
            style={{padding:"0.4rem 0.9rem",borderRadius:8,border:"none",cursor:"pointer",
              background:"#c03050",color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.9rem",fontWeight:800,letterSpacing:"0.04em"}}>
            🏁 {raceOn?"Race again":"Race them"}
          </motion.button>
        </div>

        {/* The payoff lives here: two clocks that fill as the beads fall,
            each in its own bead's colour. */}
        {raceOn&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.55rem"}}>
          {[
            {col:"#c03050",name:"cycloid",arrive:TAU_CYC,clock:Math.min(raceTau,TAU_CYC)},
            {col:"#a09050",name:"straight ramp",arrive:TAU_LINE,clock:raceTau},
          ].map(({col,name,arrive,clock})=>(
            <div key={name} style={{borderRadius:11,padding:"0.45rem 0.7rem",
              border:`2px solid ${col}`,background:dark?`${col}18`:`${col}0d`,textAlign:"center"}}>
              {/* These two clocks are the payoff of the whole slide, so the
                  name and the state are readable too, not only the
                  number. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                color:col,fontWeight:700}}>{name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:col,fontWeight:800,lineHeight:1.2}}>{clock.toFixed(2)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                color:col,fontWeight:700,opacity:0.85}}>{clock>=arrive?"✓ arrived":"falling"}</div>
            </div>
          ))}
        </motion.div>}
        {raceDone&&<motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}}
          transition={{type:"spring",stiffness:320,damping:18}}
          style={{textAlign:"center",borderRadius:11,padding:"0.5rem 0.8rem",marginBottom:"0.55rem",
            border:"2px solid #c03050",background:dark?"rgba(192,48,80,0.18)":"rgba(192,48,80,0.09)",
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.ink}}>
          🏁 The longer, deeper path got there first.
        </motion.div>}

        <TScrub dark={dark} value={t} min={0} max={maxT} step={0.01} accent="#c03050" pulse
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.3rem"}}>
          <DoPill dark={dark} col={"#c03050"}>Roll it</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:"#c03050",
            background:dark?"rgba(192,48,80,0.18)":"rgba(192,48,80,0.1)",padding:"0.2rem 0.7rem",borderRadius:8}}>t = {t.toFixed(2)}</span>
        </div>
        {/* The race has a button and two clocks; this says what the result
            settles. */}
        <PlayNote dark={dark} col={"#c03050"}
          change="How far the wheel has rolled, and whether the two beads race."
          watch="The spoke, the marked rim point, and the two clocks filling."
          proves="The longer path wins. Distance is not what a descent costs, time is, and early steepness buys speed that the rest of the run keeps spending."/>
      </div>
    </motion.div>

    {/* One lead line, then the two halves of the reason as their own cards,
        colour-matched to the two racing beads. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>
        <strong style={{color:"#c03050"}}>Going down more first makes you faster overall.</strong>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          {col:"#c03050",who:"the cycloid",why:"dips steeply at once, so gravity has the bead moving fast before most of the journey, then flattens out."},
          {col:"#a09050",who:"the straight ramp",why:"spends its first stretch barely accelerating, and never gets that time back."},
        ].map(({col,who,why})=>(
          <div key={who} style={{borderLeft:`4px solid ${col}`,paddingLeft:"0.9rem",
            padding:"0.5rem 0.9rem 0.5rem 0.9rem",borderRadius:"0 10px 10px 0",
            background:dark?`${col}12`:`${col}08`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.72}}>
            <strong style={{color:col}}>{who}</strong> {why}
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.8,marginTop:"0.55rem"}}>
        This is the <em>brachistochrone problem</em>, from the Greek for "shortest time".
      </div>
    </div>

    {/* This card is a drop the reader sets up, calls and then watches, rather
        than a statement of the equal-time result. The prose explains what has
        just happened instead of announcing it in advance. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 8px 30px ${pal.sand}22`:`0 6px 22px ${pal.sand}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
          The property nobody mentions
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Same arch. Three beads, three heights, let go at the same instant.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.65rem"}}>
          The <b style={{color:"#7050d0"}}>purple</b> bead is pinned just under the track and
          the <b style={{color:pal.sageT}}>green</b> one nearly at the bottom, so one of them has
          almost the whole arch to cover and the other barely any of it. The
          <b style={{color:"#c03050"}}> crimson</b> bead is yours: put it anywhere between them.
        </div>

        <svg ref={svgRef} viewBox={`0 0 ${W2} ${H2}`} width="100%"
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
          <DoPill dark={dark} col={"#c03050"}>Drag the crimson bead</DoPill>
        </div>}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.55rem"}}>
          Let go of all three at once. Which one reaches the ring at the bottom first?
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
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
                style={{padding:"0.75rem 0.85rem",borderRadius:13,cursor:lock?"default":"pointer",
                  border:`2.5px solid ${c}`,textAlign:"left",lineHeight:1.35,
                  background:on||right?(dark?`${c}22`:`${c}12`):pal.card,
                  fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,color:pal.ink}}>
                {label}
              </motion.button>
            )
          })}
        </div>

        {!settled&&(
          <motion.button whileHover={dropReady?{y:-2,scale:1.01}:{}} whileTap={dropReady?{scale:0.98}:{}}
            onClick={()=>{if(dropReady)dropThem()}} disabled={!dropReady}
            style={{width:"100%",padding:"0.9rem",borderRadius:14,border:"none",
              cursor:dropReady?"pointer":"default",opacity:dropReady?1:0.45,
              background:dropReady?pal.sandT:pal.bdr,color:dropReady?"#fff":pal.ink2,
              fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:800}}>
            {dropping?"falling…":!placed?"Place your bead first":!call?"Now call it":"Commit and let go"}
          </motion.button>
        )}

        {falls&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"0.4rem",margin:"0.7rem 0 0"}}>
            {lanes.map(l=>{
              const clock=Math.min(dropTau,l.f.tau)
              return(
                <div key={l.key} style={{borderRadius:11,padding:"0.4rem 0.3rem",textAlign:"center",
                  border:`2px solid ${l.col}`,background:dark?`${l.col}18`:`${l.col}0d`}}>
                  {/* Three clocks whose agreeing is the single strangest fact
                      on the slide, so the bead each one belongs to and its
                      state are readable rather than the smallest text
                      anywhere in the module. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                    color:l.col,fontWeight:700}}>{l.short}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                    color:l.col,fontWeight:800,lineHeight:1.2}}>{clock.toFixed(2)}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
                    color:l.col,fontWeight:700,opacity:0.85}}>
                    {clock>=l.f.tau?"✓ home":dropTau>0?"falling":"ready"}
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
              background:tieOk?(dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.07)")
                :(dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.07)"),
              display:"flex",flexDirection:"column",gap:"0.7rem"}}>
            <Coach mood={tieOk?"correct":"wrong"} size={50} showBubble autoSpeak dark={dark}
              message={tieOk
                ?"A dead heat, and you called it before the beads moved."
                :"Neither of them won it. All three clocks stopped on the same number."}/>
            {result&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.3rem,5.2vw,1.8rem)",
              fontWeight:900,color:pal.ink,textAlign:"center",padding:"0.6rem 0.4rem",
              borderRadius:12,background:dark?"rgba(0,0,0,0.24)":"rgba(255,255,255,0.72)",
              border:`2px solid ${pal.bdr}`}}>
              {result.high.toFixed(2)} = {result.mine.toFixed(2)} = {result.low.toFixed(2)}
            </div>}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
              Start higher and you have further to travel, so you should lose. But start higher and
              you are also further above the bottom, so gravity has longer to work on you and you
              are moving faster at every depth the three beads share, so you should win. On a ramp
              one of those effects beats the other; on a circle one of them beats the other. On
              <b style={{color:pal.sandT}}> this</b> curve they cancel, at every point, so what
              is left is the same clock whatever height you let go from.
            </div>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
              Huygens had that in 1659, nearly forty years before Bernoulli's challenge, and he
              wanted it for a clock: a pendulum whose period does not drift as the swing dies away.
              He got one by forcing the bob onto a cycloid instead of a circle.
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(205px,1fr))",gap:"0.5rem"}}>
              {[
                {col:"#c03050",h:"brachistochrone",b:"fastest descent between two points, the race you ran above"},
                {col:pal.sandT,h:"tautochrone",b:"time to the bottom independent of where you start, the drop you just ran"},
              ].map(({col,h,b})=>(
                <div key={h} style={{borderRadius:12,padding:"0.7rem 0.9rem",
                  border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
                    letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{h}</div>
                  <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
                </div>
              ))}
            </div>
            <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
              Two different questions, one curve answering both. If you doubt the second one, move
              your bead and drop again: the crimson clock will not budge.
            </div>
            <motion.button whileHover={dropping?{}:{y:-2}} whileTap={dropping?{}:{scale:0.97}}
              onClick={()=>{if(!dropping)dropThem()}} disabled={dropping}
              style={{alignSelf:"center",padding:"0.7rem 1.7rem",borderRadius:12,border:"none",
                cursor:dropping?"default":"pointer",background:pal.sandT,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.1rem",fontWeight:800,
                opacity:dropping?0.5:1}}>
              {dropping?"falling…":"Move it and drop again"}
            </motion.button>
          </motion.div>
        )}
      </div>
    </div>

    {/* The pair leads, the given t is a chip, and the question asks for a
        named thing rather than where the point is, so the ask is not left
        last and in the same weight as everything else. */}
    <MCQ dark={dark}
      topic="Reading the top of the arch"
      accent={"#c03050"}
      /* predict: the takeaway is that a cycloid point can be read as ride
         plus spin rather than substituted blind, so the ask is to call it
         before touching the equations. */
      flavour="predict"
      bridge="You have watched that spoke carry the marked point off the track and bring it back. Half a rotation in, before you go near the two equations, say where it has got to."
      coachTip="t is the angle the wheel has turned and the length of track unrolled beneath it; where the hub has reached and where the rim sits relative to it are separate."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
          color:"#c03050",lineHeight:1.2,marginBottom:"0.5rem"}}>x = R(t − sin t)&nbsp;&nbsp;&nbsp;y = R(1 − cos t)</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["at t = π","half a rotation"].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Where has the wheel put the <b style={{color:"#c03050"}}>marked rim point</b>?
        </div>
      </>}
      /* The options state positions against the track, which is true
         whichever way the picture is turned, and the graph on this slide
         hangs. */
      /* Option balance: every option carries one clause, so the correct one
         is not the longest on the grid. The other half of it is the last
         step of the explanation. */
      options={[
        "(πR, 2R) : a full diameter clear of the track",
        "(0, 0) : back at the start",
        "(2πR, 0) : at the end of one full rotation",
        "(πR, 0) : back on the track",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c03050"} steps={[
          <>The ride carries the centre to <strong>x = πR</strong>, and since <strong>sin π = 0</strong> the spin contributes nothing horizontally.</>,
          <>Vertically, <strong>cos π = −1</strong>, so the offset flips from <strong>−R</strong> to <strong>+R</strong>.</>,
          <>So y is <strong>2R</strong>: the point that started on the track is now a full diameter clear of it, at the far end of the arch.</>,
        ]}/>
      </>}
      takeaway={<>Read every t on a cycloid as ride plus spin rather than substituting blind. Faster, and it is the only way to see where the cusps come from: at t = 0 and t = 2π the forward roll and the backward spin are exactly equal and opposite, so the point stops dead.</>}
      hint="Leave the equations where they are and look at the wheel. Half a turn: how far has the hub got, and where on the rim is the mark now. Two separate questions, and the answer is the two of them added together."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>(πR, 2R), the top of the arch.</b> One curve, written in two
        lines, that answers the fastest-descent question and the equal-time question at once, and
        neither answer would be reachable if you insisted on writing it as y = f(x).
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="x=R(t−sint) y=R(1−cost) · ride + spin · brachistochrone · tautochrone"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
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

  const xLabel=xNow.toFixed(2), yLabel=yNow.toFixed(2), rLabel=r.toFixed(2)
  const tLabel=t.toFixed(2)

  // conversion formula for this t
  const xComputed=`${rLabel}·cos(${tLabel}) = ${xLabel}`
  const yComputed=`${rLabel}·sin(${tLabel}) = ${yLabel}`

  return <>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Polar coordinates were parametric equations the whole time, just wearing a different coat."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sand} size="0.94rem" track="0.12em">Polar → Parametric</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Polar gives you a radius for every angle. Parametric splits it into x and y.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.85}}>
          In polar form a point is its <strong style={{color:pal.sandT}}>distance r</strong> from
          the origin plus its <strong style={{color:pal.sandT}}>angle θ</strong>. To convert,
          split r into a horizontal share and a vertical one, then rename θ as t:
        </div>
      </div>
    </motion.div>

    {/* The two conversion formulas are the slide, so they lead at hero size,
        each in the colour of the leg it names in the triangle below, with the
        live r sitting inside both. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{display:"flex",justifyContent:"center",flexWrap:"wrap",
        gap:"0.3rem 1.4rem",fontFamily:"'Fraunces',serif",fontSize:"2.25rem",
        fontWeight:800,lineHeight:1.22,letterSpacing:"-0.02em"}}>
        <span style={{color:pal.warmT}}>x = <span style={{color:pal.sandT}}>{rLabel}</span>·cos(t)</span>
        <span style={{color:"#7050d0"}}>y = <span style={{color:pal.sandT}}>{rLabel}</span>·sin(t)</span>
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
        color:pal.ink2,marginTop:"0.3rem"}}>
        ( <span style={{color:pal.warmT}}>{xLabel}</span>
        {", "}
        <span style={{color:"#7050d0"}}>{yLabel}</span> )
      </div>
    </motion.div>

    {/* The conversion is on screen at hero size; its consequence is stated
        here, and that consequence is the whole reason this slide sits inside
        a parametric module. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 8px 30px ${pal.sand}22`:`0 6px 22px ${pal.sand}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
          What this actually buys you
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>
          Every polar curve is already a parametric one, for free.
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.75rem",
          background:dark?`${pal.sand}14`:`${pal.sand}09`,border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2,marginBottom:"0.3rem"}}>
            given any r = f(θ)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            <span style={{color:pal.warmT}}>x = f(t)·cos t</span>
            &nbsp;&nbsp;&nbsp;
            <span style={{color:"#7050d0"}}>y = f(t)·sin t</span>
          </div>
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
          No cleverness is required and no case-by-case work: you rename θ as t and drop f into
          both slots. So <b style={{color:pal.sandT}}>every tool from the calculus slide is instantly
          available on every polar curve</b>, including slope and arc length, which polar form on
          its own does not hand you.
        </div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
          And you reach for polar in the first place whenever the natural description of a shape is
          "how far out, as a function of which way you are facing": petals, spirals, orbits, radar
          sweeps, antenna patterns. Those are the shapes whose Cartesian equations are monstrous
          and whose polar equations fit on one line.
        </div>
      </div>
    </div>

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
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.7rem",
            color:"rgba(255,255,255,0.45)",marginBottom:"0.12rem"}}>polar</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:"#fff",fontWeight:700}}>r = θ / 2π</div>
        </div>
        <div style={{display:"flex",gap:"0.5rem"}}>
          <div style={{textAlign:"center",padding:"0.28rem 0.65rem",
            borderRadius:8,background:"rgba(255,255,255,0.1)"}}>
            {/* t and r are the two live values this slide is built to be
                watched for, so each chip carries its value well above its own
                label. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              color:"rgba(255,255,255,0.65)",marginBottom:"0.06rem"}}>t (= θ)</div>
            <motion.div key={t.toFixed(1)} initial={{scale:1.15}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                color:"#fff",fontWeight:800,lineHeight:1.15}}>{tLabel}</motion.div>
          </div>
          <div style={{textAlign:"center",padding:"0.28rem 0.65rem",
            borderRadius:8,background:"rgba(255,255,255,0.16)",
            boxShadow:`0 0 ${6+r*10}px rgba(255,208,96,${0.15+r*0.15})`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              color:"rgba(255,255,255,0.7)",marginBottom:"0.06rem"}}>radius r</div>
            <motion.div key={rLabel} initial={{scale:1.22}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                color:"#ffd060",fontWeight:800,lineHeight:1.15}}>{rLabel}</motion.div>
          </div>
        </div>
      </div>

      {/* SVG: unit circle with decomposition triangle, full width */}
      <div style={{background:dark?"#100e08":"#fdf9f0"}}>
        <svg viewBox="0 0 300 220" width="100%" style={{display:"block"}}>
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

            // The labels carry the VALUE only: the formula is already named
            // at hero size above, in the legend directly beneath, and in the
            // computation strip under that. The y label sits on the side of
            // the leg facing the origin, which is always the side with room;
            // pushed outward it starts near x = 264 in a 300-wide viewBox
            // once the spiral grows past r ≈ 1.5 and runs clean off the right
            // edge.
            const xLabelX=lcx+lx*lsc*0.5
            const xLabelY=lcy+(ly>=0?lsc+12:-(lsc+10))
            const yLabelX=lpx(lx)+(lx>=0?-12:12)
            const yLabelY=lcy-ly*lsc*0.5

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
                fill={dark?"rgba(255,255,255,0.22)":"rgba(0,0,0,0.2)"}>x</text>
              <text x={lcx+5} y={18} fontSize={12} fontFamily="DM Mono"
                fill={dark?"rgba(255,255,255,0.22)":"rgba(0,0,0,0.2)"}>y</text>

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
                  fontFamily="DM Mono" fill={dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.25)"}
                  textAnchor="middle">{v}</text>,
                <line key={`yt${v}`} x1={lcx-5} y1={lpy(v)} x2={lcx+5} y2={lpy(v)}
                  stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1.5}/>,
                <text key={`yl${v}`} x={lcx-10} y={lpy(v)+4} fontSize={12}
                  fontFamily="DM Mono" fill={dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.25)"}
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
                x={lpx(lx)+(lx>0?-12:0)} y={lcy+(ly>0?0:-12)}
                width={12} height={12}
                fill="none" stroke="rgba(128,128,128,0.4)" strokeWidth={1.5}/>}

              {/* Angle arc + t label */}
              <polyline points={arcPts2}
                fill="none"
                stroke={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.35)"}
                strokeWidth={2}/>
              <text x={lcx+(arcR2+14)*Math.cos(tCapped/2)}
                y={lcy-(arcR2+14)*Math.sin(tCapped/2)+4}
                fontSize={14} fontFamily="DM Mono"
                fill={dark?"rgba(255,255,255,0.65)":"rgba(0,0,0,0.5)"}
                textAnchor="middle" fontWeight={700}>t</text>

              {/* No r label on the hypotenuse: its midpoint is the one spot
                  the relocated y label has to pass through, and r already
                  appears in the glowing header chip, in the growth bar and in
                  both hero equations, with the gold swatch in the legend
                  below naming the line. */}

              {/* x label, below or above the orange leg */}
              <text x={xLabelX} y={xLabelY}
                fontSize={15} fontFamily="DM Mono"
                fill={pal.warm} fontWeight={700} textAnchor="middle">
                x = {lx.toFixed(2)}
              </text>

              {/* y label, on the inner side of the purple leg, where there is
                  room */}
              <text x={yLabelX} y={yLabelY}
                fontSize={15} fontFamily="DM Mono"
                fill="#7050d0" fontWeight={700}
                textAnchor={lx>=0?"end":"start"}>
                y = {ly.toFixed(2)}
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
          {col:pal.sand, label:"r = radius"},
          {col:pal.warm, label:"x = r·cos(t)"},
          {col:"#7050d0",label:"y = r·sin(t)"},
        ].map(({col,label})=>(
          <div key={label} style={{display:"flex",gap:"0.45rem",alignItems:"center"}}>
            <div style={{width:24,height:4,borderRadius:2,background:col,flexShrink:0}}/>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:col,fontWeight:700}}>{label}</span>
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
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:col,fontWeight:700,minWidth:42}}>{label} =</div>
            <motion.div key={formula} initial={{opacity:0.6}} animate={{opacity:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
                color:col,letterSpacing:"0.01em"}}>{formula}</motion.div>
          </div>
        ))}
      </div>

      {/* Growth bar: r climbing from 0 toward its max as t advances */}
      <div style={{padding:"0.5rem 1.1rem 0",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)"}}>
        <div style={{display:"flex",justifyContent:"space-between",
          fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
          color:pal.ink2,marginBottom:"0.25rem"}}>
          <span>r grows with t</span>
          <span style={{color:pal.sandT,fontWeight:800}}>r = {rLabel}</span>
        </div>
        <div style={{height:6,borderRadius:3,overflow:"hidden",
          background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)"}}>
          <motion.div animate={{width:`${Math.min(100,(r/2)*100)}%`}}
            transition={{type:"spring",stiffness:120,damping:20}}
            style={{height:"100%",borderRadius:3,
              background:`linear-gradient(90deg,${pal.sand},#ffd060)`}}/>
        </div>
      </div>

      {/* Controls: drive the spiral yourself, or let it auto-animate */}
      <div style={{padding:"0.55rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)"}}>
        <div style={{display:"flex",gap:"0.65rem",alignItems:"center",marginBottom:"0.55rem"}}>
          <motion.button whileHover={{scale:1.05,y:-1}} whileTap={{scale:0.95}}
            onClick={()=>setPlaying(v=>!v)}
            style={{padding:"0.4rem 1rem",borderRadius:8,border:"none",
              cursor:"pointer",background:pal.sand,color:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700,flexShrink:0,
              boxShadow:`0 3px 12px ${pal.sand}44`}}>
            {playing?"⏸ pause":"▶ animate"}
          </motion.button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.5}}>
            As t grows, <span style={{color:pal.sandT,fontWeight:700}}>r grows with it</span>,
            and the two legs stretch to match.
          </div>
        </div>
        <TScrub dark={dark} value={t} min={0} max={period} step={0.01} accent={pal.sand} pulse
          onDragStart={()=>setPlaying(false)} onChange={setT}/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"0.5rem"}}>
          <DoPill dark={dark} col={pal.sand}>Drag t</DoPill>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.sandT,
            background:dark?"rgba(168,137,62,0.18)":"rgba(168,137,62,0.1)",padding:"0.2rem 0.7rem",borderRadius:8}}>t = {tLabel}</span>
        </div>
        {/* A spiral to scrub, and a line saying what scrubbing it
            demonstrates. */}
        <PlayNote dark={dark} col={pal.sand}
          change="t, which is the angle and the driver of r at the same time."
          watch="The gold hypotenuse and the two coloured legs it splits into."
          proves="The triangle is there at every angle, so x = r·cos t and y = r·sin t is not a formula to recall, it is the triangle read out loud."/>
      </div>
    </div>

    {/* ── The rule generalised ── */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.bdr}`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.03)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
          color:pal.ink2,fontWeight:800,textTransform:"uppercase",
          letterSpacing:"0.1em",marginBottom:"0.35rem"}}>Three polar curves, converted</div>
        {/* A lead line for three identical-looking rows, so the reader is
            told what to notice about them. */}
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.68,marginBottom:"0.6rem"}}>
          Notice that the left column is the only thing changing. Whatever sits there gets copied
          into both slots on the right, <b style={{color:pal.sandT}}>untouched</b>.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {polar:"r = θ",       paramX:"x = t·cos(t)",          paramY:"y = t·sin(t)",          col:pal.warm},
            {polar:"r = cos(2θ)", paramX:"x = cos(2t)·cos(t)",    paramY:"y = cos(2t)·sin(t)",    col:pal.sage},
            {polar:"r = 1−cos θ", paramX:"x = (1−cos t)·cos(t)", paramY:"y = (1−cos t)·sin(t)", col:"#7050d0"},
          ].map(({polar,paramX,paramY,col},i)=>(
            <div key={i} style={{display:"grid",
              gridTemplateColumns:"130px 1fr 1fr",
              gap:"0.5rem",alignItems:"center",
              padding:"0.75rem 0.85rem",borderRadius:10,
              background:dark?`${col}0d`:`${col}08`,
              border:`1px solid ${col}30`}}>
              {/* The whole table is equations, and the polar column the lead
                  line points at is the largest of the three rather than the
                  smallest. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",
                color:col,fontWeight:800}}>{polar}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                color:pal.warmT,fontWeight:700}}>{paramX}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                color:"#7050d0",fontWeight:700}}>{paramY}</div>
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* The polar equation leads, with the observation that makes it easy,
        that r does not mention θ at all, sitting beside it as a chip. */}
    <MCQ dark={dark}
      topic="Converting a polar equation"
      accent={pal.sand}
      /* trap: x=cos(3t), y=sin(3t) is the near miss the explanation already
         names, and it is the one people reach for. */
      flavour="trap"
      bridge="The table above copied whatever sat in its left column straight into both slots on the right, untouched. This one's left column is a bare number, which is exactly where people start improvising."
      coachTip="The conversion keeps a length and an angle in different places, so the same number does quite different work attached to r than attached to the angle."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.2,marginBottom:"0.5rem"}}>r = 3</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["the same distance out, whichever way you face"].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which <b style={{color:pal.sandT}}>parametric pair</b> is this?
        </div>
      </>}
      /* Four bare pairs, which is also what the question asks for. An option
         carrying its own justification would make the pick a reading task. */
      options={[
        "x(t)=3cos(t), y(t)=3sin(t)",
        "x(t)=3t, y(t)=3t",
        "x(t)=cos(3t), y(t)=sin(3t)",
        "x(t)=3, y(t)=3",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="x = 3cos(t),  y = 3sin(t)"
          caption={<>Drop <strong>f(t) = 3</strong> into both slots. The gold hypotenuse keeps a fixed length
            of 3 while the angle sweeps, so the point traces a circle of radius 3.</>}/>
        <ExNote dark={dark} accent={pal.sand} label="The near miss">
          <strong>x=cos(3t), y=sin(3t)</strong> puts the 3 inside the angle instead of on the radius: a unit
          circle driven three times as fast, a completely different journey round a completely different circle.
        </ExNote>
      </>}
      takeaway={<>Where a number sits changes what it does. Multiplying the trig function scales the radius, multiplying the angle inside it scales the speed, and the two are never interchangeable.</>}
      hint="r = 3 is still a function of the angle. It just refuses to listen to it. Feed that 3 into both slots of the table above and read off what comes out, then go to the options."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>r is the hypotenuse</b>, cos(t) takes its horizontal share and
        sin(t) its vertical share. That triangle is present at every angle, so polar-to-parametric
        is not a conversion to learn, it is the triangle being named. Which also means no polar
        curve is ever out of reach of the calculus you already have.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="r=f(θ) → x=f(t)cos t, y=f(t)sin t · the triangle at every angle · polar is parametric"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S8: Applications ─────────────────────────────────────────────────────────
function Par_S8({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const ok=ans
  const[openIdx,setOpenIdx]=useState(null)
  const[explored,setExplored]=useState(()=>new Set())
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  function openApp(i){
    setOpenIdx(i)
    // The sound is played from the event handler, not from inside the
    // setExplored updater. React runs updaters during render, and may run one
    // twice, so a side effect there is both misplaced and liable to
    // double-fire; the first-time-only test belongs here.
    setExplored(prev=>{
      if(prev.has(i))return prev
      return new Set(prev).add(i)
    })
    if(!explored.has(i)) playSound("correct")
  }

  const W=260,H=115

  const apps=[
    {
      col:pal.warm,icon:"🚀",title:"Projectile motion",
      eq:"x=v₀cos(α)·t   y=v₀sin(α)·t − ½gt²",
      driver:"t is literally the clock: seconds since the shot.",
      body:"A cannonball's position depends on time, and so does each of its coordinates. That is the parametric form already, with nothing to translate.",
      buys:"The parabolic shape emerges when you eliminate t, but the parametric version is what you integrate to find range and time of flight.",
      svg:(col)=><>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Ground */}
        <line x1={10} y1={90} x2={W-10} y2={90} stroke={col} strokeWidth={2} opacity={0.3}/>
        {/* Parabolic arc */}
        {(()=>{
          const pts=[]
          for(let i=0;i<=60;i++){
            const ti=i/60*2.2
            const x=10+ti/2.2*(W-20)
            const y=90-80*(ti/1.1-(ti/1.1)**2)
            if(y<=90) pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
          }
          return <polyline points={pts.join(" ")} fill="none" stroke={col} strokeWidth={3} opacity={0.7}/>
        })()}
        {/* Cannon */}
        <circle cx={15} cy={86} r={7} fill={col} opacity={0.6}/>
        {/* Ball */}
        <circle cx={10+0.3*(W-20)} cy={90-80*(0.3/0.55-(0.3/0.55)**2)*0.85} r={6} fill={col}/>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,color:col,
        textAlign:"center",padding:"0.3rem 0.5rem 0.45rem",opacity:0.9}}>
        x = v₀cos(α)·t &nbsp;&nbsp; y = v₀sin(α)·t − ½gt²
      </div>
    </>
    },
    {
      col:pal.sage,icon:"🤖",title:"Robotic arm kinematics",
      eq:"x=L₁cos(θ₁)+L₂cos(θ₁+θ₂)   y=L₁sin(θ₁)+L₂sin(θ₁+θ₂)",
      driver:"Two parameters here, not one: the joint angles θ₁ and θ₂.",
      body:"A two-joint robot arm: the tip position depends on two angles. This is parametric with two parameters.",
      buys:"To reach a target point you solve the system backwards (inverse kinematics), which requires understanding the parametric structure.",
      svg:(col)=><svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Base */}
        <rect x={115} y={85} width={30} height={12} rx={3} fill={col} opacity={0.5}/>
        {/* Arm 1 */}
        <line x1={130} y1={85} x2={95} y2={45} stroke={col} strokeWidth={6} strokeLinecap="round" opacity={0.7}/>
        <circle cx={95} cy={45} r={8} fill={col} opacity={0.5}/>
        {/* Arm 2 */}
        <line x1={95} y1={45} x2={150} y2={22} stroke={col} strokeWidth={5} strokeLinecap="round" opacity={0.7}/>
        <circle cx={150} cy={22} r={7} fill={col}/>
        {/* Angles */}
        <text x={140} y={78} fontSize={12} fontFamily="DM Mono" fill={col} fontWeight={700}>θ₁</text>
        <text x={80} y={33} fontSize={12} fontFamily="DM Mono" fill={col} fontWeight={700} textAnchor="end">θ₂</text>
        <text x={156} y={20} fontSize={12} fontFamily="DM Mono" fill={col}>tip</text>
      </svg>,
    },
    {
      col:"#7050d0",icon:"🪐",title:"Orbital mechanics",
      eq:"x=a·cos(t)   y=b·sin(t)   (elliptical orbit)",
      driver:"t here is the eccentric anomaly, not clock time.",
      body:"Planets follow elliptical orbits, which are parametric ellipses. The parameter t is related to the eccentric anomaly, not to time directly.",
      buys:"NASA uses these equations to compute spacecraft trajectories and satellite positions.",
      svg:(col)=><>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Sun */}
        <circle cx={90} cy={55} r={12} fill="#f0a020" opacity={0.9}/>
        {/* Orbit ellipse */}
        <ellipse cx={115} cy={55} rx={95} ry={42} fill="none" stroke={col} strokeWidth={2} opacity={0.5}/>
        {/* Planet */}
        <circle cx={190} cy={35} r={8} fill={col} opacity={0.9}/>
        {/* Focus marker */}
        <circle cx={90} cy={55} r={3} fill="#f0a020"/>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,color:col,
        textAlign:"center",padding:"0.3rem 0.5rem 0.45rem",opacity:0.9}}>
        x = a·cos(t) &nbsp;&nbsp; y = b·sin(t)
      </div>
    </>
    },
    {
      col:"#c04000",icon:"🎮",title:"Animation & game physics",
      eq:"x=f(t), y=g(t)   t = frame / FPS",
      driver:"t is the frame number divided by the frame rate.",
      body:"Every moving object in a game or an animation is parametric, and the spline curves (Bézier) they travel along are parametric as well.",
      buys:"Camera paths, character animations and particle systems are all driven by t.",
      svg:(col)=><>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,color:col,
        textAlign:"center",padding:"0.3rem 0.5rem 0.45rem",opacity:0.9}}>
        Bézier spline · t ∈ [0, 1]
      </div>
    </>
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:"Same equations, now driving robots, rockets, orbits and game characters."}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm} size="1.07rem" track="0.09em">Parametric Equations in the World</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.24,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
          Everything that moves through space uses parametric equations.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
          Whenever position depends on <b style={{color:pal.warmT}}>time</b>, or on any single
          parameter driving both coordinates at once, parametric equations are the natural
          language. The work in each case is the same, and it is not algebra:
          <b style={{color:pal.warmT}}> identify what is playing the part of t</b>, and everything
          else follows.
        </div>
      </div>
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={pal.warm} icon="↓">Open all four</DoPill>
      </div>
    </motion.div>

    {/* Tile grid: tap one to reveal it. Nothing to read until you choose. */}
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.7rem"}}>
      {apps.map(({col,icon,title},i)=>(
        <motion.button key={i} whileHover={{y:-2}} whileTap={{scale:0.97}}
          onClick={()=>openApp(i)}
          style={{display:"flex",alignItems:"center",gap:"0.6rem",
            padding:"0.7rem 0.85rem",borderRadius:12,cursor:"pointer",textAlign:"left",
            background:openIdx===i?col:dark?`${col}12`:`${col}09`,
            border:`2px solid ${openIdx===i?col:`${col}44`}`,
            color:openIdx===i?"#fff":col,transition:"all 0.18s",position:"relative"}}>
          <span style={{fontSize:"1.3rem",flexShrink:0}}>{icon}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.06rem",fontWeight:700,lineHeight:1.25}}>{title}</span>
          {explored.has(i)&&<span style={{position:"absolute",top:6,right:8,fontSize:"0.85rem",
            opacity:openIdx===i?1:0.8}}>✓</span>}
        </motion.button>
      ))}
    </div>

    {/* Progress */}
    <div style={{display:"flex",justifyContent:"center",gap:"0.35rem",marginBottom:"0.9rem"}}>
      {apps.map((_,i)=>(
        <div key={i} style={{width:explored.has(i)?26:8,height:6,borderRadius:3,
          background:explored.has(i)?pal.sage:dark?"rgba(255,255,255,0.14)":"rgba(0,0,0,0.12)",
          transition:"all 0.25s"}}/>
      ))}
    </div>

    <AnimatePresence mode="wait">
      {openIdx===null
        ? <motion.div key="prompt" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            style={{textAlign:"center",padding:"1.6rem 1rem",borderRadius:13,marginBottom:"1rem",
              border:`1.5px dashed ${pal.bdr}`,fontFamily:"'Fraunces',serif",fontSize:"1.05rem",
              color:pal.ink2,fontStyle:"italic"}}>
            Pick one above and its equations draw themselves.
          </motion.div>
        : (()=>{const{col,icon,title,eq,driver,body,buys,svg}=apps[openIdx];return(
          <motion.div key={openIdx}
            initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}}
            transition={{duration:0.22}}
            style={{borderRadius:13,overflow:"hidden",marginBottom:"1rem",
              border:`2px solid ${col}44`}}>
            {/* Header */}
            <div style={{padding:"0.7rem 1.1rem",
              background:dark?`${col}14`:`${col}09`,
              borderBottom:`1px solid ${col}33`,
              display:"flex",gap:"0.8rem",alignItems:"center"}}>
              <span style={{fontSize:"1.3rem"}}>{icon}</span>
              <div>
                {/* The parametric pair is the whole reason each of these four
                    applications is on the slide, so it is not the smallest
                    text in its own card. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
                  color:col,fontWeight:800,lineHeight:1.3}}>{title}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                  color:col,opacity:0.9,marginTop:"0.18rem",lineHeight:1.45}}>{eq}</div>
              </div>
            </div>
            {/* SVG illustration */}
            <div style={{background:dark?"#0e0c08":"#fafaf6",
              borderBottom:`1px solid ${col}22`}}>
              {svg(col)}
            </div>
            {/* Body */}
            {/* Three zones per application rather than one four-line
                paragraph carrying three beats at once: what plays the part of
                t here, which is the thing you have to identify to use any of
                this, the description, and what the parametric form buys you
                that nothing else would. */}
            <div style={{padding:"0.85rem 1.1rem",
              background:dark?"rgba(0,0,0,0.05)":"transparent"}}>
              <div style={{borderRadius:11,padding:"0.6rem 0.85rem",marginBottom:"0.65rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:col,marginBottom:"0.22rem"}}>
                  what plays the part of t
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45}}>{driver}</div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                color:pal.ink,lineHeight:1.78,marginBottom:buys?"0.6rem":0}}>{body}</div>
              {buys&&<div style={{paddingTop:"0.55rem",borderTop:`1px solid ${pal.bdr}`,
                display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:col,flexShrink:0,
                  paddingTop:"0.24rem"}}>and so</span>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink2,lineHeight:1.72}}>{buys}</div>
              </div>}
            </div>
          </motion.div>
        )})()}
    </AnimatePresence>

    {explored.size<apps.length&&<div style={{textAlign:"center",marginBottom:"1rem",
      fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.ink2}}>
      {explored.size} of {apps.length} opened
    </div>}

    {/* This question needs the fact that a parameter does not measure
        distance along the curve, which is taught on the calculus slide, the
        one that owns the live speed readout, where the green number visibly
        rises and falls while t ticks evenly. The claim being judged is set
        apart as the thing under test rather than buried at the end of a
        run-on sentence. */}
    {explored.size>=apps.length&&<MCQ dark={dark}
      topic="Parameter against distance"
      accent={"#c04000"}
      /* last: the closing question of the whole module, and the one that
         decides whether the reader has understood what t was ever for. */
      flavour="last"
      bridge="Across those four applications t was seconds, then an angle, then a frame count, while the curve stayed put. Below is a claim about t that names no meaning at all."
      coachTip="Two midpoints are in play: halfway through the range of t, and halfway along the curve by length. Whether they land together depends on the speed."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["a Bézier curve","t runs from 0 to 1"].map(s=>(
            <span key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{s}</span>
          ))}
        </div>
        <div style={{borderLeft:`5px solid ${pal.warm}`,borderRadius:"0 12px 12px 0",
          padding:"0.7rem 1rem",marginBottom:"0.6rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,
          fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>
          "At t = 0.5 the point is exactly halfway along the curve."
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Is that <b style={{color:pal.warmT}}>true or false</b>, and for what reason?
        </div>
      </>}
      options={[
        "False : t=0.5 is the midpoint of the parameter, not of the arc length",
        "True : t=0.5 always gives the geometric midpoint",
        "True : Bézier curves are linear in t",
        "False : Bézier curves don't use parametric equations",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c04000"} steps={[
          <>Distance along a curve is <strong>speed × time</strong>, and the speed of a Bézier curve is not constant.</>,
          <>So halfway through t is not halfway through the distance.</>,
          <>The true midpoint is at whatever t makes the arc length come out at <strong>half the total</strong>, and only a constant-speed parametrisation puts that at <strong>0.5</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label="The other false option">
          The option claiming Bézier curves do not use parametric equations is wrong for a completely
          different reason: they are parametric, and that is their entire definition.
        </ExNote>
      </>}
      takeaway={<>Any time something must move at a steady pace along a path, the parameter has to be re-fitted to the arc length first. This is the one place where the difference between a curve and its parametrisation stops being a subtlety and becomes a bug you can see on screen.</>}
      hint="Two options say true and two say false, so the verdict on its own will not get you there: the reason bolted onto each one has to survive as well. Test every reason against the ellipse you scrubbed through on the calculus slide."
      onAnswer={v=>{if(v){setAns(true)}}}
    />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.22rem",color:pal.ink,lineHeight:1.85}}>
        <b style={{color:pal.sageT}}>t measures progress through the equations, not distance along
        the curve.</b> Which is why the first thing to ask about any real parametric model is what
        its parameter actually is: seconds, an angle, a frame count, or nothing physical at all.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="projectile · robotics · orbits · Bézier · name the parameter first"/>
      <Next dark={dark} onClick={next} label="Go to Practice →"/>
    </motion.div>}
  </>
}





// ── Assembly ──────────────────────────────────────────────────────────────────
function buildSlides(){
  return[
    {accent:"#c8602a",content:(dark,next)=><Par_S1 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><Par_S2 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><Par_S3 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Par_S4 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><Par_S5 dark={dark} next={next}/>},
    {accent:"#c03050",content:(dark,next)=><Par_S6 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><Par_S7 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><Par_S8 dark={dark} next={next}/>},
  ]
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
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  const MSGS=[
    // One sentence each, no throat-clearing, no promises.
    "This is where y=f(x) stops being enough.",
    "There's a hidden clock behind this circle, and you're about to meet it.",
    "Watch t vanish and leave a plain equation behind.",
    "Here calculus stops caring what t is and just wants the slope.",
    "Three lines of math, and you get something you'd frame on a wall.",
    "Bernoulli dared the best mathematicians alive to find this curve.",
    "Polar coordinates were secretly parametric all along.",
    "Last stretch: a thrown ball, a robot arm and a Pixar elbow all run on this.",
  ]
  // All three deferred calls in this component, the opening line, the
  // scroll-and-narrate on Next and the scroll on Previous, go through
  // `later`. With no handle kept, leaving the module inside the delay leaves
  // them firing into a dead tree, and the 800ms one can narrate a module
  // already navigated out of.
  useEffect(()=>{piSilence();stopSpeaking();later(()=>{coachSay("exploring",MSGS[0])},800)},[])

  function goNext(){
    if(slide===slides.length-1){onComplete?.();onGoToPractice?.();return}
    stopSpeaking()
    const next=Math.min(slide+1,slides.length-1)
    setSlide(next)
    setVisited(v=>v.has(next)?v:new Set(v).add(next))
    later(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
      coachSay("exploring",MSGS[next])
    },80)
  }

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",letterSpacing:"0.2em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.6rem"}}>Parametric Equations</div>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
          <span style={{color:pal.warmT}}>x</span><span style={{color:pal.ink}}>(t), </span>
          <span style={{color:pal.sageT}}>y</span><span style={{color:pal.ink}}>(t)</span>
        </div>
        <svg width="110" height="88" viewBox="0 0 110 88" style={{flexShrink:0,opacity:0.65}}>
          <motion.path d="M10 44 C 10 10, 55 10, 55 44 C 55 78, 100 78, 100 44 C 100 10, 55 10, 55 44 C 55 78, 10 78, 10 44"
            fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.6,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>Beyond y = f(x).</h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>
        Let x and y both depend on a hidden variable t and the curve is suddenly allowed to loop,
        spiral and double back over itself. Circles, cycloids, Lissajous figures, Bézier splines:
        parametric equations draw the lot of them.
      </p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🎢",label:"Roller coaster paths"},
          {icon:"🚀",label:"Projectile motion"},
          {icon:"🎨",label:"Computer animation curves"},
          {icon:"🛰️",label:"Orbital mechanics"},
        ].map((app,i)=>(
          <motion.div key={app.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
            style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center"}}>
            <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
            <div style={{fontSize:"0.95rem",color:pal.ink2,lineHeight:1.35}}>{app.label}</div>
          </motion.div>
        ))}
      </div>

      {/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={17} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Normally you ask what y does when x moves. A parametric curve asks something better: <b style={{color:pal.ink}}>what does the point do when time moves?</b> A curve that no y = f(x) could ever draw gets one equation for x, one for y, and becomes ordinary.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
      {[
        {key:"learn",icon:"📈",label:"Learn",accent:pal.warm,desc:"Eight slides, in order: where y=f(x) runs out, t as parameter, elimination, calculus, famous curves, the cycloid, polar, and what it is all for."},
        {key:"practice",icon:"✏️",label:"Practice",accent:pal.sage,desc:"Sixteen questions, three lives, two hints. Lose the third life and the run stops there."},
      ].map(({key,icon,label,desc,accent})=>(
        <motion.button key={key}
          whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}}
          onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()}
          style={{background:pal.card,border:`2px solid ${pal.bdr}`,
            borderTop:`4px solid ${accent}`,borderRadius:16,
            padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",color:accent,marginBottom:"0.5rem"}}>{icon}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
          <div style={{fontSize:"1.02rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
        </motion.button>
      ))}
    </div>
  </motion.div>
  )

  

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
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,
          padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.76rem",fontWeight:600,
          fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
          textTransform:"uppercase",cursor:"pointer",minHeight:40,
          display:"flex",alignItems:"center",gap:"0.4rem",
          boxShadow:`0 2px 8px ${pal.warm}14`}}>
        <span aria-hidden="true">←</span> Previous
      </motion.button>
      <div style={{flex:1}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",
        letterSpacing:"0.08em",color:pal.ink2}}>{slide+1} / {slides.length}</div>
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
              </motion.div>
            </div>
          )
        })}
      </div>
      <div style={{height:"3rem"}}/>
    </div>
  </div>
}
