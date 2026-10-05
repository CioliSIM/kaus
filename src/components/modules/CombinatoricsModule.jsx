import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
// No axios import: this module makes no network call. Every question in it is
// graded client-side.
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide, FixedLayer } from "../CoachCompanion"
import AskBlock from "../AskBlock"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626",viol:"#6030c0",gold:"#c89020"})
// Multi-digit unicode superscript exponents (e.g. "10¹²⁰") render with digits
// at inconsistent heights in most fonts, because the single-digit superscript
// codepoints come from different Unicode blocks. Any run of 2+ superscript
// digits is split out into a real <sup> with normal digits, which every font
// aligns correctly. Single superscript digits are left alone: they render
// fine.
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}
// ── playSound ────────────────────────────────────────────────────────────────
// One AudioContext, created on first use and reused. Building a new one per
// call and never closing it does not survive a Learn pass through this
// module, which fires the sound dozens of times: browsers cap live contexts
// per document (WebKit at four to six), so past the cap the constructor
// throws, the bare catch swallows it, and every sound in the module stays
// silent for the rest of the session with nothing in the console.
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

// ── deferred UI steps ────────────────────────────────────────────────────────
// Four setTimeout calls in this module schedule work (a focus, a coach line,
// a scroll). With no handle stored, a component unmounted inside the delay
// goes on firing into a dead tree and holds its closure alive, and the whole
// module unmounts on navigation. `later` is the same call with the handle
// kept and cleared on unmount. The same helper lives in SystemsModule.jsx.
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

// Anti-repeat picker for coach reaction lines. Each call site passes a ref of
// its own (useRef(-1)) so the exact same line never lands twice in a row
// there. The same helper lives in QuadraticModule.jsx.
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Shared pool for every MCQ's own inline feedback. A small animated Coach
// reacts inside the feedback box itself, the one spot on screen guaranteed
// visible the instant an answer lands, rather than through the corner
// CoachOverlay avatar and its bus. It fires on every answer, right or wrong.
const CORRECT_LINES = [
  "Yes. You counted the shape of it and never touched a single case.",
  "The order question came first, the formula second. That is the only hard part of this subject.",
  "Thousands of cases, and not one of them got written down. Still gets me.",
  "That is the multiplication principle doing all the work while you watch.",
  "Right lens. The arithmetic here was never the problem, choosing the lens was.",
  "Counting problems collapse the second the pattern shows up. That one just collapsed.",
  "Arrangements, not brute force. That switch is basically the whole chapter.",
]
const MCQ_WRONG_LINES = [
  "No. Ask the order question first: does swapping two of them make a different thing?",
  "Close. Something in there got counted twice, or something got counted never.",
  "Not that one. Permutations and combinations trade places here if you blink.",
  "Nope. Back to what is being chosen, and whether repeats are allowed.",
  "Off by a factor, which nearly always means an order assumption crept in.",
  "Not it. Read what is actually being counted. It is rarely what it looks like.",
]

// ── the challenge system ─────────────────────────────────────────────────────
// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction or the last one on this idea, so consecutive questions do not
// announce themselves identically. `bridge` gives Pi a line written for THAT
// question, carrying over from the thing the slide has just taught, which is
// the hand-over a generic tease was standing in for.
//
// There is no pool of fallback opening lines behind this: a challenge either
// has something worth saying or Pi stays quiet. A line that is not about the
// question and not about the slide stops being read by the third one.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic but does not speak on mount. It waits silently for the
// reader's own first move (a tap or drag anywhere, or a scroll) and only then
// speaks once, out of the way, and it never gates the content below it. The
// same component lives in QuadraticModule.jsx and takes {dark, beats}.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so Previous keeps the answers on it. A listener armed on
  // `window` does not care which slide is on screen, so the click on Next is
  // a pointerdown that opens the LEAVING slide's intro while it is hidden,
  // and its Coach speaks with priority, which by design interrupts whatever
  // else is talking. Two guides then advance their beats against each other,
  // each killing the other's line, and the box on screen appears, dies mid
  // sentence and comes back.
  //
  // An intro therefore has to know whether it is the one on screen. A slide
  // hidden with display:none has no offsetParent, while a slide that is
  // merely scrolled past still has one, and that is exactly the distinction
  // needed.
  const onScreen = () => {
    const el = anchorRef.current
    return !!el && el.offsetParent !== null
  }

  useEffect(() => {
    let fired = false
    function trigger() {
      // Another slide's intro: stay armed and let the visible one take it.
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
  // the voice channel and fight the next slide's intro for it. It closes.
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
function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(96,48,192,0.15)":"rgba(96,48,192,0.08)",border:`1.5px solid ${pal.viol}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.viol,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.viol}44`}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.viol,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.viol}44`}}>{label||"Got it →"}</motion.button>}
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two
// mean "correct" and "incorrect" everywhere in this app, and an option must
// not look like it is already giving the answer away before it is picked.
const OPT_HUES = (dark) => dark
  ? ["#d4703a", "#5b8fb9", "#b89848", "#8f6bb0"]
  : ["#c8602a", "#3f7296", "#a8893e", "#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// One paragraph per explanation gives every explanation in the module the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead; a call site picks the one
// or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted (ordered vs not)
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.viol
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
  const col=accent||pal.viol
  // The steps hang off one accent rail, each arriving under the one before
  // it, and the final line, where the answer lands, carries the weight.
  // Numbered boxes make an argument look like an assembly manual, and the
  // digit tells the reader nothing the order of the lines has not said.
  return<div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
    {steps.map((st,i)=>{
      const last=i===steps.length-1
      return<motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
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
    })}
  </div>
}

export function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.viol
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

// The closed hint button carries a slow looping pulse-ring and a periodic
// wiggle on the bulb, the standard cue that there is something here to try.
// The reveal gets a gradient header, a spring-in bulb pop and a soft shadow,
// so asking for the hint reads as a small reward rather than a plain expand.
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
        {/* The hint payload gets as much care as the button that opens
            it: the text steps to 1.25rem, a string hint arrives one
            sentence at a time with a stagger instead of as a block, and
            anything an author marked with <strong> picks up the same
            tinted monospace treatment the explanation panel uses, so a
            formula inside a hint reads as a formula. None of it requires
            a call site to change. */}
        <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",border:`1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
          {/* Pi hands the hint over directly, and each sentence is a beat
              of its own, which turns a two-sentence hint into two visible
              moves instead of one grey lump. Pi is silent here on
              purpose: the text alongside IS the delivery, and a second
              voice reading it over the challenge coach would be two Pis
              at once. */}
          {/* The beats carry no numbers. A 0.72rem digit inside a 22px
              filled disc is too small to read comfortably and too heavy
              to ignore, so it takes the eye off the sentence without
              being legible itself, and it carries no information either:
              two or three sentences read top to bottom already ARE in
              order.

              A thread stands in its place, a hairline rail with a dot on
              each beat, which is the same sequence expressed by position
              instead of by notation. The last dot wears a soft ring, so
              the payoff line is marked as the landing point without a
              word.

              The dots align themselves. Each marker sits in a cell
              exactly one line-height tall and centres inside it, so it
              lands on the first line at any type size, and the rail runs
              from the first dot's centre to the last one's by
              construction. A hand-tuned `marginTop` on the marker drifts
              the moment the type size changes. */}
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

// The shared "CHALLENGE" banner every question in this module opens with: an
// icon, the word itself, the per-question label as a filled pill and a
// gradient rule underneath, so there is zero ambiguity that the slide just
// switched from reading to being tested. `flavour` swaps the icon, the
// headline and the rule style, so consecutive questions do not all open the
// same way; a call site that passes no flavour still gets an ordinary "Put it
// to work" banner.
function ChallengeBanner({col,label,dark,flavour="work"}){
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return<>
    <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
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
      ? <div style={{position:"relative",height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the test, ABOVE the question, because it
// is about the lesson just read rather than about a question not yet
// reached.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return(
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
    </div>
  )
}

// No spoken read of the question sits above the options. How such a line
// LOOKS is the wrong question: one whose content is that the options are
// options earns none of the reader's attention however well it is drawn, and
// a slide is judged by what it makes the reader read. What pays for itself
// stays: the hand-over above the arena, because it is about the lesson just
// left; the hint, because the reader asks for it; and `coachTip`, which
// CoachRead renders inside the question card, under the prompt it reads.

// The scoped rule below turns every <strong> already written into an
// explanation string into a monospace tinted value in ITS OWN inline colour,
// so computed values and punchlines pop out of the prose with no rewriting of
// the explanation content. The value keeps its monospace and takes a coloured
// rule underneath rather than a grey block around it: a block cuts the
// sentence into pieces and says only that the number is a number, while the
// words either side, which are what give it meaning, end up visually demoted.
//
// An optional `takeaway` carries the one generalisable line worth taking to
// the next question. It sits ABOVE the working, at heading size, on its own
// tinted strip, because underneath everything is the one place a reader stops
// reading.
//
// Two blocks in this file render this markup, here and the
// inclusion-exclusion predict panel, and they share the rule from here so
// they cannot drift apart.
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
function ExplainPanel({children,dark,col}){
  const pal=P(dark)
  return<div className="mcq-explain">
    <style>{MCQ_EXPLAIN_CSS}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:col||pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}
// ── the slide verdict ────────────────────────────────────────────────────────
// A slide that ends exactly the same way whether the reader walked straight
// through it or fought it for twenty minutes is dead furniture. Every
// question on a slide reports how it went, first try or not, hint opened or
// not, and Pi reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide that had to be come back to gets
// the better sentence, because it is the one that actually taught something.
//
// The slide a question belongs to arrives through context, so a question
// buried three helper components deep still lands in the right tally with
// nothing threading an id down to it by hand.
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




// Every question goes through this wrapper, so the slide it sits on knows how
// it went. The card itself is untouched: this only watches.
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.viol
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and reused as BOTH the visible
  // header text and the message handed to the embedded Coach, so whatever is
  // said out loud (if speech succeeds) always matches what is already on
  // screen (which never depends on speech succeeding).
  const[reaction,setReaction]=useState("")
  // A slide mounting several questions can hand down ONE shared anti-repeat
  // ref pair, so two adjacent questions never land on the same reaction line.
  // A ref born fresh inside each instance only ever stops ONE question from
  // repeating itself. A single-question slide passes nothing and keeps these
  // private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A challenge either has something worth saying about itself (`coachTip`,
  // the rule that applies, the trap, what to look at first; or `bridge`,
  // about the lesson it comes out of) or Pi stays quiet. Nothing gates the
  // read of the question on the hand-over finishing.
  //
  // The challenge is a self-contained arena rather than a flat card on the
  // same background as the lesson above it: its own bordered, tinted panel
  // with a soft glow in the slide's colour, so the reader can SEE where the
  // reading stops and the test starts without reading a word. The question
  // sits in a card of its own at 1.55rem, and the options are a responsive
  // grid rather than a column, each letter with its own hue, dealing
  // themselves in one at a time.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* The hand-over line sits ABOVE the banner: it is about the lesson
        the reader has just finished, not about the question below. */}
    <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
    <div style={{position:"relative"}}>
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    {/* The question, in a card of its own, so it is never mistaken for
        one more paragraph of the lesson. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi sits INSIDE this card, under the prompt it reads, and silent.
          Placed above the card, Pi would be commenting on a question the
          reader has not reached yet. It shows only before a pick: once
          the feedback box below has its own Coach reacting to the actual
          answer, this one has nothing left to add. */}
      {/* This is where `coachTip` is rendered: Pi's read of the question,
          under the ask. Destructuring it without rendering it anywhere
          leaves every one of these reads written and never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="comb-mcq"/>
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
          onClick={()=>{
            if(ok)return
            setSel(i)
            const right=i===newCorrect
            setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(MCQ_WRONG_LINES,wrongMsgRef))
            if(right){playSound("correct");onAnswer(true)}else{playSound("wrong");onAnswer(false)}
          }}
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
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Right":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* The point leads, the working follows. A wrong pick here is not
          final, because the card stays live and invites another go, so
          the takeaway waits with the rest rather than handing the answer
          over mid-retry. */}
      {ok
        ?<div style={{display:"flex",flexDirection:"column",gap:"0.75rem"}}>
          <Takeaway dark={dark}>{takeaway}</Takeaway>
          <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
        </div>
        :<div style={{fontSize:"1.1rem",color:pal.ink,lineHeight:1.75}}>Card is still open. Go again.</div>}
    </motion.div>}
  </div>
}
// Every question in this module is an MCQ. There is no numeric-entry
// component here, so nothing in this file reads a typed answer or checks one
// against a backend.

// Custom drag-based slider: a pointer-driven horizontal track with a big
// draggable knob, in place of a native <input type="range">, so every value
// here is set by an actual drag gesture rather than by a browser widget.
function RangeSlider({value,min,max,step=1,onChange,color,dark}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const trackBg=dark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.07)"
  function valAt(clientX){
    if(!trackRef.current)return value
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
    const raw=min+t*(max-min)
    const snapped=Math.round(raw/step)*step
    return Math.min(max,Math.max(min,snapped))
  }
  function down(e){
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    onChange(valAt(e.clientX))
  }
  function move(e){if(dragging)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=max>min?Math.max(0,Math.min(100,(value-min)/(max-min)*100)):0
  return <div style={{width:"100%"}}>
    <div ref={trackRef}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{position:"relative",width:"100%",height:40,borderRadius:16,
        touchAction:"none",cursor:dragging?"grabbing":"pointer",
        background:trackBg}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,
        borderRadius:"16px 0 0 16px",
        background:dark?`${color}38`:`${color}28`}}/>
      <motion.div animate={{left:`${pct}%`}}
        transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:32}}
        style={{position:"absolute",top:"50%",width:32,height:32,borderRadius:"50%",
          background:color,border:`3px solid ${dark?"#1a1510":"#ffffff"}`,
          boxShadow:"0 3px 10px rgba(0,0,0,0.35)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  </div>
}

// ── S0: Module intro ──────────────────────────────────────────────────────────
// The concept hook, with no UI-mechanic instructions: the slide introduces
// the idea before the reader has met any of the interactive controls. It is
// built around a single puzzle board that keeps reshuffling itself, the same
// four tiles cycling through the module's three real-world settings, with
// the core idea and the coming attractions anchored onto that board instead
// of living in separate card rows. No numbers are computed here; that
// discovery belongs to the slides ahead.
function COMB_S0({next,dark}){
  const pal=P(dark)
  const STAGES=[
    {icon:"🔐",label:"Password security",tiles:["A","7","q","$"]},
    {icon:"🃏",label:"Card games",tiles:["♠","♥","♦","♣"]},
    {icon:"🎂",label:"The birthday paradox",tiles:["🧑","🧒","👩","👨"]},
  ]
  const BUILD=[
    {icon:"🎯",text:"Count things you could never finish listing"},
    {icon:"🔀",text:<>Tell <strong style={{color:pal.viol}}>permutations</strong> and <strong style={{color:pal.viol}}>combinations</strong> apart, for good</>},
    {icon:"🔑",text:"See why a long password is not worth anyone's time to break"},
  ]
  const [stageIdx,setStageIdx]=useState(0)
  const [order,setOrder]=useState([0,1,2,3])
  useEffect(()=>{
    // The permutation is drawn here and handed to the updater already
    // finished. Calling Math.random() INSIDE a state updater is unsafe:
    // React is free to call an updater more than once for a single dispatch,
    // so the tile order that reaches the screen need not be the one that tick
    // produced. It starts from the identity each tick rather than
    // re-shuffling whatever is on screen.
    const shuffleTimer=setInterval(()=>{
      const arr=[0,1,2,3]
      for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}
      setOrder(arr)
    },1500)
    const stageTimer=setInterval(()=>{ setStageIdx(s=>(s+1)%STAGES.length) },4500)
    return ()=>{clearInterval(shuffleTimer);clearInterval(stageTimer)}
  },[])
  const stage=STAGES[stageIdx]
  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Watch the tiles down there. Every reshuffle is a different thing, and that is the entire subject."},
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.91rem",fontWeight:700,letterSpacing:"0.2em",
          textTransform:"uppercase",color:pal.viol}}>
          Combinatorics
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"1.2rem",textAlign:"center"}}>
        You make hundreds of choices a day and count none of them.<br/>
        <span style={{color:pal.viol}}>Here is how to count the ways it could have gone instead.</span>
      </div>
    </motion.div>

    {/* The puzzle board, the hero visual. Same four tiles, endlessly
        reshuffling, cycling through the module's three real-world
        settings instead of sitting in three separate example cards. */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}} transition={{delay:0.1}}
      style={{borderRadius:20,padding:"1.3rem 1.2rem",marginBottom:"1.1rem",textAlign:"center",
        background:dark?`linear-gradient(135deg, ${pal.viol}20 0%, #1a1510 70%)`:`linear-gradient(135deg, ${pal.viol}14 0%, #fffdf8 70%)`,
        border:`2px solid ${pal.viol}55`}}>

      <AnimatePresence mode="wait">
        <motion.div key={stageIdx} initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
          transition={{duration:0.35}}
          style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.5rem",marginBottom:"1rem"}}>
          <span style={{fontSize:"1.3rem"}}>{stage.icon}</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            color:pal.viol,textTransform:"uppercase",letterSpacing:"0.08em"}}>{stage.label}</span>
        </motion.div>
      </AnimatePresence>

      <div style={{display:"flex",justifyContent:"center",gap:"0.6rem",marginBottom:"1rem",flexWrap:"wrap"}}>
        {order.map(origIdx=>(
          <motion.div key={`${stageIdx}-${origIdx}`} layout
            transition={{type:"spring",stiffness:350,damping:26}}
            initial={{opacity:0,scale:0.6}} animate={{opacity:1,scale:1}}
            style={{width:"3.6rem",height:"3.6rem",borderRadius:12,display:"flex",
              alignItems:"center",justifyContent:"center",fontSize:"1.5rem",fontWeight:700,
              background:pal.card,border:`2px solid ${pal.viol}`,
              boxShadow:dark?"0 4px 14px rgba(0,0,0,0.4)":"0 4px 12px rgba(0,0,0,0.12)"}}>
            {STAGES[stageIdx].tiles[origIdx]}
          </motion.div>
        ))}
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontStyle:"italic",
        color:pal.ink2,lineHeight:1.6}}>
        Same four tiles. Swap any two, and it's already a different arrangement.
      </div>
    </motion.div>

    {/* The core idea, anchored directly beneath the board it just came
        from. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{textAlign:"center",marginBottom:"1.1rem"}}>
      {/* This product IS the module, so it gets hero size, and its name
          sits on a readable line rather than in a 0.82rem caption. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:700,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.5rem"}}>
        The multiplication principle
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",color:pal.viol,fontWeight:700,
        letterSpacing:"-0.02em",lineHeight:1.15}}>
        n<sub>1</sub> × n<sub>2</sub> × ... × n<sub>k</sub>
      </div>
      {/* The two lines a strong student would write down: what the
          product MEANS, and when to reach for it. At hero size with
          neither, it reads as a logo rather than a tool. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        marginTop:"0.6rem",lineHeight:1.6,fontWeight:600}}>
        A choice made in <span style={{color:pal.viol,fontWeight:800}}>k stages</span>, with{" "}
        <span style={{color:pal.viol,fontWeight:800}}>n<sub>i</sub></span> options at stage i.
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,marginTop:"0.35rem",lineHeight:1.65}}>
        Reach for it the second a decision splits into steps that do not care
        what the other steps did.
      </div>
    </motion.div>

    {/* Permutations, combinations and stars-and-bars are one idea, not
        four unrelated formulas: multiply the stages, then divide out
        exactly the distinctions you decided not to make. Said here, once,
        before any of them appear, it turns the rest of the module into
        variations on a theme the reader already holds. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{borderRadius:18,padding:"1.15rem 1.25rem",marginBottom:"1.1rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.4rem"}}>
        There is only <span style={{color:pal.sageT}}>one</span> counting formula in this chapter.
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        Multiply the stages. Then <b style={{color:pal.sageT,fontWeight:800}}>divide by the
        distinctions you decided not to make</b>. Every named formula ahead is that
        sentence with a different divisor.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:"0.6rem"}}>
        {[
          {name:"Order counts",div:"divide by 1",note:"nothing is being blurred, so the raw product stands"},
          {name:"Order ignored",div:"divide by k!",note:"the k! shuffles of one chosen set all meant the same thing"},
          {name:"Identical items",div:"divide by each group's own shuffles",note:"swapping two copies changed nothing you can see"},
        ].map(({name,div,note},i)=>(
          <motion.div key={i} initial={{opacity:0,scale:0.93}} animate={{opacity:1,scale:1}}
            transition={{delay:0.55+i*0.1,type:"spring",stiffness:300}}
            style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
              border:`1.5px solid ${pal.sage}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.25rem"}}>{name}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",fontWeight:800,
              color:pal.ink,lineHeight:1.3,marginBottom:"0.25rem"}}>{div}</div>
            {/* This card's body carries the idea of the card, so it sits
                at the 1.15rem body floor; under it, the one line that
                says what the symbol MEANS reads smaller than the label
                naming it. */}
            <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.5}}>{note}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* The two words that carry the claim stand out from the rest,
        instead of three flat italic lines in one colour. */}
    <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1.1rem",marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.35rem"}}>
        Counting <span style={{color:pal.viol}}>without listing</span>.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
        You never list a thing. You find the structure that hands you the total,
        which is the only reason a number like{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.viol,fontWeight:700}}>10⁸⁰</span>{" "}
        gets an answer instead of a shrug.
      </div>
    </div>

    {/* What is ahead: an assembly line of tags, not a row of matching
        cards. */}
    <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"center",
      gap:"0.4rem",marginBottom:"1rem"}}>
      {BUILD.map((c,i)=>([
        <motion.div key={`tag${i}`} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.1}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",padding:"0.55rem 0.9rem",
            borderRadius:12,border:`1.5px solid ${pal.bdr}`,background:pal.card,maxWidth:220}}>
          <span style={{fontSize:"1.15rem",flexShrink:0}}>{c.icon}</span>
          <span style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.4}}>{c.text}</span>
        </motion.div>,
        i<BUILD.length-1 && <span key={`arrow${i}`} style={{color:pal.ink2,fontSize:"1.1rem"}}>→</span>
      ]))}
    </div>

    <div style={{textAlign:"center",fontSize:"1.05rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.4rem"}}>
      Nothing here gets explained at you first. You build it, then it gets a name.
    </div>

    <Next dark={dark} onClick={next} label="Let's start →"/>
  </>
}

