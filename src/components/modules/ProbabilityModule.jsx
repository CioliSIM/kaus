import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide, FixedLayer } from "../CoachCompanion"
import AskBlock from "../AskBlock"


// Two palette tokens exist so that an accent is a function of `dark` rather
// than designed for one theme only.
//   rust/rustT  the module's fourth accent: the Bayes card on S2, all of S3
//               and S4, the negative-EV bets on S5, every miss on S6 and
//               all three games on S8. The dark values give 4.1:1 for fills
//               and 5.4:1 for type, holding the hue near 7 degrees so that
//               it stays red against warm's 21-degree orange instead of
//               collapsing into it.
//   violT       the text-weight sibling of `viol`. `viol` itself cannot move:
//               `Next` and `LevelBadge` put white ON it, and lightening it
//               drops that pairing from 7.9:1 to 3.7:1. Violet type on the
//               dark background is 2.3:1, so anything that colours type or a
//               small label violet uses this token instead. Same hue (260
//               deg), identical to `viol` in light mode.
const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626",viol:"#6030c0", violT:dark?"#9a6ae8":"#6030c0",rust:dark?"#d24a38":"#c04030", rustT:dark?"#e8604f":"#c04030",gold:"#c89020"})
// Multi-digit unicode superscript exponents (e.g. "365³⁰") render with digits
// at inconsistent heights in most fonts, because the single-digit superscript
// codepoints come from different Unicode blocks. Any run of 2+ superscript
// digit characters is split out into a real <sup> with normal digits, which
// every font aligns correctly. A single superscript digit is left untouched,
// since it renders fine.
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}
// One AudioContext, created on first use and reused. Browsers cap the number
// of live contexts per page (Chrome stops at six), and past the cap the
// constructor throws into the catch below, so every later sound in the module
// goes silent with nothing in the console to say why. The context is built
// lazily rather than at import time, because one built before any user
// gesture starts suspended, which is what the resume on the way out handles.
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

// Deferred UI steps. A bare setTimeout that schedules a setState keeps no
// handle, so a component unmounted inside the delay (the whole module
// unmounts on navigation) goes on firing into a dead tree and holds its
// closure alive. `later` is the same call with the handle kept and cleared on
// unmount.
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
function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(96,48,192,0.15)":"rgba(96,48,192,0.08)",border:`1.5px solid ${pal.viol}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.viol,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.viol}44`}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.viol,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.viol}44`}}>{label||"Got it →"}</motion.button>}
// Anti-repeat picker for Coach Pi's reaction lines. Each call site passes a
// ref of its own (useRef(-1)), so the exact same line never lands twice in a
// row there.
function randomVariant(arr,ref){
  if(!arr||arr.length===0)return ""
  if(arr.length===1)return arr[0]
  let idx=Math.floor(Math.random()*arr.length)
  if(idx===ref.current)idx=(idx+1)%arr.length
  ref.current=idx
  return arr[idx]
}
// These pools fire from many different probability questions, so they stay
// concept-agnostic. They react to how the right answer is usually reached
// here, by running the numbers rather than trusting a gut feeling, instead of
// offering generic praise.
const CORRECT_LINES=[
  "Yes, and I would bet that is not what your gut said thirty seconds ago.",
  "That one. Counted instead of guessed, which is the entire trick in this chapter.",
  "Right. Probability is where instinct usually goes to be wrong, and it was not this time.",
  "Got it. The count says so, and the count does not care how it feels.",
  "Yes. Once it is counted properly it could not have been anything else.",
  "There. It only looks obvious now, which is the annoying thing about all of this.",
]
const MCQ_WRONG_LINES=[
  "No. In probability the answer that feels right is the first suspect.",
  "Close, and that is the trap. Go count it rather than feel it.",
  "Not it. Look at what is actually being counted, not at what sounds fair.",
  "No. Run the logic once more, slower than feels necessary.",
  "Off, and famously off. This wrong answer has fooled better people than either of us.",
  "Not that one. Check whether an outcome got counted twice, or missed entirely.",
]
// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on an idea, so consecutive questions do not look
// identical. `bridge` gives Pi a line written for THAT question, carrying
// over from what the slide has just taught. There is no pool of generic
// teases: a challenge either has something worth saying or Pi stays quiet.
// `trap` is used heavily in this module, because probability is the one topic
// where the intuitive answer is a genuine competitor.
const CHALLENGE_FLAVOURS={
  work:    {icon:"🛠",  label:"Put it to work",          rule:"solid" },
  quick:   {icon:"⚡",  label:"Quick one",               rule:"dotted"},
  trap:    {icon:"🪤",  label:"Mind the trap",           rule:"dashed"},
  predict: {icon:"🔮",  label:"Call it before you look", rule:"solid" },
  listen:  {icon:"👂",  label:"Were you listening?",     rule:"dotted"},
  prove:   {icon:"🧾",  label:"Prove it",                rule:"double"},
  last:    {icon:"🏁",  label:"Last one on this",        rule:"solid" },
}
// Per-slide narration that never blocks. Pi has one short line about the
// slide's topic but does not speak on mount: the intro waits for the reader's
// first interaction (a pointerdown or a scroll), speaks once, then gets out
// of the way. It never gates the content below it.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED (hidden with display:none) so Previous
  // preserves earlier answers, while this intro arms a listener on `window`,
  // which does not care which slide is on screen. Clicking Next is itself a
  // pointerdown, so the slide being left would open ITS intro while hidden
  // and its Coach would speak with priority, interrupting whatever else is
  // talking. A slide hidden with display:none has no offsetParent; one merely
  // scrolled past still has one, and that is the distinction this guard
  // needs.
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
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look as though it is already giving the answer away before a pick.
const OPT_HUES = (dark) => dark
  ? ["#d4703a", "#5b8fb9", "#b89848", "#8f6bb0"]
  : ["#c8602a", "#3f7296", "#a8893e", "#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// `explanation` as one paragraph gives every explanation in the project the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead, and a call site picks the
// one or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things contrasted (prior vs posterior)
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.warm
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
        {it.note&&<div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.3rem"}}>{it.note}</div>}
      </motion.div>
    })}
  </div>
}

export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.warm
  // The steps hang off one accent rail, each arriving under the one before
  // it, and the final line, where the answer lands, carries the weight.
  // Numbered boxes make an argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines does not already
  // say.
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
  const col=accent||pal.warm
  return<motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
    transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
    style={{marginTop:"0.75rem",borderRadius:14,overflow:"hidden",border:`1.5px solid ${col}59`}}>
    <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,
        color:col,lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
    </div>
    {caption&&<div style={{padding:"0.8rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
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

// The closed button carries a slow looping pulse-ring (the "there is
// something here, try me" cue) plus a periodic wiggle on the bulb, and the
// reveal has a gradient header, a spring-in bulb pop and a soft shadow, so
// asking for the hint reads as a small reward rather than a plain expand.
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
            it: the text sits at reading size, a string hint arrives one
            sentence at a time with a stagger rather than as one block, and
            anything an author marked with <strong> gets the same tinted
            monospace treatment the explanation panel uses, so a formula
            inside a hint reads as a formula. None of this requires a call
            site to change. */}
        <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",border:`1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
          {/* Pi hands the hint over, and each sentence is its own beat, which
              turns a two-sentence hint into two visible moves instead of one
              grey lump. Pi is silent here on purpose: the text alongside IS
              the delivery, and a second voice reading it over the challenge
              coach would be two Pis at once. */}
          {/* The beats carry no numerals. A 0.72rem digit inside a 22px
              filled disc is too small to read comfortably and too heavy
              to ignore, so it takes the eye off the sentence without
              being legible itself, and it carries no information either:
              two or three sentences read top to bottom are already in
              order.

              What stands in for it is a thread, a hairline rail with a
              dot on each beat, which is the same sequence expressed by
              position instead of by notation. The last dot wears a soft
              ring, so the payoff line is marked as the landing point
              without a word.

              Each marker sits in a cell exactly one line-height tall and
              centres inside it, so it stays on the first line at any type
              size, and the rail runs from the first dot's centre to the
              last one's by construction. A hand-tuned `marginTop` on the
              first line drifts the moment the type size changes. */}
          {(()=>{
            const parts=(typeof hint==="string"?hint.split(/(?<=[.!?])\s+/).filter(Boolean):[hint])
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
                  return<motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                    transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                    style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",marginTop:i?"0.9rem":0}}>
                    {many&&<span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                        background:col,display:"block",
                        boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                    </span>}
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.23rem",color:pal.ink,
                      lineHeight:1.68,display:"block",flex:1,minWidth:0}}>
                      {part}
                    </span>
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

// The shared challenge banner that every question in this module opens with:
// an icon, the flavour's own word, the per-question label as a filled pill
// and a rule underneath, so there is no ambiguity that the slide has switched
// from reading to being tested. The icon, the word and the rule all come from
// `flavour`, so consecutive questions do not open identically. The signature
// is additive: a call site that passes no flavour gets `work`.
function ChallengeBanner({col,label,dark,flavour="work"}){
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
      </div>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
        background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{label}</span>}
    </div>
    {FLAV.rule==="solid"
      ?<div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      :<div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the test ABOVE the question, because the
// hand-over is about what has just been read rather than about a question not
// yet reached. It is written per question, so it is never a reusable tease.
// The avatar is 58px rather than 76px: it still carries the voice without
// dominating the block it introduces.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return<div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
    <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
  </div>
}

// Three things are offered around a question and each has to earn its place:
// the hand-over above the arena, because it is about the lesson just left;
// the hint, because the reader asks for it; and `coachTip`, Pi's read of the
// question, rendered by `CoachRead` inside the ask card. A line whose only
// content is that the options are options earns none of the reader's
// attention however well it is drawn.

// The scoped rule below turns every <strong> already written into an
// explanation string into a monospace value in ITS OWN inline colour, so
// computed values and punchlines stand out of the prose with no rewriting of
// the explanation content. The value keeps that monospace and takes a
// coloured rule underneath rather than a filled block behind it, which would
// cut the number out of the sentence that gives it meaning. `takeaway` is the
// one generalisable line worth carrying to the next question. It leads, at
// heading size, before the working, on a wrong answer as much as on a right
// one, because the reader who just missed the question is the one who most
// needs it stated outright.
const MCQ_EXPLAIN_CSS=`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`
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
function ExplainPanel({children,dark,col,takeaway}){
  const pal=P(dark)
  return<div style={{display:"flex",flexDirection:"column",gap:"0.85rem"}}>
    <Takeaway dark={dark}>{takeaway}</Takeaway>
    <div className="mcq-explain">
      <style>{MCQ_EXPLAIN_CSS}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
        <span style={{fontSize:"1.05rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:col||pal.sageT}}>How it follows</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
    </div>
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
// anything threading an id down to it by hand.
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
      <>Straight through. Slides that cost you nothing are slides you can move faster through,
        so take the win.</>,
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
      <>Hint open, and it still took {cur.tries === 2 ? "a second go" : cur.tries + " goes"}. Good.
        The hint was not the missing piece, which means you now know which step was.</>,
      <>You read the hint and were still wrong first time, so the gap was not in the wording. It
        was in the step underneath it, and you have just found out where.</>,
    ])
  } else if (n === 1){
    mood = "thinking"
    line = one([
      <>You came back to it. The answer you get after being wrong is the only one you can be
        certain was yours.</>,
      <>It took you more than one go, so this is the version of the slide you will still have next
        week. The ones that go straight through are the ones that fade.</>,
    ])
  } else if (missed === 0 && hints === 0){
    mood = "correct"
    line = one([
      <>All {n} first time, hints untouched. This slide had nothing for you, which is worth
        knowing before you give the next one an afternoon.</>,
      <><b style={{ color: col }}>{n}</b> for {n}, no hints. Nothing here was new, so the useful
        thing you just learned is that you can move quicker through this part than you thought.</>,
      <>All {n} landed first time with the hints untouched. Take the free pass, and spend what you
        saved on the slide that fights back.</>,
    ])
  } else if (missed === 0){
    mood = "correct"
    line = one([
      <>All {n} first time, with {hints} hint{s} opened. Opening a hint is asking a question, and
        asking questions is the entire activity.</>,
      <>{n} out of {n}, with {hints} hint{s} read along the way, and{" "}
        {hints === 1 ? "it cost you nothing" : "not one of them cost you an attempt"}. A hint you
        open before answering is a question you asked, not one you failed.</>,
    ])
  } else if (first === 0){
    mood = "thinking"
    line = one([
      <>None of those {n} landed first time, and nothing has gone wrong. You just found out exactly
        which step you do not have yet. An hour of reading rarely tells you that.</>,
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.warm
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction is computed once per pick and reused as both the visible
  // header text and the embedded Coach's spoken message, so the feedback
  // lands inside this already-visible box rather than depending on the corner
  // CoachOverlay avatar, which is easy to miss.
  const[reaction,setReaction]=useState("")
  // A slide mounting several questions can hand down ONE shared ref pair, so
  // two adjacent questions cannot land on the same reaction line by chance. A
  // ref born fresh inside each instance only ever stops one question from
  // repeating itself. A single-question slide passes nothing and keeps its
  // own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies, the trap,
  // what to look at first. There is no fallback pool of encouragement, so Pi
  // either has something worth saying or stays silent. Nothing about the
  // question is withheld while a voice finishes speaking; the tip is text,
  // under the ask.
  function choose(i){
    if(ok)return
    setSel(i)
    const right=i===newCorrect
    playSound(right?"correct":"wrong")
    setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(MCQ_WRONG_LINES,wrongMsgRef))
    onAnswer(right)
  }
  // The challenge is a self-contained arena rather than a flat card on the
  // same background as the lesson above it: its own bordered, tinted panel
  // with a soft glow in the slide's colour, so where the reading stops and
  // the test starts is visible without reading a word. The question sits in a
  // card of its own, and the options are a responsive grid rather than a
  // column, each letter with its own hue, dealing themselves in one at a
  // time.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* The hand-over sits ABOVE the banner: it is about the lesson the reader
        has just finished, not about the question underneath it. */}
    <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
    <div style={{position:"relative"}}>
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of it sits inside this same
        card, in a block of its own: it is part of the ask rather than a block
        stacked after it, and it shows only before a pick, because once the
        feedback box below has its own Coach the tip has been answered. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. Without this render
          `coachTip` is destructured and never shown, and every read written
          into the banks stays invisible. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="prob-mcq"/>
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
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}} whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>choose(i)}
          style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",fontSize:"1.18rem",
            cursor:ok?"default":"pointer",background:bg,color:txt,fontWeight:fw,fontFamily:"inherit",
            display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",lineHeight:1.4,boxShadow:sh}}>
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
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That is it.":"No, not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/>
      </div>
      <ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>
    </motion.div>}
  </div>
}



// Drag-based control, with no native <input type="range">. Pointer-drag
// across a filled track, with a spring-animated knob (disabled while actively
// dragging so that it tracks the pointer exactly).
function RangeSlider({value,min,max,step=1,onChange,color,dark}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const pct=Math.max(0,Math.min(100,(value-min)/(max-min)*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"
  function valAt(clientX){
    if(!trackRef.current)return value
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
    const raw=min+t*(max-min)
    const snapped=Math.round(raw/step)*step
    return Math.min(max,Math.max(min,Math.round(snapped*1000)/1000))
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
        position:"relative",width:"100%",height:34,borderRadius:17,
        touchAction:"none",cursor:"pointer",
        background:`linear-gradient(to right, ${color} 0%, ${color} ${pct}%, ${trackBg} ${pct}%, ${trackBg} 100%)`,
      }}>
      <motion.div animate={{left:`${pct}%`}}
        transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:32}}
        style={{
          position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",
          background:color,border:`3px solid ${dark?"#1a1510":"#ffffff"}`,
          boxShadow:"0 2px 8px rgba(0,0,0,0.35)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  </div>
}



// No module-level combinations helper lives here. The one slide that needs
// combinations (PROB_S6) defines its own multiplicative C(n,k), which is
// exact for the sizes used there and does not overflow the way a ratio of
// factorials does.

// -- S0: module-level intro slide, card-based, concept only, with no
// UI-mechanic instructions (drag this, tap that) since none of those controls
// have been seen yet: a few real-world example cards, the core equation alone
// in one big highlighted card, then short preview cards for what is ahead.
function PROB_S0({next,dark}){
  const pal=P(dark)
  // Real-world grounding, placed as chips sitting on the rim of the wheel
  // itself rather than as a separate row of cards.
  const RIM_CHIPS=[
    {icon:"🏥",label:"Medical testing",angle:{left:"50%",top:"6%"}},
    {icon:"🎰",label:"Casino odds",angle:{left:"12%",top:"76%"}},
    {icon:"🌦️",label:"Weather forecasts",angle:{left:"88%",top:"76%"}},
  ]
  // What is ahead: a fanned stack of poker chips instead of a row of cards.
  const STACK=[
    {icon:"🎲",text:"Two bets that broke a professional gambler",rot:-10},
    {icon:"🧠",text:"Bayes' theorem, reversing a probability",rot:0},
    {icon:"🚪",text:"Classic paradoxes that fooled real mathematicians",rot:10},
  ]
  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Every odds question in here is counting wearing a disguise. Once you see that, the paradoxes stop being magic."},
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{textAlign:"center",marginBottom:"1.1rem"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.gold,textTransform:"uppercase",letterSpacing:"0.14em"}}>
          ● Probability ●
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.22}}>
        Before you bet anything on anything:<br/>
        <span style={{color:pal.warmT}}>what is that number actually measuring?</span>
      </div>
    </motion.div>

    {/* Hero: a felt table with a spinning wheel as the centerpiece. The core
        concept lives in the wheel's own hub and the three real-world examples
        sit as chips on the rim. Nothing here is a bordered rectangular
        card. */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}} transition={{delay:0.1,type:"spring",stiffness:180}}
      style={{position:"relative",maxWidth:340,margin:"0 auto 1.3rem",padding:"1.6rem 0.5rem",
        borderRadius:"50% / 18%",
        background:dark?`radial-gradient(ellipse at center, #14261e 0%, #0d1a14 75%)`:`radial-gradient(ellipse at center, #1d4a3a 0%, #123024 75%)`,
        boxShadow:`inset 0 0 0 6px ${pal.gold}55, 0 14px 32px rgba(0,0,0,0.28)`}}>

      {/* The fixed pointer the wheel turns under. */}
      <div style={{position:"absolute",top:2,left:"50%",transform:"translateX(-50%)",
        width:0,height:0,borderLeft:"7px solid transparent",borderRight:"7px solid transparent",
        borderTop:`10px solid ${pal.gold}`,zIndex:3}}/>

      <div style={{position:"relative",width:"100%",aspectRatio:"1/1",margin:"0.6rem auto 0",maxWidth:260}}>
        {/* the wheel disc, spinning slowly forever */}
        <motion.div animate={{rotate:360}} transition={{duration:22,ease:"linear",repeat:Infinity}}
          style={{position:"absolute",inset:0,borderRadius:"50%",
            background:`repeating-conic-gradient(${pal.warm} 0deg 45deg, ${pal.viol} 45deg 90deg)`,
            boxShadow:`0 0 0 4px ${pal.gold}, 0 0 0 8px ${dark?"#0d1a14":"#123024"}`}}/>
        {/* Hub: the core concept, embedded in the wheel itself. */}
        <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
          width:"58%",height:"58%",borderRadius:"50%",
          background:dark?"#1a1714":"#fffdf8",
          border:`2px solid ${pal.gold}`,
          display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
          boxShadow:"0 4px 16px rgba(0,0,0,0.3)",textAlign:"center",padding:"0.4rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,letterSpacing:"-0.02em"}}>
            P(A) = |A|/|Ω|
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,color:pal.ink2,marginTop:"0.3rem",lineHeight:1.45}}>
            0 = never<br/>1 = always
          </div>
        </div>

        {/* Rim chips: the real-world grounding, placed as bets on the
            table. */}
        {RIM_CHIPS.map((c,i)=>(
          <motion.div key={c.label} initial={{opacity:0,y:-8,scale:0.6}} animate={{opacity:1,y:0,scale:1}}
            transition={{delay:0.5+i*0.15,type:"spring",stiffness:340}}
            style={{position:"absolute",left:c.angle.left,top:c.angle.top,transform:"translate(-50%,-50%)",
              width:58,height:58,borderRadius:"50%",zIndex:2,
              background:dark?"#1f1b15":"#fff",
              border:`3px dashed ${pal.gold}`,
              display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
              boxShadow:"0 6px 14px rgba(0,0,0,0.25)"}}>
            <div style={{fontSize:"1.15rem",lineHeight:1}}>{c.icon}</div>
          </motion.div>
        ))}
      </div>

      {/* The labels are sorted by each chip's own left position, so a
          label sits under the chip it names. Printing them in declaration
          order puts the label at the left edge of the table under the
          chip at the TOP of the wheel. */}
      <div style={{display:"flex",justifyContent:"space-between",marginTop:"0.5rem",padding:"0 0.3rem",gap:"0.4rem"}}>
        {[...RIM_CHIPS].sort((a,b)=>parseFloat(a.angle.left)-parseFloat(b.angle.left)).map(c=>(
          <div key={c.label} style={{flex:1,textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"0.95rem",fontWeight:700,color:"#e8e0d4",opacity:0.9,letterSpacing:"0.01em"}}>{c.label}</div>
        ))}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}
      style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,marginBottom:"1.1rem",lineHeight:1.7}}>
      A medical test, a roulette wheel, tomorrow's forecast. All the same move:{" "}
      <strong style={{color:pal.warmT}}>count what you want, count what could happen, divide</strong>.
    </motion.div>

    {/* The formula in the wheel's hub says what it computes but not what
        Ω is or, far more importantly, what has to be TRUE about Ω before
        the fraction is allowed. That condition is not a footnote: it is
        the single thing every surprise in this module turns on, so it
        gets its own panel. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1.0}}
      style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
        The fraction, read out loud
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem",
        marginBottom:"0.85rem"}}>
        {[
          {sym:"|A|",name:"the numerator",body:<>how many outcomes count as the thing you asked about</>},
          {sym:"|Ω|",name:"the sample space",body:<>how many outcomes were ever on the table in the first place</>},
        ].map(({sym,name,body},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.warm}66`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.2}}>{sym}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.warmT,
              marginBottom:"0.2rem"}}>{name}</div>
            {/* This line carries the idea of the card, so it sits at the
            1.15rem body floor: the sentence saying what the object MEANS must
            not read smaller than the label naming it. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
        And one condition, which is the most important sentence on this slide:
        dividing like this is only legitimate when the outcomes in Ω are{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>equally likely</b>. A loaded die
        still has six faces, so the fraction still hands you 1/6. It is simply wrong,
        and nothing in the arithmetic will tell you so.
      </div>
    </motion.div>

    {/* The spine of this module. The paradoxes ahead are not four
        separate surprises: in every single case the intuitive answer is
        correct for a DIFFERENT sample space than the one the question is
        about. Stating that diagnosis up front turns the rest of the
        module from a collection of tricks into one skill that transfers
        to a problem nobody showed. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1.15}}
      style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1.2rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}16`:`${pal.viol}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.52rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.5rem"}}>
        Every paradox in this module is the{" "}
        <span style={{color:pal.viol}}>same mistake</span>.
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
        Not one of them is a flaw in the mathematics. In each case intuition quietly
        answers a question about a <b style={{color:pal.viol,fontWeight:800}}>different
        Ω</b> than the one you were asked about, usually because it did not notice
        that something you already know has narrowed the possibilities.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
        {[
          // The pair this card contrasts is P(positive | sick) = 90% against
          // P(sick | positive) = 9%, a factor of ten, which is what the Bayes
          // slide's worked example at a 1-in-100 prevalence produces. Naming
          // the first one as a positive firing on a HEALTHY person makes it
          // the false positive rate, which on that same example is 9% too, so
          // the two clauses would have identical answers.
          {q:"Two questions that sound identical",a:<>"How likely is a positive test to fire on a sick person" and "how likely is a positive patient to be sick" are not the same question, and on the medical test ahead their answers are ten times apart.</>},
          {q:"One habit that catches all of them",a:<>Before answering, say out loud what Ω is, and whether anything you were just told has removed outcomes from it.</>},
        ].map(({q,a},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.viol}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.25rem"}}>{q}</div>
            {/* This line carries the idea of the card, so it sits at the
            1.15rem body floor: the sentence saying what the object MEANS must
            not read smaller than the label naming it. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>{a}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* What is ahead: a fanned stack of poker chips, overlapping and tilted,
        instead of a row of equal-width cards. */}
    <div style={{display:"flex",justifyContent:"center",marginBottom:"0.5rem"}}>
      {STACK.map((c,i)=>(
        <motion.div key={i} initial={{opacity:0,y:16,rotate:0}} animate={{opacity:1,y:0,rotate:c.rot}}
          transition={{delay:1.05+i*0.12,type:"spring",stiffness:260}}
          whileHover={{y:-10,zIndex:5}}
          style={{position:"relative",width:88,height:88,borderRadius:"50%",flexShrink:0,
            marginLeft:i===0?0:-22,zIndex:i+1,cursor:"default",
            background:dark?"#1a1714":"#fff",
            border:`3px solid ${[pal.warm,pal.sand,pal.sage][i%3]}`,
            boxShadow:`0 0 0 3px ${dark?"#181510":"#fffdf8"} inset, 0 8px 18px rgba(0,0,0,0.18)`,
            display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
            padding:"0.4rem"}}>
          <div style={{fontSize:"1.3rem"}}>{c.icon}</div>
        </motion.div>
      ))}
    </div>
    <div style={{display:"flex",justifyContent:"center",gap:"0.6rem",flexWrap:"wrap",marginBottom:"1.1rem",maxWidth:480,marginLeft:"auto",marginRight:"auto"}}>
      {STACK.map((c,i)=>(
        <motion.div key={i} initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.4+i*0.1}}
          style={{fontSize:"1rem",color:pal.ink2,textAlign:"center",flex:"1 1 130px",lineHeight:1.45}}>
          {c.text}
        </motion.div>
      ))}
    </div>

    <div style={{textAlign:"center",fontSize:"1.05rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.4rem"}}>
      Nothing in here is explained before you have played it first.
    </div>

    <Next dark={dark} onClick={next} label="Place a bet →"/>
  </>
}

