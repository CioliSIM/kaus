import React,{ useState, useEffect, useRef, createContext, useContext } from "react"
import{motion,AnimatePresence}from"framer-motion"
import{piPresence,piSilence}from"../CoachOverlay"
import{stopSpeaking,CoachRead}from"../Coach"
import Coach from"../Coach"
import ChapterVoice from "../ChapterVoice"
import AskBlock from "../AskBlock"
import{CoachGuide}from"../CoachCompanion"

//  Palette 
const P=(dark)=>({
  ink:  dark?"#eceae4":"#0e0f12",
  ink2: dark?"#8a8880":"#52535a",
  bg2:  dark?"#12141a":"#f4f2ee",
  bdr:  dark?"#1e2028":"#d8d5ce",
  card: dark?"#181a22":"#ffffff",
  blue: dark?"#4a82d4":"#1a4a9e",   // primary, deep market blue
  blue2:dark?"#2a5aaa":"#0e3070",   // darker
  gold: dark?"#d4a820":"#b88c10",   // value / return
  red:  dark?"#d44030":"#b82010",   // risk / loss
  teal: dark?"#30a090":"#1a7060",   // accent
})

//  Helpers 
function eur(n){return"€"+n.toLocaleString("it-IT",{minimumFractionDigits:0,maximumFractionDigits:0})}
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}

// Browsers cap how many live AudioContexts one page may hold (Chrome around
// six) and none of them are ever closed here, so building a fresh one per
// call eventually makes the constructor throw, the catch swallows it, and the
// module goes silent with nothing in the console. One context is created on
// first use and reused; it is resumed on each use because a context built
// before the first user gesture starts suspended.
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

// A setTimeout that keeps no handle goes on firing after the component that
// scheduled it has gone, into a dead tree, holding its whole closure alive,
// and the module unmounts on navigation. `later` is the same call with the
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

// Anti-repeat picker for coach lines that fire from repeatable per-question
// interactions. Pass a ref (useRef(-1)) local to the one call-site so the
// exact same line never lands twice in a row for that spot.
function randomVariant(arr,ref){
  if(!arr||arr.length===0)return""
  if(arr.length===1)return arr[0]
  let idx=Math.floor(Math.random()*arr.length)
  if(idx===ref.current)idx=(idx+1)%arr.length
  ref.current=idx
  return arr[idx]
}

// Pi's reaction pools for the MCQ feedback box: warm, varied, never a scold
// on a wrong pick. One short sentence each, so the coach says the smallest
// true thing and nothing else.
const CORRECT_LINES=[
  "That's the one.",
  "Yes. And the arithmetic that does it looks embarrassingly boring.",
  "Right. The exponent is where all the drama lives.",
  "Exactly. Same formula, different costume, every time.",
  "Yes, and the number is bigger than it has any right to be.",
  "That's it. Banks have been running that line for centuries.",
  "Correct. The pitch and the arithmetic disagree, and the arithmetic wins.",
  "Yes. A euro now and a euro later are different animals.",
  "Right, and I still find that slightly unreasonable.",
  "That one took me a fortnight to believe. It is true anyway.",
]
const MCQ_WRONG_LINES=[
  "No. The obvious answer and the true one part ways right here.",
  "Not that one. Look again at what's sitting in the exponent.",
  "Wrong, but it's the wrong everyone tries first.",
  "Close, and close is a different number.",
  "Not it. Which rate belongs to which period?",
  "No. Something in there is compounding while you look away.",
  "Off. Go back a step and watch where the years get in.",
  "Nope. Straight-line thinking, and money does not move in straight lines.",
]

// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one of the module, so consecutive questions do not
// look identical. `bridge` gives Pi a line written for THAT question,
// carrying over from what the slide has just taught. There is no
// interchangeable pool behind it: a challenge either has something worth
// saying or Pi says nothing.
const CHALLENGE_FLAVOURS={
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// The CHALLENGE banner, extracted from inside MCQ and extended with
// `flavour`: the icon, the wording and the rule under it differ per question
// instead of nine identical headers in a row.
function ChallengeHead({dark,accent,topic,flavour="work"}){
  const pal=P(dark)
  const col=accent||pal.gold
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return(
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
        {topic&&(
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
            letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#12141a":"#fff",
            background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>
        )}
      </div>
      {FLAV.rule==="solid"
        ? <div style={{position:"relative",height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
            background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
        : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
            borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
    </>
  )
}

// Pi hands over from the lesson to the test, ABOVE the question, because it
// is about what you have just read rather than about a question you have not
// reached yet.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return(
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
    </div>
  )
}


// An instruction is never prose here. It is a two or three word imperative on
// a pill with a looping motion cue, so the affordance is visual.
function DoPill({dark,color,cue="↔",children,center=true}){
  const pal=P(dark)
  const col=color||pal.blue
  return(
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

// One eyebrow and heading treatment for every slide in the module, extracted
// so the same markup is not repeated inline on each: a small colored tick
// before the eyebrow as a graphic anchor that reads as a new section before
// the word does, the eyebrow widely tracked at 0.88rem, and the heading at
// 1.76rem by default, a notch heavier and tightly tracked so the extra size
// reads as considered.
function SlideEyebrow({dark,eyebrow,children,accent,size,center}){
  const pal=P(dark)
  const col=accent||pal.blue
  return(
    <>
      {eyebrow&&(
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.62rem",
          justifyContent:center?"center":"flex-start"}}>
          <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            color:col,textTransform:"uppercase",letterSpacing:"0.15em"}}>
            {eyebrow}
          </div>
        </div>
      )}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:size||"1.76rem",fontWeight:800,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"1rem",
        textAlign:center?"center":"left"}}>
        {children}
      </div>
    </>
  )
}

// Per-slide narration that blocks nothing: Pi has one short line about the
// slide's topic and does not speak on mount. It waits for the first
// interaction (pointerdown or scroll), speaks once, then gets out of the way,
// and it never gates the content below it.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves answers, while this intro arms its listener on `window`, which
  // does not care which slide is on screen. Clicking Next is itself a
  // pointerdown, so the slide being left would open ITS intro while hidden
  // and speak with priority, interrupting whatever else is talking; two
  // guides then advance against each other and the visible box dies mid
  // sentence. A slide hidden with display:none has no offsetParent, while one
  // merely scrolled past still has one, and that is the distinction this test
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

//  Shared UI 
function Badge({dark,label}){const pal=P(dark);return(
  <div style={{background:dark?"rgba(26,74,158,0.15)":"rgba(26,74,158,0.07)",border:`1.5px solid ${pal.blue}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.blue,fontWeight:700,textAlign:"center",letterSpacing:"0.04em"}}>{label}</div>
)}

function Next({dark,onClick,label}){const pal=P(dark);return(
  <motion.button whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.blue}44`}} whileTap={{scale:0.97}} onClick={onClick}
    style={{width:"100%",padding:"0.9rem",background:pal.blue,border:"none",borderRadius:12,color:"#fff",fontSize:"1.15rem",fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",boxShadow:`0 6px 20px ${pal.blue}44`,letterSpacing:"0.04em"}}>
    {label||"Continue →"}
  </motion.button>
)}

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT this module's blue or its loss red: those two mean
// "correct" and "incorrect" everywhere in this file, and an option must not
// look like it is already giving the answer away before a pick.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────
// One paragraph gives every explanation the same shape however different its
// content. These four pieces are the vocabulary an explanation is built from
// instead; a call site picks the one or two that fit ITS idea, which is what
// keeps every explanation looking like itself rather than like a template.
// See _EXPLANATION_STANDARD.md.
//
// NOTE on the palette: this module's P() is blue / blue2 / gold / red / teal.
// There is no `sand`, no `warm` and no `sage` here, so the kit's fallback
// accent is pal.gold and never the sand or warm the other modules default to.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.gold
  return<div style={{display:"grid",gap:"0.6rem",marginTop:"0.2rem",
    gridTemplateColumns:`repeat(auto-fit,minmax(${items.length>2?150:200}px,1fr))`}}>
    {items.map((it,i)=>{
      const c=it.color||col
      return<motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        transition={{delay:0.1+i*0.11,type:"spring",stiffness:300,damping:24}}
        style={{borderRadius:14,padding:"0.75rem 0.85rem 0.85rem",
          border:`1.5px solid ${c}4d`,background:dark?`${c}14`:`${c}0d`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
          color:c,lineHeight:1.1,marginBottom:"0.3rem"}}>{fixExp(it.term)}</div>
        <div style={{fontSize:"1.22rem",color:pal.ink,fontWeight:700,lineHeight:1.35}}>{fixExp(it.does)}</div>
        {it.note&&<div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.25rem"}}>{fixExp(it.note)}</div>}
      </motion.div>
    })}
  </div>
}

export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.gold
  // Numbered boxes make every argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines is not already
  // telling them. The steps hang off one accent rail, each arriving under the
  // one before it, and the last line, where the answer actually lands,
  // carries the weight.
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
  const col=accent||pal.gold
  return<motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
    transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
    style={{marginTop:"0.75rem",borderRadius:14,overflow:"hidden",border:`1.5px solid ${col}59`}}>
    <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,
        color:col,lineHeight:1.2,letterSpacing:"0.01em"}}>{fixExp(formula)}</div>
    </div>
    {caption&&<div style={{padding:"0.8rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

export function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.gold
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

function Hint({hint,dark,accent}){const pal=P(dark);const[s,set]=useState(false);if(!hint)return null;const col=accent||pal.gold;return(
  <div style={{marginBottom:"0.9rem"}}>
    {!s?<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}} onClick={()=>{set(true);playSound("tick")}}
      animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
      transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
      style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.15rem",fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",color:col,fontWeight:700,letterSpacing:"0.04em"}}>
      <motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
        style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
      <span>Need a hint?</span>
    </motion.button>
    :<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
      transition={{type:"spring",stiffness:300,damping:20}}>
      <div style={{borderRadius:14,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
        <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,padding:"0.65rem 1.15rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
            style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
        </div>
        {/* The hint body is the payload, not the button: it is set at
            1.23rem, a string hint arrives one sentence at a time with a
            stagger instead of as a block, and anything an author marked
            with <strong> gets the same monospace-plus-coloured-rule
            treatment the explanation panel uses, so a formula or a rate
            inside a hint reads as one. `fixExp` runs on every fragment,
            so superscripts keep working and no call site has to change. */}
        <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",border:`1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
          {/* Pi delivers the hint directly, and each sentence is its own
              beat, so a two-sentence hint reads as two moves that can be
              made. Pi is silent here on purpose: the text beside the
              portrait IS the delivery, and a second voice over the
              challenge coach would be two Pis at once. */}
          {/* A hairline rail with a dot on each beat expresses the
              sequence by position rather than by notation. A 0.72rem
              numeral inside a 22px filled disc is too small to read
              comfortably and too heavy to ignore, so it does the worst of
              both, and it carries no information either, because two or
              three sentences read top to bottom already ARE in order. The
              last dot wears a soft ring, so the payoff line is marked as
              the landing point without a word. Each marker sits in a cell
              exactly one line-height tall and centres inside it, so it
              lands on the first line at any type size instead of being
              nudged there by a hand-tuned margin that drifts whenever the
              type size changes. */}
          {(()=>{
            const parts=(Array.isArray(hint)
              ? hint
              : typeof hint==="string"
              ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
              : [hint])
            const many=parts.length>1
            const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
            return(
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
                    return(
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
                          lineHeight:1.68,display:"block",flex:1,minWidth:0}}>{fixExp(part)}</span>
                      </motion.div>
                    )
                  })}
                </div>
              </div>
            )
          })()}
        </div>
      </div>
    </motion.div>}
  </div>
)}

// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide that took a second pass gets the
// better sentence, because it is the one that actually taught something.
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
  const ring = [pal.blue, pal.teal, pal.gold].filter(Boolean)
  const col = accent || ring[h % (ring.length || 1)] || pal.ink2
  const first = cur.first, hints = cur.hints
  const missed = n - first
  const s = hints === 1 ? "" : "s"
  let mood = "idle", line = null
  if (n === 1 && first && !hints){
    mood = "correct"
    line = one([
      <>First go, hint untouched. Nothing here was new to you.</>,
      <>One question, one answer, no hint. You already had this one.</>,
      <>Straight through. Remember which slides cost you nothing, those are the ones to sprint.</>,
    ])
  } else if (n === 1 && first){
    mood = "correct"
    line = one([
      <>Right first time, with the hint open. Asking what a question means is not the same as not
        knowing the answer.</>,
      <>The hint told you what was being asked. The answer was still yours.</>,
    ])
  } else if (n === 1 && hints){
    mood = "thinking"
    line = one([
      <>Hint open and it still took {cur.tries === 2 ? "a second go" : cur.tries + " goes"}. Good.
        The hint was not the missing piece, so now you know which step was.</>,
      <>Read the hint, still wrong first time. So the gap was never the wording, it was the step
        underneath, and you just walked straight into it.</>,
    ])
  } else if (n === 1){
    mood = "thinking"
    line = one([
      <>You came back to it. That's the part that counts: an answer you get after being wrong is the
        only one you can be sure is yours.</>,
      <>More than one go, so this is the version of the slide you will still have next week. The
        easy ones fade.</>,
    ])
  } else if (missed === 0 && hints === 0){
    mood = "correct"
    line = one([
      <>All {n} first time, no hints. This slide had nothing to teach you, which is worth knowing
        before you spend an afternoon on the next one.</>,
      <><b style={{ color: col }}>{n}</b> for {n}, no hints. Nothing new here, so move quicker
        through this part than you were planning to.</>,
      <>All {n} straight in, hints untouched. Take the free pass and spend it on the slide that
        fights back.</>,
    ])
  } else if (missed === 0){
    mood = "correct"
    line = one([
      <>All {n} first time, {hints} hint{s} opened. Opening a hint is asking a question, and asking
        is the entire activity here.</>,
      <>{n} out of {n}, {hints} hint{s} read on the way, and{" "}
        {hints === 1 ? "it cost you nothing" : "not one of them cost you an attempt"}. A hint opened
        before you answer is a question, not a failure.</>,
    ])
  } else if (first === 0){
    mood = "thinking"
    line = one([
      <>Not one of those {n} landed first time, and nothing has gone wrong. You now know exactly
        which step you do not have. Most people read for an hour and come away with less.</>,
      <>{n} questions, {cur.tries} attempts, none of them clean. That's the slide where the thing
        you were missing finally showed itself.</>,
    ])
  } else {
    mood = "thinking"
    line = one([
      <><b style={{ color: col }}>{first}</b> of {n} first time. {missed === 1
        ? <>The one you came back to will still be here next week. Look at it again before you
            move.</>
        : <>The {missed} you came back to will still be here next week. Those are the ones to look
            at again.</>}</>,
      <><b style={{ color: col }}>{first}</b> went straight in, {missed} did not. The {missed === 1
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.gold
  const[wrong,setWrong]=useState(new Set())
  const[solved,setSolved]=useState(false)
  const[lastPick,setLastPick]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const nc=shuffled.indexOf(correct)
  // Pi's reaction is computed once per pick and reused as both the visible
  // header text and the exact string handed to the embedded Coach's `message`
  // prop, so what is said out loud always matches what is already on screen,
  // which never depends on speech succeeding.
  const[reaction,setReaction]=useState("")
  // The anti-repeat ref pair can come from outside. A ref created fresh
  // inside every MCQ instance only ever stops ONE question repeating itself,
  // never two siblings on the same slide independently landing on the same
  // line. A slide that mounts several questions passes down ONE shared pair
  // so every sibling draws from the same memory of what was just said; a
  // single-question slide passes nothing and keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies here, the
  // trap, which number goes in the exponent. There is no pooled fallback
  // behind it, because a generic tease fills the slot without connecting the
  // lesson to the question, so every call site supplies a bespoke `bridge`
  // instead. The read does not speak, so nothing has to be held back until
  // the bridge has finished talking.
  function pick(i){
    if(solved||wrong.has(i))return
    setLastPick(i)
    if(i===nc){
      setSolved(true);playSound("correct")
      setReaction(randomVariant(CORRECT_LINES,correctMsgRef))
      onAnswer?.(true)
    }else{
      setWrong(prev=>new Set([...prev,i]));playSound("wrong")
      setReaction(randomVariant(MCQ_WRONG_LINES,wrongMsgRef))
      onAnswer?.(false)
    }
  }
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own, and the options in
  // a responsive grid with one hue per letter, dealt in one at a time. See
  // _EXPLANATION_STANDARD.md.
  return(
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* A real CHALLENGE banner sits above every single question here:
          an icon, the word itself, a colored underline, so there is zero
          ambiguity that the slide has shifted from reading to being
          tested, and the topic label is a small filled tag beside it
          rather than carrying the whole weight alone. The banner is
          <ChallengeHead/>, driven by `flavour`, so the nine challenges in
          this module do not wear nine identical headers. Pi's hand-over
          from the lesson sits above it, where the thing it talks about
          still is. */}
      <CoachBridge dark={dark} bridge={bridge} answered={lastPick!==null}/>
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>

      <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        {/* Pi sits inside this card rather than above it. A read placed
            above the question comments on something the reader has not
            reached yet; the question lands first and the read of it
            follows, as a quiet line in a block of its own rather than a
            second talking portrait. */}
        <AskBlock node={fixExp(q)} col={col} dark={dark}/>
        {/* `coachTip` is destructured above and rendered here: Pi's read
            of the question, under the ask. */}
        <CoachRead tip={coachTip} dark={dark} col={col} id="fin-mcq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><Hint hint={hint} dark={dark} accent={col}/></div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {lastPick===null?`Pick one of ${options.length}`:solved?"Solved":"Try another"}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
      </div>
      <div style={{position:"relative",display:"grid",gap:"0.65rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>
        {shuffled.map((orig,i)=>{
          const hue=OPT_HUES(dark)[i%4]
          const isW=wrong.has(i),isC=i===nc,show=solved||isW
          const markCorrect=show&&isC,markWrong=isW
          const shaking=isW&&lastPick===i
          const dimmed=(solved&&!isC)||(lastPick!==null&&!solved&&!isW)
          let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
          if(markCorrect){bg=dark?"rgba(26,74,158,0.22)":"rgba(26,74,158,0.09)";brd=pal.blue;txt=pal.blue;fw=800;sh="0 6px 20px rgba(26,74,158,0.26)"}
          else if(markWrong){bg=dark?"rgba(200,56,32,0.2)":"rgba(200,56,32,0.08)";brd="#c83820";txt="#c83820";sh="0 6px 20px rgba(200,56,32,0.2)"}
          return<motion.button key={i}
            initial={{opacity:0,y:14,scale:0.97}}
            animate={shaking?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
            transition={shaking?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
            whileHover={solved||isW?{}:{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
            whileTap={{scale:solved||isW?1:0.975}} onClick={()=>pick(i)}
            style={{textAlign:"left",padding:"0.95rem 1.05rem",borderRadius:15,
              border:`2px solid ${brd}`,background:bg,color:txt,fontWeight:fw,
              fontSize:"1.16rem",lineHeight:1.4,cursor:solved||isW?"default":"pointer",
              fontFamily:"'Fraunces',serif",
              display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",boxShadow:sh}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:markCorrect?pal.blue:markWrong?"#c83820":`${hue}1f`,
              border:`1.5px solid ${markCorrect?pal.blue:markWrong?"#c83820":`${hue}80`}`,
              color:(markCorrect||markWrong)?"#fff":hue}}>
              {markCorrect?"✓":markWrong?"✗":String.fromCharCode(65+i)}
            </span>
            <span style={{minWidth:0}}>{fixExp(options[orig])}</span>
          </motion.button>
        })}
      </div>
      {/* Pi's reaction lives directly inside this feedback box, the one
          spot on screen guaranteed visible the instant an option is
          picked, because it is the box that pick just opened. It fires on
          every pick, right or wrong; once the correct option is picked
          the card stops accepting picks, so that panel stays. */}
      {lastPick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
          background:solved?(dark?"rgba(26,74,158,0.12)":"rgba(26,74,158,0.07)"):(dark?"rgba(200,56,32,0.14)":"rgba(200,56,32,0.08)"),
          border:`2px solid ${solved?pal.blue:"#c83820"}`,
          boxShadow:solved?"0 6px 22px rgba(26,74,158,0.18)":"0 6px 22px rgba(200,56,32,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={solved?"correct":"wrong"} message={reaction||(solved?"That's it.":"No, not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/>
        </div>
        {/* A labeled "why" header separates this block from the reaction
            above it, and the scoped `.mcq-explain` rule gives every
            <strong> already written into these explanations, the computed
            euro amounts, rates and conclusions, an automatic monospace
            with a coloured rule under it in ITS OWN inline color, so the
            numbers stand out of the prose around them without a single
            explanation string being rewritten. */}
        {/* The one sentence worth carrying away leads, at heading size,
            directly under Pi's reaction, and the working that explains
            where it comes from follows. A grey pill around every computed
            value cuts the sentence into pieces while telling the reader
            only that a number is a number, so the value keeps its
            monospace and gains a coloured rule underneath instead,
            staying inside the sentence that gives it its meaning. */}
        <div className="mcq-explain">
          <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
          {solved&&takeaway&&(
            <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
              style={{marginBottom:"0.9rem",padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
                border:`2px solid ${pal.gold}`,
                background:dark?`${pal.gold}1e`:`${pal.gold}12`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
                letterSpacing:"0.13em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.4rem"}}>
                The point
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
                fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                {fixExp(takeaway)}
              </div>
            </motion.div>
          )}
          <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
            <span style={{fontSize:"1.05rem"}}>{solved?"📐":"↺"}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",
              color:solved?pal.blue:"#c83820"}}>{solved?"How it follows":"Not that one"}</span>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>
            {solved?fixExp(explanation):"Nothing is locked. Pick again."}
          </div>
        </div>
      </motion.div>}
    </div>
  )
}

//  Intro Slide (not numbered) 
function QF_Intro({next,dark}){
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])

  // The one number the whole slide builds toward: a live-ticking balance,
  // counting up the way a dashboard total would, instead of sitting still
  // inside a static chart.
  const TARGET=149745
  const[balance,setBalance]=useState(10000)
  useEffect(()=>{
    const start=performance.now(), dur=2600, from=10000
    let raf
    function tick(now){
      const t=Math.min(1,(now-start)/dur)
      const eased=1-Math.pow(1-t,3)
      setBalance(Math.round(from+(TARGET-from)*eased))
      if(t<1) raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(raf)
  },[])

  // Real-world grounding, scrolling past like a market ticker tape rather
  // than sitting in a row of icon cards.
  const TICKER=[
    {sym:"IDX",text:"Index fund, 40yr hold",chg:"+7.0%",up:true},
    {sym:"MTG",text:"30-year mortgage payoff",chg:"amortized",up:false},
    {sym:"BND",text:"Government bond pricing",chg:"discounted",up:false},
    {sym:"OPT",text:"Options, priced to the cent",chg:"+/-",up:true},
    {sym:"PEN",text:"Retirement account growth",chg:"+7.0%",up:true},
  ]

  // The statement's line items: the core concept, that compounding beats
  // simple growth, delivered as itemized rows and not as a boxed callout.
  const LINES=[
    {label:"Opening balance",value:"€10,000",note:null},
    {label:"Rate applied",value:"7%/yr, compounding",note:null},
    {label:"Term",value:"40 years",note:null},
    {label:"vs. a savings account at 1%/yr",value:"€14,889",note:"faded",dim:true},
    {label:"Net difference, same €10,000",value:"€134,856",note:"gold",gold:true},
  ]

  return(
    <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"One idea, that money has a time dimension, and it carries you the whole way to option pricing."},
    ]}/>
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5}}>

      {/* Eyebrow and hero statement, the same enlarged treatment as every
          other slide in the module, one notch bigger again because this
          is the module's opening statement. */}
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Quantitative Finance" size="2.05rem">
        The mathematics that moves markets, prices risk, and{" "}
        <span style={{color:pal.blue}}>builds wealth.</span>
      </SlideEyebrow>

      {/* THE STATEMENT, a bank-statement and dashboard panel. The hero is
          a live-ticking balance, and the core concept arrives as itemized
          rows on the statement, not as a separate callout card. */}
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
        style={{borderRadius:14,overflow:"hidden",marginBottom:"1rem",
          border:`1.5px solid ${pal.bdr}`,
          boxShadow:dark?"0 6px 26px rgba(0,0,0,0.35)":"0 6px 26px rgba(0,0,0,0.08)"}}>

        {/* Statement header */}
        <div style={{padding:"0.6rem 1rem",background:dark?"#0c0e16":"#0e1420",
          display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",color:"#8aa0c8",
            letterSpacing:"0.12em",textTransform:"uppercase"}}>Growth Statement</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",color:"#8aa0c8"}}>40-YR PROJECTION</span>
        </div>

        {/* Live-ticking balance */}
        <div style={{padding:"1.1rem 1rem 0.8rem",textAlign:"center",
          background:dark?"#0c0e16":"#0e1420"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",color:"#8aa0c8",
            letterSpacing:"0.08em",marginBottom:"0.3rem"}}>CURRENT BALANCE</div>
          {/* This balance is the hero of the opening slide, so it is set
              at 2.45rem, and the growth reading beside it is a live value
              meant to be watched climbing, so it gets real size too
              rather than reading as a footnote. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.45rem",fontWeight:800,color:"#fff",
            lineHeight:1.15,letterSpacing:"-0.02em"}}>
            {eur(balance)}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.gold,marginTop:"0.25rem"}}>
            ▲ +{Math.round((balance/10000-1)*1000)/10}% since year 0
          </div>
        </div>

        {/* Ticker tape: real-world grounding, scrolling past. */}
        <div style={{overflow:"hidden",borderTop:`1px solid ${pal.blue}33`,borderBottom:`1px solid ${pal.blue}33`,
          background:dark?"#0a0c12":"#0a101c",padding:"0.5rem 0"}}>
          <motion.div animate={{x:["0%","-50%"]}} transition={{duration:16,ease:"linear",repeat:Infinity}}
            style={{display:"flex",gap:"1.6rem",width:"max-content"}}>
            {[...TICKER,...TICKER].map((t,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:"0.5rem",flexShrink:0}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,color:"#fff"}}>{t.sym}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"0.95rem",color:"#8aa0c8"}}>{t.text}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
                  color:t.up?pal.gold:"#8aa0c8"}}>{t.up?"▲":"·"} {t.chg}</span>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Itemized lines: the core concept, delivered as statement rows. */}
        <div style={{background:dark?"#0f1119":"#fff",padding:"0.3rem 1rem 0.5rem"}}>
          {LINES.map((l,i)=>(
            <motion.div key={l.label} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.5+i*0.12}}
              style={{display:"flex",justifyContent:"space-between",gap:"0.8rem",
                padding:"0.55rem 0",borderBottom:i<LINES.length-1?`1px dashed ${pal.bdr}`:"none"}}>
              {/* These rows ARE the concept of the slide, compounding
                  against simple growth, so they sit at the body floor,
                  with the difference row, the whole point of the
                  statement, taken up to hero scale so the gap reads
                  before the labels do. */}
              <span style={{fontFamily:"'Fraunces',serif",fontSize:l.gold?"1.18rem":"1.15rem",
                color:l.gold?pal.ink:pal.ink2,fontStyle:l.dim?"italic":"normal",fontWeight:l.gold?700:400,
                lineHeight:1.4}}>{l.label}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:l.gold?"1.5rem":"1.15rem",fontWeight:800,
                color:l.gold?pal.gold:l.dim?pal.ink2:pal.ink,whiteSpace:"nowrap"}}>{l.value}</span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"1.3rem"}}>
        Same €10,000. Same 40 years. The whole gap comes from <strong style={{color:pal.blue}}>one equation</strong>{" "}
        applied without flinching: the equation this module opens with, plus the eight ideas modern finance stacks on
        top of it. Nothing needed beforehand. Every idea here gets built from scratch.
      </div>

      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Start: Time Value of Money →"/>
    </motion.div>
    </>
  )
}