function COMB_S1({next,dark}){
  const pal=P(dark)
  const SHIRTS=["#c04030","#3060c0","#308050","#c08030"]
  const PANTS=["#2a2a3a","#5a4030","#3a5a3a"]
  const SHOES=["#1a1a1a","#8a6040","#c0c0b0"]
  const[shirt,setShirt]=useState(null)
  const[pant,setPant]=useState(null)
  const[shoe,setShoe]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const chosen=shirt!==null&&pant!==null&&shoe!==null
  const partialCount=(shirt!==null?1:SHIRTS.length)*(pant!==null?1:PANTS.length)*(shoe!==null?1:SHOES.length)

  function reset(){setShirt(null);setPant(null);setShoe(null)}

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Lock in a shirt and watch a whole factor disappear. That is the principle running backwards."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>

      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.1rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.12em"}}>
          The Multiplication Principle
        </div>
      </div>

      {/* The three counts ARE the slide, so they carry hero size, and
          each wears the colour it keeps in the live product strip below.
          The structural point is one line and the stage direction a two
          word pill, rather than a five line bridge paragraph narrating
          the exercise. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,letterSpacing:"-0.02em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem",textAlign:"center"}}>
        <span style={{color:pal.warmT}}>4</span> shirts{" · "}
        <span style={{color:pal.sageT}}>3</span> pants{" · "}
        <span style={{color:pal.sandT}}>3</span> shoes
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
        color:pal.viol,lineHeight:1.4,marginBottom:"0.7rem",textAlign:"center"}}>
        So how many outfits is that? Not shirts. Outfits.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.9rem",textAlign:"center"}}>
        Every shirt pairs with every pair of pants, and every one of those with every pair of shoes.
      </div>
      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.viol,
          background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>
          Tap a shirt
        </span>
      </div>

      {/* Every interactive element states what it lets the reader change,
          what to watch while changing it, and what it proves; with an
          affordance pill and no stated point, the builder can be tapped
          through for nothing. The third chip is the one that matters:
          fixing a choice collapses one factor to 1, which is the
          multiplication principle running backwards. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",
        gap:"0.5rem",marginBottom:"1rem"}}>
        {[
          {k:"Change",v:<>which shirt, pants and shoes are <b style={{color:pal.viol}}>locked in</b></>},
          {k:"Watch",v:<>the factor of the row you just locked drop to <b style={{color:pal.viol}}>1</b></>},
          {k:"It proves",v:<>the total is a <b style={{color:pal.viol}}>product</b>, because pinning one stage divides the rest untouched</>},
        ].map(({k,v},i)=>(
          <div key={i} style={{borderRadius:11,padding:"0.6rem 0.8rem",background:pal.card,
            border:`1.5px solid ${i===2?pal.viol:pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",
              color:i===2?pal.viol:pal.ink2,marginBottom:"0.2rem"}}>{k}</div>
            {/* This card's body carries the idea of the card, so it sits
                at the 1.15rem body floor; under it, the one line that
                says what the symbol MEANS reads smaller than the label
                naming it. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.5}}>{v}</div>
          </div>
        ))}
      </div>

    </motion.div>

    {/* Outfit builder */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      {/* Header */}
      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"rgba(255,255,255,0.6)"}}>
          outfit builder
        </div>
        <motion.div key={partialCount} initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:"#fff",fontWeight:700,
            textShadow:chosen?"0 0 16px rgba(255,255,200,0.6)":"none"}}>
          {chosen?"1 outfit selected":`${partialCount} possible`}
        </motion.div>
      </div>

      {/* Clothes picker */}
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        {[
          {label:"Shirt",items:SHIRTS,sel:shirt,setSel:setShirt,choices:SHIRTS.length,tint:pal.warm},
          {label:"Pants",items:PANTS,sel:pant,setSel:setPant,choices:PANTS.length,tint:pal.sage},
          {label:"Shoes",items:SHOES,sel:shoe,setSel:setShoe,choices:SHOES.length,tint:pal.sand},
        ].map(({label,items,sel,setSel,choices,tint},gi)=>(
          <div key={label} style={{marginBottom:gi<2?"0.85rem":0}}>
            {/* Each row is tinted with the exact colour its count wears
                in the live product strip below, so a number can be traced
                back to its row without reading either label. */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"0.4rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:tint,fontWeight:700}}>{label}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                color:sel!==null?tint:pal.ink2,fontWeight:sel!==null?700:400}}>
                {sel!==null?`1 of ${choices} chosen`:`${choices} choices`}
              </span>
            </div>
            <div style={{display:"flex",gap:"0.5rem"}}>
              {items.map((col,i)=>(
                <div key={i} style={{position:"relative",flexShrink:0}}>
                  {/* The affordance is a pulsing ring on the very first
                      row, not a sentence telling the reader to tap
                      something. */}
                  {gi===0&&shirt===null&&<motion.div
                    animate={{boxShadow:[`0 0 0 0 ${pal.warm}00`,`0 0 0 8px ${pal.warm}33`,`0 0 0 0 ${pal.warm}00`]}}
                    transition={{duration:1.8,repeat:Infinity,ease:"easeInOut",delay:i*0.12}}
                    style={{position:"absolute",inset:0,borderRadius:10,pointerEvents:"none"}}/>}
                  <motion.button whileHover={{scale:1.08,y:-2}} whileTap={{scale:0.95}}
                    onClick={()=>setSel(sel===i?null:i)}
                    style={{width:44,height:44,borderRadius:10,border:"none",
                      background:col,cursor:"pointer",display:"block",
                      boxShadow:sel===i?`0 0 0 3px #fff, 0 0 0 5px ${tint}`:"0 2px 8px rgba(0,0,0,0.2)",
                      transition:"box-shadow 0.15s",opacity:sel!==null&&sel!==i?0.35:1}}/>
                </div>
              ))}
              {sel!==null&&<motion.button initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                onClick={()=>setSel(null)}
                style={{background:"none",border:`1px solid ${pal.viol}44`,borderRadius:8,
                  padding:"0 0.6rem",cursor:"pointer",fontFamily:"'DM Mono',monospace",
                  fontSize:"0.88rem",color:pal.ink2}}>×</motion.button>}
            </div>
          </div>
        ))}
      </div>

      {/* Multiplication display */}
      <div style={{padding:"0.75rem 1.2rem",background:dark?"rgba(0,0,0,0.2)":"rgba(96,48,192,0.05)",
        borderTop:`1px solid ${pal.viol}22`}}>
        {/* This product is the mathematical object the slide teaches, so
            it is the biggest thing in the builder, with every factor
            popping on change and colour matched to its own picker row. */}
        <div style={{display:"flex",alignItems:"baseline",gap:"0.45rem",justifyContent:"center",
          flexWrap:"wrap",fontFamily:"'DM Mono',monospace",fontSize:"2.3rem",fontWeight:800}}>
          {[
            {n:shirt!==null?1:SHIRTS.length,col:pal.warm,label:"shirts"},
            {n:pant!==null?1:PANTS.length,col:pal.sage,label:"pants"},
            {n:shoe!==null?1:SHOES.length,col:pal.sand,label:"shoes"},
          ].map(({n,col,label},i)=>(
            <span key={label} style={{display:"flex",alignItems:"baseline",gap:"0.3rem"}}>
              {i>0&&<span style={{color:pal.ink2,fontWeight:400}}>×</span>}
              <motion.span key={n} initial={{scale:1.35}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{display:"inline-block",color:col}}>{n}</motion.span>
              <span style={{fontSize:"0.95rem",color:col,fontWeight:600,opacity:0.85}}>{label}</span>
            </span>
          ))}
          <span style={{color:pal.ink2,fontWeight:400}}>=</span>
          <motion.span key={partialCount} initial={{scale:1.45}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.viol,fontSize:"2.6rem"}}>
            {partialCount}
          </motion.span>
        </div>
        {/* The caption reads the live count rather than guessing which
            rows are open, so it is true in all eight states and names
            what the number above it means. Branching on the shirt first
            prints "Each pair of pants still leads to 3 shoes" with a
            shirt and a pair of shoes locked and the pants open, while the
            shoes are plainly pinned to one. */}
        <div style={{textAlign:"center",marginTop:"0.45rem",fontFamily:"'Fraunces',serif",
          fontSize:"1.15rem",color:pal.ink2,lineHeight:1.55}}>
          {chosen?"One specific path through the tree."
            :(shirt!==null||pant!==null||shoe!==null)
              ?`${partialCount} outfits still fit what you have locked in.`
              :"36 outfits sitting there, and you have ruled out none of them."}
        </div>
        {(shirt!==null||pant!==null||shoe!==null)&&
          <div style={{textAlign:"center",marginTop:"0.4rem"}}>
            <motion.button whileHover={{scale:1.05,borderColor:pal.viol,color:pal.viol}} whileTap={{scale:0.97}} onClick={reset}
              style={{background:"none",border:`1px solid ${pal.viol}44`,borderRadius:8,
                padding:"0.25rem 0.75rem",cursor:"pointer",fontFamily:"'DM Mono',monospace",
                fontSize:"0.88rem",color:pal.ink2}}>
              reset
            </motion.button>
          </div>}
      </div>
    </div>

    {/* Key insight: tree metaphor, two columns. */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.viol}30`}}>
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.08)",
        padding:"0.5rem 1rem",borderBottom:`1px solid ${pal.viol}20`}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.viol,letterSpacing:"0.08em",textTransform:"uppercase"}}>Why it works</span>
      </div>
      <div style={{padding:"0.85rem 1rem",display:"grid",gridTemplateColumns:"auto 1fr",
        gap:"0.75rem 1rem",alignItems:"start",
        background:dark?"rgba(0,0,0,0.12)":"rgba(255,255,255,0.6)"}}>
        {/* Tree visual: mini SVG. */}
        <div style={{display:"flex",flexDirection:"column",gap:0,
          fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",lineHeight:1.85,
          fontWeight:700,paddingTop:"0.1rem"}}>
          <span style={{color:pal.warmT}}>4 shirts</span>
          <span style={{paddingLeft:"0.6rem",color:pal.sageT}}>{"+-- 3 pants"}</span>
          <span style={{paddingLeft:"1.2rem",color:pal.sandT}}>{"+-- 3 shoes"}</span>
          <span style={{paddingLeft:"0.6rem",color:pal.sageT}}>{"+-- 3 pants"}</span>
          <span style={{paddingLeft:"1.2rem",color:pal.sandT}}>{"+-- 3 shoes"}</span>
          <span style={{paddingLeft:"0.6rem",color:pal.sageT}}>{"+-- ..."}</span>
        </div>
        {/* Every factor matches its picker row. Painting the 3 for shoes
            violet here while the live strip above paints it sand puts two
            colours on one quantity on a single slide. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
          Think of it as a <strong style={{color:pal.viol}}>decision tree</strong>.
          The first choice branches into 4. Each branch splits into 3 (pants).
          Each of those into 3 more (shoes).<br/>
          Total leaves:{" "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>4</span>
          {" × "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:700}}>3</span>
          {" × "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700}}>3</span>
          {" = "}
          <strong style={{color:pal.viol,fontSize:"1.35rem"}}>36</strong>.
        </div>
      </div>
    </div>

    {/* The English word between the stages decides the operator, and it
        is taught here before it is asked for. The question below offers
        3×5×4 against 3+5+4, so naming the rule only in the badge that
        appears on success asks for a rule the slide has not taught. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.52rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.7rem",textAlign:"center"}}>
        One word decides <span style={{color:pal.viol}}>×</span> or{" "}
        <span style={{color:pal.sageT}}>+</span>.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:"0.7rem"}}>
        <div style={{borderRadius:14,padding:"0.95rem 1.05rem",
          border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}16`:`${pal.viol}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.3rem"}}>
            "and" · stages
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
            color:pal.viol,lineHeight:1.2,marginBottom:"0.3rem"}}>multiply</div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>
            A shirt <i>and</i> pants <i>and</i> shoes. You take one from each, so the
            possibilities stack on top of each other.
          </div>
        </div>
        <div style={{borderRadius:14,padding:"0.95rem 1.05rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
            "or" · alternatives
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.2,marginBottom:"0.3rem"}}>add</div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>
            A shirt <i>or</i> a jacket, never both. The two sets do not overlap, so
            you are pooling them, not stacking them.
          </div>
        </div>
      </div>

      {/* The case that breaks the naive reading. A product is not a law
          of nature, it is what you get when the later count is the same
          down every earlier branch. Naming the hypothesis is what makes
          the rule usable outside the neat exercises. */}
      <div style={{marginTop:"0.7rem",borderRadius:14,padding:"0.9rem 1.05rem",
        border:`2px dashed ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>
          Where the product quietly fails
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          Suppose the white shoes clash with two of the shirts. Then some branches
          carry 3 shoes and some carry 2, and{" "}
          <b style={{color:pal.warmT,fontWeight:800}}>there is no single number to
          multiply by</b>. The product needs the later count to be the same down
          every earlier branch. That is the whole hypothesis, and it is the first
          thing to check on any real problem.
        </div>
      </div>
    </div>

    {/* Real-world aside: passwords. Four rungs show the explosion instead
        of asserting it: each added block of characters squares the count,
        and the bar (drawn on a log scale, so its length IS the exponent)
        plus the cracking time make the jump from instant to longer than
        the universe visible. */}
    <div style={{borderRadius:11,padding:"0.9rem 1rem",marginBottom:"0.9rem",
      background:dark?"rgba(200,144,32,0.08)":"rgba(200,144,32,0.06)",
      border:`1.5px solid ${pal.gold}35`}}>
      <div style={{display:"flex",gap:"0.6rem",alignItems:"center",marginBottom:"0.7rem"}}>
        <span style={{fontSize:"1.4rem"}}>🔐</span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
          94 symbols per character. Watch length win.
        </span>
      </div>

      {[
        {len:4, exp:7.9,  cnt:<>≈ 7.8 × 10<sup>7</sup></>,  time:"cracked instantly"},
        {len:8, exp:15.8, cnt:<>≈ 6.1 × 10<sup>15</sup></>, time:"about 1.7 hours"},
        {len:12,exp:23.7, cnt:<>≈ 4.8 × 10<sup>23</sup></>, time:"about 15,000 years"},
        // Every other rung writes its exponent as a real <sup>. The unicode
        // superscript pair for 12 takes its two digits from different Unicode
        // blocks, which sets them at visibly different heights in most fonts,
        // so this rung carries the same typography as the three above it.
        {len:16,exp:31.6, cnt:<>≈ 3.7 × 10<sup>31</sup></>, time:<>1.2 × 10<sup>12</sup> years</>},
      ].map(({len,exp,cnt,time},i)=>(
        <motion.div key={len} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
          transition={{delay:0.08*i,type:"spring",stiffness:280}}
          style={{marginBottom:i<3?"0.5rem":0}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.15rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              color:pal.gold,minWidth:"3.2rem"}}>94<sup>{len}</sup></span>
            <div style={{flex:1,height:12,borderRadius:6,background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",overflow:"hidden"}}>
              <motion.div initial={{width:0}} animate={{width:`${exp/31.6*100}%`}}
                transition={{delay:0.12*i+0.1,duration:0.55,ease:"easeOut"}}
                style={{height:"100%",borderRadius:6,background:i===3?pal.viol:pal.gold}}/>
            </div>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
              color:pal.ink,minWidth:"6.2rem",textAlign:"right"}}>{cnt}</span>
          </div>
          <div style={{fontSize:"0.98rem",color:i===3?pal.viol:pal.ink2,fontWeight:i===3?700:400,
            paddingLeft:"3.8rem",lineHeight:1.45}}>
            at a trillion guesses a second: {time}
          </div>
        </motion.div>
      ))}

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.75,marginTop:"0.8rem",borderTop:`1px solid ${pal.gold}35`,paddingTop:"0.7rem"}}>
        Doubling the length did not double the work, it{" "}
        <strong style={{color:pal.viol}}>squared</strong> it.
        That last row is roughly 85 times the age of the universe.
      </div>
    </div>

    {/* The three counts are the hero of the prompt, in the same colours
        the builder used for its three rows, and the asked-for thing is
        the last emphasised line, rather than one flat run-on line in
        which the counts, the setting and the question all read
        identically. The topic label names the subject instead of
        defaulting to "Check the idea", and the hand-over opens with the
        rule that settles it rather than a generic tease. */}
    {/* First question of the module, so the flavour is a plain
        put-it-to-work, and the hand-over names the two things this slide
        built: the product forming a row at a time in the builder, and the
        one English word that decides the operator. */}
    <MCQ dark={dark} topic="and versus or" flavour="work"
      bridge="That builder spent the last minute showing you a product assembling itself one row at a time. Same move on a menu now, except the word joining the courses is the whole question."
      coachTip="The same three numbers give a different total depending on the sign between them, and only one word in the prompt says which sign belongs here."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,lineHeight:1.2,
          marginBottom:"0.45rem",textAlign:"center"}}>
          <span style={{color:pal.warmT}}>3</span> starters{" · "}
          <span style={{color:pal.sageT}}>5</span> mains{" · "}
          <span style={{color:pal.sandT}}>4</span> desserts
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          How many different <b style={{color:pal.viol}}>3-course meals</b> can you order?
        </div>
      </>}
      options={["60, from 3×5×4","12, from 3+5+4","20, from 4×5","15, from 3×5"]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.viol} items={[
          {term:"and", does:"Stages stack", note:<>A starter <i>and</i> a main <i>and</i> a dessert: <strong>3 × 5 × 4 = 60</strong>.</>},
          {term:"or", does:"Sets pool", note:<>One course only, a starter <i>or</i> a dessert: <strong>3 + 4 = 7</strong>.</>},
        ]}/>
        <ExNote dark={dark} accent={pal.viol} label="The condition the product needs">
          The starter you pick never changes how many mains are left. That is what lets the
          stages multiply, and it is the thing to check before you ever write a ×.
        </ExNote>
      </>}
      takeaway={<>Read the word joining the choices before you reach for an operator: "and" stacks and multiplies, "or" pools and adds.</>}
      hint="Do you leave the restaurant with all three courses, or with one of them? That single word, and or or, picks the operator for you. Then check the count of mains is the same whichever starter you chose."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The principle is restated with the condition it rests on, which
          is the part worth carrying forward, rather than as a slogan pair
          the cards above already make. */}
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          You now own the engine of the whole chapter.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          Every count ahead starts as a product over stages. What changes from one
          named formula to the next is only{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>what you afterwards refuse to
          tell apart</b>, and therefore what you divide by.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="n₁×n₂×...×nₖ · and multiplies, or adds · same count down every branch · tree of possibilities"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S2: Factorials & Notation
function COMB_S2({next,dark}){
  const pal=P(dark)
  const[n,setN]=useState(5)
  const[ans,setAns]=useState(null)
  const[openSymbol,setOpenSymbol]=useState(null)
  // The affordance for the one control on this slide is a pulse on the
  // control itself, alive until the first drag, rather than a paragraph.
  const[slid,setSlid]=useState(false)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  function fact(x){let r=1;for(let i=2;i<=x;i++)r*=i;return r}
  const fval=fact(n)
  const steps=Array.from({length:n},(_,i)=>n-i)

  // Reference cards, collapsed by default and opened one at a time on tap
  // instead of dumped out as a wall of text to scroll past.
  const SYMBOLS=[
    {key:"fact",symbol:"n!",name:"Factorial",col:pal.viol,
     line:"n! = n × (n−1) × (n−2) × … × 1",
     body:<>Ways to arrange n distinct objects in a sequence. Used in every other formula below.
       And <strong style={{color:pal.viol}}>0! = 1</strong> is not a convention: n! = n × (n−1)!
       already holds for every n, and at n = 1 it reads 1 = 1 × 0!, which leaves 0! no
       choice. It also reads correctly: there is exactly one way to arrange nothing.</>},
    {key:"perm",symbol:"P(n,k) = n! / (n−k)!",name:"Permutations",col:pal.viol,
     line:"= n × (n−1) × … × (n−k+1)   (order matters, no repetition)",
     body:<>Ordered selections of k from n (also written D(n,k) in Italian notation).
       Example: P(8,3) = 8×7×6 = 336 podium outcomes from 8 runners.</>},
    {key:"permrep",symbol:"nᵏ",name:"Permutations with Repetition",col:pal.warm,
     line:"(order matters, repetition allowed)",
     body:<>k slots, each with n full choices independently.
       Example: 10⁴ = 10,000 possible 4-digit passwords (digits can repeat).</>},
    {key:"comb",symbol:"C(n,k) = n! / (k! · (n−k)!)",name:"Combinations",col:pal.gold,
     line:"= P(n,k) / k!   (order doesn't matter, no repetition)",
     body:<>Unordered selections of k from n. Also written{" "}
       <span style={{fontFamily:"'DM Mono',monospace",color:pal.gold}}>{"(n choose k)"}</span> or{" "}
       <span style={{fontFamily:"'DM Mono',monospace",color:pal.gold}}>ⁿCₖ</span>.
       Example: C(52,5) = 2,598,960 possible 5-card hands.</>},
    // Every symbol in this dictionary uses n for the pool and k for how many
    // you take, and this entry follows it: k stars, n-1 bars, choose the bar
    // positions. Written C(n+k-1, k-1), with the objects in k and the
    // categories in n, the worked example comes out as C(7,4) = 35 rather
    // than the 21 printed beside it.
    {key:"combrep",symbol:"C(n+k−1, n−1)",name:"Combinations with Repetition",col:pal.sage,
     line:"(order doesn't matter, repetition allowed), the Stars & Bars setup",
     body:<>Taking k items from n types with repeats allowed, which is the same act as
       handing k identical objects out to n distinct categories: k stars and n−1 bars
       stand in a row and all you choose is where the bars go.
       Example: 5 scoops from 3 flavours → C(3+5−1, 3−1) = C(7,2) = 21.</>},
    {key:"binom",symbol:"(a+b)ⁿ = Σₖ C(n,k) · aⁿ⁻ᵏ · bᵏ",name:"Binomial Theorem",col:pal.gold,
     line:`Σ means "sum over all k from 0 to n"`,
     body:<>The coefficients C(n,k) are exactly the combination counts, and they
       appear as row n of Tartaglia's triangle. When a=b=1: (1+1)ⁿ = 2ⁿ,
       so every row sums to a power of 2.</>},
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Each runner you add multiplies every arrangement you already had."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Factorials & Notation
        </div>
      </div>
      {/* "8!" is the object this slide is about, so it is the biggest
          thing on screen rather than a phrase inside a title line. The
          scene, the listing time, the count and the notation are each
          their own card instead of four beats in one paragraph, and the
          pill under the cards replaces three lines of stage directions
          for one slider. */}
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:800,
          letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.15}}>
          <span style={{color:pal.viol}}>8!</span> = 40,320
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
          color:pal.ink,marginTop:"0.4rem",lineHeight:1.4}}>
          Two characters hold every finish order of eight runners.
        </div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.9rem"}}>
        {[
          {icon:"🏃", big:"8", sub:"runners at the blocks"},
          {icon:"🏁", big:"40,320", sub:"possible finish orders"},
          {icon:"✍️", big:"11 h", sub:"to write them out, one a second"},
          {icon:"🔤", big:"8!", sub:'read "eight factorial"'},
        ].map(({icon,big,sub},i)=>(
          <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{delay:i*0.08,type:"spring",stiffness:280}}
            style={{borderRadius:12,padding:"0.7rem 0.8rem",textAlign:"center",
              border:`1.5px solid ${pal.viol}35`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
            <div style={{fontSize:"1.2rem",marginBottom:"0.15rem"}}>{icon}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
              color:pal.viol,lineHeight:1.2}}>{big}</div>
            <div style={{fontSize:"1rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>
          </motion.div>
        ))}
      </div>

      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.viol,
          background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↔</motion.span>
          Add runners
        </span>
      </div>
    </motion.div>

    {/* Factorial visualizer: runners playground. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      {/* Header: n! = result, animated on change */}
      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.75rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
          color:"rgba(255,255,255,0.72)"}}>
          ways to arrange {n} runners
        </div>
        <motion.div key={`${n}-result`}
          initial={{scale:1.4,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
            color:"#fff",fontWeight:800,letterSpacing:"-0.02em",
            textShadow:"0 0 20px rgba(200,160,255,0.5)"}}>
          {fval.toLocaleString()}
        </motion.div>
      </div>

      <div style={{padding:"1rem 1rem 0.85rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Runner chips: one coloured block each, n of them. */}
        <div style={{marginBottom:"0.9rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:pal.ink2,marginBottom:"0.45rem",letterSpacing:"0.04em"}}>
            {n} runners. How many ways can they cross that line?
          </div>
          <div style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
            {Array.from({length:n},(_,i)=>{
              const RCOLS=["#c04030","#3060c0","#308050","#c08030",
                           "#7030c0","#208080","#a04060","#406080"]
              return(
                <motion.div key={`runner-${n}-${i}`}
                  initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:400,damping:20,delay:i*0.04}}
                  style={{width:40,height:48,borderRadius:9,
                    background:RCOLS[i],
                    display:"flex",flexDirection:"column",
                    alignItems:"center",justifyContent:"center",gap:2}}>
                  <span style={{fontSize:"0.95rem",lineHeight:1}}>🏃</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                    color:"rgba(255,255,255,0.9)",fontWeight:700}}>{i+1}</span>
                </motion.div>
              )
            })}
          </div>
        </div>

        {/* The multiplication chain: factors as coloured pills. */}
        <div style={{marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:pal.ink2,marginBottom:"0.45rem",letterSpacing:"0.04em"}}>
            choices shrink at each position:
          </div>
          <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"0.25rem"}}>
            {steps.map((v,i)=>{
              const pct=v/n
              const col=`hsl(${260-i*22},${55+i*5}%,${dark?55:45}%)`
              return(
                <span key={i} style={{display:"flex",alignItems:"center",gap:"0.25rem"}}>
                  {i>0&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
                    color:pal.ink2,opacity:0.5}}>×</span>}
                  <motion.div key={`${n}-${i}`}
                    initial={{y:-12,opacity:0}} animate={{y:0,opacity:1}}
                    transition={{delay:i*0.06,type:"spring",stiffness:300,damping:22}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                      fontWeight:700,color:col,
                      background:dark?`${col}22`:`${col}15`,
                      padding:"0.2rem 0.5rem",borderRadius:7,
                      border:`1.5px solid ${col}40`,
                      minWidth:28,textAlign:"center"}}>
                    {v}
                  </motion.div>
                </span>
              )
            })}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:pal.ink2,margin:"0 0.15rem"}}>=</span>
            <motion.div key={`eq-${fval}`}
              initial={{scale:1.35,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{delay:steps.length*0.06+0.05,type:"spring",stiffness:280,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                fontWeight:700,color:pal.viol,
                background:dark?"rgba(96,48,192,0.2)":"rgba(96,48,192,0.1)",
                padding:"0.25rem 0.6rem",borderRadius:8,
                border:`2px solid ${pal.viol}50`,
                boxShadow:`0 0 12px ${pal.viol}30`}}>
              {fval.toLocaleString()}
            </motion.div>
          </div>
        </div>

        {/* Slider */}
        <div style={{display:"flex",alignItems:"center",gap:"0.75rem",marginBottom:"0.6rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
            color:pal.viol,flexShrink:0}}>n =</span>
          <motion.div style={{flex:1,borderRadius:16}}
            animate={slid?{}:{boxShadow:[`0 0 0 0 ${pal.viol}00`,`0 0 0 8px ${pal.viol}2e`,`0 0 0 0 ${pal.viol}00`]}}
            transition={{duration:1.9,repeat:Infinity,ease:"easeInOut"}}>
            <RangeSlider value={n} min={1} max={8} step={1}
              onChange={v=>{setN(v);setSlid(true)}} color={pal.viol} dark={dark}/>
          </motion.div>
          <motion.div key={n}
            initial={{scale:1.4}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
              color:pal.viol,fontWeight:800,minWidth:28,textAlign:"right"}}>{n}</motion.div>
        </div>

        {/* Growth bar, logarithmic so small values stay visible. */}
        <div style={{marginBottom:"0.7rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",
            fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
            color:pal.ink2,marginBottom:"0.3rem"}}>
            <span>{n}! = {fval.toLocaleString()}</span>
            <span style={{color:n>=7?pal.viol:pal.ink2}}>
              {n<=2?"just getting started":n<=4?"growing fast":n<=6?"already enormous":"feel the explosion"}
            </span>
          </div>
          <div style={{height:10,borderRadius:5,
            background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",
            overflow:"hidden"}}>
            <motion.div
              animate={{
                width:`${Math.max(3, Math.log(fval+1)/Math.log(40321)*100)}%`,
                background:n<=2?pal.sage:n<=4?pal.warm:n<=6?`hsl(30,80%,50%)`:pal.viol
              }}
              transition={{type:"spring",stiffness:90,damping:18}}
              style={{height:"100%",borderRadius:5}}/>
          </div>
          {/* Scale markers */}
          <div style={{display:"flex",justifyContent:"space-between",
            fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
            color:pal.ink2,opacity:0.5,marginTop:"0.2rem"}}>
            {[1,2,6,24,120,720,5040,40320].map((v,i)=>(
              <span key={i}>{i===0?"1!":i===7?"8!":""}</span>
            ))}
          </div>
        </div>

        {/* The third line is the one that matters: the chain above is the
            multiplication principle from the last slide, with the stage
            counts dropping by one because a runner already placed is no
            longer available, and that is the entire content of the
            factorial. Without it the slider is a free control with no
            stated point and dragging it reads as watching a number get
            big. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",
          gap:"0.5rem",marginBottom:"0.7rem"}}>
          {[
            {k:"Change",v:<>how many runners <b style={{color:pal.viol}}>n</b> are on the track</>},
            {k:"Watch",v:<>the chain of factors, and how far the bar jumps for <b style={{color:pal.viol}}>one</b> extra runner</>},
            {k:"It proves",v:<>n! is just the product from the last slide, with each stage losing one option because that runner is already placed</>},
          ].map(({k,v},i)=>(
            <div key={i} style={{borderRadius:11,padding:"0.55rem 0.75rem",
              background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.75)",
              border:`1.5px solid ${i===2?pal.viol:pal.bdr}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",
                color:i===2?pal.viol:pal.ink2,marginBottom:"0.2rem"}}>{k}</div>
              {/* This card's body carries the idea of the card, so it
                  sits at the 1.15rem body floor; under it, the one line
                  that says what the symbol MEANS reads smaller than the
                  label naming it. */}
              <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.5}}>{v}</div>
            </div>
          ))}
        </div>

        {/* Context sentence: one vivid line per n. */}
        <motion.div key={n} initial={{opacity:0,x:6}} animate={{opacity:1,x:0}}
          transition={{duration:0.2}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.6,
            padding:"0.55rem 0.8rem",borderRadius:9,
            background:dark?"rgba(96,48,192,0.08)":"rgba(96,48,192,0.05)",
            borderLeft:`3px solid ${pal.viol}60`}}>
          {n===1&&"One runner, one outcome. Where everything starts."}
          {n===2&&"Alice then Bob, or Bob then Alice. Just 2 ways."}
          {n===3&&"6 orderings. You could still list them in a minute."}
          {n===4&&"24 orderings. Listing them already feels like work."}
          {n===5&&"120 orderings: two full minutes at one a second."}
          {n===6&&"720. Twelve minutes of writing, and it is only six runners."}
          {n===7&&"5,040. Over an hour and a half. Nobody lists these, they calculate."}
          {n===8&&"40,320. Eleven hours of writing, or two characters."}
        </motion.div>

      </div>
    </div>

    {/* Playground label. The definition is the hero line and its meaning
        the one supporting sentence, with no "what you just explored"
        throat clearing and no closing flourish. */}
    <div style={{marginBottom:"0.9rem",padding:"0.8rem 1rem",borderRadius:10,textAlign:"center",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.03)",
      border:`1px solid ${dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"}`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
        color:pal.viol,letterSpacing:"-0.02em",lineHeight:1.2}}>
        n! = n × (n−1) × … × 1
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.65,marginTop:"0.5rem",fontWeight:600}}>
        The number of ways to arrange n distinct things in a line.
      </div>
      {/* A student's notes need two things beyond what n! counts: why the
          factors step down, and what the symbol buys later. Without the
          second, the dictionary below looks like six unrelated formulas
          instead of one factorial used five ways. */}
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.45rem"}}>
        The factors step down because a thing already placed{" "}
        <b style={{color:pal.viol,fontWeight:800}}>cannot be placed again</b>.
      </div>
      <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",
        borderTop:`1px solid ${pal.viol}33`,fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
        <b style={{color:pal.viol,fontWeight:800}}>Reach for it</b> whenever a
        problem says "in order", "in a row", "ranked" or "shuffled". And it is
        rarely the final answer: from here on, n! mostly shows up as the thing you{" "}
        <i>divide by</i> to cancel an order you did not want.
      </div>
    </div>

    {/* 0! = 1 is forced, not a convention, and the forcing argument is
        short enough to show. It matters immediately: P(n,n) = n!/0! is
        only n! because of this. */}
    <div style={{marginBottom:"0.9rem",borderRadius:14,padding:"1rem 1.1rem",
      border:`2px solid ${pal.gold}`,background:dark?`${pal.gold}14`:`${pal.gold}09`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.6rem"}}>
        Nobody decided that <span style={{color:pal.gold}}>0! = 1</span>. It was forced.
      </div>
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.5rem",
        marginBottom:"0.6rem"}}>
        {["n! = n × (n−1)!","at n = 1:  1! = 1 × 0!","so  0! = 1"].map((t,i)=>(
          <span key={i} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
            {i>0&&<span style={{color:pal.ink2,fontSize:"1.2rem"}}>→</span>}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:700,
              color:i===2?pal.gold:pal.ink,padding:"0.35rem 0.7rem",borderRadius:9,
              background:pal.card,border:`1.5px solid ${i===2?pal.gold:pal.bdr}`}}>{t}</span>
          </span>
        ))}
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
        The recurrence already held for every other n, and at n = 1 it leaves 0! no
        room. It also reads correctly in English: there is exactly{" "}
        <b style={{color:pal.gold,fontWeight:800}}>one</b> way to arrange nothing,
        namely do nothing. Keep it: it is what makes P(n,n) come out to n! and what
        keeps C(n,0) and C(n,n) equal to 1.
      </div>
    </div>

    {/* Formula reference, browsable on demand rather than forced reading.
        Every card starts collapsed; tapping one open is a small act of
        curiosity instead of a wall of text scrolling past. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
        color:pal.viol,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.6rem"}}>
        Every symbol in this module. Tap one open.
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>

        {SYMBOLS.map(({key,symbol,name,line,body,col})=>{
          const isOpen=openSymbol===key
          return<motion.div key={key} layout style={{borderRadius:12,overflow:"hidden",
            border:`1.5px solid ${isOpen?col:col+"35"}`}}>
            <motion.div layout onClick={()=>setOpenSymbol(isOpen?null:key)}
              whileHover={{scale:1.006}} whileTap={{scale:0.995}}
              style={{cursor:"pointer",
                background:isOpen?(dark?`${col}22`:`${col}11`):(dark?`${col}14`:`${col}09`),
                padding:"0.55rem 0.9rem",display:"flex",justifyContent:"space-between",
                alignItems:"center",gap:"0.6rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                fontWeight:700,color:col,wordBreak:"break-word"}}>{symbol}</span>
              <span style={{display:"flex",alignItems:"center",gap:"0.5rem",flexShrink:0}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:col,
                  fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",
                  whiteSpace:"nowrap"}}>{name}</span>
                <motion.span animate={{rotate:isOpen?90:0}} transition={{duration:0.2}}
                  style={{color:col,fontSize:"1.1rem"}}>›</motion.span>
              </span>
            </motion.div>
            <AnimatePresence>
              {isOpen&&<motion.div initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}}
                exit={{height:0,opacity:0}} style={{overflow:"hidden"}}>
                <div style={{padding:"0.6rem 0.9rem",
                  background:dark?"rgba(0,0,0,0.12)":"rgba(255,255,255,0.7)"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    color:col,marginBottom:"0.35rem",fontWeight:600}}>{line}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink,lineHeight:1.7}}>{body}</div>
                </div>
              </motion.div>}
            </AnimatePresence>
          </motion.div>
        })}

        {/* Summary table */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1px solid ${pal.bdr}`,marginTop:"0.25rem"}}>
          {/* This grid is the decision procedure for the entire chapter,
              not a lookup table, and the useful claim is that there are
              only ever two questions to answer. Said that way, a student
              stops hunting for the right formula and starts asking the
              two questions. */}
          <div style={{background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
            padding:"0.7rem 0.9rem",borderBottom:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
              color:pal.ink,lineHeight:1.35,marginBottom:"0.25rem"}}>
              Two questions pick the formula for you.
            </div>
            {/* These two questions ARE the method the grid exists to hand
                over, so they sit at the 1.15rem body floor rather than
                being the smallest text in the card. */}
            <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.55}}>
              Does swapping two picks give a different outcome? Can the same thing
              be picked twice? Answer both and the cell is chosen. There is no
              fifth formula hiding somewhere.
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",
            borderBottom:`1px solid ${pal.bdr}`}}>
            {["","Order matters","Order irrelevant"].map((h,i)=>(
              <div key={i} style={{padding:"0.5rem 0.6rem",
                borderRight:i<2?`1px solid ${pal.bdr}`:"none",
                fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                fontWeight:700,color:pal.ink2}}>{h}</div>
            ))}
          </div>
          {[
            ["No repetition", {v:"P(n,k)",col:pal.viol}, {v:"C(n,k)",col:pal.gold}],
            ["With repetition",{v:"nᵏ",col:pal.warm},   {v:"C(n+k−1,n−1)",col:pal.sage}],
          ].map(([label,a,b])=>(
            <div key={label} style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",
              borderBottom:`1px solid ${pal.bdr}`}}>
              <div style={{padding:"0.55rem 0.6rem",borderRight:`1px solid ${pal.bdr}`,
                fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
                fontStyle:"italic"}}>{label}</div>
              <div style={{padding:"0.55rem 0.6rem",borderRight:`1px solid ${pal.bdr}`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",
                fontWeight:700,color:a.col,textAlign:"center"}}>{a.v}</div>
              <div style={{padding:"0.55rem 0.6rem",
                fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",
                fontWeight:700,color:b.col,textAlign:"center"}}>{b.v}</div>
            </div>
          ))}
        </div>

      </div>
    </div>

    {/* The prompt names what is actually being tested rather than asking
        for 5! as a bare line of arithmetic recall. The three wrong
        options are three real misreadings of the symbol, and the topic
        label says so instead of falling back to "Check the idea". */}
    {/* Flavour "trap": all three distractors are genuine misreadings of
        the symbol rather than arithmetic slips, and 5×4×3 is the answer
        to the question this module asks on the NEXT slide. The bridge
        carries over from the slider, which empties the track on every
        drag. */}
    {/* The tip names where the chain starts and where it stops. Not all
        four numbers can be reached from a 5: 720 cannot. */}
    <MCQ dark={dark} topic="Reading the symbol" flavour="trap"
      bridge="You dragged that chain from one runner up to eight and watched it empty the track every time. The symbol below is that same chain in two characters, and the question is where it stops."
      coachTip="This is not arithmetic. What separates those four is where a factorial's chain is allowed to start and where it is allowed to stop."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
          color:pal.viol,lineHeight:1.2,marginBottom:"0.4rem",textAlign:"center"}}>5!</div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          Which chain does this symbol stand for, and where does it{" "}
          <b style={{color:pal.viol}}>stop</b>?
        </div>
      </>}
      options={["120, from 5×4×3×2×1","25, from 5²","60, from 5×4×3","720, which is 6!"]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.viol} items={[
          {term:"5×4×3×2×1", does:"Runs to the end", note:<>The set is emptied: <strong>120</strong>.</>, color:pal.sageT},
          {term:"5×4×3", does:"Stops after three", note:"a different question, three medals from five runners, coming up next"},
          {term:"5²", does:"Removes nothing", note:"the same five are reused every time"},
        ]}/>
      </>}
      takeaway={<>A factorial is a chain that empties the set. If your chain still has options left over, you were counting something else.</>}
      hint="Line the five up and fill one position at a time. At each position ask one thing: how many are still free to stand there? Stop at the position where that question has only one answer left."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The growth fact says what it costs: brute force here is not
          slow, it is permanently impossible, which is the reason the
          whole subject exists. */}
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          n! outruns every exponential, permanently.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          20! already passes <strong>2 × 10<sup>18</sup></strong>, more than the seconds
          since the Big Bang. This is not a fun fact, it is the reason combinatorics
          is a subject: past about n = 15 there is{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>no computer, ever, that can list
          the cases</b>. Counting the structure is not a shortcut, it is the only
          available method.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="n!=n×(n-1)×...×1 · 0!=1 is forced, not chosen · n! is usually a divisor · P(n,k)=n!/(n-k)!"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


// -- S3: Permutations (order matters)
function COMB_S3({next,dark}){
  const pal=P(dark)
  const RUNNERS=["Alice","Bob","Carlos","Diana","Eve","Felix","Grace","Hamid"]
  const COLS=["#c04030","#3060c0","#308050","#c08030","#7030c0","#305080","#a04060","#408060"]
  const[podium,setPodium]=useState([null,null,null])
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const placed=podium.filter(x=>x!==null).length
  // `nextSlot` is the index of the first empty slot, not the COUNT of filled
  // ones. The two part company as soon as the gold slot is freed after all
  // three are filled: the count says 2, so the pulsing pick ring and the
  // "Pick bronze" caption both point at bronze, which is occupied, while the
  // genuinely empty gold slot sits unmarked. The first hole is what the next
  // tap actually fills, so that is what the UI follows.
  const nextSlot=podium.findIndex(x=>x===null)

  function pickRunner(runnerIdx){
    if(podium.includes(runnerIdx))return
    const p=[...podium]
    const slot=p.findIndex(x=>x===null)
    if(slot===-1)return
    p[slot]=runnerIdx
    setPodium(p)
  }
  function removeFromPodium(pos){const p=[...podium];p[pos]=null;setPodium(p)}
  function reset(){setPodium([null,null,null])}

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Place one runner and watch the next count drop. It never once fails to drop."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Permutations: P(n,k)
        </div>
      </div>

      {/* The shrinking product is the object, so it is the hero. The
          scene survives as the one contrast card that carries the idea,
          the arithmetic is the hero line, and the stage direction is the
          pill, in place of three paragraphs and a closing instruction. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.25,marginBottom:"0.7rem",textAlign:"center"}}>
        8 runners, 3 medals.<br/>
        <span style={{color:pal.viol}}>Ask the order question first.</span>
      </div>

      {/* The one claim this slide rests on, drawn rather than described:
          the same two athletes, two different outcomes. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",
        alignItems:"center",marginBottom:"0.8rem"}}>
        {[["🥇 Alice","🥈 Bob"],["🥇 Bob","🥈 Alice"]].map((pair,i)=>([
          i===1&&<div key="vs" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
            fontWeight:800,color:pal.warmT,textAlign:"center"}}>≠</div>,
          <div key={i} style={{borderRadius:12,padding:"0.6rem 0.5rem",textAlign:"center",
            border:`1.5px solid ${pal.viol}44`,background:dark?`${pal.viol}10`:`${pal.viol}07`}}>
            {/* These two cards are the drawn referent for the slide's one
                claim, that swapping two athletes gives a different
                result, so the names are set no smaller than the sentence
                describing them. */}
            {pair.map(p=>(
              <div key={p} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.22rem",
                fontWeight:700,color:pal.ink,lineHeight:1.6}}>{p}</div>
            ))}
          </div>,
        ]))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.8rem",textAlign:"center"}}>
        Same two athletes. Two different afternoons. When position matters, every
        rearrangement is its own thing, and that is a{" "}
        <strong style={{color:pal.viol}}>permutation</strong>.
      </div>

      <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
          letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.2}}>
          8 × 7 × 6 = <span style={{color:pal.viol}}>336</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
          marginTop:"0.35rem",lineHeight:1.6}}>
          8 for gold, then 7 left for silver, then 6 for bronze.
        </div>
      </div>

      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.viol,
          background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>
          Fill the podium
        </span>
      </div>
    </motion.div>

    {/* Podium playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
          color:"rgba(255,255,255,0.72)"}}>P(8,3) = 8×7×6 = 336</div>
        <motion.div key={`${placed}-${nextSlot}`} initial={{scale:1.25,opacity:0}} animate={{scale:1,opacity:1}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>
          {nextSlot===-1?"podium set ✓":placed===0?"336 possible":
           `${8-placed} runners left for ${["gold","silver","bronze"][nextSlot]}`}
        </motion.div>
      </div>

      <div style={{padding:"0.75rem 0.85rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Three medal columns, each showing the pool of available
            runners. */}
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.5rem"}}>
          {[
            {pos:0,label:"🥇 GOLD",  col:"#c8a020"},
            {pos:1,label:"🥈 SILVER",col:"#909090"},
            {pos:2,label:"🥉 BRONZE",col:"#a06030"},
          ].map(({pos,label,col})=>{
            const filled=podium[pos]!==null
            const isNext=nextSlot===pos
            // A runner standing in ANY other slot is out of this slot's
            // pool, wherever that slot sits. Counting only runners not
            // placed in an EARLIER slot gives 8, 7, 6 while the podium fills
            // left to right and then claims 8 runners are available for gold
            // with two of them visibly on the podium. This reading gives the
            // same 8, 7, 6 going forwards and is honest in every state.
            const availableHere=RUNNERS.map((_,i)=>i)
              .filter(i=>!podium.some((x,j)=>x===i&&j!==pos))
            const choiceCount=availableHere.length

            return<div key={pos} style={{flex:1,display:"flex",flexDirection:"column",
              alignItems:"stretch",gap:"0.3rem"}}>
              {/* Medal label */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                color:col,fontWeight:700,textAlign:"center"}}>{label}</div>

              {/* Slot */}
              <motion.div layout
                onClick={()=>filled&&removeFromPodium(pos)}
                style={{height:68,borderRadius:10,
                  border:`2px ${filled?"solid":"dashed"} ${filled?COLS[podium[pos]]:col}${filled?"":"55"}`,
                  background:filled?`${COLS[podium[pos]]}22`:(isNext?`${col}08`:"transparent"),
                  display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                  cursor:filled?"pointer":"default",transition:"all 0.25s"}}>
                {filled?<>
                  <motion.div initial={{scale:0}} animate={{scale:1}}
                    transition={{type:"spring",stiffness:400,damping:20}}
                    style={{width:20,height:20,borderRadius:"50%",
                      background:COLS[podium[pos]],marginBottom:"0.2rem"}}/>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                    color:COLS[podium[pos]],fontWeight:700}}>
                    {RUNNERS[podium[pos]].split(" ")[0]}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                    color:pal.ink2,marginTop:"0.1rem"}}>tap to remove</div>
                </>:<motion.div
                  animate={isNext?{scale:[1,1.12,1]}:{}}
                  transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
                  color:col,opacity:isNext?0.9:0.35,textAlign:"center",lineHeight:1.4}}>
                  {isNext?"← pick":"waiting"}
                </motion.div>}
              </motion.div>

              {/* Choice counter: the key animation. */}
              <div style={{textAlign:"center",padding:"0.2rem 0",
                borderRadius:8,
                background:filled?(dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)"):`${col}${isNext?"18":"08"}`,
                border:`1px solid ${col}${isNext?"40":"18"}`,
                transition:"all 0.3s"}}>
                <motion.div key={choiceCount}
                  initial={{scale:1.5,color:"#ffffff"}} animate={{scale:1,color:filled?"rgba(150,150,150,0.5)":col}}
                  transition={{type:"spring",stiffness:300,damping:20}}
                  style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                    fontSize:filled?"1rem":"1.7rem",
                    textDecoration:filled?"line-through":"none"}}>
                  {filled?"1":choiceCount}
                </motion.div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                  color:filled?"rgba(150,150,150,0.4)":col,opacity:0.75,marginTop:"0.05rem"}}>
                  {filled?"chosen":isNext?"choices":
                   pos>nextSlot?"will shrink":"choices"}
                </div>
              </div>

              {/* Mini runner dots, visible for the next slot to fill. */}
              {isNext&&!filled&&<div style={{display:"flex",flexWrap:"wrap",
                gap:6,justifyContent:"center",padding:"0.2rem 0"}}>
                {availableHere.map(i=>(
                  <motion.div key={i}
                    initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
                    whileHover={{scale:1.15}} whileTap={{scale:0.9}}
                    transition={{delay:i*0.03,type:"spring",stiffness:400}}
                    style={{width:22,height:22,borderRadius:"50%",background:COLS[i],
                      cursor:"pointer"}}
                    onClick={()=>pickRunner(i)}/>
                ))}
              </div>}

            </div>
          })}
        </div>

        {/* Multiplication row */}
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",justifyContent:"center",
          padding:"0.5rem 0",borderTop:`1px solid ${pal.viol}18`,
          fontFamily:"'DM Mono',monospace",fontWeight:700}}>
          {[8,7,6].map((ch,i)=>(
            <span key={i} style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
              {i>0&&<span style={{fontSize:"1rem",color:pal.ink2,fontWeight:400}}>×</span>}
              <motion.div key={podium[i]!==null?"filled":"empty"}
                initial={{scale:1.3}} animate={{scale:1}}
                style={{fontFamily:"'DM Mono',monospace",
                  fontSize:podium[i]!==null?"1.2rem":"2rem",
                  color:podium[i]!==null?"rgba(150,150,150,0.45)":pal.viol,
                  fontWeight:700,
                  textDecoration:podium[i]!==null?"line-through":"none",
                  transition:"all 0.3s"}}>
                {ch}
              </motion.div>
            </span>
          ))}
          <span style={{fontSize:"1.3rem",color:pal.ink2,fontWeight:400}}>=</span>
          <span style={{fontSize:"2.2rem",color:pal.viol,fontWeight:800}}>336</span>
        </div>

        {/* The third line is the claim, and it is the one thing
            separating this slide from the last: the counter drops by
            exactly one, never by more, which is what no repeats looks
            like from the inside. Without it the podium is a free
            playground and filling it reads as a small game. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",
          gap:"0.5rem",padding:"0.1rem 0 0.4rem"}}>
          {[
            {k:"Change",v:<>who stands on each step, in any order you like</>},
            {k:"Watch",v:<>the counter above the <b style={{color:pal.viol}}>next</b> step, before and after you place someone</>},
            {k:"It proves",v:<>it falls by exactly <b style={{color:pal.viol}}>one</b> every time, which is why the product is 8×7×6 and not 8×8×8</>},
          ].map(({k,v},i)=>(
            <div key={i} style={{borderRadius:11,padding:"0.55rem 0.75rem",
              background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.8)",
              border:`1.5px solid ${i===2?pal.viol:pal.bdr}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",
                color:i===2?pal.viol:pal.ink2,marginBottom:"0.2rem"}}>{k}</div>
              <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.5}}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Runner picker: full names. */}
      <div style={{padding:"0.6rem 0.9rem 0.75rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.viol}18`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.42rem"}}>
          {nextSlot===-1?"Podium set. Tap a slot to free it.":
           `Pick ${["gold 🥇","silver 🥈","bronze 🥉"][nextSlot]}`}
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
          {RUNNERS.map((name,i)=>{
            const isPlaced=podium.includes(i)
            return<motion.button key={i}
              layout
              whileHover={!isPlaced&&placed<3?{scale:1.06,y:-2}:{}}
              whileTap={!isPlaced&&placed<3?{scale:0.95}:{}}
              onClick={()=>!isPlaced&&placed<3&&pickRunner(i)}
              initial={false}
              animate={{
                opacity:isPlaced?0.28:1,
                scale:isPlaced?0.9:1,
              }}
              transition={{type:"spring",stiffness:300,damping:20}}
              style={{display:"flex",alignItems:"center",gap:"0.38rem",
                padding:"0.32rem 0.7rem",borderRadius:8,border:"none",
                background:isPlaced?`${COLS[i]}10`:`${COLS[i]}20`,
                cursor:isPlaced||placed>=3?"default":"pointer"}}>
              <motion.div
                animate={{scale:isPlaced?0.7:1}}
                style={{width:10,height:10,borderRadius:"50%",
                  background:COLS[i],flexShrink:0}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:COLS[i],fontWeight:700,
                textDecoration:isPlaced?"line-through":"none"}}>
                {name.split(" ")[0]}
              </span>
            </motion.button>
          })}
        </div>
        {placed>0&&<motion.button initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          whileHover={{scale:1.05,borderColor:pal.viol,color:pal.viol}} whileTap={{scale:0.95}}
          onClick={reset}
          style={{marginTop:"0.45rem",background:"none",
            border:`1px solid ${pal.viol}33`,borderRadius:7,
            padding:"0.22rem 0.65rem",cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.ink2}}>
          reset
        </motion.button>}
      </div>
    </div>
    {/* Formula anatomy */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.viol}35`}}>
      {/* The slide's load-bearing formula is the hero, and it carries the
          line a student actually needs, which is when to reach for it. At
          1.05rem monospace in a header strip it sits smaller than the
          captions under it. */}
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.08)",
        padding:"0.9rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`,textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",letterSpacing:"-0.02em",
          color:pal.viol,fontWeight:800,lineHeight:1.2}}>
          P(n,k) = n! / (n−k)!
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65,marginTop:"0.45rem"}}>
          <b style={{color:pal.viol,fontWeight:800}}>Reach for it</b> when you take
          k things out of n and the <i>positions</i> they land in are part of the
          answer: podiums, rankings, passwords with no repeats, seating a row.
        </div>
      </div>
      {/* Visual fraction breakdown */}
      {/* Two rows, not one: the fraction, numerator over denominator, on
          one line, its value on the next under a centred equals, with
          real spaces in the product so it can wrap. All five pieces in
          one nowrap flex row push past the card's right edge, because the
          shrinking product alone, set in monospace with no breakable
          character in it, is wider than a phone. The three glosses sit at
          a readable size rather than 0.95rem at opacity 0.85.

          The denominator takes pal.warmT rather than a hard-coded
          #a05010, which comes out at 3.2:1 on the dark background and
          fails outright at the larger gloss size; pal.warmT is the same
          orange chosen per theme and clears 5:1. */}
      <div style={{padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.viol}15`}}>
        <div style={{display:"flex",alignItems:"flex-start",gap:"0.75rem",
          justifyContent:"center",flexWrap:"wrap",marginBottom:"0.4rem"}}>
          {/* Numerator */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
              color:pal.viol,fontWeight:800,lineHeight:1.2}}>n!</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",
              color:pal.viol,fontStyle:"italic",lineHeight:1.35}}>all arrangements</div>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
            color:pal.ink2,lineHeight:1.2}}>÷</div>
          {/* Denominator */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
              color:pal.warmT,fontWeight:800,lineHeight:1.2}}>(n−k)!</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",
              color:pal.warmT,fontStyle:"italic",lineHeight:1.35}}>unchosen runners</div>
          </div>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          color:pal.ink2,textAlign:"center",lineHeight:1.2,marginBottom:"0.15rem"}}>=</div>
        {/* Result */}
        <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:pal.sageT,fontWeight:800,lineHeight:1.3,wordBreak:"break-word"}}>
            n × (n−1) × … × (n−k+1)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",
            color:pal.sageT,fontStyle:"italic",lineHeight:1.35}}>k shrinking choices</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.8}}>
          <strong style={{color:pal.viol}}>n!</strong> counts every possible ordering
          of all n runners. But we only fill k slots, so the remaining n−k runners
          go unused. Dividing by <strong style={{color:pal.warmT}}>(n−k)!</strong>{" "}
          erases their orderings entirely. What's left is exactly the
          shrinking product you built above: <strong style={{color:pal.sageT}}>8 × 7 × 6</strong>.
        </div>
      </div>
      {/* Concrete verification */}
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(96,48,192,0.04)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.3rem",letterSpacing:"0.04em"}}>
          VERIFY WITH P(8,3):
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,
          color:pal.viol,lineHeight:1.7}}>
          8! = 40,320{"  "}
          <span style={{color:pal.ink2}}>÷</span>{"  "}
          5! = 120{"  "}
          <span style={{color:pal.ink2}}>=</span>{"  "}
          <span style={{color:pal.sageT,fontWeight:700}}>336</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.75,marginTop:"0.35rem"}}>
          The 5! in the denominator represents the 5 runners who didn't get a medal.
          Their 120 internal orderings are irrelevant, so dividing erases them.
          Only the 3 who made the podium, in their specific order, remain.
        </div>
      </div>
    </div>

    {/* Which form is for which job. Nobody who counts for a living writes
        the factorial form to compute, because grinding 8! divided by 5!
        by hand is slower, uglier and overflows a calculator long before
        the answer does; they write it to cancel things in algebra. This
        is also the first cash-in on the spine set up by the intro slide:
        the product divided by a distinction refused. */}
    <div style={{borderRadius:16,padding:"1.05rem 1.15rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.48rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.8rem"}}>
        One formula, <span style={{color:pal.sageT}}>two jobs</span>. Never use the wrong one.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(235px,1fr))",gap:"0.7rem"}}>
        <div style={{borderRadius:13,padding:"0.85rem 0.95rem",background:pal.card,
          border:`1.5px solid ${pal.viol}66`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.07em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.3rem"}}>
            To actually compute
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
            color:pal.viol,lineHeight:1.35,marginBottom:"0.3rem"}}>
            n × (n−1) × … <span style={{color:pal.ink2}}>(k factors)</span>
          </div>
          {/* This card's body carries the idea of the card, so it sits at
              the 1.15rem body floor; under it, the one line that says
              what the symbol MEANS reads smaller than the label naming
              it. */}
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>
            Count off k factors and stop. P(8,3) is three multiplications. The
            factorial form asks you to build 40,320 and then throw most of it away,
            and P(100,3) would overflow your calculator before the answer did.
          </div>
        </div>
        <div style={{borderRadius:13,padding:"0.85rem 0.95rem",background:pal.card,
          border:`1.5px solid ${pal.sage}66`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.07em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
            To reason and cancel
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.35,marginBottom:"0.3rem"}}>
            n! / (n−k)!
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>
            This is the form that talks to the rest of the chapter. It says out
            loud what you did: arrange all n, then refuse to distinguish the
            orderings of the n−k losers. Next slide divides once more, and you get
            combinations.
          </div>
        </div>
      </div>
      <div style={{marginTop:"0.75rem",fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
        Same number both ways. The point of the factorial form is not arithmetic,
        it is that it <b style={{color:pal.sageT,fontWeight:800}}>names the
        distinction you threw away</b>, and that name is what you divide by again
        in a minute.
      </div>
    </div>

    {/* The givens, the constraint and the asked-for thing are three
        separate beats rather than one run-on sentence at uniform weight,
        and the topic label names the subject. */}
    {/* Flavour "prove": the two-jobs card above claims you should count
        off k factors and stop rather than build n! and discard most of
        it, and this question is the smallest case where that shortcut can
        be checked against the same number. The explanation's ExNote makes
        exactly that comparison, so the flavour is not decoration. */}
    {/* Every option states its own arithmetic in the same neutral voice,
        and the reason a wrong one is wrong lives where it belongs, in the
        explanation underneath. An option carrying its own confession
        ("wrong formula, order matters here") makes the question
        answerable with no mathematics at all: pick the only option that
        is not apologising. Every option list in this file follows the
        same rule. */}
    <MCQ dark={dark} topic="Slots that are not alike" flavour="prove"
      bridge="The card above said to count off your factors and stop rather than build a whole factorial and throw most of it away. Five friends and three places in a photo is the smallest test of that."
      coachTip="The three spots in that frame have names rather than being interchangeable, and that single fact decides the whole question."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
          color:pal.viol,lineHeight:1.2,marginBottom:"0.45rem",textAlign:"center"}}>
          5 friends, 3 spots in the frame
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",justifyContent:"center",
          marginBottom:"0.55rem"}}>
          {["left","centre","right"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,padding:"0.28rem 0.7rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          Swapping two of them makes a <b style={{color:pal.viol}}>different photo</b>.
          So how many different photos is that?
        </div>
      </>}
      options={[
        "60, from 5×4×3",
        "10, from C(5,3)",
        "125, from 5³",
        "15, from 5×3",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.viol} steps={[
          <>The leftmost spot is open to all <strong>5</strong> friends.</>,
          <>The centre has <strong>4</strong>, because one friend is already standing in the frame.</>,
          <>The right has <strong>3</strong>, and the frame is full. Three positions that are not interchangeable, so this is P(5,3) = <strong>5 × 4 × 3 = 60</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.viol} label="Notice what you did not do">
          You never built <strong>5! = 120</strong> and divided by <strong>2! = 2</strong>, even though
          that lands on the same 60. Three slots, three factors, stop.
        </ExNote>
      </>}
      takeaway={<>Once the slots have names, swapping two people makes a different thing. So the count is one factor per slot, losing one from the pool each time. Three slots, three factors.</>}
      hint="Fill the spots left to right, and at each one count who is still standing free. Three spots, three factors, stop. The pull is to keep the chain running all the way down to 1, and that is a different question."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        Order matters, so each slot narrows the next: 8, then 7, then 6.
        Their product <strong style={{color:pal.sageT}}>336</strong> is exactly how many
        distinct podiums exist, which is P(8,3) = 8! ÷ 5!.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="order matters → permutation · P(n,k)=n!/(n-k)! · shrinking product"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


// -- S4: Combinations (order doesn't matter)
function COMB_S4({next,dark}){
  const pal=P(dark)
  // The phases of this playground accumulate instead of swapping:
  // `guessLocked` and `revealStarted` below are append-only booleans, so
  // nothing the reader typed or picked ever disappears. Each step's card
  // stays mounted and visible once it has appeared, and the next step is
  // appended under it rather than replacing it.
  const[revealStarted,setRevealStarted]=useState(false)
  const[guess,setGuess]=useState("")
  const[guessLocked,setGuessLocked]=useState(false)
  const[shown,setShown]=useState(0)  // how many orderings revealed, 0..6
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const RUNNERS=["Alice","Bob","Carlos","Diana","Eve"]
  const RCOLS=["#c04030","#3060c0","#308050","#c08030","#7030c0"]
  const ABBR=["A","B","C","D","E"]

  // The 6 orderings of the first three runners, indexed 0, 1 and 2
  const SIX=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]

  function RunnerPill({idx}){
    return<div style={{display:"flex",alignItems:"center",gap:"0.35rem",
      padding:"0.38rem 0.75rem",borderRadius:8,
      background:dark?`${RCOLS[idx]}20`:`${RCOLS[idx]}14`,
      border:`1.5px solid ${RCOLS[idx]}55`,flexShrink:0}}>
      <div style={{width:20,height:20,borderRadius:"50%",background:RCOLS[idx],
        display:"flex",alignItems:"center",justifyContent:"center",
        fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:"#fff",fontWeight:700}}>
        {ABBR[idx]}
      </div>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
        color:RCOLS[idx],fontWeight:700}}>
        {RUNNERS[idx].split(" ")[0]}
      </span>
    </div>
  }

  const allRevealed = shown === 6
  // The team starts empty, so the reveal stays locked until a team of three
  // is actually standing. Seeded with [0,1,2], the step that asks for any 3
  // runners arrives with three already tapped and the reveal button live
  // before anything has been touched, and the one commitment this playground
  // takes is pre-made, which is not a commitment.
  const[pickedTeam,setPickedTeam]=useState([]) // indices of chosen 3 from 5

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Six different orders of the same three names are still one team."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Combinations: C(n,k)
        </div>
      </div>

      {/* The slide's hinge is that the same group written two ways is ONE
          thing, so the pizza is drawn as two identical toppings lists
          joined by an equals sign rather than claimed in a paragraph. The
          reveal below announces itself and needs no closing instruction
          to watch it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.25,marginBottom:"0.7rem",textAlign:"center"}}>
        Same three things, any order.<br/>
        <span style={{color:pal.viol}}>Still one choice.</span>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",
        alignItems:"center",marginBottom:"0.8rem"}}>
        {[["🧀 mozzarella","🍖 pepperoni","🌿 basil"],["🌿 basil","🧀 mozzarella","🍖 pepperoni"]].map((list,i)=>([
          i===1&&<div key="eq" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
            fontWeight:800,color:pal.sageT,textAlign:"center"}}>=</div>,
          <div key={i} style={{borderRadius:12,padding:"0.6rem 0.5rem",textAlign:"center",
            border:`1.5px solid ${pal.viol}44`,background:dark?`${pal.viol}10`:`${pal.viol}07`}}>
            {/* The two topping lists either side of the equals sign are
                what make "same group, any order" visible, so they are not
                the smallest type on the slide. */}
            {list.map(t=>(
              <div key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.22rem",
                fontWeight:700,color:pal.ink,lineHeight:1.65}}>{t}</div>
            ))}
          </div>,
        ]))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"1rem",textAlign:"center"}}>
        Only the group matters, never the order, and that is a{" "}
        <strong style={{color:pal.viol}}>combination</strong>.
      </div>
    </motion.div>

    {/* PLAYGROUND: 3 steps, appended one below another, never swapped
        out. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.65rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
          color:"rgba(255,255,255,0.72)"}}>
          {!guessLocked?"make your guess":!revealStarted?"pick your team":
           shown<6?"reveal every ordering":"all orderings revealed"}
        </div>
        {revealStarted&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
          color:allRevealed?"#80ffb0":"rgba(255,255,255,0.6)"}}>
          {shown}/6 {allRevealed?"✓":""}
        </div>}
      </div>

      {/* Step 1, the guess. Always mounted; once locked it stays visible
          as a recap instead of being replaced by the next step. */}
      <motion.div initial={{opacity:0}} animate={{opacity:1}}
        style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>
          Pick <strong style={{color:pal.viol}}>3 of these 5</strong> for a relay team.
          Who runs which leg does not matter yet.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.viol,lineHeight:1.4,marginBottom:"0.9rem"}}>
          How many different teams? Guess first, then go and count.
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"1rem"}}>
          {RUNNERS.map((name,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:"0.35rem",
              padding:"0.35rem 0.7rem",borderRadius:8,
              background:dark?`${RCOLS[i]}20`:`${RCOLS[i]}14`,
              border:`1.5px solid ${RCOLS[i]}55`}}>
              <div style={{width:24,height:24,borderRadius:"50%",background:RCOLS[i],
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:"#fff",fontWeight:700}}>
                {ABBR[i]}
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:RCOLS[i],fontWeight:700}}>{name}</span>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
          color:pal.viol,marginBottom:"0.4rem"}}>Your guess</div>
        <div style={{display:"flex",gap:"0.5rem"}}>
          <input value={guess} onChange={e=>setGuess(e.target.value.replace(/[^0-9]/g,""))}
            onKeyDown={e=>e.key==="Enter"&&guess.trim()&&setGuessLocked(true)}
            disabled={guessLocked}
            placeholder="type a number..."
            style={{flex:1,padding:"0.55rem 0.9rem",borderRadius:9,
              border:`1.5px solid ${pal.viol}40`,
              background:pal.card,color:pal.ink,
              fontFamily:"'DM Mono',monospace",fontSize:"1rem",outline:"none"}}/>
          <motion.button whileHover={!guessLocked?{scale:1.04,y:-1}:{}} whileTap={!guessLocked?{scale:0.97}:{}}
            onClick={()=>{if(guess.trim())setGuessLocked(true)}}
            disabled={!guess.trim()||guessLocked}
            style={{padding:"0.55rem 1.1rem",borderRadius:9,border:"none",
              background:guessLocked?"rgba(45,90,78,0.55)":guess.trim()?pal.viol:"rgba(128,128,128,0.2)",
              color:"#fff",cursor:guess.trim()&&!guessLocked?"pointer":"default",
              fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
              boxShadow:guess.trim()&&!guessLocked?`0 4px 12px ${pal.viol}44`:"none"}}>
            {guessLocked?"locked in ✓":"lock it in"}
          </motion.button>
        </div>
      </motion.div>

      {/* Step 2, pick a team. Appended below step 1 once guessLocked, and
          it too stays mounted, frozen rather than hidden, once orderings
          start. */}
      {guessLocked&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        style={{padding:"1rem 1.1rem",borderTop:`1px solid ${pal.viol}20`,background:dark?"#0e0818":"#f8f4ff"}}>
        <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
          flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75}}>
            You guessed <strong style={{color:pal.viol}}>{guess}</strong>. Now build one team:
            tap any three of the five.
          </div>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.05em",whiteSpace:"nowrap",
            color:pickedTeam.length===3?"#fff":pal.viol,
            background:pickedTeam.length===3?pal.viol:(dark?`${pal.viol}22`:`${pal.viol}12`),
            border:`1.5px solid ${pal.viol}`,borderRadius:999,padding:"0.22rem 0.75rem"}}>
            {pickedTeam.length} of 3 picked
          </span>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
          {RUNNERS.map((name,i)=>{
            const sel=pickedTeam.includes(i)
            const full=pickedTeam.length===3&&!sel
            return<motion.button key={i} whileHover={!full&&!sel&&!revealStarted?{scale:1.06,y:-1}:{}} whileTap={!revealStarted?{scale:0.93}:{}}
              onClick={()=>{
                if(revealStarted)return
                if(sel) setPickedTeam(t=>t.filter(x=>x!==i))
                else if(!full) setPickedTeam(t=>[...t,i])
              }}
              style={{display:"flex",alignItems:"center",gap:"0.35rem",
                padding:"0.4rem 0.8rem",borderRadius:9,border:"none",
                cursor:revealStarted?"default":full?"default":"pointer",
                background:sel?(dark?`${RCOLS[i]}35`:`${RCOLS[i]}20`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"),
                boxShadow:sel?`0 0 0 2px ${RCOLS[i]}`:"none",
                opacity:revealStarted?(sel?1:0.35):full?0.3:1,transition:"all 0.15s"}}>
              <div style={{width:26,height:26,borderRadius:"50%",
                background:sel?RCOLS[i]:"rgba(128,128,128,0.25)",
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                color:sel?"#fff":"rgba(128,128,128,0.7)",fontWeight:700}}>
                {ABBR[i]}
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
                color:sel?RCOLS[i]:pal.ink2,fontWeight:sel?700:400}}>{name}</span>
            </motion.button>
          })}
        </div>
        {pickedTeam.length===3&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.75,marginBottom:"0.65rem"}}>
            Your team:{" "}
            {pickedTeam.map((idx,i)=>(
              <span key={idx}>
                {i>0&&<span style={{color:pal.ink2}}>, </span>}
                <strong style={{color:RCOLS[idx]}}>{RUNNERS[idx]}</strong>
              </span>
            ))}.{" "}
            {!revealStarted&&<>How many ways can you write these 3 names?</>}
          </div>
          {!revealStarted
            ? <motion.button whileHover={{scale:1.03,y:-2}} whileTap={{scale:0.97}}
                onClick={()=>{setRevealStarted(true);setShown(1)}}
                style={{width:"100%",padding:"0.58rem",borderRadius:10,border:"none",
                  cursor:"pointer",background:pal.viol,color:"#fff",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
                  boxShadow:`0 4px 14px ${pal.viol}44`}}>
                show me all the orderings
              </motion.button>
            : <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.sageT,fontWeight:700}}>
                team locked in ✓
              </div>}
        </motion.div>}
      </motion.div>}

      {/* Step 3, reveal orderings. Appended below step 2 once started. */}
      {revealStarted&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        style={{padding:"0.9rem 1rem",borderTop:`1px solid ${pal.viol}20`,background:dark?"#0e0818":"#f8f4ff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
            color:pal.ink,lineHeight:1.6,marginBottom:"0.65rem"}}>
            Every row below is <strong style={{color:pal.viol}}>the same group</strong>.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.38rem",marginBottom:"0.8rem"}}>
            {SIX.map((perm,i)=>{
              const visible=i<shown
              const mapped=perm.map(j=>pickedTeam[j])
              return<motion.div key={i}
                initial={{opacity:0,x:-14}} animate={{opacity:visible?1:0.1,x:0}}
                transition={{delay:visible?0.04:0,duration:0.25}}>
                <div style={{display:"flex",alignItems:"center",gap:"0.45rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                    color:visible?pal.viol:pal.bdr,fontWeight:700,minWidth:18,
                    opacity:visible?1:0.25}}>{i+1}.</span>
                  {visible
                    ? <div style={{display:"flex",gap:"0.35rem",alignItems:"center"}}>
                        {mapped.map((idx,j)=>(
                          <span key={j} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
                            {j>0&&<span style={{color:pal.ink2,fontSize:"0.85rem"}}>{">"}</span>}
                            <RunnerPill idx={idx}/>
                          </span>
                        ))}
                      </div>
                    : <div style={{height:32,flex:1,borderRadius:8,
                        background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.04)",
                        border:`1.5px dashed ${pal.viol}20`}}/>
                  }
                </div>
              </motion.div>
            })}
          </div>
          {!allRevealed
            ? <motion.button whileHover={{scale:1.03,y:-2}} whileTap={{scale:0.97}}
                onClick={()=>setShown(s=>Math.min(6,s+1))}
                style={{width:"100%",padding:"0.58rem",borderRadius:10,border:"none",
                  cursor:"pointer",background:pal.viol,color:"#fff",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
                  boxShadow:`0 4px 14px ${pal.viol}44`}}>
                reveal next ordering
              </motion.button>
            : <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                style={{padding:"0.8rem 1rem",borderRadius:10,
                  background:dark?"rgba(96,48,192,0.18)":"rgba(96,48,192,0.1)",
                  border:`2px solid ${pal.viol}50`}}>
                {/* The division that is the whole lesson of this slide
                    arrives at hero size, colour keyed to the two
                    quantities it comes from, instead of buried
                    mid-paragraph. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  fontWeight:700,color:pal.viol,marginBottom:"0.5rem",textAlign:"center"}}>
                  6 orderings. One group.
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.3rem",fontWeight:800,
                  textAlign:"center",lineHeight:1.2,marginBottom:"0.5rem"}}>
                  <span style={{color:pal.warmT}}>60</span>
                  <span style={{color:pal.ink2}}> ÷ </span>
                  <span style={{color:pal.sandT}}>6</span>
                  <span style={{color:pal.ink2}}> = </span>
                  <span style={{color:pal.viol}}>10</span>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink,lineHeight:1.75}}>
                  <strong style={{color:pal.warmT}}>60</strong> ordered selections, and every team of 3
                  hides exactly <strong style={{color:pal.sandT}}>3! = 6</strong> of them.
                  So there are <strong style={{color:pal.viol}}>10</strong> distinct teams.
                  {/* The guess is compared as a NUMBER rather than as the
                      raw input string, so a guess typed 010 is not told
                      it is a bit low. */}
                  {guess&&<span>{" "}You guessed <strong style={{color:pal.viol}}>{guess}</strong>.
                  {Number(guess)===10?" Spot on."
                    :Number(guess)>10?" A bit high: orderings of one team were counted as separate teams."
                    :" A bit low: there are more valid groups than it feels like."}</span>}
                </div>
              </motion.div>
          }
        </motion.div>}
    </div>

    {/* Formula cards */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.85rem",
      border:`1.5px solid ${pal.viol}38`}}>
      {/* The single most used formula in the chapter is at hero size,
          with the line a student's notes actually need, which is when to
          reach for it. */}
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.08)",
        padding:"0.9rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`,textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",letterSpacing:"-0.02em",
          color:pal.viol,fontWeight:800,lineHeight:1.2}}>C(n,k) = n! / (k! · (n−k)!)</div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65,marginTop:"0.45rem"}}>
          <b style={{color:pal.viol,fontWeight:800}}>Reach for it</b> when you pull
          k things out of n and the only thing that matters is{" "}
          <i>which ones</i>: committees, hands of cards, lottery tickets, subsets,
          which questions you answered on an exam.
        </div>
      </div>
      <div style={{padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.viol}14`}}>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
          <strong style={{color:pal.viol}}>k!</strong> in the denominator erases
          the orderings you just saw, the 6 ways to write the same group.
          <strong style={{color:"#a05010"}}> (n−k)!</strong> erases the arrangements
          of runners you didn't even pick.
          What survives is the count of distinct groups.
        </div>
        {/* The factorial form is unusable in practice: C(52,5) by
            factorials means building 52! first, which no calculator will
            do, while the shrinking product over k! is five
            multiplications and one division. The identity C(n,k)=C(n,n-k)
            below then says to always take the smaller k, and together
            those two make every combination on the slide computable by
            hand. */}
        <div style={{marginTop:"0.8rem",borderRadius:12,padding:"0.85rem 0.95rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem"}}>
            Nobody computes it that way.
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.5,marginBottom:"0.4rem",wordBreak:"break-word"}}>
            C(52,5) = (52×51×50×49×48) / 5!
          </div>
          {/* This card's body carries the idea of the card, so it sits at
              the 1.15rem body floor; under it, the one line that says
              what the symbol MEANS reads smaller than the label naming
              it. */}
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
            Take <b style={{color:pal.sageT,fontWeight:800}}>k factors down from n</b>,
            divide by k!, done. Five multiplications gets you 2,598,960. The
            factorial form would have you build 52! first, which overflows every
            pocket calculator ever made while the answer itself fits in seven
            digits.
          </div>
        </div>
      </div>
      <div style={{padding:"0.7rem 1.1rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(96,48,192,0.04)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
          color:pal.viol,lineHeight:1.8}}>
          C(5,3) = 5! / (3! · 2!) = 120 / (6 · 2) ={" "}
          <span style={{fontWeight:800,fontSize:"1.7rem"}}>10</span>
        </div>
      </div>
    </div>

    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.gold}50`}}>
      {/* An identity worth its own card is announced no smaller than the
          prose explaining it. */}
      <div style={{background:dark?"rgba(200,144,32,0.13)":"rgba(200,144,32,0.09)",
        padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.gold}25`,textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",letterSpacing:"-0.02em",
          color:pal.gold,fontWeight:800,lineHeight:1.2}}>C(n,k) = C(n, n−k)</div>
      </div>
      <div style={{padding:"0.85rem 1.1rem"}}>
        {/* This card makes one claim, and the two panels below it are
            that claim's picture, rather than restating the whole slide
            before reaching its own point. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
          color:pal.ink,lineHeight:1.85,marginBottom:"0.65rem"}}>
          Every group of 3 you pick leaves exactly one group of 2 behind.
          Choosing who is in is the same act as choosing who is out, so
          C(5,3) = C(5,2) = 10.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",
          gap:"0.5rem",alignItems:"center"}}>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,
            background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.08)",
            border:`1px solid ${pal.viol}30`,textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:700,
              color:pal.viol,marginBottom:"0.25rem"}}>3 runners IN</div>
            <div style={{display:"flex",gap:4,justifyContent:"center",marginBottom:"0.2rem"}}>
              {[0,1,2].map(i=><div key={i} style={{width:24,height:24,borderRadius:"50%",
                background:RCOLS[i],display:"flex",alignItems:"center",justifyContent:"center",
                fontSize:"0.85rem",color:"#fff",fontWeight:700}}>{ABBR[i]}</div>)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.viol,fontWeight:800}}>C(5,3) = 10</div>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:pal.ink2,textAlign:"center"}}>≡</div>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,
            background:dark?"rgba(200,144,32,0.1)":"rgba(200,144,32,0.07)",
            border:`1px solid ${pal.gold}35`,textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:700,
              color:pal.gold,marginBottom:"0.25rem"}}>2 runners OUT</div>
            <div style={{display:"flex",gap:4,justifyContent:"center",marginBottom:"0.2rem"}}>
              {[3,4].map((ri,j)=><div key={ri} style={{width:24,height:24,borderRadius:"50%",
                background:RCOLS[ri],display:"flex",alignItems:"center",justifyContent:"center",
                fontSize:"0.85rem",color:"#fff",fontWeight:700}}>{ABBR[ri]}</div>)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.gold,fontWeight:800}}>C(5,2) = 10</div>
          </div>
        </div>
        {/* An identity with no stated use is trivia. This one has a very
            concrete use that a school book almost never mentions. */}
        <div style={{marginTop:"0.8rem",borderLeft:`5px solid ${pal.gold}`,paddingLeft:"1rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>
            Use it to cut your own work in half.
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
            C(20,18) looks brutal. It is{" "}
            <b style={{color:pal.gold,fontWeight:800}}>C(20,2) = 190</b>, which is
            one multiplication. Whenever k is more than half of n, flip it and
            count the ones you leave out instead.
          </div>
        </div>
      </div>
    </div>

    {/* The question asks what the division is FOR, which is what the
        slide actually taught, rather than applying C(6,2) as a drill. The
        numbers and the options are unchanged, because the distractors are
        the real misreadings. */}
    {/* Flavour "work": the reveal above has just done the division once,
        with six rows collapsing into one relay team, and this is the same
        collapse on a group of two, which is the whole point of the
        question. */}
    <MCQ dark={dark} topic="What the divisor erases" flavour="work"
      bridge="Six ways of writing one relay team, all divided back out to leave ten teams standing. A handshake is that same collapse with only two names in it, so the divisor should hold no fear."
      coachTip="Alice before Bob and Bob before Alice is either one handshake or two, and that answer fixes how many times a single pair sits inside the shrinking product."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          <span style={{color:pal.viol}}>6</span> people, everyone shakes hands once
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          A handshake is a <b style={{color:pal.viol}}>pair</b>, not an order. How
          many handshakes, and what did you have to divide away?
        </div>
      </>}
      options={[
        "15, from 6!/(2!·4!) = 720/48",
        "30, which is P(6,2)",
        "12, from 6×2",
        "36, from 6²",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.viol} steps={[
          <>Start with the shrinking product: 6 choices for the first hand, 5 for the second, giving <strong>30</strong>.</>,
          <>But Alice shaking Bob was counted once as (Alice, Bob) and once as (Bob, Alice), so every handshake sits in that list <strong>2! = 2</strong> times.</>,
          <>Divide the duplication back out: <strong>30 / 2 = 15</strong>.</>,
        ]}/>
        <ExFormula dark={dark} accent={pal.viol} formula="C(6,2) = 6! / (2!·4!) = 15"
          caption={<>The same 15, written the way the textbook writes it. The 2! in the denominator is the double you just erased.</>}/>
      </>}
      takeaway={<>A combination is never a new formula. It is a permutation with the orderings you refused to distinguish divided back out, and k! is how many of them there were.</>}
      hint="Count it first as though the two hands were different jobs, first-shaker and second-shaker. That gives 6 × 5 = 30. Now go looking for Alice and Bob in that list of 30. You will find them twice."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The slide's one-line summary, tied back to the spine promised on
          the intro slide. */}
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          That is the spine, cashed in for the first time.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          Multiply the stages, then divide by the distinction you refused to make.
          P(5,3) = 60 becomes C(5,3) = 10 because you stopped telling{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>3! = 6</b> orderings of one team
          apart. Same pool, same product, one sixth of the count.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="C=P÷k! · divide out what you refuse to distinguish · take k factors, not n! · C(n,k)=C(n,n-k)"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


// -- S5: Repetitions
function COMB_S5({next,dark}){
  const pal=P(dark)
  const[digits,setDigits]=useState([null,null,null,null])
  const[allowRepeat,setAllowRepeat]=useState(true)
  // These three pieces of state are the gate on everything below. The reader
  // names the size of the repeats-allowed space, then makes a SECOND and
  // genuinely separable call about what banning repeats leaves standing (the
  // count and the ratio are independent guesses: 10,000 can be right while
  // the ban still looks free), and only once both are committed do the
  // toggle, the builder and either total exist. Printing both totals above
  // the builder leaves it nothing to do but redraw numbers already handed
  // over, and a playground that can only confirm is a decoration.
  const[guess,setGuess]=useState("")
  const[ratioPick,setRatioPick]=useState(null)
  const[committed,setCommitted]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const DIGIT_COLS=["#c04030","#c07020","#a0a020","#40a030","#20a080",
                    "#2080c0","#4040c0","#8030c0","#c030a0","#808080"]

  // count filled digits
  const filled = digits.filter(d=>d!==null).length
  // available digits depend on allowRepeat
  const usedDigits = new Set(digits.filter(d=>d!==null))
  // `nextSlot` is the first empty slot, and a slot's pool is whatever is not
  // standing in a DIFFERENT slot. Reading either off `filled`, the COUNT of
  // full slots, holds only while the password fills left to right: free the
  // first slot with three digits still standing and that slot claims "10
  // left" while three of the ten are struck through in the picker below, the
  // cue pulses over an occupied box, and the label offers character 4 while
  // the next tap fills character 1. Read this way all sixteen states hold.
  const nextSlot = digits.findIndex(d=>d===null)
  const choicesAt = pos => allowRepeat ? 10 : 10-digits.filter((d,j)=>d!==null&&j!==pos).length

  function pickDigit(val){
    if(!allowRepeat && usedDigits.has(val)) return
    const d=[...digits]
    const slot=d.findIndex(x=>x===null)
    if(slot===-1) return
    d[slot]=val
    setDigits(d)
  }
  function removeDigit(pos){const d=[...digits];d[pos]=null;setDigits(d)}
  function reset(){setDigits([null,null,null,null])}

  const withRepeat = Math.pow(10,4)      // 10,000
  const withoutRepeat = 10*9*8*7         // 5,040
  const currentTotal = allowRepeat ? withRepeat : withoutRepeat

  // The second call. Four honest-sounding answers to what banning repeats
  // costs, spread either side of the truth, so a reader who has never
  // multiplied 10×9×8×7 has to decide how much three small subtractions
  // compound. 5,040 / 10,000 = 50.4%, so the right one is index 2.
  const RATIOS=[
    {label:"nearly all of them",  gloss:"about 9 in 10 survive"},
    {label:"most of them",        gloss:"about 3 in 4 survive"},
    {label:"about half",          gloss:"roughly 1 in 2 survives"},
    {label:"almost none",         gloss:"about 1 in 10 survives"},
  ]
  const RATIO_OK=2
  const canCommit = guess.trim()!=="" && ratioPick!==null

  return<>
    {/* The scene, with no size for the gap: saying it nearly doubles how
        many passwords exist answers the second question the slide asks
        before the question is put. */}
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"One line in the rules decides how big this password space is. Only one."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          The Repetition Rule
        </div>
      </div>
      {/* The scene stays, and the two numbers are what the reader has to
          call. Two colour-keyed cards printing 10,000 and 5,040 at 2.1rem
          with bars drawn to scale, then a line asserting the gap, leave
          the builder below nothing to show and nothing downstream able to
          be wrong about anything. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.55rem",textAlign:"center"}}>
        A 4 digit password, digits 0 to 9.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
        letterSpacing:"-0.02em",color:pal.viol,lineHeight:1.2,marginBottom:"0.7rem",textAlign:"center"}}>
        Can a digit repeat?
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.9rem",textAlign:"center"}}>
        Both answers make legal passwords. Say how many each one leaves standing
        before anything counts them for you.
      </div>
    </motion.div>

    {/* ── THE CALL ─────────────────────────────────────────────────────────
        The commitment: a first claim, a second and separately-wrong-able
        question, one commit that locks both, and only then a verdict and
        the instrument. Every panel below this one, including the toggle,
        is gated on it. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${committed?pal.sage:pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${committed?pal.sage:pal.viol}22`:`0 6px 24px ${committed?pal.sage:pal.viol}12`,
      transition:"border-color 0.3s,box-shadow 0.3s"}}>
      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.1rem",display:"flex",justifyContent:"space-between",
        alignItems:"center",flexWrap:"wrap",gap:"0.4rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:"#fff"}}>
          Call it first
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
          color:committed?"#9fe8c0":"rgba(255,255,255,0.72)"}}>
          {committed?"locked ✓":`${(guess.trim()!==""?1:0)+(ratioPick!==null?1:0)} of 2 answered`}
        </div>
      </div>

      <div style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        {/* Call 1: the size of the easy case. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.05em",color:pal.viol,marginBottom:"0.25rem"}}>
          ① REPEATS ALLOWED
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.6rem"}}>
          1234 is fine and so is 7777. How many passwords is that?
        </div>
        <input value={guess} onChange={e=>setGuess(e.target.value.replace(/[^0-9]/g,""))}
          onKeyDown={e=>{if(e.key==="Enter"&&canCommit)setCommitted(true)}}
          disabled={committed}
          placeholder="type a number..."
          style={{width:"100%",boxSizing:"border-box",padding:"0.55rem 0.9rem",
            borderRadius:9,marginBottom:"1rem",
            border:`1.5px solid ${pal.viol}${committed?"25":"55"}`,
            background:pal.card,color:committed?pal.ink2:pal.ink,
            fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:700,outline:"none"}}/>

        {/* Call 2, the genuinely hard one, and the reason neither total
            is printed before it is asked. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.05em",color:pal.gold,marginBottom:"0.25rem",
          paddingTop:"0.9rem",borderTop:`1px solid ${pal.viol}20`}}>
          ② NOW BAN REPEATS
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.65rem"}}>
          7777 is out, all four digits must differ. How many of the ones you just
          counted survive that?
        </div>
        {/* Four options, so auto-fit needs a track wide enough to land on two
            columns rather than three-plus-an-orphan inside the slide's 688px:
            240px gives 2×2 on a desktop and one column under ~500px. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",
          gap:"0.5rem"}}>
          {RATIOS.map(({label,gloss},i)=>{
            const sel=ratioPick===i
            return<motion.button key={label}
              whileHover={!committed&&!sel?{scale:1.02,y:-2}:{}} whileTap={!committed?{scale:0.97}:{}}
              onClick={()=>{if(!committed)setRatioPick(i)}}
              style={{textAlign:"left",padding:"0.6rem 0.8rem",borderRadius:11,
                cursor:committed?"default":"pointer",
                border:`2px solid ${sel?pal.gold:pal.gold+"33"}`,
                background:sel?(dark?`${pal.gold}26`:`${pal.gold}14`):"transparent",
                opacity:committed&&!sel?0.4:1,transition:"opacity 0.3s"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:800,
                color:sel?pal.gold:pal.ink}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1rem",fontStyle:"italic",
                color:pal.ink2,marginTop:"0.1rem",lineHeight:1.4}}>{gloss}</div>
            </motion.button>
          })}
        </div>

        {!committed&&<motion.button
          whileHover={canCommit?{scale:1.02,y:-2}:{}} whileTap={canCommit?{scale:0.98}:{}}
          onClick={()=>{if(canCommit)setCommitted(true)}}
          disabled={!canCommit}
          style={{width:"100%",marginTop:"0.9rem",padding:"0.65rem",borderRadius:10,
            border:"none",cursor:canCommit?"pointer":"default",
            background:canCommit?pal.viol:"rgba(128,128,128,0.2)",
            color:canCommit?"#fff":(dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.35)"),
            fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.04em",
            boxShadow:canCommit?`0 4px 14px ${pal.viol}44`:"none"}}>
          {canCommit?"Commit to both":"answer both to commit"}
        </motion.button>}
      </div>

      {/* The verdict. Appended, never swapping the calls out: the reader can
          still see what they said while they read what it was worth. */}
      {committed&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        style={{padding:"1rem 1.1rem",borderTop:`1px solid ${pal.sage}44`,
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.06)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",
          gap:"0.55rem",marginBottom:"0.8rem"}}>
          {[
            {col:pal.viol, chain:"10 × 10 × 10 × 10", tot:withRepeat,
             cap:"every slot keeps all ten"},
            {col:pal.gold, chain:"10 × 9 × 8 × 7", tot:withoutRepeat,
             cap:"each pick takes one off the table"},
          ].map(({col,chain,tot,cap},i)=>(
            <motion.div key={chain} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              transition={{delay:0.1+i*0.12}}
              style={{borderRadius:11,padding:"0.7rem 0.8rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>
                {chain} =
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.1rem",fontWeight:800,
                color:col,lineHeight:1.15}}>{tot.toLocaleString()}</div>
              {/* This caption says what the live total above it counts.
                  Without it the 2.1rem number has no unit, so it sits at
                  the body floor. */}
              <div style={{fontSize:"1.16rem",color:pal.ink2,marginTop:"0.2rem",lineHeight:1.45}}>{cap}</div>
            </motion.div>
          ))}
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>
          You said <span style={{fontFamily:"'DM Mono',monospace",color:pal.viol,
            fontWeight:800}}>{guess}</span>, then{" "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.gold,
            fontWeight:800}}>{RATIOS[ratioPick].label}</span>.
        </div>
        {/* The guess is read as a NUMBER, not as the raw string, so a
            learner who types 010 is not told they are wrong about 10. */}
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.55rem"}}>
          {Number(guess)===withRepeat
            ? <>Exactly right on the first. Four slots, ten digits each, nothing ever removed:{" "}
                <b style={{color:pal.viol,fontWeight:800}}>10⁴</b>.</>
            : Number(guess)>withRepeat
              ? <>The first is high. Ten digits in each of four slots is{" "}
                  <b style={{color:pal.viol,fontWeight:800}}>10⁴ = 10,000</b>, and nothing in
                  the rules adds a fifth slot or an eleventh digit.</>
              : <>The first is low. Every slot keeps all ten digits however the others went,
                  so the product never drops below{" "}
                  <b style={{color:pal.viol,fontWeight:800}}>10⁴ = 10,000</b>.</>}
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          {ratioPick===RATIO_OK
            ? <>And the second is the one most people miss:{" "}
                <b style={{color:pal.gold,fontWeight:800}}>5,040 out of 10,000</b>, 50.4%, about
                half gone. The first slot loses nothing, but each later one is short by whatever
                the earlier ones took, so three small cuts multiply into a halving.</>
            : ratioPick<RATIO_OK
              ? <>The second is too gentle. Each of those cuts looks tiny on its own: ten
                  becomes nine, then eight, then seven, but they multiply rather than add, and
                  together they leave{" "}
                  <b style={{color:pal.gold,fontWeight:800}}>5,040 out of 10,000</b>. Half the
                  space is gone.</>
              : <>The second is too harsh. The first slot loses nothing at all and the worst-hit
                  slot still keeps seven of its ten, so the ban is expensive but not ruinous:{" "}
                  <b style={{color:pal.gold,fontWeight:800}}>5,040 out of 10,000</b> survive,
                  just over half.</>}
        </div>
        <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.sage}44`,
          fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          Now build one and watch where the cuts land. Flip the rule, fill the four
          slots, and every pick you make reports what it left for the slots after it.
        </div>
      </motion.div>}
    </div>

    {/* The toggle only exists once the call is committed, because
        flipping it is the check on that call. Each option is its own
        bordered card and the label splits into a name and the formula it
        stands for, rather than one long "Without repetition: P(n,k)"
        string inside a hard two-column grid whose 0.98rem monospace
        labels already wrap at phone width, and auto-fit stacks the two
        below roughly 400px. */}
    {committed&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",
      gap:"0.5rem",marginBottom:"0.75rem"}}>
      {/* `fg`/`fgSub` exist because the two fills are not equally dark.
          White on the violet fill is 7.8:1, but white on the gold one is
          2.8:1 and an alpha-0.7 caption on it is worse again. The gold
          option takes near-black text instead, and both captions clear
          5:1 against the fill they sit on, in either theme. */}
      {[
        {val:true, label:"With repetition",    f:"nᵏ",     sub:"each element can be reused",
         col:pal.viol, fg:"#ffffff", fgSub:"rgba(255,255,255,0.80)"},
        {val:false,label:"Without repetition", f:"P(n,k)", sub:"each element used at most once",
         col:pal.gold, fg:"#1f1705", fgSub:"rgba(20,14,0,0.82)"},
      ].map(({val,label,f,sub,col,fg,fgSub})=>{
        const on=allowRepeat===val
        return<motion.button key={String(val)}
          whileHover={!on?{scale:1.02,y:-2}:{}}
          whileTap={{scale:0.98}}
          onClick={()=>{setAllowRepeat(val);reset()}}
          style={{padding:"0.6rem 0.8rem",borderRadius:12,textAlign:"left",cursor:"pointer",
            border:`2px solid ${on?col:col+"33"}`,
            background:on?col:(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.03)"),
            transition:"background 0.2s,border-color 0.2s"}}>
          <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
            gap:"0.5rem",flexWrap:"wrap"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
              color:on?fg:pal.ink}}>
              {label}
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:800,
              color:on?fg:col}}>
              {fixExp(f)}
            </span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1rem",fontStyle:"italic",
            color:on?fgSub:pal.ink2,
            marginTop:"0.15rem",lineHeight:1.4}}>{sub}</div>
        </motion.button>
      })}
    </motion.div>}

    {/* password playground */}
    {committed&&<div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${allowRepeat?pal.viol:pal.gold}55`,
      boxShadow:dark?`0 8px 32px ${allowRepeat?pal.viol:pal.gold}22`:`0 6px 24px ${allowRepeat?pal.viol:pal.gold}12`,
      transition:"border-color 0.3s,box-shadow 0.3s"}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
          color:"rgba(255,255,255,0.75)"}}>
          {allowRepeat?"10⁴, every slot keeps 10":"10×9×8×7, choices shrink"}
        </div>
        <motion.div key={currentTotal} initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:"#fff",fontWeight:800}}>
          {currentTotal.toLocaleString()} passwords
        </motion.div>
      </div>

      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        {/* Password display: 4 slots. */}
        <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",marginBottom:"0.85rem"}}>
          {[0,1,2,3].map(pos=>{
            const val=digits[pos]
            const choices=choicesAt(pos)
            return<div key={pos} style={{flex:1,display:"flex",flexDirection:"column",
              alignItems:"center",gap:"0.3rem"}}>
              <motion.div layout onClick={()=>val!==null&&removeDigit(pos)}
                style={{width:"100%",height:60,borderRadius:11,
                  border:`2px ${val!==null?"solid":"dashed"} ${val!==null?DIGIT_COLS[val]:pal.viol+"44"}`,
                  background:val!==null?`${DIGIT_COLS[val]}22`:"transparent",
                  display:"flex",alignItems:"center",justifyContent:"center",
                  cursor:val!==null?"pointer":"default",transition:"all 0.2s"}}>
                {val!==null
                  ? <motion.div initial={{scale:0}} animate={{scale:1}}
                      transition={{type:"spring",stiffness:400,damping:18}}>
                      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",
                        fontWeight:700,color:DIGIT_COLS[val]}}>{val}</span>
                    </motion.div>
                  : <motion.span
                      animate={nextSlot===pos?{opacity:[0.45,1,0.45]}:{}}
                      transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                      style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
                      color:pal.viol,opacity:0.4}}>
                      {nextSlot===pos?"tap →":"_"}
                    </motion.span>}
              </motion.div>
              <motion.div key={`${pos}-${allowRepeat}-${JSON.stringify(digits)}`}
                initial={{scale:1.3}} animate={{scale:1}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
                  fontWeight:700,color:val!==null?"rgba(150,150,150,0.5)":allowRepeat?pal.viol:pal.gold,
                  textDecoration:val!==null?"line-through":"none"}}>
                {val!==null?"chosen":`${choices} left`}
              </motion.div>
            </div>
          })}
        </div>

        {/* Digit picker */}
        <div style={{marginBottom:"0.6rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            color:allowRepeat?pal.viol:pal.gold,marginBottom:"0.4rem"}}>
            {nextSlot===-1?"Password full. Tap a slot to free it.":
             `Pick character ${nextSlot+1} of 4`}
          </div>
          <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
            {[0,1,2,3,4,5,6,7,8,9].map(v=>{
              const used=!allowRepeat&&usedDigits.has(v)
              return<motion.button key={v}
                whileHover={!used&&filled<4?{scale:1.12,y:-3}:{}}
                whileTap={!used&&filled<4?{scale:0.92}:{}}
                onClick={()=>filled<4&&pickDigit(v)}
                animate={{opacity:used?0.2:1,scale:used?0.9:1}}
                transition={{type:"spring",stiffness:300}}
                style={{width:36,height:36,borderRadius:8,border:"none",
                  cursor:used||filled>=4?"default":"pointer",
                  background:used?`${DIGIT_COLS[v]}15`:`${DIGIT_COLS[v]}25`,
                  fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                  fontWeight:700,color:DIGIT_COLS[v],
                  textDecoration:used?"line-through":"none"}}>
                {v}
              </motion.button>
            })}
          </div>
        </div>

        {/* The chain is the problem's chain rather than a live tally:
            position i has 10 minus i choices when repeats are banned,
            whatever is currently typed, and that is what multiplies out
            to the total printed at the end of the row. Counting the slots
            filled BEFORE each position instead reads 10 × 10 × 10 × 10 =
            5,040 with nothing typed at all, contradicting its own total
            and the shrinking-choices caption in the header. Striking a
            factor marks the position as pinned; the live pool for a slot
            is the counter underneath that slot. */}
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",
          padding:"0.5rem 0",borderTop:`1px solid ${pal.viol}18`,
          fontFamily:"'DM Mono',monospace",flexWrap:"wrap"}}>
          {[0,1,2,3].map(pos=>{
            const choices=allowRepeat?10:10-pos
            const done=digits[pos]!==null
            return<span key={pos} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
              {pos>0&&<span style={{color:pal.ink2}}>×</span>}
              <motion.span key={`${pos}-${done}`} initial={{scale:1.25}} animate={{scale:1}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:done?"1.1rem":"1.9rem",
                  fontWeight:800,
                  color:done?"rgba(150,150,150,0.4)":allowRepeat?pal.viol:pal.gold,
                  textDecoration:done?"line-through":"none"}}>
                {choices}
              </motion.span>
            </span>
          })}
          <span style={{color:pal.ink2}}>= </span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2.1rem",fontWeight:800,
            color:allowRepeat?pal.viol:pal.gold}}>
            {currentTotal.toLocaleString()}
          </span>
        </div>
      </div>

      {filled>0&&<div style={{padding:"0.35rem 1rem",textAlign:"right",
        background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.viol}12`}}>
        <motion.button whileHover={{scale:1.05,color:pal.viol}} whileTap={{scale:0.95}}
          onClick={reset} style={{background:"none",border:"none",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2}}>
          reset ×
        </motion.button>
      </div>}
    </div>}

    {/* Key insight box, gated with the builder: it prints both totals as
        worked examples, so ungated it lets a reader scroll two inches
        past the call and read the answer to it. */}
    {committed&&<div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.viol}30`}}>
      {/* The heading names the actual question the two cards answer,
          rather than describing the layout as two formulas side by side. */}
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.08)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35}}>
          Does a used option go <span style={{color:pal.viol}}>back in the pool</span>?
        </div>
        {/* The card's job is the move from this one password to any n and
            any k, so that is what it says, rather than printing the same
            pair of totals a third time on one slide. */}
        {/* At the body floor, like every other card body on this slide. */}
        <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.55,marginTop:"0.15rem"}}>
          Answer it and the formula is already chosen, whatever n and k happen to be.
        </div>
      </div>
      {/* auto-fit stacks the two panels rather than crushing them. A hard
          1fr 1fr puts P(n,k) = n!/(n-k)! at 1.35rem into a column about
          150px wide on a phone, and the formula overflows the card it is
          in. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",
        gap:"0.6rem",padding:"0.85rem"}}>
        {[
          {label:"With repetition",formula:"nᵏ",ex:"10⁴ = 10,000",
           why:"Each slot is independent, so n full choices every time.",
           col:pal.viol},
          {label:"Without repetition",formula:"P(n,k) = n!/(n−k)!",ex:"P(10,4) = 5,040",
           why:"Each pick removes one option, so choices shrink.",
           col:pal.gold},
        ].map(({label,formula,ex,why,col},i)=>(
          <div key={i} style={{padding:"0.8rem 0.9rem",borderRadius:11,
            border:`1px solid ${col}2e`,background:dark?`${col}0d`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
              color:col,fontWeight:700,marginBottom:"0.3rem",textTransform:"uppercase",
              letterSpacing:"0.05em"}}>{label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
              color:col,fontWeight:800,marginBottom:"0.25rem",
              wordBreak:"break-word"}}>{fixExp(formula)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.ink2,marginBottom:"0.3rem"}}>{ex}</div>
            <div style={{fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.65}}>{why}</div>
          </div>
        ))}
      </div>
    </div>}

    {/* n to the k with n = 2 is the subset count, and the in-or-out
        argument makes that obvious rather than derived. Presented only as
        passwords, with 2 to the n appearing later as an algebraic
        by-product of the binomial theorem, the row-sum result reads as a
        coincidence; taught here, it lands later as a confirmation of
        something the reader already knows. */}
    {/* Gated with the rest of the body. This card opens by setting n = 2
        so that the power starts counting subsets, and every place that
        power is named on this slide sits behind the call, so ungated it
        would be the first thing an uncommitted reader met and would
        arrive undefined. */}
    {committed&&<div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
        The most reused count in the subject
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.7rem"}}>
        Set n = 2, and nᵏ starts counting <span style={{color:pal.sageT}}>subsets</span>.
      </div>
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
          color:pal.sageT,letterSpacing:"-0.02em",lineHeight:1.15}}>
          2<sup>n</sup>
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.3rem"}}>
          the number of subsets of a set with n elements
        </div>
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
        Walk the elements one at a time and ask a single yes/no question about
        each: <b style={{color:pal.sageT,fontWeight:800}}>in or out</b>. That is n
        independent stages with 2 options each, so the multiplication principle
        hands you 2ⁿ, and no subset is missed or counted twice because every
        subset answers those n questions in exactly one way.
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem"}}>
        {[
          {t:"a pizza with 8 optional toppings",v:"2⁸ = 256 pizzas"},
          {t:"which of 10 friends show up",v:"2¹⁰ = 1,024 guest lists"},
          {t:"an n-bit number",v:"2ⁿ values"},
        ].map(({t,v},i)=>(
          <div key={i} style={{flex:"1 1 200px",borderRadius:11,padding:"0.6rem 0.8rem",
            background:pal.card,border:`1.5px solid ${pal.sage}55`}}>
            {/* The situation each count belongs to sits at the body
                floor, so the numbers do not arrive without their meaning. */}
            <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.45}}>{t}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.14rem",fontWeight:800,
              color:pal.sageT,marginTop:"0.2rem"}}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.sage}44`,
        fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
        Hold on to this. Later in the module the rows of Tartaglia's triangle will
        add up to powers of 2, and it will look like magic. It is not: row n lists
        the subsets of an n-set sorted by size, so of course they add to{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>2ⁿ</b>.
      </div>
    </div>}

    {/* The constraint is the entire point of the slide, so it is its own
        emphasised beat rather than part of one flat line with the given
        set and the question. */}
    {/* Flavour "quick": the prompt is one line and one pill, and the
        whole thing is settled by the slide's own question. The bridge
        points at the toggle, which is the only control up there. */}
    {/* The tip frames the decision without taking it: it says the four
        numbers are all real answers to neighbouring questions and points
        at what chooses between them. Walking the reader from the first
        letter going back on the table to the second slot seeing five is
        the first step of the working, with the prompt's own pill already
        on screen. */}
    {/* The bridge names the toggle without naming what the toggle did:
        both of the slide's committed answers are printed below the gate
        that asks for them, and are reachable by scrolling past it. */}
    <MCQ dark={dark} topic="Does the pool refill?" flavour="quick"
      bridge="Up there the rule was a toggle you could flip and watch. Down here it is one line buried in the prompt, doing exactly the same job with nothing moving to announce it."
      coachTip="Whether a letter may be used again is the whole of this question, and the pill above the prompt is the only place it is stated."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          3-letter codes from <span style={{color:pal.viol}}>{"{A, B, C, D, E}"}</span>
        </div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:pal.viol,
            padding:"0.3rem 0.85rem",borderRadius:999}}>AAA is allowed</span>
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          So how many codes is that?
        </div>
      </>}
      options={[
        "125, from 5³",
        "60, which is P(5,3)",
        "10, which is C(5,3)",
        "243, which is 3⁵",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.viol} steps={[
          <>A is still on the table after you have used it in the first slot. So the second slot also sees all five letters, and so does the third: <strong>5 × 5 × 5 = 5³ = 125</strong>.</>,
          <>Ban repeats and nothing else in the problem moves, yet the count drops to <strong>P(5,3) = 5×4×3 = 60</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.viol} label="Where that difference lives">
          It is not in the arithmetic, it is in the single line "AAA is allowed". That is why the
          repetition rule is the first thing to read in a counting problem, never the last.
        </ExNote>
      </>}
      takeaway={<>Repeats allowed, and the pool never shrinks, which is the whole reason you get nᵏ. Repeats banned, and it loses one every step. That single line in the rules picks the formula, so read it first.</>}
      hint="Put A in the first slot, then look at the second slot. A is still sitting there. Nothing shrank, so every slot sees the same count, and the same factor written k times is a power."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Ask "can it repeat?" before you write anything.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          Together with "does order matter?", that is both questions from the
          reference grid, and the two of them{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>fully determine</b> which of the
          four formulas you need. Answer them first and there is nothing left to
          decide.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="repeats allowed: nᵏ · repeats banned: P(n,k) · 2ⁿ subsets, in or out · ask can it repeat, first"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S6: Stars and Bars
function COMB_S6({next,dark}){
  const pal=P(dark)
  // The opening bar positions draw the same split as the hero picture two
  // inches above, 2 then 1 then 2; [2,5] reads 2 + 2 + 1 and contradicts the
  // diagram this playground is the live version of. `found` remembers every
  // distinct divider placement reached, so C(7,2) = 21 is a target that can
  // be emptied by hand rather than a number asserted in the header before
  // anything has moved, and emptying it IS the proof that placing two bars
  // in seven slots is the whole problem.
  const[bars,setBars]=useState([2,4])  // 2 bars in 0..6; 5 stars + 2 bars
  const[found,setFound]=useState(()=>new Set(["2-4"]))
  const[showInsight,setShowInsight]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // 5 scoops, 3 flavors → 2 bars split 5 stars into 3 groups
  // 7 total slots (5 stars + 2 bars)
  const FLAVORS=["🍫 Chocolate","🍦 Vanilla","🍓 Strawberry"]
  const FCOLS=["#6b3520","#c8a040","#d04060"]

  const b1=Math.min(bars[0],bars[1])
  const b2=Math.max(bars[0],bars[1])
  // stars per flavour
  const s1=b1
  const s2=b2-b1-1
  const s3=5-(s1+s2)
  const scoops=[s1,s2,s3]

  // the 7-slot sequence
  const seq=[]
  for(let i=0;i<7;i++){
    if(i===b1||i===b2) seq.push("bar")
    else seq.push("star")
  }

  function moveBar(bi,delta){
    const nb=[...bars]
    nb[bi]=Math.max(0,Math.min(6,nb[bi]+delta))
    if(bi===0&&nb[0]>=bars[1]) nb[0]=bars[1]-1
    if(bi===1&&nb[1]<=bars[0]) nb[1]=bars[0]+1
    setBars(nb)
    const key=`${nb[0]}-${nb[1]}`
    setFound(f=>f.has(key)?f:new Set(f).add(key))
  }
  const allFound=found.size>=21

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"You are not distributing scoops, you are placing two dividers in a row."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Stars and Bars
        </div>
      </div>
      {/* The opener poses the question and draws the star-and-bar
          encoding that IS the trick at hero size. The count is handed to
          the playground header and the "why C(7,2)?" panel, where it is
          earned, rather than spent before the playground has shown
          anything. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem",textAlign:"center"}}>
        5 scoops, 3 flavours, any split you like.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
        letterSpacing:"-0.02em",color:pal.viol,lineHeight:1.2,marginBottom:"0.85rem",textAlign:"center"}}>
        How many different orders could you walk out with?
      </div>

      <div style={{borderRadius:14,padding:"0.9rem 1rem",marginBottom:"0.85rem",textAlign:"center",
        border:`2px solid ${pal.viol}44`,background:dark?`${pal.viol}10`:`${pal.viol}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.viol,marginBottom:"0.5rem"}}>
          The trick
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.4rem",fontWeight:800,
          lineHeight:1.2,letterSpacing:"0.08em"}}>
          <span style={{color:FCOLS[0]}}>★★</span>
          <span style={{color:pal.viol}}>|</span>
          <span style={{color:FCOLS[1]}}>★</span>
          <span style={{color:pal.viol}}>|</span>
          <span style={{color:FCOLS[2]}}>★★</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.5rem"}}>
          Two dividers split five identical stars into three flavours:{" "}
          <strong style={{color:FCOLS[0]}}>2 chocolate</strong>,{" "}
          <strong style={{color:FCOLS[1]}}>1 vanilla</strong>,{" "}
          <strong style={{color:FCOLS[2]}}>2 strawberry</strong>.
        </div>
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.9rem",textAlign:"center"}}>
        Every way of placing the dividers is a different order at the counter.
      </div>
    </motion.div>

    {/* Playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:"rgba(255,255,255,0.75)"}}>
            {allFound?"every split found":"orders you have reached"}
          </div>
          <motion.div key={found.size} initial={{scale:1.25,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:allFound?"#9dffc8":"#fff",lineHeight:1.2}}>
            {found.size} / 21 {allFound?"✓":""}
          </motion.div>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",color:"#fff",fontWeight:800}}>
          {scoops.map((s,i)=>(
            <span key={i}>{i>0&&" + "}<span style={{color:FCOLS[i]}}>{s}</span></span>
          ))} = 5 ★
        </div>
      </div>

      <div style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* The row of stars and bars */}
        <div style={{marginBottom:"1rem"}}>
          <div style={{textAlign:"center",marginBottom:"0.6rem"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.viol,
              background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
              borderRadius:20,padding:"0.38rem 0.95rem"}}>
              <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block"}}>↔</motion.span>
              {allFound?"All 21 reached":"Find a split you have not made yet"}
            </span>
          </div>
          {/* The 21 as a bar the learner empties, not a number in a
              header. */}
          <div style={{height:9,borderRadius:5,marginBottom:"0.7rem",overflow:"hidden",
            background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"}}>
            <motion.div animate={{width:`${found.size/21*100}%`,
                background:allFound?pal.sage:pal.viol}}
              transition={{type:"spring",stiffness:180,damping:22}}
              style={{height:"100%",borderRadius:5}}/>
          </div>
          <div style={{display:"flex",gap:5,alignItems:"center",justifyContent:"center",
            marginBottom:"0.6rem"}}>
            {seq.map((type,i)=>(
              <motion.div key={i} layout transition={{type:"spring",stiffness:400,damping:30}}>
                {type==="bar"
                  ? <div style={{width:10,height:44,background:pal.viol,borderRadius:4,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                        color:"rgba(255,255,255,0.9)",fontWeight:700,
                        writingMode:"vertical-rl"}}>|</span>
                    </div>
                  : <motion.div
                      style={{width:34,height:44,borderRadius:9,
                        background:i<b1?`${FCOLS[0]}30`:i<b2?`${FCOLS[1]}30`:`${FCOLS[2]}30`,
                        border:`2px solid ${i<b1?FCOLS[0]:i<b2?FCOLS[1]:FCOLS[2]}50`,
                        display:"flex",alignItems:"center",justifyContent:"center",
                        fontSize:"1.2rem"}}>
                      ★
                    </motion.div>
                }
              </motion.div>
            ))}
          </div>

          {/* Bar controls */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
            {[0,1].map(bi=>(
              <div key={bi} style={{display:"flex",alignItems:"center",gap:"0.4rem",
                padding:"0.4rem 0.65rem",borderRadius:9,
                background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.07)",
                border:`1px solid ${pal.viol}25`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                  color:pal.viol,fontWeight:700}}>divider {bi+1}</span>
                <div style={{display:"flex",gap:3,flex:1,justifyContent:"flex-end"}}>
                  {["←","→"].map((dir,di)=>(
                    <motion.button key={dir} whileHover={{scale:1.12,boxShadow:`0 3px 10px ${pal.viol}55`}} whileTap={{scale:0.9}}
                      onClick={()=>moveBar(bi,di===0?-1:1)}
                      style={{width:28,height:28,borderRadius:7,border:"none",
                        background:pal.viol,color:"#fff",cursor:"pointer",
                        fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700}}>
                      {dir}
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Gelato cones, live update. */}
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.75rem"}}>
          {FLAVORS.map((name,i)=>(
            <motion.div key={i} layout
              style={{flex:1,borderRadius:11,overflow:"hidden",
                border:`1.5px solid ${FCOLS[i]}50`,
                background:dark?`${FCOLS[i]}10`:`${FCOLS[i]}07`}}>
              <div style={{padding:"0.4rem 0.5rem",
                background:dark?`${FCOLS[i]}22`:`${FCOLS[i]}14`,
                borderBottom:`1px solid ${FCOLS[i]}30`,textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"0.95rem",
                  color:FCOLS[i],fontWeight:700}}>{name}</div>
              </div>
              <div style={{padding:"0.5rem",textAlign:"center"}}>
                <motion.div key={scoops[i]} initial={{scale:1.5}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:300}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",
                    color:FCOLS[i],fontWeight:700,lineHeight:1}}>
                  {scoops[i]}
                </motion.div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"0.92rem",
                  color:FCOLS[i],opacity:0.8}}>
                  {scoops[i]===1?"scoop":"scoops"}
                </div>
                <div style={{display:"flex",flexWrap:"wrap",gap:2,
                  justifyContent:"center",marginTop:"0.3rem"}}>
                  {Array.from({length:scoops[i]}).map((_,j)=>(
                    <div key={j} style={{width:10,height:10,borderRadius:"50%",
                      background:FCOLS[i],opacity:0.7}}/>
                  ))}
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {allFound&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          style={{marginBottom:"0.7rem",borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}18`:`${pal.sage}0c`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.2rem"}}>
            You ran out of splits at <span style={{color:pal.sageT}}>21</span>.
          </div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
            There was never a scoop to place. There were only two dividers and seven
            slots to stand them in, and you have now exhausted every choice of two.
          </div>
        </motion.div>}

        {/* The insight */}
        <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.98}}
          onClick={()=>setShowInsight(v=>!v)}
          style={{width:"100%",padding:"0.52rem",borderRadius:9,border:"none",
            background:dark?"rgba(96,48,192,0.15)":"rgba(96,48,192,0.09)",
            cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            fontWeight:700,color:pal.viol}}>
          {showInsight?"hide":"why is the answer C(7,2)?  →"}
        </motion.button>
        <AnimatePresence>
          {showInsight&&<motion.div initial={{height:0,opacity:0}}
            animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
            style={{overflow:"hidden"}}>
            <div style={{padding:"0.75rem 0.9rem 0",fontFamily:"'Fraunces',serif",
              fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
              You have 5 stars and 2 bars, so 7 symbols in a row.
              The stars are identical and the bars are identical,
              so you only need to choose <strong style={{color:pal.viol}}>which 2 of the 7 positions</strong> the bars occupy.
              That is exactly C(7,2) = 21.
              The general formula is <strong style={{color:pal.viol}}>C(n+k−1, n−1)</strong>,
              where n = flavours, the bins, and k = scoops, the stars.
              Here: C(3+5−1, 3−1) = C(7,2) = 21. ✓</div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>

    {/* Formula. The letters say what they say in the rest of the module:
        k stars, n-1 bars. Using n for the scoops and k for the flavours
        puts this slide at odds with the reference dictionary on the
        factorial slide and with P(n,k), C(n,k) and the power form
        everywhere else, and makes the two spellings of the formula
        disagree by a whole binomial. Every number on this slide is the
        same either way. */}
    <div style={{borderRadius:13,padding:"0.9rem 1.1rem",marginBottom:"0.9rem",
      background:dark?"rgba(96,48,192,0.07)":"rgba(96,48,192,0.05)",
      border:`1.5px solid ${pal.viol}28`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",letterSpacing:"-0.02em",
        color:pal.viol,fontWeight:800,marginBottom:"0.25rem",textAlign:"center",lineHeight:1.2}}>
        C(n+k−1, n−1)
      </div>
      {/* The formula's one-line gloss is the recognition cue for the
          whole slide, so it reads as one, and it names which three
          conditions have to hold before the formula may be used. */}
      <div style={{fontSize:"1.25rem",color:pal.ink,fontWeight:700,
        marginBottom:"0.6rem",textAlign:"center",lineHeight:1.5}}>
        <b style={{color:pal.viol}}>Identical</b> things into{" "}
        <b style={{color:pal.viol}}>distinct</b> bins, and a bin is allowed to be{" "}
        <b style={{color:pal.viol}}>empty</b>.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.82}}>
        k identical objects handed out to n distinct categories (zero in a category is allowed).
        Each distribution is an arrangement of k stars and n−1 bars,
        so the only thing you choose is where the bars go: C(n+k−1, n−1).
      </div>
      {/* A natural objection a textbook leaves unanswered, and answering
          it is what makes the formula memorable instead of memorised. Why
          n-1 and not n? Because the fences go BETWEEN the bins, and n
          fields in a row need n-1 fences. The reconstruction line names
          the five scoops as the stars: saying "draw three stars and two
          bars" and then counting 7 positions is 5 symbols counted as 7. */}
      <div style={{marginTop:"0.7rem",borderLeft:`5px solid ${pal.gold}`,paddingLeft:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.2rem"}}>
          Why n−1 bars and not n?
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          Because the bars are <b style={{color:pal.gold,fontWeight:800}}>fences between
          bins</b>, not walls around them. Three bins in a row need two fences.
          If you ever forget the formula, draw the five stars and the two bars and
          count the symbols: 7 positions, choose 2 for the bars.
        </div>
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.viol,
        marginTop:"0.8rem",marginBottom:"0.45rem"}}>
        Where it shows up
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.4rem"}}>
        {/* These chips are the answer to where the formula shows up, so
            they sit at the 1.15rem body floor rather than smaller than
            the heading above them. */}
        {["💰 budget allocation","🔢 solutions of x₁+x₂+x₃ = k","📐 polynomial expansions","🎲 dice probabilities"].map(t=>(
          <span key={t} style={{fontSize:"1.16rem",color:pal.ink,padding:"0.35rem 0.7rem",
            borderRadius:9,border:`1px solid ${pal.viol}35`,
            background:dark?`${pal.viol}12`:`${pal.viol}08`}}>{t}</span>
        ))}
      </div>
    </div>

    {/* An EQUATION is a distribution, drawn rather than asserted, because
        the whole point is that the two objects are literally the same
        picture. The question below asks how many whole-number solutions
        x + y + z = 4 has, which needs that translation; it otherwise
        appears only as a chip in a where-it-shows-up list and inside the
        answer's own explanation. */}
    <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.7rem"}}>
        An <span style={{color:pal.sageT}}>equation</span> is a scoop problem wearing algebra.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
        Whenever you are asked for the whole-number solutions of{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sageT}}>x₁ + x₂ + … + x<sub>n</sub> = k</span>{" "}
        with every variable allowed to be zero, you are being handed k identical
        units to split among n named containers. The variables are the{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>bins</b>, and the total is the{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>stars</b>.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem",
        marginBottom:"0.85rem"}}>
        {[
          {head:"At the ice cream counter",l1:"5 scoops",l2:"3 flavours",l3:"2 + 1 + 2"},
          {head:"On the exam paper",l1:"total is 5",l2:"variables x, y, z",l3:"x=2, y=1, z=2"},
        ].map(({head,l1,l2,l3},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.sage}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>{head}</div>
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>{l1}</div>
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>{l2}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.sageT,marginTop:"0.25rem"}}>{l3}</div>
          </div>
        ))}
      </div>
      <div style={{textAlign:"center",marginBottom:"0.55rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.1rem",fontWeight:800,
          letterSpacing:"0.08em",lineHeight:1.2}}>
          <span style={{color:FCOLS[0]}}>★★</span>
          <span style={{color:pal.sageT}}>|</span>
          <span style={{color:FCOLS[1]}}>★</span>
          <span style={{color:pal.sageT}}>|</span>
          <span style={{color:FCOLS[2]}}>★★</span>
        </div>
        <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.55,marginTop:"0.2rem"}}>
          one picture, two problems
        </div>
      </div>
      {/* The variant every real problem actually asks, and the trick that
          reduces it to the one just learned instead of being a fifth
          formula. */}
      <div style={{marginTop:"0.75rem",paddingTop:"0.75rem",borderTop:`1px solid ${pal.sage}44`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.26rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>
          And if every bin must get at least one?
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          Hand out one to each bin before you start. You have spent n of your k
          units, and the rest is the problem you already know with{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>k − n</b> stars, which comes to{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,color:pal.sageT}}>C(k−1, n−1)</span>.
          Notice what you did not do: you did not learn a new formula, you changed
          the problem into an old one. That move is most of combinatorics.
        </div>
      </div>
    </div>

    {/* The givens, the constraint and the asked-for thing are separate
        beats in this prompt. */}
    {/* Flavour "work": the slide has just drawn the scoop order and the
        exam equation as one picture, and the question is the first chance
        to run that translation without the picture being handed over. */}
    <MCQ dark={dark} topic="Equation as distribution" flavour="work"
      bridge="Stars, bars, an ice cream counter, and then the claim that an equation on an exam paper is the very same picture wearing algebra. Here is the equation, so go and see whether the picture still fits."
      coachTip="Two counts come out of that equation: how many identical units, and how many named bins. The row you arrange holds both the units and the fences between them."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
          color:pal.viol,lineHeight:1.2,marginBottom:"0.45rem",textAlign:"center"}}>
          x + y + z = 4
        </div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:pal.viol,
            padding:"0.3rem 0.85rem",borderRadius:999}}>zero is allowed</span>
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          How many <b style={{color:pal.viol}}>whole-number</b> solutions?
        </div>
      </>}
      options={[
        "15, from C(3+4−1, 3−1) = C(6,2)",
        "12, from 4×3",
        "10, from C(5,2)",
        "64, from 4³",
      ]}
      correct={0}
      explanation={<>
        {/* The row IS the solution, so the row goes first; once that
            lands the rest is arithmetic. Naming k and n and then
            assembling the row from the definition follows the
            definition's order, not the reader's. */}
        <ExSteps dark={dark} accent={pal.viol} steps={[
          <>A solution is a row. <strong>★★|★|★</strong> is x=2, y=1, z=1, and every solution you could name is one of these rows, exactly once.</>,
          <>So stop counting solutions and count rows instead. Four stars, plus <strong>2</strong> bars because three bins need two fences, is 6 symbols standing in a line.</>,
          <>And the row is settled the moment you say which 2 of those 6 places hold the bars: <strong>C(6,2) = 15</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.viol} label="Why zero costs nothing">
          The solution x=2, y=0, z=2 is the picture ★★||★★. The empty middle bin is two bars
          side by side, which is a legal arrangement like any other, so nothing goes missing from the count.
        </ExNote>
      </>}
      takeaway={<>Whole numbers, zero allowed, adding up to something fixed: that shape is always stars and bars. The variables are the bins, the total is the stars, and you are back to a combination you already had.</>}
      hint="No new formula, and I mean that. The 4 is a pile of identical units, the three variables are the bins they land in, and three bins need two fences between them. Line the units and the fences up in one row and see what is actually left to choose."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          A distribution turned into a choice.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          Nothing here was a new kind of counting. You found an{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>encoding</b> under which two
          different-looking problems become the same row of symbols, and then used
          the combination you already had. Finding the right encoding is the skill.
          The formulas were finished three slides ago.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="C(n+k-1,n-1) · stars are identical, bins are named · n-1 fences, not n · at least one each → C(k-1,n-1)"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S7: Arrangements D(n,k)
function COMB_S7({next,dark}){
  const pal=P(dark)
  const[n,setN]=useState(5)
  const[k,setK]=useState(3)
  const[showList,setShowList]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  function fact(x){let r=1;for(let i=2;i<=x;i++)r*=i;return r}
  function D(n,k){return fact(n)/fact(n-k)}   // Arrangements = P(n,k)
  function C(n,k){return fact(n)/(fact(k)*fact(n-k))}

  const dispVal = k<=n ? D(n,k) : 0
  const combVal = k<=n ? C(n,k) : 0

  // Tiny example: n=4 letters A B C D, k=2 → list all D(4,2)=12
  const ITEMS=["A","B","C","D","E","F"]
  const COLS=["#c04030","#3060c0","#308050","#c08030","#7030c0","#208080"]
  const allDisp=[]
  if(n<=6&&k<=3){
    const pool=ITEMS.slice(0,n)
    function gen(cur,remaining){
      if(cur.length===k){allDisp.push([...cur]);return}
      for(const item of remaining){
        gen([...cur,item],remaining.filter(x=>x!==item))
      }
    }
    gen([],pool)
  }

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Arrangements and combinations are one factor apart, and the factor is k!."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Arrangements: D(n,k)
        </div>
      </div>
      {/* The formula is the hero and each remaining beat is its own card:
          where arrangements sit, that D = P, the naming convention they
          travel under, and D = C × k!. No substance is dropped. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.55rem",textAlign:"center"}}>
        Choose k from n, and the order counts.
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.4rem",fontWeight:800,
        color:pal.viol,lineHeight:1.2,marginBottom:"0.85rem",textAlign:"center",letterSpacing:"-0.02em"}}>
        D(n,k) = n! / (n−k)!
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {tag:"WHERE IT SITS", col:pal.sage,
           body:<>Permutations order all n. Combinations pick k with no order.
             Arrangements sit exactly between: <strong style={{color:pal.sageT}}>k from n, in order</strong>.</>},
          {tag:"SAME AS P(n,k)", col:pal.warm,
           body:<>D(n,k) and P(n,k) are the same thing. In Italian mathematics{" "}
             <em>disposizioni</em> is the standard term, so the difference is naming, not maths.</>},
          {tag:"THE KEY LINK", col:pal.viol,
           body:<><strong style={{color:pal.viol}}>D(n,k) = C(n,k) × k!</strong>{" "}
             because every combination of k objects generates k! ordered arrangements.</>},
        ].map(({tag,col,body},i)=>(
          <motion.div key={tag} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:i*0.09,type:"spring",stiffness:280}}
            style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
              letterSpacing:"0.09em",color:col,marginBottom:"0.25rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>{body}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Interactive explorer */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.75rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:"rgba(255,255,255,0.72)"}}>
          D({n},{k}), ordered selections
        </div>
        <motion.div key={`${n}-${k}`} initial={{scale:1.35,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:280,damping:20}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:"#fff",fontWeight:700,
            letterSpacing:"-0.02em"}}>
          {k<=n?dispVal.toLocaleString():"·"}
        </motion.div>
      </div>

      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Sliders */}
        {[
          {label:"n · total objects",val:n,set:v=>{setN(v);if(k>v)setK(v)},min:2,max:6,col:pal.warm},
          {label:`k · how many to arrange (max ${n})`,val:k,set:setK,min:1,max:n,col:pal.sage},
        ].map(({label,val,set,col,min,max})=>(
          <div key={label} style={{marginBottom:"0.55rem"}}>
            <div style={{display:"flex",justifyContent:"space-between",
              fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",marginBottom:"0.2rem"}}>
              <span style={{color:col,fontWeight:700}}>{label}</span>
              <motion.span key={val} initial={{scale:1.25}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{display:"inline-block",color:col,fontWeight:800,fontSize:"1.5rem"}}>{val}</motion.span>
            </div>
            <RangeSlider value={val} min={min} max={max} step={1} onChange={set} color={col} dark={dark}/>
          </div>
        ))}

        {/* The three-way comparison. The columns fold to one on a narrow
            screen and the two supporting lines are legible sizes. Three
            hard 1fr columns put a whole formula, a label and a caption
            into about 90px each on a phone, so n!/(k!·(n-k)!) breaks
            across three lines at 0.85rem and the captions sit under the
            readable floor. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",
          gap:"0.45rem",marginBottom:"0.8rem"}}>
          {[
            {label:"Arrangements D(n,k)",formula:`n!/(n−k)!`,val:dispVal,col:pal.viol,
             sub:"ordered, no repetition"},
            {label:"Combinations C(n,k)",formula:`n!/(k!·(n−k)!)`,val:combVal,col:pal.sage,
             sub:"unordered"},
            {label:"k! orderings each",formula:`k! = ${fact(k)}`,val:fact(k),col:pal.warm,
             sub:"D = C × k!"},
          ].map(({label,formula,val,col,sub})=>(
            <div key={label} style={{padding:"0.55rem 0.65rem",borderRadius:10,textAlign:"center",
              background:dark?`${col}12`:`${col}08`,border:`1.5px solid ${col}35`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:col,fontWeight:700,marginBottom:"0.15rem",lineHeight:1.3}}>{label}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:pal.ink2,marginBottom:"0.25rem"}}>{fixExp(formula)}</div>
              <motion.div key={val} initial={{scale:1.3}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",
                  fontWeight:800,color:col,lineHeight:1.1}}>{val.toLocaleString()}</motion.div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1rem",
                color:pal.ink2,marginTop:"0.2rem",fontStyle:"italic"}}>{sub}</div>
            </div>
          ))}
        </div>

        {/* Equation D = C × k! */}
        <div style={{padding:"0.55rem 0.9rem",borderRadius:9,marginBottom:"0.75rem",
          background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.07)",
          border:`1.5px solid ${pal.viol}30`,textAlign:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",color:pal.viol,fontWeight:800}}>
            D({n},{k}) = <span style={{color:pal.sageT}}>C({n},{k})</span> × <span style={{color:pal.warmT}}>{k}!</span>
            {" = "}<span style={{color:pal.sageT}}>{combVal}</span> × <span style={{color:pal.warmT}}>{fact(k)}</span>
            {" = "}{dispVal.toLocaleString()}
          </div>
        </div>

        {/* The claim is the ratio: the left and middle numbers move all
            over the place, but their quotient is always the right one.
            Two free sliders and three live cards otherwise say nothing
            about what to notice. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",
          gap:"0.5rem",marginBottom:"0.75rem"}}>
          {[
            {k:"Change",v:<>the pool <b style={{color:pal.warmT}}>n</b> and how many you take, <b style={{color:pal.sageT}}>k</b></>},
            {k:"Watch",v:<>all three numbers move at once, then look only at the first two</>},
            {k:"It proves",v:<>their ratio is always <b style={{color:pal.viol}}>k!</b>, whatever n does, because n never enters the correction</>},
          ].map(({k,v},i)=>(
            <div key={i} style={{borderRadius:11,padding:"0.55rem 0.75rem",
              background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.8)",
              border:`1.5px solid ${i===2?pal.viol:pal.bdr}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",
                color:i===2?pal.viol:pal.ink2,marginBottom:"0.2rem"}}>{k}</div>
              {/* This card's body carries the idea of the card, so it
                  sits at the 1.15rem body floor; under it, the one line
                  that says what the symbol MEANS reads smaller than the
                  label naming it. */}
              <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.5}}>{v}</div>
            </div>
          ))}
        </div>

        {/* List every arrangement for small cases. */}
        {n<=6&&k<=3&&<div>
          <motion.button whileHover={{scale:1.015,background:dark?"rgba(96,48,192,0.18)":"rgba(96,48,192,0.12)"}} whileTap={{scale:0.96}}
            onClick={()=>setShowList(v=>!v)}
            style={{width:"100%",padding:"0.45rem",borderRadius:8,border:"none",
              cursor:"pointer",background:dark?"rgba(96,48,192,0.1)":"rgba(96,48,192,0.07)",
              fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.viol}}>
            {showList?`hide all ${dispVal} arrangements`:`list all ${dispVal} arrangements →`}
          </motion.button>
          <AnimatePresence>
            {showList&&<motion.div initial={{height:0,opacity:0}}
              animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
              style={{overflow:"hidden"}}>
              <div style={{paddingTop:"0.6rem",display:"flex",flexWrap:"wrap",gap:"0.3rem"}}>
                {allDisp.map((perm,i)=>(
                  <div key={i} style={{display:"flex",gap:"0.2rem",
                    padding:"0.25rem 0.4rem",borderRadius:6,
                    background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.07)",
                    border:`1px solid ${pal.viol}25`}}>
                    {perm.map((item,j)=>(
                      <span key={j} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                        fontWeight:700,color:COLS[ITEMS.indexOf(item)]}}>
                        {item}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink2,fontStyle:"italic",marginTop:"0.4rem"}}>
                {allDisp.length} arrangements: <span style={{color:pal.sageT,fontWeight:700}}>{combVal} groups</span>
                {" × "}<span style={{color:pal.warmT,fontWeight:700}}>{fact(k)} orderings</span> each
              </div>
            </motion.div>}
          </AnimatePresence>
        </div>}
      </div>
    </div>

    {/* With repetition variant */}
    <div style={{borderRadius:13,padding:"0.85rem 1.1rem",marginBottom:"0.9rem",
      background:dark?"rgba(96,48,192,0.07)":"rgba(96,48,192,0.05)",
      border:`1.5px solid ${pal.viol}28`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
        color:pal.viol,marginBottom:"0.35rem",letterSpacing:"0.06em",textTransform:"uppercase"}}>
        Arrangements with repetition
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
        color:pal.viol,marginBottom:"0.5rem"}}>
        D'(n,k) = nᵏ
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.82}}>
        If you can pick the same element more than once, each of the k slots keeps all n choices.
        You met this as "permutations with repetition" earlier; it is also called
        <em> arrangements with repetition</em>. The only difference from D(n,k) = n!/(n−k)!
        is whether each pick removes an option from the pool.
      </div>
    </div>

    {/* D = C × k! is an instance of a METHOD, not a relation to memorise:
        count one collection two different ways and set the answers equal.
        Named, it becomes reusable, and it is the move behind
        C(n,k)=C(n,n-k) two slides back and behind the triangle's addition
        rule later. School books almost never name it. */}
    <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.gold}`,background:dark?`${pal.gold}14`:`${pal.gold}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.3rem"}}>
        The method hiding behind that relation
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.65rem"}}>
        Count one thing <span style={{color:pal.gold}}>two ways</span>, then set them equal.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
        D(n,k) = C(n,k) × k! is not a formula anyone had to derive. It says that the
        pile of ordered selections can be counted directly, or by first grouping it
        into unordered teams and then ordering each team. Same pile, two counts, so
        the counts agree. That is a proof technique with a name:{" "}
        <b style={{color:pal.gold,fontWeight:800}}>double counting</b>.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
        {[
          {h:"You have already used it",b:<>C(n,k) = C(n,n−k) was the same move: count the subsets by who is in, or by who is out.</>},
          {h:"You will use it again",b:<>It is how the rows of Tartaglia's triangle get proved, and how most identities involving C(n,k) are proved at all.</>},
        ].map(({h,b},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.gold}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.25rem"}}>{h}</div>
            {/* This card's body carries the idea of the card, so it sits
                at the 1.15rem body floor; under it, the one line that
                says what the symbol MEANS reads smaller than the label
                naming it. */}
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>{b}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The constraint that decides the whole question is its own beat
        rather than buried at the end of a run-on sentence. */}
    {/* Flavour "listen": nothing new is applied here. The two questions
        that pick the cell were stated on the repetition slide and
        restated on this one, and the lock is only there to find out
        whether they stuck. */}
    <MCQ dark={dark} topic="Order plus no repeats" flavour="listen"
      bridge="Two questions, asked in that order, and the grid hands you the formula. Three slides have now said so, and a lock with four dials is where you find out whether it went in."
      coachTip="Change either question (does order matter, may a digit repeat) and the same lock gives a different count. Here the pill answers the second one."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          A lock with <span style={{color:pal.viol}}>4 dials</span>, each showing 0 to 9
        </div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:pal.viol,
            padding:"0.3rem 0.85rem",borderRadius:999}}>no digit may repeat</span>
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          How many <b style={{color:pal.viol}}>codes</b> exist?
        </div>
      </>}
      options={[
        "5,040, from D(10,4) = 10×9×8×7",
        "10,000, from 10⁴",
        "210, from C(10,4)",
        "40, from 10×4",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.viol} items={[
          {term:"Order?", does:"Yes, it matters", note:"1234 and 4321 open different locks, so they are different codes"},
          {term:"Repeats?", does:"No, by the rule", note:"a digit used is a digit gone, so the pool shrinks at every dial"},
        ]}/>
        <ExFormula dark={dark} accent={pal.viol} formula="D(10,4) = 10×9×8×7 = 5,040"
          caption={<>Those two answers put you in the top-left cell of the grid. Every other option is one of the other three cells: <strong>10⁴</strong> if repeats were allowed, <strong>C(10,4)</strong> if the dials were an unordered bag.</>}/>
      </>}
      takeaway={<>Answer "does order matter" and "can it repeat" before you compute anything. Those two answers pick the cell, and the cell picks the formula.</>}
      hint="Two questions settle this before any arithmetic. Does 1234 open the same lock as 4321? And once a digit is set, is it still on the table at the next dial? Answer those two and the formula picks itself."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          The grid is complete. There is no fifth case.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          D(n,k) = n!/(n−k)! = C(n,k) × k! for ordered picks with no repeats, and nᵏ
          when repeats are allowed. Every counting question you will meet is one of
          these four, or a problem you must first{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>re-encode</b> into one of them.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="D(n,k)=n!/(n-k)! · D=C×k! by double counting · with repetition: nᵏ · two questions pick the cell"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// -- S7b: Inclusion-Exclusion
function COMB_S_IE({next,dark}){
  const pal=P(dark)
  const[sizeA,setSizeA]=useState(18)
  const[sizeB,setSizeB]=useState(15)
  const[overlap,setOverlap]=useState(8)
  const[guess,setGuess]=useState("")
  const[guessLocked,setGuessLocked]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const maxOverlap=Math.min(sizeA,sizeB)
  const clampedOverlap=Math.min(overlap,maxOverlap)
  const onlyA=sizeA-clampedOverlap
  const onlyB=sizeB-clampedOverlap
  const naive=sizeA+sizeB
  const union=sizeA+sizeB-clampedOverlap

  // Schematic Venn: the radius grows with the set size and the two circles
  // slide together as the overlap slider rises. Not geometrically exact,
  // just a continuous proxy for more overlap meaning more double counting.
  const rA=42+sizeA*1.35
  const rB=42+sizeB*1.35
  const overlapFrac=maxOverlap>0?clampedOverlap/maxOverlap:0
  const maxSep=rA+rB-6
  const minSep=Math.abs(rA-rB)+10
  const sep=maxSep-(maxSep-minSep)*overlapFrac
  const cx1=150-sep/2, cx2=150+sep/2, cy=98

  // This "predict" widget is a discrete question of its own, with a
  // correct/wrong-styled feedback panel distinct from the shared MCQ
  // component, so it gets its own Coach reaction. This slide is the one
  // place in the module that mounts TWO questions answered in sequence, the
  // predict widget and then the closing MCQ, so they share one anti-repeat
  // ref pair: a private ref stops a question repeating ITSELF but never
  // stops the two of them landing on the identical line back to back.
  const[predictReaction,setPredictReaction]=useState("")
  const sharedCorrectMsgRef=useRef(-1)
  const sharedWrongMsgRef=useRef(-1)
  function lockGuess(){
    if(!guess.trim())return
    setGuessLocked(true)
    const right=Number(guess)===34
    setPredictReaction(right?randomVariant(CORRECT_LINES,sharedCorrectMsgRef):randomVariant(MCQ_WRONG_LINES,sharedWrongMsgRef))
  }
  function resetGuess(){ setGuess(""); setGuessLocked(false) }
  const guessNum=Number(guess)

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Anybody standing in both circles gets counted twice by a plain sum. Every time."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.viol,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Inclusion-Exclusion
        </div>
      </div>
      <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.2,marginBottom:"0.5rem"}}>
          Two overlapping groups.<br/>
          <span style={{color:pal.viol}}>Add carelessly and you count people twice.</span>
        </div>
        {/* The closing line is a pill, and the sentence that stays is the
            one that actually carries the idea, rather than a stage
            direction for three sliders. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
          18 students like cats, 15 like dogs, and that is not 33 animal lovers:
          the students who like both sit in each circle, so a plain sum counts them twice.
        </div>
        <div style={{marginTop:"0.8rem"}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.gold,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>
            Grow the overlap
          </span>
        </div>
      </div>
    </motion.div>

    {/* Venn playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:"rgba(255,255,255,0.72)"}}>
          |A ∪ B|, like at least one
        </div>
        <motion.div key={union} initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",color:"#fff",fontWeight:800}}>
          {union}
        </motion.div>
      </div>

      <div style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {[
          {label:"|A| · like cats",val:sizeA,set:v=>{setSizeA(v);setOverlap(o=>Math.min(o,v,sizeB))},min:5,max:25,col:pal.warm},
          {label:"|B| · like dogs",val:sizeB,set:v=>{setSizeB(v);setOverlap(o=>Math.min(o,sizeA,v))},min:5,max:25,col:pal.sage},
          {label:`|A∩B| · like both (max ${maxOverlap})`,val:clampedOverlap,set:setOverlap,min:0,max:maxOverlap,col:pal.gold},
        ].map(({label,val,set,col,min,max})=>(
          <div key={label} style={{marginBottom:"0.6rem"}}>
            <div style={{display:"flex",justifyContent:"space-between",
              fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",marginBottom:"0.2rem"}}>
              <span style={{color:col,fontWeight:700}}>{label}</span>
              <motion.span key={val} initial={{scale:1.25}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{display:"inline-block",color:col,fontWeight:800,fontSize:"1.5rem"}}>{val}</motion.span>
            </div>
            <RangeSlider value={val} min={min} max={max} step={1} onChange={set} color={col} dark={dark}/>
          </div>
        ))}

        {/* Venn diagram */}
        <div style={{display:"flex",justifyContent:"center",margin:"0.6rem 0 0.8rem"}}>
          <svg viewBox="0 0 300 190" width="100%" style={{maxWidth:340,display:"block"}}>
            <circle cx={cx1} cy={cy} r={rA} fill={pal.warm} fillOpacity={dark?0.3:0.22} stroke={pal.warm} strokeWidth="2"/>
            <circle cx={cx2} cy={cy} r={rB} fill={pal.sage} fillOpacity={dark?0.3:0.22} stroke={pal.sage} strokeWidth="2"/>
            <text x={cx1-rA*0.55} y={Math.max(16,cy-rA-10)} textAnchor="middle"
              fontFamily="'DM Mono',monospace" fontSize="15" fontWeight="700" fill={pal.warm}>A</text>
            <text x={cx2+rB*0.55} y={Math.max(16,cy-rB-10)} textAnchor="middle"
              fontFamily="'DM Mono',monospace" fontSize="15" fontWeight="700" fill={pal.sage}>B</text>
            <motion.g key={`onlyA-${onlyA}`} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
              transition={{type:"spring",stiffness:320,damping:20}}>
              <text x={cx1-rA*0.38} y={cy+6} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize="24" fontWeight="700" fill={pal.warm}>{onlyA}</text>
            </motion.g>
            <motion.g key={`ovl-${clampedOverlap}`} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
              transition={{type:"spring",stiffness:320,damping:20}}>
              <text x={(cx1+cx2)/2} y={cy+6} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize="24" fontWeight="700" fill={pal.gold}>{clampedOverlap}</text>
            </motion.g>
            <motion.g key={`onlyB-${onlyB}`} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
              transition={{type:"spring",stiffness:320,damping:20}}>
              <text x={cx2+rB*0.38} y={cy+6} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize="24" fontWeight="700" fill={pal.sage}>{onlyB}</text>
            </motion.g>
            {clampedOverlap>0&&<text x={(cx1+cx2)/2} y={cy+30} textAnchor="middle"
              fontFamily="'DM Mono',monospace" fontSize="14" fontWeight="700" fill={pal.gold} opacity="0.95">
              counted twice
            </text>}
          </svg>
        </div>

        {/* Naive versus corrected comparison. The columns fold on a
            narrow screen; three hard columns crush "Naive: |A|+|B|" into
            a three-line label. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
          gap:"0.45rem",marginBottom:"0.7rem"}}>
          {[
            {label:"Naive: |A|+|B|",val:naive,col:pal.ink2,sub:"before any fix"},
            {label:"Double-counted",val:clampedOverlap,col:pal.gold,sub:"in both circles"},
            {label:"Actual |A∪B|",val:union,col:pal.viol,sub:"subtract once"},
          ].map(({label,val,col,sub})=>(
            <div key={label} style={{padding:"0.55rem 0.5rem",borderRadius:10,textAlign:"center",
              background:dark?`${col}14`:`${col}0a`,border:`1.5px solid ${col}38`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:col,fontWeight:700,
                marginBottom:"0.15rem",lineHeight:1.3}}>{label}</div>
              <motion.div key={val} initial={{scale:1.3}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",fontWeight:800,color:col}}>{val}</motion.div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1rem",color:pal.ink2,
                fontStyle:"italic",marginTop:"0.15rem"}}>{sub}</div>
            </div>
          ))}
        </div>

        <div style={{padding:"0.55rem 0.9rem",borderRadius:9,
          background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.08)",
          border:`1.5px solid ${pal.viol}32`,textAlign:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",color:pal.viol,fontWeight:800}}>
            |A∪B| = <span style={{color:pal.warmT}}>{sizeA}</span> + <span style={{color:pal.sageT}}>{sizeB}</span>
            {" − "}<span style={{color:pal.gold}}>{clampedOverlap}</span> = {union}
          </div>
        </div>
      </div>
    </div>

    {/* Predict: a fresh scenario, with no sliders to lean on. */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",border:`1.5px solid ${pal.gold}45`}}>
      <div style={{background:dark?"rgba(200,144,32,0.14)":"rgba(200,144,32,0.08)",
        padding:"0.6rem 1rem",borderBottom:`1px solid ${pal.gold}25`}}>
        <span style={{display:"flex",alignItems:"center",gap:"0.5rem",fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          color:pal.gold,letterSpacing:"0.08em",textTransform:"uppercase"}}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:380,damping:16}}
            style={{fontSize:"1.15rem",display:"inline-block"}}>🎯</motion.span>
          Predict first
        </span>
      </div>
      <div style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.6)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.7,marginBottom:"0.7rem"}}>
          40 moviegoers: 22 liked the action film, 19 liked the comedy, 7 liked both.
          How many liked <strong style={{color:pal.gold}}>at least one</strong>?
        </div>
        <div style={{display:"flex",gap:"0.5rem"}}>
          <input value={guess} onChange={e=>{if(!guessLocked)setGuess(e.target.value.replace(/[^0-9]/g,""))}}
            disabled={guessLocked} onKeyDown={e=>e.key==="Enter"&&lockGuess()}
            placeholder="your guess..."
            style={{flex:1,padding:"0.55rem 0.9rem",borderRadius:9,border:`1.5px solid ${pal.gold}40`,
              background:pal.card,color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1rem",outline:"none"}}/>
          {!guessLocked
            ? <motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.97}} onClick={lockGuess}
                disabled={!guess.trim()}
                style={{padding:"0.55rem 1.1rem",borderRadius:9,border:"none",
                  background:guess.trim()?pal.gold:"rgba(128,128,128,0.2)",color:"#fff",
                  cursor:guess.trim()?"pointer":"default",fontFamily:"'DM Mono',monospace",
                  fontSize:"0.88rem",fontWeight:700}}>
                lock it in
              </motion.button>
            : <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.96}} onClick={resetGuess}
                style={{padding:"0.55rem 1.1rem",borderRadius:9,border:`1px solid ${pal.gold}44`,
                  background:"none",color:pal.ink2,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.8rem"}}>
                try again
              </motion.button>}
        </div>
        {guessLocked&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.7rem",padding:"0.7rem 0.9rem",borderRadius:9,
            background:guessNum===34?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)"),
            border:`1.5px solid ${guessNum===34?pal.sage:pal.warm}`}}>
          <div style={{marginBottom:"0.6rem"}}>
            <Coach mood={guessNum===34?"correct":"wrong"} message={predictReaction||(guessNum===34?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          </div>
          {/* Same explanation treatment as the shared question card: it
              shares MCQ_EXPLAIN_CSS, so every <strong> already written
              here keeps its own colour and picks up the underline rule,
              under the same header. */}
          <div className="mcq-explain">
            <style>{MCQ_EXPLAIN_CSS}</style>
            <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
              <span style={{fontSize:"1.05rem"}}>📐</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
            </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            22 + 19 − 7 = <strong style={{color:pal.gold}}>34</strong> liked at least one.{" "}
            {guessNum===34
              ? "Exactly right, the overlap habit is sticking."
              : guessNum===41
                ? "You added 22+19 without subtracting the 7 who'd be double-counted."
                : "The fix is always the same: add, then subtract the overlap once."}
          </div>
          </div>
        </motion.div>}
      </div>
    </div>

    {/* Formula card */}
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",border:`1.5px solid ${pal.viol}38`}}>
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.08)",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",color:pal.viol,fontWeight:800}}>
          |A∪B| = |A| + |B| − |A∩B|
        </div>
      </div>
      <div style={{padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.viol}14`}}>
        {/* The two phrases below are the recognition cue, what actually
            triggers this slide in a real problem. Stated and explained
            without one, a student can follow every word and still not
            know when this slide applies. */}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
          Add the two groups and everyone standing in both circles gets counted once for A and once
          again for B. Subtract the overlap once and each person is counted exactly once.
        </div>
        <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.viol}22`,
          fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          <b style={{color:pal.viol,fontWeight:800}}>Reach for it</b> the moment a
          question says <i>at least one</i>, or joins two conditions with{" "}
          <i>or</i> when something can satisfy both. Those are the exact words that
          mean your categories are not disjoint, and a plain sum will be wrong.
        </div>
      </div>
      {/* The move an experienced counter makes first is the opposite of
          the correction above, and it is almost never taught alongside
          it: when "at least one" has many overlapping cases, count the
          ONE case where nothing happens and subtract from the total. It
          is the same idea, counting each thing exactly once, arrived at
          from the cheap side, and it is why "at least one" and "none"
          always travel together. */}
      <div style={{padding:"0.9rem 1.1rem",borderBottom:`1px solid ${pal.viol}14`,
        background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>
          The move before the formula: count the{" "}
          <span style={{color:pal.gold}}>opposite</span>.
        </div>
        <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.5rem",
          marginBottom:"0.55rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
            color:pal.gold,padding:"0.4rem 0.8rem",borderRadius:10,background:pal.card,
            border:`1.5px solid ${pal.gold}`}}>
            at least one = everything − none
          </span>
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
          "At least one six in four dice rolls" splits into four messy overlapping
          cases. "No six at all" is a single clean count, 5⁴ out of 6⁴. Whenever the
          overlaps outnumber the cases, flipping to the complement turns a long
          inclusion-exclusion into one subtraction. Same principle, far less work.
        </div>
      </div>
      <div style={{padding:"0.75rem 1.1rem",background:dark?"rgba(0,0,0,0.1)":"rgba(96,48,192,0.04)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,color:pal.ink2,
          marginBottom:"0.3rem",letterSpacing:"0.06em"}}>WITH THREE SETS:</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.viol,lineHeight:1.7}}>
          |A∪B∪C| = |A|+|B|+|C| − |A∩B| − |A∩C| − |B∩C| + |A∩B∩C|
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.35rem"}}>
          Subtracting each pair removes the triple-overlap people three times over, so adding it back
          once makes the count exact again.
        </div>
      </div>
    </div>

    {/* The three givens and the question are separate beats, and the
        decoy number, the class of 30 that the answer never uses, no
        longer looks as important as the three that matter. The shared ref
        pair from the predict widget above is passed in unchanged. */}
    {/* Flavour "trap": the class size of 30 is a decoy the answer never
        touches, and the 18+15 option is the mistake this entire slide
        exists to prevent. The bridge counts the two times the subtraction
        has already been made with help on screen. */}
    <MCQ dark={dark} topic="At least one" flavour="trap"
      bridge="Between the Venn sliders and those moviegoers you have subtracted that overlap twice already. Third time there is no gold circle sitting in the middle to point it out for you."
      coachTip="Not every number given is needed. The sport counts describe players, so the class size sits outside the sum; what matters is how far the two groups overlap."
      q={<>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.5,marginBottom:"0.5rem",textAlign:"center"}}>
          A class of 30 students
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
          marginBottom:"0.6rem"}}>
          {[{n:"18",t:"play soccer",c:pal.warm},{n:"15",t:"play basketball",c:pal.sage},
            {n:"8",t:"play both",c:pal.gold}].map(({n,t,c})=>(
            <span key={t} style={{display:"inline-flex",alignItems:"baseline",gap:"0.4rem",
              padding:"0.35rem 0.8rem",borderRadius:999,background:pal.card,
              border:`1.5px solid ${c}`}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:c,fontWeight:800}}>{n}</b>
              {/* These chips are the given data of the question, so the
                  words naming each number sit at the body floor. */}
              <span style={{fontSize:"1.16rem",color:pal.ink2}}>{t}</span>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          How many play <b style={{color:pal.viol}}>at least one</b> sport?
        </div>
      </>}
      options={[
        "25, from 18+15−8",
        "33, from 18+15",
        "22, from 30−8",
        "8, the both-sports count on its own",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.viol} steps={[
          <>Add the two groups first: <strong>18 + 15 = 33</strong>. The 8 who play both are now in there twice, once inside the 18 and once inside the 15.</>,
          <>Remove that overlap exactly once: <strong>33 − 8 = 25</strong>. One subtraction fixes all eight of them.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.viol} label="The number you never used">
          The 30 played no part in that. It does hand you one extra fact though:{" "}
          <strong>30 − 25 = 5</strong> students play neither sport.
        </ExNote>
      </>}
      takeaway={<>You may add two group sizes only while nothing can sit in both. The moment something can, subtract the overlap once, and "at least one" is the phrase telling you it can.</>}
      hint="At least one is the warning label. Pick one student who plays both, and follow her through 18 + 15: she is inside the 18, and she is inside the 15 as well. Now do that for all eight of them."
      onAnswer={v=>{if(v){setAns(true)}}}
      correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          One rule, and it is the rule you have been using all module.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          Count everything, then{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>correct for what you counted more
          than once</b>. Combinations divided by k!. Stars and bars divided out the
          identical stars. Here you subtract the overlap. Different arithmetic, one
          discipline: every object must end up counted exactly once.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="|A∪B|=|A|+|B|-|A∩B| · at least one, or → overlap possible · at least one = all − none · 3 sets: +|A∩B∩C|"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function COMB_S8({next,dark}){
  const pal=P(dark)
  const[n,setN]=useState(4)
  const[a,setA]=useState(1)
  const[b,setB]=useState(1)
  const[showProof,setShowProof]=useState(false)
  const[buildK,setBuildK]=useState(1)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{setBuildK(1)},[n])

  function fact(x){let r=1;for(let i=2;i<=x;i++)r*=i;return r}
  function comb(n,k){if(k<0||k>n)return 0;let r=1;for(let i=0;i<k;i++){r*=(n-i);r/=(i+1)}return Math.round(r)}

  // Compute all terms of (a+b)^n
  const terms=Array.from({length:n+1},(_,k)=>{
    const coeff=comb(n,k)
    const aExp=n-k
    const bExp=k
    const val=coeff*Math.pow(a,aExp)*Math.pow(b,bExp)
    return{k,coeff,aExp,bExp,val}
  })
  const total=terms.reduce((s,t)=>s+t.val,0)

  // Triangle row for the current n, and the row above it. Every interior
  // cell of row n is built by tapping it, which reveals it as the sum of its
  // two parents in row n-1. Edges are always 1 and need no building.
  const tartRow=Array.from({length:n+1},(_,k)=>comb(n,k))
  const prevRow=n>0?Array.from({length:n},(_,k)=>comb(n-1,k)):[1]
  const isRowComplete=n<=1||buildK>=n

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Every cell in that triangle is the two above it, added. That is the whole rule."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.gold,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Binomial Theorem
        </div>
      </div>
      {/* The theorem is the hero and each remaining beat is its own card,
          rather than a <strong> inside a five sentence paragraph that
          also carries the motivation, the not-a-coincidence claim, the
          bracket argument and a closing flourish. The bracket argument is
          kept word for word, since it is the proof. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.6rem",textAlign:"center"}}>
        Expand (a+b)⁴ without multiplying it out four times.
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
        color:pal.gold,lineHeight:1.25,marginBottom:"0.85rem",textAlign:"center",
        letterSpacing:"-0.01em",wordBreak:"break-word"}}>
        (a+b)ⁿ = Σₖ C(n,k) · aⁿ⁻ᵏ · bᵏ
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {tag:"THE COEFFICIENTS ARE OLD FRIENDS", col:pal.viol,
           body:<>Every coefficient here is C(n,k), the same count you have been
             using for combinations all module.</>},
          {tag:"AND THAT IS NO COINCIDENCE", col:pal.gold,
           body:<>When you expand (a+b)(a+b)···(a+b), the coefficient of aⁿ⁻ᵏbᵏ counts
             how many ways you can pick b from exactly k of the n brackets, which is C(n,k).</>},
        ].map(({tag,col,body},i)=>(
          <motion.div key={tag} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:i*0.1,type:"spring",stiffness:280}}
            style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
              letterSpacing:"0.08em",color:col,marginBottom:"0.25rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>{body}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Main playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}14`}}>

      {/* Header: n picker. */}
      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.85rem 1.2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
          color:"rgba(255,255,255,0.72)",marginBottom:"0.45rem",letterSpacing:"0.04em"}}>
          choose n, the exponent
        </div>
        <div style={{display:"flex",gap:"0.4rem"}}>
          {[1,2,3,4,5,6].map(i=>(
            <motion.button key={i} whileHover={n!==i?{scale:1.06,background:"rgba(255,255,255,0.22)"}:{}} whileTap={{scale:0.88}}
              onClick={()=>setN(i)}
              style={{flex:1,height:42,borderRadius:9,border:"none",
                cursor:"pointer",fontFamily:"'DM Mono',monospace",
                fontSize:"1.15rem",fontWeight:700,
                background:n===i?"rgba(255,255,255,0.92)":"rgba(255,255,255,0.13)",
                color:n===i?pal.viol:"rgba(255,255,255,0.7)",
                boxShadow:n===i?`0 2px 12px rgba(0,0,0,0.3)`:"none",
                transition:"all 0.15s"}}>
              {i}
            </motion.button>
          ))}
        </div>
      </div>

      <div style={{padding:"1.1rem 1.2rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Expansion, big and readable. */}
        <div style={{marginBottom:"1.1rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            color:pal.viol,marginBottom:"0.6rem",letterSpacing:"0.04em"}}>
            (a+b){"⁰¹²³⁴⁵⁶"[n]} expanded:
          </div>
          <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",
            gap:"0.2rem",rowGap:"0.5rem",padding:"0.75rem 0.9rem",
            borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(96,48,192,0.06)",
            border:`2px solid ${pal.viol}30`}}>
            {tartRow.map((coeff,k)=>{
              const aExp=n-k, bExp=k
              const sup={"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶"}
              const aStr=aExp===0?"":(aExp===1?"a":`a${sup[aExp]}`)
              const bStr=bExp===0?"":(bExp===1?"b":`b${sup[bExp]}`)
              const showCoeff=coeff!==1||(aExp===0&&bExp===0)
              return(
                <span key={k} style={{display:"flex",alignItems:"baseline",gap:"0.05rem"}}>
                  {k>0&&<span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                    color:pal.ink2,margin:"0 0.2rem",fontWeight:300,opacity:0.5}}>+</span>}
                  <motion.span key={`${n}-${k}`}
                    initial={{scale:1.5,opacity:0}} animate={{scale:1,opacity:1}}
                    transition={{delay:k*0.08,type:"spring",stiffness:260,damping:18}}
                    style={{display:"inline-flex",alignItems:"baseline",
                      fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700}}>
                    {showCoeff&&<span style={{color:pal.viol}}>{coeff}</span>}
                    {aStr&&<span style={{color:pal.warmT}}>{aStr}</span>}
                    {bStr&&<span style={{color:pal.sageT}}>{bStr}</span>}
                  </motion.span>
                </span>
              )
            })}
          </div>
        </div>

        {/* Legend */}
        <div style={{display:"flex",gap:"1rem",marginBottom:"1rem",flexWrap:"wrap"}}>
          {[
            {col:pal.viol, label:"coefficient C(n,k)"},
            {col:pal.warm, label:"a, the first term"},
            {col:pal.sage, label:"b, the second term"},
          ].map(({col,label})=>(
            <div key={label} style={{display:"flex",alignItems:"center",gap:"0.4rem"}}>
              <div style={{width:12,height:12,borderRadius:"50%",background:col,flexShrink:0}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:pal.ink,fontWeight:600}}>{label}</span>
            </div>
          ))}
        </div>

        {/* Build-your-own triangle row: a construction, not a finished
            display. Edges are given, because they are always 1; every
            interior cell has to be tapped to reveal, and its value is the
            sum of the two cells above it. */}
        <div style={{marginBottom:"1rem",padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.07)",
          border:`1.5px solid ${pal.viol}40`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.viol,fontWeight:700,marginBottom:"0.5rem",letterSpacing:"0.04em"}}>
            {isRowComplete?`Row ${n} of Tartaglia's triangle, complete`:`Row ${n}: tap the glowing cell`}
          </div>

          {n>0&&<>
            <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap",justifyContent:"center",
              marginBottom:"0.35rem"}}>
              {prevRow.map((v,k)=>{
                const isParent=!isRowComplete&&(k===buildK-1||k===buildK)
                return<div key={k} style={{minWidth:34,height:34,borderRadius:8,
                  background:isParent?(dark?`${pal.gold}30`:`${pal.gold}20`):(dark?`${pal.viol}16`:`${pal.viol}0d`),
                  border:`1.5px solid ${isParent?pal.gold:pal.viol+"30"}`,
                  display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.2s"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                    color:isParent?pal.gold:pal.viol,opacity:isParent?1:0.6}}>{v}</span>
                </div>
              })}
            </div>
            <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              color:pal.ink2,marginBottom:"0.6rem",letterSpacing:"0.03em"}}>
              ↑ row {n-1}: every new cell sums the two above it
            </div>
          </>}

          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",justifyContent:"center"}}>
            {Array.from({length:n+1},(_,k)=>{
              const isEdge=k===0||k===n
              const revealed=isEdge||k<buildK
              const isNext=!isEdge&&k===buildK&&!isRowComplete
              const val=comb(n,k)
              return<div key={`${n}-${k}`} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"0.2rem"}}>
                <motion.div layout
                  onClick={()=>{if(isNext)setBuildK(bk=>bk+1)}}
                  whileHover={isNext?{scale:1.08,y:-2}:{}} whileTap={isNext?{scale:0.94}:{}}
                  initial={{scale:0}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:300,damping:18}}
                  style={{minWidth:52,height:52,borderRadius:12,cursor:isNext?"pointer":"default",
                    background:revealed?(dark?`${pal.viol}30`:`${pal.viol}18`):isNext?(dark?`${pal.gold}22`:`${pal.gold}14`):(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"),
                    border:`2px solid ${revealed?pal.viol+"60":isNext?pal.gold:pal.bdr}`,
                    display:"flex",alignItems:"center",justifyContent:"center",transition:"background 0.2s,border-color 0.2s"}}>
                  {revealed
                    ? <motion.span key={`v-${n}-${k}`} initial={{scale:1.3}} animate={{scale:1}}
                        style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:700,color:pal.viol}}>{val}</motion.span>
                    : isNext
                      ? <motion.span animate={{scale:[1,1.2,1],opacity:[0.75,1,0.75]}}
                          transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
                          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.gold}}>?</motion.span>
                      : <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,opacity:0.3}}>·</span>}
                </motion.div>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.ink2}}>C({n},{k})</span>
              </div>
            })}
          </div>

          {/* The caption asks for the addition and the tap is what checks
              it. Printing the sum before the tap writes the answer under
              the one cell the learner was asked to build, so pressing the
              control only makes the picture agree with the caption and
              nothing is learned. The two parents are already lit in gold
              directly above. */}
          {!isRowComplete&&n>0&&<div style={{textAlign:"center",marginTop:"0.6rem",
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.5}}>
            Add the two <b style={{color:pal.gold,fontWeight:800}}>gold</b> cells above,
            then tap the glowing one to check.
          </div>}

          {isRowComplete&&<div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1rem",fontWeight:700,color:pal.viol,marginTop:"0.55rem"}}>
            sum = {tartRow.reduce((s,v)=>s+v,0)} = 2{"⁰¹²³⁴⁵⁶"[n]||n}
            {"  ·  "}every row sums to a power of 2
          </div>}
        </div>

        {/* Insight */}
        <div style={{padding:"0.8rem 1rem",borderRadius:11,marginBottom:"0.7rem",
          background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.08)",
          border:`1.5px solid ${pal.viol}40`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
            The <span style={{color:pal.viol,fontWeight:700}}>coefficient</span> of each term
            is C(n,k) because to get{" "}
            <span style={{color:pal.warmT,fontWeight:700}}>a</span><span style={{color:pal.warmT}}>ⁿ⁻ᵏ</span>
            <span style={{color:pal.sageT,fontWeight:700}}>b</span><span style={{color:pal.sageT}}>ᵏ</span>
            {" "}from n brackets, you choose <em>which k give b</em>, and that is C(n,k).
          </div>
        </div>

        {/* Why a cell is the sum of the two above it, forced by one of
            the oldest arguments in the subject: pick any single element
            and split the groups by whether they contain it. Watching the
            build happen without that leaves it a pattern someone noticed;
            with it the triangle is a proof, and it is the same
            double-counting move named two slides back. */}
        <div style={{padding:"0.95rem 1.05rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?`${pal.gold}14`:`${pal.gold}09`,border:`2px solid ${pal.gold}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.09em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.3rem"}}>
            Why a cell is the sum of the two above it
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.55rem"}}>
            Point at one person and ask: are they in, or out?
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
            You are choosing k people from n. Single out one of them, call her Ada.
            Every possible group either <b style={{color:pal.gold,fontWeight:800}}>contains
            Ada</b>, in which case the other k−1 come from the remaining n−1 people, or{" "}
            <b style={{color:pal.gold,fontWeight:800}}>does not</b>, in which case all k
            come from those n−1. No group is in both piles, and none is missing, so
            the two piles add up to the whole thing.
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            fontWeight:800,color:pal.gold,lineHeight:1.5,wordBreak:"break-word",
            padding:"0.5rem 0.6rem",borderRadius:10,background:pal.card,
            border:`1.5px solid ${pal.gold}66`}}>
            C(n,k) = C(n−1, k−1) + C(n−1, k)
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7,marginTop:"0.6rem"}}>
            That is exactly the triangle's rule, and notice there was no algebra in
            it. You counted one collection two ways and the identity fell out, the
            same move that gave you D = C × k!.
          </div>
        </div>

        {/* Numeric verification: plug real numbers into a and b. */}
        <div style={{marginBottom:"1rem",padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?"rgba(200,144,32,0.1)":"rgba(200,144,32,0.06)",
          border:`1.5px solid ${pal.gold}40`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.gold,fontWeight:700,marginBottom:"0.6rem",letterSpacing:"0.04em"}}>
            plug in real numbers and verify the theorem
          </div>
          {[
            {label:"a",val:a,set:setA,col:pal.warm},
            {label:"b",val:b,set:setB,col:pal.sage},
          ].map(({label,val,set,col})=>(
            <div key={label} style={{marginBottom:"0.5rem"}}>
              <div style={{display:"flex",justifyContent:"space-between",
                fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",marginBottom:"0.15rem"}}>
                <span style={{color:col,fontWeight:700}}>{label}</span>
                <motion.span key={val} initial={{scale:1.25}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{display:"inline-block",color:col,fontWeight:800,fontSize:"1.4rem"}}>{val}</motion.span>
              </div>
              <RangeSlider value={val} min={1} max={5} step={1} onChange={set} color={col} dark={dark}/>
            </div>
          ))}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:pal.ink2,marginTop:"0.5rem",lineHeight:1.8,wordBreak:"break-word"}}>
            {/* A factor raised to nothing is dropped, and a factor raised
                to one loses its exponent, which is how it would be
                written by hand. Printing a factor with exponent 0 as the
                bare base makes the first and last terms read 1·2^2·3 when
                they mean 1·2²·3⁰ = 4; with a and b both left at 1 nothing
                shows, but moving either slider puts the line at odds with
                the sum directly beneath it. */}
            {terms.map((t,i)=>{
              const pw=(base,e)=>e===0?"":e===1?`·${base}`:`·${base}^${e}`
              return<span key={i}>{i>0&&<span style={{color:pal.ink2}}> + </span>}
                {t.coeff}{pw(a,t.aExp)}{pw(b,t.bExp)}</span>
            })}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
            color:pal.gold,fontWeight:800,marginTop:"0.5rem"}}>
            Σ = {total.toLocaleString()}{"  "}
            <span style={{color:pal.ink2,fontWeight:400}}>=</span>{"  "}
            ({a}+{b})^{n} = {Math.pow(a+b,n).toLocaleString()} ✓
          </div>
        </div>

        {/* Worked example */}
        <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
          onClick={()=>setShowProof(v=>!v)}
          style={{width:"100%",padding:"0.55rem",borderRadius:10,border:"none",
            background:"none",cursor:"pointer",fontFamily:"'DM Mono',monospace",
            fontSize:"1rem",fontWeight:700,color:pal.viol,
            borderTop:`1px solid ${pal.viol}20`}}>
          {showProof?"hide":"worked example: coefficient of a²b² in (a+b)⁴ →"}
        </motion.button>
        <AnimatePresence>
          {showProof&&<motion.div initial={{height:0,opacity:0}}
            animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
            style={{overflow:"hidden"}}>
            <div style={{paddingTop:"0.8rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
              (a+b)⁴ = (a+b)(a+b)(a+b)(a+b), four brackets.<br/>
              To get <span style={{color:pal.warmT,fontWeight:700}}>a²</span>
              <span style={{color:pal.sageT,fontWeight:700}}>b²</span>, pick{" "}
              <span style={{color:pal.sageT,fontWeight:700}}>b</span> from exactly{" "}
              <strong style={{color:pal.viol}}>2</strong> of the 4 brackets.<br/>
              How many ways? <strong style={{color:pal.viol,fontSize:"1.2rem"}}>C(4,2) = 6</strong>.{" "}
              Set n=4 above and confirm: the middle coefficient is 6. ✓
            </div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>


    {/* Real applications */}
    <div style={{borderRadius:13,padding:"0.85rem 1.1rem",marginBottom:"0.9rem",
      background:dark?"rgba(200,144,32,0.07)":"rgba(200,144,32,0.05)",
      border:`1.5px solid ${pal.gold}30`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
        color:pal.gold,marginBottom:"0.5rem",letterSpacing:"0.05em",textTransform:"uppercase"}}>
        Where it appears
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          {icon:"📊",text:"Probability: P(X=k successes in n trials) = C(n,k)·pᵏ·(1−p)ⁿ⁻ᵏ. The binomial distribution IS the theorem applied to (p+(1−p))ⁿ = 1."},
          {icon:"📐",text:"Newton generalised this to non-integer exponents: (1+x)^α = Σ C(α,k)xᵏ, giving the Taylor expansion of √(1+x), used in every physics calculation."},
          {icon:"💻",text:"Cryptography and error-correcting codes use finite-field versions of the binomial theorem. Every QR code you scan relies on it."},
        ].map(({icon,text})=>(
          <div key={icon} style={{display:"flex",gap:"0.65rem",alignItems:"flex-start"}}>
            <span style={{fontSize:"1rem",flexShrink:0,marginTop:"0.1rem"}}>{icon}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.7}}>{text}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The term being asked about is the whole question, so it is the
        hero of its own prompt, and the hand-over gives the translation
        step rather than a tease. */}
    {/* Flavour "predict": the triangle builder is a few inches up the
        page and row 5 is one tap away, so the honest version of this
        question is to name the coefficient first and only then scroll up
        and check. The explanation's cross-check against 1 5 10 10 5 1 is
        exactly that look. The bridge names how the rows are built and
        which row belongs to which power, and the tip names the confusion
        over k. */}
    <MCQ dark={dark} topic="Reading k off a term" flavour="predict"
      bridge="The triangle above was built by adding neighbouring pairs, and each row belongs to one power of a plus b. The question below asks which entry along a row a given term is."
      coachTip="Coefficients here count brackets, not positions along a row. Which exponent in the term tells you that count is the thing worth being sure of before picking."
      accent={pal.gold}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
          color:pal.ink,lineHeight:1.2,marginBottom:"0.45rem",textAlign:"center"}}>
          <span style={{color:pal.warmT}}>a²</span><span style={{color:pal.sageT}}>b³</span>{" "}
          <span style={{color:pal.ink2,fontSize:"1.4rem"}}>inside</span>{" "}
          (a+b)<sup>5</sup>
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          What is its <b style={{color:pal.gold}}>coefficient</b>?
        </div>
      </>}
      options={[
        "10, from C(5,3)",
        "5, from C(5,1)",
        "6, from C(4,2)",
        "1, from C(5,0)",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>Five brackets are multiplied out, and each one hands over either an a or a b, never both. A term with <strong>b³</strong> means exactly three of them handed over a b.</>,
          <>So k = 3, and the coefficient is simply the number of ways to choose which three brackets those were: <strong>C(5,3) = 10</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="Cross-check it">
          Row 5 of the triangle reads <strong>1 5 10 10 5 1</strong>. Counting from k = 0, the entry
          at k = 3 is that same 10.
        </ExNote>
      </>}
      takeaway={<>The exponent on b IS the k. Every coefficient in a binomial expansion is answering "which brackets gave me the b", which is a plain combination and nothing more.</>}
      hint="Five brackets, and each one hands over an a or a b, never both. For the term to come out as b³, how many of them handed over a b? That number is the k, and all that is left is choosing which brackets they were."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The row-sum is the subset count from the repetition slide, and
          read that way there is nothing left to prove. Stated only as an
          algebraic consequence of setting a = b = 1, it arrives as a
          trick. */}
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Why every row adds to a power of 2, twice over.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.5rem"}}>
          <b style={{color:pal.sageT,fontWeight:800}}>By algebra:</b> set a = b = 1 and
          the theorem reads (1+1)ⁿ = 2ⁿ, with the left side being the row's sum.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          <b style={{color:pal.sageT,fontWeight:800}}>By counting:</b> row n lists
          C(n,0), C(n,1), … C(n,n), which is every subset of an n-element set sorted
          by size. You already know there are{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,color:pal.sageT}}>2ⁿ</span>{" "}
          of those, one per in-or-out answer. Sorting them by size cannot change how
          many there are, so the row must add to 2ⁿ. No manipulation required.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="(a+b)ⁿ=ΣC(n,k)aⁿ⁻ᵏbᵏ · the exponent on b is k · C(n,k)=C(n-1,k-1)+C(n-1,k) · row sum = 2ⁿ subsets"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