// -- S1: two bets that look identical, and the law of large numbers
function PROB_S1({next,dark}){
  const pal=P(dark)
  // Two bets, run simultaneously
  const[trials,setTrials]=useState(0)
  const[winsA,setWinsA]=useState(0)  // at least one 6 in 4 rolls
  const[winsB,setWinsB]=useState(0)  // at least one double-6 in 24 rolls
  const[running,setRunning]=useState(false)
  const[ans,setAns]=useState(null)
  const[guessed,setGuessed]=useState(null)
  const ok=ans
  const timerRef=useRef(null)
  const later=useTimers()   // deferred UI steps, cleared on unmount
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{return ()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  // True probabilities
  const pA=1-Math.pow(5/6,4)   // ≈ 0.5177
  const pB=1-Math.pow(35/36,24) // ≈ 0.4914

  function runBatch(n){
    let a=0,b=0
    for(let i=0;i<n;i++){
      // Bet A: at least one 6 in 4 rolls
      let gotA=false
      for(let r=0;r<4;r++) if(Math.floor(Math.random()*6)===0) gotA=true
      if(gotA) a++
      // Bet B: at least one double-6 in 24 rolls
      let gotB=false
      for(let r=0;r<24;r++) if(Math.floor(Math.random()*6)===0&&Math.floor(Math.random()*6)===0) gotB=true
      if(gotB) b++
    }
    setTrials(t=>t+n)
    setWinsA(w=>w+a)
    setWinsB(w=>w+b)
  }

  // The six second stop keeps its handle and is cancelled wherever the run
  // is. Fire and forget leaves it in flight across a reset: the next run
  // inherits what is left of the old countdown and is cut short, and the stop
  // clears an interval it never started.
  const stopRef=useRef(null)
  function clearStop(){ if(stopRef.current){clearTimeout(stopRef.current);stopRef.current=null} }
  function startAuto(){
    if(timerRef.current) return
    setRunning(true)
    clearStop()
    timerRef.current=setInterval(()=>runBatch(20),80)
    // The six second stop goes through `later`, so leaving the module
    // mid-simulation does not leave it scheduled. A bare setTimeout calls
    // setRunning on an unmounted component and clears whatever timerRef
    // happens to hold by then.
    stopRef.current=later(()=>{
      stopRef.current=null
      if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
      setRunning(false)
    },6000)
  }

  function reset(){
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    clearStop()
    setTrials(0);setWinsA(0);setWinsB(0);setRunning(false)
  }

  const freqA=trials>0?winsA/trials:null
  const freqB=trials>0?winsB/trials:null
  const diff=freqA!==null&&freqB!==null?freqA-freqB:null

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"A professional gambler bet his fortune on these two being the same bet. They are not, and the difference is tiny."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Probability
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        Two bets that look identical.<br/>
        <span style={{color:pal.warmT}}>One of them quietly took a man's money for years.</span>
      </div>

      {/* Bet intro, which also states in plain language the one distinction
          the closing check below tests: probability describes the LONG RUN
          across many repetitions, never a single upcoming roll. */}
      {/* The definition keeps its own panel and the wager is its own line,
          rather than one paragraph carrying definition, setup and stage
          direction at once. The wording of the definition is left exactly as
          it stands, because a looser restatement of it would be false. */}
      <div style={{borderRadius:12,padding:"0.8rem 1rem",marginBottom:"0.7rem",
        border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.65}}>
          Probability never predicts <em>"what happens next."</em>{" "}
          It only predicts what happens <strong style={{color:pal.warmT}}>on average, across many repetitions</strong>.
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.65rem"}}>
        A professional gambler staked his fortune on these two bets being equivalent.
        He was wrong by{" "}
        <span style={{color:pal.warmT,fontFamily:"'DM Mono',monospace",fontWeight:800}}>2.63%</span>.
      </div>

      {/* The two bets */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {key:"A",col:pal.warm,emoji:"🎲",label:"Bet A",
           rule:"Roll a die 4 times",
           win:"win with at least one ⚅"},
          {key:"B",col:pal.sage,emoji:"🎲🎲",label:"Bet B",
           rule:"Roll two dice 24 times",
           win:"win with at least one double ⚅⚅"},
        ].map(({key,col,emoji,label,rule,win})=>(
          <div key={key} style={{padding:"0.75rem 0.85rem",borderRadius:13,
            background:dark?`${col}14`:`${col}09`,
            border:`2px solid ${col}45`,
            borderLeft:`4px solid ${col}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
              color:col,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.3rem"}}>
              {emoji} {label}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
              color:pal.ink,fontWeight:700,lineHeight:1.4,marginBottom:"0.2rem"}}>
              {rule}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,lineHeight:1.45}}>{win}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Guess first */}
    {guessed===null&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{marginBottom:"0.9rem"}}>
      {/* Question header */}
      <div style={{borderRadius:"14px 14px 0 0",padding:"0.85rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff4ea,#ffe8cc)",
        border:`2px solid ${pal.warm}`,borderBottom:"none",
        display:"flex",alignItems:"center",gap:"0.6rem"}}>
        <div style={{width:10,height:10,borderRadius:"50%",background:pal.warm,
          boxShadow:`0 0 10px ${pal.warm}`,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          your call, before any numbers
        </div>
      </div>
      <div style={{padding:"0.9rem 1.1rem",
        borderLeft:`2px solid ${pal.warm}`,borderRight:`2px solid ${pal.warm}`,
        background:dark?"#120a04":"#fffaf4"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
          Which bet would you take?
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {[
            // Bet A wears pal.warm here, the same as in the two bet cards
            // above and in the simulator below, so one bet is one colour
            // across the whole slide.
            {key:"A",label:"Bet A",sub:"at least one 6 in 4 rolls",col:pal.warm,emoji:"🎲"},
            {key:"B",label:"Bet B",sub:"at least one double-6 in 24 rolls",col:pal.sage,emoji:"🎲🎲"},
            {key:"same",label:"No preference",sub:"they're about the same",col:pal.ink2,emoji:"🤷"},
          ].map(({key,label,sub,col,emoji})=>(
            <motion.button key={key}
              whileHover={{scale:1.02,x:5}}
              whileTap={{scale:0.97}}
              onClick={()=>setGuessed(key)}
              style={{padding:"0.75rem 1rem",borderRadius:12,
                border:`2px solid ${col}50`,
                background:dark?`${col}14`:`${col}0c`,
                cursor:"pointer",textAlign:"left",
                display:"flex",alignItems:"center",gap:"0.85rem",
                boxShadow:`0 2px 12px ${col}25`,
                transition:"all 0.15s"}}>
              <span style={{fontSize:"1.3rem",flexShrink:0}}>{emoji}</span>
              <div style={{flex:1}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
                  fontWeight:700,color:col,marginBottom:"0.12rem"}}>
                  {label}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.4}}>
                  {sub}
                </div>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
                color:col,opacity:0.5,flexShrink:0}}>›</div>
            </motion.button>
          ))}
        </div>
      </div>
      <div style={{borderRadius:"0 0 14px 14px",padding:"0.55rem 1.1rem",
        background:dark?`${pal.warm}10`:`${pal.warm}08`,
        border:`2px solid ${pal.warm}`,borderTop:`1px solid ${pal.warm}30`,
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,fontStyle:"italic"}}>
        Pick one. Guessing and then checking beats reading, every time.
      </div>
    </motion.div>}

    {/* Playground: only after a guess */}
    {guessed!==null&&<>
      {/* Reveal guess feedback */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{padding:"0.6rem 0.9rem",borderRadius:10,marginBottom:"0.85rem",
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",
          fontSize:"1.15rem",color:pal.ink2,fontStyle:"italic"}}>
        You picked: <strong style={{color:pal.ink}}>
          {guessed==="A"?"Bet A, at least one 6 in 4 rolls":
           guessed==="B"?"Bet B, at least one double-6 in 24 rolls":
           "No preference, roughly the same"}
        </strong>. Now run the simulation.
      </motion.div>

      {/* Main simulator */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.warm}55`,
        boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 6px 24px ${pal.warm}12`}}>

        {/* Header */}
        <div style={{background:dark?"linear-gradient(135deg,#2a1408,#3a1c0c)":"linear-gradient(135deg,#7a2808,#c8602a)",
          padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",color:"rgba(255,255,255,0.72)"}}>
            {trials===0?"run both bets simultaneously":`after ${trials.toLocaleString()} rounds each`}
          </div>
          {trials>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
            color:"rgba(255,255,255,0.9)",fontWeight:700}}>
            {diff!==null&&Math.abs(diff)>0.01
              ?`${diff>0?"A":"B"} wins more by ${(Math.abs(diff)*100).toFixed(1)}%`
              :"too close to call yet"}
          </div>}
        </div>

        <div style={{padding:"0.9rem 1rem",background:dark?"#120a04":"#fff8f2"}}>

          {/* Two bets side by side */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.85rem"}}>
            {[
              {label:"Bet A",sub:"≥1 six in 4 rolls",freq:freqA,true_p:pA,col:pal.warm,wins:winsA},
              {label:"Bet B",sub:"≥1 double-six in 24 rolls",freq:freqB,true_p:pB,col:pal.sage,wins:winsB},
            ].map(({label,sub,freq,true_p,col,wins})=>(
              <div key={label} style={{padding:"0.7rem 0.8rem",borderRadius:12,
                background:dark?`${col}12`:`${col}08`,border:`2px solid ${col}40`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                  fontWeight:700,color:col,marginBottom:"0.1rem"}}>{label}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"0.95rem",
                  color:pal.ink2,marginBottom:"0.45rem",fontStyle:"italic"}}>{sub}</div>
                {/* Win rate bar */}
                <div style={{height:8,borderRadius:4,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",
                  marginBottom:"0.4rem",overflow:"hidden"}}>
                  <motion.div
                    animate={{width:`${(freq??0)*100}%`}}
                    transition={{type:"spring",stiffness:60,damping:16}}
                    style={{height:"100%",borderRadius:4,background:col}}/>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.82rem"}}>
                  <motion.span key={freq?.toFixed(3)}
                    initial={{scale:1.2}} animate={{scale:1}}
                    style={{fontWeight:800,color:col,fontSize:"1.8rem",lineHeight:1.1}}>
                    {freq!==null?`${(freq*100).toFixed(1)}%`:"·"}
                  </motion.span>
                  {/* The observed frequency and the true probability it is
                      converging to are the two numbers the reader is asked to
                      compare, so they are set at the same size. */}
                  <span style={{color:pal.ink2,fontSize:"1.15rem",fontWeight:700,alignSelf:"flex-end"}}>
                    true: {(true_p*100).toFixed(1)}%
                  </span>
                </div>
                {trials>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                  color:pal.ink2,marginTop:"0.2rem"}}>
                  {wins.toLocaleString()} wins
                </div>}
              </div>
            ))}
          </div>

          {/* The gap, revealed as trials grow */}
          {/* The gap is the hero number, and under it the same edge is
              compounded into expected extra wins over 10, 100 and 1,000
              evenings, so "invisible in one session" and "ruinous over many"
              are one picture rather than two adjectives. Asserting that a
              2.63% gap is devastating over thousands shows nothing
              accumulating. */}
          {trials>=200&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 0.9rem",borderRadius:10,marginBottom:"0.75rem",
              background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.08)",
              border:`1.5px solid ${pal.warm}45`,textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
              color:pal.warmT,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase"}}>
              the real difference
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.4rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.15,marginBottom:"0.35rem"}}>
              {((pA-pB)*100).toFixed(2)}%
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65,
              marginBottom:"0.65rem"}}>
              {guessed==="same"?"Your instinct was close, but not quite: the gap is small and it never goes away.":
               guessed==="A"?"Your instinct was right. Bet A wins more often, and the edge never goes away.":
               "Bet A actually wins more, and the edge never goes away."}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.45rem"}}>
              {[10,100,1000].map((rounds,i)=>(
                <div key={rounds} style={{borderRadius:9,padding:"0.5rem 0.4rem",
                  border:`1.5px solid ${i===2?pal.warm:pal.bdr}`,
                  background:i===2?(dark?`${pal.warm}1a`:`${pal.warm}0d`):"transparent"}}>
                  {/* This strip is the slide's answer to "invisible in one
                      evening, ruinous across a thousand", so the horizon and
                      what it costs both sit above fine-print size. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>
                    {rounds.toLocaleString()} bets
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
                    color:i===2?pal.warmT:pal.ink,lineHeight:1.2}}>
                    {((pA-pB)*rounds).toFixed(rounds===10?1:0)}
                  </div>
                  <div style={{fontSize:"1.05rem",color:pal.ink2,lineHeight:1.3}}>
                    extra wins for A
                  </div>
                </div>
              ))}
            </div>
          </motion.div>}

          {/* Buttons */}
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
            <motion.button whileHover={{scale:1.04,y:-2}} whileTap={{scale:0.95}}
              onClick={startAuto} disabled={running}
              style={{flex:1,padding:"0.65rem",borderRadius:10,border:"none",
                cursor:running?"default":"pointer",
                background:running?`${pal.warm}60`:pal.warm,color:"#fff",
                fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
                boxShadow:running?"none":`0 4px 14px ${pal.warm}44`}}>
              {running?"simulating…":"▶ run 1,500 rounds"}
            </motion.button>
            {trials>0&&<motion.button whileHover={{scale:1.04,borderColor:pal.warm,color:pal.warmT}} whileTap={{scale:0.95}} onClick={reset}
              style={{padding:"0.65rem 1rem",borderRadius:10,
                border:`1.5px solid ${pal.bdr}`,cursor:"pointer",
                background:"none",color:pal.ink2,
                fontFamily:"'DM Mono',monospace",fontSize:"0.85rem"}}>
              ↺ reset
            </motion.button>}
          </div>

          {/* Commentary */}
          {trials>0&&<motion.div key={Math.floor(trials/200)}
            initial={{opacity:0}} animate={{opacity:1}}
            style={{marginTop:"0.75rem",borderRadius:10,overflow:"hidden"}}>
            <div style={{padding:"0.6rem 0.85rem",
              background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              borderLeft:`3px solid ${pal.warm}60`}}>
              {/* Observed vs theoretical explanation */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
                fontWeight:700,color:pal.warmT,textTransform:"uppercase",
                letterSpacing:"0.07em",marginBottom:"0.3rem"}}>
                {trials<100?"short run, high variance":
                 trials<400?"converging":
                 trials<900?"almost there":
                 "converged"}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.7}}>
                {trials<100&&<>
                  The frequencies you see, <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%
                  </strong> and <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%
                  </strong>, are <em>observed frequencies</em>, not exact probabilities.
                  With only {trials} rounds, randomness dominates. The true values are
                  51.8% and 49.1%, and you need hundreds of rounds to see that.
                </>}
                {trials>=100&&trials<400&&<>
                  After {trials} rounds: Bet A at <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%</strong> (true: 51.8%),
                  Bet B at <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%</strong> (true: 49.1%).
                  The observed frequencies are approaching the theoretical ones, but not there yet.
                  The gap between the two bets is real, even if your measurements are still noisy.
                </>}
                {trials>=400&&trials<900&&<>
                  {trials} rounds in. Observed: <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%</strong> vs <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%</strong>.
                  Theory: 51.8% vs 49.1%. The observed values are converging to the true ones.
                  {/* The same edge stated as the count it actually produces,
                      rather than a slogan about certain financial ruin, which
                      overstates it and is easier to shrug off. */}
                  The {((pA-pB)*100).toFixed(2)}% gap is barely visible in 400 rounds,
                  yet across a million rounds it is {Math.round((pA-pB)*1e6).toLocaleString()} wins
                  handed to the other side.
                </>}
                {trials>=900&&<>
                  After {trials} rounds: <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%</strong> vs <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%</strong>.
                  Theory: 51.8% vs 49.1%. The small remaining difference is just{" "}
                  <em>sampling noise</em>: run 100,000 rounds and both would match theory exactly.
                  This is the Law of Large Numbers in action.
                </>}
              </div>
            </div>
          </motion.div>}
        </div>
      </div>

      {/* The gambler's story, AFTER the playground */}
      <div style={{borderRadius:13,padding:"0.85rem 1.1rem",marginBottom:"0.9rem",
        background:dark?"rgba(168,137,62,0.08)":"rgba(168,137,62,0.06)",
        border:`1.5px solid ${pal.sand}35`,
        display:"flex",gap:"0.75rem",alignItems:"flex-start"}}>
        <div style={{fontSize:"1.4rem",flexShrink:0}}>📜</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.88}}>
          <strong style={{color:pal.warmT,fontSize:"1.25rem"}}>Paris, 1654. The gambler who broke mathematics.</strong>
          <br/><br/>
          The Chevalier de Méré had spent years winning money on Bet A.
          Then one evening he switched to Bet B, same logic scaled up, he thought.
          He started losing, night after night, and could not understand why.
          His intuition said the bets were equivalent. The money said otherwise.
          <br/><br/>
          In desperation he wrote to Blaise Pascal, the greatest mathematician in France.
          Pascal wrote to Fermat. For five months, two geniuses exchanged letters about gambling,
          and out of it came <strong style={{color:pal.warmT}}>probability theory</strong>,
          born from a gambler's losing streak.
          {/* Only the clause that hands over to the explanation
              underneath. A third paragraph restating the two percentages
              and the "invisible in one evening, ruinous across a
              thousand" line makes the slide state its point three times,
              since the hero panel above shows the gap and the closing
              card below the challenge already uses that sentence word for
              word. */}
          <br/><br/>
          De Méré felt that gap before he could explain it. The next card is the explanation.
        </div>
      </div>

      {/* The complement trick is the load-bearing idea on this slide and the
          most reused technique in the module: it is what produces 51.8% and
          49.1%, and what diagnoses the gambler's error. Without it here the
          slide closes on "now you can explain it" and then never explains it,
          since the technique otherwise appears one slide later as the third
          line inside a symbol card that starts collapsed. So it gets hero
          treatment, its own "when you reach for it", and the worked numbers
          that close the story. */}
      <div style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
          So here is the explanation
        </div>
        <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
            color:pal.sageT,letterSpacing:"-0.02em",lineHeight:1.2}}>
            P(at least one) = 1 − P(none)
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65,marginTop:"0.35rem",fontWeight:600}}>
            "At least one" has dozens of ways to happen. "None" has exactly one.
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:"0.65rem",
          marginBottom:"0.85rem"}}>
          {[
            {tag:"Bet A",col:pal.warm,line:"1 − (5/6)⁴",val:"51.8%",
             body:<>Four rolls, each missing the six with probability 5/6. Miss all four and you lose, so multiply four times and subtract from 1.</>},
            {tag:"Bet B",col:pal.sage,line:"1 − (35/36)²⁴",val:"49.1%",
             body:<>Twenty-four throws, each missing the double six with probability 35/36. Same shape, different numbers, and it lands just under half.</>},
          ].map(({tag,col,line,val,body},i)=>(
            <div key={i} style={{borderRadius:13,padding:"0.8rem 0.9rem",background:pal.card,
              border:`1.5px solid ${col}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{tag}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:col,lineHeight:1.35}}>{fixExp(line)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                color:col,lineHeight:1.2,marginBottom:"0.2rem"}}>{val}</div>
              {/* The sentence explaining each bet's complement calculation
                  sits at the 1.15rem body floor, under a percentage at 2rem,
                  rather than below that floor. */}
              <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
            </div>
          ))}
        </div>
        <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1rem",marginBottom:"0.75rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.2rem"}}>
            And here is exactly where de Méré went wrong.
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
            He reasoned that 4 rolls out of 6 faces scales up to 24 throws out of 36
            pairs, so the bets must be equal. That would be true if probabilities{" "}
            <b style={{color:pal.viol,fontWeight:800}}>added</b>. They do not. The
            chance of missing every time <b style={{color:pal.viol,fontWeight:800}}>multiplies</b>,
            and (5/6)⁴ is not equal to (35/36)²⁴. Scaling both numbers by six kept his
            arithmetic tidy and quietly moved the answer across 50%.
          </div>
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          <b style={{color:pal.sageT,fontWeight:800}}>Reach for the complement</b>{" "}
          whenever a question contains the words "at least one". Counting the ways to
          succeed means counting overlapping cases; counting the single way to fail
          never does.
        </div>
      </div>
    </>}

    {/* The prompt separates the observation from the question, the topic
        label is set rather than defaulting to "Check the idea", and the
        hint is a hint rather than a stage direction pointing at a line
        above. */}
    {/* Flavour `trap`: the two wrong options are the gambler's fallacy
        and its superstitious cousin, which is as tempting as a distractor
        gets in this subject. The bridge hands over from the simulation
        the reader has just watched converge. */}
    {/* The coachTip names what separates the three options, not which one
        wins. Saying that neither the die nor any memory of past rolls has
        changed settles both wrong options before they have been read. */}
    <MCQ dark={dark} topic="What a probability predicts" flavour="trap"
      bridge="You have watched two frequencies settle near their true values over a thousand rounds. Now the other half of that: what a settled number may claim about the very next throw."
      coachTip="All three answers read the same 51.8% as a statement about a different thing: one roll, a run of rolls, or the die itself."
      q={<>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.5rem"}}>
          Bet A bounced around, then settled near{" "}
          <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:800}}>51.8%</b>{" "}
          over hundreds of rounds.
        </div>
        <div style={{fontSize:"1.32rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          What does that number tell you about the very{" "}
          <b style={{color:pal.warmT}}>next single roll</b>?
        </div>
      </>}
      options={[
        "Nothing about that one roll: it is the long-run frequency across many repetitions",
        "That next roll is now more likely to win, since the average sits above 50%",
        "The dice must be biased if the next roll doesn't land on the 'winning' side",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          {term:"The long run", does:"Settles down", note:<>Across hundreds or thousands of rounds the frequency stops wandering and sits near <strong>51.8%</strong>. That is the Law of Large Numbers.</>},
          {term:"The next roll", does:"Still pure chance", note:"Nothing inside it was changed by what the simulation did before it."},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="What the wrong answers assume">
          That past rolls reach forward somehow and lean on the next one. Nothing connects them.
          The die has no memory, no sense of fairness and no idea what the simulation has been
          doing, which is exactly why the long-run number never predicts the next throw.
        </ExNote>
      </>}
      takeaway={<>The Law of Large Numbers promises the average settles down. About any one trial it promises nothing whatsoever, and hearing it as a promise about the next one is the gambler's fallacy.</>}
      hint="Ask what the simulation actually measured: hundreds of rounds, or one round. Then ask what a number earned by the whole pile could possibly say about any single member of it."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Two things you now own, and they are not the same thing.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          A <b style={{color:pal.sageT,fontWeight:800}}>method</b>, P(at least one) =
          1 − P(none), which is how both bets were actually computed. And a{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>warning</b>: the 2.63% edge
          between them is invisible in one evening and ruinous across a thousand,
          because a probability only ever promises you the long run.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(A)=|A|/|Ω| · at least one = 1 − none · misses multiply, they do not add · long-run frequency only"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function PROB_S2({next,dark}){
  const pal=P(dark)
  const[open,setOpen]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const SYMS=[
    {sym:"Ω", col:pal.warm, name:"Sample Space",
     short:"Everything that could possibly happen: the full universe of outcomes.",
     lines:[
       {t:"Before any formula exists, you must define Ω.",bold:true,col:pal.warm},
       {t:"Roll a die: Ω = {1, 2, 3, 4, 5, 6}. Flip a coin: Ω = {H, T}. Draw a card: Ω has 52 elements."},
       {t:"Probability = favourable outcomes ÷ |Ω|. Define Ω wrong, and every number you calculate is wrong, even if the algebra is perfect.",bold:true},
     ]},
    {sym:"P(A)", col:pal.viol, name:"Probability of A",
     short:"A number between 0 and 1. How likely is A to happen?",
     lines:[
       {t:"P(A) = |A| / |Ω|",bold:true,col:pal.viol},
       {t:"Count the outcomes where A happens. Divide by the total number of outcomes. 0 means impossible. 1 means certain. Everything else lives between them."},
       {t:"P(rolling a 3) = 1/6.  P(drawing a heart) = 13/52 = 1/4.  P(rolling a 7) = 0.",col:pal.viol},
     ]},
    {sym:"Aᶜ", col:pal.sage, name:"Complement",
     short:"Everything that is NOT A. Together, A and Aᶜ cover all of Ω.",
     lines:[
       {t:"P(A) + P(Aᶜ) = 1, always.",bold:true,col:pal.sage},
       {t:"The back-door trick: sometimes P(Aᶜ) is easier to compute. Calculate it, then subtract from 1."},
       {t:"P(at least one 6 in 4 rolls)? Hard directly.  P(no 6 at all) = (5/6)⁴ ≈ 48.2%.  So P(at least one) = 1 − 0.482 = 51.8%.",bold:true,col:pal.sage},
     ]},
    {sym:"A∪B", col:pal.viol, name:"Union: A or B",
     short:"A OR B. At least one of them happens.",
     lines:[
       {t:"P(A∪B) = P(A) + P(B) − P(A∩B)",bold:true,col:pal.viol},
       {t:"Adding P(A)+P(B) counts the overlap twice. Subtract it once to correct. If A and B cannot both happen: P(A∩B)=0, so just add."},
       {t:"60% play sport. 30% play music. 15% do both.  → Sport OR music = 60+30−15 = 75%. Not 90%.",col:pal.viol,bold:true},
     ]},
    {sym:"A∩B", col:pal.warm, name:"Intersection: A and B",
     short:"A AND B. Both happen simultaneously.",
     lines:[
       {t:"P(A∩B) = P(A) · P(B|A)",bold:true,col:pal.warm},
       {t:"If A and B are independent (knowing one tells you nothing about the other), then P(A∩B) = P(A) · P(B). Just multiply."},
       {t:"Two dice rolls: independent.  Draw two cards without replacing: not independent, because the deck changed.",col:pal.warm},
     ]},
    {sym:"P(A|B)", col:pal.warm, name:"Conditional Probability",
     short:"Probability of A, given that B has already happened.",
     lines:[
       {t:"P(A|B) = P(A∩B) / P(B)",bold:true,col:pal.warm},
       {t:"It shrinks the world. You stop looking at all of Ω and look only at the outcomes where B happened, counting A inside that."},
       {t:"P(draw a king | card is a face card) = 4/12 = 1/3.  Not 4/52, because you already know it's a face card.",col:pal.warm,bold:true},
     ]},
    {sym:"Bayes", col:pal.rust, name:"Bayes' Theorem",
     short:"How to reverse a conditional probability. From P(B|A) to P(A|B).",
     lines:[
       {t:"P(A|B) = P(B|A) · P(A) / P(B)",bold:true,col:pal.rust},
       {t:"You know how often a test is positive when you're sick. Bayes tells you how likely you are sick when the test is positive. Those are different numbers."},
       // Bayes gets a slide of its own two slides on from here. The slide
       // immediately after this one is conditional probability.
       {t:"P(B) = P(B|A)·P(A) + P(B|Aᶜ)·P(Aᶜ), the total probability theorem. Bayes gets a slide of its own two slides from here.",col:pal.rust},
     ]},
    // This card wears sand rather than pal.ink2, so the two hard boundaries
    // of the whole subject do not arrive as the only grey-on-grey tile in a
    // coloured row of eight and read as a footnote. Sand is the accent this
    // row otherwise leaves unused, so it separates this card from the four
    // warm ones without colliding with anything.
    {sym:"0 · 1", col:pal.sandT, name:"Impossible & Certain",
     short:"Every probability is between 0 (never) and 1 (always). No exceptions.",
     lines:[
       {t:"P(A) = 0 : A never happens.  P(A) = 1 : A always happens.",bold:true},
       {t:"Nothing lives above 1 or below 0. Not rare, not almost impossible: there is no such number in this subject at all."},
       {t:"P(roll a number between 1 and 6) = 1.  P(roll a 7 on a standard die) = 0.",col:pal.sandT},
     ]},
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Eight symbols. That is the whole alphabet. Everything ahead is these eight rearranged."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          The Language of Probability
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem"}}>
        Eight symbols, and then you can read anything.<br/>
        <span style={{color:pal.warmT}}>Fewer than the notes on a piano.</span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.7rem"}}>
        Nothing after this slide introduces a ninth. I checked.
      </div>
      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>›</motion.span>
          Tap a symbol
        </span>
      </div>
    </motion.div>

    {/* These four rules are used constantly for the rest of the module, so
        they are always on screen, at real size, each with the one line saying
        what it MEANS. Behind an accordion that starts closed, the union rule
        the question at the bottom of this very slide requires can be reached
        with nothing opened, and a formula that appears only as the answer to
        an exercise has not been taught. The wording of each formula is copied
        verbatim from its own symbol card below: a reworded
        conditional-probability statement is exactly the kind of restatement
        that silently changes what is true. */}
    <div style={{marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.15rem",textAlign:"center"}}>
        Four of the eight do nearly all the work.
      </div>
      {/* This line claims which four rules the rest of the module leans on,
          and it sits at the body floor. The instruction to open the cards is
          carried by the "Tap a symbol" pill above instead. */}
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.55,marginBottom:"0.75rem",
        textAlign:"center"}}>
        These four you will use on every slide ahead.
      </div>
      {/* The union card is the one the challenge at the bottom of this
          slide checks, and its `col` paints a 1.32rem formula as well as
          its border. On `viol` that formula is 2.3:1 on the dark
          background while its three neighbours sit at 4.0 and 5.4, so the
          one card carrying the rule under test becomes the one card that
          cannot be read. `violT` is the same colour in light mode and the
          same hue in dark, and it is what the challenge below wears, so
          the claim and the check are one colour in both themes. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))",gap:"0.6rem"}}>
        {[
          {col:pal.sage,f:"P(A) + P(Aᶜ) = 1",n:"Complement",
           w:<>Turns a hard "at least one" into an easy "none". You used it on both of de Méré's bets.</>},
          {col:pal.violT,f:"P(A∪B) = P(A) + P(B) − P(A∩B)",n:"Union: A or B",
           w:<>Adding P(A)+P(B) counts the overlap twice. Subtract it once to correct.</>},
          {col:pal.warm,f:"P(A∩B) = P(A) · P(B|A)",n:"Intersection: A and B",
           w:<>For "and". When the two are independent, P(B|A) is just P(B) and you multiply straight across.</>},
          {col:pal.warm,f:"P(A|B) = P(A∩B) / P(B)",n:"Conditional",
           w:<>Restricts the sample space: instead of all of Ω, you now only look at the outcomes where B happened.</>},
        ].map(({col,f,n,w},i)=>(
          <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.08,type:"spring",stiffness:280}}
            style={{borderRadius:14,padding:"0.85rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{n}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.32rem",fontWeight:800,
              color:col,lineHeight:1.4,marginBottom:"0.3rem",wordBreak:"break-word"}}>{f}</div>
            {/* These four lines are what each formula MEANS, the part the
                reader is meant to carry, so they sit at the 1.15rem body
                floor rather than being the smallest text in the card. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>{w}</div>
          </motion.div>
        ))}
      </div>
    </div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"1.1rem"}}>
      {SYMS.map(({sym,col,name,short,lines},i)=>{
        const isOpen=open===i
        return<motion.div key={i} layout
          style={{borderRadius:16,overflow:"hidden",
            border:`2px solid ${isOpen?col:pal.bdr}`,
            boxShadow:isOpen?`0 8px 28px ${col}35`:"none",
            transition:"border-color 0.2s, box-shadow 0.25s"}}>

          {/* Header row */}
          <motion.button whileHover={!isOpen?{scale:1.008,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.035)"}:{}} whileTap={{scale:0.985}}
            onClick={()=>setOpen(isOpen?null:i)}
            style={{width:"100%",padding:"0.9rem 1.1rem",border:"none",cursor:"pointer",
              background:isOpen?(dark?`${col}18`:`${col}0c`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              display:"flex",alignItems:"center",gap:"1rem",textAlign:"left",
              transition:"background 0.2s"}}>

            {/* Symbol: the mathematical notation, front and centre */}
            <div style={{
              width:64,height:52,borderRadius:12,flexShrink:0,
              background:isOpen?col:(dark?`${col}25`:`${col}14`),
              display:"flex",alignItems:"center",justifyContent:"center",
              boxShadow:isOpen?`0 4px 18px ${col}55`:`0 1px 6px ${col}20`,
              transition:"all 0.22s"}}>
              <span style={{
                fontFamily:"'DM Mono',monospace",
                fontSize:sym.length>5?"1rem":sym.length>3?"1.15rem":"1.5rem",
                fontWeight:700,color:isOpen?"#fff":col,lineHeight:1,
                letterSpacing:"-0.01em"}}>
                {sym}
              </span>
            </div>

            <div style={{flex:1,minWidth:0}}>
              {/* Mathematical name, monospace and uppercase */}
              <div style={{
                fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                fontWeight:700,color:isOpen?col:pal.ink2,
                textTransform:"uppercase",letterSpacing:"0.09em",
                marginBottom:"0.28rem"}}>
                {name}
              </div>
              {/* One-line description at readable size */}
              <div style={{
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                fontWeight:isOpen?600:400,
                color:pal.ink,lineHeight:1.55}}>
                {short}
              </div>
            </div>

            <motion.div
              animate={{rotate:isOpen?90:0}}
              transition={{duration:0.2}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:isOpen?col:pal.bdr,flexShrink:0,fontWeight:700,lineHeight:1}}>
              ›
            </motion.div>
          </motion.button>

          {/* Expanded: the detailed explanation */}
          <AnimatePresence>
          {isOpen&&<motion.div
            initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}}
            exit={{height:0,opacity:0}} transition={{duration:0.25,ease:"easeInOut"}}>
            <div style={{
              padding:"1rem 1.1rem 1.1rem",
              background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.7)",
              borderTop:`1.5px solid ${col}25`}}>

              {/* Symbol displayed large: the notation as the hero */}
              <div style={{
                display:"flex",alignItems:"center",gap:"1rem",
                marginBottom:"0.9rem",
                padding:"0.75rem 1rem",borderRadius:12,
                background:dark?`${col}14`:`${col}09`,
                border:`1.5px solid ${col}35`}}>
                <div style={{
                  fontFamily:"'DM Mono',monospace",fontSize:"2.4rem",
                  fontWeight:800,color:col,lineHeight:1,flexShrink:0,
                  minWidth:70,textAlign:"center"}}>
                  {sym}
                </div>
                <div>
                  <div style={{
                    fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                    fontWeight:700,color:col,textTransform:"uppercase",
                    letterSpacing:"0.09em",marginBottom:"0.18rem"}}>
                    {name}
                  </div>
                  <div style={{
                    fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink,lineHeight:1.6,fontStyle:"italic"}}>
                    {short}
                  </div>
                </div>
              </div>

              {/* Lines: each one its own card */}
              <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
                {lines.map(({t,bold,col:lc},li)=>(
                  <div key={li} style={{
                    padding:"0.7rem 1rem",
                    borderRadius:11,
                    background:bold
                      ?(dark?`${lc||col}18`:`${lc||col}0c`)
                      :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.025)"),
                    borderLeft:`3px solid ${lc||col}${bold?"":"50"}`,
                    fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
                    fontSize:"1.15rem",
                    fontWeight:bold?700:400,
                    color:bold?(lc||col):pal.ink,
                    lineHeight:bold?1.7:1.9,
                    letterSpacing:bold?"-0.01em":"normal"}}>
                    {fixExp(t)}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>}
          </AnimatePresence>
        </motion.div>
      })}
    </div>

    {/* The prompt states the constraint the question turns on: the two events
        are not separate. */}
    {/* Flavour `prove`: the union card above makes a claim about double
        counting, and six faces is small enough to check that claim by hand
        rather than take it on trust. */}
    {/* The coachTip names the axis the three options disagree on. Naming the
        method (how many distinct faces win) repeats the hint underneath it
        almost word for word. */}
    {/* The whole challenge is the union thread, from the card that makes the
        claim to the explanation that settles it. With a violet prompt, taken
        from the union card above, and no `accent` on the MCQ itself, the
        banner, the border, the hint and the explanation fall back to the
        component default of warm, so one idea arrives painted in two colours
        and the warm half points at the intersection card, which is the wrong
        rule. It uses `violT` rather than `viol`: in light mode they are the
        same colour, and in dark mode `viol` is a 2.3:1 violet that the banner
        label and the hint button would wear as type. */}
    <MCQ dark={dark} topic="Union with an overlap" flavour="prove" accent={pal.violT}
      bridge="The union card up there claims that adding the two probabilities counts something twice. A die only has six faces, so you can check that claim by hand instead of taking the card's word for it."
      coachTip="All three answers count the same six faces. What they disagree about is what to do with the one face that satisfies both conditions at once."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.violT,lineHeight:1.25,marginBottom:"0.4rem",textAlign:"center"}}>
          P(even <span style={{color:pal.ink2}}>or</span> greater than 4)
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.55,marginBottom:"0.45rem",
          textAlign:"center"}}>
          one throw of a fair die, so Ω = {"{1, 2, 3, 4, 5, 6}"}
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          Careful: the two events are <b style={{color:pal.violT}}>not</b> separate.
        </div>
      </>}
      options={[
        // Option balance. All three options are a value plus the faces behind
        // it, and the working stays where it belongs, in the steps below. An
        // option that announces its own mistake ("without subtracting the
        // overlap") one line under a prompt warning that the two events are
        // not separate can be eliminated without looking at a die, and the
        // correct option must not be the only one carrying a count.
        "2/3, the faces {2,4,5,6}",
        "5/6, from 3/6 + 2/6",
        "1/2, the faces {2,4,6}",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.violT} steps={[
          <>Write the faces out: A = {"{2,4,6}"}, B = {"{5,6}"}. Their union A∪B = {"{2,4,5,6}"} is <strong>4</strong> distinct outcomes, so P = <strong>4/6 = 2/3</strong>.</>,
          <>The formula says exactly that: <strong>3/6 + 2/6 − 1/6 = 4/6</strong>. The 6 sits in both events, so it comes back out once.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.violT} label="Where 5/6 comes from">
          Adding blindly. That answer counts the 6 as though the die had two different sixes on it.
        </ExNote>
      </>}
      takeaway={<>You may add probabilities only when the two events cannot both happen. Look for a shared outcome first, every single time, because that one look is the whole difference between 2/3 and 5/6.</>}
      hint="Leave the formula alone. Write both events out as actual faces and count how many distinct ones would make you win. Now add the two set sizes and find where the two counts disagree."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Eight symbols, and only one of them is really a definition.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          Ω is the choice you make; everything else is forced once you have made it.
          Get Ω wrong and every formula on this slide will run perfectly and return
          the wrong number, which is why{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>naming Ω out loud</b> is the
          first move on every problem ahead, not a formality.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Ω first, always · P(A)=|A|/|Ω| · P(A)+P(Aᶜ)=1 · union subtracts the overlap · P(A|B) shrinks Ω to B"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function PROB_S3({next,dark}){
  const pal=P(dark)
  const[mode,setMode]=useState(null)   // null | 'indep' | 'dep'
  const[call,setCall]=useState(null)   // null | 'up' | 'same' | 'down', committed before either box opens
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Box: 3R 2B 4Y = 9 balls
  const BALLS=[
    {c:"#d44020",l:"R"},{c:"#d44020",l:"R"},{c:"#d44020",l:"R"},
    {c:"#3060c0",l:"B"},{c:"#3060c0",l:"B"},
    {c:"#c8a020",l:"Y"},{c:"#c8a020",l:"Y"},{c:"#c8a020",l:"Y"},{c:"#c8a020",l:"Y"},
  ]

  // With replacement (independent):
  //   P(A) = 3/9    P(B) = 4/9    P(B|A) = 4/9  ← same, A irrelevant
  // Without replacement (dependent):
  //   P(A) = 3/9    P(B) = 4/9    P(B|A) = 4/8  ← changed, A matters

  const BOX_FULL=[...BALLS]
  const BOX_AFTER=BALLS.filter((_,i)=>i!==0) // removed one red

  // `highlight` receives the index as well as the ball, so the
  // with-replacement branch can mark WHICH ball was just drawn. With only the
  // ball it has to pass a predicate that is false by construction, and the
  // caption there then reports a red ball drawn over a picture in which
  // nothing is.
  function BallGrid({balls,highlight,fade}){
    return<div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
      {balls.map((b,i)=>{
        const isHi=highlight&&highlight(b,i)
        const isFade=fade&&fade(b,i)
        return<motion.div key={i}
          animate={{opacity:isFade?0.18:1,scale:isFade?0.5:isHi?1.1:1}}
          transition={{type:"spring",stiffness:200,damping:20}}
          style={{width:36,height:36,borderRadius:8,flexShrink:0,
            background:b.c,display:"flex",alignItems:"center",
            justifyContent:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"0.85rem",fontWeight:700,color:"#fff",
            boxShadow:isHi?`0 0 14px ${b.c}80`:`0 2px 6px ${b.c}40`}}>
          {b.l}
        </motion.div>
      })}
    </div>
  }

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Everything here turns on one thing: does the first ball go back in the box, or not."},
    ]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Conditional Probability
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>
        One box, two draws.<br/>
        <span style={{color:pal.warmT}}>Does the first one tell you anything about the second?</span>
      </div>
    </motion.div>

    {/* Setup: the box and two events */}
    <div style={{borderRadius:14,padding:"0.9rem 1.1rem",marginBottom:"0.85rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1.5px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.55rem"}}>
        The setup
      </div>
      <div style={{marginBottom:"0.7rem"}}>
        <BallGrid balls={BOX_FULL}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
          color:pal.ink2,marginTop:"0.35rem"}}>
          <span style={{color:"#d44020",fontWeight:700}}>3 red</span>{"  "}
          <span style={{color:"#3060c0",fontWeight:700}}>2 blue</span>{"  "}
          <span style={{color:"#c8a020",fontWeight:700}}>4 yellow</span>{"  =  9 total"}
        </div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
        {[
          {label:"A",col:"#d44020",text:"first ball drawn is red",p:"P(A) = 3/9 = 1/3"},
          {label:"B",col:"#c8a020",text:"second ball drawn is yellow",p:"P(B) = 4/9 (before knowing anything)"},
        ].map(({label,col,text,p})=>(
          <div key={label} style={{display:"flex",alignItems:"center",gap:"0.65rem",
            padding:"0.45rem 0.7rem",borderRadius:9,
            background:dark?`${col}14`:`${col}09`,
            border:`1.5px solid ${col}40`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
              color:col,minWidth:22}}>{label}</div>
            <div style={{flex:1,fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink}}>{text}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              color:col,fontWeight:700,flexShrink:0,opacity:0.9}}>{p}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The core question */}
    {/* The question the whole slide answers carries hero weight instead of
        sitting as one line of a three line block. */}
    <div style={{marginBottom:"0.75rem",padding:"0.9rem 1rem",borderRadius:11,textAlign:"center",
      background:dark?`${pal.warm}12`:`${pal.warm}08`,
      border:`1.5px solid ${pal.warm}35`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:600,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.4rem"}}>
        A red ball comes out for A, then we draw again for B.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
        color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.015em"}}>
        Does knowing A change P(B)?
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
        fontWeight:600,color:pal.ink2,marginTop:"0.45rem"}}>
        It depends on one thing: is the first ball put back?
      </div>
      {/* The heading asks a question, so what follows it hands over to the
          reader's call rather than being the answer. */}
      {call===null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink,lineHeight:1.6,marginTop:"0.5rem",fontStyle:"italic"}}>
        Take the harder of the two cases first, and commit to an answer.
      </div>}
    </div>

    {/* The two buttons below ARE the answer to the heading above them: press
        one and the panel says whether knowing A moved P(B). The call is taken
        first, so something is committed and there is something to be wrong
        about. It is aimed at the exact slip this slide exists to correct: the
        yellow count does not change when a RED ball leaves, so "stays put" is
        the honest instinct and it is wrong. Three chips, one line, and the
        boxes stay shut until one of them is pressed. */}
    {call===null&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{borderRadius:14,padding:"0.95rem 1.05rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.4rem"}}>
        Your call, before either box opens
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.75rem"}}>
        The red ball is drawn and kept out. None of the{" "}
        <b style={{color:"#c8a020"}}>four yellows</b> was touched, and P(B) was{" "}
        <b style={{fontFamily:"'DM Mono',monospace",color:pal.viol}}>4/9</b>. Where does it go?
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem"}}>
        {[
          {v:"up",   t:"Up",        s:"above 4/9"},
          {v:"same", t:"Stays put", s:"still exactly 4/9"},
          {v:"down", t:"Down",      s:"below 4/9"},
        ].map(({v,t,s})=>(
          <motion.button key={v} whileHover={{y:-3,scale:1.03}} whileTap={{scale:0.96}}
            onClick={()=>setCall(v)}
            style={{padding:"0.7rem 0.8rem",borderRadius:12,cursor:"pointer",textAlign:"left",
              background:dark?`${pal.viol}18`:`${pal.viol}0c`,
              border:`2px solid ${pal.viol}70`,boxShadow:`0 2px 12px ${pal.viol}22`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:800,
              color:pal.viol,marginBottom:"0.12rem"}}>{t}</div>
            {/* "above 4/9", "still exactly 4/9" and "below 4/9" ARE the three
                answers on offer, so they sit at the body floor rather than
                below it under the one-word label. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
              lineHeight:1.4}}>{s}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>}

    {/* The call is about the box that is NOT refilled, so only the "keep it
        out" panel can settle it. Opening the other one first must not be told
        it was right or wrong about a case it is not looking at. */}
    {call!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{padding:"0.65rem 0.95rem",borderRadius:11,marginBottom:"0.85rem",
        borderLeft:`5px solid ${mode==="dep"?(call==="up"?pal.sage:pal.rust):pal.viol}`,
        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
      You said P(B) would{" "}
      <b style={{color:pal.viol,fontWeight:800}}>
        {call==="up"?"go up":call==="down"?"go down":"stay exactly where it was"}
      </b>.{" "}
      {mode===null
        ? "Open both boxes. Only one of them is the case you just called."
        : mode==="indep"
          ? "This is the other box, the one that gets refilled. Open \"keep it out\" when you want your call settled."
          : call==="up"
            ? "It does, to 4 out of 8. The yellows never moved; the denominator did."
            : "It goes up, to 4 out of 8. The yellows never moved, which is exactly why this one is easy to miss: the denominator did."}
    </motion.div>}

    {/* Mode selector */}
    {call!==null&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.85rem"}}>
      {[
        {val:"indep",emoji:"↩️",title:"Put it back",sub:"ball returns before second draw",col:pal.sage},
        {val:"dep",  emoji:"🚫",title:"Keep it out",sub:"ball stays out, box has 8 left",col:pal.warm},
      ].map(({val,emoji,title,sub,col})=>{
        const active=mode===val
        return<motion.button key={val}
          whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
          onClick={()=>setMode(val)}
          style={{padding:"0.85rem 0.9rem",borderRadius:13,
            cursor:"pointer",textAlign:"left",
            background:active?col:(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
            border:`2px solid ${active?col:pal.bdr}`,
            boxShadow:active?`0 4px 18px ${col}45`:"none",
            transition:"all 0.18s"}}>
          <div style={{fontSize:"1.4rem",marginBottom:"0.3rem"}}>{emoji}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
            color:active?"#fff":pal.ink,marginBottom:"0.15rem"}}>{title}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"0.98rem",
            color:active?"rgba(255,255,255,0.85)":pal.ink2,lineHeight:1.4}}>{sub}</div>
        </motion.button>
      })}
    </div>}

    {/* Result for chosen mode */}
    <AnimatePresence mode="wait">
    {mode==="indep"&&<motion.div key="indep"
      initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-10}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.sage}55`}}>

      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",
        borderBottom:`1px solid ${pal.sage}25`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
          color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          With replacement: the box resets
        </div>
      </div>

      <div style={{padding:"0.9rem 1.1rem",
        background:dark?"#060c08":"#f8fdf9"}}>

        {/* A happens */}
        <div style={{marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:"#d44020",fontWeight:700,marginBottom:"0.3rem"}}>
            A occurs: red ball drawn
          </div>
          <BallGrid balls={BOX_FULL} highlight={(_,i)=>i===0}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
            color:"#d44020",marginTop:"0.25rem",fontWeight:700}}>
            That red ball came out, and it goes straight back in
          </div>
        </div>

        {/* Box after */}
        <div style={{marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.3rem"}}>
            Box for second draw: unchanged, still 9 balls
          </div>
          <BallGrid balls={BOX_FULL} highlight={b=>b.l==="Y"}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.ink2,marginTop:"0.25rem"}}>
            <span style={{color:"#c8a020",fontWeight:700}}>4 yellow</span> out of 9, highlighted
          </div>
        </div>

        {/* The result */}
        <div style={{padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?`${pal.sage}18`:`${pal.sage}0c`,
          border:`2px solid ${pal.sage}50`}}>
          <div style={{display:"flex",alignItems:"center",gap:"1rem",marginBottom:"0.5rem"}}>
            <div style={{textAlign:"center",flexShrink:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:pal.sageT,lineHeight:1}}>4</div>
              <div style={{height:2,background:pal.sage,margin:"0.12rem 0"}}/>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:pal.ink2,lineHeight:1}}>9</div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                fontWeight:800,color:pal.sageT}}>P(B | A) = 4/9</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:pal.ink2,marginTop:"0.15rem"}}>same as P(B) = 4/9</div>
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.75,
            borderTop:`1px solid ${pal.sage}25`,paddingTop:"0.5rem"}}>
            <strong style={{color:pal.sageT}}>P(B|A) = P(B).</strong>{" "}
            Knowing A happened changed nothing about B.
            The box was reset, so A left no trace.
            These events are <strong style={{color:pal.sageT}}>independent</strong>.
          </div>
        </div>
      </div>
    </motion.div>}

    {mode==="dep"&&<motion.div key="dep"
      initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-10}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}55`}}>

      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.08)",
        borderBottom:`1px solid ${pal.warm}25`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          Without replacement: the box changed
        </div>
      </div>

      <div style={{padding:"0.9rem 1.1rem",
        background:dark?"#120a04":"#fffaf6"}}>

        {/* A happens */}
        <div style={{marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:"#d44020",fontWeight:700,marginBottom:"0.3rem"}}>
            A occurs: red ball drawn and kept out
          </div>
          <BallGrid balls={BOX_FULL} highlight={()=>false} fade={(_,i)=>i===0}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
            color:"#d44020",marginTop:"0.25rem",fontWeight:700}}>
            One red removed, box now has 8 balls
          </div>
        </div>

        {/* Box after */}
        <div style={{marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.3rem"}}>
            Box for second draw: 8 balls remain
          </div>
          <BallGrid balls={BOX_AFTER} highlight={b=>b.l==="Y"}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.ink2,marginTop:"0.25rem"}}>
            <span style={{color:"#d44020",fontWeight:700}}>2 red</span>{" "}
            <span style={{color:"#3060c0",fontWeight:700}}>2 blue</span>{" "}
            <span style={{color:"#c8a020",fontWeight:700}}>4 yellow</span>{" = 8 total"}
          </div>
        </div>

        {/* The result */}
        <div style={{padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?`${pal.warm}18`:`${pal.warm}0c`,
          border:`2px solid ${pal.warm}50`}}>
          <div style={{display:"flex",alignItems:"center",gap:"1rem",marginBottom:"0.5rem"}}>
            <div style={{textAlign:"center",flexShrink:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:pal.warmT,lineHeight:1}}>4</div>
              <div style={{height:2,background:pal.warm,margin:"0.12rem 0"}}/>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:pal.ink2,lineHeight:1}}>8</div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                fontWeight:800,color:pal.warmT}}>P(B | A) = 4/8 = 1/2</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                color:pal.rustT,marginTop:"0.15rem",fontWeight:700}}>
                ≠ P(B) = 4/9
              </div>
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.75,
            borderTop:`1px solid ${pal.warm}25`,paddingTop:"0.5rem"}}>
            <strong style={{color:pal.warmT}}>P(B|A) ≠ P(B).</strong>{" "}
            Knowing A happened changed P(B): from 4/9 to 4/8.
            The denominator shrank because A consumed a ball.
            A and B are <strong style={{color:pal.warmT}}>dependent</strong>,
            and P(B|A) is called the <strong style={{color:pal.warmT}}>conditional probability</strong> of B given A.
          </div>
        </div>

        {/* The formula */}
        <div style={{marginTop:"0.75rem",padding:"0.7rem 0.9rem",borderRadius:11,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
            color:pal.ink2,marginBottom:"0.35rem",textTransform:"uppercase",
            letterSpacing:"0.06em",fontWeight:700}}>
            The formula, always:
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
            fontWeight:800,color:pal.warmT,marginBottom:"0.25rem"}}>
            P(B | A) = P(A ∩ B) / P(A)
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>
            = (3/9 · 4/8) / (3/9) = 4/8 = 1/2  ✓
          </div>
        </div>
      </div>
    </motion.div>}
    </AnimatePresence>

    {/* Compare both */}
    {mode&&<div style={{padding:"0.7rem 0.9rem",borderRadius:11,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`,
      fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",lineHeight:1.7}}>
      <div style={{color:pal.sageT,fontWeight:700}}>with replacement:{"    "}
        P(B|A) = 4/9 = P(B){"  →  "}independent</div>
      <div style={{color:pal.warmT,fontWeight:700}}>without replacement: P(B|A) = 4/8 ≠ P(B){"  →  "}dependent</div>
    </div>}

    {/* P(B|A) = P(A∩B)/P(A) is not a new formula to learn: it is the
        counting fraction from slide zero with Ω replaced by A. Presented
        as new, which is how most textbooks do it, it is also why Bayes
        feels mysterious later. Saying it this way turns the rest of this
        module into one idea, and it is the diagnosis the intro slide
        promises. The second card handles the other half, that
        "independent" is a numerical condition and not a judgement about
        whether two things feel related. */}
    {mode&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.52rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.6rem"}}>
        Conditioning is not a new formula. It is a{" "}
        <span style={{color:pal.viol}}>smaller Ω</span>.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem",
        marginBottom:"0.8rem"}}>
        {[
          {tag:"Before",f:"P(B) = |B| / |Ω|",body:<>You divide by everything that could have happened. Nine balls.</>},
          {tag:"Given A",f:"P(B|A) = |A∩B| / |A|",body:<>You divide by everything still possible now that A is known. Eight balls.</>},
        ].map(({tag,f,body},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.viol}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.25rem"}}>{tag}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.viol,lineHeight:1.4,marginBottom:"0.25rem"}}>{f}</div>
            {/* "nine balls" against "eight balls" is the whole point of the
                pair of cards, so it sits at the body floor rather than being
                the smallest type in them. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
        Same fraction, same rule, new universe. Learning something{" "}
        <b style={{color:pal.viol,fontWeight:800}}>deletes outcomes from Ω</b>, and
        the numbers move because the denominator moved. Every surprise left in this
        module is a case where somebody forgot to delete them.
      </div>
      <div style={{borderTop:`1px solid ${pal.viol}44`,paddingTop:"0.8rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.3rem"}}>
          "Independent" is a calculation, not a feeling.
        </div>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          fontWeight:800,color:pal.sageT,padding:"0.45rem 0.6rem",borderRadius:10,
          background:pal.card,border:`1.5px solid ${pal.sage}`,marginBottom:"0.5rem"}}>
          A and B are independent exactly when P(A∩B) = P(A) · P(B)
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          Which is the same as saying P(B|A) = P(B), the line you just watched come
          true with replacement and fail without it. Two things can feel completely
          unrelated and still fail this test, and two things can feel connected and
          pass it. <b style={{color:pal.sageT,fontWeight:800}}>Check the numbers</b>,
          and never multiply probabilities on the strength of a hunch.
        </div>
      </div>
    </motion.div>}

    {/* The prompt is not a run-on, the constraint that matters is not
        buried mid-sentence, and the hint is a way of seeing the problem
        rather than a three step recipe. */}
    {/* Flavour `work`: the conditioning has just been demonstrated on the
        nine-ball box, and this is the first time the reader redraws a sample
        space with nobody drawing it for them. */}
    {/* The challenge, and with it the only Next button on this slide, is
        not gated on `mode==="dep"`: a reader who opened "Put it back" and
        not "Keep it out" would reach the bottom of the slide with no way
        forward and nothing saying why. The comparison strip above states
        BOTH outcomes whichever panel was opened, so either choice has
        seen what the question needs. The coachTip names the tension
        rather than walking the update itself (numerator stands,
        denominator moves), which is the answer and repeats the hint while
        giving it. */}
    {mode&&<MCQ dark={dark} topic="The denominator moved" flavour="work"
      bridge="Conditioning turned out to be the same counting fraction over a smaller universe. Here the drawn ball stays out, so that smaller universe is yours to work out."
      coachTip="Every option here has 3 on top and they still disagree. What is being tested is which pool of balls that 3 is now being measured against."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          A box of <span style={{color:"#d44020"}}>5 red</span> and{" "}
          <span style={{color:"#3060c0"}}>3 blue</span>
        </div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:pal.warm,
            padding:"0.3rem 0.85rem",borderRadius:999}}>one red drawn and kept out</span>
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          Now what is <b style={{color:pal.warmT}}>P(blue)</b> on the next draw?
        </div>
      </>}
      options={[
        // Option balance. Each option is a fraction plus the pool it was
        // measured against, so choosing between them means redrawing the box.
        // An option that describes its own error ("forgetting the total also
        // decreased") marks itself as wrong before any counting happens.
        "3/7, three blue out of the seven still in the box",
        "3/8, three blue out of the original eight",
        "3/5, three blue against the five reds",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="P(blue | first red) = 3/7"
          caption={<>After one red leaves, the box holds 4 red + 3 blue = <strong>7</strong>. The blue count never moved. The denominator did, and that is the whole update.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="What each wrong answer forgot">
          <strong>3/8</strong> updated nothing at all. <strong>3/5</strong> divided by the five reds you
          started with instead of by everything still in the box.
        </ExNote>
      </>}
      takeaway={<>When you condition, redraw the whole sample space, not only the part you were asked about. A number that never moved can still change the answer, because what it is divided by moved.</>}
      hint="Do not calculate. Picture the box with that red gone and count what is actually in it: the blue ones first, then everything. A fraction needs both numbers, so read both off the picture rather than off the question."
      onAnswer={v=>{if(v){setAns(true)}}}
    />}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* Two contrasted cases as two bordered cards, each in the colour it
          already wears above, rather than three <br/>-separated lines at one
          weight. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(235px,1fr))",gap:"0.6rem",
        marginBottom:"0.8rem"}}>
        {[
          {col:pal.sage,head:"Independent",f:"P(B|A) = P(B)",
           body:<>A leaves no trace on the box. You may multiply straight across.</>},
          {col:pal.warm,head:"Dependent",f:"P(B|A) ≠ P(B)",
           body:<>A changed the conditions for B, so B's probability has to be recomputed inside the new box.</>},
        ].map(({col,head,f,body},i)=>(
          <div key={i} style={{borderRadius:14,padding:"0.85rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
              color:col,lineHeight:1.35,marginBottom:"0.3rem"}}>{f}</div>
            {/* The independent against dependent contrast is carried by these
                two sentences, so they sit at the body floor. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(B|A)=P(A∩B)/P(A) · conditioning shrinks Ω · independent ⟺ P(A∩B)=P(A)P(B) · check, don't assume"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function PROB_S4({next,dark}){
  const pal=P(dark)
  const[prev,setPrev]=useState(0.01)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Quick-jump presets; the slider itself is the real control
  const PRESETS=[
    {emoji:"🦠",label:"rare, 1 in 100",val:0.01},
    {emoji:"🤧",label:"uncommon, 1 in 3",val:1/3},
    {emoji:"😷",label:"common, 7 in 10",val:0.70},
  ]
  const col=prev<0.25?pal.rust:prev<0.65?pal.warm:pal.sage
  const pop=1000
  const has=Math.round(pop*prev)
  const tp=Math.round(has*0.9)
  const fp=Math.round((pop-has)*0.09)
  const totalPos=tp+fp
  const posterior=totalPos>0?tp/totalPos:0
  const pA=prev
  const pB=0.9*pA+0.09*(1-pA)

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"The same positive test result means two wildly different things depending on how rare the disease is. This one took me a while."},
    ]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Bayes' Theorem
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        Your test came back positive.<br/>
        <span style={{color:pal.warmT}}>Now: what are the odds you are actually ill?</span>
      </div>
      {/* This slide opens by connecting itself to the one before it:
          conditioning is exactly what the reader has just finished doing, and
          what is new here is that the conditional you can measure runs the
          opposite way to the one you want. That is the sentence that makes
          Bayes inevitable rather than merely introduced. A general remark
          about updating beliefs connects to nothing. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.9rem"}}>
        You have just watched conditioning shrink Ω using a fact you were handed.
        Bayes is for the harder case, where the conditional you can{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>measure runs the wrong way
        round</b>. A laboratory can tell you how often the test fires when you are
        sick. What you actually need is how often you are sick when the test fires,
        and on the worked example below those two numbers are 90% and 9%.
      </div>
    </motion.div>

    {/* THE THEOREM, front and centre */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.warm}55`,
      boxShadow:dark?`0 8px 32px ${pal.warm}25`:`0 6px 22px ${pal.warm}15`}}>

      {/* Formula: big and immediate */}
      <div style={{padding:"1.2rem 1.3rem",
        background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff4ea,#ffe8cc)",
        borderBottom:`2px solid ${pal.warm}30`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.5rem"}}>
          Bayes' Theorem
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.2rem",fontWeight:800,
          color:pal.warmT,marginBottom:"0.4rem",letterSpacing:"-0.02em",lineHeight:1.2,
          wordBreak:"break-word"}}>
          P(A|B) = P(B|A) · P(A) / P(B)
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
          lineHeight:1.65}}>
          Read it as: <em>"the probability of A given B"</em> equals
          {" "}<em>"the probability of B given A"</em> times
          {" "}<em>"the probability of A"</em> divided by
          {" "}<em>"the probability of B."</em>
        </div>
      </div>

      {/* What each piece means, clean and spaced */}
      <div style={{background:dark?"#0e0804":"#fffbf7"}}>
        {[
          {sym:"P(A)",   col:pal.ink2,
           name:"Prior: your starting belief",
           explain:"What you believed about A before observing anything. How likely is A in general?"},
          {sym:"P(B|A)", col:pal.sage,
           name:"Likelihood: how well B explains A",
           explain:"If A is true, how probable is it to observe B? This connects the two events."},
          {sym:"P(B)",   col:pal.ink2,
           name:"Evidence: how common is B overall",
           explain:"How often does B happen, regardless of A? This is the normalising term."},
          {sym:"P(A|B)", col:pal.warm,
           name:"Posterior: your updated belief",
           explain:"What you now believe about A, after observing B. This is what you wanted to know."},
        ].map(({sym,col:tc,name,explain},i,arr)=>(
          <div key={sym} style={{display:"flex",gap:"0",
            borderBottom:i<arr.length-1?`1px solid ${pal.bdr}`:"none"}}>
            {/* Symbol column */}
            <div style={{width:96,flexShrink:0,padding:"1rem 0.9rem",
              display:"flex",flexDirection:"column",justifyContent:"center",alignItems:"center",
              borderRight:`1px solid ${pal.bdr}`,
              background:dark?`${tc}12`:`${tc}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",
                fontWeight:800,color:tc,textAlign:"center",lineHeight:1}}>{sym}</div>
            </div>
            {/* Content column */}
            <div style={{flex:1,padding:"1rem 1.1rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                fontWeight:700,color:tc,textTransform:"uppercase",
                letterSpacing:"0.08em",marginBottom:"0.3rem"}}>{name}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.75}}>{explain}</div>
            </div>
          </div>
        ))}
      </div>

      {/* The key idea */}
      <div style={{padding:"0.85rem 1.1rem",
        background:dark?`${pal.warm}12`:`${pal.warm}08`,
        borderTop:`1.5px solid ${pal.warm}30`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
          <strong style={{color:pal.warmT}}>In plain words:</strong>{" "}
          you start with a belief about A.
          You observe B. You ask: does B make A more or less likely?
          Bayes gives you the exact updated probability, not an approximation.
        </div>
      </div>
    </div>

    {/* THE APPLICATION, once the theorem is understood */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,
      color:pal.ink,lineHeight:1.4,marginBottom:"0.65rem"}}>
      Now apply it.
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${col}45`,
      boxShadow:dark?`0 6px 24px ${col}20`:`0 4px 16px ${col}12`}}>

      {/* Setup */}
      <div style={{padding:"0.85rem 1.1rem",
        background:dark?`${col}15`:`${col}0a`,
        borderBottom:`1.5px solid ${col}22`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"0.55rem"}}>
          A disease test is <strong style={{color:pal.sageT}}>90% accurate</strong>:
          if you're sick, it catches you 9 times in 10.
          But 9% of healthy people also test positive (false alarm).
          You test positive. How likely are you actually sick?{" "}
          <strong style={{color:pal.warmT}}>It depends on how common the disease is.</strong>
        </div>
        {/* Prevalence dial: drag it, and everything below tracks live */}
        <div style={{marginBottom:"0.6rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.4rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
              color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.06em"}}>
              how common is the disease?
            </span>
            <motion.span key={Math.round(prev*1000)} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,color:col}}>
              {(prev*100).toFixed(1)}%
            </motion.span>
          </div>
          <RangeSlider value={prev} min={0.005} max={0.9} step={0.005} onChange={setPrev} color={col} dark={dark}/>
        </div>
        {/* Scenario shortcuts */}
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {PRESETS.map(({emoji,label,val},i)=>{
            const on=Math.abs(prev-val)<0.004
            return<motion.button key={i} whileHover={!on?{scale:1.05,y:-1}:{}} whileTap={{scale:0.93}}
              onClick={()=>setPrev(val)}
              style={{padding:"0.34rem 0.7rem",borderRadius:9,
                cursor:"pointer",display:"flex",alignItems:"center",gap:"0.35rem",
                background:on?col:(dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)"),
                border:`1.5px solid ${on?col:pal.bdr}`,
                boxShadow:on?`0 2px 10px ${col}50`:"none",transition:"all 0.15s"}}>
              <span style={{fontSize:"0.85rem"}}>{emoji}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                fontWeight:on?700:500,color:on?"#fff":pal.ink}}>{label}</span>
            </motion.button>
          })}
        </div>
      </div>

      <div style={{padding:"0.9rem 1.1rem",background:dark?"#0e0804":"#fdfaf7"}}>
        <div>

          {/* Bayes applied step by step */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.85rem"}}>
            {[
              {sym:"P(A)",   val:`${(pA*100).toFixed(0)}%`,col:pal.ink2,
               note:`${(pA*100).toFixed(0)} in 100 have the disease. Prior.`},
              {sym:"P(B|A)", val:"90%",                   col:pal.sage,
               note:"test catches 90% of sick people. Likelihood."},
              {sym:"P(B)",   val:`${(pB*100).toFixed(1)}%`,col:pal.ink2,
               note:`${(0.9*pA*100).toFixed(1)}% sick test positive + ${(0.09*(1-pA)*100).toFixed(1)}% healthy test positive`},
              {sym:"P(A|B)", val:`${(posterior*100).toFixed(0)}%`,col:col,
               note:"probability you're sick, given the positive test. Posterior.",big:true},
            ].map(({sym,val,col:tc,note,big})=>(
              <div key={sym} style={{display:"flex",alignItems:"center",gap:"0.75rem",
                padding:`${big?"0.75":"0.55"}rem 0.9rem`,borderRadius:11,
                background:big?(dark?`${col}18`:`${col}0c`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                border:`${big?2:1}px solid ${tc}${big?"55":"20"}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                  fontSize:big?"1.15rem":"1.05rem",color:tc,minWidth:70,flexShrink:0}}>{sym} =</div>
                <motion.div key={val} initial={{scale:1.2,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                    fontSize:big?"2.4rem":"1.35rem",color:tc,flexShrink:0}}>{val}</motion.div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:big?pal.ink:pal.ink2,lineHeight:1.5}}>{note}</div>
              </div>
            ))}
          </div>

          {/* Dot grid */}
          <div style={{marginBottom:"0.55rem"}}>
            {/* These three counts ARE the "count people, not percentages"
                trick this slide hands over, they move live with the dial, and
                they sit above the smallest type in the playground. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,marginBottom:"0.35rem",display:"flex",gap:"1rem",flexWrap:"wrap"}}>
              <span><span style={{color:col,fontWeight:700}}>■</span> {tp} true positive</span>
              <span><span style={{color:"#c05030",fontWeight:700}}>■</span> {fp} false positive</span>
              <span><span style={{color:dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)",fontWeight:700}}>■</span> {pop-tp-fp} negative</span>
            </div>
            {/* Plain divs with a CSS transition, not framer-motion nodes.
                The prevalence dial fires on every pointermove, so a
                thousand motion nodes each running their own spring on
                `background` re-arm a thousand springs per frame and the
                grid stutters exactly while the reader is doing the one
                thing this playground asks. The transition repaints
                identically, keeps the staggered wave via transitionDelay,
                and costs nothing to drag. */}
            <div style={{display:"flex",flexWrap:"wrap",gap:2}}>
              {Array.from({length:pop},(_,i)=>{
                const isTP=i<tp
                const isFP=i>=has&&i<has+fp
                return<div key={i}
                  style={{width:8,height:8,borderRadius:2,flexShrink:0,
                    background:isTP?col:isFP?"#c05030":dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)",
                    transition:"background 0.3s ease",transitionDelay:`${(i*0.0002).toFixed(3)}s`}}/>
              })}
            </div>
          </div>

          {/* Insight */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.75,borderLeft:`3px solid ${col}`,paddingLeft:"0.75rem"}}>
            {posterior<0.25&&<>Out of {totalPos} positive results, only {tp} are real cases. The disease is so rare that false alarms ({fp}) outnumber real positives ({tp}). <strong style={{color:col}}>The prior dominates everything.</strong></>}
            {posterior>=0.25&&posterior<0.65&&<>Out of {totalPos} positives, {tp} are real. More balanced, and the test becomes useful at this prevalence. <strong style={{color:col}}>Prior and likelihood balance out.</strong></>}
            {posterior>=0.65&&<>Out of {totalPos} positives, {tp} are real. When the disease is common, most positives are genuine. <strong style={{color:col}}>High prior means high posterior.</strong></>}
          </div>
        </div>
      </div>
    </div>

    {/* The playground computes in whole people (the true and false positive
        counts in the grid above), which is the single most effective thing
        known about teaching Bayes. Named, it is portable: the next base rate
        problem can be done on a napkin without the theorem. The three lines
        below it are what the prevalence dial lets the reader change, what to
        watch, and what it proves. */}
    <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
        The trick that makes Bayes easy
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.6rem"}}>
        Stop using percentages. Count <span style={{color:pal.sageT}}>people</span>.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
        That is what the grid above is doing, and it is why the answer feels obvious
        there and impossible in the abstract. Imagine 1,000 people. Work out how many
        are sick, how many of those test positive, and how many healthy people test
        positive anyway. Then just look at the positives and ask{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>what fraction of them are actually
        sick</b>. No theorem, no division of conditionals, and it is exactly Bayes.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:"0.55rem"}}>
        {[
          {k:"Change",v:<>how common the disease is, from very rare to very common</>},
          {k:"Watch",v:<>the two bars of positives, and which one is longer</>},
          // The two figures quoted are the two presets the reader can press,
          // so the claim is checkable on the screen it is printed on. The
          // rare preset gives 9 true positives out of 98 and the common
          // preset gives 630/657. No setting of this dial produces 87%, and
          // the top of the slider gives 99%.
          {k:"It proves",v:<>the test never changed, yet the same positive result means 9% on the rare preset and 96% on the common one. The evidence alone was never the answer.</>},
        ].map(({k,v},i)=>(
          <div key={i} style={{borderRadius:11,padding:"0.6rem 0.8rem",background:pal.card,
            border:`1.5px solid ${i===2?pal.sage:pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",
              color:i===2?pal.sageT:pal.ink2,marginBottom:"0.2rem"}}>{k}</div>
            {/* The "it proves" line is the one the playground exists for, so
                it sits at the body floor. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.5}}>{v}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The hint points at the move. A stage direction telling the reader to
        move a slider and read the answer off the screen teaches nothing and
        defeats the question. */}
    {/* Flavour `trap`: two of the three options are numbers lifted straight
        off the prompt, which is the exact reflex the prevalence dial has been
        training the reader out of. */}
    {/* The coachTip names the axis the three options differ on. Saying
        that positives arrive from two separate groups is the method, and
        it is also the hint's opening sentence. */}
    <MCQ dark={dark} topic="Total probability" flavour="trap"
      bridge="Every time you moved that dial it silently rebuilt P(B) for you, and P(B) is the one piece of Bayes nobody ever works out by hand. The dial is gone now, so building it is your job."
      coachTip="All three answers are percentages about the same test and the same people. What separates them is which population each percentage is taken over."
      q={<>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.5rem",textAlign:"center"}}>
          A different disease, same test
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
          marginBottom:"0.6rem"}}>
          {[{n:"4%",t:"have it",c:pal.viol},{n:"90%",t:"of the sick test positive",c:pal.sage},
            {n:"9%",t:"of the healthy test positive",c:pal.warm}].map(({n,t,c})=>(
            <span key={t} style={{display:"inline-flex",alignItems:"baseline",gap:"0.4rem",
              padding:"0.35rem 0.8rem",borderRadius:999,background:pal.card,
              border:`1.5px solid ${c}`}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:c,fontWeight:800}}>{n}</b>
              <span style={{fontSize:"1rem",color:pal.ink2}}>{t}</span>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          What fraction of <b style={{color:pal.warmT}}>everybody</b> tests positive?
        </div>
      </>}
      options={[
        "12.24%, from 0.9×0.04 + 0.09×0.96",
        "90%, the same as test sensitivity",
        "4%, the same as prevalence",
      ]}
      correct={0}
      // The thousand people lead and the formula arrives afterwards as the
      // same count written in another notation, which is the order a slide
      // needs when its one lesson is to count people rather than percentages.
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Take 1,000 people. About <strong>40</strong> are sick, and <strong>36</strong> of those test positive.</>,
          <>Of the 960 healthy ones, <strong>86</strong> test positive anyway, which is the bigger of the two piles.</>,
          <>So <strong>122</strong> positives in 1,000, and most of them are not ill.</>,
        ]}/>
        <ExFormula dark={dark} accent={pal.warm} formula="P(B) = P(B|A)·P(A) + P(B|Aᶜ)·P(Aᶜ)"
          caption={<>That is the same count in percentages: <strong>0.9×0.04 + 0.09×0.96</strong> = 0.036 + 0.0864 = <strong>0.1224</strong> ≈ 12.24%. The two groups worked out apart and added, which is all the theorem ever says.</>}/>
      </>}
      takeaway={<>Split the population into the cases that can produce the outcome, work each one out on its own, and add. That splitting move is the law of total probability, and it is the denominator underneath every Bayes calculation.</>}
      hint="Positives arrive from two different groups and you need both of them. Take a thousand people. How many are sick and test positive, and how many are healthy and test positive anyway? Add those two and hold the total up against the thousand."
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The rule and its consequence are split, with the consequence given
          the weight it earns, rather than three flat lines at one weight for
          the module's most important single result. */}
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.4,marginBottom:"0.5rem",textAlign:"center",
          wordBreak:"break-word"}}>
          prior × likelihood ÷ evidence = posterior
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.5rem"}}>
          Start with what you believed, observe something, and update by exactly this
          much. Not more, not less.
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
          And the consequence worth carrying out of this module:{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>strong evidence about a rare thing
          is still weak evidence</b>. A 90% accurate test on a 1-in-100 disease leaves
          you far more likely healthy than sick, and no amount of confidence in the
          test changes that, because the prior was never part of the test.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(A|B)=P(B|A)·P(A)/P(B) · count people, not percentages · P(B) splits into sick + healthy · the prior never goes away"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function PROB_S5({next,dark}){
  const pal=P(dark)
  const[chosen,setChosen]=useState(null)
  const[revealed,setRevealed]=useState(false)
  const[running,setRunning]=useState(false)
  const[results,setResults]=useState([null,null,null]) // gains for each bet after sim
  const[trials,setTrials]=useState(0)
  const[ans,setAns]=useState(null)
  const ok=ans
  const timerRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  // Three bets, picked before the expected values are known. The expected
  // values are computed in one place, by the map below; a hand-written `ev`
  // on each row is overwritten by it and only looks authoritative. The
  // arithmetic those fields carried survives in the trailing comments.
  const BETS=[
    {id:"A", emoji:"🎲", cost:2, winProb:1/6,  winGain:10,
     title:"Roll a die. Win €10 on 6, lose €2 otherwise."},          // 10/6 − 10/6 = 0, fair
    {id:"B", emoji:"🎰", cost:2, winProb:0.5,  winGain:3,
     title:"Flip a coin. Win €3 on heads, lose €2 on tails."},       // 1.5 − 1 = +0.5, good
    {id:"C", emoji:"🎟️", cost:4, winProb:1/20, winGain:50,
     title:"Lottery ticket: win €50 with 1 in 20 chance, otherwise lose €4."}, // 2.5 − 3.8 = −1.3
  ]

  const BETS_FIXED=BETS.map(b=>({
    ...b,
    ev: b.winProb*b.winGain + (1-b.winProb)*(-b.cost),
  }))


  function runSim(){
    if(running)return
    setRunning(true)
    setTrials(0)
    setResults([null,null,null])
    let t=0, gains=[0,0,0]
    timerRef.current=setInterval(()=>{
      const batch=50
      for(let i=0;i<batch;i++){
        BETS_FIXED.forEach((b,bi)=>{
          if(Math.random()<b.winProb) gains[bi]+=b.winGain
          else gains[bi]-=b.cost
        })
      }
      t+=batch
      setTrials(t)
      setResults([...gains])
      if(t>=10000){
        clearInterval(timerRef.current)
        timerRef.current=null
        setRunning(false)
      }
    },60)
  }

  function reset(){
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    setChosen(null); setRevealed(false)
    setTrials(0); setResults([null,null,null]); setRunning(false)
  }

  const bet=chosen!==null?BETS_FIXED[chosen]:BETS_FIXED[0]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"One of these three quietly bleeds you dry, and it does not look any worse than the others."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Expected Value
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>
        Three bets on the table.<br/>
        <span style={{color:pal.warmT}}>Pick the one you would actually take.</span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.7rem"}}>
        One of them is genuinely good. One is roughly fair. One will eat you alive, slowly,
        and nothing on its face gives that away.
      </div>
      <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>
          Pick on instinct
        </span>
      </div>
    </motion.div>

    {/* Step 1: pick a bet */}
    {chosen===null&&<div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {BETS_FIXED.map(({id,emoji,title},i)=>(
        <motion.button key={id} whileHover={{scale:1.02,x:4}} whileTap={{scale:0.97}}
          onClick={()=>setChosen(i)}
          style={{padding:"0.9rem 1.1rem",borderRadius:14,cursor:"pointer",
            textAlign:"left",display:"flex",alignItems:"center",gap:"0.85rem",
            background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
            border:`2px solid ${pal.bdr}`,transition:"all 0.15s"}}>
          <span style={{fontSize:"1.5rem",flexShrink:0}}>{emoji}</span>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              fontWeight:700,color:pal.warmT,marginBottom:"0.12rem"}}>Bet {id}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.5}}>{title}</div>
          </div>
          <div style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
            fontSize:"1rem",color:pal.bdr,flexShrink:0}}>›</div>
        </motion.button>
      ))}
    </div>}

    {/* Step 2: reveal EV for all three */}
    {chosen!==null&&!revealed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{padding:"0.75rem 1rem",borderRadius:11,marginBottom:"0.75rem",
        background:dark?`${pal.warm}12`:`${pal.warm}08`,
        border:`1.5px solid ${pal.warm}35`,
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
        You picked <strong style={{color:pal.warmT}}>Bet {BETS_FIXED[chosen].id}</strong>:{" "}
        {BETS_FIXED[chosen].title}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,textAlign:"center",margin:"0.6rem 0 0.35rem",lineHeight:1.25}}>
          E[X] = Σ xᵢ · P(xᵢ)
        </div>
        <div style={{textAlign:"center",fontSize:"1.1rem",color:pal.ink2}}>
          Multiply each outcome by its probability, then sum.
        </div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
        {BETS_FIXED.map(({id,emoji,title,winProb,winGain,cost,ev},i)=>{
          const isChosen=i===chosen
          const evPos=ev>0.01,evNeg=ev<-0.01
          const evCol=evPos?pal.sage:evNeg?pal.rust:pal.ink2
          const[tagBg,tagLabel]= evPos
            ?[`${pal.sage}18`,"✓ POSITIVE, GOOD BET"]
            :evNeg
            ?[`${pal.rust}1f`,"✗ NEGATIVE, HOUSE WINS"]
            :[dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)","≈ FAIR GAME"]
          const insight= evPos
            ?"Play this forever and you profit. The Law of Large Numbers guarantees it, not hope."
            :evNeg
            ?"The house extracts €1.30 from you per play on average. Feeling lucky? The math doesn't care."
            :"Neither side has an edge. Your expected result after any number of plays is exactly zero."
          const formula=`${winProb===1/6?"1/6":winProb===0.5?"1/2":"1/20"} × €${winGain} + ${(1-winProb)===5/6?"5/6":(1-winProb)===0.5?"1/2":"19/20"} × (−€${cost})`

          return<div key={id} style={{padding:"0.85rem 1rem",borderRadius:13,
            background:isChosen?(dark?`${pal.warm}12`:`${pal.warm}07`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
            border:`2px solid ${isChosen?pal.warm:evCol}35`,
            borderLeft:`4px solid ${evCol}`}}>

            {/* Header */}
            <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
              <span style={{fontSize:"1.2rem",flexShrink:0}}>{emoji}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                fontWeight:800,color:isChosen?pal.warmT:pal.ink}}>
                Bet {id}
              </span>
              {isChosen&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                fontWeight:700,color:"#fff",background:pal.warm,
                padding:"0.1rem 0.45rem",borderRadius:5}}>your pick</span>}
              {/* Verdict badge, right */}
              <div style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
                fontSize:"0.85rem",fontWeight:700,color:evCol,
                background:tagBg,padding:"0.22rem 0.55rem",borderRadius:6,
                letterSpacing:"0.04em",flexShrink:0}}>
                {tagLabel}
              </div>
            </div>

            {/* Scenario description */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>{title}</div>

            {/* Formula */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:pal.ink2,marginBottom:"0.4rem",
              padding:"0.35rem 0.6rem",borderRadius:7,
              background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
              E[X] = {formula}
            </div>

            {/* Result and insight side by side */}
            <div style={{display:"flex",alignItems:"flex-start",gap:"0.75rem"}}>
              <div style={{flexShrink:0,textAlign:"center",
                padding:"0.4rem 0.7rem",borderRadius:9,
                background:`${evCol}14`,border:`1.5px solid ${evCol}35`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                  fontWeight:800,color:evCol,lineHeight:1.1}}>
                  {ev>0?"+":""}{ev.toFixed(2)}€
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
                  color:pal.ink2,marginTop:"0.15rem"}}>per play</div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.65,flex:1,
                borderLeft:`2px solid ${evCol}40`,paddingLeft:"0.65rem"}}>
                <span style={{color:evCol,fontWeight:700}}>
                  {evPos?"Good bet. ":evNeg?"Bad bet. ":"Fair game. "}
                </span>
                {insight}
              </div>
            </div>
          </div>
        })}
      </div>
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>setRevealed(true)}
        style={{width:"100%",padding:"0.7rem",borderRadius:11,border:"none",
          background:pal.warm,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`}}>
        {/* The button label names the action the button performs, rather than
            promising what the reader will feel afterwards. */}
        Run 10,000 plays →
      </motion.button>
    </motion.div>}

    {/* Step 3: simulation, all 3 bets in parallel */}
    {revealed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{marginBottom:"0.9rem"}}>

      {/* Header */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
        marginBottom:"0.65rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
          fontWeight:700,color:pal.warmT}}>
          {trials===0?"run all 3 bets simultaneously":
           trials>=10000?"10,000 plays, converged ✓":
           `${trials.toLocaleString()} plays running…`}
        </div>
        {trials>0&&trials<10000&&<div style={{display:"flex",gap:4}}>
          {[0,1,2].map(i=>(
            <motion.div key={i}
              animate={{width:i===Math.floor(trials/3334)?20:12,
                background:i===Math.floor(trials/3334)?pal.warm:`${pal.warm}40`}}
              style={{height:4,borderRadius:2}}/>
          ))}
        </div>}
      </div>

      {/* 3 bet cards side by side */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.85rem"}}>
        {BETS_FIXED.map(({id,emoji,ev,winProb,winGain,cost},i)=>{
          const isChosen=chosen===i
          const gain=results[i]
          const avg=gain!==null&&trials>0?gain/trials:null
          const evPos=ev>0.01,evNeg=ev<-0.01
          const evCol=evPos?pal.sage:evNeg?pal.rust:pal.ink2
          const gap=avg!==null?avg-ev:null
          const converged=gap!==null&&Math.abs(gap)<0.2

          return<div key={id} style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${isChosen?pal.warm:evCol}40`,
            boxShadow:isChosen?`0 4px 16px ${pal.warm}28`:"none"}}>

            {/* Bet label row */}
            <div style={{display:"flex",alignItems:"center",gap:"0.6rem",
              padding:"0.6rem 0.9rem",
              background:isChosen?(dark?`${pal.warm}15`:`${pal.warm}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              borderBottom:`1px solid ${evCol}20`}}>
              <span style={{fontSize:"1.1rem"}}>{emoji}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                fontWeight:800,color:isChosen?pal.warmT:pal.ink}}>
                Bet {id}{isChosen&&<span style={{fontFamily:"'DM Mono',monospace",
                  fontSize:"0.88rem",fontWeight:500,color:pal.warmT,
                  marginLeft:"0.4rem"}}>← your pick</span>}
              </span>
              <span style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
                fontSize:"1rem",fontWeight:700,color:evCol,
                padding:"0.15rem 0.5rem",borderRadius:5,background:`${evCol}15`}}>
                E[X] = {ev>0?"+":""}{ev.toFixed(2)}€
              </span>
            </div>

            {/* Results row */}
            <div style={{padding:"0.65rem 0.9rem",
              background:dark?"#0c0806":"#fffbf7",
              display:"flex",alignItems:"center",gap:"1rem"}}>

              {/* Total gain */}
              <div style={{flex:1}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                  color:pal.ink2,marginBottom:"0.15rem",textTransform:"uppercase",
                  letterSpacing:"0.06em"}}>total after {trials>0?trials.toLocaleString():"0"} plays</div>
                <motion.div key={gain===null?-1:Math.floor((gain||0)/100)}
                  initial={{scale:1.08}} animate={{scale:1}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",
                    fontWeight:800,lineHeight:1.1,
                    color:gain===null?pal.bdr:(gain||0)>5?pal.sageT:(gain||0)<-5?pal.rustT:pal.ink2}}>
                  {gain===null?"·":`${(gain||0)>=0?"+€":"-€"}${Math.abs(gain||0).toLocaleString()}`}
                </motion.div>
              </div>

              {/* Average against theory */}
              <div style={{textAlign:"right",flexShrink:0}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                  color:pal.ink2,marginBottom:"0.15rem",textTransform:"uppercase",
                  letterSpacing:"0.06em"}}>avg / play</div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.4rem",justifyContent:"flex-end"}}>
                  <motion.div key={avg===null?-1:Math.floor((avg||0)*100)}
                    initial={{scale:1.08}} animate={{scale:1}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",
                      fontWeight:800,
                      color:avg===null?pal.bdr:avg>0.05?pal.sageT:avg<-0.05?pal.rustT:pal.ink2}}>
                    {avg===null?"·":`${avg>0?"+":""}${avg.toFixed(2)}€`}
                  </motion.div>
                  {converged&&<span style={{fontFamily:"'DM Mono',monospace",
                    fontSize:"0.88rem",fontWeight:700,color:pal.sageT}}>≈ E[X]</span>}
                </div>
              </div>
            </div>

            {/* Mini progress bar */}
            {trials>0&&<div style={{height:4,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
              <motion.div animate={{width:`${Math.min(trials/10000,1)*100}%`,
                background:converged?pal.sage:evCol}}
                transition={{duration:0.25}}
                style={{height:"100%"}}/>
            </div>}
          </div>
        })}
      </div>

      {/* Narrative */}
      {trials>0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        fontStyle:"italic",color:pal.ink,lineHeight:1.7,
        borderLeft:`3px solid ${trials>=10000?pal.sage:pal.warm}50`,
        paddingLeft:"0.75rem",marginBottom:"0.85rem"}}>
        {trials<2000?"Noisy so far. The averages are still jumping about, and this is what randomness actually looks like from inside it.":
         trials<6000?"The gaps are closing. Each bet is drifting toward its own E[X] and staying there.":
         trials<10000?"Almost there. Bet C's total keeps sinking while Bet B's climbs, and neither of them has changed its mind once.":
         "Done. Three bets, three E[X] values, three long-run fates, and every one of them was readable from a single line of arithmetic before the first trial ran."}
      </div>}

      {/* Buttons */}
      <div style={{display:"flex",gap:"0.5rem"}}>
        <motion.button whileHover={{scale:1.04,y:-2}} whileTap={{scale:0.95}}
          onClick={runSim} disabled={running||trials>=10000}
          style={{flex:1,padding:"0.68rem",borderRadius:11,border:"none",
            cursor:running||trials>=10000?"default":"pointer",
            background:running||trials>=10000?`${pal.warm}50`:pal.warm,
            color:"#fff",fontFamily:"'DM Mono',monospace",
            fontSize:"0.92rem",fontWeight:700,
            boxShadow:running?"none":`0 4px 16px ${pal.warm}50`}}>
          {running?"running all 3…":trials===0?"▶  run 10,000 plays, all 3 bets":
           trials>=10000?"✓  completed":"▶  run again"}
        </motion.button>
        <motion.button whileHover={{scale:1.04,borderColor:pal.warm,color:pal.warmT}} whileTap={{scale:0.95}} onClick={reset}
          style={{padding:"0.68rem 1.1rem",borderRadius:11,
            border:`1.5px solid ${pal.bdr}`,background:"none",
            cursor:"pointer",fontFamily:"'DM Mono',monospace",
            fontSize:"0.85rem",color:pal.ink2}}>
          ↺ reset
        </motion.button>
      </div>
    </motion.div>}

    {/* Punchline, always visible after the reveal */}
    {revealed&&<div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
        Casinos don't gamble. They run <strong style={{color:pal.warmT}}>millions of plays</strong> of games
        where E[X] {"<"} 0 for the player, and the Law of Large Numbers guarantees they profit:
        never on a single hand, always in the long run.
        Every lottery, every insurance policy, every casino game is the same idea,
        selling a negative-EV product to people who feel the thrill, not the math.
      </div>
    </div>}

    {/* Two things a strong student's notes need, which a defined, simulated
        and applied E[X] still leaves out: that the expected value is
        frequently a number that can never actually be received, and that
        expectation ADDS whatever the pieces are, which is the one property
        that turns genuinely hard problems into one-line answers and that
        school books mention, if at all, in a footnote. */}
    {revealed&&<div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.3rem"}}>
        The expected value is often an <span style={{color:pal.viol}}>impossible</span> outcome.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.9rem"}}>
        {/* Bet C's E[X] is the one the card further up this slide
            computes, −€1.30 from (1/20)·50 + (19/20)·(−4). The point
            survives either number, but the slide must not disagree with
            itself about which one it is. */}
        A die has E[X] = 3.5 and no face reading 3.5. Bet C loses you €1.30 a play
        and there is no play on which you lose exactly €1.30. E[X] is the{" "}
        <b style={{color:pal.viol,fontWeight:800}}>centre of gravity</b> of the
        outcomes, not a prediction of any one of them, which is why it is
        meaningless for a single bet and decisive across ten thousand.
      </div>
      <div style={{borderTop:`1px solid ${pal.viol}44`,paddingTop:"0.85rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.3rem"}}>
          The property that does the real work
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.9rem",
          fontWeight:800,color:pal.viol,lineHeight:1.25,marginBottom:"0.45rem"}}>
          E[X + Y] = E[X] + E[Y]
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.75rem"}}>
          Always. Whether or not X and Y have anything to do with each other, whether
          or not they are independent, whether or not their joint behaviour is
          anything you could write down. Almost nothing else in probability is that
          generous, and it means you can break a{" "}
          <b style={{color:pal.viol,fontWeight:800}}>tangled total into simple
          pieces</b>, average each piece on its own, and add.
        </div>
        <div style={{borderRadius:12,padding:"0.8rem 0.9rem",background:pal.card,
          border:`1.5px solid ${pal.viol}66`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
            letterSpacing:"0.06em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.25rem"}}>
            What that buys you
          </div>
          <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.65}}>
            A hundred people throw their hats in a pile and each takes one at random.
            How many get their own hat back, on average? Whether one person succeeds
            is hopelessly tangled with whether the others did. But each person has a
            1/100 chance on their own, and expectation adds regardless, so the answer
            is <b style={{color:pal.viol,fontWeight:800}}>100 × 1/100 = 1</b>. One
            person, on average. For a thousand people, still one. That calculation is
            genuinely hard any other way, and it took one line.
          </div>
        </div>
      </div>
    </div>}

    {/* The hint points at the move. Restating the formula with the variables
        renamed is not a hint. */}
    {/* Flavour `work`: the three bets have been simulated to convergence, so
        this is the first E[X] the reader computes with no simulation standing
        behind it to confirm the answer. */}
    {/* The coachTip names the tension the reader has to resolve and
        settles none of it. Walking through the losing row and saying it
        belongs in the sum is the work itself, and is also the hint's
        second sentence. */}
    {/* The challenge is gated on `revealed`, not on a trial count. It
        carries the only Next button on the slide, so a gate of
        `trials>=10000` leaves a reader who read the three E[X] cards and
        did not sit through a twelve second simulation at the bottom with
        no way forward and nothing saying why. `revealed` is the honest
        condition, since that is when the expected values are on screen,
        and the bridge asserts no play count that may not have happened. */}
    {revealed&&<MCQ dark={dark} topic="Both outcomes, both signs" flavour="work"
      bridge="You have the expected value of all three bets, each reached by adding up what every outcome is worth. Here is a fourth ticket with no card and no simulation behind it."
      coachTip="A prize fifty times the ticket price and a one-in-a-hundred chance of collecting it pull in opposite directions."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.5rem",textAlign:"center"}}>
          A <span style={{color:pal.warmT}}>€2</span> ticket that pays{" "}
          <span style={{color:pal.sageT}}>€100</span>
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
          marginBottom:"0.55rem"}}>
          {["win with probability 1/100","otherwise nothing at all"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          What is <b style={{color:pal.warmT}}>E[X]</b> per ticket?
        </div>
      </>}
      options={[
        // Option balance. Three parallel per-ticket figures, so the decision
        // is about the sign of the sum rather than about which line looks as
        // though it did the work. One option carrying the whole computation
        // while the other two are short clauses, one of them a joke nobody
        // would pick, gives itself away.
        "About −€1 per ticket",
        "About +€1 per ticket",
        "About €0 per ticket, a fair game",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          {term:"1 in 100", does:"Pays €100", note:<>(1/100)×€100, worth <strong>€1</strong> to the average</>, color:pal.sageT},
          {term:"99 in 100", does:"Costs €2", note:<>(99/100)×(−€2), worth <strong>−€1.98</strong> to the average</>},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Where the +€1 answer comes from">
          Reading only the winning row and forgetting that the other 99 rows each cost you €2. Add
          both and E[X] = <strong>€1 − €1.98 = −€0.98</strong>: almost a euro lost on every ticket,
          and at scale that difference is what the house keeps.
        </ExNote>
      </>}
      takeaway={<>Every outcome goes in the sum, including the dull one where nothing happens. The losing branch is usually where the whole answer lives, for the simple reason that it is the branch you take most often.</>}
      hint="Build the table before you compute anything, and make sure it has a row for losing. Then check the rows add to 1. If they do not, an outcome is missing, and the missing one is almost always the one that decides the sign."
      onAnswer={v=>{if(v){setAns(true)}}}
    />}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          E[X] is a verdict on the strategy, never on the play.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          <b style={{color:pal.sageT,fontWeight:800}}>Reach for it</b> whenever you are
          choosing between repeatable options: which bet, which insurance policy,
          which of two business decisions you will make a thousand times. Positive
          means profit over many plays, negative means loss, and a single result tells
          you nothing either way.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="E[X]=Σxᵢ·P(xᵢ) · every outcome gets a row · E[X] need not be attainable · E[X+Y]=E[X]+E[Y], always"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function PROB_S6({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)  // 0=concept, 1=build, 2=explore
  const[k,setK]=useState(3)        // chosen k for phase 1
  const[n,setN]=useState(5)
  const[p,setP]=useState(0.7)
  const[runs,setRuns]=useState([])
  const[lastShots,setLastShots]=useState([])
  const[running,setRunning]=useState(false)
  const[seq,setSeq]=useState([true,true,true,false,false])   // step-0 build-your-sequence toggle
  const[showArrangements,setShowArrangements]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  const timerRef=useRef(null)
  const tabContentRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  function C(n,k){
    if(k<0||k>n)return 0
    let r=1
    for(let i=0;i<k;i++) r=r*(n-i)/(i+1)
    return Math.round(r)
  }
  function binom(kk,nn,pp){ return C(nn,kk)*Math.pow(pp,kk)*Math.pow(1-pp,nn-kk) }

  function runMany(total){
    if(running)return
    setRunning(true)
    let added=0
    timerRef.current=setInterval(()=>{
      const batch=Math.min(25,total-added)
      // The batch is rolled here, once, and the updater only appends. A state
      // updater has to be a pure function of the previous state: React is
      // free to call it more than once, and does in StrictMode, so rolling
      // inside the setRuns updater rolls a fresh set of shots per extra call
      // and the "last experiment" panel then shows five shots that are not
      // the run counted in the histogram beside it.
      const rolled=Array.from({length:batch},()=>Array.from({length:n},()=>Math.random()<p))
      const lastS=rolled.length>0?rolled[rolled.length-1]:[]
      setRuns(r=>[...r,...rolled.map(sh=>sh.filter(Boolean).length)])
      setLastShots(lastS)
      added+=batch
      if(added>=total){
        clearInterval(timerRef.current)
        timerRef.current=null
        setRunning(false)
      }
    },50)
  }

  const freq=Array.from({length:n+1},(_,kk)=>runs.filter(r=>r===kk).length)
  const maxFreq=Math.max(...freq,1)
  const maxTheo=Math.max(...Array.from({length:n+1},(_,kk)=>binom(kk,n,p)))
  const showTheo=runs.length>=30

  // Build sequences for chosen k: all C(n,k) of them
  function allCombos(n,k){
    const result=[]
    function gen(start,chosen){
      if(chosen.length===k){result.push([...chosen]);return}
      for(let i=start;i<=n-(k-chosen.length);i++) gen(i+1,[...chosen,i])
    }
    gen(0,[])
    return result
  }
  const combos=C(n,k)<=20?allCombos(n,k):null
  const seqProb=Math.pow(p,k)*Math.pow(1-p,n-k)
  const totalProb=binom(k,n,p)

  // step-0 build-your-sequence derived values (fixed scenario: n=5, p=0.7)
  const buildK=seq.filter(Boolean).length
  const buildSeqProb=Math.pow(0.7,buildK)*Math.pow(0.3,5-buildK)
  const buildCount=C(5,buildK)

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Tap out one sequence of flips and the whole binomial formula just falls out of it. Watch."},
    ]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Binomial Distribution
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem"}}>
        Ten flips. Exactly seven heads.<br/>
        <span style={{color:pal.warmT}}>Say the odds out loud before you scroll.</span>
      </div>
      {/* The formula the whole slide derives appears at hero size up
          front, colour keyed to the three pieces the derivation cards
          below build one at a time. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.1rem",fontWeight:800,
        lineHeight:1.25,marginBottom:"0.8rem",textAlign:"center",letterSpacing:"-0.02em",
        wordBreak:"break-word"}}>
        <span style={{color:pal.ink}}>P(X=k) = </span>
        <span style={{color:pal.sageT}}>C(n,k)</span>
        <span style={{color:pal.viol}}> pᵏ</span>
        <span style={{color:pal.warmT}}> (1−p)ⁿ⁻ᵏ</span>
      </div>

      {/* Three concrete rows: what the question really is */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.85rem"}}>
        {[
          {icon:"🎯",text:"n = number of trials. Always the same experiment, repeated independently."},
          {icon:"📊",text:"p = probability of success on each trial. Fixed, doesn't change between trials."},
          {icon:"❓",text:"P(X = k) = probability of getting exactly k successes out of n."},
        ].map(({icon,text},i)=>(
          <div key={i} style={{display:"flex",alignItems:"flex-start",gap:"0.75rem",
            padding:"0.65rem 0.9rem",borderRadius:11,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1px solid ${pal.bdr}`}}>
            <span style={{fontSize:"1.1rem",flexShrink:0,marginTop:"0.05rem"}}>{icon}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.7}}>{text}</span>
          </div>
        ))}
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.85,borderLeft:`3px solid ${pal.warm}`,paddingLeft:"0.85rem",
        marginBottom:"0.9rem"}}>
        That formula is never memorized, it is <strong style={{color:pal.warmT}}>derived</strong>
        from two ideas: the probability of one sequence, and how many sequences exist.
      </div>
    </motion.div>

    {/* Tab navigator */}
    <div style={{display:"flex",gap:"0.3rem",marginBottom:"0.9rem"}}>
      {[
        {i:0,label:"① Where the formula comes from"},
        {i:1,label:"② Build P(X=k) step by step"},
        {i:2,label:"③ See the full distribution"},
      ].map(({i,label})=>{
        const on=step===i
        const locked=i>0&&step<i
        return<motion.button key={i} whileTap={!locked?{scale:0.96}:{}}
          onClick={()=>{if(!locked){setStep(i);setTimeout(()=>{if(tabContentRef.current){tabContentRef.current.scrollIntoView({behavior:"smooth",block:"start"})}},50)}}}
          style={{flex:1,padding:"0.7rem 0.5rem",borderRadius:11,
            cursor:locked?"default":"pointer",textAlign:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:on?700:500,
            background:on?pal.warm:(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"),
            color:on?"#fff":locked?(dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"):pal.ink,
            border:`1.5px solid ${on?pal.warm:pal.bdr}`,
            boxShadow:on?`0 3px 12px ${pal.warm}50`:"none",
            transition:"all 0.15s",lineHeight:1.4}}>
          {label}
        </motion.button>
      })}
    </div>

    <div ref={tabContentRef}/>
    {/* STEP 0: where the formula comes from */}
    {step===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* Context */}
      <div style={{padding:"0.9rem 1.1rem",borderRadius:13,marginBottom:"0.85rem",
        background:dark?`${pal.warm}12`:`${pal.warm}08`,
        border:`2px solid ${pal.warm}40`,borderLeft:`5px solid ${pal.warm}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.3rem"}}>
          Fixed scenario
        </div>
        {/* This is the scenario every card on the tab refers back to, so it
            sits at the 1.15rem body floor. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:700,
          color:pal.ink,lineHeight:1.65}}>
          A basketball player makes{" "}
          <strong style={{color:pal.warmT}}>p = 70%</strong> of free throws.
          She shoots <strong style={{color:pal.warmT}}>n = 5</strong> times.
          What is P(exactly <strong style={{color:pal.warmT}}>k = 3</strong> successes)?
        </div>
      </div>

      {/* Card 1: build a sequence yourself */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.65rem",
        border:`2px solid ${pal.viol}45`}}>
        <div style={{padding:"0.7rem 1.05rem",
          background:dark?`${pal.viol}22`:`${pal.viol}10`,
          borderBottom:`1.5px solid ${pal.viol}25`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <div style={{width:28,height:28,borderRadius:7,
            background:pal.viol,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:"#fff",
            flexShrink:0}}>①</div>
          {/* The numeral lives in the badge only. In the badge AND at the
              front of the label, all three cards read "① ① Build any
              sequence". */}
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            color:pal.viol,fontSize:"1.05rem"}}>Build any sequence</div>
        </div>
        <div style={{padding:"0.9rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
          {/* The teaching sentence starts on the mathematics. The
              instruction to tap a shot to flip hit or miss is a pill on
              the control, since the coloured squares and their hover lift
              already say it. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.6rem"}}>
            Every shot is <strong style={{color:pal.viol}}>independent</strong>,
            so the probability of the exact sequence you build is just the product of each shot's chance.
          </div>
          <div style={{marginBottom:"0.6rem"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.viol,
              background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
              borderRadius:20,padding:"0.32rem 0.85rem"}}>
              <motion.span animate={{scale:[1,1.25,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block"}}>✓</motion.span>
              Tap to flip
            </span>
          </div>
          {/* Tappable sequence */}
          <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
            {seq.map((hit,i)=>(
              <motion.button key={i} whileHover={{scale:1.08,y:-2}} whileTap={{scale:0.9}}
                onClick={()=>setSeq(s=>s.map((v,j)=>j===i?!v:v))}
                style={{width:58,height:58,borderRadius:13,border:"none",cursor:"pointer",
                  background:hit?pal.sage:pal.rust,
                  display:"flex",alignItems:"center",justifyContent:"center",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:700,color:"#fff",
                  boxShadow:hit?`0 3px 14px ${pal.sage}55`:`0 3px 14px ${pal.rust}55`}}>
                {hit?"✓":"✗"}
              </motion.button>
            ))}
          </div>
          {/* Live product */}
          <motion.div key={seq.join("")} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 1rem",borderRadius:11,marginBottom:"0.65rem",
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1.5px solid ${pal.viol}30`}}>
            {/* This product recomputes under the reader's finger as the
                sequence is tapped, which makes it a live value, so it is not
                the smallest thing in the card that exists to show it. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",
              color:pal.ink,lineHeight:1.9}}>
              {seq.map((hit,i)=>(
                <span key={i}>
                  <span style={{color:hit?pal.sageT:pal.rustT,fontWeight:700}}>{hit?"0.7":"0.3"}</span>
                  {i<seq.length-1?" × ":""}
                </span>
              ))}
              {" = "}
              {/* The exponents are real <sup> elements. As plain JSX
                  children next to the base this prints "p3×(1−p)2", so
                  the one place on the slide where the general form is
                  named renders as a pair of two digit numbers. The live
                  values keep matching the notation as the sequence is
                  tapped. */}
              <span style={{color:pal.viol,fontWeight:700}}>
                p<sup>{buildK}</sup>×(1−p)<sup>{5-buildK}</sup> = {buildSeqProb.toFixed(4)}
              </span>
            </div>
          </motion.div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.75,fontStyle:"italic"}}>
            This sequence has {buildK} hit{buildK!==1?"s":""}. Rearrange the ✓s and ✗s however you like:
            every arrangement with exactly {buildK} hit{buildK!==1?"s":""} and {5-buildK} miss{5-buildK!==1?"es":""} shares this exact probability, because order never changes the product.
          </div>
        </div>
      </div>

      {/* Card 2: count arrangements, driven by whichever k was built */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.65rem",
        border:`2px solid ${pal.sage}45`}}>
        <div style={{padding:"0.7rem 1.05rem",
          background:dark?`${pal.sage}22`:`${pal.sage}10`,
          borderBottom:`1.5px solid ${pal.sage}25`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <div style={{width:28,height:28,borderRadius:7,
            background:pal.sage,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:"#fff",
            flexShrink:0}}>②</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            color:pal.sageT,fontSize:"1.05rem"}}>How many arrangements exist?</div>
        </div>
        <div style={{padding:"0.9rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.75rem"}}>
            How many ways can {buildK} hit{buildK!==1?"s":""} appear in 5 shots?
            You need to <strong style={{color:pal.sageT}}>choose {buildK} position{buildK!==1?"s":""} out of 5</strong>, which is a combinatorics problem:
          </div>
          <motion.div key={buildK} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
            style={{padding:"0.65rem 1rem",borderRadius:10,marginBottom:"0.7rem",
            background:dark?`${pal.sage}15`:`${pal.sage}09`,
            border:`1.5px solid ${pal.sage}40`,
            fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.sageT}}>
            C(5,{buildK}) = {buildCount} way{buildCount!==1?"s":""}
          </motion.div>
          {!showArrangements&&<motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}}
            onClick={()=>setShowArrangements(true)}
            style={{width:"100%",padding:"0.55rem",borderRadius:9,border:`1.5px solid ${pal.sage}50`,
              background:"none",color:pal.sageT,cursor:"pointer",
              fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:700}}>
            show all {buildCount} arrangement{buildCount!==1?"s":""} →
          </motion.button>}
          {showArrangements&&<div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
            {allCombos(5,buildK).map((combo,i)=>(
              <motion.div key={i} initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
                transition={{delay:i*0.02}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                padding:"0.28rem 0.55rem",borderRadius:7,
                background:dark?`${pal.sage}18`:`${pal.sage}0d`,
                color:pal.sageT,letterSpacing:"0.08em",fontWeight:600}}>
                {Array.from({length:5},(_,j)=>combo.includes(j)?"✓":"✗").join("")}
              </motion.div>
            ))}
          </div>}
        </div>
      </div>

      {/* Card 3: multiply into the formula, live from the built sequence */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}55`}}>
        <div style={{padding:"0.7rem 1.05rem",
          background:dark?`${pal.warm}22`:`${pal.warm}10`,
          borderBottom:`1.5px solid ${pal.warm}30`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <div style={{width:28,height:28,borderRadius:7,
            background:pal.warm,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:"#fff",
            flexShrink:0}}>③</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            color:pal.warmT,fontSize:"1.05rem"}}>Multiply, and the formula appears</div>
        </div>
        <div style={{padding:"0.9rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.75rem"}}>
            Each of the {buildCount} arrangements has the same probability.
            Multiply the number of arrangements by the probability of each:
          </div>
          <motion.div key={buildK} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 1rem",borderRadius:11,marginBottom:"0.75rem",
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1.5px solid ${pal.warm}30`,
            fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink,lineHeight:2}}>
            <span style={{color:pal.viol,fontWeight:700}}>{buildCount}</span>{" × "}
            <span style={{color:pal.sageT,fontWeight:700}}>0.7{buildK>0?`^${buildK}`:""}</span>{" × "}
            <span style={{color:pal.rustT,fontWeight:700}}>0.3{5-buildK>0?`^${5-buildK}`:""}</span>
            {" = "}
            <span style={{color:pal.warmT,fontWeight:700,fontSize:"1.4rem"}}>{(binom(buildK,5,0.7)*100).toFixed(1)}%</span>
          </motion.div>
          {/* The general formula */}
          <div style={{padding:"0.8rem 1rem",borderRadius:12,
            background:dark?`${pal.warm}14`:`${pal.warm}09`,
            border:`2px solid ${pal.warm}45`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
              color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
              General formula
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              fontWeight:700,color:pal.warmT,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>
              P(X=k) = C(n,k) · pᵏ · (1−p)ⁿ⁻ᵏ
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.25rem"}}>
              {[
                {sym:"C(n,k)",col:pal.viol,  def:"counts all valid arrangements"},
                {sym:"pᵏ",    col:pal.sage,   def:"probability of k successes"},
                {sym:"(1−p)ⁿ⁻ᵏ",col:pal.rust,def:"probability of (n−k) failures"},
              ].map(({sym,col,def})=>(
                <div key={sym} style={{display:"flex",gap:"0.6rem",alignItems:"center",
                  padding:"0.25rem 0"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                    fontWeight:700,color:col,minWidth:90,flexShrink:0}}>{sym}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink}}>→ {def}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setStep(1);setTimeout(()=>{if(tabContentRef.current)tabContentRef.current.scrollIntoView({behavior:"smooth",block:"start"})},50)}}
        style={{width:"100%",padding:"0.7rem",borderRadius:11,border:"none",
          background:pal.warm,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`}}>
        compute it yourself for any k →
      </motion.button>
    </motion.div>}

    {/* STEP 1: build P(X=k) for a chosen k */}
    {step===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.8rem"}}>
        Same scenario: <strong style={{color:pal.warmT}}>n=5 shots, p=0.7</strong>.
        Pick a k and the formula reassembles live, step by step.
      </div>

      {/* k selector */}
      <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.9rem",flexWrap:"wrap",
        alignItems:"center"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
          color:pal.ink2,marginRight:"0.2rem",fontWeight:700}}>k =</span>
        {Array.from({length:n+1},(_,kk)=>{
          const on=k===kk
          return<motion.button key={kk} whileHover={{y:-3}} whileTap={{scale:0.9}}
            onClick={()=>setK(kk)}
            style={{width:48,height:48,borderRadius:11,cursor:"pointer",
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              background:on?pal.warm:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
              color:on?"#fff":pal.warmT,
              border:`2px solid ${on?pal.warm:pal.warm+"40"}`,
              boxShadow:on?`0 4px 14px ${pal.warm}55`:"none",
              transition:"all 0.15s"}}>
            {kk}
          </motion.button>
        })}
      </div>

      <AnimatePresence mode="wait">
      <motion.div key={k} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        exit={{opacity:0,y:-6}} transition={{duration:0.18}}>

        {/* Card 1: what does p^k mean? */}
        <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.55rem",
          border:`2px solid ${pal.sage}45`}}>
          <div style={{padding:"0.6rem 1rem",
            background:dark?`${pal.sage}20`:`${pal.sage}0d`,
            borderBottom:`1px solid ${pal.sage}25`,
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              fontWeight:700,color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
              Probability of {k} hits: p^{k}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              fontWeight:700,color:pal.sageT}}>
              {Math.pow(p,k).toFixed(4)}
            </div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
              lineHeight:1.85,marginBottom:k>0?"0.6rem":"0"}}>
              Each shot is independent: whether the previous one went in doesn't affect the next.
              So the probability of {k} consecutive hits is just{" "}
              <strong style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>p multiplied by itself {k} times</strong>:
            </div>
            {k>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.ink,lineHeight:2,
              padding:"0.5rem 0.8rem",borderRadius:9,
              background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              {Array.from({length:k},(_,i)=>(
                <span key={i}>
                  <span style={{color:pal.sageT,fontWeight:700}}>0.7</span>
                  {i<k-1?" × ":""}
                </span>
              ))}
              {" = "}
              <span style={{color:pal.sageT,fontWeight:700}}>{Math.pow(p,k).toFixed(4)}</span>
            </div>}
            {k===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,fontStyle:"italic"}}>
              p⁰ = 1. Zero hits means there are no hit probabilities to multiply, so the product is 1 by convention.
            </div>}
          </div>
        </div>

        {/* Card 2: what does (1-p)^(n-k) mean? */}
        <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.55rem",
          border:`2px solid ${pal.rust}45`}}>
          <div style={{padding:"0.6rem 1rem",
            background:dark?`${pal.rust}2e`:`${pal.rust}14`,
            borderBottom:`1px solid ${pal.rust}33`,
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              fontWeight:700,color:pal.rustT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
              Probability of {n-k} misses: (1−p)^{n-k}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              fontWeight:700,color:pal.rustT}}>
              {Math.pow(1-p,n-k).toFixed(4)}
            </div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
              lineHeight:1.85,marginBottom:n-k>0?"0.6rem":"0"}}>
              The remaining {n-k} shots must all miss. Each miss has probability{" "}
              <strong style={{color:pal.rustT,fontFamily:"'DM Mono',monospace"}}>1 − p = {(1-p).toFixed(1)}</strong>.
              Again independent, so multiply {n-k} times:
            </div>
            {n-k>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.ink,lineHeight:2,
              padding:"0.5rem 0.8rem",borderRadius:9,
              background:dark?`${pal.rust}1a`:`${pal.rust}0f`}}>
              {Array.from({length:n-k},(_,i)=>(
                <span key={i}>
                  <span style={{color:pal.rustT,fontWeight:700}}>{(1-p).toFixed(1)}</span>
                  {i<n-k-1?" × ":""}
                </span>
              ))}
              {" = "}
              <span style={{color:pal.rustT,fontWeight:700}}>{Math.pow(1-p,n-k).toFixed(4)}</span>
            </div>}
            {n-k===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,fontStyle:"italic"}}>
              (1−p)⁰ = 1. Zero misses means no miss probabilities to multiply, so the product is 1.
            </div>}
          </div>
        </div>

        {/* Card 3: what does C(n,k) mean? */}
        <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.55rem",
          border:`2px solid ${pal.viol}45`}}>
          <div style={{padding:"0.6rem 1rem",
            background:dark?`${pal.viol}20`:`${pal.viol}0d`,
            borderBottom:`1px solid ${pal.viol}25`,
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              fontWeight:700,color:pal.viol,textTransform:"uppercase",letterSpacing:"0.07em"}}>
              Number of arrangements: C({n},{k})
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              fontWeight:700,color:pal.viol}}>
              {C(n,k)}
            </div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
              lineHeight:1.85,marginBottom:"0.6rem"}}>
              Any sequence with exactly {k} hits and {n-k} misses has the same probability,
              <strong style={{color:pal.viol}}>{" "}p^{k} × (1−p)^{n-k}</strong>.
              But there are <strong style={{color:pal.viol}}>C({n},{k}) = {C(n,k)}</strong> different ways to arrange {k} hits among {n} shots.
              Each one counts separately.
            </div>
            {combos&&k>0&&k<n&&<div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem"}}>
              {combos.map((combo,i)=>(
                <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                  padding:"0.22rem 0.5rem",borderRadius:7,
                  background:dark?`${pal.viol}18`:`${pal.viol}0d`,
                  color:pal.viol,letterSpacing:"0.06em",fontWeight:600}}>
                  {Array.from({length:n},(_,j)=>combo.includes(j)?"✓":"✗").join("")}
                </div>
              ))}
            </div>}
            {k===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,fontStyle:"italic"}}>
              C(5,0) = 1. There is only one way to have zero hits: miss every shot.
            </div>}
            {k===n&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,fontStyle:"italic"}}>
              C(5,5) = 1. There is only one way to hit every shot: make them all.
            </div>}
          </div>
        </div>

        {/* Final result: multiply all three */}
        <div style={{padding:"1rem 1.1rem",borderRadius:13,marginBottom:"0.85rem",
          background:dark?`${pal.warm}15`:`${pal.warm}09`,
          border:`2px solid ${pal.warm}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
            Put it together
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
            color:pal.ink,marginBottom:"0.5rem",lineHeight:2}}>
            <span style={{color:pal.viol,fontWeight:700}}>C({n},{k})={C(n,k)}</span>
            {" × "}
            <span style={{color:pal.sageT,fontWeight:700}}>p^{k}={Math.pow(p,k).toFixed(4)}</span>
            {" × "}
            <span style={{color:pal.rustT,fontWeight:700}}>(1−p)^{n-k}={Math.pow(1-p,n-k).toFixed(4)}</span>
          </div>
          <motion.div key={k} initial={{scale:1.1,opacity:0}} animate={{scale:1,opacity:1}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
              fontWeight:700,color:pal.warmT,lineHeight:1,marginBottom:"0.3rem"}}>
            P(X={k}) = {(totalProb*100).toFixed(2)}%
          </motion.div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.7,fontStyle:"italic"}}>
            {totalProb>0.3
              ?"Near the peak. This is roughly what the thing is trying to do when you leave it alone."
              :totalProb>0.1
              ?"Not the favourite, but nothing surprising about it either. You would see this one often enough."
              :"Out in the tail. Still perfectly possible, just not something to plan an afternoon around."}
          </div>
        </div>
      </motion.div>
      </AnimatePresence>

      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setStep(2);setRuns([]);setTimeout(()=>{if(tabContentRef.current)tabContentRef.current.scrollIntoView({behavior:"smooth",block:"start"})},50)}}
        style={{width:"100%",padding:"0.65rem",borderRadius:11,border:"none",
          background:pal.warm,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`}}>
        {/* The button label names the action rather than promising an
            outcome. */}
        Run the experiment →
      </motion.button>
    </motion.div>}

    {/* STEP 2: empirical against theoretical */}
    {step===2&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.85rem"}}>
        {/* The lead line says what the run IS. The histogram and the
            dashed outline carry the rest, so nothing here narrates the
            order in which to press the buttons underneath it. */}
        Each run: shoot 5 times at p=0.7, count the hits.
      </div>

      {/* Last experiment: the actual shots */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.7rem",
        border:`2px solid ${pal.warm}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.warm}15`:`${pal.warm}09`,
          borderBottom:`1px solid ${pal.warm}25`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
            fontWeight:700,color:pal.warmT}}>
            {runs.length===0?"press 'run once' to shoot":"last experiment"}
          </div>
          {runs.length>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.ink2}}>{runs.length} total runs</div>}
        </div>
        <div style={{padding:"1rem 1.1rem",background:dark?"#0a0806":"#fff",
          minHeight:80,display:"flex",flexDirection:"column",
          alignItems:"center",justifyContent:"center"}}>
          {runs.length===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,fontStyle:"italic"}}>
            Nothing yet. Each run is 5 independent shots at p=0.7
          </div>}
          {runs.length>0&&<>
            {/* The 5 shots of the last run */}
            <div style={{display:"flex",gap:"0.6rem",marginBottom:"0.75rem"}}>
              {lastShots.map((hit,i)=>(
                <motion.div key={i}
                  initial={{scale:0,opacity:0}}
                  animate={{scale:1,opacity:1}}
                  transition={{delay:i*0.08,type:"spring",stiffness:200,damping:14}}
                  style={{width:48,height:48,borderRadius:12,
                    background:hit?pal.sage:pal.rust,
                    display:"flex",alignItems:"center",justifyContent:"center",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                    fontWeight:700,color:"#fff",
                    boxShadow:hit?`0 3px 12px ${pal.sage}55`:`0 3px 12px ${pal.rust}55`}}>
                  {hit?"✓":"✗"}
                </motion.div>
              ))}
            </div>
            <motion.div key={runs[runs.length-1]}
              initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:700,color:pal.warmT}}>
              k = {runs[runs.length-1]} hit{runs[runs.length-1]!==1?"s":""}
              {"  →  "}
              <span style={{color:pal.ink2,fontSize:"1rem"}}>
                P(X={runs[runs.length-1]}) = {(binom(runs[runs.length-1],n,p)*100).toFixed(1)}% predicted
              </span>
            </motion.div>
          </>}
        </div>
      </div>

      {/* Distribution: bars plus formula overlay */}
      {runs.length>=3&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
        style={{borderRadius:14,overflow:"hidden",marginBottom:"0.7rem",
          border:`1.5px solid ${pal.bdr}`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          borderBottom:`1px solid ${pal.bdr}`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
            fontWeight:700,color:pal.ink2}}>
            frequency after {runs.length} runs
          </div>
          <div style={{display:"flex",gap:"1rem"}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
              <div style={{width:14,height:10,borderRadius:2,background:pal.warm,opacity:0.85}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2}}>observed</span>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
              <div style={{width:14,height:10,border:`1.5px dashed ${pal.warm}60`,borderRadius:2}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2}}>formula</span>
            </div>
          </div>
        </div>
        <div style={{padding:"1rem 1rem 0.6rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{display:"flex",gap:"0.4rem",alignItems:"flex-end",height:110,
            marginBottom:"0.4rem"}}>
            {Array.from({length:n+1},(_,kk)=>{
              const obs=freq[kk]
              const obsH=runs.length>0?Math.max((obs/maxFreq)*90,obs>0?4:0):0
              const theoH=Math.max((binom(kk,n,p)/maxTheo)*90,2)
              return<div key={kk} style={{flex:1,display:"flex",
                flexDirection:"column",alignItems:"center",gap:0,position:"relative",
                justifyContent:"flex-end"}}>
                <div style={{position:"absolute",bottom:0,width:"100%",
                  height:theoH,borderRadius:"3px 3px 0 0",
                  border:`1.5px dashed ${pal.warm}55`,
                  background:"transparent",boxSizing:"border-box"}}/>
                <motion.div
                  animate={{height:obsH}}
                  transition={{type:"spring",stiffness:100,damping:18}}
                  style={{width:"85%",borderRadius:"3px 3px 0 0",
                    background:pal.warm,opacity:0.85,position:"relative",zIndex:1}}/>
              </div>
            })}
          </div>
          <div style={{display:"flex",gap:"0.4rem"}}>
            {Array.from({length:n+1},(_,kk)=>(
              <div key={kk} style={{flex:1,textAlign:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                fontWeight:700,color:pal.warmT}}>{kk}</div>
            ))}
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"0.8rem",color:pal.ink2,marginTop:"0.2rem"}}>k (number of hits)</div>
        </div>
        {/* Insight */}
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.warm}10`:`${pal.warm}07`,
          borderTop:`1px solid ${pal.warm}20`,
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
          {runs.length<20&&"Still noisy: a few runs aren't enough. Each experiment is random, but the pattern emerges from many."}
          {runs.length>=20&&runs.length<100&&"A shape is forming. The bars are approaching the dashed outline, which is the formula's prediction."}
          {runs.length>=100&&<><strong style={{color:pal.sageT}}>The formula wins.</strong>{" "}The observed frequencies have converged to P(X=k) = C(n,k)·pᵏ·(1−p)ⁿ⁻ᵏ. Run a million and the bars would be exact.</>}
        </div>
      </motion.div>}

      {/* Buttons */}
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
        <motion.button whileHover={{scale:1.06,y:-2}} whileTap={{scale:0.93}}
          onClick={()=>{
            const shots=Array.from({length:n},()=>Math.random()<p)
            setLastShots(shots)
            setRuns(r=>[...r,shots.filter(Boolean).length])
          }}
          style={{padding:"0.65rem 1.2rem",borderRadius:10,border:"none",
            cursor:"pointer",background:pal.warm,color:"#fff",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            boxShadow:`0 3px 14px ${pal.warm}50`}}>
          run once
        </motion.button>
        {[10,100,500].map(amt=>(
          <motion.button key={amt} whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}}
            onClick={()=>runMany(amt)} disabled={running}
            style={{padding:"0.65rem 0.9rem",borderRadius:10,
              cursor:running?"default":"pointer",
              background:running?`${pal.warm}40`:dark?`${pal.warm}22`:`${pal.warm}14`,
              color:running?`${pal.warmT}80`:pal.warmT,
              fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
              border:`1.5px solid ${pal.warm}40`}}>
            ×{amt}
          </motion.button>
        ))}
        {runs.length>0&&<motion.button whileTap={{scale:0.95}}
          onClick={()=>{
            if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
            setRuns([]); setLastShots([]); setRunning(false)
          }}
          style={{padding:"0.65rem 0.9rem",borderRadius:10,
            border:`1.5px solid ${pal.bdr}`,background:"none",
            cursor:"pointer",fontFamily:"'DM Mono',monospace",
            fontSize:"0.88rem",color:pal.ink2,marginLeft:"auto"}}>
          ↺ reset
        </motion.button>}
      </div>
    </motion.div>}

    {/* E[X] = np is derived here rather than appearing only in the
        closing summary line and the badge beside it, where it hangs off
        the words "the derivation takes two steps" and those steps are
        never shown. A formula that appears only in a summary has not been
        taught. The derivation is one line, because the expected value
        slide before this one establishes that expectation adds whether or
        not the pieces are related. That is the payoff: a result that is
        normally an ugly sum over k comes out of nothing but "each flip
        contributes p on average". */}
    <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.3rem"}}>
        How many successes should you expect?
      </div>
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
          color:pal.viol,letterSpacing:"-0.02em",lineHeight:1.2}}>
          E[X] = n · p
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem",fontWeight:600}}>
          70 free throws at 80% is 56 baskets, and you did not need the formula above
          at all.
        </div>
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
        Here is the whole derivation. Score each flip 1 for a success and 0 for a
        failure. One flip has expected value p. The total is the sum of n such
        flips, and <b style={{color:pal.viol,fontWeight:800}}>expectation adds</b>,
        so the total's expectation is p added to itself n times. That is it. No sum
        over k, no binomial coefficients, no algebra.
      </div>
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.5rem",
        justifyContent:"center"}}>
        {["one flip: E = p","n flips: E = p + p + … + p","so E[X] = np"].map((t,i)=>(
          <span key={i} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
            {i>0&&<span style={{color:pal.ink2,fontSize:"1.2rem"}}>→</span>}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:i===2?pal.viol:pal.ink,padding:"0.35rem 0.7rem",borderRadius:9,
              background:pal.card,border:`1.5px solid ${i===2?pal.viol:pal.bdr}`}}>{t}</span>
          </span>
        ))}
      </div>
      <div style={{marginTop:"0.8rem",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7}}>
        Worth noticing what was NOT required: the flips did not have to be
        independent for this. Independence is what the formula above needs. The
        average never needed it.
      </div>
    </div>

    {/* The prompt gives the setup and the question at different weights, and
        the hint says where the count comes from rather than restating the
        formula with an instruction attached. */}
    {/* Flavour `listen`: the reader assembled C(n,k)·pᵏ(1−p)ⁿ⁻ᵏ by hand
        three cards ago, and this asks only whether the counting half of that
        assembly actually stuck. */}
    {/* The coachTip names the shape of the trap, not its content. Saying
        that the exponent has to cover every flip and that the two tails
        carry a probability of their own is exactly what separates the
        tempting wrong answer from the right one, so the question is over
        before the options are read, and it points at the exponent while
        the prompt asks about the coefficient. */}
    <MCQ dark={dark} topic="Why the coefficient is there" flavour="listen"
      bridge="You built this formula out of two pieces: what one sequence is worth, and how many sequences you would have been equally happy with. The second piece is the one under test."
      coachTip="One answer here computes something perfectly correctly. It is just not the thing that was asked for."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          <span style={{color:pal.warmT}}>exactly 3</span> heads in{" "}
          <span style={{color:pal.viol}}>5</span> fair flips
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          What is the probability, and what is the{" "}
          <b style={{color:pal.warmT}}>10</b> doing in it?
        </div>
      </>}
      options={[
        // Option balance, and a giveaway. All three options are the bare
        // computation and the same shape. An option that both confesses its
        // error and prints C(5,3)=10 hands over exactly what the prompt asks
        // the reader to account for.
        "31.25%, from 10 × 1/32",
        "12.5%, from (1/2)³",
        "50%, since three of five is more than half",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Any one specific sequence, say HHHTT, has probability <strong>(1/2)⁵ = 1/32</strong>.</>,
          <>But the question did not ask for that sequence, it asked for any three heads, and <strong>C(5,3) = 10</strong> sequences qualify.</>,
          <>So P = <strong>10/32 = 31.25%</strong>. The tempting <strong>12.5%</strong> is <strong>(1/2)³ = 1/8</strong>, which prices three chosen flips and forgets the other two entirely.</>,
        ]}/>
      </>}
      takeaway={<>pᵏ(1−p)ⁿ⁻ᵏ prices one particular sequence. C(n,k) counts how many sequences you would have been equally happy with. Every binomial probability there has ever been is those two numbers multiplied.</>}
      hint="Price one specific run first, say heads heads heads tails tails. Then ask how many other orders of three heads and two tails would have made you just as happy. Those are your two numbers, and you multiply them."
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Two halves, and each one is something you already had.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          <b style={{color:pal.sageT,fontWeight:800}}>C(n,k)</b> is pure counting, the
          combination from a different chapter entirely.{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>pᵏ(1−p)ⁿ⁻ᵏ</b> is the
          multiplication rule for independent events. The binomial distribution is not
          a new idea at all: it is counting and multiplying, stapled together.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(X=k)=C(n,k)pᵏ(1−p)ⁿ⁻ᵏ · one sequence × how many qualify · E[X]=np from linearity alone"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function PROB_S7({next,dark}){
  const pal=P(dark)
  const[zone,setZone]=useState(1)   // 1=68%, 2=95%, 3=99.7%
  const[ans,setAns]=useState(null)
  const ok=ans
  // The three <defs> below take their ids from useId. SVG ids are
  // document-global, and this app keeps every visited slide mounted (see the
  // `visited` note in the module component) while other modules render their
  // own curves alongside, so a hardcoded name such as "glow" lets a second
  // element anywhere in the document silently repaint this one.
  const uid=useId()
  const ID_SHADE=`shade-${uid}`,ID_GLOW=`glow-${uid}`,ID_CURVE=`curve-${uid}`
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // SVG bell curve: normal pdf, discretized
  const W=320,H=140,PAD=20
  function pdf(x){return Math.exp(-0.5*x*x)/Math.sqrt(2*Math.PI)}
  const xs=Array.from({length:200},(_,i)=>-4+i*8/199)
  const maxPdf=pdf(0)
  function xToSvg(x){return PAD+(x+4)/(8)*(W-2*PAD)}
  function yToSvg(y){return H-PAD-y/maxPdf*(H-2*PAD)*0.88}

  // Build path
  const linePath=xs.map((x,i)=>`${i===0?"M":"L"}${xToSvg(x).toFixed(1)},${yToSvg(pdf(x)).toFixed(1)}`).join(" ")

  // Shaded region for zone
  const zoneX=zone===1?1:zone===2?2:3
  const shadedXs=xs.filter(x=>Math.abs(x)<=zoneX)
  const shadedPath=shadedXs.length>0
    ?`M${xToSvg(shadedXs[0]).toFixed(1)},${yToSvg(0).toFixed(1)} `+
      shadedXs.map(x=>`L${xToSvg(x).toFixed(1)},${yToSvg(pdf(x)).toFixed(1)}`).join(" ")+
      ` L${xToSvg(shadedXs[shadedXs.length-1]).toFixed(1)},${yToSvg(0).toFixed(1)} Z`
    :""

  const ZONES=[
    {n:1,label:"μ ± 1σ",pct:"68%",col:pal.warm,
     explain:"About 2 in 3 values fall within one standard deviation of the mean."},
    {n:2,label:"μ ± 2σ",pct:"95%",col:pal.sage,
     explain:"19 out of 20 values fall within two standard deviations."},
    {n:3,label:"μ ± 3σ",pct:"99.7%",col:pal.viol,
     explain:"Almost everything: only 0.3% of values fall outside three standard deviations."},
  ]
  const currentZone=ZONES[zone-1]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Heights, exam scores, measurement errors. Completely unrelated things, one identical curve. That should bother you."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Normal Distribution
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        This same curve keeps turning up.<br/>
        <span style={{color:pal.warmT}}>In places that have nothing to do with each other.</span>
      </div>
      {/* The Central Limit Theorem statement is its own card, word for word,
          rather than buried mid-paragraph, since loosening it would make it
          false. */}
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.7rem"}}>
        {/* These three chips name the three things the whole slide is
            about, so they sit at the body floor rather than smaller than
            the sentence that merely comments on them. */}
        {["📏 heights","📝 exam scores","🔬 measurement errors"].map(t=>(
          <span key={t} style={{fontSize:"1.16rem",color:pal.ink,padding:"0.4rem 0.8rem",
            borderRadius:20,border:`1.5px solid ${pal.warm}45`,
            background:dark?`${pal.warm}12`:`${pal.warm}08`}}>{t}</span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.7rem"}}>
        Three things with nothing in common, one identical shape. Nobody arranged that.
      </div>
      {/* The most consequential theorem in the module gets hero
          treatment, the line saying what it BUYS, and the case that
          breaks a naive reading: the CLT is not a law of nature that
          makes everything bell shaped, and believing that it is has cost
          people real money. As a 1.15rem paragraph inside a small card it
          reads smaller than the σ and μ definitions below it. The
          statement itself is kept word for word, because a reworded limit
          theorem is very easy to make false. */}
      <div style={{borderRadius:14,padding:"1.05rem 1.15rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
          The Central Limit Theorem
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.62rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>
          Add up enough small independent things and you get a{" "}
          <span style={{color:pal.warmT}}>bell curve</span>, whatever they were.
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
          When you add together many independent random variables, regardless of what distribution
          each one has, the result tends toward a normal distribution.
          Nature is full of quantities that are sums of many small effects,
          and that is why the bell curve is everywhere.
        </div>
        <div style={{borderRadius:12,padding:"0.75rem 0.9rem",marginBottom:"0.6rem",
          background:pal.card,border:`1.5px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
            letterSpacing:"0.06em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.25rem"}}>
            What it buys you
          </div>
          {/* At the body floor, like every line that carries an idea. */}
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
            You almost never know the true distribution of anything real. The CLT says
            you often do not have to: as soon as your quantity is a sum or an average
            of many small independent contributions, the{" "}
            <b style={{color:pal.sageT,fontWeight:800}}>one curve on this slide</b>{" "}
            describes it. Every poll margin of error, every quality control limit and
            every statistical test you will ever meet is cashing in on that.
          </div>
        </div>
        {/* The case that breaks the naive reading. */}
        <div style={{borderRadius:12,padding:"0.75rem 0.9rem",
          background:pal.card,border:`1.5px dashed ${pal.viol}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
            letterSpacing:"0.06em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.25rem"}}>
            And where it does not apply
          </div>
          {/* This card carries the three conditions the CLT needs, so it sits
              at the body floor and must not read as fine print. */}
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
            Read the conditions, because they are not decoration.{" "}
            <b style={{color:pal.viol,fontWeight:800}}>Independent</b>: in a market
            crash everything falls together, so the sum is nothing like a bell.{" "}
            <b style={{color:pal.viol,fontWeight:800}}>Added</b>: returns compound,
            they multiply, and a product of many small factors is not normal.{" "}
            <b style={{color:pal.viol,fontWeight:800}}>Small</b>: if one contribution
            can dwarf all the rest, the tail never thins out the way the curve
            promises. Assuming a bell curve where these fail is one of the more
            expensive mistakes in applied mathematics.
          </div>
        </div>
      </div>
    </motion.div>

    {/* The two parameters, defined clearly before the curve */}
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",
      marginBottom:"0.9rem"}}>
      {[
        {sym:"μ",name:"Mean",col:pal.warm,
         def:"The centre of the distribution. Where the peak sits. The expected value of X."},
        {sym:"σ",name:"Standard deviation",col:pal.sage,
         def:"The spread. How far values typically stray from μ. Small σ: narrow bell. Large σ: wide bell."},
      ].map(({sym,name,col,def})=>(
        <div key={sym} style={{borderRadius:13,overflow:"hidden",
          border:`2px solid ${col}45`}}>
          <div style={{padding:"0.65rem 0.85rem",
            background:dark?`${col}20`:`${col}0d`,
            borderBottom:`1px solid ${col}25`,
            display:"flex",alignItems:"center",gap:"0.6rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
              fontWeight:700,color:col,lineHeight:1,minWidth:32}}>{sym}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
              fontWeight:700,color:col,textTransform:"uppercase",
              letterSpacing:"0.07em"}}>{name}</div>
          </div>
          <div style={{padding:"0.7rem 0.85rem",background:dark?"#0a0806":"#fff",
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.75}}>
            {def}
          </div>
        </div>
      ))}
    </div>

    {/* The notation */}
    <div style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.35rem"}}>
        Notation
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.2rem",
        fontWeight:800,color:pal.warmT,marginBottom:"0.35rem"}}>
        X ~ N(μ, σ²)
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
        Read as: "X follows a normal distribution with mean μ and variance σ²."
        Every bell curve is the same shape, just shifted by μ and scaled by σ.
      </div>
    </div>

    {/* The curve, with its interactive zone selector */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${currentZone.col}50`,
      boxShadow:dark?`0 8px 28px ${currentZone.col}22`:`0 5px 18px ${currentZone.col}14`}}>

      {/* Zone selector */}
      <div style={{padding:"0.7rem 1rem",
        background:dark?`${currentZone.col}14`:`${currentZone.col}09`,
        borderBottom:`1.5px solid ${currentZone.col}25`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.45rem"}}>
          The 68–95–99.7 rule
        </div>
        <div style={{display:"flex",gap:"0.4rem"}}>
          {ZONES.map(({n,label,pct,col})=>{
            const on=zone===n
            return<motion.button key={n} whileTap={{scale:0.95}}
              onClick={()=>setZone(n)}
              style={{flex:1,padding:"0.5rem 0.3rem",borderRadius:9,
                cursor:"pointer",textAlign:"center",
                background:on?col:(dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"),
                border:`1.5px solid ${on?col:pal.bdr}`,
                boxShadow:on?`0 2px 10px ${col}50`:"none",transition:"all 0.15s"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                fontWeight:700,color:on?"#fff":col,lineHeight:1}}>{pct}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:on?"rgba(255,255,255,0.8)":pal.ink2,marginTop:"0.15rem"}}>{label}</div>
            </motion.button>
          })}
        </div>
      </div>

      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0804":"#fdfaf7"}}>
        {/* SVG bell curve */}
        <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",
          display:"block",marginBottom:"0.65rem",borderRadius:10,overflow:"visible"}}>
          <defs>
            {/* Gradient for shaded region */}
            <linearGradient id={ID_SHADE} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={currentZone.col} stopOpacity={0.45}/>
              <stop offset="100%" stopColor={currentZone.col} stopOpacity={0.08}/>
            </linearGradient>
            {/* Glow filter for curve */}
            <filter id={ID_GLOW} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            {/* Gradient for curve stroke */}
            <linearGradient id={ID_CURVE} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={currentZone.col} stopOpacity={0.4}/>
              <stop offset="50%" stopColor={currentZone.col} stopOpacity={1}/>
              <stop offset="100%" stopColor={currentZone.col} stopOpacity={0.4}/>
            </linearGradient>
          </defs>

          {/* Subtle horizontal grid lines */}
          {[0.25,0.5,0.75].map(frac=>{
            const y=yToSvg(maxPdf*frac)
            return<line key={frac} x1={PAD} y1={y} x2={W-PAD} y2={y}
              stroke={dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}
              strokeWidth={1}/>
          })}

          {/* Baseline */}
          <line x1={PAD} y1={yToSvg(0)} x2={W-PAD} y2={yToSvg(0)}
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1}/>

          {/* Shaded region: gradient fill */}
          <AnimatePresence>
          <motion.path key={`shade-${zone}`}
            d={shadedPath}
            fill={`url(#${ID_SHADE})`}
            initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            transition={{duration:0.35}}/>
          </AnimatePresence>

          {/* Soft shadow behind curve */}
          <path d={linePath} fill="none"
            stroke={currentZone.col} strokeOpacity={0.15}
            strokeWidth={8} strokeLinejoin="round" strokeLinecap="round"/>

          {/* Main curve: coloured and glowing */}
          <path d={linePath} fill="none"
            stroke={`url(#${ID_CURVE})`}
            strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round"
            filter={`url(#${ID_GLOW})`}/>

          {/* Zone boundary lines: vertical dashes */}
          <AnimatePresence>
          {[-zoneX,zoneX].map(z=>(
            <motion.line key={`${zone}-${z}`}
              x1={xToSvg(z)} y1={yToSvg(pdf(z))-4}
              x2={xToSvg(z)} y2={yToSvg(0)}
              stroke={currentZone.col} strokeWidth={2}
              strokeDasharray="5,4" strokeLinecap="round"
              initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
              transition={{duration:0.25}}/>
          ))}
          </AnimatePresence>

          {/* σ axis labels */}
          {[-3,-2,-1,0,1,2,3].map(z=>{
            const isCenter=z===0
            const isZoneBound=Math.abs(z)===zoneX
            return<g key={z}>
              <line x1={xToSvg(z)} y1={yToSvg(0)} x2={xToSvg(z)} y2={yToSvg(0)+5}
                stroke={isZoneBound?currentZone.col:dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.18)"}
                strokeWidth={isZoneBound?2:1}/>
              {/* SVG axis labels have a 12px floor, and these are not
                  bare numbers: they are the σ marks the whole 68-95-99.7
                  reading is taken off, so they sit at the 13px
                  meaningful-label size. */}
              <text x={xToSvg(z)} y={yToSvg(0)+15}
                textAnchor="middle" fontSize={isCenter?15:13}
                fontWeight={isCenter||isZoneBound?700:400}
                fill={isCenter?currentZone.col:isZoneBound?currentZone.col:dark?"rgba(255,255,255,0.35)":"rgba(0,0,0,0.3)"}>
                {z===0?"μ":z>0?`+${z}σ`:`${z}σ`}
              </text>
            </g>
          })}

          {/* Percentage label inside shaded area */}
          <motion.text key={`pct-${zone}`}
            x={xToSvg(0)} y={yToSvg(maxPdf*0.42)}
            textAnchor="middle" fontSize={18} fontWeight={700}
            fill={currentZone.col} fillOpacity={0.9}
            initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
            transition={{duration:0.3}}>
            {currentZone.pct}
          </motion.text>
        </svg>

        {/* Result */}
        <AnimatePresence mode="wait">
        <motion.div key={zone} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          exit={{opacity:0,y:-6}} transition={{duration:0.2}}
          style={{padding:"0.75rem 0.9rem",borderRadius:11,
            background:dark?`${currentZone.col}15`:`${currentZone.col}0a`,
            border:`2px solid ${currentZone.col}40`}}>
          <div style={{display:"flex",alignItems:"baseline",gap:"0.75rem",
            marginBottom:"0.3rem",flexWrap:"wrap"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.2rem",
              fontWeight:700,color:currentZone.col,lineHeight:1}}>
              {currentZone.pct}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
              fontWeight:700,color:pal.ink2}}>
              of all values fall within {currentZone.label}
            </div>
          </div>
          {/* This sentence says what the shaded band MEANS in people, so it
              sits at the body floor. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
            color:pal.ink,lineHeight:1.75}}>
            {currentZone.explain}
          </div>
        </motion.div>
        </AnimatePresence>
      </div>
    </div>

    {/* Standard normal */}
    <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.4rem"}}>
        The standard normal: N(0, 1)
      </div>
      {/* The z-score is what the question below requires, so it is the
          hero of its own card, with the line saying what it is FOR: it
          collapses infinitely many bell curves into the single one worth
          knowing. As one clause inside an eight line paragraph at 1.1rem
          it disappears. */}
      <div style={{textAlign:"center",marginBottom:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
          color:pal.warmT,letterSpacing:"-0.02em",lineHeight:1.2}}>
          z = (X − μ) / σ
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem",fontWeight:600}}>
          how many standard deviations X sits from the mean
        </div>
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        When μ=0 and σ=1, the result is the{" "}
        <strong style={{color:pal.warmT}}>standard normal distribution</strong>, and
        the z-score converts any normal into it. That is why there is only ever{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>one table and one set of
        percentages</b> to learn: strip out μ and σ, and every bell curve in the
        world is the same curve. A z-score of +2 means the value is 2σ above average,
        whether it is an IQ, a height or a manufacturing tolerance.
      </div>
    </div>

    {/* The prompt does not hide its own hint inside itself, and the hint
        points at the move rather than performing the conversion. */}
    {/* Flavour `quick`: once both bounds are read in σ the answer is one of
        three percentages already on the curve above, so there is genuinely
        nothing to calculate. */}
    {/* The coachTip frames all three percentages as true facts about a bell
        curve, so recall is not what is being tested. Telling the reader to
        check whether both bounds sit a whole number of σ away from 100 is the
        hint's move word for word, and most of the answer besides. */}
    <MCQ dark={dark} topic="Reading a range in σ" flavour="quick"
      bridge="Everything on this slide has been pushing one move: stop reading a number in its own units and start reading it in standard deviations. Here are two numbers in their own units."
      coachTip="Every percentage offered here is a true fact about a normal curve. Which is true about this one is decided by the two numbers in the question."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          IQ ~ <span style={{color:pal.warmT}}>N(100, 15²)</span>
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          What fraction of people score between{" "}
          <b style={{color:pal.warmT}}>85</b> and <b style={{color:pal.warmT}}>115</b>?
        </div>
      </>}
      options={[
        // Option balance. Three bands, named the same way, so converting 85
        // and 115 is the reader's job. "which would be" marks the 95% option
        // as the counterfactual one, and an option that has already done the
        // subtraction marks itself as the correct one.
        "68%, the μ±1σ band",
        "95%, the μ±2σ band",
        "50%, one side of the mean",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          {term:"85", does:"Lands on μ − σ", note:"100 − 15, exactly one standard deviation below the mean"},
          {term:"115", does:"Lands on μ + σ", note:"100 + 15, exactly one above"},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Notice what you did not need">
          Anything about IQ. The 68–95–99.7 rule says 68% of values fall within μ±1σ, so once both
          ends came out at one σ the answer was <strong>68%</strong>, fixed by the shape of the curve alone.
        </ExNote>
      </>}
      takeaway={<>Convert every bound to a z-score before you do anything else at all. In σ units every normal distribution is the same distribution, and the three percentages you already know cover most of what anyone will ask you.</>}
      hint="Never work in the original units. Measure each bound as a distance from the mean, then count that distance in standard deviations. Once both ends land on a whole number of σ, the answer is already printed on the curve above."
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          One curve, two numbers, and a theorem that says it is enough.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          X~N(μ,σ²) needs only a centre and a spread. The{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>z-score</b> strips both away so
          there is a single curve to know, the 68–95–99.7 rule reads answers straight
          off it, and the <b style={{color:pal.sageT,fontWeight:800}}>Central Limit
          Theorem</b> explains why so much of the real world agrees to sit on it in
          the first place.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="X~N(μ,σ²) · CLT: sums of many small independent things · 68–95–99.7 · z=(X−μ)/σ makes every bell the same bell"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S8 sub-games: each concept earned by playing, not by reading a reveal --

function MontyHallGame({dark,col}){
  const pal=P(dark)
  const[carDoor,setCarDoor]=useState(()=>Math.floor(Math.random()*3))
  const[pick,setPick]=useState(null)
  const[opened,setOpened]=useState(null)
  const[choice,setChoice]=useState(null)
  const[stats,setStats]=useState({stay:{w:0,t:0},switch:{w:0,t:0}})
  const[autoRunning,setAutoRunning]=useState(false)
  const timerRef=useRef(null)
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  function pickDoor(i){
    if(pick!==null)return
    const opts=[0,1,2].filter(d=>d!==i&&d!==carDoor)
    setPick(i)
    setOpened(opts[Math.floor(Math.random()*opts.length)])
  }
  function decide(strategy){
    if(choice)return
    const finalDoor=strategy==="stay"?pick:[0,1,2].find(d=>d!==pick&&d!==opened)
    const win=finalDoor===carDoor
    setStats(s=>({...s,[strategy]:{w:s[strategy].w+(win?1:0),t:s[strategy].t+1}}))
    setChoice(strategy)
  }
  function playAgain(){
    setCarDoor(Math.floor(Math.random()*3))
    setPick(null);setOpened(null);setChoice(null)
  }
  function autoSim(strategy,total){
    if(autoRunning)return
    setAutoRunning(true)
    let added=0
    timerRef.current=setInterval(()=>{
      const batch=Math.min(50,total-added)
      let w=0
      for(let i=0;i<batch;i++){
        const car=Math.floor(Math.random()*3)
        const p=Math.floor(Math.random()*3)
        const opts=[0,1,2].filter(d=>d!==p&&d!==car)
        const op=opts[Math.floor(Math.random()*opts.length)]
        const finalDoor=strategy==="stay"?p:[0,1,2].find(d=>d!==p&&d!==op)
        if(finalDoor===car)w++
      }
      setStats(s=>({...s,[strategy]:{w:s[strategy].w+w,t:s[strategy].t+batch}}))
      added+=batch
      if(added>=total){clearInterval(timerRef.current);timerRef.current=null;setAutoRunning(false)}
    },40)
  }

  const finalDoor=choice?(choice==="stay"?pick:[0,1,2].find(d=>d!==pick&&d!==opened)):null
  const win=choice?finalDoor===carDoor:null
  const stayPct=stats.stay.t>0?(stats.stay.w/stats.stay.t*100):null
  const switchPct=stats.switch.t>0?(stats.switch.w/stats.switch.t*100):null

  return<div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
      Three doors, one car, two goats. You pick a door; the host, who knows where the car is, always opens a
      different door with a goat behind it. Then you decide: stay, or switch?
    </div>

    <div style={{display:"flex",gap:"0.6rem",marginBottom:"0.85rem"}}>
      {[0,1,2].map(i=>{
        const isPick=pick===i
        const isOpened=opened===i
        const isFinal=choice&&finalDoor===i
        const revealCar=choice&&i===carDoor
        const clickable=pick===null
        let icon="🚪"
        if(isOpened&&!choice)icon="🐐"
        if(choice)icon=revealCar?"🚗":"🐐"
        const doorCol=isFinal?(win?pal.sage:pal.rust):isPick?pal.warm:isOpened?pal.rust:pal.bdr
        return<motion.div key={i}
          whileHover={clickable?{scale:1.05,y:-3}:{}}
          whileTap={clickable?{scale:0.95}:{}}
          onClick={()=>clickable&&pickDoor(i)}
          style={{flex:1,padding:"1rem 0.5rem",borderRadius:14,
            border:`2.5px solid ${doorCol}${isFinal?"":"70"}`,
            background:isFinal?(win?(dark?`${pal.sage}20`:`${pal.sage}10`):(dark?`${pal.rust}26`:`${pal.rust}14`))
              :isPick?(dark?`${pal.warm}18`:`${pal.warm}0d`)
              :isOpened?(dark?`${pal.rust}1a`:`${pal.rust}0d`)
              :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
            cursor:clickable?"pointer":"default",
            display:"flex",flexDirection:"column",alignItems:"center",gap:"0.35rem",
            transition:"all 0.2s"}}>
          <span style={{fontSize:"2rem",lineHeight:1}}>{icon}</span>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,color:doorCol}}>Door {i+1}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:doorCol,textTransform:"uppercase",letterSpacing:"0.05em",minHeight:"1em"}}>
            {isPick&&!choice?"your pick":isOpened&&!choice?"opened":isFinal?"final choice":""}
          </div>
        </motion.div>
      })}
    </div>

    {pick!==null&&!choice&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{display:"flex",gap:"0.5rem",marginBottom:"0.85rem"}}>
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}} onClick={()=>decide("stay")}
        style={{flex:1,padding:"0.75rem",borderRadius:11,border:`2px solid ${pal.warm}`,
          background:"none",color:pal.warmT,cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700}}>
        Stay: Door {pick+1}
      </motion.button>
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}} onClick={()=>decide("switch")}
        style={{flex:1,padding:"0.75rem",borderRadius:11,border:"none",
          background:pal.sage,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
          boxShadow:`0 4px 14px ${pal.sage}50`}}>
        Switch: Door {[0,1,2].find(d=>d!==pick&&d!==opened)+1}
      </motion.button>
    </motion.div>}

    {choice&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.85rem",
        background:win?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?`${pal.rust}26`:`${pal.rust}14`),
        border:`2px solid ${win?pal.sage:pal.rust}`}}>
      {/* The strategy leads and the outcome follows it, which is the
          pairing the record below is built out of. The verdict line is
          also the only place that records which strategy was played, and
          an exclamation mark with an emoji inside the sentence is
          cheerleading. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
        color:win?pal.sageT:pal.rustT,marginBottom:"0.3rem"}}>
        You chose to {choice}, and you {win?"won":"lost"}.
      </div>
      {/* This line reveals where the car was, which is the result of the
          round, so it is not the smallest text in the verdict box. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
        The car was behind Door {carDoor+1}. One round proves nothing, so play again or run the simulation below.
      </div>
      <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={playAgain}
        style={{padding:"0.6rem 1.2rem",borderRadius:10,border:"none",background:col,color:"#fff",
          cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:700}}>
        play again →
      </motion.button>
    </motion.div>}

    <div style={{padding:"0.85rem 1rem",borderRadius:13,marginBottom:"0.4rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:"0.55rem"}}>
        running record: stay vs switch
      </div>
      {[
        {label:"Stay",pct:stayPct,t:stats.stay.t,w:stats.stay.w,theo:33.3,c:pal.warm},
        {label:"Switch",pct:switchPct,t:stats.switch.t,w:stats.switch.w,theo:66.7,c:pal.sage},
      ].map(({label,pct,t,w,theo,c})=>(
        <div key={label} style={{marginBottom:"0.5rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",
            fontSize:"1rem",color:pal.ink2,marginBottom:"0.25rem"}}>
            <span style={{color:c,fontWeight:800}}>{label} ({w}/{t})</span>
            <span style={{fontWeight:700,color:c}}>{pct!==null?`${pct.toFixed(1)}%`:"·"} <span style={{opacity:0.6,color:pal.ink2,fontWeight:400}}>· theory {theo}%</span></span>
          </div>
          <div style={{height:8,borderRadius:4,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",overflow:"hidden"}}>
            <motion.div animate={{width:`${pct??0}%`}} transition={{type:"spring",stiffness:60,damping:16}}
              style={{height:"100%",background:c,borderRadius:4}}/>
          </div>
        </div>
      ))}
      <div style={{display:"flex",gap:"0.5rem",marginTop:"0.6rem"}}>
        <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.95}} onClick={()=>autoSim("stay",500)} disabled={autoRunning}
          style={{flex:1,padding:"0.5rem",borderRadius:9,border:`1.5px solid ${pal.warm}50`,
            background:"none",color:pal.warmT,cursor:autoRunning?"default":"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,opacity:autoRunning?0.5:1}}>
          simulate 500 stays
        </motion.button>
        <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.95}} onClick={()=>autoSim("switch",500)} disabled={autoRunning}
          style={{flex:1,padding:"0.5rem",borderRadius:9,border:`1.5px solid ${pal.sage}50`,
            background:"none",color:pal.sageT,cursor:autoRunning?"default":"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,opacity:autoRunning?0.5:1}}>
          simulate 500 switches
        </motion.button>
      </div>
    </div>

    {stats.stay.t+stats.switch.t>=40&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
      color:pal.ink,lineHeight:1.7,fontStyle:"italic",borderLeft:`3px solid ${col}50`,paddingLeft:"0.7rem",marginTop:"0.7rem"}}>
      Across {stats.stay.t+stats.switch.t} plays, staying won {stayPct!==null?stayPct.toFixed(0):"0"}% of the time
      and switching won {switchPct!==null?switchPct.toFixed(0):"0"}%. The host can never open your door or the car's,
      and that forced move is what quietly hands the switcher a 2-in-3 shot.
    </div>}
  </div>
}

function BirthdayParadoxGame({dark,col}){
  const pal=P(dark)
  const[n,setN]=useState(23)
  const[trials,setTrials]=useState(0)
  const[matches,setMatches]=useState(0)
  const[lastDraw,setLastDraw]=useState(null)
  const[autoRunning,setAutoRunning]=useState(false)
  const timerRef=useRef(null)
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])
  // Stopping the running batch is part of changing the room. A batch left
  // alive keeps drawing rooms of the OLD size from its closure, so the
  // observed bar fills with results for one room size while the label and the
  // theory line beside it name another.
  useEffect(()=>{
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    setAutoRunning(false)
    setTrials(0);setMatches(0);setLastDraw(null)
  },[n])

  const MONTH_DAYS=[31,28,31,30,31,30,31,31,30,31,30,31]
  const MONTH_NAMES=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
  function dayToDate(d){let m=0,r=d;while(r>=MONTH_DAYS[m]){r-=MONTH_DAYS[m];m++};return `${MONTH_NAMES[m]} ${r+1}`}

  function theoretical(nn){
    let noMatch=1
    for(let i=0;i<nn;i++) noMatch*=(365-i)/365
    return 1-noMatch
  }
  const theo=theoretical(n)

  function drawRoom(){
    const days=Array.from({length:n},()=>Math.floor(Math.random()*365))
    const seen={}
    let i1=-1,i2=-1
    for(let i=0;i<days.length;i++){
      if(seen[days[i]]!==undefined){i1=seen[days[i]];i2=i;break}
      seen[days[i]]=i
    }
    setLastDraw({days,hasMatch:i2!==-1,i1,i2})
    setTrials(t=>t+1)
    if(i2!==-1)setMatches(m=>m+1)
  }
  function simMany(total){
    if(autoRunning)return
    setAutoRunning(true)
    let added=0
    timerRef.current=setInterval(()=>{
      const batch=Math.min(50,total-added)
      let m=0
      for(let i=0;i<batch;i++){
        const seen=new Set()
        let matched=false
        for(let j=0;j<n;j++){
          const d=Math.floor(Math.random()*365)
          if(seen.has(d)){matched=true;break}
          seen.add(d)
        }
        if(matched)m++
      }
      setTrials(t=>t+batch)
      setMatches(mm=>mm+m)
      added+=batch
      if(added>=total){clearInterval(timerRef.current);timerRef.current=null;setAutoRunning(false)}
    },30)
  }
  function reset(){setTrials(0);setMatches(0);setLastDraw(null)}

  const empPct=trials>0?(matches/trials*100):null

  return<div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
      {/* The lead line states what the two figures beside the room mean,
          which is what makes filling it worth doing, rather than naming
          which control to move first. */}
      A room of {n} people, birthdays drawn at random. The figure beside the room size is
      what the formula predicts, and the bar below is what actually happens.
    </div>

    <div style={{marginBottom:"0.7rem"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.ink2,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>people in the room: {n}</span>
        <motion.span key={n} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,color:col}}>
          {(theo*100).toFixed(1)}% theoretical
        </motion.span>
      </div>
      <RangeSlider value={n} min={2} max={80} step={1} onChange={setN} color={col} dark={dark}/>
    </div>

    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.75rem",border:`2px solid ${col}45`}}>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0a0806":"#fff",minHeight:96,
        display:"flex",flexDirection:"column",justifyContent:"center"}}>
        {!lastDraw&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
          fontStyle:"italic",textAlign:"center"}}>
          Nobody in the room yet. Fill it and watch what {n} random birthdays get up to
        </div>}
        {lastDraw&&<>
          <div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:"0.65rem"}}>
            {lastDraw.days.map((d,i)=>{
              const hit=i===lastDraw.i1||i===lastDraw.i2
              return<motion.div key={i} initial={{opacity:0,scale:0.4}} animate={{opacity:1,scale:1}}
                transition={{delay:i*0.01}}
                style={{width:14,height:14,borderRadius:4,background:hit?pal.rust:col,opacity:hit?1:0.45}}/>
            })}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
            color:lastDraw.hasMatch?pal.rustT:pal.ink,textAlign:"center"}}>
            {/* The match line names the two red squares in the row above,
                which is what ties the picture to the sentence, and it opens
                with neither an emoji nor an exclamation. */}
            {lastDraw.hasMatch
              ?`Match: person ${lastDraw.i1+1} and person ${lastDraw.i2+1} were both born ${dayToDate(lastDraw.days[lastDraw.i1])}.`
              :`No match this time: all ${n} birthdays came out different.`}
          </div>
        </>}
      </div>
    </div>

    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
      <motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}} onClick={drawRoom}
        style={{flex:1,padding:"0.65rem",borderRadius:10,border:"none",background:col,color:"#fff",
          cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          boxShadow:`0 4px 14px ${col}50`}}>
        fill the room →
      </motion.button>
      <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}} onClick={()=>simMany(300)} disabled={autoRunning}
        style={{padding:"0.65rem 0.9rem",borderRadius:10,border:`1.5px solid ${col}50`,background:"none",
          color:col,cursor:autoRunning?"default":"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
          fontWeight:700,opacity:autoRunning?0.5:1}}>
        simulate 300 more
      </motion.button>
      {trials>0&&<motion.button whileTap={{scale:0.95}} onClick={reset}
        style={{padding:"0.65rem 0.9rem",borderRadius:10,border:`1.5px solid ${pal.bdr}`,background:"none",
          color:pal.ink2,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.82rem"}}>
        ↺ reset
      </motion.button>}
    </div>

    {trials>0&&<div style={{padding:"0.7rem 0.9rem",borderRadius:11,
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
      {/* The observed figure against the theoretical one is the entire point
          of running the playground, and the bar above them carries no numbers
          at all, so neither is printed at fine-print size. */}
      <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",
        fontSize:"1.15rem",marginBottom:"0.35rem"}}>
        <span style={{color:col,fontWeight:700}}>observed: {empPct.toFixed(1)}% ({matches}/{trials})</span>
        <span style={{color:pal.ink2}}>theory: {(theo*100).toFixed(1)}%</span>
      </div>
      <div style={{height:8,borderRadius:4,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",
        overflow:"hidden",position:"relative"}}>
        <motion.div animate={{width:`${empPct??0}%`}} transition={{type:"spring",stiffness:60,damping:16}}
          style={{height:"100%",background:col,borderRadius:4}}/>
        <div style={{position:"absolute",top:0,bottom:0,left:`${theo*100}%`,width:2,background:pal.ink2}}/>
      </div>
    </div>}
  </div>
}

function GamblersRuinGame({dark,col}){
  const pal=P(dark)
  const[edge,setEdge]=useState(0.5)
  const[history,setHistory]=useState([5])
  const[running,setRunning]=useState(false)
  const[batchRunning,setBatchRunning]=useState(false)
  const[stats,setStats]=useState({wins:0,total:0})
  const timerRef=useRef(null)
  const batchTimerRef=useRef(null)
  const recordedRef=useRef(false)
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current);if(batchTimerRef.current)clearInterval(batchTimerRef.current)}},[])

  const balance=history[history.length-1]
  const over=balance===0||balance===10

  useEffect(()=>{
    if(over&&!recordedRef.current){
      recordedRef.current=true
      setStats(s=>({wins:s.wins+(balance===10?1:0),total:s.total+1}))
    }
  },[history])

  function winProb(p){
    if(Math.abs(p-0.5)<1e-9)return 5/10
    const r=(1-p)/p
    return (1-Math.pow(r,5))/(1-Math.pow(r,10))
  }
  const theo=winProb(edge)

  function flip(){
    if(over||running)return
    // The coin is flipped here and the value that was rolled is appended. A
    // flip inside the updater happens twice when the updater is
    // double-invoked and the second result is the one kept.
    const nxt=balance+(Math.random()<edge?1:-1)
    setHistory(h=>[...h,nxt])
  }
  // The walk lives in a ref, the timer decides when to stop, and setHistory
  // only appends the balance the tick actually produced. An updater must be a
  // pure function of the previous state; React may run it twice, so flipping
  // the coin, clearing the interval and calling setRunning from inside the
  // setHistory updater flips two coins for one tick and tears the timer down
  // from inside a render phase.
  const balanceRef=useRef(history[history.length-1])
  useEffect(()=>{balanceRef.current=history[history.length-1]},[history])
  function autoPlay(){
    if(over||running)return
    setRunning(true)
    balanceRef.current=history[history.length-1]
    timerRef.current=setInterval(()=>{
      const cur=balanceRef.current
      if(cur===0||cur===10){
        clearInterval(timerRef.current);timerRef.current=null;setRunning(false);return
      }
      const nxt=cur+(Math.random()<edge?1:-1)
      balanceRef.current=nxt
      setHistory(h=>[...h,nxt])
      if(nxt===0||nxt===10){
        clearInterval(timerRef.current);timerRef.current=null;setRunning(false)
      }
    },150)
  }
  function newGame(){
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    setRunning(false)
    recordedRef.current=false
    setHistory([5])
  }
  function simMany(total){
    if(batchRunning)return
    setBatchRunning(true)
    let added=0
    batchTimerRef.current=setInterval(()=>{
      const batch=Math.min(50,total-added)
      let w=0
      for(let i=0;i<batch;i++){
        let bal=5
        while(bal>0&&bal<10){bal+=Math.random()<edge?1:-1}
        if(bal===10)w++
      }
      setStats(s=>({wins:s.wins+w,total:s.total+batch}))
      added+=batch
      if(added>=total){clearInterval(batchTimerRef.current);batchTimerRef.current=null;setBatchRunning(false)}
    },30)
  }

  const empPct=stats.total>0?(stats.wins/stats.total*100):null

  return<div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
      {/* The rules of the game stay; a tour of the controls that sit directly
          under this line does not. */}
      Start with €5. Each flip is +€1 or −€1, and you stop at €0 or €10. The edge below is
      your chance of winning a single flip.
    </div>

    <div style={{marginBottom:"0.75rem"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.ink2,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>chance of winning each flip: {(edge*100).toFixed(0)}%</span>
        <motion.span key={Math.round(edge*100)} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,color:col}}>
          theory: {(theo*100).toFixed(1)}%
        </motion.span>
      </div>
      {/* Changing the edge stops the running batch, as changing the birthday
          room does. A batch left playing at the old edge refills the observed
          bar with games nobody asked for, next to a theory figure for a
          different edge. */}
      <RangeSlider value={edge} min={0.4} max={0.6} step={0.01}
        onChange={v=>{
          if(batchTimerRef.current){clearInterval(batchTimerRef.current);batchTimerRef.current=null}
          setBatchRunning(false)
          setEdge(v);setStats({wins:0,total:0})
        }} color={col} dark={dark}/>
    </div>

    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.75rem",border:`2px solid ${col}45`}}>
      <div style={{padding:"1rem 1rem 0.7rem",background:dark?"#0a0806":"#fff"}}>
        <div style={{position:"relative",height:34,marginBottom:"0.5rem"}}>
          <div style={{position:"absolute",top:14,left:0,right:0,height:6,borderRadius:3,
            background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"}}/>
          <motion.div animate={{left:`${balance*10}%`}} transition={{type:"spring",stiffness:200,damping:20}}
            style={{position:"absolute",top:0,width:34,height:34,marginLeft:-17,borderRadius:"50%",
              background:over?(balance===10?pal.sage:pal.rust):col,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,color:"#fff",
              boxShadow:`0 3px 12px ${col}55`}}>
            €{balance}
          </motion.div>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",
          fontSize:"0.92rem",fontWeight:700,color:pal.ink2}}>
          <span>€0 · bust</span><span>€10 · target</span>
        </div>
      </div>
      {over&&<div style={{padding:"0.6rem 1rem",textAlign:"center",
        background:balance===10?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?`${pal.rust}26`:`${pal.rust}14`),
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
        color:balance===10?pal.sageT:pal.rustT}}>
        {/* The one sentence that reports the result carries neither an emoji
            nor an exclamation mark. */}
        {balance===10?"Reached the €10 target.":"Busted at €0."}
      </div>}
    </div>

    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.6rem",flexWrap:"wrap"}}>
      <motion.button whileHover={!over&&!running?{scale:1.04,y:-1}:{}} whileTap={{scale:0.95}}
        onClick={flip} disabled={over||running}
        style={{padding:"0.6rem 1rem",borderRadius:10,border:"none",
          background:over||running?`${col}40`:col,color:"#fff",cursor:over||running?"default":"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700}}>
        flip once
      </motion.button>
      <motion.button whileHover={!over&&!running?{scale:1.04,y:-1}:{}} whileTap={{scale:0.95}}
        onClick={autoPlay} disabled={over||running}
        style={{padding:"0.6rem 1rem",borderRadius:10,border:`1.5px solid ${col}50`,
          background:"none",color:col,cursor:over||running?"default":"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,opacity:over||running?0.5:1}}>
        {running?"playing…":"auto-play this game"}
      </motion.button>
      <motion.button whileTap={{scale:0.95}} onClick={newGame}
        style={{padding:"0.6rem 1rem",borderRadius:10,border:`1.5px solid ${pal.bdr}`,
          background:"none",color:pal.ink2,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem"}}>
        ↺ new game
      </motion.button>
    </div>

    <div style={{marginBottom:"0.75rem"}}>
      <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
        onClick={()=>simMany(500)} disabled={batchRunning}
        style={{width:"100%",padding:"0.6rem",borderRadius:10,border:"none",
          background:batchRunning?`${col}40`:col,color:"#fff",cursor:batchRunning?"default":"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:700}}>
        {batchRunning?"simulating…":"simulate 500 games instantly"}
      </motion.button>
    </div>

    {stats.total>0&&<div style={{padding:"0.7rem 0.9rem",borderRadius:11,
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
      {/* The observed figure against the theoretical one is the entire point
          of running the playground, and the bar above them carries no numbers
          at all, so neither is printed at fine-print size. */}
      <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",
        fontSize:"1.15rem",marginBottom:"0.35rem"}}>
        <span style={{color:col,fontWeight:700}}>observed: {empPct.toFixed(1)}% ({stats.wins}/{stats.total})</span>
        <span style={{color:pal.ink2}}>theory: {(theo*100).toFixed(1)}%</span>
      </div>
      <div style={{height:8,borderRadius:4,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",
        overflow:"hidden",position:"relative"}}>
        <motion.div animate={{width:`${empPct??0}%`}} transition={{type:"spring",stiffness:60,damping:16}}
          style={{height:"100%",background:col,borderRadius:4}}/>
        <div style={{position:"absolute",top:0,bottom:0,left:`${theo*100}%`,width:2,background:pal.ink2}}/>
      </div>
    </div>}
  </div>
}

function PROB_S8({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // RED is the palette's `rust`, split the way every other accent in this
  // module is split: the base for fills, borders and shadows, the tint for
  // anything that is type. As a literal it would be one fixed red in both
  // themes.
  const RED=pal.rust
  const REDT=pal.rustT

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Three problems that made fools of people who really should have known better. Including, once, me."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:RED,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:REDT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Probability in the Wild
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        Three problems that humiliated<br/>
        <span style={{color:REDT}}>Nobel laureates and PhDs.</span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.7rem"}}>
        Not one of these needs anything you have not already got. All three have produced
        confident, loud, published wrong answers from professors and statisticians.
      </div>
      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:REDT,
          background:dark?`${RED}22`:`${RED}12`,border:`1.5px solid ${RED}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>
          Play each one
        </span>
      </div>
    </motion.div>

    {/* Monty Hall */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",border:`2px solid ${pal.warm}45`,
      boxShadow:dark?`0 8px 28px ${pal.warm}20`:`0 5px 18px ${pal.warm}12`}}>
      <div style={{padding:"0.9rem 1.1rem",background:dark?`${pal.warm}15`:`${pal.warm}09`,
        borderBottom:`1.5px solid ${pal.warm}25`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.35rem"}}>
          <span style={{fontSize:"1.4rem"}}>🚪</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>
            The Monty Hall Problem
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
          lineHeight:1.6,fontStyle:"italic"}}>
          1990: Marilyn vos Savant published the correct answer and received 10,000 furious letters,
          many from PhDs. She was right. They weren't.
        </div>
      </div>
      <div style={{padding:"1rem 1.1rem",background:dark?"#0e0804":"#fdfaf7"}}>
        <MontyHallGame dark={dark} col={pal.warm}/>
      </div>
    </div>

    {/* Birthday Paradox */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",border:`2px solid ${pal.sage}45`,
      boxShadow:dark?`0 8px 28px ${pal.sage}20`:`0 5px 18px ${pal.sage}12`}}>
      <div style={{padding:"0.9rem 1.1rem",background:dark?`${pal.sage}15`:`${pal.sage}09`,
        borderBottom:`1.5px solid ${pal.sage}25`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.35rem"}}>
          <span style={{fontSize:"1.4rem"}}>🎂</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>
            The Birthday Paradox
          </div>
        </div>
        {/* The three paradox cards are siblings and are set in one scale.
            The 23-people claim is the surprise the playground exists to
            settle, so it is not fine print. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
          lineHeight:1.6,fontStyle:"italic"}}>
          Just 23 people already tips past 50% odds of a shared birthday. It never feels true until
          you draw the room yourself.
        </div>
      </div>
      <div style={{padding:"1rem 1.1rem",background:dark?"#060c08":"#f8fdf9"}}>
        <BirthdayParadoxGame dark={dark} col={pal.sage}/>
      </div>
    </div>

    {/* Gambler's Ruin */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",border:`2px solid ${RED}45`,
      boxShadow:dark?`0 8px 28px ${RED}20`:`0 5px 18px ${RED}12`}}>
      <div style={{padding:"0.9rem 1.1rem",background:dark?`${RED}15`:`${RED}09`,
        borderBottom:`1.5px solid ${RED}25`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.35rem"}}>
          <span style={{fontSize:"1.4rem"}}>🎲</span>
          {/* This title matches the other two paradox titles at 1.4rem, with
              the same standfirst size, so the third card does not read as a
              lesser sibling of the two above it. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>
            The Gambler's Ruin
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
          lineHeight:1.6,fontStyle:"italic"}}>
          "Stay long enough to get lucky" is how this theorem eats people alive. A tiny sustained
          edge becomes a near-certainty.
        </div>
      </div>
      <div style={{padding:"1rem 1.1rem",background:dark?"#120a04":"#fffaf6"}}>
        <GamblersRuinGame dark={dark} col={RED}/>
      </div>
    </div>

    {/* The payoff the intro slide promises. All three games are got wrong in
        the same specific way, and naming that way converts three memorable
        curiosities into one transferable diagnostic. Closing on "probability
        rewards those who count carefully" is a slogan: it tells a reader who
        got it wrong nothing about what went wrong. */}
    <div style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"0.9rem",
      border:`2px solid ${RED}`,background:dark?`${RED}14`:`${RED}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:REDT,marginBottom:"0.3rem"}}>
        The diagnosis, and it is the same one three times
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.55rem"}}>
        Your gut was not bad at arithmetic. It answered a{" "}
        <span style={{color:REDT}}>different question</span>.
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.9rem"}}>
        In each game the intuitive answer is the correct answer to some other
        problem. What went missing every time was the same thing: the{" "}
        <b style={{color:REDT,fontWeight:800}}>Ω the question is actually about</b>.
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
        {[
          {g:"Monty Hall",gut:"Two doors are left, so it must be 50-50.",
           real:<>The host is not a coin. He knows where the car is and always opens a loser, so the two remaining doors were never equally likely. Your door is still the 1 in 3 it was when you picked it, and all the rest of the probability has been squeezed onto the other one.</>},
          {g:"The Birthday Paradox",gut:"With 23 people, what are the odds anyone matches me?",
           real:<>Nobody asked about you. The question is whether <i>any</i> two of them match, and 23 people make <b style={{color:REDT,fontWeight:800}}>253 pairs</b>, not 22 comparisons. That is eleven times as many chances to collide as the ones intuition counted.</>},
          {g:"The Gambler's Ruin",gut:"Given enough time, my luck has to turn.",
           real:<>It does turn, repeatedly, and it is irrelevant. The Ω here is not one session, it is the whole sequence until somebody runs out of money, and against an opponent with unlimited funds you run out first even in a perfectly fair game. A house edge only makes it faster.</>},
        ].map(({g,gut,real},i)=>(
          <div key={i} style={{borderRadius:13,padding:"0.8rem 0.9rem",background:pal.card,
            border:`1.5px solid ${RED}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:REDT,marginBottom:"0.35rem"}}>{g}</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"0.55rem"}}>
              <div style={{borderLeft:`4px solid ${pal.ink2}`,paddingLeft:"0.65rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.15rem"}}>
                  what the gut answered
                </div>
                {/* The gut answer and the real Ω are the two halves of the
                    diagnosis this whole slide lands on, so both sit at the
                    body floor. */}
                <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.55,fontStyle:"italic"}}>{gut}</div>
              </div>
              <div style={{borderLeft:`4px solid ${RED}`,paddingLeft:"0.65rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:REDT,marginBottom:"0.15rem"}}>
                  what Ω actually was
                </div>
                <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.55}}>{real}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.85rem",paddingTop:"0.8rem",borderTop:`1px solid ${RED}44`,
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
        So the habit is not "be suspicious of your intuition", which is useless
        advice. It is one concrete question you can ask on a problem nobody has
        shown you: <b style={{color:REDT,fontWeight:800}}>what exactly is Ω here, and
        has anything I already know removed outcomes from it?</b>
      </div>
    </div>

    {/* The prompt spells out the host's habit, which is the fact the whole
        question turns on. */}
    {/* Flavour `last`: the banner carries that this is the closing
        question of the closing slide, so the bridge spends its words on
        the wrong-Ω diagnosis the three paradoxes share instead of
        announcing it. */}
    <MCQ dark={dark} topic="A host who is not random" flavour="last"
      bridge="The doors, the room full of birthdays and the slow bleed were three versions of one fault: an Ω that had quietly lost outcomes. Here are the doors again, with the host's habit spelled out."
      accent={RED}
      coachTip="Two doors left standing are not automatically two equal doors. One you picked blind; the other survived a choice made by somebody who knew where the car was."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          You picked a door. The host opened a <span style={{color:REDT}}>losing</span> one.
        </div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:RED,
            padding:"0.3rem 0.85rem",borderRadius:999}}>he always can, and always does</span>
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          If you <b style={{color:REDT}}>stay</b> with your original door, what is your
          chance of winning?
        </div>
      </>}
      options={[
        // Option balance. All three options state a reason somebody actually
        // gives. "as if the car had moved" is the slide telling the reader
        // that an option is absurd instead of letting it tempt anybody.
        "1/3, because your initial pick hasn't changed",
        "1/2, because two doors remain",
        "2/3, because the host revealed a loser",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={RED} items={[
          {term:"Stay", does:"Wins 1/3", note:"exactly the chance your first pick had before the host touched anything"},
          {term:"Switch", does:"Wins 2/3", note:"everything your first pick did not cover"},
        ]}/>
        <ExNote dark={dark} accent={RED} label="Why his move tells you nothing about YOUR door">
          He could always have opened a losing door, whatever you had picked. So watching him do it
          rules nothing out on your side and your original <strong>1/3</strong> stands. He is not
          giving you information. He is doing his job.
        </ExNote>
      </>}
      takeaway={<>Evidence only moves a probability if it was capable of NOT happening. An observation that was guaranteed regardless of the truth carries no information about it.</>}
      hint="Ask whether the host could have opened a losing door whichever one you picked first. Then the question that settles it: what can something that was going to happen either way possibly rule out?"
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.4rem"}}>
          Eight slides, and one question underneath all of them.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.55rem"}}>
          What is Ω? Counting needs it. Conditioning shrinks it. Bayes reweights it.
          The bell curve is what it looks like when you add a great many small pieces
          of it together. And every paradox on this slide was somebody using the
          wrong one.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          That is why probability is not a collection of formulas to recognise. It is{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>the discipline of naming your
          sample space before you trust an answer</b>, including when the answer feels
          obvious. Especially then.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Monty Hall · birthday paradox · gambler's ruin · every paradox is the wrong Ω · name Ω before answering"/>
      <Next dark={dark} onClick={next} label="Practice →"/>
    </motion.div>}
  </>
}


// ── No module-local practice mode ────────────────────────────────────────────
// There is no `PracticeMode` here and no `view==="practice"` render branch.
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. Every route into practice
// lands in PracticeSession.
//
// It would not be inert either. It would hold its own question bank, its own
// scoring and its own coach lines, all of them drifting away from the real
// practice engine where nobody can see the drift, and work spent on its
// questions is work spent on rows no learner can be shown. The only practice
// in this project is the one that actually runs.



function buildSlides(){
  return[
    {accent:"#c8602a",content:(dark,next)=><PROB_S0 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><PROB_S1 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><PROB_S2 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><PROB_S3 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><PROB_S4 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><PROB_S5 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><PROB_S6 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><PROB_S7 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><PROB_S8 dark={dark} next={next}/>},
  ]
}


export default function ProbabilityModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Module skips its own Learn/Practice
  // intro for such a visit, so this component must not open its OWN landing
  // page offering the same two choices again: being sent somewhere and then
  // asked where to go is not a deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index reached in this Learn session, and the
  // render below keeps each of those mounted forever afterwards, hidden with
  // CSS `display` when it is not the current one, so a slide's internal
  // state, answered questions, revealed hints, simulation counters, simply
  // sits there untouched until the reader comes back. Giving the visible
  // slide's subtree a `key={slide}` inside AnimatePresence makes React
  // unmount it completely on leaving and build a brand new one, with fresh
  // useState everywhere, on returning, so Previous brings a slide back as if
  // it were being seen for the first time. A slide never reached is still not
  // mounted at all, so nothing narrates or runs ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // The current slide is tracked here rather than only in goNext. Extending
  // `visited` from goNext alone leaves any other way of arriving at a slide,
  // Previous, or resuming a saved session at an index nobody walked to in
  // THIS session, moving `slide` to an index the render guard below still
  // counts as unvisited, and the page comes back empty with only the header
  // on it. Doing it here covers every route in, including ones added later,
  // instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides()

  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])

  // Each slide carries its own local SlideIntro: Pi narrates once per slide
  // visit, over content that is already fully visible and interactive, then
  // gets out of the way. A module-level auto-`coachSay` that fires the
  // instant a slide mounts or changes makes Pi talk twice over the same
  // transition.
  useEffect(()=>{piSilence();stopSpeaking()},[])

  function goNext(){
    if(slide===slides.length-1){onComplete?.();onGoToPractice?.();return}
    stopSpeaking()
    const next=Math.min(slide+1,slides.length-1)
    setSlide(next)
    setVisited(v=>v.has(next)?v:new Set(v).add(next))
    setTimeout(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
    },80)
  }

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

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
        marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
          <span style={{color:pal.warmT}}>P</span><span style={{color:pal.ink}}>(</span>
          <span style={{color:pal.sageT}}>A</span><span style={{color:pal.ink}}>|</span>
          <span style={{color:pal.sandT}}>B</span><span style={{color:pal.ink}}>)</span>
        </div>
        <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 78 Q 45 78 62 20 Q 75 62 90 20 Q 105 78 142 78" fill="none" stroke={pal.warm} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,
        color:pal.ink,marginBottom:"0.5rem"}}>
        Everyone thinks this is about luck. It is about counting.
      </h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,
        marginBottom:"1.6rem",maxWidth:560}}>
        Your instinct about uncertainty is wrong, reliably, and in ways that have been named
        after the people who first noticed. Coin flips, medical tests, casinos, machine learning.
        Every symbol in here exists because somebody got badly surprised and wanted to know why.
      </p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🎰",label:"Casino odds"},
          {icon:"🌦️",label:"Weather forecasting"},
          {icon:"🏥",label:"Medical test accuracy"},
          {icon:"🚗",label:"Insurance risk"},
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
      <ChapterVoice n={12} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Probability is not a feeling about the future. It is <b style={{color:pal.ink}}>one unit of certainty, split between the ways things can turn out</b>. Every paradox at the end of this chapter is somebody splitting it over the wrong cases.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[
          {key:"learn",icon:"🎲",label:"Learn",accent:pal.warm,
           desc:"Large numbers, unions, conditionals, Bayes, expected value, binomial, the normal curve, and three paradoxes that have ended friendships."},
          {key:"practice",icon:"⚙️",label:"Practice",accent:pal.sage,
           // The practice runner has neither a timer nor a streak.
           desc:"Sixteen questions, three lives, two hints. No clock, and no going back once an answer is in."},
        ].map(({key,icon,label,desc,accent})=>(
          <motion.button key={key}
            whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}}
            whileTap={{scale:0.97}}
            onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()}
            style={{background:pal.card,border:`2px solid ${pal.bdr}`,
              borderTop:`4px solid ${accent}`,borderRadius:16,
              padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",
              color:accent,marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"0.98rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )

  

  return(
    <div>
      <div style={{display:"flex",alignItems:"center",gap:"1rem",
        maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
        <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,
            padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.88rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
            textTransform:"uppercase",cursor:"pointer",minHeight:40,
            display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.warm}14`}}>
          <span aria-hidden="true">←</span> Previous
        </motion.button>
        <div style={{flex:1}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
          letterSpacing:"0.08em",color:pal.ink2}}>{slide+1} / {slides.length}</div>
      </div>
      {/* Every slide the reader has ever reached stays mounted here
          permanently (display:none when it is not the current one) instead of
          being swapped for a fresh instance on every navigation, so Previous
          returns to exactly how that slide was left. See the `visited` note
          near the top of this component. Framer Motion still plays each
          slide's own enter animation, but only the one time it first mounts:
          flipping `display` on an already-mounted node never re-triggers
          `initial` to `animate`, so revisiting a slide shows it instantly,
          mid-progress, with no replayed intro or coach narration.
          AnimatePresence is gone from here because nothing unmounts any
          more. */}
      <div style={{position:"relative",maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
        {slides.map((s,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,x:24}} animate={{opacity:1,x:0}}
                transition={{duration:0.3}}>
                <SlideScope id={"m12s"+i}>{s.content(darkMode,goNext)}</SlideScope>
              </motion.div>
            </div>
          )
        })}
        <div style={{height:"3rem"}}/>
      </div>
    </div>
  )
}