//  S1: Time Value of Money 
function QF_S1({next,dark}){
  const pal=P(dark)
  const[choice,setChoice]=useState(null)
  /* One amount makes both trips through the panel below, which is what
     turns the two results into a comparison a reader can be wrong about:
     `pred` holds that prediction and `ran` is the commitment that lets
     the arithmetic speak. Two unrelated amounts run from their defaults
     the moment the panel appears compare nothing. */
  const[amt,setAmt]=useState(1000)
  const[amtStr,setAmtStr]=useState("1000")
  const[rate,setRate]=useState(7)
  const[years,setYears]=useState(5)
  const[pred,setPred]=useState(null)
  const[ran,setRan]=useState(false)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function submit(){
    const v=parseInt(amtStr.replace(/\D/g,""))
    if(!isNaN(v)&&v>0)setAmt(v)
  }

  const growth=Math.pow(1+rate/100,years)
  const fwdVal=amt*growth
  const backVal=amt/growth
  const gain=fwdVal-amt
  const loss=amt-backVal

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"A euro today can grow; a euro next year cannot. That gap is why interest rates exist."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Time Value of Money">
        Would you rather have<br/>
        <span style={{color:pal.blue}}>€1,000 today or €1,000 in a year?</span>
      </SlideEyebrow>
      {/* Two dense paragraphs carrying five beats between them become one
          lead line and one card per beat, with nothing cut. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"0.7rem"}}>
        Almost everyone says today. Almost nobody can say precisely why.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {col:pal.gold,head:"Not impatience",
           body:<>Money in your hand can be invested, and investment earns a return.</>},
          {col:pal.blue,head:"Different quantities",
           body:<>A euro today and a euro in a year only look alike because they share a number.</>},
        ].map(({col,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
              letterSpacing:"0.09em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"1rem"}}>
        That money has a time dimension is the single axiom under every interest rate,
        every mortgage, every bond price and every investment decision ever made.
      </div>
    </motion.div>

    {/* The decision */}
    {!choice&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.blue}45`,
        boxShadow:dark?`0 6px 24px ${pal.blue}18`:`0 4px 16px ${pal.blue}0e`}}>
      <div style={{padding:"0.85rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.ink}}>
          Someone offers you a choice: €1,000 today, or €1,400 in five years.
          You can invest at 7% per year. Which do you take?
        </div>
      </div>
      <div style={{padding:"0.85rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",gap:"0.5rem"}}>
        {/* Only the coloured edge is wanted here, so `border` is declared
            once in the style object below. A second `border` key is dead
            weight that reads as a deliberate reset. */}
        {[
          {id:"now",label:"€1,000 today",col:pal.gold},
          {id:"later",label:"€1,400 in 5 years",col:pal.blue},
        ].map(({id,label,col})=>(
          <motion.button key={id} whileHover={{scale:1.04,y:-2}} whileTap={{scale:0.96}}
            onClick={()=>setChoice(id)}
            style={{flex:1,padding:"0.9rem",borderRadius:12,cursor:"pointer",
              background:dark?`${col}14`:`${col}09`,border:`2px solid ${col}45`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
              color:col,marginBottom:"0.15rem"}}>{label}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>}

    {choice&&<>
    {/* Verdict */}
    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}}
      style={{borderRadius:13,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.blue}50`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`}}>
        {/* The verdict on the decision the reader just made is the answer
            to the slide's opening question, so it leads at heading size
            instead of being the smallest text in its own card. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.blue,marginBottom:"0.3rem",lineHeight:1.35}}>
          {choice==="now"?"✓ Correct. Take the €1,000 today.":"€1,000 today is actually the better deal."}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.78}}>
          At 7%, €1,000 invested today grows to{" "}
          <strong style={{color:pal.blue}}>€1,403</strong> in five years, more than
          the €1,400 offer. The question is always: what is the alternative worth <em>today</em>?
        </div>
      </div>
      <div style={{padding:"0.85rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>

        {/* Notation legend first */}
        <div style={{borderRadius:11,overflow:"hidden",marginBottom:"0.5rem",
          border:`1.5px solid ${pal.bdr}`}}>
          <div style={{padding:"0.45rem 0.9rem",
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            borderBottom:`1px solid ${pal.bdr}`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
            color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.08em"}}>
            Notation
          </div>
          <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
            display:"flex",flexDirection:"column",gap:"0.28rem"}}>
            {[
              {s:"PV",col:pal.gold, d:"Present Value: what money is worth today"},
              {s:"FV",col:pal.blue, d:"Future Value: what money becomes over time"},
              {s:"r", col:pal.teal, d:"rate: annual return or interest rate, as a decimal"},
              {s:"t", col:pal.red,  d:"time: number of years"},
            ].map(({s,col,d})=>(
              <div key={s} style={{display:"flex",alignItems:"center",gap:"0.65rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
                  color:col,width:24,flexShrink:0}}>{s}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink}}>{d}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Two operations, each rendered explicitly for full color
            control. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>

          {/* Compounding */}
          <div style={{borderRadius:13,overflow:"hidden",border:`2px solid ${pal.blue}50`}}>
            <div style={{padding:"0.6rem 1rem",
              background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
              borderBottom:`1.5px solid ${pal.blue}30`,
              display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>Compounding</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"0.96rem",color:pal.ink2,fontStyle:"italic"}}>Today → Future</div>
            </div>
            <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fff",
              display:"flex",flexDirection:"column",gap:"0.5rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
                You have money now. You want to know what it becomes after{" "}
                <strong style={{color:pal.red}}>t</strong> years of growth at rate{" "}
                <strong style={{color:pal.teal}}>r</strong>.
              </div>
              {/* Formula with colored components */}
              <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
                fontSize:"2.2rem",lineHeight:1.1,display:"flex",alignItems:"baseline",
                flexWrap:"wrap",gap:"0.08em",padding:"0.5rem 0.8rem",borderRadius:10,
                background:dark?`${pal.blue}12`:`${pal.blue}08`}}>
                <span style={{color:pal.blue}}>FV</span>
                <span style={{color:pal.ink2,margin:"0 0.18em",fontSize:"1.15rem"}}>=</span>
                <span style={{color:pal.gold}}>PV</span>
                <span style={{color:pal.ink2,margin:"0 0.12em"}}>×</span>
                <span style={{color:pal.ink2}}>(1 +</span>
                <span style={{color:pal.teal,margin:"0 0.05em"}}>r</span>
                <span style={{color:pal.ink2}}>)</span>
                <sup style={{color:pal.red,fontSize:"0.85rem",position:"relative",top:"-0.7em",lineHeight:0}}>t</sup>
              </div>
              {/* The worked line is the proof that the formula above it
                  does what the sentence claims, so it is set at 1.2rem
                  rather than below the body floor. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                padding:"0.4rem 0.8rem",borderRadius:9,
                background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                border:`1px solid ${pal.bdr}`}}>
                <span style={{color:pal.gold}}>€1,000</span>
                <span style={{color:pal.ink2}}>{" "}×{" "}</span>
                <span style={{color:pal.teal}}>1.07</span>
                <sup style={{color:pal.red,fontSize:"0.8rem",position:"relative",top:"-0.5em",lineHeight:0}}>5</sup>
                <span style={{color:pal.ink2}}>{" "}={" "}</span>
                <span style={{color:pal.blue,fontWeight:700}}>€1,403</span>
                <span style={{color:pal.ink2,fontFamily:"'Fraunces',serif",
                  fontSize:"0.9rem",marginLeft:"0.5em",fontStyle:"italic"}}>in 5 years</span>
              </div>
            </div>
          </div>

          {/* Discounting */}
          <div style={{borderRadius:13,overflow:"hidden",border:`2px solid ${pal.gold}50`}}>
            <div style={{padding:"0.6rem 1rem",
              background:dark?"linear-gradient(135deg,#16120a,#28200e)":"linear-gradient(135deg,#fdfaf0,#f4e8c0)",
              borderBottom:`1.5px solid ${pal.gold}30`,
              display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.gold}}>Discounting</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"0.96rem",color:pal.ink2,fontStyle:"italic"}}>Future → Today</div>
            </div>
            <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fff",
              display:"flex",flexDirection:"column",gap:"0.5rem"}}>
              {/* Four beats, the promise, the question, the equivalence
                  and the name of the operation, split into a lead
                  question and one demoted line per beat rather than five
                  flat lines. Nothing is cut, and the wording of the
                  equivalence claim is verbatim. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.ink,lineHeight:1.5}}>
                Someone promises you €1,400 in 5 years. What is that promise worth <em>today</em>?
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.72}}>
                Not €1,400: if you had €998 right now and invested it at 7%,
                you would reach exactly €1,400 in 5 years.
                The two amounts are <strong style={{color:pal.gold}}>equivalent</strong>.
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.72}}>
                Discounting just converts the future number into its present-day counterpart.
              </div>
              {/* Formula */}
              <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
                fontSize:"2.2rem",lineHeight:1.1,display:"flex",alignItems:"baseline",
                flexWrap:"wrap",gap:"0.08em",padding:"0.5rem 0.8rem",borderRadius:10,
                background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
                <span style={{color:pal.gold}}>PV</span>
                <span style={{color:pal.ink2,margin:"0 0.18em",fontSize:"1.15rem"}}>=</span>
                <span style={{color:pal.blue}}>FV</span>
                <span style={{color:pal.ink2,margin:"0 0.12em"}}>÷</span>
                <span style={{color:pal.ink2}}>(1 +</span>
                <span style={{color:pal.teal,margin:"0 0.05em"}}>r</span>
                <span style={{color:pal.ink2}}>)</span>
                <sup style={{color:pal.red,fontSize:"0.85rem",position:"relative",top:"-0.7em",lineHeight:0}}>t</sup>
              </div>
              {/* Same raise as the compounding worked line above. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                padding:"0.4rem 0.8rem",borderRadius:9,
                background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                border:`1px solid ${pal.bdr}`}}>
                <span style={{color:pal.blue}}>€1,400</span>
                <span style={{color:pal.ink2}}>{" "}÷{" "}</span>
                <span style={{color:pal.teal}}>1.07</span>
                <sup style={{color:pal.red,fontSize:"0.8rem",position:"relative",top:"-0.5em",lineHeight:0}}>5</sup>
                <span style={{color:pal.ink2}}>{" "}={" "}</span>
                <span style={{color:pal.gold,fontWeight:700}}>€998</span>
                <span style={{color:pal.ink2,fontFamily:"'Fraunces',serif",
                  fontSize:"0.9rem",marginLeft:"0.5em",fontStyle:"italic"}}>today</span>
              </div>
            </div>
          </div>

        </div>

        <div style={{padding:"0.6rem 0.85rem",borderRadius:10,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.78}}>
          The discount rate r is the price of time: the return you give up by accepting
          a future payment instead of a present one. Every argument in finance is,
          underneath, an argument about what r should be.
        </div>
      </div>
    </motion.div>

    {/* The reader has to say which trip carries the money further before
        any arithmetic runs, and the setting is dealt, 1,000 euro at 7%
        for five years, rather than chosen. Result cards rendering from
        their own defaults the instant the verdict opens leave Calculate
        retyping a number already on screen, and two unrelated amounts
        leave nothing to compare. One amount makes both trips. The
        near-equal 403 and 402 euro in the two teaching cards above make
        "neither, they are inverse moves" the natural answer, so the
        reveal has something real to overturn: the gap is the growth
        factor itself, which the dials then go on demonstrating at every
        rate and every horizon. */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}40`}}>
      <div style={{padding:"0.65rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
        color:pal.blue}}>
        One amount, both directions
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        {/* The dealt setting lives with the question and leaves with it: once
            the dials are unlocked, €1,000 at 7% for five years is no longer
            what the cards are showing. */}
        {!ran&&<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
            Send the same €1,000 both ways at 7% for five years:{" "}
            <strong style={{color:pal.blue}}>grown forward</strong>, and the promise of{" "}
            <strong style={{color:pal.gold}}>€1,000 arriving in five years</strong> pulled back to today.
            One factor, 1.07⁵, does both journeys.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>
            Which journey ends up <b style={{color:pal.blue}}>further from €1,000</b>, counted in euros?
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {id:"fwd", t:"Forward. Growing adds more than discounting takes away."},
              {id:"back",t:"Back. Discounting takes away more than growing adds."},
              {id:"same",t:"Neither. One multiplies by the factor and the other divides by it, so the two moves are the same size."},
            ].map(({id,t})=>(
              <motion.button key={id} whileHover={{scale:1.01,x:2}} whileTap={{scale:0.985}}
                onClick={()=>setPred(id)}
                style={{textAlign:"left",padding:"0.65rem 0.85rem",borderRadius:10,cursor:"pointer",
                  fontFamily:"'Fraunces',serif",fontSize:"1.15rem",lineHeight:1.62,color:pal.ink,
                  background:pred===id?(dark?`${pal.blue}18`:`${pal.blue}0c`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                  border:`2px solid ${pred===id?pal.blue:pal.bdr}`}}>
                {t}
              </motion.button>
            ))}
          </div>
          <motion.button whileHover={pred?{scale:1.02,y:-1}:{}} whileTap={pred?{scale:0.97}:{}}
            onClick={()=>{if(pred)setRan(true)}}
            style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",
              cursor:pred?"pointer":"default",opacity:pred?1:0.45,
              background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1rem",fontWeight:700,
              boxShadow:pred?`0 4px 14px ${pal.blue}44`:"none"}}>
            {pred?"Commit, and run both →":"Pick one to commit to"}
          </motion.button>
        </>}

        {ran&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{display:"flex",flexDirection:"column",gap:"0.65rem"}}>

          {/* The verdict on what they said, before any working */}
          <div style={{padding:"0.65rem 0.9rem",borderRadius:10,
            borderLeft:`3px solid ${pred==="fwd"?pal.teal:pal.gold}`,
            background:pred==="fwd"?(dark?`${pal.teal}12`:`${pal.teal}0a`):(dark?`${pal.gold}12`:`${pal.gold}0a`),
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.78}}>
            {pred==="fwd"
              ?<><strong style={{color:pal.teal}}>Forward, and you called it.</strong> The margin is not arbitrary either: it is the growth factor itself.</>
              :pred==="back"
              ?<><strong style={{color:pal.gold}}>Forward, in fact.</strong> Dividing takes a smaller bite than multiplying adds, and the two figures below say by exactly how much.</>
              :<><strong style={{color:pal.gold}}>Forward, by a clear margin.</strong> Multiplying and dividing by one factor undo each other, which is not the same as moving the same distance: each acts on a different amount.</>}
          </div>

          {/* Both trips, side by side, from the one amount */}
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
            {[
              {k:"fwd",head:"Forward",sub:"today → later",col:pal.blue,op:"×",
               val:fwdVal,foot:`+${eur(Math.round(gain))} added`},
              {k:"back",head:"Back",sub:"later → today",col:pal.gold,op:"÷",
               val:backVal,foot:`−${eur(Math.round(loss))} taken off`},
            ].map(({k,head,sub,col,op,val,foot})=>(
              <div key={k} style={{flex:1,minWidth:148,borderRadius:11,overflow:"hidden",
                border:`1.5px solid ${col}45`}}>
                <div style={{padding:"0.4rem 0.85rem",background:dark?`${col}10`:`${col}07`,
                  borderBottom:`1px solid ${col}25`,display:"flex",flexWrap:"wrap",
                  justifyContent:"space-between",alignItems:"baseline",gap:"0.35rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                    fontWeight:700,color:col}}>{head}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"0.9rem",
                    color:pal.ink2,fontStyle:"italic"}}>{sub}</span>
                </div>
                {/* The two readouts the reader is told to watch while
                    turning the dials both carry the point, so the
                    substitution line and the gap sit at the body floor.
                    The gap line wears its card's colour, so the euro
                    figure and the amount it moved read as one thing. */}
                <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:pal.ink2}}>
                    {eur(amt)} {op} (1.{String(rate).padStart(2,"0")})^{years} =
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",
                    fontWeight:800,color:col,lineHeight:1.2}}>{eur(Math.round(val))}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                    fontWeight:700,color:col}}>{foot}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{padding:"0.65rem 0.9rem",borderRadius:10,
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.78}}>
            <strong style={{color:pal.blue}}>{eur(Math.round(gain))}</strong> ÷{" "}
            <strong style={{color:pal.gold}}>{eur(Math.round(loss))}</strong> ={" "}
            <strong style={{color:pal.teal}}>{(gain/loss).toFixed(3)}</strong>, and the growth factor
            (1+r)ᵗ is <strong style={{color:pal.teal}}>{growth.toFixed(3)}</strong>. The same one.
            Both journeys move by the same share of something, and forward that something is the
            money you are holding, while back it is the smaller sum you would need today.
          </div>

          {/* Dials, now that there is a claim for them to test */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.72}}>
            Change the amount, the rate, the horizon. Both figures move, and their ratio lands on the
            factor every single time.
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"flex-end"}}>
            <div style={{flex:1,minWidth:130}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
                color:pal.ink2,textTransform:"uppercase",marginBottom:"0.3rem"}}>Amount (€)</div>
              <input value={amtStr}
                onChange={e=>setAmtStr(e.target.value.replace(/\D/g,"").slice(0,7))}
                onKeyDown={e=>{if(e.key==="Enter")submit()}}
                inputMode="numeric"
                style={{width:"100%",padding:"0.5rem 0.65rem",borderRadius:9,
                  border:`2px solid ${pal.bdr}`,background:dark?"#12141c":"#fff",
                  color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:700,outline:"none",textAlign:"center",boxSizing:"border-box"}}/>
            </div>
            <motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}}
              onClick={submit}
              style={{padding:"0.55rem 1.1rem",borderRadius:9,border:"none",cursor:"pointer",
                background:pal.blue,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"1rem",fontWeight:700,
                boxShadow:`0 4px 14px ${pal.blue}44`}}>
              Use it →
            </motion.button>
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"flex-end"}}>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
                color:pal.teal,textTransform:"uppercase",marginBottom:"0.3rem"}}>
                Rate <span style={{color:pal.ink2,fontWeight:400,fontSize:"0.8rem"}}>(r)</span>
              </div>
              {/* A selector pill row declares its border once. Writing
                  `border:"none"` and then a real border in the same style
                  object leaves the first key dead, makes the row look as
                  though it had deliberately cleared its border, and draws
                  a compiler warning. */}
              <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                {[4,5,7,8,10].map(r=>(
                  <motion.button key={r} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setRate(r)}
                    style={{padding:"0.45rem 0.65rem",borderRadius:8,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:rate===r?700:400,
                      background:rate===r?pal.teal:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:rate===r?"#fff":pal.ink,
                      border:`1.5px solid ${rate===r?pal.teal:pal.bdr}`}}>
                    {r}%
                  </motion.button>
                ))}
              </div>
            </div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
                color:pal.red,textTransform:"uppercase",marginBottom:"0.3rem"}}>
                Years <span style={{color:pal.ink2,fontWeight:400,fontSize:"0.8rem"}}>(t)</span>
              </div>
              <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                {[3,5,10,20,30].map(y=>(
                  <motion.button key={y} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setYears(y)}
                    style={{padding:"0.45rem 0.65rem",borderRadius:8,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:years===y?700:400,
                      background:years===y?pal.red:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:years===y?"#fff":pal.ink,
                      border:`1.5px solid ${years===y?pal.red:pal.bdr}`}}>
                    {y}y
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>}

      </div>
    </div>
    </>}

    {/* The slide's playground sends one amount forward and pulls another
        back, so the hand-over names exactly that, picks up the prediction
        the reader has just committed to, and points at the one decision
        the question leaves open. The challenge is gated on `choice`:
        ungated, a reader who has not yet taken the 1,000 against 1,400
        euro decision meets a question about discounting before the slide
        has taught discounting at all. The tip names what makes the three
        options hard to tell apart rather than restating the takeaway
        below it, which would announce the conclusion before the options
        are read. */}
    {choice&&<MCQ dark={dark} topic="Discounting back to today"
      accent={pal.blue} flavour="work"
      bridge="You committed to which direction carries the money further, and the same factor settled it both ways. Here the dials arrive already fixed, and only the direction of that factor is left."
      coachTip="Every option is built from the same two numbers, and they differ only in what was done with them."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["FV = €50,000","t = 10 years","r = 6%"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          A promise of money in ten years. What is it worth{" "}
          <b style={{color:pal.blue}}>today</b>?
        </div>
      </>}
      /* All three options name only what was done to the money. Carrying
         the working, "from PV = 50000 / 1.06 to the tenth", in the
         correct option alone makes it pickable on shape against two short
         clauses; the substitution lives in the explanation's ExFormula. */
      options={[
        `${eur(Math.round(50000/Math.pow(1.06,10)))}, discounting it back to today`,
        "€50,000, the same amount regardless of when you receive it",
        `${eur(Math.round(50000*Math.pow(1.06,10)))}, compounding it forward`,
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.blue}
          formula={`50000 ÷ 1.06¹⁰ = 50000 ÷ 1.791 ≈ ${eur(Math.round(50000/Math.pow(1.06,10)))}`}
          caption={<>PV = FV ÷ (1+r)ᵗ. Future money is worth less today because holding it costs you the return you could have earned meanwhile.</>}/>
        <ExNote dark={dark} accent={pal.red} label="The direction error to watch for">
          The option that multiplies instead of dividing sends the money ten years further into the future rather than back to today. It is the single most common slip in this whole subject.
        </ExNote>
      </>}
      takeaway="A discount rate is not a fee anyone charges you. It is the return you are giving up by not having the money yet, which is why a higher rate makes a distant promise worth less."
      hint="Write the growth statement first: something today, grown for ten years at 6%, has to land on €50,000. Written that way, the growth factor has only one side of the line it can possibly be on."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        FV = PV(1+r)ᵗ. PV = FV/(1+r)ᵗ. The discount rate r is the price of time.
        Every financial instrument (bonds, mortgages, options) is an application of these two equations.
      </div>
      <Badge dark={dark} label="time value of money · PV · FV · discount rate · compounding · discounting"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

//  S2: Compound Interest 
// Hoisted out of the JSX below so the button list and the response panel read
// the same two entries, instead of the responses living inside a map that
// never renders them.
const Y2_CHOICES=[
  {id:"orig",label:"€1,000, the original deposit only",
   response:"That is simple interest. The €70 you earned in year 1 sits idle, earning nothing. You are leaving money on the table every single year."},
  {id:"all",label:"€1,070, the deposit plus the interest already earned",
   response:"Exactly. Your €70 of year-1 interest now earns 7% too, which is €4.90 extra, just because it stayed in the account."},
]

function QF_S2({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[picked,setPicked]=useState(null)
  const[rate,setRate]=useState(7)
  const[years,setYears]=useState(30)
  const[principal,setPrincipal]=useState(1000)
  const[principalStr,setPrincipalStr]=useState("1000")
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function submit(){const v=parseInt(principalStr.replace(/\D/g,""));if(!isNaN(v)&&v>=100)setPrincipal(v)}

  const yData=Array.from({length:Math.min(years,40)+1},(_,i)=>({
    y:i,
    comp:principal*Math.pow(1+rate/100,i),
    simp:principal*(1+rate/100*i),
    intThisYear:i===0?0:principal*Math.pow(1+rate/100,i)-principal*Math.pow(1+rate/100,i-1),
  }))
  yData.forEach(d=>{d.intOnInt=d.y===0?0:Math.max(0,d.intThisYear-(principal*rate/100))})

  const maxC=yData[yData.length-1].comp
  const finalC=yData[yData.length-1].comp
  const finalS=yData[yData.length-1].simp
  const keyRows=[0,1,2,5,10,20,30].filter(y=>y<=years)

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"The trick is not the rate, it is never touching the interest you already earned."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Compound Interest">
        Einstein called it<br/>
        <span style={{color:pal.blue}}>the eighth wonder of the world.</span>
      </SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"0.7rem"}}>
        Not nuclear energy, not relativity. Your interest earning interest.
      </div>
      {/* The two numbers that make the point are the hero here, side by
          side, with the gap between them named underneath, rather than
          buried mid-paragraph. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.5rem"}}>
        {/* Both figures are BALANCES after 30 years, so each heading
            names the quantity. A caption describing how the interest is
            worked out instead makes "3,100 euro / interest on the
            original 1,000 euro only" read as a claim that 3,100 of
            interest was earned, when the interest is 2,100. The figures
            themselves are right and agree with the 4,512 euro gap below. */}
        {[
          {col:pal.blue,head:"Compound balance, 30 yr",val:"€7,612",sub:"interest charged on the whole balance"},
          {col:pal.gold,head:"Simple balance, 30 yr",val:"€3,100",sub:"interest charged on the original €1,000 only"},
        ].map(({col,head,val,sub})=>(
          <div key={head} style={{borderRadius:12,padding:"0.75rem 0.9rem",textAlign:"center",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:col}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,
              color:col,lineHeight:1.25}}>{val}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"1rem"}}>
        Same €1,000, same 7%, same 30 years. The €4,512 between them came from one
        decision: letting the interest stay in the account and work.
      </div>
    </motion.div>

    {/* The question that unlocks everything. */}
    {phase===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.9,marginBottom:"0.9rem"}}>
        You invest €1,000 at 7% per year. After year 1 you have €1,070.
        In year 2, what does the bank calculate interest on?
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
        {/* The choice is recorded and its own response is shown in the
            phase>=1 block below, before the insight box. Both buttons
            running `setPhase(1)` with the `response` written for each
            choice never rendered moves the slide on exactly as if a wrong
            pick were right, and leaves two written lines no reader can
            reach. The wording is the author's. */}
        {Y2_CHOICES.map(({id,label})=>(
          <motion.button key={id} whileHover={{scale:1.02,x:4}} whileTap={{scale:0.97}}
            onClick={()=>{setPicked(id);setPhase(1)}}
            style={{padding:"0.8rem 1rem",borderRadius:11,cursor:"pointer",
              textAlign:"left",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              background:dark?`${pal.blue}0e`:`${pal.blue}07`,
              color:pal.ink,border:`1.5px solid ${pal.blue}35`,lineHeight:1.6}}>
            {label}
          </motion.button>
        ))}
      </div>
    </motion.div>}

    {phase>=1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* The answer the reader actually chose, in the module's own feedback
          idiom: teal strip when the running total was picked, red when the
          original deposit was. */}
      {picked&&(()=>{
        const chosen=Y2_CHOICES.find(c=>c.id===picked)
        const right=picked==="all"
        const col=right?pal.teal:pal.red
        // `border` is written BEFORE `borderLeft` below on purpose: in a
        // React style object the shorthand resets every side, so the reverse
        // order silently throws the 4px accent edge away.
        return(
          <div style={{padding:"0.75rem 1rem",borderRadius:11,marginBottom:"0.85rem",
            background:dark?`${col}12`:`${col}08`,
            border:`1.5px solid ${col}35`,borderLeft:`4px solid ${col}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>
              {right?"That is the one":"Not the one"}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
              {chosen.response}
            </div>
          </div>
        )
      })()}

      {/* The key insight box */}
      <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.85rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        border:`2px solid ${pal.blue}45`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          With compound interest, the bank calculates interest on{" "}
          <strong style={{color:pal.blue}}>the entire running total</strong>: principal plus
          every euro of interest ever earned. Your interest earns interest.
          That interest earns interest. Every year the base grows, and the growth grows with it.
        </div>
      </div>

      {/* Year-by-year table */}
      <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.blue}40`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
          borderBottom:`1.5px solid ${pal.blue}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,color:pal.blue,marginBottom:"0.2rem"}}>
            €1,000 at 7%, year by year
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.28rem",marginTop:"0.4rem"}}>
            {[
              {col:pal.ink,  label:"Balance",     note:"total in the account at end of year"},
              {col:pal.blue, label:"Interest",     note:"new interest earned this year"},
              {col:pal.gold, label:"On interest",  note:"portion earned on prior interest, not original principal"},
            ].map(({col,label,note})=>(
              <div key={label} style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
                <div style={{width:12,height:12,borderRadius:4,background:col,flexShrink:0}}/>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
                  color:col,minWidth:90}}>{label}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.0rem",
                  color:pal.ink2,fontStyle:"italic"}}>{note}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{background:dark?"#0e1018":"#fff"}}>
          {keyRows.map((y,rowIdx)=>{
            const d=yData[y]
            const isStart=y===0
            const stripeBg=rowIdx%2===0
              ?(dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)")
              :"transparent"
            return<div key={y} style={{display:"grid",gridTemplateColumns:"60px 1fr 1fr 1fr",
              padding:"0.7rem 1rem",borderBottom:`1px solid ${pal.bdr}30`,
              background:stripeBg}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                fontWeight:700,color:isStart?pal.ink2:pal.ink}}>
                {isStart?"Start":y}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                fontWeight:700,color:pal.ink}}>
                {eur(Math.round(d.comp))}
              </div>
              {/* The gold column IS the lesson of the slide, interest
                  earned on interest, so both interest columns sit at the
                  body floor instead of carrying the smallest number in
                  their own row. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                fontWeight:isStart?400:700,color:isStart?pal.ink2:pal.blue}}>
                {isStart?"–":"+"+eur(Math.round(d.intThisYear))}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                fontWeight:isStart?400:700,color:isStart?pal.ink2:pal.gold}}>
                {isStart?"–":d.intOnInt<0.5?"–":"+"+eur(Math.round(d.intOnInt))}
              </div>
            </div>
          })}
        </div>
      </div>

      {/* The formula, colored, with the legend beside it. */}
      <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.blue}40`}}>
        <div style={{padding:"0.55rem 1rem",background:dark?`${pal.blue}12`:`${pal.blue}08`,
          borderBottom:`1px solid ${pal.blue}25`,fontFamily:"'DM Mono',monospace",
          fontSize:"0.82rem",fontWeight:700,color:pal.blue,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          The formula
        </div>
        <div style={{padding:"1rem 1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
          display:"flex",gap:"2rem",alignItems:"center",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            fontSize:"2.1rem",lineHeight:1,whiteSpace:"nowrap",flexShrink:0}}>
            <span style={{color:pal.blue}}>A</span>
            <span style={{color:pal.ink2,margin:"0 0.15em",fontSize:"1.6rem"}}>=</span>
            <span style={{color:pal.gold}}>P</span>
            <span style={{color:pal.ink2,margin:"0 0.1em",fontSize:"1.5rem"}}>·</span>
            <span style={{color:pal.ink2,fontSize:"1.9rem"}}>(1+</span>
            <span style={{color:pal.teal,fontSize:"1.9rem"}}>r</span>
            <span style={{color:pal.ink2,fontSize:"1.9rem"}}>)</span>
            <sup style={{color:pal.red,fontSize:"1.15rem",position:"relative",top:"-0.9em",lineHeight:0}}>t</sup>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.28rem",flex:1,minWidth:180}}>
            {[
              {s:"A",col:pal.blue, d:"final amount"},
              {s:"P",col:pal.gold, d:"principal invested"},
              {s:"r",col:pal.teal, d:"annual rate (0.07 for 7%)"},
              {s:"t",col:pal.red,  d:"years, living in the exponent"},
            ].map(({s,col,d})=>(
              <div key={s} style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                  fontWeight:700,color:col,width:18,flexShrink:0}}>{s}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2}}>{d}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* A(1+r) to the t compounds once a year because a bank chose to;
          nothing in the mathematics requires it. Ask what happens as the
          compounding gets more and more frequent and the answer is a
          number that has nothing to do with banking and everything to do
          with growth: e. The table below is a real computation of (1+1/n)
          to the n at n = 1, 2, 12, 365 and in the limit, on 1 euro at
          100% for one year, which is the cleanest possible statement of
          where e comes from. The continuous 30-year figure below matches
          the 7,612 euro annual figure this slide opens with. */}
      <div style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.teal}`,background:dark?`${pal.teal}12`:`${pal.teal}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.teal,marginBottom:"0.45rem"}}>
          Past the textbook: where this formula is actually going
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.7rem"}}>
          Nothing says interest has to be added <span style={{color:pal.teal}}>once a year</span>.
          So what if you add it more often?
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.75rem"}}>
          Split the year into n pieces and pay r/n each time, and the formula becomes{" "}
          <b style={{color:pal.teal}}>A = P(1 + r/n)^(nt)</b>. Each piece is smaller, but there are
          more of them, so it is not obvious whether you come out ahead. Take the cleanest possible
          case, <b style={{color:pal.gold}}>€1 at 100% for one year</b>, and watch:
        </div>
        <div style={{borderRadius:11,overflow:"hidden",marginBottom:"0.75rem",
          border:`1.5px solid ${pal.teal}55`}}>
          {[
            {n:"once a year",f:"(1 + 1)¹",v:"€2.000000",hi:false},
            {n:"twice a year",f:"(1 + 1/2)²",v:"€2.250000",hi:false},
            {n:"monthly",f:"(1 + 1/12)¹²",v:"€2.613035",hi:false},
            {n:"daily",f:"(1 + 1/365)³⁶⁵",v:"€2.714567",hi:false},
            {n:"every instant",f:"limit as n → ∞",v:"€2.718281…",hi:true},
          ].map(({n,f,v,hi},i)=>(
            <div key={n} style={{display:"grid",gridTemplateColumns:"1fr 1fr auto",
              gap:"0.5rem",alignItems:"baseline",padding:"0.5rem 0.8rem",
              borderBottom:i<4?`1px solid ${pal.bdr}55`:"none",
              background:hi?(dark?`${pal.teal}20`:`${pal.teal}12`):(dark?"rgba(0,0,0,0.15)":"rgba(255,255,255,0.6)")}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
                color:hi?pal.teal:pal.ink2,fontWeight:hi?800:500}}>{n}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>{fixExp(f)}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:hi?"1.25rem":"1.1rem",
                fontWeight:800,color:hi?pal.teal:pal.ink}}>{v}</span>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          It does not run away. It <b style={{color:pal.teal}}>converges</b>, and the number it
          converges on is <b style={{color:pal.teal}}>2.718281828…</b>, which is{" "}
          <b style={{color:pal.teal}}>e</b>. That is not a coincidence and it is not a finance
          fact: this limit is the <em>definition</em> of e. The constant at the heart of calculus
          was first met by people asking exactly the question you just asked, about money.
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
          fontWeight:800,color:pal.teal,lineHeight:1.3,letterSpacing:"-0.02em",
          marginBottom:"0.55rem"}}>
          A = P·e^(rt)
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginBottom:"0.65rem"}}>
          Continuous compounding, and the ceiling that all the others are climbing toward. Your
          €1,000 at 7% for 30 years reaches <b style={{color:pal.blue}}>€7,612</b> compounded
          annually and <b style={{color:pal.teal}}>€8,166</b> compounded continuously. Every
          compounding frequency a bank could ever offer lands between those two.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
              color:pal.blue,marginBottom:"0.25rem"}}>Why it matters here</div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
              Bonds, options and anything priced by a model use e^(rt), not (1+r)ᵗ. Black-Scholes,
              later in this module, is built on it.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.gold}66`,background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
              color:pal.gold,marginBottom:"0.25rem"}}>Why it matters everywhere</div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
              Anything whose growth is proportional to its own size follows e^(rt): populations,
              radioactivity, cooling coffee, a charging battery. Compound interest is the discrete
              cousin of all of them.
            </div>
          </div>
        </div>
      </div>

      {/* Compound vs simple playground */}
      <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
        border:`1.5px solid ${pal.bdr}`}}>
        <div style={{padding:"0.55rem 1rem",
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          borderBottom:`1px solid ${pal.bdr}`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          Compound vs simple
        </div>
        <div style={{padding:"0.7rem 1rem 0",background:dark?"#0e1018":"#fff"}}>
          <DoPill dark={dark} color={pal.blue} cue="→" center={false}>Change rate or term</DoPill>
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"flex-end"}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
                color:pal.blue,textTransform:"uppercase",marginBottom:"0.3rem"}}>Principal (€)</div>
              <div style={{display:"flex",gap:"0.3rem"}}>
                <input value={principalStr}
                  onChange={e=>setPrincipalStr(e.target.value.replace(/\D/g,"").slice(0,7))}
                  onKeyDown={e=>{if(e.key==="Enter")submit()}}
                  inputMode="numeric"
                  style={{width:85,padding:"0.4rem 0.55rem",borderRadius:8,
                    border:`1.5px solid ${pal.blue}45`,background:dark?"#12141c":"#fff",
                    color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    fontWeight:700,outline:"none",textAlign:"center"}}/>
                <motion.button whileHover={{scale:1.06}} whileTap={{scale:0.93}} onClick={submit}
                  style={{padding:"0.4rem 0.7rem",borderRadius:8,border:"none",cursor:"pointer",
                    background:pal.blue,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700}}>→</motion.button>
              </div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
                color:pal.blue,textTransform:"uppercase",marginBottom:"0.3rem"}}>Rate</div>
              <div style={{display:"flex",gap:"0.25rem"}}>
                {[4,5,7,10,15].map(r=>(
                  <motion.button key={r} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setRate(r)}
                    style={{padding:"0.38rem 0.52rem",borderRadius:7,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:rate===r?700:400,
                      background:rate===r?pal.blue:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:rate===r?"#fff":pal.ink,border:`1.5px solid ${rate===r?pal.blue:pal.bdr}`}}>
                    {r}%
                  </motion.button>
                ))}
              </div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
                color:pal.blue,textTransform:"uppercase",marginBottom:"0.3rem"}}>Years</div>
              <div style={{display:"flex",gap:"0.25rem"}}>
                {[10,20,30,40].map(y=>(
                  <motion.button key={y} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setYears(y)}
                    style={{padding:"0.38rem 0.52rem",borderRadius:7,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:years===y?700:400,
                      background:years===y?pal.blue:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:years===y?"#fff":pal.ink,border:`1.5px solid ${years===y?pal.blue:pal.bdr}`}}>
                    {y}y
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
          {/* The chart draws what compounding actually IS, a curve
              bending away from a straight line, with the widening gap
              shaded and measured live as the rate, term and principal
              change. Two end totals alone leave the shape of the claim
              invisible. Colours match the bars below: blue compound, gold
              simple. */}
          <div style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${pal.bdr}`,
            background:dark?"#0a0c14":"#f8f9fc",marginBottom:"0.2rem"}}>
            <svg viewBox="0 0 320 182" style={{width:"100%",display:"block"}}>
              {(()=>{
                const X0=42,X1=308,Y0=16,Y1=140
                const px=t=>X0+(t/years)*(X1-X0)
                const py=v=>Y1-(v/maxC)*(Y1-Y0)
                const N=48
                const cPts=[],sPts=[]
                for(let i=0;i<=N;i++){
                  const t=i/N*years
                  cPts.push(`${px(t).toFixed(1)},${py(principal*Math.pow(1+rate/100,t)).toFixed(1)}`)
                  sPts.push(`${px(t).toFixed(1)},${py(principal*(1+rate/100*t)).toFixed(1)}`)
                }
                const gapPoly=[...cPts,...sPts.slice().reverse()].join(" ")
                return<>
                  <line x1={X0} y1={Y1} x2={X1} y2={Y1}
                    stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>
                  <line x1={X0} y1={Y0} x2={X0} y2={Y1}
                    stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>
                  <polygon points={gapPoly} fill={pal.blue} opacity="0.16"/>
                  <polyline points={sPts.join(" ")} fill="none" stroke={pal.gold}
                    strokeWidth="2.6" strokeLinecap="round"/>
                  <polyline points={cPts.join(" ")} fill="none" stroke={pal.blue}
                    strokeWidth="3.2" strokeLinecap="round"/>
                  <circle cx={px(years)} cy={py(finalC)} r="5" fill={pal.blue}
                    stroke={dark?"#0a0c14":"#f8f9fc"} strokeWidth="2"/>
                  <circle cx={px(years)} cy={py(finalS)} r="5" fill={pal.gold}
                    stroke={dark?"#0a0c14":"#f8f9fc"} strokeWidth="2"/>
                  {/* the gap, bracketed and named at the right edge */}
                  <line x1={px(years)-2} y1={py(finalC)} x2={px(years)-2} y2={py(finalS)}
                    stroke={pal.blue} strokeWidth="2" strokeDasharray="4,3" opacity="0.9"/>
                  <text x={X0+6} y={Y0+12} fontSize="13" fontFamily="monospace"
                    fill={pal.blue} fontWeight="700">compound, a curve</text>
                  <text x={X0+6} y={Y0+28} fontSize="13" fontFamily="monospace"
                    fill={pal.gold} fontWeight="700">simple, a straight line</text>
                  <text x={X1} y={Y1+16} fontSize="12" fontFamily="monospace" textAnchor="end"
                    fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>{years} years</text>
                  <text x={X0} y={Y1+16} fontSize="12" fontFamily="monospace"
                    fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>year 0</text>
                  <text x={X0-6} y={Y0+5} fontSize="12" fontFamily="monospace" textAnchor="end"
                    fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>{eur(Math.round(maxC))}</text>
                  <text x={(px(years)+X0)/2} y={Y1+30} fontSize="14" fontFamily="monospace"
                    textAnchor="middle" fill={pal.blue} fontWeight="700">
                    the shaded gap = {eur(Math.round(finalC-finalS))}
                  </text>
                </>
              })()}
            </svg>
          </div>
          {[
            {label:"Compound",val:finalC,col:pal.blue,formula:`${eur(principal)} × (1.${String(rate).padStart(2,"0")})^${years}`},
            {label:"Simple",val:finalS,col:pal.gold,formula:`${eur(principal)} × (1 + ${rate/100} × ${years})`},
          ].map(({label,val,col,formula})=>(
            <div key={label}>
              {/* These two totals are the whole output of the playground,
                  and the figure is the live value watched while rate and
                  term change, so both the name and the euro figure get
                  live-value size rather than sitting smaller than the
                  axis labels in the chart above them. */}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.2rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:col}}>{label}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",color:col,fontWeight:800}}>{eur(Math.round(val))}</span>
              </div>
              <div style={{height:28,borderRadius:6,overflow:"hidden",
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
                <motion.div initial={{width:0}} animate={{width:`${(val/maxC)*100}%`}}
                  transition={{duration:0.7,ease:"easeOut"}}
                  style={{height:"100%",background:col,opacity:0.78,borderRadius:6}}/>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2,marginTop:"0.18rem"}}>{formula}</div>
            </div>
          ))}
          <div style={{padding:"0.55rem 0.85rem",borderRadius:9,
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
            Compound earns{" "}
            <strong style={{color:pal.blue}}>{eur(Math.round(finalC-finalS))} more</strong>,{" "}
            {((finalC-finalS)/(finalS-principal)*100).toFixed(0)}% more interest than simple,
            from nothing but reinvesting.
          </div>
        </div>
      </div>
    </motion.div>}

    {/* The three givens are chips, the asked-for thing is its own
        emphasised line, and the `coachTip` names the structural
        difference between the three options rather than cheering. The
        challenge is gated on phase 1, where the chart its bridge talks
        about lives. The tip names the trap the option list is built from
        and the hint keeps the move, that repeating a multiplication is
        not the same as multiplying once, so the two do not say the same
        thing twice. */}
    {phase>=1&&<MCQ dark={dark} topic="Rate in the base, time in the exponent"
      accent={pal.blue} flavour="trap"
      bridge="You have just watched the curve peel away from the straight line, and that shaded gap was interest earning interest. At 9% over fifteen years it outgrows the deposit that started it."
      coachTip="The rate and the term can be put together in several ways that all look like arithmetic, and only one is what a bank actually does each year."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["P = €8,000","r = 9% per year","t = 15 years"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          Compounded annually, what is the <b style={{color:pal.blue}}>final amount</b>?
        </div>
      </>}
      /* All three options name the operation in the same shape. Only the
         correct one spelling out its arithmetic makes it stand out as the
         one that has been worked; the substitution is the first line of
         the explanation. */
      options={[
        `${eur(Math.round(8000*Math.pow(1.09,15)))}, compounding annually for fifteen years`,
        `${eur(Math.round(8000*(1+0.09*15)))}, using simple interest`,
        `${eur(Math.round(8000*1.09*15))}, multiplying by rate and years`,
      ]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.blue} steps={[
        <>Time goes upstairs: A = P(1+r)ᵗ = 8000 × 1.09¹⁵ ≈ <strong>{eur(Math.round(8000*Math.pow(1.09,15)))}</strong>.</>,
        <>Simple interest would have given only <strong>{eur(Math.round(8000*(1+0.09*15)))}</strong>, so the gap of <strong>{eur(Math.round(8000*Math.pow(1.09,15)-8000*(1+0.09*15)))}</strong> is purely interest earned on interest.</>,
        <>That gap is larger than the original deposit: over fifteen years the compounding contributed more than the money you put in.</>,
      ]}/>}
      takeaway="Time lives in the exponent. A rate only ever lives in the base. That single structural fact is why doubling the years beats doubling the rate, and why every long-horizon decision in finance is secretly a decision about t."
      hint="Build the growth factor for a single year first, then ask what fifteen years of that does to it. Repeating a multiplication fifteen times is a different operation from multiplying by fifteen."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        A = P(1+r)ᵗ. Each year the entire balance earns interest, prior interest included.
        t sits in the exponent and not in front of it, and that is the whole reason time wins.
      </div>
      <Badge dark={dark} label="compound interest · A = P(1+r)ᵗ · exponential growth · simple vs compound"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

//  S3: The Rule of 72 
function QF_S3({next,dark}){
  const pal=P(dark)
  const[guessYears,setGuessYears]=useState("")
  const[guessSubmitted,setGuessSubmitted]=useState(false)
  const[revealed,setRevealed]=useState(false)
  const[playRate,setPlayRate]=useState(6)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const exact6=Math.log(2)/Math.log(1.06)
  const playExact=Math.log(2)/Math.log(1+playRate/100)
  const play72=72/playRate

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"One division, no calculator, and you know the doubling time at any rate."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="The Rule of 72">
        Nobody taught me this one,<br/>
        <span style={{color:pal.blue}}>and I am still annoyed about it.</span>
      </SlideEyebrow>
      {/* The whole slide is about one number, so 72 is the hero, with the
          division it stands for written beside it, and the two paragraphs
          become a lead line plus one chip per claim. The question card
          directly below asks itself, so nothing here announces it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"0.7rem"}}>
        One division, done in your head, gives the doubling time of any investment at any rate.
      </div>
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
          <span style={{color:pal.blue}}>72</span> ÷ rate = years to double
        </div>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",justifyContent:"center",marginBottom:"0.9rem"}}>
        {["No calculator","No formula","One number divided by the rate"].map(t=>(
          <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
            color:pal.blue,padding:"0.35rem 0.85rem",borderRadius:999,
            border:`1.5px solid ${pal.blue}55`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>{t}</span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.8,marginBottom:"1rem"}}>
        And why it works is where the real mathematics begins.
      </div>
    </motion.div>

    {/* Guess. */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`,
      boxShadow:dark?`0 6px 24px ${pal.blue}18`:`0 4px 16px ${pal.blue}0e`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.ink}}>
          At 6% annual return, how many years to double?
        </div>
      </div>
      <div style={{padding:"0.85rem 1.1rem",background:dark?"#0e1018":"#fafcff"}}>
        {!guessSubmitted&&<>
          <div style={{display:"flex",gap:"0.5rem",alignItems:"center",marginBottom:"0.2rem"}}>
            <input value={guessYears}
              onChange={e=>setGuessYears(e.target.value.replace(/\D/g,"").slice(0,2))}
              onKeyDown={e=>{if(e.key==="Enter"&&guessYears)setGuessSubmitted(true)}}
              inputMode="numeric" placeholder="?"
              style={{width:72,padding:"0.5rem",borderRadius:10,
                border:`2px solid ${pal.blue}50`,background:dark?"#12141c":"#fff",
                color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.65rem",
                fontWeight:700,outline:"none",textAlign:"center"}}/>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2}}>years</div>
            <motion.button whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
              onClick={()=>{if(guessYears)setGuessSubmitted(true)}}
              /* A bare arrow gives no idea what committing the guess
                 does, so the label says it. */
              style={{padding:"0.5rem 1.1rem",borderRadius:10,border:"none",cursor:"pointer",
                background:pal.blue,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"0.95rem",fontWeight:700}}>Lock in my guess →</motion.button>
          </div>
        </>}
        {guessSubmitted&&(()=>{
          const g=parseInt(guessYears), close=Math.abs(g-exact6)<=2
          return<>
            <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}}
              style={{padding:"0.75rem 0.9rem",borderRadius:11,marginBottom:"0.65rem",
                background:close?(dark?`${pal.blue}18`:`${pal.blue}0c`):(dark?`${pal.gold}12`:`${pal.gold}08`),
                border:`1.5px solid ${close?pal.blue:pal.gold}50`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
                color:close?pal.blue:pal.gold,marginBottom:"0.2rem"}}>
                {close?"Sharp instinct.":"The exact answer is 11.9 years."}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
                {close
                  ?`You said ${g}. Exact: ${exact6.toFixed(1)} years. There is a mental shortcut that gets you there in one second.`
                  :`You said ${g}. Exact: ${exact6.toFixed(1)} years. There is a shortcut that makes this trivial, and its derivation is beautiful.`}
              </div>
            </motion.div>
            {!revealed&&<motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
              onClick={()=>setRevealed(true)}
              style={{width:"100%",padding:"0.7rem",borderRadius:11,border:"none",cursor:"pointer",
                background:pal.blue,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"0.95rem",fontWeight:700}}>
              show me the mathematics →
            </motion.button>}
          </>
        })()}
      </div>
    </div>

    {/* The derivation */}
    {guessSubmitted&&revealed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{display:"flex",flexDirection:"column",gap:"0.6rem",marginBottom:"0.85rem"}}>

      {/* Why does doubling take a specific time? */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
          borderBottom:`1.5px solid ${pal.blue}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.blue,lineHeight:1.4}}>
          Why does doubling take a precise, predictable amount of time?
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fafcff"}}>
          {/* The setup, the property, a worked instance and the
              conclusion, carried by a lead line with the property stated
              at heading size, the instance as its own evidence line, and
              the conclusion on a tinted strip, rather than six flat
              uniform lines. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.8,
            marginBottom:"0.55rem"}}>
            Each year, your money grows by the same percentage. That percentage is always applied
            to the <em>current</em> total, which itself grows every year.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,color:pal.ink,
            lineHeight:1.5,marginBottom:"0.55rem"}}>
            This creates an exponential curve, and exponential curves{" "}
            <span style={{color:pal.blue}}>always take the same amount of time to double</span>,
            regardless of where they start.
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink,
            padding:"0.5rem 0.8rem",borderRadius:9,marginBottom:"0.55rem",
            background:dark?`${pal.blue}12`:`${pal.blue}08`,border:`1.5px solid ${pal.blue}35`}}>
            €100 at 7% doubles in the same time as €1,000,000 at 7%.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
            borderLeft:`3px solid ${pal.blue}`,paddingLeft:"0.75rem"}}>
            The starting amount is irrelevant. <strong style={{color:pal.blue}}>Only the rate matters.</strong>
          </div>
        </div>
      </div>

      {/* The shortcut: intuition, not formula. */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.gold}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.gold}12`:`${pal.gold}08`,
          borderBottom:`1.5px solid ${pal.gold}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.gold,lineHeight:1.4}}>
          So how do you find the doubling time without a calculator?
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {/* The sequence is three genuine halvings, each one checked,
              and the product is shown shrinking toward something rather
              than asserted constant: 85, then 78, then 74, so the reader
              reaches the next paragraph already asking what it is
              settling on. Doubling at 10% takes 7.3 years, not 10, and a
              10-year figure would contradict the 69.3 the next paragraph
              derives, since 69.3 divided by 10 is 6.9. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.92}}>
            Start from what you know: at 100% a year your money doubles in exactly 1 year.
            Halve the rate to 50% and it takes 1.7 years. Halve again to 25% and it takes 3.1.
            Again to 12.5% and it takes 5.9. Each halving of the rate very nearly{" "}
            <strong style={{color:pal.gold}}>doubles the time</strong>, which means their product
            hardly moves. Multiply each pair out and watch it:
          </div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.4rem",alignItems:"center"}}>
            {[["50%","1.7y","85"],["25%","3.1y","78"],["12.5%","5.9y","74"]].map(([r,t,p],i)=>(
              <React.Fragment key={r}>
                <div style={{padding:"0.4rem 0.7rem",borderRadius:9,
                  border:`1.5px solid ${pal.gold}45`,background:dark?`${pal.gold}12`:`${pal.gold}08`,
                  fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.ink}}>
                  {r} × {t} = <span style={{color:pal.gold}}>{p}</span>
                </div>
                {i<2&&<span style={{color:pal.ink2,fontFamily:"'DM Mono',monospace"}}>→</span>}
              </React.Fragment>
            ))}
            <span style={{color:pal.ink2,fontFamily:"'DM Mono',monospace"}}>→</span>
            <div style={{padding:"0.4rem 0.8rem",borderRadius:9,
              border:`2px solid ${pal.gold}`,background:dark?`${pal.gold}20`:`${pal.gold}14`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,color:pal.gold}}>
              ?
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.8}}>
            The product is not constant: it falls as the rate falls, and it is clearly
            heading somewhere. Where it lands is the whole rule.
          </div>
          {/* The constant 69.3 is derived here rather than handed over
              with the door closed on the reason: the derivation is two
              lines long. A hero line, a short derivation and a worked
              figure replace five flat lines. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>
            So doubling time is <strong style={{color:pal.gold}}>that number ÷ rate</strong>, and
            the number those products are closing in on is not arbitrary.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Doubling means (1+r)ᵗ = 2, so t = ln2 ÷ ln(1+r). For the smallish rates real
            investments pay, ln(1+r) is very nearly just r, which leaves{" "}
            <strong style={{color:pal.gold}}>t ≈ ln2 ÷ r</strong>. And ln2 = 0.693, so in
            percentage terms the constant is <strong style={{color:pal.gold}}>69.3</strong>. That
            is the whole derivation, and it is worth knowing: it tells you the rule is an
            approximation, and exactly which approximation.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.8}}>
            At 6%: 69.3 ÷ 6 = 11.55 years, against an exact 11.9. Close enough to do while
            someone is still talking.
          </div>
        </div>
      </div>

      {/* Why 72 specifically */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.teal}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.teal}10`:`${pal.teal}07`,
          borderBottom:`1.5px solid ${pal.teal}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.teal,lineHeight:1.4}}>
          Then why 72, not 69?
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.92}}>
            Because 72 is a far more useful number than 69.3 in your head.
            72 divides evenly by 2, 3, 4, 6, 8, 9 and 12, exactly the rates
            people actually encounter. At each of those rates, you get a clean whole number instantly:
          </div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
            {[[2,36],[3,24],[4,18],[6,12],[8,9],[9,8],[12,6]].map(([r,y])=>(
              <div key={r} style={{padding:"0.35rem 0.75rem",borderRadius:8,
                background:dark?`${pal.teal}14`:`${pal.teal}09`,
                border:`1.5px solid ${pal.teal}35`,
                fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.teal}}>
                {r}% → {y}y
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
            And there is an elegant bonus: the small rounding from 69.3 to 72
            actually <em>corrects</em> for a slight inaccuracy in the approximation itself.
            The two imprecisions cancel each other out.
            That is why 72 is not merely convenient: it is genuinely more accurate than 69.
          </div>
        </div>
      </div>

      {/* Try it: any rate. */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.blue}12`:`${pal.blue}08`,
          borderBottom:`1.5px solid ${pal.blue}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.blue,lineHeight:1.4}}>
          Try it yourself
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>
          <DoPill dark={dark} color={pal.blue} cue="↓" center={false}>Pick a rate</DoPill>
          {/* Sweeping the whole row of rates is what shows WHERE the
              approximation holds, which is the only thing that says when
              it can be trusted. Two bars and no stated purpose leave that
              to be inferred. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
            Sweep the whole row and watch the <b style={{color:pal.blue}}>gap between the two
            bars</b>. It proves where the shortcut is safe: the two lines sit almost on top of each
            other across the rates real investments pay, and only pull apart at the extremes, which
            is exactly where nobody needs a mental shortcut anyway.
          </div>
          <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
            {[2,3,4,5,6,7,8,9,10,12,15,18,24].map(r=>(
              <motion.button key={r} whileHover={{scale:1.1,y:-2,boxShadow:`0 4px 12px ${pal.blue}35`}} whileTap={{scale:0.93}} onClick={()=>setPlayRate(r)}
                style={{padding:"0.35rem 0.6rem",borderRadius:8,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:playRate===r?700:400,
                  background:playRate===r?pal.blue:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                  color:playRate===r?"#fff":pal.ink,border:`1.5px solid ${playRate===r?pal.blue:pal.bdr}`,
                  transition:"background 0.15s,border-color 0.15s"}}>
                {r}%
              </motion.button>
            ))}
          </div>

          {/* Result: animated readout with a bar comparison. */}
          <AnimatePresence mode="wait">
            <motion.div key={playRate}
              initial={{opacity:0,y:6,scale:0.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0}}
              transition={{duration:0.25}}
              style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.blue}40`}}>
              <div style={{padding:"0.75rem 0.9rem",background:dark?`${pal.blue}10`:`${pal.blue}07`,
                display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap"}}>
                <span style={{fontSize:"1.3rem"}}>⏱️</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",fontWeight:700,color:pal.blue,lineHeight:1}}>
                  {play72.toFixed(1)}
                </span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2}}>years to double at {playRate}%</span>
              </div>
              <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                {[
                  {label:"Rule of 72",sub:`72 ÷ ${playRate}`,val:play72,col:pal.blue},
                  {label:"Exact",sub:`ln(2)/ln(1.${String(playRate).padStart(2,"0")})`,val:playExact,col:pal.teal},
                ].map(({label,sub,val,col})=>(
                  <div key={label} style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
                    {/* This row is the whole point of the rate sweep, how
                        far the shortcut sits from the truth, so neither
                        its name nor its figure goes under 1rem. */}
                    <div style={{width:92,flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,color:col}}>{label}</div>
                    <div style={{flex:1,height:9,borderRadius:5,background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",overflow:"hidden"}}>
                      <motion.div initial={{width:0}} animate={{width:`${Math.min(100,(val/30)*100)}%`}}
                        transition={{duration:0.5,ease:"easeOut"}}
                        style={{height:"100%",borderRadius:5,background:col}}/>
                    </div>
                    <div style={{width:96,flexShrink:0,textAlign:"right",fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,color:col}}>{val.toFixed(2)}y</div>
                  </div>
                ))}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,marginTop:"0.15rem"}}>
                  error: <strong style={{color:pal.gold}}>{Math.abs(play72-playExact).toFixed(2)} years</strong>, {Math.abs(play72-playExact)<0.3?"remarkably tight":"still a good mental estimate"}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

    </motion.div>}

    {/* The challenge is gated on the reveal. Before the derivation is
        unlocked, "no calculator, how long until it doubles" would be
        asked of a reader who has seen the number 72 named and nothing
        else, under a bridge crediting them with a sweep of rates they
        have not made. The tip reads the option list rather than
        summarising the section above and the ExNote below, which both
        already make the 72 against 69.3 point. */}
    {guessSubmitted&&revealed&&<MCQ dark={dark} topic="Doubling time in your head"
      accent={pal.gold} flavour="quick"
      bridge="Sweeping the whole row of rates showed you where the shortcut holds and where it starts to drift."
      coachTip="Every option here is 9 with one operation done to it, and each of those operations is one somebody genuinely makes."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.gold,lineHeight:1.2,marginBottom:"0.4rem"}}>9% per year</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          No calculator. How long until the fund <b style={{color:pal.gold}}>doubles</b>?
        </div>
      </>}
      /* All three options name only the operation; the division is the
         ExFormula below. An option that shows its arithmetic while the
         others do not reads as the worked one. */
      options={[
        "8 years, dividing the constant by the rate",
        "9 years, the same as the interest rate percentage",
        "18 years, multiplying the rate by the constant",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.gold} formula="72 ÷ 9 = 8 years"
          caption={<>The exact answer is ln(2)/ln(1.09) = 8.04 years, so the shortcut is off by about a fortnight across eight years.</>}/>
        <ExNote dark={dark} accent={pal.teal} label="Why 72 and not the honest 69.3">
          69.3 ÷ 9 = 7.7, which is further from 8.04 than 8 is. Rounding the constant up compensates for the ln(1+r) ≈ r approximation: two errors pointing opposite ways, and somebody noticed. And 9 happens to divide 72 exactly, which never hurt a shortcut.
        </ExNote>
      </>}
      takeaway="Doubling time falls as the rate rises, so the two are inversely related and never equal. Any answer where the years match the rate has confused a division for a coincidence."
      hint="Estimate before you calculate. Money growing at 9% a year is up roughly a tenth annually, so doubling should land somewhere under a decade rather than near two. That alone strikes one option off the list."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        t = ln(2)/ln(1+r). Approximation: ln(1+r)≈r gives t≈69.3/rate%.
        Round to 72 for exact integer division at common rates: under 1% off around
        6–10%, drifting either side of that.
      </div>
      <Badge dark={dark} label="rule of 72 · natural logarithm · Taylor approximation · doubling time"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

//  S4: Mortgages & Annuities 
function QF_S4({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[showTable,setShowTable]=useState(false)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const loan=200000, rate=3.5, years=25
  const r=rate/100/12, n=years*12
  const pmt=loan*r*Math.pow(1+r,n)/(Math.pow(1+r,n)-1)
  const totalPaid=pmt*n
  const totalInterest=totalPaid-loan
  const m1Int=Math.round(loan*r)
  const m1Princ=Math.round(pmt-loan*r)

  function amort(){
    let bal=loan,rows=[]
    for(let y=1;y<=years;y++){
      let yP=0,yI=0
      for(let m=0;m<12;m++){
        const im=bal*r, pm=Math.min(pmt-im,bal)
        yI+=im; yP+=pm; bal=Math.max(0,bal-pm)
      }
      rows.push({year:y,principal:yP,interest:yI,balance:Math.max(0,bal)})
    }
    return rows
  }
  const amortData=amort()

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       /* One line, which says something the reader can use on the first
          panel, rather than a stage direction plus a promise about what
          the slide is going to do. */
       text:"Every payment pays the interest first; whatever survives that is the only part that touches the debt."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Mortgages & Annuities">
        Most people sign a mortgage<br/>
        <span style={{color:pal.blue}}>without doing this calculation.</span>
      </SlideEyebrow>
      {/* The three terms of the deal are the thing worth showing, so they
          are chips, and the question the slide answers leads, instead of
          two lines telling the reader what the slide is about to do. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.6rem"}}>
        {["Borrow €200,000","3.5% per year","25 years"].map(t=>(
          <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
            color:pal.blue,padding:"0.35rem 0.8rem",borderRadius:999,
            border:`1.5px solid ${pal.blue}55`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>{t}</span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"1.1rem"}}>
        What has to happen, month by month, for that debt to reach exactly zero?
      </div>
    </motion.div>

    {/* STEP 0: month 1, shown as a question. */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"35"}`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <div style={{width:26,height:26,borderRadius:"50%",
          background:step>=1?pal.blue:"transparent",
          border:`2px solid ${pal.blue}`,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
            fontWeight:700,color:step>=1?"#fff":pal.blue}}>1</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
          Month 1: what actually happens?
        </div>
      </div>
      <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fafcff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.65rem"}}>
          You owe €200,000 from day one. The bank immediately starts charging interest:
          3.5% per year means <strong style={{color:pal.teal}}>3.5 ÷ 12 = 0.292%</strong> per month.
          On €200,000 that comes to exactly <strong style={{color:pal.red}}>€{m1Int} in month 1</strong>.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.7rem"}}>
          Your monthly payment covers the interest first.
          Whatever is left over actually reduces what you owe.
          So if you pay €1,001, only <strong style={{color:pal.teal}}>€{m1Princ} goes toward the house</strong>.
          The rest, <strong style={{color:pal.red}}>€{m1Int}</strong>, goes straight to the bank.
        </div>
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
          Now month 2: how does it change? →
        </motion.button>}
      </div>
    </div>

    {/* STEP 1: the pattern. */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.gold}${step>=2?"70":"35"}`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}28`,
        display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <div style={{width:26,height:26,borderRadius:"50%",
          background:step>=2?pal.gold:"transparent",
          border:`2px solid ${pal.gold}`,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
            fontWeight:700,color:step>=2?"#fff":pal.gold}}>2</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.gold}}>
          Month 2: the debt is slightly smaller
        </div>
      </div>
      <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.65rem"}}>
          After month 1 you owe <strong style={{color:pal.gold}}>{eur(200000-m1Princ)}</strong> instead of €200,000.
          The interest this month is slightly less: 0.292% of a smaller number.
          And so a tiny bit more of your payment goes toward the house.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.7rem"}}>
          This repeats for 300 months. Each month the debt falls a little.
          Each month the interest charge falls a little.
          Each month a little more of your fixed payment reduces what you owe.
          By month 300, the debt reaches exactly zero.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82,
          padding:"0.6rem 0.85rem",borderRadius:9,
          background:dark?`${pal.gold}0c`:`${pal.gold}08`,border:`1.5px solid ${pal.gold}30`,
          marginBottom:"0.7rem"}}>
          The question is: what fixed monthly payment makes all of this work out to exactly zero after 300 months?
          There is only one answer.
        </div>
        {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.gold,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700}}>
          Show me the answer →
        </motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* STEP 2: the result. */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.red}45`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?"rgba(180,30,30,0.12)":"rgba(180,30,30,0.07)",
        borderBottom:`1.5px solid rgba(180,30,30,0.28)`,
        display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <div style={{width:26,height:26,borderRadius:"50%",
          background:pal.red,border:`2px solid ${pal.red}`,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
            fontWeight:700,color:"#fff"}}>3</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.red}}>
          The answer, and why it is surprising
        </div>
      </div>
      <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The annuity formula is the load-bearing object of this slide,
            so it is drawn here at hero size, where the claim that solving
            the 300-month equation gives exactly one number is made, with
            the three symbols coloured to match the result cards under it.
            Making that claim without the equation on screen leaves it to
            the one-line recap at the foot of the slide, after the
            challenge. Same formula as the recap; nothing new is asserted. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Solving the 300-month equation gives exactly one number:
        </div>
        <div style={{textAlign:"center",padding:"0.75rem 0.8rem",borderRadius:11,
          background:dark?`${pal.blue}12`:`${pal.blue}08`,border:`1.5px solid ${pal.blue}45`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.2rem",fontWeight:800,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.01em"}}>
            <span style={{color:pal.blue}}>PMT</span> = L·r(1+r)ⁿ ÷ ((1+r)ⁿ − 1)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
            marginTop:"0.4rem",lineHeight:1.5}}>
            L = €200,000 borrowed, r = 0.292% per month, n = 300 months.
          </div>
        </div>

        {/* The three results */}
        {[
          {label:"Monthly payment",val:eur(Math.round(pmt)),col:pal.blue,
           note:"the unique PMT that zeros the debt after exactly 300 months"},
          {label:"Total you repay",val:eur(Math.round(totalPaid)),col:pal.gold,
           note:`${eur(Math.round(pmt))} × 300 months`},
          {label:"Of which: interest",val:eur(Math.round(totalInterest)),col:pal.red,
           note:`${(totalInterest/loan*100).toFixed(0)}% of the loan, paid to the bank rather than toward the house`},
        ].map(({label,val,col,note})=>(
          <div key={label} style={{display:"flex",justifyContent:"space-between",
            alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
            padding:"0.65rem 0.9rem",borderRadius:10,
            background:dark?`${col}0c`:`${col}07`,
            // In a React style object the `border` shorthand resets all four
            // sides, so it is written before `borderLeft` here. The reverse
            // order quietly discards the 4px coloured left edge these three
            // result cards are drawn with.
            border:`1.5px solid ${col}35`,borderLeft:`4px solid ${col}`}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,
                color:col,textTransform:"uppercase",marginBottom:"0.15rem"}}>{label}</div>
              {/* The note says what the euro figure beside it means, so
                  it sits at the body floor rather than at 1.0rem under a
                  1.7rem number. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink2,lineHeight:1.5}}>{note}</div>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
              fontWeight:700,color:col,flexShrink:0}}>{val}</div>
          </div>
        ))}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88,
          padding:"0.65rem 0.85rem",borderRadius:9,
          background:dark?`${pal.red}0c`:`${pal.red}07`,borderLeft:`3px solid ${pal.red}`}}>
          You borrow €200,000. You pay back €300,374, half the loan again,
          just in interest, just for the right to pay over 25 years instead of today.
          This is compound interest working against you.
        </div>
      </div>
    </div>
    </motion.div>}

    {step>=2&&<>
    {/* Why button. */}
    {!showTable&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.98}}
      onClick={()=>setShowTable(true)}
      style={{width:"100%",padding:"0.6rem 1rem",borderRadius:10,
        border:`1.5px solid ${pal.blue}45`,background:"none",cursor:"pointer",
        fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
        color:pal.blue,marginBottom:"0.6rem",textAlign:"left"}}>
      show where your money goes each year →
    </motion.button>}

    {showTable&&<motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.65rem",
        border:`1.5px solid ${pal.bdr}`}}>
      <div style={{padding:"0.5rem 0.9rem",
        background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
        borderBottom:`1px solid ${pal.bdr}`,
        display:"flex",gap:"1.2rem",flexWrap:"wrap",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:700,color:pal.ink2}}>
          Year-by-year breakdown
        </div>
        {[{col:pal.blue,label:"Principal"},{col:pal.red,label:"Interest"},{col:pal.ink,label:"Remaining"}].map(({col,label})=>(
          <div key={label} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <div style={{width:9,height:9,borderRadius:2,background:col}}/>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",color:col,fontWeight:700}}>{label}</span>
          </div>
        ))}
      </div>
      <div style={{overflowX:"auto"}}>
        {/* The table is the drawn referent for the whole slide, interest
            early and principal late, so no figure in it goes below the
            caption floor. */}
        <table style={{width:"100%",borderCollapse:"collapse",fontFamily:"'DM Mono',monospace",fontSize:"1.02rem"}}>
          <thead>
            <tr style={{background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
              {["Year","Principal paid","Interest paid","Remaining debt"].map(h=>(
                <th key={h} style={{padding:"0.45rem 0.7rem",textAlign:"right",color:pal.ink2,
                  fontWeight:700,fontSize:"0.95rem",borderBottom:`1.5px solid ${pal.bdr}`}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {amortData.map(({year,principal,interest,balance},i)=>(
              <tr key={year} style={{borderBottom:`1px solid ${pal.bdr}25`,
                background:i%2===0?(dark?"rgba(255,255,255,0.015)":"rgba(0,0,0,0.01)"):"transparent"}}>
                <td style={{padding:"0.38rem 0.7rem",textAlign:"right",color:pal.ink2}}>{year}</td>
                <td style={{padding:"0.38rem 0.7rem",textAlign:"right",color:pal.blue,fontWeight:700}}>+{eur(Math.round(principal))}</td>
                <td style={{padding:"0.38rem 0.7rem",textAlign:"right",color:pal.red}}>{eur(Math.round(interest))}</td>
                <td style={{padding:"0.38rem 0.7rem",textAlign:"right",color:pal.ink}}>{eur(Math.round(balance))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>}
    </>}

    {/* Gated on step 2, where the year-by-year table the bridge below
        refers to is on screen. */}
    {step>=2&&<MCQ dark={dark} topic="Why interest dominates early"
      accent={pal.blue} flavour="listen"
      bridge="The year-by-year table showed where each payment went: early rows mostly interest, late rows mostly principal, and the payment itself identical from first row to three-hundredth."
      coachTip="Nothing here is arithmetic: it asks which quantity in a mortgage is recomputed every month and which is nailed down for twenty-five years."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["25-year term","3.5% annual","fixed monthly payment"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          Your payment never changes, yet the early ones barely dent the debt.{" "}
          <b style={{color:pal.blue}}>Why?</b>
        </div>
      </>}
      /* All three options are one clause. The correct one running to two
         lines and carrying its own working in brackets makes it pickable
         on length alone; the balance times rate reasoning is step 1 of
         the explanation, which is where the working belongs. */
      options={[
        "Because the debt is largest at the start, so the interest charged on it is too.",
        "Because the bank charges a higher rate in the first years as an origination fee.",
        "Because monthly payments grow over time as the principal portion increases.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.blue} steps={[
          <>Interest each month is remaining balance × monthly rate. In month 1 the balance is the full €200,000, so the interest sits at its maximum of <strong>€583</strong>.</>,
          <>Whatever is left of the fixed payment is all that touches the debt, and as the balance falls the interest falls with it, so more of the same payment reaches the house every month.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="Nothing about the deal ever changed">
          Neither the rate nor the payment moves at any point in the 25 years. The only thing that changes is the amount the rate is applied to.
        </ExNote>
      </>}
      takeaway="Every payment is the same size, but its composition shifts continuously, because interest is charged on what is left rather than on what you borrowed. That is also why an early overpayment is worth far more than a late one."
      hint="Two of the three answers claim something on the bank's side changes over the term. Read the three chips above and check whether any of them actually does."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        PMT = L·r·(1+r)ⁿ/((1+r)ⁿ−1). One fixed payment, 300 times,
        debt reaches exactly zero. Total interest equals roughly half the original loan.
      </div>
      <Badge dark={dark} label="annuity formula · mortgage · amortisation · interest vs principal"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function QF_S5({next,dark}){
  const pal=P(dark)
  const[revealed,setRevealed]=useState(false)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function fvA(pmt,r,y){const mr=r/100/12,n=y*12;return pmt*((Math.pow(1+mr,n)-1)/mr)}

  const at25=fvA(200,7,40), at35=fvA(200,7,30), at45=fvA(200,7,20)
  const maxV=at25
  const needed35=at25*(7/100/12)/(Math.pow(1+7/100/12,30*12)-1)

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Same contribution, same rate, same retirement age: only the start date differs."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="The Cost of Waiting">
        The most expensive decision<br/>
        <span style={{color:pal.blue}}>is usually the one not made.</span>
      </SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.92,marginBottom:"0.75rem"}}>
        Three people each invest €200 a month into the same fund, at the same 7% annual return.
        They all stop at 65. The only variable is when they started.
      </div>
      {/* The three start ages are the variable, so they are chips in
          their own colours, and the question the slide answers leads,
          rather than asking the reader to estimate something with no
          control to estimate it on while the bars sit below already. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.6rem"}}>
        {[{a:"Starts at 25",c:pal.blue},{a:"Starts at 35",c:pal.gold},{a:"Starts at 45",c:pal.teal}].map(({a,c})=>(
          <span key={a} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
            color:c,padding:"0.35rem 0.8rem",borderRadius:999,
            border:`1.5px solid ${c}66`,background:dark?`${c}12`:`${c}08`}}>{a}</span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"1rem"}}>
        How much do <span style={{color:pal.blue}}>10 extra years</span> actually buy?
      </div>
    </motion.div>

    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`,
      boxShadow:dark?`0 6px 24px ${pal.blue}18`:`0 4px 16px ${pal.blue}0e`}}>
      <div style={{padding:"0.7rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700,color:pal.blue}}>
        €200/month at 7%, result at age 65
      </div>
      <div style={{padding:"1rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"1rem"}}>
        {[
          {age:25,fv:at25,col:pal.blue,inv:96000},
          {age:35,fv:at35,col:pal.gold,inv:72000},
          {age:45,fv:at45,col:pal.teal,inv:48000},
        ].map(({age,fv,col,inv})=>(
          <div key={age}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.3rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.ink}}>
                Starts at <strong style={{color:col}}>{age}</strong>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,fontWeight:400,marginLeft:"0.5rem"}}>
                  ({65-age} years)
                </span>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,color:col}}>
                {eur(Math.round(fv/1000)*1000)}
              </div>
            </div>
            <div style={{height:26,borderRadius:7,overflow:"hidden",
              background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
              <motion.div initial={{width:0}} animate={{width:`${(fv/maxV)*100}%`}}
                transition={{duration:0.9,ease:"easeOut",delay:(age-25)/10*0.15}}
                style={{height:"100%",background:col,opacity:0.78,borderRadius:7}}/>
            </div>
            {/* The split between what each saver put in and what time
                added is the entire argument of the slide, so neither half
                sits at 0.86rem under a 1.4rem total. */}
            <div style={{display:"flex",gap:"1.1rem",marginTop:"0.28rem",flexWrap:"wrap"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>invested: {eur(inv)}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:col,fontWeight:700}}>growth: {eur(Math.round(fv-inv))}</span>
            </div>
          </div>
        ))}
      </div>
    </div>

    {!revealed&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
      onClick={()=>setRevealed(true)}
      style={{width:"100%",padding:"0.85rem",borderRadius:12,cursor:"pointer",
        background:dark?`${pal.blue}12`:`${pal.blue}08`,
        border:`2px dashed ${pal.blue}50`,marginBottom:"0.85rem",
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.blue}}>
      Why is the gap so large? →
    </motion.button>}

    {revealed&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.85rem"}}>
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
          borderBottom:`1.5px solid ${pal.blue}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,color:pal.blue}}>
          The gap is not about the extra payments
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fafcff",
          display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
            Starting at 25 vs 35: €24,000 more invested (10 years × €200 × 12).
            The gap at 65: <strong style={{color:pal.blue}}>{eur(Math.round(at25-at35))}</strong>.
            Only €24,000 of that difference comes from extra contributions.
            The remaining <strong style={{color:pal.blue}}>{eur(Math.round(at25-at35-24000))}</strong> is
            pure time: 10 extra years of exponential compounding applied to every euro ever invested.
          </div>
          {/* Formula with explanation */}
          <div style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${pal.blue}35`}}>
            <div style={{padding:"0.5rem 0.85rem",
              background:dark?`${pal.blue}12`:`${pal.blue}08`,
              borderBottom:`1px solid ${pal.blue}25`,
              fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700,color:pal.blue}}>
              Future value of regular contributions
            </div>
            <div style={{padding:"0.75rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.45rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                display:"flex",alignItems:"baseline",flexWrap:"wrap",gap:"0.1em",lineHeight:1.15}}>
                <span style={{color:pal.blue}}>FV</span>
                <span style={{color:pal.ink2,margin:"0 0.15em",fontSize:"1rem"}}>=</span>
                <span style={{color:pal.gold}}>PMT</span>
                <span style={{color:pal.ink2,margin:"0 0.1em"}}>×</span>
                <span style={{color:pal.ink2}}>((1+</span>
                <span style={{color:pal.teal}}>r</span>
                <span style={{color:pal.ink2}}>)</span>
                <sup style={{color:pal.red,fontSize:"0.8rem",position:"relative",top:"-0.65em",lineHeight:0}}>n</sup>
                <span style={{color:pal.ink2,margin:"0 0.1em"}}>− 1) /</span>
                <span style={{color:pal.teal}}>r</span>
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:"0.22rem"}}>
                {[
                  {s:"FV", col:pal.blue, d:"the total at retirement, what you want to know"},
                  {s:"PMT",col:pal.gold, d:"monthly contribution, €200 in our example"},
                  {s:"r",  col:pal.teal, d:"monthly rate: 7% annual = 0.07÷12 per month"},
                  {s:"n",  col:pal.red,  d:"total months, living in the exponent"},
                ].map(({s,col,d})=>(
                  <div key={s} style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                      fontWeight:700,color:col,width:34,flexShrink:0}}>{s}</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2}}>{d}</span>
                  </div>
                ))}
              </div>
              <div style={{padding:"0.5rem 0.75rem",borderRadius:9,
                background:dark?`${pal.red}0e`:`${pal.red}07`,borderLeft:`3px solid ${pal.red}`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.78}}>
                  <strong style={{color:pal.red}}>n is in the exponent.</strong>{" "}
                  Adding 10 years to n does not add 10 years of returns.
                  It multiplies every return that came before.
                  That is why starting at 25 instead of 35 does not give you 33% more:
                  it gives you <strong style={{color:pal.blue}}>115% more</strong>.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.red}40`}}>
        <div style={{padding:"0.55rem 1rem",background:dark?"rgba(212,64,48,0.1)":"rgba(212,64,48,0.07)",
          borderBottom:`1px solid rgba(212,64,48,0.25)`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700,color:pal.red}}>
          The cost of catching up
        </div>
        <div style={{padding:"0.8rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
            To reach the same amount at 65, someone starting at 35 needs{" "}
            <strong style={{color:pal.red}}>{eur(Math.round(needed35))}/month</strong>, not €200.
            More than double. Ten years of waiting costs you 10 years of contributions
            plus an extra €{Math.round(needed35-200)} per month for the remaining 30 years.
          </div>
        </div>
      </div>
    </motion.div>}

    {/* The two investors are bordered cards, in the colours the slide
        already uses, and the question is its own line underneath, rather
        than one run-on line carrying two people, four numbers and the
        question. The challenge is gated on the reveal: its bridge talks
        about what sitting in the exponent did to them, and the annuity
        formula the question needs lives in there too. */}
    {revealed&&<MCQ dark={dark} topic="Time against amount"
      accent={pal.gold} flavour="predict"
      bridge="Three savers ten years apart, and you have seen what sitting in the exponent did to them. Here the later starter is also paying double, so time and money pull against each other rather than together."
      coachTip="Anna pays in €126,000 across 420 months; Pedro pays €180,000 across 300. Neither the totals nor the monthly figures settle it."
      q={<>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
          gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[
            {n:"Anna",c:pal.blue,l:["€300 / month","starts at 30","35 years of paying"]},
            {n:"Pedro",c:pal.gold,l:["€600 / month","starts at 40","25 years of paying"]},
          ].map(({n,c,l})=>(
            <div key={n} style={{borderRadius:11,padding:"0.6rem 0.75rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:800,
                color:c,lineHeight:1.2,marginBottom:"0.2rem"}}>{n}</div>
              {l.map(t=>(
                <div key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
                  color:pal.ink2,lineHeight:1.5}}>{t}</div>
              ))}
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          Same 7% fund, both stop at 65. Who ends up with{" "}
          <b style={{color:pal.gold}}>more</b>?
        </div>
      </>}
      /* All three options name a claim in the same shape. The correct one
         carrying both computed totals and stating the moral can be picked
         without reading the question; both totals are step 1 and step 2
         of the explanation. */
      options={[
        "Anna: ten extra years of compounding outweigh double the monthly amount.",
        "Pedro: double the monthly amount more than compensates for starting late.",
        "They are roughly equal, more time balancing more money.",
      ]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.gold} steps={[
        <>Anna: FV = 300×((1.00583)⁴²⁰−1)/0.00583 ≈ <strong>{eur(Math.round(fvA(300,7,35)/1000)*1000)}</strong>.</>,
        <>Pedro: 600×((1.00583)³⁰⁰−1)/0.00583 ≈ <strong>{eur(Math.round(fvA(600,7,25)/1000)*1000)}</strong>. Anna wins while paying in less every month AND less in total.</>,
        <>That only feels wrong until you look at where each quantity sits: <strong>PMT</strong> multiplies from outside, and <strong>n</strong> sits in the exponent.</>,
      ]}/>}
      takeaway="Doubling the contribution doubles the result, and nothing more. Adding years multiplies it, because n lives in the exponent. Any contest between money and time over a long horizon is won by time."
      // PMT multiplies the whole bracket from outside, so a doubled payment
      // buys exactly double and nothing else. That collapses the contest into
      // one question, and the question is answerable without a calculator,
      // which running two annuity formulas by hand would not be.
      hint="PMT sits outside the bracket, so doubling it doubles the ending and does nothing more than that. n sits in the exponent. So the whole contest comes down to one question: does an extra ten years multiply by more than two?"
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        FV = PMT × ((1+r)ⁿ−1)/r. n in the exponent means time multiplies rather than adds.
        Starting earlier almost always beats paying in more.
      </div>
      <Badge dark={dark} label="annuity FV · cost of waiting · time vs amount · pension mathematics"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

//  S6: Volatility & Normal Distribution 
/* Both funds' years are chosen so their sigma comes out exact, 2% and
   30%, and neither figure is typed in anywhere: fundStats reads the
   average and the sigma off the same chips the reader is looking at, so a
   label cannot drift from its own data. Population sigma, the spread of
   the five numbers shown, since those five ARE the series here. */
function fundStats(ys){
  const mean=ys.reduce((a,b)=>a+b,0)/ys.length
  const sd=Math.sqrt(ys.reduce((a,b)=>a+(b-mean)**2,0)/ys.length)
  return{mean,sd}
}
const fmtPct=n=>Number(n.toFixed(1)).toString()
const signedPct=n=>(n<0?"−":"+")+Math.abs(n)+"%"
const S6_FUNDS=[
  {label:"Fund A",hue:"teal",lead:"quietly averages",years:[11,9,13,7,10]},
  {label:"Fund B",hue:"red", lead:"also averages",  years:[49,-29,37,-17,10]},
]

function QF_S6({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[sigma,setSigma]=useState(10)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function pdf(x,s=sigma){return Math.exp(-0.5*(x/s)**2)/(s*Math.sqrt(2*Math.PI))}
  const xs=Array.from({length:200},(_,i)=>-4*sigma+i*(8*sigma/199))
  const maxPDF=pdf(0)
  function cp(x){const y=pdf(x);return{x:(x/(4*sigma)+0.5)*400,y:130-y/maxPDF*110}}
  const pathD=xs.map(cp).map((p,i)=>(i===0?`M ${p.x.toFixed(1)},${p.y.toFixed(1)}`:`L ${p.x.toFixed(1)},${p.y.toFixed(1)}`)).join(" ")
  function fill(lo,hi){
    const pts=xs.filter(x=>x>=lo&&x<=hi).map(cp)
    if(pts.length<2)return""
    return`M ${pts[0].x.toFixed(1)},130 ${pts.map(p=>`L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} L ${pts[pts.length-1].x.toFixed(1)},130 Z`
  }

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Average return is half the story; the other half is how much it swings."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Volatility & Risk">
        Average return alone<br/>
        <span style={{color:pal.blue}}>tells you almost nothing.</span>
      </SlideEyebrow>

      {/* A lead line, the two funds as contrasted bordered cards in the
          colours they wear for the rest of the slide, the withdrawal
          scenario as its own consequence strip, and sigma at hero size
          instead of 1.3rem inside a sentence. Three consecutive five-line
          paragraphs of flat text run all four beats, what an average is,
          the two funds, the withdrawal scenario and the name of the
          quantity, together before anything is on screen. Every sentence
          is the author's and nothing is cut. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"0.6rem"}}>
        A fund that averages <span style={{color:pal.blue}}>10% per year</span> sounds good.
        That number alone can be deeply misleading.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.8,marginBottom:"0.75rem"}}>
        The <strong style={{color:pal.blue}}>average annual return</strong> is the percentage by
        which your investment grows each year, on average. Here are two funds that share one,
        10% per year over 20 years.
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",
        gap:"0.6rem",marginBottom:"0.75rem"}}>
        {[
          {col:pal.teal,head:"Fund A",tag:"σ = 2%",
           body:<>Quiet and consistent: no year lands further than three points from 10. Boring, but you always know roughly where you stand.</>},
          {col:pal.red,head:"Fund B",tag:"σ = 30%",
           body:<>Up 49% one year, down 29% the next, then up 37%, then down 17%. Exciting to watch, terrifying to live with.</>},
        ].map(({col,head,tag,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
              gap:"0.5rem",marginBottom:"0.35rem"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,color:col}}>{head}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,color:col}}>{tag}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>

      <div style={{padding:"0.75rem 0.95rem",borderRadius:10,marginBottom:"0.85rem",
        background:dark?`${pal.red}0e`:`${pal.red}07`,borderLeft:`3px solid ${pal.red}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.78}}>
          You need your money back this year, and Fund B happens to be down 30%. You withdraw at a
          loss. Years of growth, gone. Fund A? You withdraw at a small gain, as usual.{" "}
          <strong style={{color:pal.red}}>Same average return, completely different outcome.</strong>
        </div>
      </div>

      <div style={{textAlign:"center",marginBottom:"0.4rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
          color:pal.blue,lineHeight:1.1}}>σ</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginTop:"0.25rem"}}>
          <strong style={{color:pal.blue}}>Volatility</strong>: how much an investment oscillates
          above and below its average from year to year.
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.75,marginBottom:"1rem",textAlign:"center"}}>
        In quantitative finance it is one of the most important symbols in the entire field.
      </div>
    </motion.div>

    {/* STEP 0: sigma, the measure of swings. */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        Measuring the swings: σ (sigma)
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.6rem"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          σ, the Greek letter sigma, is the standard tool for measuring how much
          a fund's annual returns swing around its long-run average.
          A large σ means wild swings. A small σ means predictable, stable returns.
        </div>

        {/* Visual comparison: same average, different sigma. */}
        <div style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${pal.bdr}`}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
            borderBottom:`1px solid ${pal.bdr}`}}>
            {/* The slide's load-bearing claim is that both funds average
                10%, so Fund B's five years sum to exactly 50. A reader
                who adds them up, the natural thing to do when told the
                two average the same, catches the slide out otherwise. The
                sigma figures beside them are read off those same years
                rather than asserted: see S6_FUNDS. */}
            {S6_FUNDS.map(({label,hue,lead,years})=>{
              const c=pal[hue]
              const{mean,sd}=fundStats(years)
              return<div key={label} style={{padding:"0.75rem 0.9rem",
                background:dark?`${c}0c`:`${c}07`,
                borderRight:label==="Fund A"?`1px solid ${pal.bdr}`:"none"}}>
                {/* The five yearly returns ARE the evidence that the two
                    sigma figures are measured rather than asserted, so
                    they sit at the caption floor, along with the sigma
                    label and the fund name above them. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                  fontWeight:700,color:c,marginBottom:"0.3rem"}}>{label}</div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.3rem",marginBottom:"0.35rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>σ =</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",
                    fontWeight:800,color:c}}>{fmtPct(sd)}%</span>
                </div>
                <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                  {years.map((y,i)=>(
                    <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                      fontWeight:700,padding:"0.18rem 0.45rem",borderRadius:5,
                      color:y<0?pal.red:pal.teal,
                      background:y<0?(dark?"rgba(180,30,30,0.12)":"rgba(180,30,30,0.08)"):(dark?"rgba(30,150,100,0.12)":"rgba(30,150,100,0.08)")}}>
                      {signedPct(y)}
                    </div>
                  ))}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
                  marginTop:"0.4rem"}}>
                  {lead} <strong style={{color:c}}>{fmtPct(mean)}%</strong>
                </div>
              </div>
            })}
          </div>
          <div style={{padding:"0.55rem 0.9rem",
            background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)",
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,fontStyle:"italic"}}>
            Every figure here comes out of those five years: the same average on both sides, and a σ
            fifteen times larger on the right. That ratio is what decides whether a retiree can hold the fund.
          </div>
        </div>

        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
          What does σ look like mathematically? →
        </motion.button>}
      </div>
    </div>

    {/* STEP 1: the distribution. */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
            Returns spread around the average, σ = {sigma}%
          </div>
          {/* What sweeping sigma demonstrates is that the curve's centre
              never moves, only its width does, which is precisely why two
              funds can share an average return and be nothing alike to
              live with. A playground has to say what it PROVES, not
              merely what to do with it. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
            lineHeight:1.6,marginTop:"0.2rem",maxWidth:"34ch"}}>
            Watch the <b style={{color:pal.blue}}>peak stay put</b> while the tails spread. It
            proves σ changes the risk without touching the average.
          </div>
        </div>
        {/* 2% and 30% are both in the row because Fund A and Fund B are
            the two funds this slide argues about, so both of their sigma
            values have to be reachable. The row keeps five buttons and
            its width. */}
        <div style={{display:"flex",gap:"0.3rem"}}>
          {[2,5,10,20,30].map(s=>(
            <motion.button key={s} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setSigma(s)}
              style={{padding:"0.38rem 0.65rem",borderRadius:8,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:sigma===s?700:400,
                background:sigma===s?pal.blue:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                color:sigma===s?"#fff":pal.ink,
                border:`1.5px solid ${sigma===s?pal.blue:pal.bdr}`}}>
              {s}%
            </motion.button>
          ))}
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
          Returns do not arrive randomly: they cluster around the average.
          This curve shows how likely each annual return is.
          The tall peak in the middle means returns near the average are most common.
          The flat tails on the sides show that extreme years happen, but rarely.
          The wider the curve, the higher the σ, the more often you get surprised.
        </div>

        {/* Chart */}
        <div style={{position:"relative",height:160,borderRadius:11,overflow:"hidden",
          background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)",
          border:`1.5px solid ${pal.bdr}`}}>
          <svg viewBox="0 0 400 160" style={{width:"100%",height:"100%"}}>
            <path d={fill(-2*sigma,2*sigma)} fill={pal.blue} opacity="0.10"/>
            <path d={fill(-sigma,sigma)} fill={pal.blue} opacity="0.22"/>
            <path d={pathD} fill="none" stroke={pal.blue} strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
            <line x1="200" y1="10" x2="200" y2="140" stroke={pal.blue} strokeWidth="1.5"
              strokeDasharray="5,4" opacity="0.4"/>
            {/* σ markers */}
            {[-1,1].map(side=>{
              const px=cp(side*sigma);
              return<line key={side} x1={px.x.toFixed(1)} y1="10"
                x2={px.x.toFixed(1)} y2="140"
                stroke={pal.gold} strokeWidth="1" strokeDasharray="3,3" opacity="0.5"/>
            })}
            {[-2,2].map(side=>{
              const px=cp(side*sigma);
              return<line key={side} x1={px.x.toFixed(1)} y1="10"
                x2={px.x.toFixed(1)} y2="140"
                stroke={pal.red} strokeWidth="1" strokeDasharray="2,4" opacity="0.4"/>
            })}
          </svg>
          {/* Axis labels */}
          {/* The curve is centred on 10, the average both funds on this
              slide share, so sigma = 2 and sigma = 30 redraw Fund A and
              Fund B themselves. A centre of 7 bands a mean that belongs
              to no fund on the page. */}
          {/* These three are the readings the reader is told to watch
              while sweeping sigma, so none of them goes under the floor
              for a live value on a chart. */}
          <div style={{position:"absolute",bottom:5,left:"50%",transform:"translateX(-50%)",
            fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,color:pal.blue,
            background:dark?"rgba(14,16,24,0.9)":"rgba(255,255,255,0.9)",
            padding:"2px 9px",borderRadius:5}}>
            average: 10%
          </div>
          <div style={{position:"absolute",bottom:5,left:"4%",fontFamily:"'DM Mono',monospace",
            fontSize:"1.05rem",color:pal.red,fontWeight:800,
            background:dark?"rgba(14,16,24,0.85)":"rgba(255,255,255,0.85)",
            padding:"1px 7px",borderRadius:5}}>{10-2*sigma}%</div>
          <div style={{position:"absolute",bottom:5,right:"4%",fontFamily:"'DM Mono',monospace",
            fontSize:"1.05rem",color:pal.teal,fontWeight:800,
            background:dark?"rgba(14,16,24,0.85)":"rgba(255,255,255,0.85)",
            padding:"1px 7px",borderRadius:5}}>{10+2*sigma}%</div>
        </div>

        {/* The 68-27-5 split explained as lived experience */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            {col:pal.blue, pct:"68%", icon:"📅",
             desc:`In ${Math.round(20*0.68)} out of 20 years, returns land between ${10-sigma}% and ${10+sigma}%.`,
             sub:"This is a typical year."},
            {col:pal.gold, pct:"27%", icon:"📉",
             desc:`In ${Math.round(20*0.27)} out of 20 years, returns land between ${10-2*sigma}% and ${10-sigma}%, or ${10+sigma}% and ${10+2*sigma}%.`,
             sub:"Notable, but not catastrophic."},
            {col:pal.red,  pct:"5%",  icon:"⚡",
             desc:`In ${Math.round(20*0.05)} out of 20 years, returns go beyond ${10-2*sigma}% or ${10+2*sigma}%.`,
             sub:"Crash or euphoria. This is where retirements get ruined."},
          ].map(({col,pct,icon,desc,sub})=>(
            <div key={pct} style={{display:"flex",gap:"0.75rem",padding:"0.6rem 0.9rem",
              borderRadius:10,background:dark?`${col}0c`:`${col}07`,
              border:`1.5px solid ${col}30`,alignItems:"flex-start"}}>
              <div style={{fontSize:"1.3rem",flexShrink:0}}>{icon}</div>
              <div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.4rem",marginBottom:"0.15rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                    fontWeight:700,color:col}}>{pct}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
                    color:pal.ink2}}>of years</span>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.72}}>{desc}</div>
                {/* That retirements get ruined here is the consequence
                    the whole 68-27-5 split exists to deliver, so it is
                    not the smallest line in its row. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
                  color:col,fontWeight:700,marginTop:"0.22rem"}}>{sub}</div>
              </div>
            </div>
          ))}
        </div>

        {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.gold,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700}}>
          So how do I use this to pick the right fund? →
        </motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* STEP 2: Sharpe, the revelation. */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.gold}55`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}14`:`${pal.gold}09`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.gold}}>
        The Sharpe Ratio, the number that settles the argument
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        {/* Three different pairs of funds appear on this slide with three
            different sets of figures, so each pair has its own pair of
            letters and the prose says so out loud. Reusing "Fund A" and
            "Fund B" throughout leaves a reader carrying "Fund A is the
            quiet one" down the page meeting a Fund A with sigma = 40%. */}
        {/* The setup: a real tension. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Two more funds pitch to you, and to keep them apart from the pair above
          call them Fund C and Fund D. Fund C returned 15% last year. Fund D returned 9%.
          You are about to choose Fund C, obviously, when their risk manager
          shows you the σ figures. Fund C's σ was 40%. Fund D's was 6%.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Suddenly the choice is not obvious. Fund C swings wildly.
          In a bad year it could be down 25%, 40%, even more.
          Fund D is almost as predictable as a bank deposit, but with a 9% return.
          How do you compare them fairly?
        </div>

        {/* The insight */}
        <div style={{padding:"0.75rem 0.95rem",borderRadius:10,
          background:dark?`${pal.gold}0e`:`${pal.gold}07`,borderLeft:`3px solid ${pal.gold}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
            The key insight: you can always earn ~3% risk-free from a government bond.
            So what matters is not the raw return: it is how much <em>extra</em> return
            you earn above that 3%, for each unit of volatility you accept.
            That ratio is the Sharpe Ratio.
          </div>
        </div>

        {/* The formula, clean and earned. */}
        <div style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${pal.gold}40`}}>
          <div style={{padding:"0.5rem 0.9rem",background:dark?`${pal.gold}12`:`${pal.gold}08`,
            borderBottom:`1px solid ${pal.gold}25`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,color:pal.gold}}>
            Sharpe Ratio
          </div>
          <div style={{padding:"1.1rem 1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
            display:"flex",flexDirection:"column",gap:"1rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"2.8rem",
              letterSpacing:"0.03em",lineHeight:1}}>
              <span style={{color:pal.gold}}>S</span>
              <span style={{color:pal.ink2,margin:"0 0.2em"}}>=</span>
              <span style={{color:pal.ink2}}>(</span>
              <span style={{color:pal.blue}}>r</span>
              <span style={{color:pal.ink2}}> − </span>
              <span style={{color:pal.teal}}>3%</span>
              <span style={{color:pal.ink2}}>) ÷ </span>
              <span style={{color:pal.red}}>σ</span>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
              {[
                {sym:"r",   col:pal.blue, name:"your fund's return",
                 why:"the raw annual return, e.g. 12%"},
                {sym:"3%",  col:pal.teal, name:"the risk-free rate",
                 why:"what you would earn doing nothing, a government bond. You only get credit for what you earn above this."},
                {sym:"σ",   col:pal.red,  name:"volatility of the fund",
                 why:"the denominator: the more risk you take, the harder it is to score well"},
                {sym:"S",   col:pal.gold, name:"the Sharpe Ratio",
                 why:"extra return earned per unit of risk. Higher is always better."},
              ].map(({sym,col,name,why})=>(
                <div key={sym} style={{display:"flex",gap:"1rem",alignItems:"flex-start",
                  padding:"0.75rem 0.9rem",borderRadius:10,
                  background:dark?`${col}0e`:`${col}09`,border:`1.5px solid ${col}35`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                    fontWeight:700,color:col,width:44,flexShrink:0,lineHeight:1.1}}>{sym}</span>
                  <div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                      fontWeight:700,color:pal.ink,marginBottom:"0.2rem"}}>{name}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                      color:pal.ink2,lineHeight:1.72}}>{why}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* The verdict */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
          Now let's calculate both funds. Risk-free rate = 3%:
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {name:"Fund C",ret:15,sig:40,col:pal.red,
             verdict:"For every 1% of volatility you accept, you earn only 0.3% extra above risk-free."},
            {name:"Fund D",ret:9, sig:6, col:pal.teal,
             verdict:"For every 1% of volatility you accept, you earn 1.0% extra. Excellent."},
          ].map(({name,ret,sig,col,verdict})=>{
            const s=((ret-3)/sig).toFixed(2)
            const good=parseFloat(s)>=0.8
            return<div key={name} style={{flex:1,minWidth:160,borderRadius:12,overflow:"hidden",
              border:`2px solid ${col}50`}}>
              <div style={{padding:"0.5rem 0.9rem",
                background:dark?`${col}14`:`${col}08`,
                borderBottom:`1.5px solid ${col}30`,
                fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:col}}>
                {name}
              </div>
              <div style={{padding:"0.7rem 0.9rem",
                background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                {/* The substitution that earns the Sharpe figure, and the
                    verdict on it, sit at the floor rather than under
                    0.9rem beside a 2rem number. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink2}}>
                  ({ret}% − 3%) ÷ {sig}% =
                </div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.55rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.3rem",fontWeight:800,color:col}}>
                    {s}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                    color:good?pal.teal:pal.red}}>
                    {good?"✓ excellent":"✗ poor"}
                  </div>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.72}}>{verdict}</div>
              </div>
            </div>
          })}
        </div>

        <div style={{padding:"0.75rem 0.95rem",borderRadius:10,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,
          border:`2px solid ${pal.blue}35`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.3rem"}}>
            <strong style={{color:pal.blue}}>Fund D wins, despite returning 6% less.</strong>{" "}
            It is the better investment for anyone who cannot afford a catastrophic year.
            This is why Sharpe, not raw return, is the standard metric in professional finance.
          </div>
          {/* This is the only calibration there is for a number the whole
              slide asks the reader to compute, so it is three chips in
              the three colours the module already uses for good, neutral
              and bad, not a 0.88rem mono run-on. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.35rem"}}>
            What counts as a good Sharpe
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(135px,1fr))",gap:"0.4rem"}}>
            {[
              {v:"≥ 2.0",l:"exceptional",c:pal.teal},
              {v:"≥ 1.0",l:"good",c:pal.blue},
              {v:"≤ 0.5",l:"poorly compensated",c:pal.red},
            ].map(({v,l,c})=>(
              <div key={v} style={{borderRadius:10,padding:"0.5rem 0.65rem",textAlign:"center",
                border:`1.5px solid ${c}66`,background:dark?`${c}12`:`${c}08`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:c}}>{v}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,lineHeight:1.35}}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
    </motion.div>}

    {/* Two bordered cards, then the question, rather than two funds and
        five numbers running together in one sentence. */}
    {step>=2&&<MCQ dark={dark} topic="Return per unit of risk"
      accent={pal.blue} flavour="prove"
      bridge="The slide claimed a fund returning six points less is the better investment, on the strength of one worked example. Here are two fresh funds and the same risk-free rate to test it on."
      coachTip="The risk-free 3% comes off each return first: only the part earned above a no-risk alternative is what the volatility is buying you."
      q={<>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
          gap:"0.5rem",marginBottom:"0.55rem"}}>
          {[
            {n:"Fund E",c:pal.red,l:["return 12%","σ = 20%"]},
            {n:"Fund F",c:pal.teal,l:["return 8%","σ = 6%"]},
          ].map(({n,c,l})=>(
            <div key={n} style={{borderRadius:11,padding:"0.6rem 0.75rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:800,
                color:c,lineHeight:1.2,marginBottom:"0.2rem"}}>{n}</div>
              {l.map(t=>(
                <div key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                  color:pal.ink2,lineHeight:1.5}}>{t}</div>
              ))}
            </div>
          ))}
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
            color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
            border:`1.5px solid ${pal.bdr}`,background:pal.card}}>risk-free rate = 3%</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          Which is the <b style={{color:pal.blue}}>better investment</b>, and on what grounds?
        </div>
      </>}
      /* The three options are parallel, each naming a ground for the
         choice. The correct one running to three clauses, carrying both
         Sharpe figures and doing the comparison, gives itself away on
         shape; both computations are the ExFacts pair in the explanation. */
      options={[
        "F: more excess return above the risk-free rate for each point of volatility.",
        "E: 12% beats 8%. Return is what compounds, not the Sharpe ratio.",
        "E: the higher volatility means more upside potential over time.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.blue} items={[
          {term:"Sharpe(E)", does:"(12−3)/20 = 0.45", note:"four extra points of headline return, bought with more than three times the volatility", color:pal.red},
          {term:"Sharpe(F)", does:"(8−3)/6 = 0.83", note:"nearly twice the excess return per unit of risk", color:pal.teal},
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="What E is actually selling you">
          Swings of −20% or worse in bad years, compensated at only 0.45 points for every point of risk you carry. That is a bad exchange rate however good the headline number looks.
        </ExNote>
      </>}
      takeaway="A higher return is not the same as a better investment. What you are being paid for is risk, so the number that decides is always return per unit of risk, never return on its own."
      // What makes the comparison obvious is that the first three points of
      // each return were free, so nobody took any risk to earn them and only
      // what is left was bought with volatility. Stating that beats restating
      // the procedure, which is what the formula already says.
      hint="Three of those percentage points were free to both funds, so neither of them was paid for with risk. Take that off first, then ask what each fund charged you in volatility for the rest."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        σ measures the typical swing of returns around the average.
        Sharpe = (r − risk-free) ÷ σ measures excess return per unit of risk.
        A fund returning less can be the better investment if its σ is low enough.
      </div>
      <Badge dark={dark} label="σ · volatility · standard deviation · Sharpe ratio · risk-adjusted return"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function QF_S7({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[rho,setRho]=useState(0)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const r1=0.08, r2=0.12, s1=0.10, s2=0.25
  const weights=Array.from({length:21},(_,i)=>i/20)
  function portRet(w){return w*r1+(1-w)*r2}
  function portVol(w){return Math.sqrt(w**2*s1**2+(1-w)**2*s2**2+2*w*(1-w)*rho*s1*s2)}
  const frontier=weights.map(w=>({ret:portRet(w),vol:portVol(w),w}))
  const minVol=frontier.reduce((a,b)=>a.vol<b.vol?a:b)

  function toSVG(vol,ret){
    const x=30+(vol/0.30)*340
    const y=140-((ret-0.05)/0.12)*120
    return{x,y}
  }
  const fPath=frontier.map((p,i)=>{const{x,y}=toSVG(p.vol,p.ret);return(i===0?`M ${x.toFixed(1)},${y.toFixed(1)}`:`L ${x.toFixed(1)},${y.toFixed(1)}`)}).join(" ")
  const mv=toSVG(minVol.vol,minVol.ret)
  const pA=toSVG(s1,r1), pB=toSVG(s2,r2)

  const rhoColor=rho<0?pal.teal:rho===0?pal.gold:pal.red
  const rhoDesc=rho===-1?"Perfect negative: assets always move in opposite directions":
    rho===-0.5?"Negative: they tend to move opposite, partially cancelling":
    rho===0?"Uncorrelated: one of them tells you nothing at all about the other":
    rho===0.5?"Positive: they tend to move together":
    "Perfect positive: assets always move in the same direction"

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"This is the idea that won a Nobel Prize: combine two risky things the right way, and the mix can end up safer than either alone."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Portfolio Theory">
        Everybody quotes the eggs and the basket.<br/>
        <span style={{color:pal.blue}}>Nobody does the arithmetic.</span>
      </SlideEyebrow>
      {/* A lead line, the one-company and ten-company cases as contrasted
          cards, the diversification result as its own hero claim, and rho
          at hero size instead of 1.2rem inside the last sentence. Three
          uniform five-to-six line paragraphs and a box carry six beats
          before anything is on screen. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"0.7rem"}}>
        You have heard this advice your whole life. Almost nobody knows
        <em> why</em> it actually works, or how much it matters mathematically.
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",
        gap:"0.6rem",marginBottom:"0.75rem"}}>
        {[
          {col:pal.red,head:"One company",
           body:<>If that company has a bad year, your entire portfolio suffers.</>},
          {col:pal.teal,head:"Ten companies, ten industries",
           body:<>When one has a bad year, the others may be doing fine, or even thriving. The bad news gets averaged out across the whole portfolio. You still earn returns, but the wild swings smooth out.</>},
        ].map(({col,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.09em",textTransform:"uppercase",color:col,marginBottom:"0.35rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>{body}</div>
          </div>
        ))}
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.78,marginBottom:"0.5rem"}}>
        Here is what surprised even mathematicians when Markowitz proved it in 1952, the result that
        earned him the Nobel Prize in 1990:
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink,
        lineHeight:1.45,marginBottom:"0.5rem",padding:"0.7rem 0.95rem",borderRadius:10,
        background:dark?`${pal.blue}12`:`${pal.blue}08`,borderLeft:`4px solid ${pal.blue}`}}>
        Two individually risky investments can combine into a portfolio that is{" "}
        <span style={{color:pal.blue}}>less risky than either one alone</span>, without
        sacrificing any return.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.78,marginBottom:"0.9rem"}}>
        Not just a little less risky. Sometimes dramatically less. It depends entirely on one
        thing: how the two investments move relative to each other.
      </div>

      <div style={{textAlign:"center",marginBottom:"0.4rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
          color:pal.blue,lineHeight:1.1}}>ρ</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginTop:"0.25rem"}}>
          <strong style={{color:pal.blue}}>Correlation</strong>: how two investments move
          relative to each other.
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.75,marginBottom:"1rem",textAlign:"center"}}>
        It is why diversification is not just common sense advice, but a precise mathematical tool.
      </div>
    </motion.div>

    {/* STEP 0: correlation explained before anything else. */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        First: what is correlation?
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.6rem"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          One concept does all the work here, and it is{" "}
          <strong style={{color:pal.blue}}>correlation</strong>.
          It answers one question about two investments.
          Do they rise and fall together? Against each other? Or do they ignore each other entirely?
          That relationship, written <strong style={{color:pal.blue,fontSize:"1.15rem"}}>ρ</strong> (rho),
          runs from <strong style={{color:pal.red}}>+1</strong> to <strong style={{color:pal.teal}}>−1</strong>.
        </div>

        {/* Three values with richer explanation */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            {rho:"+1", col:pal.red,  title:"Perfect positive correlation",
             what:"The two investments always move in the same direction, by the same amount. On any day one rises 3%, so does the other. Same investment, two names. Holding both buys you nothing.",
             eg:"Think of two oil companies drilling in the same region: they are hit by the same price swings, the same geopolitical events, the same demand cycles. Owning both is no different from owning more of one."},
            {rho:"0",  col:pal.gold, title:"No correlation, completely independent",
             what:"The movements of one tell you absolutely nothing about the other. They are driven by completely different forces. On a bad day for one, the other might be up, down or flat: pure coincidence.",
             eg:"Think of a bakery and a satellite company: what could possibly link bread prices to orbital launches? Nothing. Their fortunes are entirely separate."},
            {rho:"−1", col:pal.teal, title:"Perfect negative correlation",
             what:"When one goes up, the other goes down by exactly the same amount. They are mirror images. Combined, their movements cancel each other out, so the portfolio barely moves at all.",
             eg:"Think of a raincoat company and a sunscreen brand: when it rains, one thrives and the other suffers. Their bad days are each other's best days."},
          ].map(({rho:r,col,title,what,eg})=>(
            <div key={r} style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${col}40`}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.75rem",
                padding:"0.55rem 0.9rem",
                background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,
                  color:col,flexShrink:0,width:34,lineHeight:1}}>{r}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                  fontWeight:700,color:col}}>{title}</div>
              </div>
              <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.8}}>{what}</div>
                <div style={{marginTop:"0.35rem",padding:"0.45rem 0.7rem",
                  borderRadius:8,background:dark?`${col}18`:`${col}12`,
                  borderLeft:`3px solid ${col}`}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:dark?pal.ink:pal.ink,lineHeight:1.72}}>{eg}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* The real example, expanded. */}
        <div style={{padding:"0.75rem 0.95rem",borderRadius:10,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:pal.blue,marginBottom:"0.3rem"}}>Real example: airlines vs oil companies</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
            When the oil price spikes, airlines face higher fuel costs, so their profits fall
            their stock drops. At the same moment, oil companies are selling their product
            at a higher price, so their profits surge and their stock rises.
            One goes down, the other goes up. That is negative correlation in the real world.
            An investor holding both absorbs neither the full crash nor the full boom:
            the two positions partially cancel each other out.
          </div>
        </div>

        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
          So how does this actually reduce risk? →
        </motion.button>}
      </div>
    </div>

    {/* STEP 1: the diversification insight. */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.gold}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.gold}}>
        Why low correlation reduces risk
      </div>
      <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Imagine your portfolio is half stock and half government bonds.
          On a bad day, stocks crash 5%. But bonds often <em>rise</em> when stocks fall,
          investors flee to safety. Your bonds gain 3%. Your overall portfolio falls only 1%.
          The two assets partially offset each other.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          This is the magic of diversification: if two assets do not move in lockstep,
          the bad days of one are cushioned by the good days of the other.
          The portfolio becomes <strong style={{color:pal.gold}}>less volatile than either component alone</strong>.
          You lose nothing in expected return; you simply carry less risk.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82,
          padding:"0.6rem 0.85rem",borderRadius:10,
          background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          <strong style={{color:pal.gold}}>The lower the correlation, the greater the benefit.</strong>{" "}
          At ρ = 0, you still reduce risk significantly.
          At ρ = −1, you can eliminate risk entirely: the two assets cancel each other perfectly.
          At ρ = +1, diversification does nothing, because they always move together.
        </div>
        {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.gold,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700}}>
          Show me the mathematics →
        </motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* STEP 2: concrete numbers, no abstract chart. */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        What actually happens when you combine assets
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Take two assets. Asset A: 8% return, 10% volatility. Asset B: 12% return, 25% volatility.
          You invest 50% in each. What is the portfolio volatility?
        </div>

        {/* The naive guess */}
        <div style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${pal.gold}40`}}>
          <div style={{padding:"0.5rem 0.9rem",background:dark?`${pal.gold}12`:`${pal.gold}08`,
            borderBottom:`1px solid ${pal.gold}25`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,color:pal.gold}}>
            Most people guess: the average
          </div>
          <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.4rem"}}>
              50% of 10% + 50% of 25% = <strong style={{color:pal.gold}}>17.5% volatility</strong>.
              Intuitive, but wrong. The actual result depends entirely on correlation.
            </div>
          </div>
        </div>

        {/* The three scenarios side by side */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
          Here is what correlation actually does to the portfolio:
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            {rho:"+1", col:pal.red,  vol:"17.5%", verdict:"No benefit at all.",
             explain:"They always move together. The risks add up exactly as you would expect. Diversification did nothing."},
            {rho:"0",  col:pal.gold, vol:"13.5%", verdict:"Risk drops 4 points, for free.",
             explain:"Because their movements are independent, bad days for one are not necessarily bad days for the other. The combined portfolio is significantly calmer than the simple average."},
            // A 7.5% volatility is a balanced fund rather than a government
            // bond, so the card does not claim it is nearly as stable as one.
            // The stronger and honest point is that 50/50 is not even the
            // best available here: at rho = -1 there is a mix that cancels
            // the swings outright, and the frontier below finds it.
            {rho:"−1", col:pal.teal, vol:"7.5%",  verdict:"Risk down by more than half.",
             explain:"When one falls, the other rises, and at a 50/50 split most of the movement cancels. It is not even the best split available: at ρ = −1 there is one mix of these two assets whose swings cancel almost exactly, and the frontier below will find it for you."},
          ].map(({rho,col,vol,verdict,explain})=>(
            <div key={rho} style={{borderRadius:11,overflow:"hidden",border:`2px solid ${col}45`}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                padding:"0.55rem 0.9rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1.5px solid ${col}28`,flexWrap:"wrap",gap:"0.5rem"}}>
                <div style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                    fontWeight:700,color:col}}>ρ = {rho}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink,fontStyle:"italic"}}>{verdict}</span>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                  fontWeight:700,color:col}}>{vol}</div>
              </div>
              <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.8}}>{explain}</div>
              </div>
            </div>
          ))}
        </div>

        {/* The portfolio volatility expression is the load-bearing object
            of the slide, so it is drawn here at hero size while the three
            numbers above are still on screen, with the cross-term in the
            colour of the rho buttons that drive it. The three rho cards
            assert three different volatilities for the same 50/50 split,
            and without this the expression first appears inside the
            challenge's own hint at the foot of the slide. Same expression
            the frontier below already computes in portVol(); nothing new
            is claimed. */}
        <div style={{borderRadius:12,padding:"0.9rem 1rem",
          border:`2px solid ${pal.blue}55`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.09em",textTransform:"uppercase",color:pal.blue,marginBottom:"0.4rem"}}>
            Where those three numbers come from
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.65rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>
            σ²<sub>p</sub> = w²σ²<sub>A</sub> + (1−w)²σ²<sub>B</sub> +{" "}
            <span style={{color:pal.teal}}>2w(1−w)ρσ<sub>A</sub>σ<sub>B</sub></span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
            Risk adds as <strong style={{color:pal.blue}}>variance</strong>, not as volatility, and
            the variance carries a third piece the two assets do not have on their own. That{" "}
            <strong style={{color:pal.teal}}>cross-term</strong> takes its sign straight from ρ, so
            it adds at ρ = +1, vanishes at ρ = 0 and subtracts at ρ = −1. Take the square root at
            the end and you have the portfolio's volatility.
          </div>
        </div>

        {/* The key takeaway. */}
        <div style={{padding:"0.75rem 0.95rem",borderRadius:10,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
            Same two assets. Same 50/50 split. Same expected return of 10%.
            The only thing that changed was correlation, and volatility went from 17.5% to 7.5%.
            <strong style={{color:pal.blue}}> That is the mathematics of diversification.</strong>
          </div>
        </div>

        {/* What this means in practice */}
        <div style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${pal.blue}35`}}>
          <div style={{padding:"0.6rem 0.9rem",
            background:dark?`${pal.blue}12`:`${pal.blue}08`,
            borderBottom:`1px solid ${pal.blue}25`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.blue}}>
            Where this actually bites
          </div>
          <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
            display:"flex",flexDirection:"column",gap:"0.55rem"}}>

            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
              Markowitz showed something that no one had proven before:
              you can take two volatile, risky assets and, by combining them,
              in the right proportion, build a portfolio that is{" "}
              <strong style={{color:pal.blue}}>less risky than either one alone</strong>.
              Not just a little less. Sometimes dramatically less.
            </div>

            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
              This overturned how people thought about investing.
              Before Markowitz, the advice was simply "pick good stocks."
              After Markowitz, the question became: "how do these assets
              move relative to each other?", because the relationship between assets
              matters as much as the assets themselves.
            </div>

            <div style={{padding:"0.7rem 0.9rem",borderRadius:10,
              background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
                {/* The strange claim leads here, and is said twice
                    because it earns the repetition. An opening such as
                    "the practical consequence" is a label rather than an
                    idea, and buries the claim in the middle of the
                    paragraph. */}
                Twenty poorly-correlated assets can come out less volatile than any single
                asset inside the basket. Less volatile than every single thing in it. You keep
                the returns of the individual investments and carry a fraction of the individual
                risk, which is why no serious fund manager buys anything without first asking how
                it moves against what they already hold.
              </div>
            </div>

          </div>
        </div>

        {/* Interactive: the efficient frontier. */}
        <div style={{borderRadius:13,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
          <div style={{padding:"0.7rem 1rem",
            background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
            borderBottom:`1.5px solid ${pal.blue}28`,
            display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.blue}}>
              The efficient frontier
            </div>
            <DoPill dark={dark} color={pal.blue} cue="→" center={false}>Set ρ</DoPill>
            <div style={{display:"flex",gap:"0.3rem"}}>
              {[-1,-0.5,0,0.5,1].map(rv=>(
                <motion.button key={rv} whileHover={{scale:1.1,y:-2,boxShadow:`0 4px 12px ${pal.blue}35`}} whileTap={{scale:0.93}} onClick={()=>setRho(rv)}
                  style={{padding:"0.35rem 0.6rem",borderRadius:8,cursor:"pointer",
                    fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:rho===rv?700:400,
                    background:rho===rv?pal.blue:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                    color:rho===rv?"#fff":pal.ink,border:`1.5px solid ${rho===rv?pal.blue:pal.bdr}`,
                    boxShadow:rho===rv?`0 2px 10px ${pal.blue}45`:"none",transition:"background 0.15s,border-color 0.15s"}}>
                  ρ={rv}
                </motion.button>
              ))}
            </div>
          </div>
          <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
            display:"flex",flexDirection:"column",gap:"0.6rem"}}>
            <AnimatePresence mode="wait">
              <motion.div key={rho} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.2}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:rhoColor}}>{rhoDesc}</motion.div>
            </AnimatePresence>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
              Each point on the curve is a different mix of Asset A (8% return, 10% vol) and Asset B (12% return, 25% vol).
              Lower ρ bows the frontier further left, toward less risk for the same return.
            </div>
            <div style={{position:"relative",height:170,borderRadius:11,overflow:"hidden",
              background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)",
              border:`1.5px solid ${pal.bdr}`,
              boxShadow:dark?`inset 0 0 0 1px rgba(255,255,255,0.02)`:"none"}}>
              {/* A risk axis with ticks at 10, 20 and 30 per cent turns
                  the bow into a number that can be read off, and the
                  gridlines start at the axis instead of running off the
                  left edge. This chart's whole claim is that a lower rho
                  pushes the curve LEFT, and three floating gridlines with
                  no axes and no scale let that be seen but never
                  measured. */}
              <svg viewBox="0 0 400 160" style={{width:"100%",height:"100%"}}>
                {[40,80,120].map(gy=>(
                  <line key={gy} x1="30" y1={gy} x2="390" y2={gy} stroke={pal.bdr} strokeWidth="1" strokeDasharray="3,4" opacity="0.5"/>
                ))}
                <line x1="30" y1="14" x2="30" y2="140" stroke={pal.ink2} strokeWidth="1.2" opacity="0.55"/>
                <line x1="30" y1="140" x2="390" y2="140" stroke={pal.ink2} strokeWidth="1.2" opacity="0.55"/>
                {[0.10,0.20,0.30].map(v=>{
                  const tx=30+(v/0.30)*340
                  return<g key={v}>
                    <line x1={tx} y1="140" x2={tx} y2="145" stroke={pal.ink2} strokeWidth="1.2" opacity="0.55"/>
                    {/* 12px floor for axis numbers. */}
                    <text x={tx} y="156" textAnchor="middle" fontSize="12" fontFamily="monospace"
                      fill={pal.ink2}>{v*100}%</text>
                  </g>
                })}
                <motion.path key={rho} d={fPath} fill="none" stroke={pal.blue} strokeWidth="2.5" vectorEffect="non-scaling-stroke"
                  initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}/>
                <circle cx={pA.x} cy={pA.y} r="5" fill={pal.gold} stroke={dark?"#0e1018":"#fafcff"} strokeWidth="1.5"/>
                <circle cx={pB.x} cy={pB.y} r="5" fill={pal.red} stroke={dark?"#0e1018":"#fafcff"} strokeWidth="1.5"/>
                <motion.circle key={"mv"+rho} cx={mv.x} cy={mv.y} r="6" fill={pal.teal} stroke={dark?"#0e1018":"#fafcff"} strokeWidth="2"
                  initial={{r:2,opacity:0}} animate={{r:6,opacity:1}} transition={{type:"spring",stiffness:300,damping:15}}/>
              </svg>
              {/* The two asset markers and both axis names carry meaning
                  on the one chart whose whole reading is which way the
                  curve moved relative to A and B, so none of them sits
                  under the 12px floor. */}
              <div style={{position:"absolute",left:`${(pA.x/400)*100}%`,top:`${(pA.y/160)*100}%`,
                transform:"translate(6px,-18px)",fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                fontWeight:800,color:pal.gold}}>A</div>
              <div style={{position:"absolute",left:`${(pB.x/400)*100}%`,top:`${(pB.y/160)*100}%`,
                transform:"translate(6px,-18px)",fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                fontWeight:800,color:pal.red}}>B</div>
              <div style={{position:"absolute",bottom:6,left:10,fontFamily:"'DM Mono',monospace",
                fontSize:"0.95rem",fontWeight:700,color:pal.ink2}}>risk (σ) →</div>
              <div style={{position:"absolute",top:6,left:10,fontFamily:"'DM Mono',monospace",
                fontSize:"0.95rem",fontWeight:700,color:pal.ink2}}>↑ return</div>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={"stat"+rho} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:0.2}}
                style={{display:"flex",alignItems:"center",gap:"0.6rem",padding:"0.55rem 0.8rem",borderRadius:10,
                  background:dark?`${pal.teal}12`:`${pal.teal}08`,border:`1.5px solid ${pal.teal}40`}}>
                <span style={{fontSize:"1.15rem"}}>🎯</span>
                {/* This is the live readout the rho buttons exist to
                    move, so it is not left at 0.9rem. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                  <strong style={{color:pal.teal}}>Minimum-risk mix</strong> at ρ={rho}: {Math.round(minVol.w*100)}% A / {Math.round((1-minVol.w)*100)}% B{" "}
                  → volatility {(minVol.vol*100).toFixed(1)}%, return {(minVol.ret*100).toFixed(1)}%.
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

      </div>
    </div>
    </motion.div>}


    {/* Gated on step 2, where the three rho cards and the volatility
        expression the question needs are on screen. */}
    {step>=2&&<MCQ dark={dark} topic="Where the cross-term goes"
      accent={pal.teal} flavour="work"
      bridge="Stepping ρ down from plus one to minus one bowed the frontier further left at every stop, and the minimum-risk mix slid left with it."
      coachTip="Risk does not average, because the quantity that adds is variance rather than volatility, and a variance carries a cross-term whose sign comes straight off ρ."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["σ_A = σ_B = 20%","ρ = −0.5","50 / 50 split"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          Two equally risky assets that tend to move apart. How risky is the{" "}
          <b style={{color:pal.teal}}>combination</b>?
        </div>
      </>}
      /* All three options name only the rule that produced the figure.
         The correct one also stating the moral of the slide, that the
         result is less than either asset alone, makes it identifiable
         without doing the work. */
      options={[
        "10%, because negative correlation partially cancels the two risks",
        "20%, the weighted average of the two volatilities",
        "28.3%, from √(σ_A² + σ_B²), ignoring both the weights and the correlation",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.teal} formula="0.01 + 0.01 − 0.01 = 0.01 → σ_p = 10%"
          caption={<>From σ²_p = 0.25×0.04 + 0.25×0.04 + 2×0.25×(−0.5)×0.04. The negative ρ turns the middle term into a subtraction, and it happens to subtract exactly as much as one of the other two contributes.</>}/>
        <ExNote dark={dark} accent={pal.blue} label="What you just built">
          A portfolio half as volatile as either thing inside it, assembled out of two assets you would each have called risky on their own.
        </ExNote>
      </>}
      takeaway="This is the only thing in finance that genuinely gives something for nothing: combining imperfectly correlated assets lowers risk without lowering expected return. It works for any ρ below 1, and the more negative ρ is, the more it gives."
      hint="Volatility does not add. Variance does, which is the only reason the formula squares everything before it combines anything. So square, combine with σ²_p = w²σ²_A + (1−w)²σ²_B + 2w(1−w)ρσ_Aσ_B at w = 0.5, and root at the very end. Watch what sign ρ puts on that middle term."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        Correlation ρ measures how assets move together. When ρ is below 1, combining assets
        reduces portfolio variance: the negative cross-term subtracts from total risk.
        The efficient frontier shows all optimal risk/return combinations.
      </div>
      <Badge dark={dark} label="correlation · diversification · portfolio variance · efficient frontier · Markowitz"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function QF_S8({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[S,setS]=useState(100)
  const[K,setK]=useState(100)
  const[T,setT]=useState(1)
  const[r,setR]=useState(0.05)
  const[sigma,setSigma]=useState(0.20)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Black-Scholes call price
  function normCDF(x){
    const a1=0.254829592,a2=-0.284496736,a3=1.421413741,a4=-1.453152027,a5=1.061405429,p=0.3275911
    const sign=x<0?-1:1;x=Math.abs(x)/Math.sqrt(2)
    const t=1/(1+p*x)
    const y=1-(((((a5*t+a4)*t)+a3)*t+a2)*t+a1)*t*Math.exp(-x*x)
    return 0.5*(1+sign*y)
  }
  function bsCall(S,K,T,r,sig){
    if(T<=0)return Math.max(S-K,0)
    const d1=(Math.log(S/K)+(r+sig**2/2)*T)/(sig*Math.sqrt(T))
    const d2=d1-sig*Math.sqrt(T)
    return S*normCDF(d1)-K*Math.exp(-r*T)*normCDF(d2)
  }

  const callPrice=bsCall(S,K,T,r,sigma)

  // The payoff diagram below is drawn with fixed coordinates rather than
  // sampled from a price series, so no sampled array is computed here.

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"A portfolio that cannot lose money can only earn the risk-free rate, and that one idea prices every option."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Options & Black-Scholes">
        What is a guarantee worth?<br/>
        <span style={{color:pal.blue}}>That question earned a Nobel Prize.</span>
      </SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.92,marginBottom:"0.75rem"}}>
        Imagine you could pay a small fee today for the right, not the obligation,
        to buy a stock at today's price, any time in the next year.
        If the stock rises, you exercise the right and profit.
        If it falls, you simply walk away. Your loss is only the fee.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.92,marginBottom:"1rem"}}>
        This instrument is called an <strong style={{color:pal.blue}}>option</strong>.
        For decades, nobody knew how to price it fairly.
        In 1973, Black, Scholes and Merton solved it,
        using a partial differential equation borrowed from physics.
      </div>
    </motion.div>

    {/* Step-by-step reveal */}
    {[
      {label:"What a call option is",content:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.55rem"}}>
          A call option on a €100 stock with strike K=€100, expiring in 1 year:
          you pay a premium today for the right to buy the stock at €100 in one year.
          If the stock is at €120 at expiry you exercise: buy at €100, sell at €120, pocket €20 minus the premium.
          If the stock is at €80, you walk away. Your maximum loss is the premium paid.
        </div>
        {/* Payoff diagram. */}
        <div style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${pal.bdr}`,
          background:dark?"#080c14":"#f8f9fc"}}>
          <svg viewBox="0 0 420 200" style={{width:"100%",display:"block"}}>

            {/* Grid. */}
            <line x1="60" y1="20" x2="60" y2="165"
              stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>
            <line x1="60" y1="165" x2="405" y2="165"
              stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>

            {/* Break-even zone label, LEFT side. */}
            <rect x="61" y="21" width="169" height="143"
              fill={pal.red} opacity="0.06"/>
            {/* A payoff of zero is not a loss, and the axis is labelled
                "your payoff": the loss is the premium, which is what the
                two lines underneath already say. The label is
                "worthless", so the picture and its axis agree. */}
            <text x="145" y="94" textAnchor="middle" fontSize="14" fontFamily="monospace"
              fill={pal.red} opacity="0.7" fontWeight="700">worthless</text>
            <text x="145" y="112" textAnchor="middle" fontSize="13" fontFamily="monospace"
              fill={pal.red} opacity="0.6">you lose only</text>
            <text x="145" y="128" textAnchor="middle" fontSize="13" fontFamily="monospace"
              fill={pal.red} opacity="0.6">the premium paid</text>

            {/* Profit zone label, RIGHT side. It is anchored near the top
                of the band because the rising payoff line runs through
                the middle of the band and would cross a centred label. */}
            <rect x="230" y="21" width="175" height="143"
              fill={pal.teal} opacity="0.06"/>
            <text x="317" y="32" textAnchor="middle" fontSize="14" fontFamily="monospace"
              fill={pal.teal} opacity="0.7" fontWeight="700">profit zone</text>
            <text x="317" y="49" textAnchor="middle" fontSize="13" fontFamily="monospace"
              fill={pal.teal} opacity="0.6">rises with</text>
            <text x="317" y="65" textAnchor="middle" fontSize="13" fontFamily="monospace"
              fill={pal.teal} opacity="0.6">the stock price</text>

            {/* Strike price vertical */}
            <line x1="230" y1="20" x2="230" y2="165"
              stroke={pal.blue} strokeWidth="2" strokeDasharray="6,4" opacity="0.7"/>
            <text x="230" y="178" textAnchor="middle" fontSize="14" fontFamily="monospace"
              fill={pal.blue} fontWeight="700">K = €100</text>
            <text x="230" y="192" textAnchor="middle" fontSize="12" fontFamily="monospace"
              fill={pal.blue} opacity="0.7">strike price</text>

            {/* Zero payoff line, flat, red. */}
            <line x1="61" y1="165" x2="230" y2="165"
              stroke={pal.red} strokeWidth="3" strokeLinecap="round"/>

            {/* Rising payoff line, teal. */}
            <line x1="230" y1="165" x2="400" y2="55"
              stroke={pal.teal} strokeWidth="3" strokeLinecap="round"/>

            {/* Shaded profit area */}
            <path d="M 230,165 L 400,55 L 400,165 Z"
              fill={pal.teal} opacity="0.12"/>

            {/* X axis labels */}
            <text x="62" y="179" fontSize="12" fontFamily="monospace"
              fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.4)"}>€60</text>
            <text x="385" y="179" textAnchor="end" fontSize="12" fontFamily="monospace"
              fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.4)"}>€140</text>
            <text x="220" y="14" textAnchor="end" fontSize="12" fontFamily="monospace"
              fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.4)"}>stock price at expiry →</text>

            {/* Y axis label */}
            <text x="12" y="100" textAnchor="middle" fontSize="12" fontFamily="monospace"
              fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.4)"}
              transform="rotate(-90,12,100)">your payoff</text>

          </svg>
        </div>

        {/* Two-column explanation */}
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          <div style={{flex:1,minWidth:140,padding:"0.65rem 0.85rem",borderRadius:10,
            background:dark?`${pal.red}0e`:`${pal.red}08`,border:`1.5px solid ${pal.red}35`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
              color:pal.red,marginBottom:"0.25rem"}}>Stock below €100</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.72}}>
              You do not exercise the option. Why would you buy at €100 when the market price is lower?
              You walk away. Your only loss is the premium you paid upfront, nothing more.
            </div>
          </div>
          <div style={{flex:1,minWidth:140,padding:"0.65rem 0.85rem",borderRadius:10,
            background:dark?`${pal.teal}0e`:`${pal.teal}08`,border:`1.5px solid ${pal.teal}35`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
              color:pal.teal,marginBottom:"0.25rem"}}>Stock above €100</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.72}}>
              You exercise. You buy at €100, immediately sell at the market price.
              Your profit is exactly the difference. At €130, you make €30. At €150, you make €50.
              No ceiling: the profit grows with the stock.
            </div>
          </div>
        </div>
        <div style={{padding:"0.65rem 0.9rem",borderRadius:9,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
            This asymmetry (<strong style={{color:pal.red}}>capped downside</strong>,{" "}
            <strong style={{color:pal.teal}}>unlimited upside</strong>) is the entire
            point of an option. The premium is the price of that asymmetry.
            And pricing it fairly was the unsolved problem for decades.
          </div>
        </div>
      </>},
      {label:"How Black-Scholes prices it",content:<>

        {/* The problem first */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.92,marginBottom:"0.6rem"}}>
          Before 1973, nobody knew how to price an option fairly.
          Traders used gut feeling and rough rules of thumb.
          Then Black, Scholes, and Merton asked a brilliant question:
          what if you could build a portfolio that perfectly mimics the option's payoff?
          If such a portfolio exists, the option must cost exactly what it costs to build it,
          otherwise someone would make a risk-free profit by exploiting the difference.
        </div>

        {/* The key insight */}
        <div style={{padding:"0.7rem 0.9rem",borderRadius:10,marginBottom:"0.6rem",
          background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:pal.gold,marginBottom:"0.3rem"}}>The key insight</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
            Every second, as the stock price moves, you adjust how much stock you hold,
            just enough to stay perfectly hedged against the option.
            This continuous rebalancing eliminates all risk from the position.
            A portfolio with no risk must earn exactly the risk-free rate.
            That single constraint, applied mathematically, pins down the option price uniquely.
          </div>
        </div>

        {/* What the formula outputs, not the formula itself. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.92,marginBottom:"0.6rem"}}>
          The result is a formula that takes five inputs (the current stock price,
          the strike, the time until expiry, the risk-free rate and volatility)
          and outputs the only price at which no one can make a guaranteed profit.
          Five numbers in. One fair price out.
        </div>

        {/* The five inputs, visual rather than formula-first. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",marginBottom:"0.6rem"}}>
          {[
            {sym:"S", col:pal.blue,  name:"Current stock price",
             why:"the higher the stock already is relative to the strike, the more valuable the call"},
            {sym:"K", col:pal.gold,  name:"Strike price",
             why:"the price you have the right to buy at; a lower strike means a more valuable option"},
            {sym:"T", col:pal.teal,  name:"Time to expiry",
             why:"more time = more chances for the stock to rise = more valuable option"},
            {sym:"r", col:pal.blue2,  name:"Risk-free rate",
             why:"the strike is paid in the future, so it is the discounted strike you are really handing over"},
            {sym:"σ", col:pal.red,   name:"Volatility",
             why:"the most important input: a wilder stock has more chance of a big move, so options on it are worth more"},
          ].map(({sym,col,name,why})=>(
            <div key={sym} style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
              padding:"0.55rem 0.85rem",borderRadius:9,
              background:dark?`${col}0d`:`${col}08`,border:`1px solid ${col}28`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:700,color:col,width:24,flexShrink:0,lineHeight:1.1}}>{sym}</span>
              <div>
                {/* Each of the five inputs is named once on this slide,
                    so the name does not sit at 0.95rem. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                  fontWeight:700,color:pal.ink,marginBottom:"0.15rem"}}>{name}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink2,lineHeight:1.7}}>{why}</div>
              </div>
            </div>
          ))}
        </div>

        {/* The one unsolvable problem */}
        <div style={{padding:"0.7rem 0.9rem",borderRadius:10,
          background:dark?`${pal.red}0e`:`${pal.red}08`,borderLeft:`3px solid ${pal.red}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:pal.red,marginBottom:"0.3rem"}}>The one problem</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
            Four of the five inputs are known exactly. But <strong style={{color:pal.red}}>σ, future volatility,</strong>
            cannot be observed. Nobody knows how wildly a stock will swing
            over the next year. You have to estimate it.
            This single problem gave birth to an entire industry:
            traders now work the formula backwards: they look at the market price of an option
            and ask "what volatility does the market believe?" That number is called
            <strong style={{color:pal.red}}> implied volatility</strong>, and it is
            one of the most watched numbers in all of finance.
          </div>
        </div>

      </>},
      {label:"Live calculator",content:<>

        {/* Context before controls */}
        {/* An instruction to change the inputs is one question plus a
            pill on the controls themselves, not two lines of prose. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
          lineHeight:1.55,marginBottom:"0.5rem"}}>
          Which input moves the price most?
        </div>
        <DoPill dark={dark} color={pal.blue} cue="↓" center={false}>Change an input</DoPill>

        {/* Inputs, one per row, with a plain-language label. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.8rem"}}>
          {[
            {label:"Stock price (S)",hint:"current market price of the stock",
             col:pal.blue, val:S, set:setS, opts:[80,90,100,110,120], fmt:v=>`€${v}`},
            {label:"Strike price (K)",hint:"the price you have the right to buy at",
             col:pal.gold, val:K, set:setK, opts:[80,90,100,110,120], fmt:v=>`€${v}`},
            {label:"Time to expiry (T)",hint:"how long until the option expires",
             col:pal.teal, val:T, set:setT, opts:[0.25,0.5,1,2], fmt:v=>v===0.25?"3 months":v===0.5?"6 months":v===1?"1 year":"2 years"},
            {label:"Volatility (σ)",hint:"how wildly the stock typically swings, the key driver",
             col:pal.red,  val:sigma, set:setSigma, opts:[0.10,0.20,0.30,0.50], fmt:v=>`${(v*100).toFixed(0)}%`},
            // The panel above names five inputs and says five numbers in, one
            // fair price out, so r is a live dial here rather than a constant
            // held by a setter nothing calls. Turning it is also the only way
            // to find out how little it matters next to sigma, and its legend
            // entry carries the same blue2 as the other rows rather than
            // being the one grey one.
            {label:"Risk-free rate (r)",hint:"what a government bond pays over the same period",
             col:pal.blue2, val:r, set:setR, opts:[0,0.02,0.05,0.08], fmt:v=>`${(v*100).toFixed(0)}%`},
          ].map(({label,hint,col,val,set,opts,fmt})=>(
            <div key={label} style={{borderRadius:10,overflow:"hidden",border:`1.5px solid ${col}35`}}>
              <div style={{padding:"0.45rem 0.85rem",
                background:dark?`${col}12`:`${col}08`,
                borderBottom:`1px solid ${col}25`}}>
                {/* The plain-language line under each dial is what tells
                    the reader what they are turning, so it is not the
                    smallest text in the calculator. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                  fontWeight:700,color:col}}>{label}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                  color:pal.ink2,lineHeight:1.45}}>{hint}</div>
              </div>
              <div style={{padding:"0.5rem 0.85rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
                {opts.map(o=>(
                  <motion.button key={o} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>set(o)}
                    style={{padding:"0.45rem 0.85rem",borderRadius:8,
                      cursor:"pointer",fontFamily:"'DM Mono',monospace",
                      fontSize:"0.95rem",fontWeight:val===o?700:400,
                      background:val===o?col:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:val===o?"#fff":pal.ink,
                      border:`1.5px solid ${val===o?col:pal.bdr}`}}>
                    {fmt(o)}
                  </motion.button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Result */}
        <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}55`,
          marginBottom:"0.6rem"}}>
          <div style={{padding:"0.55rem 1rem",
            background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
            borderBottom:`1.5px solid ${pal.blue}28`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,color:pal.blue}}>
            Black-Scholes fair price, call option
          </div>
          <div style={{padding:"0.9rem 1.1rem",
            background:dark?"#0e1018":"#fff",
            display:"flex",justifyContent:"space-between",alignItems:"center",gap:"1rem",flexWrap:"wrap"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
              The right to buy at <strong style={{color:pal.gold}}>€{K}</strong> a stock
              trading at <strong style={{color:pal.blue}}>€{S}</strong>,
              expiring in{" "}
              <strong style={{color:pal.teal}}>{T===0.25?"3 months":T===0.5?"6 months":T===1?"1 year":"2 years"}</strong>,
              with <strong style={{color:pal.red}}>{(sigma*100).toFixed(0)}% volatility</strong>{" "}
              while cash earns <strong style={{color:pal.blue2}}>{(r*100).toFixed(0)}%</strong>:
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.5rem",fontWeight:800,
              color:pal.blue,flexShrink:0}}>
              €{callPrice.toFixed(2)}
            </div>
          </div>
          {/* The formula lives here, under the price it produces,
              recomputing as the dials move: d1 and d2 shift, the two N()
              weights shift with them, and the euro figure above is
              visibly their difference. The slide deliberately withholds
              the formula earlier, and printing it once, dead, in the
              recap strip after the challenge makes the payoff arrive as
              reading material. Each symbol wears the colour its own dial
              wears. Same formula as the recap and the same numbers bsCall
              already computes. */}
          <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(0,0,0,0.2)":"#f7f9fd",
            borderTop:`1.5px solid ${pal.blue}28`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",fontWeight:800,
              color:pal.ink,lineHeight:1.4,marginBottom:"0.45rem"}}>
              C = <span style={{color:pal.blue}}>S</span>·N(d₁) −{" "}
              <span style={{color:pal.gold}}>K</span>·e<sup>−<span style={{color:pal.blue2}}>r</span><span style={{color:pal.teal}}>T</span></sup>·N(d₂)
            </div>
            {(()=>{
              const d1=(Math.log(S/K)+(r+sigma**2/2)*T)/(sigma*Math.sqrt(T))
              const d2=d1-sigma*Math.sqrt(T)
              return <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:pal.ink2,lineHeight:1.75}}>
                d₁ = <strong style={{color:pal.blue}}>{d1.toFixed(3)}</strong>, so N(d₁) ={" "}
                <strong style={{color:pal.blue}}>{normCDF(d1).toFixed(3)}</strong>{" · "}
                d₂ = <strong style={{color:pal.gold}}>{d2.toFixed(3)}</strong>, so N(d₂) ={" "}
                <strong style={{color:pal.gold}}>{normCDF(d2).toFixed(3)}</strong>
              </div>
            })()}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
              lineHeight:1.7,marginTop:"0.4rem"}}>
              Two weighted amounts, subtracted: the stock you might end up holding, minus the
              discounted strike you might end up paying. The N() weights are how likely each of
              those is, and moving any dial moves them.
            </div>
          </div>
        </div>

        {/* Three experiments to try */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.4rem"}}>
          Try these experiments:
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {icon:"📈", col:pal.red,
             action:"Raise σ from 10% to 50%",
             result:"Watch the price nearly triple. More volatility = more chance of a big move = option worth more."},
            {icon:"⏳", col:pal.teal,
             action:"Change T from 3 months to 2 years",
             result:"Price rises significantly. More time = more opportunities for the stock to move in your favour."},
            {icon:"📉", col:pal.gold,
             action:"Set S = €80 with K = €100",
             result:"Price drops near zero. With the stock far below strike, the option is almost worthless."},
            {icon:"🏦", col:pal.blue2,
             action:"Now sweep r from 0% to 8%, everything else untouched",
             result:"The price climbs, but only by about half again, where the same sweep of σ or of T more than tripled it. Of the five inputs r is the feeblest, which is why professional arguments about an option's price are always arguments about volatility."},
          ].map(({icon,col,action,result})=>(
            <div key={action} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
              padding:"0.6rem 0.85rem",borderRadius:10,
              background:dark?`${col}0c`:`${col}08`,border:`1.5px solid ${col}30`}}>
              <span style={{fontSize:"1.2rem",flexShrink:0}}>{icon}</span>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:700,color:col,marginBottom:"0.18rem"}}>{action}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.7}}>{result}</div>
              </div>
            </div>
          ))}
        </div>

      </>},
    ].map(({label,content},i)=>{
      const done=step>i, isNext=step===i
      return<div key={i} style={{marginBottom:"0.5rem"}}>
        {done&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
          style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.blue}40`}}>
          <div style={{padding:"0.5rem 0.9rem",
            background:dark?`${pal.blue}10`:`${pal.blue}07`,
            borderBottom:`1px solid ${pal.blue}25`,
            display:"flex",gap:"0.6rem",alignItems:"center"}}>
            <div style={{width:20,height:20,borderRadius:"50%",background:pal.blue,
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,color:"#fff"}}>{i+1}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.blue}}>{label}</div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>{content}</div>
        </motion.div>}
        {isNext&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}>
          <motion.button whileHover={{scale:1.02,x:3}} whileTap={{scale:0.97}}
            onClick={()=>setStep(s=>s+1)}
            style={{width:"100%",padding:"0.8rem 1rem",borderRadius:12,cursor:"pointer",
              textAlign:"left",background:dark?`${pal.blue}0e`:`${pal.blue}07`,
              border:`2px dashed ${pal.blue}45`,
              display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <div style={{width:20,height:20,borderRadius:"50%",
                background:dark?`${pal.blue}25`:`${pal.blue}15`,
                border:`1.5px solid ${pal.blue}50`,
                display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,color:pal.blue}}>{i+1}</span>
              </div>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.blue}}>{label}</span>
            </div>
            {/* "tap" names the gesture, not the outcome. */}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>open →</span>
          </motion.button>
        </motion.div>}
      </div>
    })}

    {/* This is the conceptual heart of the whole options slide, so the
        prompt names the asymmetry it turns on rather than asking a bare
        "why". */}
    {step>=3&&<MCQ dark={dark} topic="Why volatility has a price"
      accent={pal.blue} flavour="trap"
      bridge="The experiments panel showed σ going from 10% to 50% nearly tripling the price, and left the interesting half unsaid: why a wilder stock makes the contract worth more."
      coachTip="Black-Scholes prices by no-arbitrage rather than by expectation, so the stock's own expected return never enters the formula."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.blue,lineHeight:1.25,marginBottom:"0.4rem"}}>σ ↑ &nbsp;⟹&nbsp; call price ↑</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          A wilder stock makes the option <b style={{color:pal.blue}}>more</b> expensive, not
          riskier to own. Why?
        </div>
      </>}
      /* The correct option is the same shape as the other two. Running to
         two clauses and carrying the whole argument, including the words
         "capped at zero" the payoff diagram has just made the reader's
         own, gives it away; the three-step argument is the ExSteps below. */
      options={[
        "Higher σ widens the range of endings, and only the upside half of that range pays.",
        "Higher σ increases the expected return of the stock, which directly raises the option value.",
        "Higher σ reduces the discount factor, making the strike price cheaper in present value.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.blue} steps={[
          <>The payoff is <strong>bent</strong>: flat at zero below the strike, rising in a straight line above it.</>,
          <>Widen the spread of outcomes and the upside reaches further into territory that pays more and more.</>,
          <>The same widening on the downside reaches into territory that pays exactly the same nothing it already paid, so extra spread buys upside and costs no extra downside. The option is worth more.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="Why the expected-return answer fails for a subtle reason">
          It names a real effect on the STOCK, but Black-Scholes prices by no-arbitrage rather than by expected return, so the stock's drift never enters the formula at all.
        </ExNote>
      </>}
      takeaway="Volatility only has a price because the payoff is asymmetric. Give a holder something with a floor under it and uncertainty stops being a cost and becomes an asset, which is the idea behind every option, insurance contract and limited-liability company."
      hint="Picture the payoff line, not the formula: flat at zero below the strike, rising steadily above it. Now widen the range of possible endings and ask what the extra width is worth on each side of that bend. The two sides do not give the same answer."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        C = S·N(d₁) − K·e^(−rT)·N(d₂). Options are priced by no-arbitrage, not expectation.
        Higher σ raises option value because of asymmetric payoffs: upside unlimited, downside capped.
      </div>
      <Badge dark={dark} label="options · Black-Scholes · call price · implied volatility · no-arbitrage"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

//  S9: Mathematical Scams 
function QF_S9({next,dark}){
  const pal=P(dark)
  const[revealed,setRevealed]=useState({})
  const[ponziY,setPonziY]=useState(1)
  const[ans,setAns]=useState(null)
  const ok=ans
  // The Ponzi commitment: the guess is taken before the dial appears.
  const[ponziGuess,setPonziGuess]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function ponzi(y){let inv=100;for(let i=1;i<y;i++)inv+=Math.ceil(inv*0.20);return inv}
  // The yardstick the count is measured against, so the number on screen
  // means something without the reader having to hold a population figure in
  // their head. Figures are order-of-magnitude and labelled as such.
  const YARDSTICKS=[
    {n:1500,        label:"a village"},
    {n:60000,       label:"a small town"},
    {n:2800000,     label:"the city of Rome"},
    {n:59000000,    label:"the population of Italy"},
    {n:450000000,   label:"the European Union"},
    {n:6000000000,  label:"every adult alive on Earth"},
  ]
  function yardstick(n){
    const hit=YARDSTICKS.filter(y=>n>=y.n).pop()
    return hit?`already more people than ${hit.label}`:`still smaller than ${YARDSTICKS[0].label}`
  }
  // A count in the billions printed to the last digit is false precision
  // about a model, and unreadable at phone width. Exact while a crowd is
  // still countable, rounded once it stops being one.
  function crowd(n){
    if(n>=1e9)return`${(n/1e9).toFixed(1)} billion`
    if(n>=1e6)return`${(n/1e6).toFixed(1)} million`
    return n.toLocaleString("it-IT")
  }

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Everything you just learned doubles as a lie detector: three scams, one calculation each."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow="Mathematical Scams">
        Every financial fraud in history<br/>
        <span style={{color:pal.red}}>can be exposed by a single calculation.</span>
      </SlideEyebrow>
      {/* The story leads, the tell, the one thing worth remembering, is
          set apart at heading size in the red this slide uses for fraud,
          and the filter claim keeps its own line, rather than the tell
          sitting buried in the middle of five flat lines. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        lineHeight:1.8,marginBottom:"0.55rem"}}>
        Bernie Madoff stole $65 billion over 17 years. He was not caught by regulators. He was
        caught because a quant ran his numbers through a simple model and noticed something
        impossible.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink,
        lineHeight:1.45,marginBottom:"0.55rem",padding:"0.7rem 0.95rem",borderRadius:10,
        background:dark?`${pal.red}12`:`${pal.red}08`,borderLeft:`4px solid ${pal.red}`}}>
        Returns too consistent, too smooth, never a bad month. Real markets are volatile.{" "}
        <span style={{color:pal.red}}>Madoff's were not. That was the tell.</span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"1.1rem"}}>
        Everything in this module doubles as a <strong style={{color:pal.blue}}>filter</strong>.
        Every fraudulent financial product fails at least one of these three tests, and you can
        now run all three yourself.
      </div>
    </motion.div>

    {/* CARD 1: Ponzi. */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.65rem",
      border:`2px solid ${revealed.ponzi?pal.red+"70":pal.red+"30"}`,transition:"border 0.4s"}}>
      <div style={{padding:"0.9rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a0604,#2a0a08)":"linear-gradient(135deg,#fff4f2,#ffe0da)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
          color:pal.red,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.4rem"}}>
          Scam 1
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,marginBottom:"0.6rem"}}>The Ponzi Scheme</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          The pitch: "Guaranteed 20% per year." And it works, at first.
          The returns are real. But they do not come from investments.
          They come from the money of new investors, used to pay old ones.
          As long as new money keeps flowing in, the scheme holds together.
          The moment it slows, it collapses. Not might collapse: <em>must</em> collapse.
          The mathematics makes it inevitable.
        </div>
      </div>

      {/* Built around what the reader can actually be wrong about. The
          dial reaches a century, each count is measured against a
          population the reader knows, and nothing is revealed until a
          commitment is taken: the guess comes first, the instrument
          second. The naive answer, about 20 years, is the claim worth
          overturning.

          100 investors growing at 20% a year are 360 by year 8 and 3,200
          by year 20, so a dial stopping at 8 cannot support a verdict
          calling 360 people impossible to sustain, nor a reveal claiming
          more investors than there are people on Earth. The population
          bound is not reached until roughly year 100. */}
      <div style={{padding:"0.85rem 1.1rem",
        background:dark?"rgba(192,64,48,0.06)":"rgba(192,64,48,0.04)",
        borderTop:`1px solid rgba(192,64,48,0.18)`,
        borderBottom:revealed.ponzi?`1px solid rgba(192,64,48,0.18)`:"none"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"0.65rem"}}>
          Start with 100 investors. To keep paying 20%, the scheme must recruit
          20% more people every year, for ever.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginBottom:"0.6rem"}}>
          Commit before you look: how long until it needs{" "}
          <span style={{color:pal.red}}>more investors than there are adults on Earth</span>?
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
          gap:"0.4rem",marginBottom:"0.7rem"}}>
          {[
            {id:"20",  label:"About 20 years"},
            {id:"50",  label:"About 50 years"},
            {id:"100", label:"About 100 years"},
          ].map(({id,label})=>{
            const picked=ponziGuess===id
            const right=id==="100"
            const col=!ponziGuess?pal.red:right?pal.teal:picked?pal.red:pal.ink2
            return(
              <motion.button key={id} whileHover={ponziGuess?{}:{scale:1.03,y:-2}} whileTap={{scale:0.96}}
                onClick={()=>{if(!ponziGuess){setPonziGuess(id);setPonziY(20)}}}
                style={{padding:"0.65rem 0.8rem",borderRadius:11,cursor:ponziGuess?"default":"pointer",
                  border:`2px solid ${ponziGuess&&(right||picked)?col:col+"45"}`,
                  background:ponziGuess&&right?(dark?`${pal.teal}1c`:`${pal.teal}10`)
                    :(dark?"rgba(255,255,255,0.04)":"rgba(255,255,255,0.7)"),
                  opacity:ponziGuess&&!right&&!picked?0.5:1,
                  fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:col}}>
                {ponziGuess&&right?"✓ ":ponziGuess&&picked?"✗ ":""}{label}
              </motion.button>
            )
          })}
        </div>

        {ponziGuess&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.6rem"}}>
            {ponziGuess==="100"
              ?<>Right, and the route there is the interesting part. Twenty per cent doubles the
                crowd every <strong style={{color:pal.red}}>72 ÷ 20 ≈ 3.6 years</strong>, and
                going from 100 people to six billion takes 26 doublings, so roughly 94 years.
                Walk the dial and watch where the time actually goes.</>
              :<>No, and the direction of the error is the point: exponential growth is slow to
                start, so it looks survivable for a lifetime. Twenty per cent doubles the crowd
                every <strong style={{color:pal.red}}>72 ÷ 20 ≈ 3.6 years</strong>, and going from
                100 people to six billion takes 26 doublings, so roughly 94 years. Walk the dial
                and watch where the time actually goes.</>}
          </div>
          <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
            {[1,10,20,40,60,80,100].map(y=>(
              <motion.button key={y} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setPonziY(y)}
                style={{padding:"0.4rem 0.7rem",borderRadius:8,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:ponziY===y?700:400,
                  background:ponziY===y?pal.red:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                  color:ponziY===y?"#fff":pal.ink,
                  border:`1.5px solid ${ponziY===y?pal.red:pal.bdr}`}}>
                Year {y}
              </motion.button>
            ))}
          </div>
          <div style={{borderRadius:10,overflow:"hidden",border:`1.5px solid ${pal.red}40`}}>
            <div style={{padding:"0.65rem 0.9rem",
              background:dark?"rgba(192,64,48,0.14)":"rgba(192,64,48,0.09)",
              borderBottom:`1px solid ${pal.red}28`}}>
              <AnimatePresence mode="wait">
                <motion.div key={ponziY} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={{opacity:0}}
                  transition={{duration:0.22}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,color:pal.red}}>
                  Year {ponziY}: {crowd(ponzi(ponziY))} investors
                </motion.div>
              </AnimatePresence>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2,
                fontStyle:"italic",marginTop:"0.15rem"}}>
                {yardstick(ponzi(ponziY))}
              </div>
            </div>
            <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
                {ponziY<=10
                  ?"A decade in and nothing looks wrong at all. Fewer than a hundred new names a year is an ordinary sales job, which is exactly why these schemes run so long before anybody asks a question."
                  :ponziY<=20
                  ?"Still an ordinary business from the outside. But the yearly recruitment target has climbed past five hundred people, and every one of them joins the list that has to be paid next year."
                  :ponziY<=40
                  ?"It now needs a small town, and twenty thousand fresh names every year. No salesforce on Earth has ever grown at twenty per cent for four decades."
                  :ponziY<=60
                  ?"Past any real market. The scheme would have to recruit a city the size of Rome, and then do it again half as big the following year."
                  :ponziY<=80
                  ?"Larger than any country in Europe, and every single one of these people was promised 20% a year."
                  :"The scheme has run out of planet. Nothing in the mathematics stops the curve here; the world simply ends first."}
              </div>
            </div>
          </div>
        </motion.div>}
      </div>

      {!revealed.ponzi&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,ponzi:true}))}
        style={{width:"100%",padding:"0.85rem",border:"none",cursor:"pointer",
          background:dark?"rgba(192,64,48,0.10)":"rgba(192,64,48,0.06)",
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.red}}>
        Why does this always end the same way? ↓
      </motion.button>}

      {revealed.ponzi&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
        style={{padding:"0.85rem 1.1rem",background:dark?"#0e0604":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* Ninety-four years is longer than a career, so running out of
            people does not explain why every one of these has collapsed
            inside a decade or two. The binding constraint is the money,
            and naming it correctly is what makes the collapse inevitable
            rather than merely eventual. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Running out of people takes about 94 years, which is no use to anybody: no scheme has
          ever lasted a tenth of that. The real ceiling is the money, and it arrives far sooner.
          The scheme needs its inflow to grow 20% every year, while the economy those investors
          earn from grows at two or three. That gap doubles every four years, so the money to be
          found always outruns the money that exists, and the only question is which year the
          shortfall happens to land in.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Nothing has to go wrong for that to happen. A quiet quarter is enough. The moment the
          new money is smaller than the promises due, the scheme freezes, and everyone who joined
          late loses everything.
        </div>
        <div style={{padding:"0.65rem 0.9rem",borderRadius:10,
          background:dark?`${pal.red}0d`:`${pal.red}08`,borderLeft:`3px solid ${pal.red}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
            <strong style={{color:pal.red}}>How to spot it:</strong>{" "}
            Madoff's tell was not the high returns: it was the smoothness.
            He reported steady gains every single month, regardless of market conditions.
            Real investments are volatile. Unnaturally smooth returns mean
            someone is fabricating the numbers.
          </div>
        </div>
      </motion.div>}
    </motion.div>

    {/* CARD 2: Lottery. */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.65rem",
      border:`2px solid ${revealed.lottery?pal.gold+"70":pal.gold+"30"}`,transition:"border 0.4s"}}>
      <div style={{padding:"0.9rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a1202,#2a1e06)":"linear-gradient(135deg,#fffbf0,#fff3c0)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
          color:pal.gold,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.4rem"}}>
          Scam 2
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,marginBottom:"0.6rem"}}>The Lottery</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          A lottery ticket costs €2. The jackpot is €10,000,000.
          Odds: 1 in 15,000,000. The calculation takes five seconds:
        </div>
        <div style={{margin:"0.65rem 0",padding:"0.7rem 0.9rem",borderRadius:10,
          background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.15rem",fontWeight:700,color:pal.ink}}>
          (1/15,000,000) × €10,000,000 − €2 ={" "}
          <span style={{color:pal.red}}>−€1.33</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Every ticket loses €1.33 on average. Not sometimes. Always.
          The lottery is not a game of chance: it is a tax on innumeracy.
        </div>
      </div>

      {!revealed.lottery&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,lottery:true}))}
        style={{width:"100%",padding:"0.85rem",border:"none",cursor:"pointer",
          background:dark?`${pal.gold}10`:`${pal.gold}08`,
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.gold}}>
        Is there ever a rational reason to play? ↓
      </motion.button>}

      {revealed.lottery&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
        style={{padding:"0.85rem 1.1rem",background:dark?"#100e04":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Mathematically, once the jackpot exceeds €30 million (ticket price × odds),
          the expected value turns positive. This has happened in large rollovers.
          But three things destroy the argument in practice:
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {n:"1",t:"Taxes take 30–50% of any prize before you see it."},
            {n:"2",t:"Multiple winners split the jackpot, reducing each share unpredictably."},
            {n:"3",t:"Even with positive EV, you would need to buy millions of tickets to realise it. The variance is so enormous that a single ticket is still a near-certain loss."},
          ].map(({n,t})=>(
            <div key={n} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
              padding:"0.55rem 0.8rem",borderRadius:9,
              background:dark?`${pal.gold}0c`:`${pal.gold}08`,
              border:`1px solid ${pal.gold}28`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                fontWeight:700,color:pal.gold,flexShrink:0}}>{n}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.75}}>{t}</span>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82,
          padding:"0.65rem 0.85rem",borderRadius:9,
          background:dark?`${pal.gold}0d`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          {/* The figures are the ones this card has just worked out: a 2
              euro ticket returning 0.67 on average keeps 67 cents of
              every euro, and a European single-zero wheel takes 1/37, or
              2.7 cents. The comparison is stronger with the honest
              figures than with flattering ones. */}
          The ticket above keeps <strong style={{color:pal.gold}}>67 cents of every euro</strong>{" "}
          you hand over, and a generous national lottery still keeps around 50.
          No casino game comes close: a European roulette wheel takes 2.7 cents per euro,
          and blackjack played well takes under 1.
          If you enjoy a ticket occasionally, treat it as entertainment.
          Never treat it as investing.
        </div>
      </motion.div>}
    </motion.div>

    {/* CARD 3: the fee trap. */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${revealed.payday?pal.red+"70":pal.red+"30"}`,transition:"border 0.4s"}}>
      <div style={{padding:"0.9rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a0604,#2a0a08)":"linear-gradient(135deg,#fff4f2,#ffe0da)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
          color:pal.red,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.4rem"}}>
          Scam 3
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,marginBottom:"0.6rem"}}>The Fund Fee That Eats Half Your Wealth</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          You invest €10,000 in a fund that tracks the market at 7% per year.
          The fund charges a 2% annual management fee, deducted silently from your returns.
          Two percent. It sounds like nothing.
          You walk away thinking you are earning 7%, paying a small fee, and doing fine.
        </div>
        <div style={{margin:"0.65rem 0",display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {label:"Without fee",rate:"7% / year",time:"after 30 years",result:"€76,123",col:pal.teal},
            {label:"With 2% fee",rate:"5% / year",time:"after 30 years",result:"€43,219",col:pal.red},
          ].map(({label,rate,time,result,col})=>(
            <div key={label} style={{flex:1,minWidth:140,borderRadius:10,overflow:"hidden",
              border:`2px solid ${col}45`}}>
              <div style={{padding:"0.5rem 0.85rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
                fontSize:"0.95rem",fontWeight:700,color:col}}>{label}</div>
              <div style={{padding:"0.65rem 0.85rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.15rem"}}>
                {/* The effective rate is the whole mechanism of this
                    card, 7% becoming 5%, so it is not left at 0.88rem. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:col}}>{rate}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2}}>{time}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                  fontWeight:700,color:col,marginTop:"0.1rem"}}>{result}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          That 2% fee did not cost you 2%. It cost you{" "}
          <strong style={{color:pal.red}}>€32,904, or 43% of your final wealth</strong>.
          Nearly half of everything you would have had, gone.
          Silently. Legally. Every single year.
        </div>
      </div>

      {!revealed.payday&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,payday:true}))}
        style={{width:"100%",padding:"0.85rem",border:"none",cursor:"pointer",
          background:dark?"rgba(192,64,48,0.10)":"rgba(192,64,48,0.06)",
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:pal.red}}>
        Why does a small percentage destroy so much? ↓
      </motion.button>}

      {revealed.payday&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
        style={{padding:"0.85rem 1.1rem",background:dark?"#0e0604":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          Because the fee compounds. Every year it is deducted not from your original €10,000
          but from your growing balance, which means it takes more euros each year than the last.
          Over 30 years, the compounding of the fee works against you with exactly the same
          force that compounding of returns works for you.
        </div>
        <div style={{padding:"0.65rem 0.9rem",borderRadius:10,
          background:dark?`${pal.red}0d`:`${pal.red}08`,borderLeft:`3px solid ${pal.red}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
            <strong style={{color:pal.red}}>The rule of thumb:</strong>{" "}
            subtract your fund's annual fee from the expected return.
            A market index returning 7% with a 2% fee is a 5% fund.
            A low-cost index fund charging 0.1% gives you 6.9%.
            Over 30 years, that 1.9% difference is the difference between
            €43,000 and €74,000. The mathematics is not subtle.
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.82}}>
          This is the most widespread financial scam of all, not illegal and fully disclosed,
          accepted by millions, because the fee sounds small and the cost
          only becomes visible three decades later.
        </div>
      </motion.div>}
    </motion.div>


    {/* The closing question of the whole module, and the one with the
        most real-world use, so the trap the lender is relying on is named
        explicitly in the explanation. */}
    <MCQ dark={dark} topic="Monthly rate to true annual cost"
      accent={pal.red} flavour="last"
      bridge="Each fraud on this slide fell to a calculation you already had. Here is one that breaks no law at all: the rate is printed on the contract, in the unit that flatters it."
      coachTip="Multiplying 5% by twelve assumes the balance is the same at the start of every month."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.red,lineHeight:1.2,marginBottom:"0.4rem"}}>"Only 5% a month"</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          What is this loan <b style={{color:pal.red}}>actually</b> costing you per year?
        </div>
      </>}
      options={[
        "About 79.6%, compounding the monthly rate over twelve months",
        "60%, from the simple 5% × 12 months",
        "About 340%, over-applying the monthly compounding",
      ]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.red} steps={[
        <>APR = (1 + monthly rate)¹² − 1 = 1.05¹² − 1 ≈ <strong>79.6%</strong>.</>,
        <>The <strong>60%</strong> answer is the one the lender is counting on: multiplying the monthly rate by twelve ignores that each month's interest joins the balance and starts earning too.</>,
        <>That understatement of nearly twenty points is not an accounting subtlety, it is the pitch. And 79.6% is still predatory.</>,
      ]}/>}
      takeaway="A rate quoted per month, per week or per day is never annualised by multiplying. Raise one plus the rate to the number of periods and subtract one, and do it before signing anything."
      hint="Ask what happens to the balance at the very end of each month, before the next month's interest is worked out. Whatever that answer is, it decides which operation the twelve belongs to."
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        Ponzis collapse because exponential investor demand outpaces any real economy.
        Lotteries lose because expected value is always negative.
        Hidden rates are exposed by one formula: APR = (1+r)^n − 1.
        Arithmetic is still the cheapest protection anybody has against being robbed politely.
      </div>
      <Badge dark={dark} label="Ponzi · expected value · APR · compound interest · financial fraud"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Go to practice →"/>
    </motion.div>}
  </>
}