function COMB_S9({next,dark}){
  const pal=P(dark)
  const[openCard,setOpenCard]=useState(null)
  const[tartRow,setTartRow]=useState(4)
  const[catalanN,setCatalanN]=useState(4)
  const[bDayPeople,setBDayPeople]=useState(23)
  const[derangeN,setDerangeN]=useState(4)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // Triangle rows 0..7
  function tartRow_(n){
    const row=[1]
    for(let k=1;k<=n;k++) row.push(row[k-1]*(n-k+1)/k)
    return row
  }
  const TART_ROWS=Array.from({length:tartRow+1},(_,i)=>tartRow_(i))
  const curRow=TART_ROWS[tartRow]

  // Birthday paradox probability for p people
  function bdayProb(p){
    let prob=1
    for(let i=0;i<p;i++) prob*=(365-i)/365
    return 1-prob
  }
  const bdayPct=Math.round(bdayProb(bDayPeople)*1000)/10

  // Derangements: D(n) = n! * sum((-1)^k / k!, k=0..n)
  function factorial(n){let r=1;for(let i=2;i<=n;i++)r*=i;return r}
  function derangements(n){
    if(n===0) return 1
    if(n===1) return 0
    return (n-1)*(derangements(n-1)+derangements(n-2))
  }
  const dn=derangements(derangeN)
  const fn=factorial(derangeN)
  const derangePct=Math.round(dn/fn*1000)/10

  const CARDS=[
    {
      key:"tartaglia",
      title:"Tartaglia's Triangle",
      subtitle:"binomial coefficients in an infinite grid",
      emoji:"🔺",
      col:pal.viol,
      teaser:"Every number is the sum of the two above. Simple rule, half of mathematics hidden inside.",
    },
    {
      key:"catalan",
      title:"Catalan Numbers",
      subtitle:"the hidden pattern in parentheses, paths and trees",
      emoji:"🌿",
      col:pal.sage,
      teaser:"How many ways can you fully parenthesize 4 numbers? How many paths cross a grid without going above the diagonal? The same sequence answers both.",
    },
    {
      key:"birthday",
      title:"The Birthday Paradox",
      subtitle:"why 23 people is enough for even odds",
      emoji:"🎂",
      col:pal.gold,
      teaser:"In a room of just 23 people, there's already better than a 50% chance two share a birthday.",
    },
    {
      key:"derange",
      title:"Derangements",
      subtitle:"how many permutations have no fixed point",
      emoji:"🔄",
      col:pal.warm,
      teaser:"Four letters, four envelopes. How many ways can you deliver them so every letter goes to the wrong address?",
    },
    {
      key:"wonders",
      title:"Combinatorics in the Real World",
      subtitle:"DNA, Sudoku and chess: three impossible numbers",
      emoji:"🌍",
      col:pal.sand,
      // The exponent is three billion, so it is set as one. Written
      // "4³ billion" it reads as 4³ = 64 and then a billion, off by roughly
      // a billion orders of magnitude, which deflates the one number the
      // card exists to show.
      teaser:<>Your DNA is one sequence out of 4<sup>3 billion</sup>. A Sudoku grid is one of
        6.67 × 10<sup>21</sup> valid solutions. Chess has more possible games than atoms in the universe.</>,
    },
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"All five of these are counting. Carefully, but only counting."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:700,
          color:pal.gold,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          The Wonders
        </div>
      </div>
      <div style={{borderLeft:`5px solid ${pal.gold}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.2,marginBottom:"0.4rem"}}>
          Five mathematical wonders.<br/>
          <span style={{color:pal.gold}}>Bonus: you already understand them.</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
          Now that you can count, each of these five stops being a trick and becomes visible.
        </div>
      </div>
    </motion.div>

    {/* Cards */}
    {CARDS.map(({key,title,subtitle,emoji,col,teaser})=>(
      <motion.div key={key} layout style={{marginBottom:"0.6rem"}}>
        <motion.div layout onClick={()=>setOpenCard(openCard===key?null:key)}
          whileHover={{scale:1.008,borderColor:col}} whileTap={{scale:0.995}}
          style={{borderRadius:14,overflow:"hidden",cursor:"pointer",
            border:`2px solid ${openCard===key?col:col+"30"}`,
            boxShadow:openCard===key?(dark?`0 8px 28px ${col}40`:`0 6px 20px ${col}22`):"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          <div style={{padding:"0.9rem 1.1rem",
            background:openCard===key?(dark?`${col}14`:`${col}08`):"transparent",
            display:"flex",alignItems:"flex-start",gap:"0.8rem"}}>
            <span style={{fontSize:"1.5rem",flexShrink:0,marginTop:"0.1rem"}}>{emoji}</span>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.ink,lineHeight:1.3,marginBottom:"0.15rem"}}>{title}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
                color:col,marginBottom:"0.4rem"}}>{subtitle}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink2,lineHeight:1.6,fontStyle:"italic"}}>{fixExp(teaser)}</div>
            </div>
            <motion.div animate={{rotate:openCard===key?90:0}} transition={{duration:0.2}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
                color:col,flexShrink:0,marginTop:"0.3rem"}}>›</motion.div>
          </div>

          <AnimatePresence>
            {openCard===key&&<motion.div initial={{height:0,opacity:0}}
              animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
              style={{overflow:"hidden"}}>
              <div onClick={e=>e.stopPropagation()} style={{borderTop:`1px solid ${col}20`,
                padding:"0.9rem 1.1rem",
                background:dark?`${col}09`:`${col}05`}}>

                {/* TARTAGLIA */}
                {key==="tartaglia"&&<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>
                    Every cell is the sum of the two above it. That one rule generates, row by row,
                    all binomial coefficients, the Fibonacci numbers hidden in the diagonals,
                    and a power of 2 in every row sum.
                  </div>
                  {/* Row slider */}
                  <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.75rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.viol}}>row n=</span>
                    {[0,1,2,3,4,5,6,7].map(i=>(
                      <motion.button key={i} whileHover={tartRow!==i?{scale:1.12,y:-1}:{}} whileTap={{scale:0.9}}
                        onClick={()=>setTartRow(i)}
                        style={{width:30,height:30,borderRadius:7,border:"none",
                          cursor:"pointer",fontFamily:"'DM Mono',monospace",
                          fontSize:"0.85rem",fontWeight:700,
                          background:tartRow===i?pal.viol:`${pal.viol}18`,
                          color:tartRow===i?"#fff":pal.viol}}>
                        {i}
                      </motion.button>
                    ))}
                  </div>
                  {/* Triangle display */}
                  <div style={{display:"flex",flexDirection:"column",gap:"4px",marginBottom:"0.75rem"}}>
                    {TART_ROWS.map((row,ri)=>(
                      <div key={ri} style={{display:"flex",justifyContent:"center",gap:4}}>
                        {row.map((v,ki)=>(
                          <motion.div key={ki}
                            animate={{background:ri===tartRow?pal.viol:`${pal.viol}${ri===TART_ROWS.length-1?"40":"18"}`,
                              scale:ri===tartRow?1.12:1}}
                            style={{minWidth:ri===tartRow?34:26,height:ri===tartRow?34:26,
                              borderRadius:7,display:"flex",alignItems:"center",
                              justifyContent:"center"}}>
                            <span style={{fontFamily:"'DM Mono',monospace",
                              fontSize:ri===tartRow?"1rem":"0.85rem",fontWeight:ri===tartRow?800:500,
                              color:ri===tartRow?"#fff":(dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.4)")}}>
                              {v}
                            </span>
                          </motion.div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
                    color:pal.viol,fontWeight:800}}>
                    Row {tartRow}: sum = {curRow.reduce((a,b)=>a+b,0)} = 2^{tartRow} ✓
                  </div>
                </>}

                              {/* CATALAN */}
                {key==="catalan"&&<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
                    The Catalan numbers count an astonishing variety of things that seem unrelated:
                    valid bracket sequences, triangulations of a polygon, binary trees, grid paths that never cross the diagonal.
                    C_1=1, C_2=2, C_3=5, C_4=14, C_5=42. One formula, C_n = C(2n,n)/(n+1),
                    with endlessly many interpretations.
                  </div>
                  <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
                    {[1,2,3,4,5,6].map(i=>(
                      <motion.button key={i} whileHover={catalanN!==i?{scale:1.1,y:-1}:{}} whileTap={{scale:0.9}}
                        onClick={()=>setCatalanN(i)}
                        style={{flex:1,minWidth:36,height:36,borderRadius:8,border:"none",
                          cursor:"pointer",fontFamily:"'DM Mono',monospace",
                          fontSize:"0.85rem",fontWeight:catalanN===i?700:400,
                          background:catalanN===i?pal.sage:`${pal.sage}18`,
                          color:catalanN===i?"#fff":pal.sageT}}>
                        {i}
                      </motion.button>
                    ))}
                  </div>
                  {[1,2,3,4,5,6].filter(i=>catalanN===i).map(i=>{
                    const catalans=[0,1,2,5,14,42,132]
                    const examples=[
                      // Cₙ counts the bracketings of n+1 numbers, which
                      // every other line here says, so C₁ is a bracketing
                      // of two numbers. "The trivial one: (a)" is one
                      // number and breaks the pattern the sequence shows.
                      "","1 way to bracket two numbers: (a·b)",
                      "2 ways: (a·b)·c or a·(b·c)",
                      "5 ways to parenthesize 4 numbers",
                      "14 ways to parenthesize 5 numbers",
                      "42 ways to parenthesize 6 numbers",
                      "132 ways for seven numbers. You would not want to list them.",
                    ]
                    return<div key={i}>
                      <div style={{padding:"0.55rem 0.75rem",borderRadius:9,marginBottom:"0.4rem",
                        background:dark?`${pal.sage}18`:`${pal.sage}10`,
                        border:`1.5px solid ${pal.sage}40`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.sageT,marginBottom:"0.2rem"}}>
                          C_{i} = C(2×{i},{i}) / ({i}+1) = C({2*i},{i}) / {i+1}
                        </div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                          fontWeight:700,color:pal.sageT,lineHeight:1}}>{catalans[i]}</div>
                      </div>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                        color:pal.ink,lineHeight:1.65}}>{examples[i]}</div>
                    </div>
                  })}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    color:pal.sageT,fontWeight:700,marginTop:"0.55rem"}}>
                    C_n = C(2n,n)/(n+1), one formula found in triangles, trees and paths.
                  </div>
                </>}

                {/* WONDERS */}
                {key==="wonders"&&<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink,lineHeight:1.82,marginBottom:"0.8rem"}}>
                    Three numbers that defy intuition, each a direct consequence of the counting tools you now have.
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>
                    {[
                      {emoji:"🧬",label:"DNA",formula:<>4<sup>3,000,000,000</sup></>,
                       text:<>Your genome is ~3 billion base pairs, each one of 4 bases. Every person who
                         has ever lived is one unique sequence in a space of 4<sup>3 billion</sup> possibilities,
                         a number with 1.8 billion digits.</>,col:pal.warm},
                      {emoji:"🔢",label:"Sudoku",formula:"6.67 × 10²¹",
                       text:"Valid 9×9 Sudoku solutions number 6,670,903,752,021,072,936,960. The rules collapse 9⁸¹ ≈ 10⁷⁷ random grids down to this, and combinatorics tells you the size of both spaces.",col:pal.sage},
                      {emoji:"♟️",label:"Chess",formula:"10¹²⁰",
                       text:"The Shannon number: estimated possible chess games. After White's first move and Black's first, there are already 400 positions. After 3 moves each: about 121 million. No computer will ever play every game.",col:pal.viol},
                    ].map(({emoji,label,formula,text,col})=>(
                      <div key={label} style={{padding:"0.6rem 0.8rem",borderRadius:10,
                        background:dark?`${col}10`:`${col}07`,
                        border:`1px solid ${col}30`,
                        display:"flex",gap:"0.65rem",alignItems:"flex-start"}}>
                        <span style={{fontSize:"1.1rem",flexShrink:0}}>{emoji}</span>
                        <div>
                          <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",marginBottom:"0.2rem"}}>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                              fontWeight:700,color:col,textTransform:"uppercase",letterSpacing:"0.06em"}}>{label}</span>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
                              fontWeight:800,color:col}}>{fixExp(formula)}</span>
                          </div>
                          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",
                            color:pal.ink,lineHeight:1.65}}>{fixExp(text)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>}

                {/* BIRTHDAY PARADOX */}
                {key==="birthday"&&<>
                  {/* The mechanism, pairs rather than people, and the
                      climb are both drawn: the live pair count sits
                      beside the probability, the bar fills as the odds
                      rise, and the 50% line is marked so the crossing at
                      23 is a visible event rather than a sentence. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
                    You are not checking one person against one fixed date, you are checking
                    every <em>pair</em> of people against each other, and the pairs grow far
                    faster than the people do.
                  </div>
                  {/* people slider */}
                  {/* The three labels around this control take the 1rem
                      floor. This one is a two-item space-between row with
                      a 1.5rem number opposite it, so it takes the size
                      with no layout consequence; the tile grid and the
                      axis below it needed a real pass. */}
                  <div style={{marginBottom:"0.75rem"}}>
                    <div style={{display:"flex",justifyContent:"space-between",
                      alignItems:"baseline",gap:"0.5rem",
                      fontFamily:"'DM Mono',monospace",fontSize:"1rem",marginBottom:"0.3rem"}}>
                      <span style={{color:pal.gold,fontWeight:700}}>people in the room</span>
                      <motion.span key={bDayPeople} initial={{scale:1.3}} animate={{scale:1}}
                        transition={{type:"spring",stiffness:420,damping:17}}
                        style={{display:"inline-block",color:pal.gold,fontWeight:800,fontSize:"1.5rem"}}>{bDayPeople}</motion.span>
                    </div>
                    <RangeSlider value={bDayPeople} min={2} max={60} step={1} onChange={setBDayPeople} color={pal.gold} dark={dark}/>
                  </div>

                  {/* The two quantities side by side, colour matched:
                      people in gold (the slider), pairs in violet (the
                      real driver). */}
                  {/* auto-fit stacks the pair below roughly 400px, and
                      each tile then becomes a wide row, number above and
                      label on one or two lines, which is also the
                      arrangement that lets the two numbers be compared at
                      a glance rather than squinted at. This card sits two
                      containers deep, the accordion body inside the
                      slide's own padding, so a hard 1fr 1fr gives each
                      tile about 120px of usable width on a phone and
                      "chance at least two share a birthday" breaks into
                      five ragged lines. */}
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(175px,1fr))",
                    gap:"0.55rem",marginBottom:"0.55rem"}}>
                    {[
                      {col:pal.viol, val:(bDayPeople*(bDayPeople-1)/2).toLocaleString(),
                       lbl:`C(${bDayPeople},2) pairs to check`},
                      {col:pal.gold, val:`${bdayPct}%`,
                       lbl:"chance at least two share a birthday"},
                    ].map(({col,val,lbl})=>(
                      <div key={lbl} style={{padding:"0.7rem 0.75rem",borderRadius:10,textAlign:"center",
                        background:dark?`${col}18`:`${col}0c`,border:`1.5px solid ${col}`}}>
                        <motion.div key={val} initial={{scale:1.25}} animate={{scale:1}}
                          transition={{type:"spring",stiffness:420,damping:17}}
                          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",
                            fontWeight:800,color:col,lineHeight:1.1}}>{val}</motion.div>
                        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.02rem",
                          color:pal.ink2,marginTop:"0.2rem",lineHeight:1.4}}>{lbl}</div>
                      </div>
                    ))}
                  </div>

                  {/* The climb itself, with the 50% line marked so the
                      tipping point at 23 is something the bar is WATCHED
                      crossing. */}
                  <div style={{position:"relative",height:16,borderRadius:8,marginBottom:"0.5rem",
                    background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",overflow:"hidden"}}>
                    <motion.div animate={{width:`${bdayPct}%`}}
                      transition={{type:"spring",stiffness:120,damping:20}}
                      style={{height:"100%",borderRadius:8,
                        background:bdayPct>=50?pal.gold:pal.warm}}/>
                    <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,
                      background:pal.viol,opacity:0.85}}/>
                  </div>
                  {/* The axis ticks are three strings of four characters
                      in a space-between row, so the size goes up at no
                      layout cost, and the 50% tick is the one the bar is
                      being watched against. */}
                  <div style={{display:"flex",justifyContent:"space-between",
                    fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,marginBottom:"0.5rem"}}>
                    <span>0%</span><span style={{color:pal.viol,fontWeight:700}}>50%</span><span>100%</span>
                  </div>

                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    color:pal.gold,fontWeight:700}}>
                    {bDayPeople<23?`At ${bDayPeople} people it is still under half.`
                      :bDayPeople===23?"23 people, the classic tipping point, just past 50%."
                      :bDayPeople<50?`Past 23 it climbs fast: already ${bdayPct}%.`
                      :"Past 50 people, a shared birthday is nearly certain."}
                  </div>
                </>}

                                {/* DERANGEMENTS */}
                {key==="derange"&&<>
                  {/* The definition, the formula as a real object, and
                      the limit as the headline it deserves, plus the one
                      line saying what it is FOR. Five flat lines carrying
                      all of it at identical weight put the most striking
                      fact on the slide, that the ratio is essentially
                      constant, in the fourth clause of a paragraph. */}
                  <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
                    A <em>derangement</em> of n objects is a permutation in which{" "}
                    <strong style={{color:pal.warmT}}>no element</strong> ends up in its
                    original position. Every letter in the wrong envelope, every guest
                    handed somebody else's coat.
                  </div>
                  <div style={{textAlign:"center",padding:"0.7rem 0.8rem",borderRadius:11,
                    marginBottom:"0.7rem",background:dark?`${pal.warm}14`:`${pal.warm}09`,
                    border:`1.5px solid ${pal.warm}66`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
                      color:pal.warmT,lineHeight:1.4,wordBreak:"break-word"}}>
                      D(n) = n! · Σ (−1)<sup>k</sup> / k!{"  "}(k = 0…n)
                    </div>
                    {/* This line is the only place the derangement
                        formula is connected back to inclusion-exclusion,
                        so it sits at the body floor. */}
                    <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.25rem"}}>
                      inclusion-exclusion again: strike out every permutation that fixes
                      something, then put back what you struck twice
                    </div>
                  </div>
                  <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1rem",marginBottom:"0.8rem"}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,
                      color:pal.ink,lineHeight:1.35,marginBottom:"0.2rem"}}>
                      The startling part: the fraction barely moves.
                    </div>
                    <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
                      D(n)/n! →{" "}
                      <b style={{color:pal.viol,fontWeight:800}}>1/e ≈ 36.8%</b>, and it is
                      already there by n = 5. Hand out a hundred coats at random or a
                      million, and the chance that nobody gets their own is the same
                      number. That is why this shows up far outside puzzles: it is the
                      baseline for "how often does a random shuffle leave nothing in
                      place".
                    </div>
                  </div>
                  {/* n selector */}
                  <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.75rem"}}>
                    {[2,3,4,5,6,7,8].map(i=>(
                      <motion.button key={i} whileHover={derangeN!==i?{scale:1.12,y:-1}:{}} whileTap={{scale:0.9}}
                        onClick={()=>setDerangeN(i)}
                        style={{flex:1,height:30,borderRadius:7,border:"none",
                          cursor:"pointer",fontFamily:"'DM Mono',monospace",
                          fontSize:"0.85rem",fontWeight:700,
                          background:derangeN===i?pal.warm:`${pal.warm}18`,
                          color:derangeN===i?"#fff":pal.warmT}}>
                        {i}
                      </motion.button>
                    ))}
                  </div>
                  {/* Three hard columns inside an accordion inside a
                      phone-width card; these fold. */}
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",
                    gap:"0.5rem",marginBottom:"0.5rem"}}>
                    {[
                      {label:"total permutations",val:`${derangeN}! = ${fn}`,col:pal.ink2},
                      {label:"derangements D("+derangeN+")",val:String(dn),col:pal.warm},
                      {label:"ratio D/n!",val:`${derangePct}%`,col:pal.viol},
                    ].map(({label,val,col})=>(
                      <div key={label} style={{padding:"0.5rem 0.6rem",borderRadius:9,
                        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)",
                        border:`1px solid ${pal.viol}15`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                          color:pal.ink2,marginBottom:"0.2rem",lineHeight:1.35}}>{label}</div>
                        <motion.div key={val} initial={{scale:1.25}} animate={{scale:1}}
                          transition={{type:"spring",stiffness:420,damping:17}}
                          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
                            fontWeight:800,color:col}}>{val}</motion.div>
                      </div>
                    ))}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                    color:pal.viol,fontWeight:700}}>
                    1/e ≈ 36.79% is the limit as n → ∞, and already at n=8 you are at {Math.round(derangements(8)/factorial(8)*1000)/10}%.
                  </div>
                </>}

              </div>
            </motion.div>}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    ))}

    {/* The definition of a derangement is restated here, always visible,
        whatever the reader has opened, because it otherwise lives only
        inside one of five accordion cards that starts collapsed. The
        closing question is answerable by reasoning about six
        permutations, with the formula demoted to a cross-check in the
        explanation, rather than asking for an alternating sum to be
        ground out. */}
    <div style={{borderRadius:14,padding:"0.95rem 1.1rem",marginBottom:"0.2rem",
      border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.25rem"}}>
        One word you need for the question below
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.3rem"}}>
        A <span style={{color:pal.warmT}}>derangement</span> is a shuffle that moves
        absolutely everything.
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
        Not one item may land back where it started. With three items labelled 1, 2, 3
        in slots 1, 2, 3, the shuffle{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>[1, 3, 2]</span>{" "}
        does not count, because the 1 never moved.
      </div>
    </div>

    {/* Flavour "last": final question of the whole module, and the bridge
        says what the nine slides were for and then that this one wants
        none of the machinery, which is the takeaway's own point. */}
    <MCQ dark={dark} topic="Shuffles that move everything" flavour="last"
      bridge="Nine slides of multiplying the stages and dividing out whatever you refused to tell apart, and this last one wants none of it. Three items, six shuffles, small enough to simply look."
      accent={pal.warm}
      coachTip="The condition holds on every item at once, not one at a time, which is what separates it from a count of shuffles that fix one chosen item."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.4rem",textAlign:"center"}}>
          3 items, 3 slots
        </div>
        <div style={{fontSize:"1.28rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          Of the 6 possible shuffles, how many leave{" "}
          <b style={{color:pal.warmT}}>nothing</b> in its original slot?
        </div>
      </>}
      options={[
        "2, from D(3) = 3!·(1 − 1 + 1/2! − 1/3!)",
        "6, which is 3!, every shuffle there is",
        "3, one shuffle per item",
        "0, if nothing can avoid its own slot",
      ]}
      correct={0}
      explanation={<>
        {/* At the body floor, inside the explanation. */}
        <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.55,marginBottom:"0.5rem"}}>
          All <strong>3! = 6</strong> shuffles written out, sorted by what stays put:
        </div>
        <ExFacts dark={dark} accent={pal.warm} items={[
          {term:"123", does:"Leaves all three", note:"nothing moved at all"},
          {term:"132 · 213 · 321", does:"Leave one behind", note:"each of these keeps exactly one item in its own slot"},
          {term:"231 · 312", does:"Move everything", note:<>the only two that qualify, so the answer is <strong>2</strong></>, color:pal.sageT},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="The formula agrees">
          D(3) = 3!(1 − 1 + 1/2 − 1/6) = 6 × 1/3 = <strong>2</strong>. And <strong>2/6 = 33%</strong>, which
          is within four points of the 36.8% every larger n settles on. Three items. It has more or
          less finished converging before it has started.
        </ExNote>
      </>}
      takeaway={<>When n is small, listing beats any formula, and it is the only way to be sure the formula you half-remember is the right one. Formulas are for when listing stops being possible.</>}
      hint="Six shuffles. Write them out, that is the entire hint. Cross out any that leaves even one item where it started, and count what is still standing."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The closing line of the module names the toolkit the five topics
          share, which is the last thing a strong student should write
          down. */}
      <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(96,48,192,0.1)":"rgba(96,48,192,0.06)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.4rem"}}>
          Nine slides, and still one idea.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
          Multiply the stages, then correct for the distinctions you refused to
          make. Combinations divided by k!. Stars and bars divided out identical
          stars. Inclusion-exclusion subtracted the overlap. Derangements subtracted
          the shuffles that fixed something, then added back what got subtracted
          twice.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
          Tartaglia, Catalan and the birthday paradox are not five more formulas to
          hold. They are what happens when you point that{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>one discipline</b>, every object
          counted exactly once, at a harder question.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Tartaglia · Catalan numbers · birthday paradox · derangements → 1/e · count each object exactly once"/>
      <Next dark={dark} onClick={next} label="Practice →"/>
    </motion.div>}
  </>
}
// ── no practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that runs is PracticeSession; a second
// question bank, scoring and set of coach lines in this file would drift away
// from it with nobody able to see the drift.



// -- buildSlides
function buildSlides(){
    return[
    {accent:"#6030c0",content:(dark,next)=><COMB_S0 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S1 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S2 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S3 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S4 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S5 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S6 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S7 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S_IE dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S8 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S9 dark={dark} next={next}/>},
  ]
}

// -- Export
export default function CombinatoricsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows which
  // slide dismantles the belief). Such a visit opens straight into Learn:
  // Module has already skipped its own Learn/Practice intro for it, and a
  // landing page here would offer the same two choices over again. Being
  // sent somewhere and then asked where to go is not a deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index reached in this Learn session, and
  // the render below keeps each of those mounted for good, hidden with CSS
  // `display` when it is not the current one. A slide's internal state,
  // answered questions, revealed hints and drag positions, then sits
  // untouched until the reader scrolls back to it. Giving the visible
  // slide's subtree a `key={slide}` inside AnimatePresence instead unmounts
  // it on leaving and builds a brand new one, fresh useState everywhere, on
  // returning, so Previous brings a slide back as if it had never been seen.
  // A slide never reached is still not mounted at all, so nothing narrates
  // or plays a sound ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here covers every route into a slide at once,
  // including ones added later, instead of patching each navigation
  // callback. Extending `visited` only in goNext leaves Previous, and
  // resuming a saved session at an index nobody walked to in THIS session,
  // moving `slide` to an index the render guard below still counts as
  // unvisited, and the page comes back empty with only the header on it.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides()
  // Three setTimeout calls in this component (the opening coach line, and
  // the scroll-plus-narrate after Next and after Previous) go through
  // `later`, so their handles are cleared on unmount. Without that,
  // navigating away inside the delay leaves them firing into a dead tree and
  // speaking over whatever screen the reader has moved to.
  const later=useTimers()
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  const MSGS=[
    "Every number in this module answers one question: how many ways could this have gone?",
    "Independent choices multiply. They never, ever add.",
    "Factorials grow so fast it is almost rude.",
    "Swap two people in line and you have genuinely made something different.",
    "Combinations are permutations that stopped caring who is first.",
    "One line in the rules decides whether the pool refills, and that line decides everything.",
    "Stars and bars is just handing out identical candy.",
    "Pick who is in, then decide their order. No new ideas here.",
    "Count the shared region twice and you have cheated yourself.",
    "Every binomial expansion is Tartaglia's triangle in an algebra costume.",
    "A triangle full of secrets, a paradox that fools everyone, and letters in the wrong envelopes.",
  ]
  useEffect(()=>{piSilence();stopSpeaking();later(()=>{coachSay("exploring",MSGS[0])},800);},[])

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
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
        marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
          <span style={{color:pal.viol}}>n</span><span style={{color:pal.ink}}>C</span><span style={{color:pal.sageT}}>r</span>
        </div>
        <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          {[0,1,2,3,4,5].map(i=>{
            const cx=14+i*24, cy=44-Math.abs(i-2.5)*4
            return <motion.circle key={i} cx={cx} cy={cy} r={i%2===0?5.5:4}
              fill={i%2===0?pal.viol:pal.sage}
              initial={{opacity:0,scale:0}} animate={{opacity:1,scale:1}}
              transition={{duration:0.4,delay:0.3+i*0.09,type:"spring",stiffness:260}}/>
          })}
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,
        color:pal.ink,marginBottom:"0.5rem"}}>
        The mathematics of counting the uncountable.
      </h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,
        marginBottom:"1.6rem",maxWidth:560}}>
        Ten books on a shelf. Ten. You would need ten thousand years to see every
        order, and nobody has to line them up to know that. Eleven slides on how
        to count things you could never finish listing.
      </p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🎰",label:"Lottery odds"},
          {icon:"🔐",label:"Password security"},
          {icon:"🧬",label:"DNA sequencing"},
          {icon:"♟️",label:"Chess openings"},
        ].map((app,i)=>(
          <motion.div key={app.label}
            initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
            style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,
              padding:"0.7rem 0.4rem",textAlign:"center"}}>
            <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
            <div style={{fontSize:"0.95rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div>
          </motion.div>
        ))}
      </div>

      {/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={11} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Counting goes strange the second order and repetition start mattering. The entire chapter is one habit: <b style={{color:pal.ink}}>decide which of those two you care about</b> before you count a single thing.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[
          {key:"learn",icon:"🧬",label:"Learn",accent:pal.viol,
           desc:"Eleven slides: multiplication, permutations, combinations, Tartaglia's triangle, the binomial theorem, inclusion-exclusion, stars and bars, and where they all show up."},
          {key:"practice",icon:"⚙️",label:"Practice",accent:pal.sage,
           desc:"Sixteen questions, three lives, two hints. Take as long as you want; nothing here is counting seconds."},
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
          permanently, display:none when it is not the current one,
          instead of being swapped for a fresh instance on every
          navigation, so Previous returns a slide exactly as it was left.
          Framer Motion still plays each slide's own enter animation, but
          only the one time it first mounts: flipping `display` on an
          already-mounted node never re-triggers initial into animate, so
          revisiting a slide shows it instantly, mid-progress, with no
          replayed intro or coach narration. AnimatePresence is absent
          here because nothing unmounts. */}
      <div style={{position:"relative",maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
        {slides.map((s,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,x:24}} animate={{opacity:1,x:0}}
                transition={{duration:0.3}}>
                <SlideScope id={"m11s"+i}>{s.content(darkMode,goNext)}</SlideScope>
              </motion.div>
            </div>
          )
        })}
        <div style={{height:"3rem"}}/>
      </div>
    </div>
  )
}