//  Module Wrapper 
export default function FinancialMathModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by something that already knows which slide dismantles the
  // belief it came from. Opening a landing page offering the same two choices
  // again would mean being sent somewhere and then asked where to go, so a
  // sent visit skips it.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index reached in this Learn session, and the
  // render below keeps each visited slide mounted forever afterwards, merely
  // hidden with CSS `display` when it is not the current one. Swapping in a
  // different slide component on every navigation unmounts the old subtree
  // and destroys every local useState, so Previous brings a slide back with
  // every answered question and every playground drag reset. Kept mounted,
  // its internal state simply sits there untouched. A slide never reached
  // stays unmounted, so nothing narrates or plays a sound ahead of the
  // reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` has to be extended here and not only in goNext. Previous, and
  // resuming a saved session at an index nobody walked to in THIS session,
  // both move `slide` to an index the render guard below would otherwise
  // treat as unvisited, and the page comes back empty with only the header on
  // it. Tracking the current slide covers every route in, including ones
  // added later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const SLIDES=[QF_Intro,QF_S1,QF_S2,QF_S3,QF_S4,QF_S5,QF_S6,QF_S7,QF_S8,QF_S9]

  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, SLIDES.length) }, [slide, view])

  useEffect(()=>{piSilence();stopSpeaking()},[])

  // The two deferred scroll-to-top calls below are routed through useTimers:
  // with no handle kept, navigating away from the module inside the 80ms
  // window leaves them reaching for `document.body` on a torn-down page.
  const later=useTimers()

  function goNext(){
    if(slide===SLIDES.length-1){onGoToPractice?.();onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,SLIDES.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    later(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
    },80)
  }

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
        marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:500}}>
          <span style={{color:pal.blue}}>A</span><span style={{color:pal.ink}}>=</span>
          <span style={{color:pal.gold}}>P</span><span style={{color:pal.ink}}>(1+</span>
          <span style={{color:pal.teal}}>r/n</span><span style={{color:pal.ink}}>)</span>
          <span style={{color:pal.ink}}>ⁿᵗ</span>
        </div>
        <svg width="140" height="80" viewBox="0 0 140 80" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 6 70 Q 60 68 90 42 T 134 8" fill="none" stroke={pal.gold} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:700,
        color:pal.ink,marginBottom:"0.6rem",lineHeight:1.2}}>
        The mathematics of money.
      </h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.9,marginBottom:"1.6rem",maxWidth:560}}>
        Time value, compound growth, mortgages, portfolio theory, options pricing, and the mathematics
        of financial fraud. Six things that look unrelated and turn out to be one thing. Built from
        first principles, so you need nothing before you start.
      </p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🏦",label:"Compound interest"},
          {icon:"🏠",label:"Mortgages"},
          {icon:"📊",label:"Stock returns"},
          {icon:"💳",label:"Loan amortization"},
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
      <ChapterVoice n={16} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Money has a clock attached to it. Every formula here is one statement in different clothes: <b style={{color:pal.ink}}>a euro now is not a euro later</b>, and knowing the size of that gap is what pricing anything means.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[
          {key:"learn",icon:"📐",label:"Learn",accent:pal.blue,
           desc:"Nine slides, from what a euro is worth tomorrow all the way to Black-Scholes."},
          {key:"practice",icon:"⚡",label:"Practice",accent:pal.gold,
           desc:"Sixteen questions, three lives, and a percentage that remembers your best run."},
        ].map(({key,icon,label,desc,accent})=>(
          <motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}}
            onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()}
            style={{background:pal.card,border:`2px solid ${pal.bdr}`,
              borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
            <div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )

  

  const isIntro=slide===0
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
  return(
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"1rem",marginBottom:"1rem"}}>
        <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.gold}35`}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.gold}14`,border:`1.5px solid ${pal.gold}50`,borderRadius:10,
            padding:"0.5rem 1.05rem",color:pal.gold,fontSize:"0.8rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",
            cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.gold}18`}}>
          <span aria-hidden="true">←</span> Previous
        </motion.button>
        {!isIntro&&<>
          <div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:pal.ink2,flexShrink:0,letterSpacing:"0.1em"}}>
            {slide} / {SLIDES.length-1}
          </div>
        </>}
      </div>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, with display:none when it is not the current one,
          instead of being swapped for a fresh instance on every
          navigation, so Previous returns to exactly how that slide was
          left. Framer Motion still plays each slide's enter animation,
          but only the one time it first mounts: flipping `display` on an
          already-mounted node never re-triggers initial to animate, so
          revisiting a slide shows it instantly, mid-progress, with no
          replayed intro or narration. */}
      <div style={{position:"relative"}}>
        {SLIDES.map((S,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,y:24,scale:0.98}}
                animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}>
                <SlideScope id={"m16s"+i}><S next={goNext} dark={darkMode}/></SlideScope>
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
