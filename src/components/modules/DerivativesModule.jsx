import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})

// ── playSound ────────────────────────────────────────────────────────────
// Browsers cap the live AudioContexts a document may hold, WebKit at four to
// six, and one Learn pass fires this dozens of times, so building a new
// context per call throws past the cap, the bare catch swallows it, and every
// sound in the module goes silent for the rest of the session with nothing in
// the console. One context, created on first use and reused, avoids that. It
// is resumed on each call, because a context created before the first user
// gesture starts suspended and would otherwise stay mute.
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



// Anti-repeat picker for Coach Pi's inline reaction lines. It remembers the
// last variant shown at a given call site, through a useRef local to that MCQ
// instance, so the same sentence never lands twice in a row there.
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Every line is one short sentence: no throat-clearing, and no restating of
// what is already on the screen.
const CORRECT_LINES = [
  "Nailed it.",
  "That is it. Slope, not height.",
  "Exactly right.",
  "Right, and the rule did that, not the picture.",
  "You've got it.",
  "That's the one.",
  "Yes: you tracked the rate, not the shape.",
  "Correct. That one reads straight off the shape of the expression.",
  "You're thinking in slopes now.",
  "Exactly. The derivative gave that up to you.",
]

const MCQ_WRONG_LINES = [
  "Not quite, and not far off either.",
  "Not that one. One more look.",
  "Reasonable guess, wrong answer.",
  "Close, but no.",
  "Not this time, no penalty.",
  "Re-check which quantity is actually changing.",
  "Check the rule before the arithmetic.",
  "Slow down on the setup.",
]

// ── CHALLENGE FLAVOURS ──────────────────────────────────────────────────
// An identical banner on every question, followed by a line rolled from a
// pool of generic teases, is a dead spot: it is not about the question, it is
// not about the slope work just done, and by the third one it stops being
// read.
//
// So a challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, which keeps consecutive questions
// from looking identical. `bridge` then gives Pi a line written for THAT
// question, carrying over from what the slide has just taught, which is the
// hand-over a pool can only stand in for. There is no pool: a challenge
// either has something worth saying or Pi says nothing at all.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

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
            letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#1a1714":"#fff",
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

// Pi hands over from the lesson to the test, ABOVE the question, because it
// is about what has just been read rather than about a question not yet
// reached.
function CoachBridge({ dark, bridge, answered }) {
  if (answered || !bridge) return null
  return (
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
    </div>
  )
}


// Instructions are a two or three word imperative on a pill rather than
// prose, with a looping motion cue so the affordance is visual. The same
// component is used everywhere in this module, so the treatment stays
// consistent slide to slide.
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

// The eyebrow above each slide heading carries a short colored tick, sits a
// touch larger and more widely tracked than plain small mono type, and reads
// as a real section marker. Shared across every slide in this module so the
// treatment cannot drift apart.
function SlideEyebrow({ children, dark, color, center }) {
  const pal = P(dark)
  const col = color || pal.sand
  return (
    <div style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
      gap:"0.55rem",marginBottom:"0.6rem"}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
        letterSpacing:"0.17em",textTransform:"uppercase",color:col}}>
        {children}
      </div>
    </div>
  )
}

// Per-slide narration that never blocks the content below it. Pi has one
// short line about the slide's topic but does not speak on mount: it waits
// for the reader's first interaction, pointerdown or scroll, speaks once,
// then gets out of the way.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Two correct decisions meet badly here. Every slide that has been visited
  // STAYS MOUNTED, hidden with display:none, so Previous keeps its answers.
  // This intro arms a listener on `window`, which does not care which slide
  // is on screen, so a click on Next is itself a pointerdown: the slide being
  // left opens ITS intro while hidden, and its Coach speaks with priority,
  // which by design interrupts whatever else is talking. Two guides then
  // advance their beats against each other, each killing the other's line,
  // and the box on screen appears, dies mid sentence, and comes back. With
  // eight or nine slides per module that compounds.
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
      // Not the visible slide: stay armed and let the visible one take it.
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

function Next({dark,onClick}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.sage,border:"none",borderRadius:12,color:"#fff",fontSize:"1.15rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>Got it →</motion.button>}

// ── THE CALL ──────────────────────────────────────────────────────────────
// A playground that answers its own headline teaches only that the control
// works. This is the gate that goes in front of a reveal: the setting is
// dealt rather than chosen, the learner answers a question the picture has
// not settled yet, commits, and only then does the picture move, so the
// reveal is the verdict on what they said. Shared by the two playground
// slides so the gates cannot drift apart.
function CallIt({dark,accent,rows,committed,onCommit,eyebrow="Your call",cta="Commit to it"}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[pick,setPick]=useState(()=>rows.map(()=>null))
  const ready=pick.every(p=>p!==null)
  return <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
    transition={{type:"spring",stiffness:260,damping:24}}
    style={{borderRadius:18,padding:"1.05rem 1.15rem 1.15rem",marginBottom:"0.9rem",
      border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
    <SlideEyebrow dark={dark} color={col}>{eyebrow}</SlideEyebrow>
    {rows.map((r,ri)=>(
      <div key={ri} style={{marginBottom:ri===rows.length-1?"0.1rem":"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>{r.ask}</div>
        <div style={{display:"grid",gap:"0.45rem"}}>
          {r.options.map((o,oi)=>{
            const sel=pick[ri]===oi, right=oi===r.correct
            let brd=sel?col:pal.bdr
            let bg=sel?(dark?`${col}20`:`${col}0d`):"transparent"
            let txt=pal.ink, mark=sel?"●":"○"
            if(committed&&right){brd=pal.sage;txt=pal.sageT;mark=sel?"✓":"→"
              bg=sel?(dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)"):(dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.05)")}
            if(committed&&sel&&!right){brd="#A32D2D";bg=dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.08)";txt="#A32D2D";mark="✗"}
            return <motion.button key={oi} whileTap={committed?{}:{scale:0.98}}
              onClick={()=>{if(committed)return;setPick(p=>p.map((v,i)=>i===ri?oi:v))}}
              style={{display:"flex",alignItems:"center",gap:"0.7rem",textAlign:"left",width:"100%",
                padding:"0.7rem 0.85rem",borderRadius:13,border:`2px solid ${brd}`,background:bg,
                color:txt,cursor:committed?"default":"pointer",fontFamily:"inherit",
                fontSize:"1.12rem",fontWeight:(sel||(committed&&right))?700:500,lineHeight:1.45}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",flexShrink:0,width:22,
                textAlign:"center",color:committed?txt:sel?col:pal.ink2}}>{mark}</span>
              <span style={{minWidth:0}}>{o}</span>
            </motion.button>
          })}
        </div>
      </div>
    ))}
    {!committed&&<motion.button whileTap={ready?{scale:0.97}:{}}
      onClick={()=>{if(!ready)return;onCommit(pick.map((p,i)=>p===rows[i].correct))}}
      style={{width:"100%",marginTop:"0.9rem",padding:"0.85rem",borderRadius:13,border:"none",
        fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,letterSpacing:"0.07em",
        textTransform:"uppercase",cursor:ready?"pointer":"default",
        background:ready?col:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",
        color:ready?"#fff":pal.ink2,boxShadow:ready?`0 6px 20px ${col}55`:"none"}}>
      {ready?cta:rows.length>1?"Answer both, then commit":"Pick one, then commit"}
    </motion.button>}
  </motion.div>
}

// ── OPTION HUES ─────────────────────────────────────────────────────────
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it has been picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ──────────────────────────────────────────────────────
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
    // the number says nothing the order of the lines is not already saying.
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
      {caption&&<div style={{padding:"0.8rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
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
          letterSpacing:"0.12em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{label}</div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
      </div>
    </motion.div>
  )
}

// The closed hint button carries a slow looping pulse ring plus a periodic
// bulb wiggle, so it reads as something to try rather than as inert chrome,
// and the reveal gets a gradient header, a spring-in bulb pop and a soft
// colored shadow, so asking for help reads as a small reward rather than a
// plain expand.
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
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",color:col,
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
                style={{fontSize:"1.12rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* The hint payload gets the same attention as the button that
                opens it. A string hint arrives one sentence at a time with a
                stagger instead of as a block, the body is set at 1.23rem, and
                anything an author marked with <strong> picks up the coloured
                underline from the `.hint-body strong` rule below, so a rule
                quoted inside a hint reads as a rule. No call site
                changes. */}
            {/* Pi hands the hint over, and each sentence gets its own dot on
                the rail, so a two-sentence hint reads as two moves rather
                than one grey lump. The avatar is SILENT here on purpose: the
                text beside it is the delivery, and a second voice reading it
                over the challenge coach would be two Pis at once. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* The sequence is a thread rather than a numbered disc: a
                  hairline rail with a dot on each beat, and a soft ring on
                  the last dot so the payoff line reads as the landing point.
                  Two or three sentences read top to bottom are already in
                  order, so a digit carries no information, and a small one
                  inside a filled disc pulls the eye off the sentence without
                  being legible itself. Each marker sits in a cell exactly one
                  line-height tall and centres inside it, so it lands on the
                  first line at any type size instead of being nudged there by
                  a hand-tuned margin. */}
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

// Every question opens with a real CHALLENGE banner, an icon, a word and a
// gradient underline, with the per-call label on a filled pill beside it, Pi
// opening with a varied one-liner before the first pick, a large prompt and
// options, and each option letter as a filled circular badge that turns into
// a solid ✓ or ✗ once answered. On the explanation side a labeled reasoning
// header separates Pi's reaction from the why, and the scoped `.mcq-explain`
// rule below restyles every <strong> already written into these explanations,
// so computed values pop out of the prose with no string rewritten.
const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`
// ── The slide verdict ────────────────────────────────────────────────────────
// A slide used to end the same way whether it was walked straight through or
// fought for twenty minutes. Every question on a slide reports how it went,
// first try or not, hint opened or not, and Pi reads that back at the foot of
// the slide.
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour="work",bridge,accent,coachTip,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  const[reaction,setReaction]=useState("")
  // These anti-repeat refs are shared when a slide mounts several questions.
  // Refs created fresh inside every MCQ instance only ever stop ONE question
  // repeating itself, so two sibling questions on the same slide could still
  // land on the exact same reaction line back to back. A single-question
  // slide passes nothing and keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // Two taps landing in the same frame both read `ok` from the same render
  // closure, so a state-based guard lets BOTH through and onAnswer fires
  // twice. A ref latches synchronously on the pick, so the second tap has
  // something already-true to read.
  const lockRef=useRef(false)
  // The challenge is a self-contained arena rather than more page: its own
  // bordered, tinted panel with a soft glow in the slide's colour, the
  // question in a card of its own rendered by AskBlock, and the options as a
  // responsive grid where each letter carries its own hue and they deal
  // themselves in one at a time. A heading, a line of prose and a vertical
  // stack of full-width buttons on the lesson's own background read as more
  // lesson. See _EXPLANATION_STANDARD.md.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, then the banner that says what kind of
        moment this is. The banner is driven by `flavour` rather than by a
        fixed icon and the fixed word "Challenge". */}
    <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
    <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of it sits in a block of its
        own INSIDE that card: it is about the question, so it belongs to the
        question. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is
          destructured above and this is the only place it is rendered. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="deriv-mcq"/>
    </div>
    <div style={{position:"relative"}}>
      {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    </div>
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
          onClick={()=>{if(ok||lockRef.current)return;const right=i===newCorrect;if(right)lockRef.current=true;setSel(i);setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(MCQ_WRONG_LINES,wrongMsgRef));if(right){playSound("discover");onAnswer(true)}else{playSound("wrong");onAnswer(false)}}}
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
      transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* The one sentence worth keeping leads, at heading size, on right and
          wrong alike, because the reader who just got it wrong is the one who
          most needs the point stated outright before the working explains
          where it comes from. Last, under the working, in a small strip and
          only on a correct answer, it reaches nobody. The body is at 1.3rem,
          and the <strong> values carry a coloured rule under the monospace
          rather than a grey pill, so a value stays inside the sentence that
          gives it meaning. */}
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
      <div className="mcq-explain">
        <style>{MCQ_EXPLAIN_CSS}</style>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
          <span style={{fontSize:"1.05rem"}}>📐</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{explanation}</div>
      </div>
    </motion.div>}
  </div>
}




// ── S1: What is a derivative ──────────────────────────────────────────────────
function Deriv_S1({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // The three real-world anchors sit as trail markers on a mountain-ridge
  // hero, steep pitch, plateau and summit, each tied to one point on the
  // climb rather than sitting in a plain card row.
  //
  // The captions are an ordinary responsive grid, so they reflow at phone
  // width. Absolutely positioning them at fixed percentages and a fixed 136px
  // width makes them overlap below about 420px of slide and forces the
  // wrapper to reserve a hand-tuned 11rem of empty space. The steep marker
  // sits on the climb itself and not at (55,38), which is the APEX of the
  // first climb, where the ridge's slope is zero: on a slide whose whole
  // subject is the slope at one point, the steep marker must not be planted
  // on a flat spot. Each marker also carries a short stick at the ridge's
  // actual local slope, so steep, nearly flat and flat are read off the
  // drawing instead of asserted in the caption underneath it.
  const WAYPOINTS=[
    {x:32,y:73,m:-1.51,icon:"🧗",label:"Steep pitch",
     note:<>Mid-climb, gaining height fast. Like a speedometer reading rather than the trip average: the rate at <b style={{color:pal.warmT}}>this one footstep</b>.</>},
    {x:165,y:50,m:-0.1,icon:"🚶",label:"The plateau",
     note:<>Barely climbing. The rate of rise has flattened <b style={{color:pal.sandT}}>almost to zero</b>.</>},
    {x:255,y:14,m:0,icon:"🚩",label:"The summit",
     note:<>Neither climbing nor descending. The slope here is <b style={{color:pal.sageT}}>exactly zero</b>.</>},
  ]
  const WP_COLS=[pal.warm,pal.sand,pal.sage]
  const WP_COLS_T=[pal.warmT,pal.sandT,pal.sageT]
  const RIDGE="M6,112 L55,38 L100,55 L165,50 L200,45 L255,14 L300,60 L334,102"
  const RIDGE_FILL=`${RIDGE} L334,130 L6,130 Z`

  const phases=[
    // The two points this wide secant joins are x = 1 and x = 2.4 on x²,
    // nowhere near either end of the picture, so the note describes a long
    // stretch rather than the whole trail.
    {h:1.4, label:"h = 1.4", note:"A wide secant: the average grade across a long stretch, not a rate at one point."},
    {h:0.7, label:"h = 0.7", note:"Tighter, but still an average over a stretch."},
    {h:0.2, label:"h = 0.2", note:"Almost touching. The secant is nearly the exact grade under your boots."},
    {h:0.001,label:"h → 0",  note:null}, // tangent revealed
  ]
  const ph = phases[Math.min(phase, 3)]
  const h  = ph.h
  const x0=1, y0=1  // f(1)=1
  const x1=x0+h,   y1=x1*x1
  const slope=(y1-y0)/h  // exact: (x1²-x0²)/h = x1+x0

  // SVG coordinate system: x∈[-0.2,2.8], y∈[-0.15,4.5]
  const W=320, H=240
  const xLO=-0.2, xHI=2.8, yLO=-0.15, yHI=4.5
  const sx = v => 36+(v-xLO)/(xHI-xLO)*(W-46)
  const sy = v => H-26-(v-yLO)/(yHI-yLO)*(H-36)

  // Curve: f(x)=x²
  const curvePath = (()=>{
    const pts=[]
    for(let i=0;i<120;i++){
      const xv=xLO+i/119*(xHI-xLO), yv=xv*xv
      if(yv>yHI+0.1) continue
      pts.push(`${pts.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)
    }
    return pts.join(" ")
  })()

  // Secant line: extended across SVG
  const secSlope  = slope
  const extX0=xLO+0.1, extY0=y0+secSlope*(extX0-x0)
  const extX1=Math.min(xHI-0.1, x0+(yHI-y0)/secSlope)
  const extY1=Math.min(yHI,y0+secSlope*(extX1-x0))

  // Tangent line at x=1: slope=2x|x=1=2
  const tanSlope=2
  const tanX0=xLO+0.3, tanX1=Math.min(xHI-0.1, x0+(yHI-y0)/tanSlope)
  const tanY0=y0+tanSlope*(tanX0-x0), tanY1=y0+tanSlope*(tanX1-x0)

  const isTangent = phase>=3

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A trail's steepness changes at every step, and that changing steepness is the derivative." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Derivative</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.8rem",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        The slope at a single point.
      </div>
    </motion.div>

    {/* ── The mountain: three real-world anchors, pinned to one ridge ────────── */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.55rem",
        background:dark?"linear-gradient(180deg,#1a2436 0%,#0f1420 100%)":"linear-gradient(180deg,#cfe4ef 0%,#eef6f2 100%)"}}>
        <svg viewBox={`0 0 340 130`} width="100%" style={{display:"block"}}>
          <path d={RIDGE_FILL} fill={dark?"#2a3448":"#a8c8b0"} opacity={0.9}/>
          <motion.path d={RIDGE} fill="none" stroke={pal.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
            initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1.1,ease:"easeInOut"}}/>
          {WAYPOINTS.map((w,i)=>(
            <motion.g key={i} initial={{opacity:0,y:-7}} animate={{opacity:1,y:0}}
              transition={{delay:0.9+i*0.18,type:"spring",stiffness:300,damping:18}}>
              <line x1={w.x-17} y1={w.y-w.m*17} x2={w.x+17} y2={w.y+w.m*17}
                stroke={WP_COLS[i]} strokeWidth={3.4} strokeLinecap="round"/>
              <circle cx={w.x} cy={w.y} r={5.5} fill={WP_COLS[i]}
                stroke={dark?"#0f1420":"#eef6f2"} strokeWidth={2}/>
            </motion.g>
          ))}
        </svg>
      </div>
      {/* The three anchors as a grid, so nothing is absolutely positioned and
          nothing collides at phone width. Each card wears the colour of its
          own stick on the ridge above it. */}
      <div style={{display:"grid",gap:"0.5rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(168px,1fr))"}}>
        {WAYPOINTS.map((w,i)=>(
          <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:1.05+i*0.18}}
            style={{borderRadius:13,padding:"0.7rem 0.85rem 0.8rem",
              border:`2px solid ${WP_COLS[i]}`,
              background:dark?`${WP_COLS[i]}18`:`${WP_COLS[i]}0c`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.3rem"}}>
              <span style={{fontSize:"1.25rem"}}>{w.icon}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                color:WP_COLS_T[i],letterSpacing:"0.08em",textTransform:"uppercase"}}>{w.label}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink,
              lineHeight:1.55}}>{w.note}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* A lead line plus one card per beat: the question, the answer, its
        consequence and the method. One paragraph carrying four beats buries
        three of them. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.5}}
      style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
      Newton asked it of every curve, not just a mountain: what is the slope
      at one exact point, <em>right now</em>?
    </motion.div>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
      {[
        {icon:"🔍",col:pal.warm,head:"The method",
         body:<>Zoom in on a curve until it looks like a <strong style={{color:pal.warmT}}>straight line</strong>. That line's slope is the derivative.</>},
        {icon:"🌍",col:pal.sage,head:"The consequence",
         body:<>Answering it handed him the derivative, and the derivative holds up the whole of modern physics.</>},
      ].map(({icon,col,head,body})=>(
        <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
          border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.35rem"}}>
            <span style={{fontSize:"1.2rem"}}>{icon}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
              letterSpacing:"0.09em",textTransform:"uppercase",color:col}}>{head}</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>{body}</div>
        </div>
      ))}
    </div>

    {/* The visual, full width */}
    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.5}}
      style={{borderRadius:18,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark
          ?"0 8px 40px rgba(0,0,0,0.6), 0 2px 8px rgba(0,0,0,0.4)"
          :"0 8px 36px rgba(0,0,0,0.14), 0 2px 8px rgba(0,0,0,0.06)"}}>

      {/* Header */}
      <div style={{
        background:isTangent
          ?dark?"linear-gradient(135deg,#1a4038,#2d6a58)":"linear-gradient(135deg,#246050,#38806a)"
          :dark?"linear-gradient(135deg,#2a1a08,#4a2e10)":"linear-gradient(135deg,#7a3010,#b05020)",
        padding:"0.85rem 1.3rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",
        transition:"background 0.6s"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
            color:"rgba(255,255,255,0.7)",marginBottom:"0.15rem"}}>
            f(x) = x², the trail's elevation profile
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:"#fff",fontWeight:700}}>
            {isTangent?"Tangent line, and that is the derivative":"Secant line, so still an average"}
          </div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
            color:"rgba(255,255,255,0.6)",marginBottom:"0.1rem"}}>grade</div>
          <motion.div key={phase} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
              color:"#fff",fontWeight:800,lineHeight:1}}>
            {isTangent?"2.000":slope.toFixed(3)}
          </motion.div>
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#111008":"#fdf9f4"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Grid */}
          {[0,1,2,3,4].map(y=>(
            <line key={`gy${y}`} x1={36} y1={sy(y)} x2={W-10} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}
          {[0,1,2].map(x=>(
            <line key={`gx${x}`} x1={sx(x)} y1={18} x2={sx(x)} y2={H-26}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}

          {/* Axes */}
          <line x1={36} y1={sy(0)} x2={W-10} y2={sy(0)}
            stroke={dark?"#4a3a28":"#c8b8a0"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={18} x2={sx(0)} y2={H-26}
            stroke={dark?"#4a3a28":"#c8b8a0"} strokeWidth={1.5}/>

          {/* Axis labels */}
          {[0,1,2].map(x=>(
            <text key={x} x={sx(x)} y={H-9} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#8a7a68"} textAnchor="middle">{x}</text>
          ))}
          {[1,2,3,4].map(y=>(
            <text key={y} x={30} y={sy(y)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#8a7a68"} textAnchor="end">{y}</text>
          ))}

          {/* Shaded region between secant and curve: a hint of the error */}
          {!isTangent&&(()=>{
            const pts=Array.from({length:40},(_,i)=>{
              const xv=x0+i/39*h
              return`${sx(xv).toFixed(1)},${sy(xv*xv).toFixed(1)}`
            })
            const secPts=Array.from({length:40},(_,i)=>{
              const xv=x0+i/39*h
              const yv=y0+slope*(xv-x0)
              return`${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`
            }).reverse()
            return <polygon
              points={[...pts,...secPts].join(" ")}
              fill={pal.warm} opacity={0.08}/>
          })()}

          {/* Curve f(x)=x², thick and warm */}
          <path d={curvePath} fill="none"
            stroke={pal.warm} strokeWidth={3.2} strokeLinecap="round"/>

          {/* Tangent line, sage, appears at phase 3 */}
          {isTangent&&(
            <motion.line
              x1={sx(tanX0)} y1={sy(tanY0)} x2={sx(tanX1)} y2={sy(Math.min(tanY1,yHI))}
              stroke={pal.sage} strokeWidth={2.5}
              initial={{opacity:0}} animate={{opacity:1}}
              transition={{duration:0.5}}/>
          )}

          {/* Secant line, dashed red, disappears at phase 3 */}
          {!isTangent&&(
            <motion.line
 initial={{x1:sx(extX0),y1:sy(Math.min(extY0,yHI)),x2:sx(extX1),y2:sy(Math.min(extY1,yHI))}}              x1={sx(extX0)} y1={sy(Math.min(extY0,yHI))}
              x2={sx(extX1)} y2={sy(Math.min(extY1,yHI))}
              stroke="#c83030" strokeWidth={2} strokeDasharray="7,4"
              animate={{
                x1:sx(extX0), y1:sy(Math.min(extY0,yHI)),
                x2:sx(extX1), y2:sy(Math.min(extY1,yHI))
              }}
              transition={{type:"spring",stiffness:60,damping:16}}/>
          )}

          {/* Curve label */}
          {/* The label sits just inside the point where the curve leaves the
              top of the plot, near x = 2.12. Anchored at (2.5, 6.25), a point
              on x² well above this plot's yHI of 4.5, sy() puts it at roughly
              y = -79 and it never renders inside the viewBox at all. */}
          <text x={sx(1.95)} y={sy(4.1)} fontSize={14} fontFamily="Fraunces,serif"
            fill={pal.warm} fontWeight={700} textAnchor="end">x²</text>

          {/* The slope triangle is drawn rather than asserted: the run along
              the axis direction and the rise up to the second point, so the
              number in the header is visibly rise/run and the strip below
              reads the same two legs back. */}
          {!isTangent&&(
            <g>
              <polygon points={`${sx(x0)},${sy(y0)} ${sx(x1)},${sy(y0)} ${sx(x1)},${sy(y1)}`}
                fill="#c83030" opacity={0.1}/>
              <line x1={sx(x0)} y1={sy(y0)} x2={sx(x1)} y2={sy(y0)}
                stroke="#c83030" strokeWidth={1.6} opacity={0.75}/>
              <line x1={sx(x1)} y1={sy(y0)} x2={sx(x1)} y2={sy(y1)}
                stroke="#c83030" strokeWidth={1.6} opacity={0.75}/>
              <text x={sx(x1)+6} y={(sy(y0)+sy(y1))/2+4} fontSize={13} fontFamily="DM Mono"
                fill="#c83030" fontWeight={700}>rise</text>
              <text x={(sx(x0)+sx(x1))/2} y={sy(y0)+15} fontSize={13} fontFamily="DM Mono"
                fill="#c83030" fontWeight={700} textAnchor="middle">run</text>
            </g>
          )}

          {/* Fixed point x=1 */}
          <circle cx={sx(x0)} cy={sy(y0)} r={7}
            fill={isTangent?pal.sage:pal.warm} stroke={dark?"#111008":"#fdf9f4"} strokeWidth={2.5}/>
          <text x={sx(x0)-12} y={sy(y0)+16} fontSize={13} fontFamily="DM Mono"
            fill={isTangent?pal.sage:pal.warm} fontWeight={700} textAnchor="end">(1, 1)</text>

          {/* Moving point x=1+h */}
          {!isTangent&&(
            <motion.circle
 initial={{cx:sx(x1),cy:sy(y1)}}              cx={sx(x1)} cy={sy(y1)} r={6}
              fill="#c83030" stroke={dark?"#111008":"#fdf9f4"} strokeWidth={2}
              animate={{cx:sx(x1),cy:sy(y1)}}
              transition={{type:"spring",stiffness:60,damping:16}}/>
          )}

          {/* h bracket */}
          {!isTangent&&(
            <g>
              <line x1={sx(x0)} y1={sy(-0.08)} x2={sx(x1)} y2={sy(-0.08)}
                stroke="#c83030" strokeWidth={1.5} opacity={0.7}/>
              <line x1={sx(x0)} y1={sy(-0.04)} x2={sx(x0)} y2={sy(-0.12)}
                stroke="#c83030" strokeWidth={1.5} opacity={0.7}/>
              <line x1={sx(x1)} y1={sy(-0.04)} x2={sx(x1)} y2={sy(-0.12)}
                stroke="#c83030" strokeWidth={1.5} opacity={0.7}/>
              <motion.text
                x={(sx(x0)+sx(x1))/2} y={sy(-0.13)+2}
                fontSize={13} fontFamily="DM Mono" fill="#c83030"
                fontWeight={700} textAnchor="middle"
                animate={{x:(sx(x0)+sx(x1))/2}}
                transition={{type:"spring",stiffness:60,damping:16}}>
                h={h.toFixed(3)}
              </motion.text>
            </g>
          )}

          {/* Tangent label */}
          {isTangent&&(
            <motion.text x={sx(tanX1)-8} y={sy(tanY1)-12}
              fontSize={15} fontFamily="Fraunces,serif"
              fill={pal.sage} fontWeight={700} textAnchor="end"
              initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.3}}>
              slope = 2
            </motion.text>
          )}
        </svg>
      </div>

      {/* The payoff, live and pinned under the picture instead of announced
          in a sentence: the slope shown in the header is literally these two
          measured legs divided, and as h shrinks the quotient walks onto 2 in
          front of the reader. */}
      <div style={{background:dark?"rgba(0,0,0,0.3)":"rgba(255,255,255,0.75)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}`,
        padding:"0.7rem 1.3rem",display:"flex",alignItems:"center",
        justifyContent:"center",gap:"0.6rem",flexWrap:"wrap"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"#c83030",fontWeight:700}}>
          rise {isTangent?"→ 0":(y1-y0).toFixed(3)}
        </span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:pal.ink2}}>/</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:"#c83030",fontWeight:700}}>
          run {isTangent?"→ 0":h.toFixed(3)}
        </span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:pal.ink2}}>=</span>
        <motion.span key={phase} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          /* This quotient is rise over run, and both legs beside it are drawn
             in the secant's red, so the value they make is red too rather
             than the warm of the curve. It turns sage with the tangent. */
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:isTangent?pal.sageT:"#c83030"}}>
          {isTangent?"2.000":slope.toFixed(3)}
        </motion.span>
      </div>

      {/* Bottom panel */}
      <div style={{
        background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}`,
        padding:"0.9rem 1.3rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",
        gap:"1rem",flexWrap:"wrap"}}>
        <motion.div key={phase} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.75,flex:1}}>
          {isTangent
            ? <><strong style={{color:pal.sageT}}>The secant became the tangent.</strong>{" "}
                As h→0, the slope locked onto exactly 2. That's f′(1), the derivative at x=1.
                For f(x)=x², f′(x)=2x everywhere. At x=1: f′(1)=2.</>
            : ph.note}
        </motion.div>
        {!isTangent&&(
          <motion.button
            whileHover={{scale:1.04,boxShadow:`0 4px 20px ${pal.warm}66`}}
            whileTap={{scale:0.96}}
            animate={{boxShadow:[`0 0 0 0 ${pal.warm}00`,`0 0 0 9px ${pal.warm}22`,`0 0 0 0 ${pal.warm}00`]}}
            transition={{boxShadow:{duration:2.1,repeat:Infinity,ease:"easeInOut"}}}
            onClick={()=>setPhase(p=>Math.min(p+1,3))}
            style={{background:pal.warm,border:"none",borderRadius:11,
              padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1rem",
              fontWeight:700,cursor:"pointer",flexShrink:0,
              boxShadow:`0 4px 16px ${pal.warm}44`}}>
            {/* The label names h, the quantity the press moves, and the final
                press names the limit it is walking into. "Take a step closer"
                names a feeling and says nothing about what changes. */}
            {phase===2?"Let h → 0 →":"Shrink h →"}
          </motion.button>
        )}
      </div>
    </motion.div>

    {/* Definition */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      <div style={{background:pal.sage,padding:"0.75rem 1.2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
          color:"#fff",fontWeight:700}}>The formal definition</div>
      </div>
      <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        padding:"1rem 1.2rem",border:`1.5px solid ${pal.sage}`,borderTop:"none",
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
        {/* The object this slide is about, at hero size. */}
        <div style={{fontSize:"2.2rem",fontWeight:800,color:pal.sageT,
          lineHeight:1.3,letterSpacing:"-0.02em",marginBottom:"0.4rem"}}>
          f′(x) = lim<sub style={{fontSize:"1rem"}}>h→0</sub> <span style={{color:"#c83030"}}>f(x+h) − f(x)</span> / <span style={{color:"#c83030"}}>h</span>
        </div>
        {/* The caption says what the definition BUYS and why the limit has to
            be there at all: at h = 0 the quotient is 0/0 and meaningless, so
            the limit is not pedantry, it is the only way to ask the question.
            A restatement of its own symbols says neither. */}
        <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.55rem"}}>
          Rise over run, with the run <b style={{color:"#c83030"}}>shrunk to nothing</b>.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginBottom:"0.55rem"}}>
          The limit is not decoration. Set h to 0 outright and the fraction reads{" "}
          <b style={{color:"#c83030"}}>0/0</b>, which says nothing at all: one point cannot have a
          slope, only a pair of points can. So you <b style={{color:pal.sageT}}>never arrive, you
          only approach</b>, and the number you are heading toward is the derivative. That dodge is
          the entire invention.
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          <b style={{color:pal.sageT}}>What it buys you:</b> a second function. Do this at every x
          at once and you get f′, which hands you the steepness anywhere without ever drawing
          another triangle. For f(x) = x² that function turns out to be{" "}
          <b style={{color:pal.sageT}}>f′(x) = 2x</b>, which is why the tangent above locked onto
          exactly 2 at x = 1.
        </div>
      </div>
    </motion.div>

    {/* The rule this question needs, f'(x) = 2x for f(x) = x², is
        established twice on screen above, in the tangent payoff panel and in
        the definition card, so the chain closes. */}
    {/* `trap`: the slide has just printed f(3)'s neighbour 9 all over the
        screen as a height, and 9 is one of the four options. */}
    <MCQ dark={dark} topic="Reading f′ at a point" flavour="trap"
      bridge="The secant gave up its tangent and handed you f′(1) = 2, and the definition turned that one measurement into a rule. A rule is only worth having where you never took a measurement."
      accent={pal.sage}
      coachTip="f and f′ are two different machines fed the same 3: one returns a height on the curve, the other how steeply it is climbing there."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["f(x) = x²","f′(x) = 2x","f′(1) = 2 ✓ (just measured)"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.32rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          So what is <b style={{color:pal.sageT}}>f′(3)</b>?
        </div>
      </>}
      options={["6","9","3","2"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>f′(x) = 2x is a rule, not a single number, so feed it the x you want: f′(3) = <strong>6</strong>.</>,
          <>The curve is three times further out than where you measured, and it is exactly three times as steep.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="The distractor to know">
          <strong>9</strong> is f(3): that is the height, not the steepness. Confusing those two is the single
          most common slip in this whole subject.
        </ExNote>
      </>}
      takeaway={<>f and f′ answer different questions about the same x. f(3) tells you where the curve is, f′(3) tells you how fast it is climbing there, and they are almost never the same number.</>}
      hint="Two of the four options can be reached by putting x = 3 into one of the two rules on the chips above. Work out which of those rules the prime symbol in the question is actually pointing at."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        {/* This strip points forward rather than repeating the definition
            card two blocks up, and the sentence it lands on is the one the
            next slide needs in order not to start from nowhere. */}
        Every derivative here comes out of that one limit. Nobody works it through twice, though: shrink h by hand once and a pattern falls out of it, and that pattern is the next slide.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="f′(x) = lim(h→0) [f(x+h)−f(x)]/h"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}



function Deriv_S2({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[n,setN]=useState(2)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  // The probe draws the tangent to f at one draggable x, so the steepness of
  // the solid curve is measured rather than claimed in a caption.
  //
  // f' is hidden until the call is in. Drawing the dashed curve, its label,
  // the f' chip in the header and a readout box headed "height of f' here"
  // before anything has been moved answers the question the control exists to
  // settle, and dragging then confirms a fact instead of producing one. The
  // plot arrives as one solid curve with a tangent probe, n is dealt at 2
  // rather than chosen, and a reading is kept each time the probe is parked
  // and released. Three readings unlock the call, what shape those numbers
  // trace and whether that shape ever catches f again, and only the commit
  // draws f', through the three rings the reader left behind.
  const[xp,setXp]=useState(1.2)
  const[probed,setProbed]=useState(false)
  const[reads,setReads]=useState([])
  const[called,setCalled]=useState(false)
  const[hits,setHits]=useState([])
  const svgRef=useRef(null)
  const dragRef=useRef(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])
  useEffect(()=>{if(reads.length===3)playSound("discover")},[reads.length])

  // ── graph ─────────────────────────────────────────────────────────────────
  const W=300, H=200
  const sx = v => 24+(v+0.3)/2.8*(W-34)
  const sy = v => H-18-(v/7)*(H-28)
  const toMathX = px => Math.max(0.15,Math.min(2.3,(px-24)/(W-34)*2.8-0.3))

  function readX(clientX){
    const el=svgRef.current; if(!el) return null
    const rect=el.getBoundingClientRect()
    return Math.round(toMathX((clientX-rect.left)*(W/rect.width))*100)/100
  }
  function probeFrom(clientX){
    const nx=readX(clientX); if(nx===null) return
    setXp(nx); setProbed(true)
  }
  // A reading is kept on release rather than while the finger moves: parking
  // the probe somewhere and letting go is a deliberate measurement, where
  // recording every pointermove would fill all three slots in one flick and
  // the reader would never have chosen where to look. Two stops closer than
  // 0.4 apart count as the same place, so the three readings really do span
  // the curve.
  function takeReading(nx){
    setReads(prev=>(prev.length>=3||prev.some(r=>Math.abs(r.x-nx)<0.4))?prev:[...prev,{x:nx,s:n*Math.pow(nx,n-1)}])
  }
  function pDown(e){ e.currentTarget.setPointerCapture(e.pointerId); dragRef.current=true; probeFrom(e.clientX) }
  function pMove(e){ if(dragRef.current) probeFrom(e.clientX) }
  function pUp(e){ if(!dragRef.current) return; dragRef.current=false; if(called) return; const nx=readX(e.clientX); if(nx!==null) takeReading(nx) }

  const fAt  = Math.pow(xp,n)
  const dfAt = n*Math.pow(xp,n-1)
  // Tangent to f at xp, clipped to a short segment either side.
  const tdx=0.45
  const tanA={x:xp-tdx,y:fAt-dfAt*tdx}, tanB={x:xp+tdx,y:fAt+dfAt*tdx}

  const fPts = (()=>{const p=[];for(let i=0;i<100;i++){const xv=-0.2+i/99*2.6,yv=Math.pow(Math.max(0,xv),n);if(yv>6.5||yv<-0.2)continue;p.push(`${p.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)}return p.join(" ")})()

  const dfPts = (()=>{const p=[];for(let i=0;i<100;i++){const xv=-0.2+i/99*2.6,yv=n>0?n*Math.pow(Math.max(0,xv),n-1):0;if(yv>6.5||yv<-0.3)continue;p.push(`${p.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)}return p.join(" ")})()

  // ── patterns ──────────────────────────────────────────────────────────────
  const patterns=[
    {f:"x³",   df:"3x²",          col:pal.warm, note:"A cubic's steepness is a quadratic"},
    {f:"x⁵",   df:"5x⁴",          col:pal.sage, note:"Degree five drops to degree four"},
    // These notes state what the case costs rather than cheering it. The
    // project bans the exclamation mark in prose.
    {f:"1/x",  df:"−1/x²",        col:pal.sand, note:"Rewrite it as x⁻¹ and n = −1 goes through untouched"},
    {f:"√x",   df:"1/(2√x)",      col:"#7050d0", note:"Rewrite it as x^½ and n = ½ goes through untouched"},
    {f:"π",    df:"0",             col:"#c03060", note:"A constant has no steepness, which is the n = 0 case"},
  ]

  // The two calls the probe has to earn. The first is settled by the reader's
  // own three readings, each one exactly double its x, which is visible in
  // those numbers and not in x². The second is not settled by anything on
  // screen yet, and it is the one worth getting wrong: 2x runs ahead of x²
  // for a while and then loses, and almost nobody guesses where the two swap
  // over.
  const callRows=[
    { ask:<>Plot each reading as a height above its own x. What do the three make?</>,
      options:["A straight line through the origin, climbing 2 for every 1 across",
               "A second parabola, the same bowl shape but flatter",
               "A flat line: x² has one steepness and the tangent only slides along it",
               "A curve that sags, because the readings crowd together as x grows"],
      correct:0 },
    { ask:<>Both start at 0 at the origin. Past it, do the two ever read the same number again?</>,
      options:["No, the steepness stays ahead of the height for ever",
               "Yes, at x = 1",
               "Yes, at x = 2",
               "Yes, but past x = 3, off the right of this plot"],
      correct:2 },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One formula covers every exponent, negative and fractional ones included." },
    ]}/>
    {/* ── Notation card, before anything else ──────────────────────────── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Power Rule</SlideEyebrow>

      {/* Notation explainer: the most important thing on this slide */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
        <div style={{
          background:dark
            ?"linear-gradient(135deg,#1a1208,#362010)"
            :"linear-gradient(135deg,#7a3010,#c05020)",
          padding:"1rem 1.3rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:"rgba(255,255,255,0.85)",marginBottom:"0.5rem"}}>
            Before the rule, the notation:
          </div>
          <div style={{display:"flex",gap:"1.5rem",flexWrap:"wrap",alignItems:"flex-start"}}>
            {[
              {sym:"d/dx[…]",  desc:"\"differentiate with respect to x\""},
              {sym:"f′(x)",    desc:"\"f prime of x\", same thing"},
              {sym:"dy/dx",    desc:"\"rate of change of y per unit x\""},
            ].map(({sym,desc})=>(
              <div key={sym}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:"#fff",fontWeight:700,marginBottom:"0.2rem"}}>{sym}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                  color:"rgba(255,255,255,0.8)",lineHeight:1.45}}>{desc}</div>
              </div>
            ))}
          </div>
        </div>
        <div style={{background:dark?"rgba(100,50,10,0.15)":"rgba(255,240,225,0.95)",
          padding:"0.8rem 1.3rem",borderTop:"1px solid rgba(200,100,20,0.2)",
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
          All three mean the same thing, and all three turn up in textbooks.
          From here we use whichever one is clearest at the time.
        </div>
      </div>

      {/* The rule, at hero size, with the live n inside it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.15,marginBottom:"0.35rem",textAlign:"center",
        letterSpacing:"-0.02em"}}>
        d/dx[x<motion.sup key={`a${n}`} initial={{scale:1.4}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.warmT}}>{n}</motion.sup>] ={" "}
        <motion.span key={`b${n}`} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.warmT}}>{n}</motion.span>
        x<sup style={{color:pal.warmT}}>{n-1}</sup>
      </div>
      <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
        color:pal.ink2,marginBottom:"0.7rem",letterSpacing:"0.04em"}}>
        general form: d/dx[xⁿ] = n · xⁿ⁻¹
      </div>
      {/* An exponent is a headcount: x³ is three copies of x multiplied, and
          nudging x nudges each copy in its turn. Three nudges come back, each
          worth the other two copies multiplied together. That is 3x², and it
          names both numbers at once. Stated instead as a two-step procedure,
          bring it down and step it down, the two moves are a pair of
          instructions to remember and a reader who swaps them has nothing to
          catch the swap with. The two chips below name what this card has
          shown rather than carrying the teaching. */}
      <div style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"0.8rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>
          An exponent is a headcount
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
          x³ is three copies of x multiplied together. Nudge x and every copy gets nudged, one at a
          time.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72}}>
          So three separate nudges come back, and each one is worth whatever the other two copies
          multiply to. Three of them, each the size of <b style={{color:pal.warmT}}>x²</b>. There is
          the <b style={{color:pal.warmT}}>3</b> and there is the <b style={{color:pal.warmT}}>x²</b>,
          and neither of them had to be remembered. The number in front counts the copies that could
          move; the exponent that is left counts the copies standing still while one of them does.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginTop:"0.55rem"}}>
          Then n = 1/2 turns up, and n = −3, where there are no copies to count and the formula
          holds anyway. That part took me a good deal longer to accept than the rule did.
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"1rem"}}>
        {[
          {head:"Bring it down",body:"The count of copies comes out in front."},
          {head:"Step it down",body:<>One copy is busy moving, so the exponent left behind drops by one. True for <em>any</em> real n: positive, negative, fractional, zero.</>},
        ].map(({head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.75rem 0.9rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
              letterSpacing:"0.09em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* ── Interactive graph ──────────────────────────────────────────────── */}
    {/* The heading states only what the reader is about to do something
        about. Naming the answer here, that the dashed curve is the steepness
        of the solid one, beside a plot that already carries the dashed curve,
        settles the thing they have to call below. */}
    <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
      fontWeight:600,color:pal.ink,marginBottom:"0.5rem",lineHeight:1.5}}>
      {called
        ?<>The steepness of x², measured three times and then drawn.</>
        :<>x² gets steeper as you go right. Does that steepness have a shape of its own?</>}
    </div>
    <DoPill dark={dark} color={pal.sage} cue="↔">
      {called?"Drag the probe · pick n":"Park the probe, release to keep a reading"}
    </DoPill>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>

      {/* Header: the dealt setting before the call, the n picker after it. A
          reader who can read "f' = 2x¹" off the header holds the first call
          before the plot has said anything, and five exponents to play with
          is one too many while a single measurement is still being learned.
          n is dealt at 2 until the call is in, and the picker is the reward
          for making it. */}
      <div style={{
        background:dark?"#1a1208":"#2a1a06",
        padding:"0.8rem 1.2rem",
        display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",
          color:"rgba(255,255,255,0.85)"}}>
          {called?"Pick n":"The deal"}
        </div>
        {called&&<div style={{display:"flex",gap:"0.4rem",flex:1}}>
          {[1,2,3,4,5].map(v=>(
            <motion.button key={v} whileTap={{scale:0.93}}
              onClick={()=>setN(v)}
              style={{flex:1,padding:"0.5rem 0",borderRadius:9,border:"none",
                cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                fontWeight:800,transition:"all 0.18s",
                background:n===v?pal.warm:"rgba(255,255,255,0.1)",
                color:n===v?"#fff":"rgba(255,255,255,0.65)",
                boxShadow:n===v?`0 3px 12px ${pal.warm}66`:"none"}}>
              {v}
            </motion.button>
          ))}
        </div>}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
          whiteSpace:"nowrap",flex:called?"none":1}}>
          <span style={{color:pal.warmT}}>f = x<sup>{n}</sup></span>
          <span style={{color:"rgba(255,255,255,0.5)"}}> · </span>
          {called
            ?<span style={{color:"#6fc9a8"}}>f′ = {n}x<sup>{n-1}</sup></span>
            :<span style={{color:"rgba(255,255,255,0.45)"}}>f′ = ?</span>}
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",touchAction:"none"}}>
          {[0,1,2,3,4,5,6].map(y=>(
            <line key={y} x1={24} y1={sy(y)} x2={W-10} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}
          {[0,1,2].map(x=>(
            <line key={x} x1={sx(x)} y1={10} x2={sx(x)} y2={H-18}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}
          <line x1={24} y1={sy(0)} x2={W-10} y2={sy(0)}
            stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={10} x2={sx(0)} y2={H-18}
            stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          {[0,1,2].map(x=>(
            <text key={x} x={sx(x)} y={H-4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#8a7a60"} textAnchor="middle">{x}</text>
          ))}
          {[1,2,3,4,5,6].map(y=>(
            <text key={y} x={20} y={sy(y)+4} fontSize={12} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#8a7a60"} textAnchor="end">{y}</text>
          ))}

          {/* f curve */}
          {fPts&&<path d={fPts} fill="none" stroke={pal.warm} strokeWidth={3}
            strokeLinecap="round"/>}

          {/* f' curve, dashed, drawn only once the call is in. */}
          {called&&dfPts&&<motion.path d={dfPts} fill="none" stroke={pal.sage} strokeWidth={2.5}
            strokeLinecap="round" strokeDasharray="8,4"
            initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.6}}/>}

          {/* The three readings kept before the call, as hollow rings. They
              were measured off the tangent, so seeing them land ON the dashed
              curve is the verdict: the reader plotted f' without knowing it.
              Only meaningful for the n they were taken at. */}
          {called&&n===2&&reads.map(r=>(
            <motion.circle key={r.x} cx={sx(r.x)} cy={sy(Math.min(r.s,6.6))} r={7} fill="none"
              stroke={pal.sage} strokeWidth={2.4}
              initial={{scale:0.2,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:300,damping:18,delay:0.25}}/>
          ))}

          {/* ── The probe: the tangent to f and, once f' is on screen, the
              point on it at the SAME x, both sage because they are the same
              number. Before the call the handle sits on f itself, so nothing
              on the plot marks a height not yet claimed. */}
          <line x1={sx(xp)} y1={10} x2={sx(xp)} y2={H-18}
            stroke={pal.sage} strokeWidth={1.2} strokeDasharray="4,4" opacity={0.55}/>
          <line x1={sx(tanA.x)} y1={sy(tanA.y)} x2={sx(tanB.x)} y2={sy(tanB.y)}
            stroke={pal.sage} strokeWidth={2.6} strokeLinecap="round"/>
          {!probed&&(
            <motion.circle initial={{r:13,opacity:0.7}} cx={sx(xp)} cy={sy(Math.min(fAt,6.6))} r={13} fill="none"
              stroke={pal.warm} strokeWidth={2}
              animate={{r:[13,22,13],opacity:[0.7,0,0.7]}}
              transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}/>
          )}
          <circle cx={sx(xp)} cy={sy(Math.min(fAt,6.6))} r={called?5.5:7.5} fill={pal.warm}
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2} style={{cursor:"grab"}}/>
          {called&&<circle cx={sx(xp)} cy={sy(Math.min(dfAt,6.6))} r={8} fill={pal.sage}
            stroke="#fff" strokeWidth={2.2} style={{cursor:"grab"}}/>}
          {/* The live reading the whole probe exists to produce, set above
              label size so it carries the weight the axis under it has. */}
          <text x={sx(xp)} y={H-26} fontSize={17} fontFamily="DM Mono"
            fill={pal.sage} fontWeight={700} textAnchor="middle">x={xp.toFixed(2)}</text>

          {/* Transparent grab layer so the whole plot drags the probe */}
          <rect x={24} y={10} width={W-34} height={H-28} fill="transparent"
            style={{cursor:"ew-resize",touchAction:"none"}}
            onPointerDown={pDown} onPointerMove={pMove} onPointerUp={pUp}/>

          {/* Labels */}
          <text x={W-14} y={20} fontSize={13} fontFamily="Fraunces,serif"
            fill={pal.warm} fontWeight={700} textAnchor="end">
            f = x{n===1?"":n===2?"²":n===3?"³":n===4?"⁴":"⁵"}
          </text>
          {called&&<text x={W-14} y={36} fontSize={13} fontFamily="Fraunces,serif"
            fill={pal.sage} fontWeight={700} textAnchor="end">
            f′ = {n}x{n-1===0?"⁰≡1":n-1===1?"":n-1===2?"²":n-1===3?"³":"⁴"}
          </text>}
        </svg>
      </div>

      {/* One number, two places to see it: the steepness of the solid curve
          and the height of the dashed one. It recomputes while the probe is
          dragged, so the identity is watched rather than announced. Before
          the call there is one box, the steepness the tangent is showing,
          plus the three slots the readings fill. Naming f' and printing its
          height before anything has been claimed gives the whole discovery
          away in a grey label. The second box arrives with f' itself, and the
          two then reading the same figure at every x is the thing the reader
          predicted. */}
      <div style={{padding:"0.7rem 1.1rem",background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.8)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <div style={{display:"grid",gridTemplateColumns:called?"1fr 1fr":"1fr",gap:"0.55rem"}}>
          {(called?[{lab:"steepness of f here"},{lab:"height of f′ here"}]:[{lab:`steepness of f at x = ${xp.toFixed(2)}`}]).map(({lab},i)=>(
            <div key={i} style={{borderRadius:11,padding:"0.5rem 0.6rem",textAlign:"center",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.ink2}}>{lab}</div>
              <motion.div key={`${dfAt}-${i}`} initial={{scale:1.25}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
                  color:pal.sageT,lineHeight:1.2}}>
                {dfAt.toFixed(2)}
              </motion.div>
            </div>
          ))}
        </div>
        {!called&&<div style={{marginTop:"0.55rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.35rem"}}>
            Readings kept · {reads.length} of 3
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.4rem"}}>
            {[0,1,2].map(i=>{
              const r=reads[i]
              return <div key={i} style={{borderRadius:10,padding:"0.35rem 0.2rem",textAlign:"center",
                /* These slots wear sage: every number in them is measured off
                   the sage tangent and is redrawn as a sage ring the moment
                   the call goes in. Warm on this plot is the colour of f
                   itself. */
                border:r?`2px solid ${pal.sage}`:`2px dashed ${pal.bdr}`,
                background:r?(dark?`${pal.sage}16`:`${pal.sage}0a`):"transparent"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",color:pal.ink2}}>
                  {r?`x = ${r.x.toFixed(2)}`:"empty"}
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                  color:r?pal.sageT:pal.ink2,opacity:r?1:0.5,lineHeight:1.3}}>
                  {r?r.s.toFixed(2):"·"}
                </div>
              </div>
            })}
          </div>
        </div>}
      </div>

      {/* The insight names f' outright, which is the first call word for
          word, so it waits for the call like everything else. */}
      {called&&<motion.div key={n} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        style={{padding:"0.8rem 1.2rem",
          background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
          borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
        {n===1&&<>f=x is a straight line, slope always 1. f′={" "}<strong style={{color:pal.sageT}}>1</strong>, a flat constant line. The power rule: 1·x⁰ = 1.</>}
        {/* This line says the thing neither the call nor the chain under it
            says: why n=2 is the odd one out among the five on offer. */}
        {n===2&&<>f=x² is the case you measured. f′=<strong style={{color:pal.sageT}}>2x</strong>: double the x and you double the steepness, and of the five exponents here this is the only one whose steepness grows in a straight line.</>}
        {n===3&&<>f=x³ has an inflection. f′=<strong style={{color:pal.sageT}}>3x²</strong>, never negative, touching zero at x=0. The slope can slow but never reverses.</>}
        {/* This plot only draws x ≥ 0, so these two lines describe what is
            actually on screen, the dashed curve crossing the solid one,
            rather than what x⁴ and x⁵ do for negative x. */}
        {n===4&&<>f=x⁴ is flatter than flat near zero, then climbs out of sight. f′=<strong style={{color:pal.sageT}}>4x³</strong>. Park the probe below x=1 and the steepness is under 4; move it past x=1.6 and it is already above 16.</>}
        {n===5&&<>f=x⁵ is the steepest here by a distance. f′=<strong style={{color:pal.sageT}}>5x⁴</strong>. Park the probe on x=1 and the height is 1 while the steepness is 5; by x=1.5 the steepness is past 25.</>}
      </motion.div>}
    </motion.div>

    {/* The gate cannot appear until three readings exist, so the question is
        always asked of somebody holding the evidence for it. */}
    {reads.length===3&&<CallIt dark={dark} accent={pal.sage} rows={callRows} committed={called}
      cta="Commit and draw it"
      onCommit={h=>{setHits(h);setCalled(true);tally.mark("callit", h.every(Boolean));playSound(h.every(Boolean)?"discover":"wrong")}}/>}
    {called&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"1rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.45rem"}}>
        {hits.every(Boolean)?"Both calls stand":hits.some(Boolean)?"One of the two stands":"Neither call stands"}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
        Not one of those three numbers was a value of x². Each was a point on a second curve, and you
        measured three of them before anything drew it.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72}}>
        Every number you kept came off the tangent, so every one of them is a steepness. Plotted as
        heights they are the dashed line, which is why the two boxes under the plot now read the same
        figure wherever you drag: one x, two questions, one answer. And the second call is the part
        the picture had to settle, because <strong style={{color:pal.sageT}}>2x</strong> outruns{" "}
        <strong style={{color:pal.sageT}}>x²</strong> only while x is below 2. At x = 2 both read 4,
        and after it the curve is taller than it is steep for good.
      </div>
    </motion.div>}

    {/* ── Pattern chips ─────────────────────────────────────────────────── */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,fontWeight:600,
      marginBottom:"0.5rem",lineHeight:1.55}}>
      Every one of these is the same rule with a different n.
    </div>
    <DoPill dark={dark} color={pal.sand} cue="▾" center={false}>Tap a case</DoPill>
    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {patterns.map(({f,df,col,note},i)=>(
        <motion.div key={f} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.04*i}}
          onClick={()=>setPicked(picked===i?null:i)}
          style={{borderRadius:11,cursor:"pointer",overflow:"hidden",
            border:`2px solid ${picked===i?col:pal.bdr}`,
            background:picked===i?dark?`${col}18`:`${col}09`:"transparent",
            transition:"all 0.2s"}}>
          <div style={{padding:"0.65rem 1rem",
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,fontWeight:600}}>{f}</span>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:col,fontWeight:700}}>→ {df}</span>
              <span style={{color:pal.ink2,fontSize:"0.9rem"}}>{picked===i?"▲":"▼"}</span>
            </div>
          </div>
          {picked===i&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{padding:"0.5rem 1rem 0.75rem",
                borderTop:`1px solid ${col}33`,
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink2,lineHeight:1.7}}>
              {note}. Power rule: n·x^(n−1), same formula, different n.
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* Every polynomial is a sum of power terms: differentiate each one and
        add the results. That is the rule that makes the power rule useful on
        anything longer than a monomial, so it is taught here, before it is
        needed, rather than appearing only inside the box that renders AFTER
        the question below is already answered. */}
    <div style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
        Why one rule covers every polynomial
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
        fontWeight:800,color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.6rem"}}>
        (a·f + b·g)′ = a·f′ + b·g′
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.55rem"}}>
        Differentiation splits across plus signs, and constants ride along untouched.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginBottom:"0.65rem"}}>
        This one really is close to a definition rather than a discovery: the difference quotient
        of a sum is the sum of the difference quotients, and limits of sums add. So a polynomial is
        never one problem, it is a list of independent little ones.
      </div>
      <div style={{borderRadius:11,padding:"0.7rem 0.9rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.65)",
        border:`1.5px solid ${pal.sage}55`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink,
          fontWeight:700,lineHeight:1.7}}>
          d/dx[4x³ − 7x + 9] = <span style={{color:pal.sageT}}>12x²</span> − <span style={{color:pal.sageT}}>7</span> + <span style={{color:pal.sageT}}>0</span>
        </div>
        <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.35rem"}}>
          The lone 9 differentiates to 0, since a constant has no steepness. That is the power
          rule with n = 0 too: 9x⁰ gives 0·9x⁻¹.
        </div>
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginTop:"0.6rem"}}>
        It does <em>not</em> extend to products or quotients, and that is exactly what the next
        slide is for.
      </div>
    </div>

    {/* A real topic, the expression as the hero of its own prompt, and a
        coachTip written for this question. */}
    {/* `work`: no trap and no reveal pending, just the rule taken somewhere
        the n picker could not reach. */}
    {/* The coachTip frames the decision without making it, naming why the
        four options are hard to separate. Reciting both halves of the rule
        would let a reader write 7x⁶ without looking at the options at all.
        The explanation claims only that each wrong option gets one of the two
        moves wrong, because 7x⁸ does both and does the second backwards. */}
    <MCQ dark={dark} topic="Power rule with a large n" flavour="work"
      bridge="Five exponents by hand, and the sum rule on top of them: seven is no different in kind, only further out."
      accent={pal.warm}
      coachTip="All four of these are built from the same two ingredients, a seven and an exponent near seven, so nothing here can be settled by recognising a shape."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.45rem"}}>d/dx [ x⁷ ]</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Same rule you just dragged through n = 1 to 5. What is the{" "}
          <b style={{color:pal.warmT}}>derivative</b>?
        </div>
      </>}
      options={["7x⁶","x⁶","7x⁸","7"]}
      correct={0}
      explanation={<>
        Bring the 7 down in front and step the exponent down by one: <strong>7x⁶</strong>. Every wrong
        option gets exactly one of those two moves wrong.
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"x⁶", does:"Half the rule", note:"the 7 never came down in front" },
          { term:"7x⁸", does:"Wrong direction", note:"raised the exponent instead of lowering it" },
          { term:"7", does:"Treated as linear", note:"as if x⁷ behaved like plain x" },
        ]}/>
      </>}
      takeaway={<>The exponent always does two things at once, and neither happens without the other. A derivative of xⁿ that is missing either the factor out front or the drop upstairs is wrong.</>}
      hint="You are not being asked to recall a formula so much as to spot a mistake. Take each wrong option in turn and say out loud what it did to the 7 and what it did to the exponent."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        7x⁶. Every polynomial is just a sum of power terms: differentiate each one with this rule, add the results.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="d/dx[xⁿ] = n·xⁿ⁻¹ for every real n"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Deriv_S3({next,dark}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const rules=[
    {
      key:"product",col:"#c06020",
      label:"Product rule",
      formula:"(fg)′ = f′g + fg′",
      mnemonic:"Each part takes a turn differentiating while the other stands still.",
      ex:"d/dx[x²·sin x]",
      steps:["f = x²   →   f′ = 2x","g = sin x   →   g′ = cos x","= 2x·sin x  +  x²·cos x"],
      why:"Both factors are moving at once, and neither movement is allowed to go uncounted.",
    },
    {
      key:"quotient",col:pal.sage,
      label:"Quotient rule",
      formula:"(f/g)′ = (f′g − fg′) / g²",
      // The mnemonic points at the load-bearing idea in `why` below: this is
      // the product rule with one factor underneath, which is why one of the
      // two terms arrives negative. A chant encodes the formula without
      // saying anything about it, so a reader who mis-chants it has nothing
      // to check against.
      mnemonic:"The same turn-taking as the product rule, except one of the two is underneath, so its turn comes back negative.",
      ex:"d/dx[sin x / x²]",
      steps:["f = sin x   →   f′ = cos x","g = x²   →   g′ = 2x","= (x²·cos x  −  sin x·2x) / x⁴"],
      // The minus sign has a plain cause: g sits underneath, so anything g
      // gains pushes the quotient down.
      why:"g sits underneath, so growth in g makes the quotient smaller. Its contribution has to arrive with a minus sign.",
    },
    {
      key:"chain",col:"#7050d0",
      label:"Chain rule",
      formula:"d/dx[f(g(x))] = f′(g(x)) · g′(x)",
      mnemonic:"Derivative of the outer (leaving inner alone), times derivative of the inner.",
      ex:"d/dx[sin(x²)]",
      steps:["Outer: sin(·)   →   cos(·)","Inner: x²   →   2x","= cos(x²) · 2x"],
      // This carries the mechanism rather than a claim about the rule's
      // standing. The gear card above makes the same point, and an "always"
      // is not something the module can back.
      why:"Two gears in series. The outer rate and the inner rate multiply, which is why the answer always has two factors in it.",
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Spot how the pieces are combined, and the right rule picks itself." },
    ]}/>
    {/* Header: three formulas on a dark background */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Differentiation Rules</SlideEyebrow>

      {/* The slide's real object is the SHAPE of the combination, so the
          three shapes are the hero, colour matched to the three rule cards
          below. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>
        Look at how the two pieces are stuck together.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {col:"#c06020",glyph:"f · g",word:"multiplied"},
          {col:pal.sage,glyph:"f / g",word:"divided"},
          {col:"#7050d0",glyph:"f(g(x))",word:"nested"},
        ].map(({col,glyph,word})=>(
          <div key={word} style={{borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center",
            border:`2px solid ${col}`,background:dark?`${col}16`:`${col}09`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
              color:col,lineHeight:1.15}}>{glyph}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:col}}>{word}</div>
          </div>
        ))}
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"1rem"}}>
        {[
          {col:"#c06020",label:"Product rule",
           hook:"Leibniz, 1675: two quantities growing at once, each contribution tracked separately."},
          {col:pal.sage,label:"Quotient rule",
           hook:"Most people re-derive it from the product rule. The logic is easier to hold than the formula."},
          {col:"#7050d0",label:"Chain rule",
           hook:"The most used rule in calculus. Every neural network, every physics simulation, every signal has one inside."},
        ].map(({col,label,hook})=>(
          <div key={label} style={{
            borderRadius:12,padding:"0.85rem 1.1rem",
            border:`2px solid ${col}33`,
            background:dark?`${col}0e`:`${col}07`,
            display:"flex",gap:"1rem",alignItems:"flex-start"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
              color:col,fontWeight:800,minWidth:100,flexShrink:0,paddingTop:"0.2rem",
              letterSpacing:"0.02em"}}>{label}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.65}}>{hook}</span>
          </div>
        ))}
      </div>
      {/* The chain rule is the one rule here that genuinely needs a reason:
          the others read off a shape, this one composes two rates. The
          framing below is what makes it inevitable rather than memorised, and
          it also explains the Leibniz notation, which otherwise looks like an
          unexplained piece of decoration. An assertion that the rule is
          important is not an explanation of why it is TRUE. */}
      <div style={{borderRadius:14,padding:"1.05rem 1.15rem",marginBottom:"1rem",
        border:"2px solid #7050d0",background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.06)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:"#7050d0",marginBottom:"0.45rem"}}>
          The one rule that needs a reason, not a mnemonic
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.75rem"}}>
          Rates <span style={{color:"#7050d0"}}>multiply</span> when you chain them.
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
          Suppose u runs <b style={{color:"#7050d0"}}>2 times</b> as fast as x, and y runs{" "}
          <b style={{color:"#7050d0"}}>3 times</b> as fast as u. Then y runs{" "}
          <b style={{color:"#7050d0"}}>6 times</b> as fast as x, and you did not need calculus to
          see it. That is the whole chain rule. Every composite function is exactly this: a
          gear driving a gear.
        </div>
        {/* Two hops carrying their own factors, and the single hop underneath
            that they compose to. The 2, the 3 and the 6 written inside a
            sentence leave the multiplication to be taken on trust, on the one
            slide whose whole point is that it is obvious. */}
        <div style={{borderRadius:11,padding:"0.6rem 0.5rem 0.25rem",marginBottom:"0.8rem",
          background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)",
          border:"1.5px solid rgba(112,80,208,0.4)"}}>
          <svg viewBox="0 0 300 102" width="100%" style={{display:"block"}}>
            {[{gx:38,lab:"x"},{gx:150,lab:"u"},{gx:262,lab:"y"}].map(({gx,lab})=>(
              <g key={lab}>
                <circle cx={gx} cy={30} r={17} fill={dark?"rgba(112,80,208,0.24)":"rgba(112,80,208,0.12)"}
                  stroke="#7050d0" strokeWidth={2}/>
                <text x={gx} y={37} fontSize={19} fontFamily="Fraunces,serif" fill="#7050d0"
                  fontWeight={700} textAnchor="middle">{lab}</text>
              </g>
            ))}
            {[{ax:57,bx:131,lab:"× 2"},{ax:169,bx:243,lab:"× 3"}].map(({ax,bx,lab})=>(
              <g key={lab}>
                <line x1={ax} y1={30} x2={bx-8} y2={30} stroke="#7050d0" strokeWidth={2.2}/>
                <polygon points={`${bx},30 ${bx-10},25.5 ${bx-10},34.5`} fill="#7050d0"/>
                <text x={(ax+bx)/2} y={19} fontSize={16} fontFamily="DM Mono" fill="#7050d0"
                  fontWeight={700} textAnchor="middle">{lab}</text>
              </g>
            ))}
            <path d="M38,52 L38,78 L262,78 L262,60" fill="none" stroke="#7050d0"
              strokeWidth={2.2} strokeDasharray="6,4" opacity={0.85}/>
            <polygon points="262,50 256.5,61 267.5,61" fill="#7050d0"/>
            <text x={150} y={96} fontSize={17} fontFamily="DM Mono" fill="#7050d0"
              fontWeight={800} textAnchor="middle">× 6, in one hop</text>
          </svg>
        </div>
        <div style={{borderRadius:11,padding:"0.75rem 0.95rem",marginBottom:"0.8rem",
          background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)",
          border:"1.5px solid rgba(112,80,208,0.4)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
            color:"#7050d0",lineHeight:1.45,textAlign:"center"}}>
            dy/dx = dy/du · du/dx
          </div>
          <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.4rem"}}>
            Leibniz chose that notation so the du would <em>look</em> like it cancels. It is not
            really a fraction, but the arrangement is honest about what the rule says, which is
            why this form is the one worth carrying.
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.sage}66`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              color:pal.sageT,marginBottom:"0.25rem"}}>You already do this</div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
              km per hour = km per mile × miles per hour. Units chain by multiplying, and so do
              rates of change.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.warm}66`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              color:pal.warmT,marginBottom:"0.25rem"}}>The mistake it explains</div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
              Forgetting the inner factor is forgetting a gear. Write cos(x²) alone and you have
              claimed the inner gear turns at speed 1.
            </div>
          </div>
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,marginTop:"0.75rem"}}>
          <b style={{color:"#7050d0"}}>Reach for it</b> the instant you see brackets with something
          other than a bare x inside them, or a power applied to a whole expression. It also
          nests: three layers give three factors, and the pattern never changes.
        </div>
      </div>

      <DoPill dark={dark} color={pal.sand} cue="▾" center={false}>Open a rule</DoPill>
    </motion.div>

    {/* Expandable rule cards */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
      {rules.map(({key,col,label,formula,mnemonic,ex,steps,why})=>(
        <motion.div key={key} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          style={{borderRadius:13,overflow:"hidden",
            border:`2px solid ${picked===key?col:pal.bdr}`,
            boxShadow:picked===key?dark?`0 4px 24px ${col}55`:`0 4px 18px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          <button onClick={()=>setPicked(picked===key?null:key)}
            style={{width:"100%",textAlign:"left",background:"none",border:"none",
              cursor:"pointer",padding:0}}>
            <div style={{
              padding:"0.9rem 1.1rem",
              background:picked===key
                ?dark?`linear-gradient(135deg,${col}28,${col}10)`:`linear-gradient(135deg,${col}12,${col}06)`
                :"transparent",
              display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.8rem",
              transition:"background 0.25s"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                  color:picked===key?col:pal.ink2,fontWeight:800,marginBottom:"0.3rem",
                  letterSpacing:"0.09em",textTransform:"uppercase",
                  transition:"color 0.2s"}}>{label}</div>
                {/* The formula is the object, so it grows to hero size the
                    moment its card is the one being read. */}
                <div style={{fontFamily:"'Fraunces',serif",
                  fontSize:picked===key?"1.75rem":"1.25rem",
                  color:col,fontWeight:800,lineHeight:1.25,letterSpacing:"-0.01em",
                  transition:"font-size 0.2s"}}>{formula}</div>
              </div>
              <span style={{color:pal.ink2,fontSize:"1.15rem",flexShrink:0,
                transform:picked===key?"rotate(180deg)":"rotate(0deg)",
                transition:"transform 0.25s",display:"inline-block"}}>▼</span>
            </div>
          </button>
          {picked===key&&(
            <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
              transition={{duration:0.22}}
              style={{background:dark?`${col}0c`:`${col}06`,
                border:`2px solid ${col}`,borderTop:"none",
                borderRadius:"0 0 11px 11px",padding:"0.9rem 1.1rem"}}>
              {/* Mnemonic */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink2,marginBottom:"0.8rem",lineHeight:1.65,fontStyle:"italic",
                borderLeft:`3px solid ${col}55`,paddingLeft:"0.8rem"}}>
                {mnemonic}
              </div>
              {/* Worked example */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:col,fontWeight:700,marginBottom:"0.55rem"}}>{ex}</div>
              <div style={{background:dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.03)",
                borderRadius:9,padding:"0.7rem 1rem",marginBottom:"0.7rem",
                display:"flex",flexDirection:"column",gap:"0.35rem"}}>
                {steps.map((s,i)=>(
                  <motion.div key={i} initial={{opacity:0,x:-6}} animate={{opacity:1,x:0}}
                    transition={{delay:i*0.07}}
                    style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                      color:i===steps.length-1?col:pal.ink,
                      fontWeight:i===steps.length-1?700:400,lineHeight:1.6}}>
                    {i===steps.length-1?"→ ":""}{s}
                  </motion.div>
                ))}
              </div>
              {/* Why */}
              <div style={{padding:"0.6rem 0.85rem",borderRadius:9,
                background:dark?`${col}18`:`${col}0c`,
                border:`1px solid ${col}44`,
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.7}}>
                💡 {why}
              </div>
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* The expression is the hero of its own prompt, and the coachTip names
        the two-gear structure rather than telling the reader to "apply the
        chain rule formula". */}
    {/* `prove`: the slide claims that dropping the inner factor is claiming
        the inner gear turns at speed 1. This is where that gets checked. */}
    <MCQ dark={dark} topic="Outer times inner" flavour="prove"
      bridge="The slide has just named the gear everybody forgets: write cos of something alone and you have quietly claimed the inside turns at speed one. Here the inner gear plainly does not."
      accent={"#7050d0"}
      coachTip="Differentiating sine is the half already known. What is being tested is what becomes of the 3x² inside the brackets, and where its own rate of change ends up."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:"#7050d0",lineHeight:1.2,marginBottom:"0.45rem"}}>d/dx [ sin(3x²) ]</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          One function inside another. What is the <b style={{color:"#7050d0"}}>derivative</b>?
        </div>
      </>}
      options={["cos(3x²)·6x","cos(3x²)","6x·sin(3x²)","cos(6x)"]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#7050d0"} items={[
          { term:"Outer: sin", does:"Becomes cos", note:"and it keeps its insides untouched: cos(3x²)" },
          { term:"Inner: 3x²", does:"Becomes 6x", note:"differentiated on its own, alongside" },
        ]}/>
        {/* An ExFormula caption says what the expression is FOR, which is
            what this one does; a three-way autopsy of the distractors is
            ExFacts or ExNote work. JSX strips a newline and its indentation
            between text and a following <strong>, so a caption that ends a
            line with "and" immediately before one ships as "and6x", with no
            space. */}
        <ExFormula dark={dark} accent={"#7050d0"} formula="cos(3x²) · 6x"
          caption={<>Both gears turn, so both show up. Write the first factor on its own and you have
            quietly claimed the inside turns at speed <strong>1</strong>.</>}/>
      </>}
      takeaway={<>The outer derivative never reaches inside the brackets. Whatever was in there stays exactly as it was, and the inner derivative arrives as a separate factor beside it.</>}
      hint="Name the two pieces before you differentiate anything: what is the outer function, and what is it being applied to? Then take each option in turn and say what it did to each of those two pieces."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        cos(3x²)·6x. The chain rule always produces two factors: the outer derivative and the inner derivative. Spotting the composition is the whole skill.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Chain: f′(g(x))·g′(x), the most used rule in calculus"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Deriv_S4({next,dark}){
  const pal=P(dark)
  const[stage,setStage]=useState(0) // 0=intro 1=crits 2=max 3=min 4=done
  const[showMethod,setShowMethod]=useState(false)
  const[ans,setAns]=useState(null)
  const[step1Ok,setStep1Ok]=useState(false) // gates the f(2) question
  const ok=ans
  // This slide mounts two questions answered back to back, so they share ONE
  // anti-repeat memory: the second reaction can never land on the exact line
  // the first just used.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Only `f` survives here, because the curve and the markers genuinely use
  // it. Every f' and f'' value on this slide is a literal in the stage
  // text or in the verdict cards, and a second `fpp` here would be shadowed
  // by a destructured field of the same name in the verdict map below.
  const f  = x => x*x*x - 3*x + 1

  const W=300, H=210
  const sx = v => 28+(v+2.5)/5*(W-38)
  const sy = v => H-22-((v+2.5)/7.5)*(H-36)

  const curvePts = (()=>{
    const pts=[]
    for(let i=0;i<120;i++){
      const xv=-2.5+i/119*5, yv=f(xv)
      if(yv>4.8||yv<-2.8) continue
      pts.push(`${pts.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)
    }
    return pts.join(" ")
  })()

  // Stage labels
  const stageLabel = [
    "Start: where does f′(x) = 0?",
    "Critical points found. Now: which is which?",
    // A caption on a step just pressed says what the step is asking, not
    // that a step is running.
    "Asking f″ about x = −1…",
    "Now the same question at x = 1…",
    "Both named, and not one of them by looking at the picture.",
  ][stage]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"f′=0 gives you the suspects; f″ gives you the verdict." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Optimisation</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        f′(x)=0 doesn't find the answer: it finds the suspects.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.8rem",fontWeight:800,
        color:pal.warmT,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Where the slope dies, the curve is doing something worth a name.
      </div>
      {/* The function under investigation is the hero, the goal is one line,
          and the instruction is a pill, rather than three lines of stage
          directions. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
        fontWeight:800,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",
        marginBottom:"0.3rem"}}>
        f(x) = x³ <span style={{color:pal.warmT}}>− 3x</span> + 1
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
        fontWeight:600,color:pal.ink,marginBottom:"0.6rem"}}>
        Find every peak and valley, and prove which is which.
      </div>
      <DoPill dark={dark} color={pal.warm} cue="→">Step through it</DoPill>
    </motion.div>

    {/* The guided investigation */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.45)":"0 4px 22px rgba(0,0,0,0.12)"}}>

      {/* Progress bar */}
      <div style={{height:5,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}}>
        <motion.div animate={{width:`${(stage/4)*100}%`}}
          transition={{type:"spring",stiffness:80,damping:18}}
          style={{height:"100%",background:`linear-gradient(90deg,${pal.sage},#4ab890)`,borderRadius:"0 3px 3px 0"}}/>
      </div>

      {/* Stage label */}
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        {/* This line carries the question the current stage is asking, so it
            is set above the body floor rather than quieter than the step
            counter beside it. */}
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,fontWeight:700,lineHeight:1.4}}>{stageLabel}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
          color:pal.ink2}}>{stage}/4</span>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[-2,-1,0,1,2,3].map(y=><line key={y} x1={28} y1={sy(y)} x2={W-10} y2={sy(y)}
            stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>)}
          {[-2,-1,0,1,2].map(x=><line key={x} x1={sx(x)} y1={12} x2={sx(x)} y2={H-20}
            stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>)}
          <line x1={28} y1={sy(0)} x2={W-10} y2={sy(0)} stroke={dark?"#8a7a60":"#c0a880"} strokeWidth={2}/>
          <line x1={sx(0)} y1={12} x2={sx(0)} y2={H-20} stroke={dark?"#8a7a60":"#c0a880"} strokeWidth={2}/>
          {[-2,-1,0,1,2].map(x=><text key={x} x={sx(x)} y={sy(0)+15} fontSize={12}
            fontFamily="DM Mono" fill={dark?"#8a7a68":"#8a7a70"} textAnchor="middle">{x}</text>)}
          {[-2,-1,0,1,2,3].map(y=><text key={y} x={25} y={sy(y)+4} fontSize={12}
            fontFamily="DM Mono" fill={dark?"#8a7a68":"#8a7a70"} textAnchor="end">{y}</text>)}
          {/* Curve */}
          <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3.2} strokeLinecap="round"/>
          {/* The label goes in the top-left corner, the one empty region on a
              plot whose curve runs bottom-left to top-right. Anchored at
              f(2.2), about 5.05, which sy() maps to y = 12.9, a 13px label
              has almost all of its glyphs above the top edge of the viewBox
              and reads as a sliver. */}
          <text x={32} y={22} fontSize={13} fontFamily="Fraunces,serif"
            fill={pal.warm} fontWeight={700} textAnchor="start">f(x) = x³−3x+1</text>
          {/* Tangent lines at stage 2+ */}
          {stage>=2&&(
            <line x1={sx(-1-0.7)} y1={sy(f(-1))} x2={sx(-1+0.7)} y2={sy(f(-1))}
              stroke={pal.warm} strokeWidth={2.5} opacity={0.8}/>
          )}
          {stage>=3&&(
            <line x1={sx(1-0.7)} y1={sy(f(1))} x2={sx(1+0.7)} y2={sy(f(1))}
              stroke={pal.sage} strokeWidth={2.5} opacity={0.8}/>
          )}
          {/* Value annotations at stage 4 */}
          {stage>=4&&[{x:-1,y:f(-1),col:pal.warm,label:"f=3"},{x:1,y:f(1),col:pal.sage,label:"f=−1"}].map(({x,y,col,label})=>(
            <g key={x}>
              <rect x={sx(x)+(x<0?-56:10)} y={sy(y)-11} width={46} height={20} rx={5} fill={col}/>
              <text x={sx(x)+(x<0?-33:33)} y={sy(y)+3} fontSize={12} fontFamily="DM Mono"
                fill="#fff" fontWeight={700} textAnchor="middle">{label}</text>
            </g>
          ))}
          {/* Vertical guides at critical x, shown from stage 0 */}
          {[-1,1].map(x=>(
            <g key={x}>
              <line x1={sx(x)} y1={sy(f(x))-16} x2={sx(x)} y2={H-20}
                stroke={pal.ink2} strokeWidth={1} strokeDasharray="3,4" opacity={0.22}/>
              {stage>=1&&(
                <text x={sx(x)} y={H-20} fontSize={12} fontFamily="DM Mono"
                  fill={dark?"#a89a88":"#7a6a58"} textAnchor="middle"
                  fontWeight={700}>x={x}</text>
              )}
            </g>
          ))}
          {/* Horizontal tangent lines, from stage 1 */}
          {stage>=1&&[-1,1].map(x=>(
            <motion.line key={x} x1={sx(x-0.7)} y1={sy(f(x))} x2={sx(x+0.7)} y2={sy(f(x))}
              stroke={pal.ink2} strokeWidth={2} strokeDasharray="5,3" opacity={0.55}
              initial={{opacity:0}} animate={{opacity:0.55}}/>
          ))}
          {/* Stage 0: mystery markers */}
          {stage===0&&[-1,1].map((x,i)=>(
            <g key={i}>
              <circle cx={sx(x)} cy={sy(f(x))} r={7}
                fill="none" stroke={pal.ink2} strokeWidth={1.5} strokeDasharray="3,2" opacity={0.4}/>
            </g>
          ))}
          {/* Critical point dots */}
          {stage>=1&&[-1,1].map((x,i)=>{
            const col=i===0?(stage>=2?pal.warm:pal.ink2):(stage>=3?pal.sage:pal.ink2)
            const sized=i===0?stage>=2:stage>=3
            return <motion.circle initial={{r:sized?10:7,fill:col}} key={x} cx={sx(x)} cy={sy(f(x))} r={sized?10:7}
              fill={col} stroke="#fff" strokeWidth={sized?2.5:1.5}
              animate={{r:sized?10:7,fill:col}}
              transition={{type:"spring",stiffness:200,damping:18}}/>
          })}
          {/* Labels at stage 4 */}
          {stage>=4&&[{x:-1,label:"MAX",col:pal.warm},{x:1,label:"MIN",col:pal.sage}].map(({x,label,col})=>(
            <g key={x}>
              <rect x={sx(x)-21} y={sy(f(x))-30} width={42} height={20} rx={5}
                fill={col}/>
              <text x={sx(x)} y={sy(f(x))-15} fontSize={13.5} fontFamily="DM Mono"
                fill="#fff" fontWeight={800} textAnchor="middle">{label}</text>
            </g>
          ))}
        </svg>
      </div>

      {/* The verdicts are pinned here under the picture, filling in as each
          one is earned and staying visible for the rest of the slide, colour
          matched to the dot they describe on the graph. Printed inside the
          stage that produced them they scroll away with it. */}
      {stage>=1&&(
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",
          padding:"0.6rem 1.1rem",background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.8)",
          borderTop:`1px solid ${pal.bdr}`}}>
          {[
            {x:"−1",col:pal.warm,ready:stage>=2,fpp:"−6",verdict:"MAX"},
            {x:"1", col:pal.sage,ready:stage>=3,fpp:"+6",verdict:"MIN"},
          ].map(({x,col,ready,fpp,verdict})=>(
            <div key={x} style={{borderRadius:10,padding:"0.5rem 0.6rem",textAlign:"center",
              border:`2px solid ${ready?col:pal.bdr}`,
              background:ready?(dark?`${col}16`:`${col}0a`):"transparent"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:ready?col:pal.ink2,fontWeight:700}}>
                f′({x}) = 0
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
                color:ready?col:pal.ink2,lineHeight:1.35}}>
                {ready?`f″(${x}) = ${fpp}`:"f″ = ?"}
              </div>
              {/* MAX and MIN are what the whole investigation is for, so they
                  are not the smallest text in their own card. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:ready?col:pal.ink2,lineHeight:1.3}}>
                {ready?verdict:"unclassified"}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stage content */}
      <AnimatePresence mode="wait">
        <motion.div key={stage} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          exit={{opacity:0,y:-8}} transition={{duration:0.25}}
          style={{padding:"1rem 1.2rem",borderTop:`1px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.15)":"rgba(255,255,255,0.9)"}}>

          {stage===0&&<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.85,marginBottom:"1rem"}}>
              f(x) = x³ − 3x + 1 &nbsp;·&nbsp; f′(x) = 3x² − 3
              <br/>
              Set f′(x) = 0: &nbsp;
              <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>
                3x² − 3 = 0 &nbsp;→&nbsp; x² = 1 &nbsp;→&nbsp; x = ±1
              </span>
              <br/>
              <span style={{color:pal.ink2,fontSize:"1.15rem"}}>
                Two candidates, neither confirmed: all we know so far is that the slope is zero there.
              </span>
            </div>
            <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
              onClick={()=>setStage(1)}
              style={{background:pal.warm,border:"none",borderRadius:10,
                padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1rem",
                fontWeight:700,cursor:"pointer"}}>
              Mark x = ±1 on the graph →
            </motion.button>
          </>}

          {stage===1&&<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
              Two dots on the graph, each with a horizontal tangent.
              <br/>
              <span style={{color:pal.ink2,fontSize:"1.15rem"}}>
                But which is a maximum and which is a minimum?
                We need f″(x) = 6x.
              </span>
            </div>
            <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
              onClick={()=>setStage(2)}
              style={{background:pal.warm,border:"none",borderRadius:10,
                padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1rem",
                fontWeight:700,cursor:"pointer"}}>
              Test x = −1 first →
            </motion.button>
          </>}

          {stage===2&&<>
            <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.8rem"}}>
              {[
                {label:"f″(x) =",val:"6x"},
                {label:"f″(−1) =",val:"6·(−1) = −6"},
                {label:"Sign:",val:"Negative"},
                {label:"Concavity:",val:"Concave down → hill shape"},
                {label:"Verdict:",val:"Local MAXIMUM. f(−1) = −1+3+1 = 3"},
              ].map(({label,val},j)=>(
                <motion.div key={j} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                  transition={{delay:j*0.08}}
                  style={{display:"grid",gridTemplateColumns:"140px 1fr",gap:"0.6rem",alignItems:"baseline"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                    color:pal.warmT,fontWeight:700}}>{label}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:j===4?"1.25rem":"1.15rem",
                    color:j===4?pal.warmT:pal.ink,fontWeight:j===4?800:400,lineHeight:1.5}}>{val}</span>
                </motion.div>
              ))}
            </div>
            <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
              onClick={()=>setStage(3)}
              style={{background:pal.sage,border:"none",borderRadius:10,
                padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1rem",
                fontWeight:700,cursor:"pointer"}}>
              Now test x = 1 →
            </motion.button>
          </>}

          {stage===3&&<>
            <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.8rem"}}>
              {[
                {label:"f″(x) =",val:"6x"},
                {label:"f″(1) =",val:"6·1 = +6"},
                {label:"Sign:",val:"Positive"},
                {label:"Concavity:",val:"Concave up → bowl shape"},
                {label:"Verdict:",val:"Local MINIMUM. f(1) = 1−3+1 = −1"},
              ].map(({label,val},j)=>(
                <motion.div key={j} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                  transition={{delay:j*0.08}}
                  style={{display:"grid",gridTemplateColumns:"140px 1fr",gap:"0.6rem",alignItems:"baseline"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                    color:pal.sageT,fontWeight:700}}>{label}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:j===4?"1.25rem":"1.15rem",
                    color:j===4?pal.sageT:pal.ink,fontWeight:j===4?800:400,lineHeight:1.5}}>{val}</span>
                </motion.div>
              ))}
            </div>
            <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
              onClick={()=>setStage(4)}
              style={{background:pal.sage,border:"none",borderRadius:10,
                padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1rem",
                fontWeight:700,cursor:"pointer"}}>
              See the final picture →
            </motion.button>
          </>}

          {stage===4&&<>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
              <div style={{padding:"0.8rem",borderRadius:11,
                background:dark?`${pal.warm}18`:`${pal.warm}09`,border:`2px solid ${pal.warm}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
                  color:pal.warmT,fontWeight:700,marginBottom:"0.3rem"}}>LOCAL MAXIMUM</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.warmT,fontWeight:700}}>x = −1</div>
                {/* The height at the maximum and the test that convicted it
                    are the two facts this card exists to state, so neither is
                    set below the body floor. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,fontWeight:600}}>f(−1) = 3</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                  color:pal.ink2,marginTop:"0.2rem"}}>f″(−1) = −6 &lt; 0</div>
              </div>
              <div style={{padding:"0.8rem",borderRadius:11,
                background:dark?`${pal.sage}18`:`${pal.sage}09`,border:`2px solid ${pal.sage}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
                  color:pal.sageT,fontWeight:700,marginBottom:"0.3rem"}}>LOCAL MINIMUM</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.sageT,fontWeight:700}}>x = 1</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,fontWeight:600}}>f(1) = −1</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                  color:pal.ink2,marginTop:"0.2rem"}}>f″(1) = 6 &gt; 0</div>
              </div>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink2,lineHeight:1.7}}>
              MAX and MIN are on the graph now. That is the whole method, and it runs the
              same way on any function you point it at.
            </div>
          </>}
        </motion.div>
      </AnimatePresence>
    </motion.div>

    {/* f'' is the rate of change of the SLOPE, so at a point where the slope
        is already zero, a falling slope had to be positive just before and
        negative just after, which is a peak by construction. That reason is
        short and makes the sign table unnecessary: learn it once and the
        table is something to rebuild rather than recall. */}
    <div style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
        Why the sign of f″ settles it
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
        f″ is the rate at which the <span style={{color:pal.sandT}}>slope itself</span> is changing.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(225px,1fr))",gap:"0.6rem"}}>
        <div style={{borderRadius:12,padding:"0.85rem 1rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.warmT,marginBottom:"0.3rem"}}>f″ &lt; 0 → maximum</div>
          <div style={{fontSize:"1.13rem",color:pal.ink,lineHeight:1.6}}>
            The slope is falling as you pass through. It sits at zero here, so it was{" "}
            <b style={{color:pal.warmT}}>positive just before</b> and{" "}
            <b style={{color:pal.warmT}}>negative just after</b>. Climbing, then falling. That is
            a peak, and you did not consult anything to know it.
          </div>
        </div>
        <div style={{borderRadius:12,padding:"0.85rem 1rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.sageT,marginBottom:"0.3rem"}}>f″ &gt; 0 → minimum</div>
          <div style={{fontSize:"1.13rem",color:pal.ink,lineHeight:1.6}}>
            The slope is rising through zero, so it was{" "}
            <b style={{color:pal.sageT}}>negative before</b> and{" "}
            <b style={{color:pal.sageT}}>positive after</b>. Falling, then climbing. A valley.
          </div>
        </div>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,marginTop:"0.75rem"}}>
        And the case the sign table quietly hides: <b style={{color:pal.sandT}}>f″ = 0 tells you
        nothing</b>. The slope might be flattening out and carrying on the same way, as x³ does at
        the origin, where the slope is zero and it is neither a peak nor a valley. When f″ comes
        out zero you have to look at what f′ actually does on each side.
      </div>
    </div>

    {/* Collapsible method */}
    <button onClick={()=>setShowMethod(m=>!m)}
      style={{width:"100%",textAlign:"left",background:"none",
        border:`1.5px solid ${pal.bdr}`,borderRadius:10,padding:"0.7rem 1rem",
        cursor:"pointer",marginBottom:"0.7rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",
        fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:600,color:pal.ink}}>
      <span>The four-step optimisation method</span>
      <span style={{color:pal.ink2}}>{showMethod?"▲":"▼"}</span>
    </button>
    {showMethod&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem"}}>
      <div style={{background:pal.sage,padding:"0.65rem 1.1rem"}}>
        {/* The whole method compressed into one strip, set no smaller than
            the captions around it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:"#fff",fontWeight:700,lineHeight:1.5}}>
          f′=0 → candidates · f″ → confirm · f → value
        </div>
      </div>
      <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        padding:"0.9rem 1.1rem",border:`1.5px solid ${pal.sage}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[["1. Differentiate","Find f′(x)."],
          ["2. f′(x) = 0","Solve. These are candidates only."],
          ["3. Compute f″","Positive → min. Negative → max. Zero → investigate further."],
          ["4. Evaluate f","Substitute x back to get the actual value."],
        ].map(([l,r])=>(
          <div key={l} style={{display:"flex",gap:"0.9rem",alignItems:"baseline"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
              color:pal.sageT,fontWeight:700,minWidth:126,flexShrink:0}}>{l}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.6}}>{r}</span>
          </div>
        ))}
      </div>
    </motion.div>}

    {/* Two-step question */}
    <div style={{background:pal.bg2,border:`1px solid ${pal.bdr}`,borderRadius:12,
      padding:"1.2rem 1.4rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",letterSpacing:"0.2em",
        textTransform:"uppercase",color:pal.sandT,marginBottom:"0.8rem"}}>Your turn</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.9rem"}}>
        f(x) = x² − 4x + 7 &nbsp;·&nbsp; f′(x) = 2x − 4
      </div>
      {/* Each question is named by what it is ABOUT, with a coachTip and a
          takeaway of its own. "Step 1" and "Step 2" say where the reader is
          in a sequence and nothing about what is being asked. */}
      {/* `quick`: one line of algebra. The two questions in this box
          deliberately carry different flavours so the pair does not read as
          one long form. */}
      <MCQ dark={dark} topic="Locating the critical point" accent={pal.sage} flavour="quick"
        bridge="That cubic was stepped through for you, suspects first and verdicts afterwards. This quadratic is yours, and it starts exactly where that one did, with the slope set to nothing."
        correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
        coachTip="No calculus is left to do here: the derivative has already been handed to you. What is left is one line of algebra."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.25,marginBottom:"0.4rem"}}>2x − 4 = 0</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            Where does the slope <b style={{color:pal.sageT}}>vanish</b>?
          </div>
        </>}
        options={["x = 2","x = 4","x = −2","x = 0"]}
        correct={0}
        explanation={<>
          2x − 4 = 0 gives <strong>x = 2</strong>.
          <ExNote dark={dark} accent={pal.sage} label="What you have not shown yet">
            That is a candidate and nothing more: all you have established is that the tangent is flat
            there, not whether it is a peak, a valley or neither.
          </ExNote>
        </>}
        takeaway={<>f′ = 0 never answers the question on its own. It narrows an infinite line down to a short list of suspects, and something else has to convict them.</>}
        hint="Decide first what a vanishing slope is a statement about: the height of the curve, or its rate. Then read the equation on the screen as exactly that statement."
        onAnswer={v=>{if(v)setStep1Ok(true)}}
      />
      {/* `trap`: 7 is the constant term sitting in plain sight in the
          question, and substituting into f' instead of f lands on it. */}
      {step1Ok&&<MCQ dark={dark} topic="Evaluating f at the critical point" accent={pal.sage} flavour="trap"
        bridge="You have the x where the slope dies, which is step two of four. The walkthrough did not stop there either: it went back to f for the height, and that is the step people skip."
        correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
        coachTip="A quadratic's constant term is its height at x = 0, not at the vertex. The two agree only when the vertex sits on the vertical axis, and this one does not."
        q={<>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
            {["f(x) = x² − 4x + 7","critical x = 2","f″ = 2 > 0"].map(t=>(
              <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
            ))}
          </div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            How <b style={{color:pal.sageT}}>low</b> does it actually go?
          </div>
        </>}
        options={["3","7","−1","11"]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={pal.sage} steps={[
            <>Substitute x = 2 into the original f: f(2) = 4 − 8 + 7 = <strong>3</strong>.</>,
            <>And f″ = <strong>2</strong>, positive everywhere, so the slope is rising through zero and this is a genuine minimum.</>,
            <>The vertex sits at <strong>(2, 3)</strong>.</>,
          ]}/>
          <ExNote dark={dark} accent={pal.warm} label="Watch the distractor">
            <strong>7</strong> is f(0), the y-intercept, which is where people land when they substitute
            into the wrong place.
          </ExNote>
        </>}
        takeaway={<>A critical point has two numbers, and they answer different questions. x = 2 says where the minimum happens; f(2) = 3 says what the minimum is. An optimisation answer is almost never complete without both.</>}
        hint="You have the where. The question asks the how much, so the only decision is which of the two functions on the screen actually carries a height."
        onAnswer={v=>{if(v){setAns(true)}}}
      />}
    </div>

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,margin:"0.8rem 0",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        The method always has the same four steps. The algebra changes; the reasoning never does.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="f′(x)=0 → candidates · f″ → confirm max/min"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Deriv_S5({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[view,setView]=useState("up")
  const[ans,setAns]=useState(null)
  const ok=ans
  // The two buttons that reveal the two shapes carry no sign until the call
  // is in. Printing "f'' > 0" and "f'' < 0" on them, with the paragraph under
  // the plot reading the three tangent slopes aloud and drawing the
  // conclusion, means pressing a button only tells the reader the button
  // works. The shape is dealt as a bowl with no sign anywhere on it, the
  // reader reads the slopes, calls their direction and then calls the sign of
  // f'' on the FALLING arm, where the trap lives, because f' < 0 and f'' > 0
  // sit on top of each other there and most people collapse the two. The
  // commit puts the signs on the toggle, unlocks the hill, and says whether
  // the call held.
  const[called,setCalled]=useState(false)
  const[hits,setHits]=useState([])
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const isUp=view==="up"

  const callRows=[
    { ask:<>Read the three numbers printed on the tangents, left to right. They go:</>,
      options:["Up: −2.4, then 0, then +2.4",
               "Down: +2.4, then 0, then −2.4",
               "Nowhere: −2.4 and +2.4 are the same steepness, just mirrored"],
      correct:0 },
    { ask:<>On the left arm the curve is heading downhill. What is f″ doing there?</>,
      options:["Negative too: the curve is going down, so its derivatives go down with it",
               "Positive: the slope is negative but rising, on its way up to zero",
               "Zero: the slope only starts changing once the curve turns at the bottom"],
      correct:1 },
  ]
  const activeCol=isUp?"#2878d8":"#c03050"

  const W=300, H=175
  const f   =isUp?(x=>x*x):(x=>-x*x+4)
  const fp  =isUp?(x=>2*x):(x=>-2*x)
  const sx=v=>18+(v+2.2)/4.4*(W-28)
  const sy=v=>H-18-(v/5.5)*(H-28)

  const pts=(()=>{const p=[];for(let i=0;i<80;i++){const xv=-2.1+i/79*4.2,yv=f(xv);if(yv<-0.3||yv>5)continue;p.push(`${p.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)}return p.join(" ")})()

  const tanPts=[-1.2,0,1.2]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"f′ says which way the curve is heading; f″ says whether that heading is changing." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Second Derivative</SlideEyebrow>

      {/* Dark concept card */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
        <div style={{background:dark?"#0e1218":"#1a2030",padding:"1rem 1.3rem"}}>
          <div style={{display:"flex",gap:"1.4rem",flexWrap:"wrap"}}>
            {[
              {sym:"f′(x)",  desc:"slope: how fast f is changing"},
              {sym:"f″(x)",  desc:"slope of the slope: how fast f′ is changing"},
            ].map(({sym,desc})=>(
              <div key={sym}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                  color:"#fff",fontWeight:700,marginBottom:"0.2rem"}}>{sym}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                  color:"rgba(255,255,255,0.72)",lineHeight:1.45}}>{desc}</div>
              </div>
            ))}
          </div>
        </div>
        <div style={{background:dark?"rgba(10,18,30,0.5)":"rgba(230,238,255,0.95)",
          padding:"0.75rem 1.3rem",borderTop:"1px solid rgba(100,130,255,0.15)",
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
          f′ tells you the slope. f″ tells you the <strong>mood</strong> of the slope:
          is it steepening, or is it easing off?
        </div>
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.8rem",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        f″ tells you the shape of the shape.
      </div>
    </motion.div>

    {/* Toggle + SVG */}
    <DoPill dark={dark} color={pal.sand} cue={called?"↔":"↕"}>
      {called?"Flip the shape":"Read the three slopes"}
    </DoPill>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>

      {/* Before the call there is nothing to toggle and nothing to read off a
          label, only the dealt shape named as a shape. A sub-label printing
          f'' > 0 here is what the reader is about to claim. */}
      {!called&&<div style={{padding:"0.85rem 1rem",textAlign:"center",
        background:dark?"linear-gradient(135deg,#2878d840,#2878d820)":"linear-gradient(135deg,#2878d818,#2878d80a)",
        borderBottom:"3px solid #2878d8"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.15rem"}}>
          Dealt to you
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,color:"#2878d8"}}>
          🥣  f(x) = x², a bowl
        </div>
      </div>}
      {called&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr"}}>
        {[{k:"up",label:"🥣  Concave up",sub:"f″ > 0",col:"#2878d8"},
          {k:"down",label:"⛰️  Concave down",sub:"f″ < 0",col:"#c03050"}].map(({k,label,sub,col})=>(
          <button key={k} onClick={()=>setView(k)}
            style={{padding:"0.85rem 0.8rem",border:"none",cursor:"pointer",
              background:view===k
                ?dark?`linear-gradient(135deg,${col}40,${col}20)`:`linear-gradient(135deg,${col}18,${col}0a)`
                :dark?"#181410":"#f8f4ee",
              borderBottom:`3px solid ${view===k?col:pal.bdr}`,
              transition:"all 0.25s",textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
              color:view===k?col:pal.ink2,fontWeight:view===k?700:500,
              marginBottom:"0.15rem"}}>{label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:view===k?col:pal.ink2,fontWeight:800,opacity:view===k?1:0.55}}>{sub}</div>
          </button>
        ))}
      </div>}

      {/* SVG */}
      <motion.div key={view} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}
        style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[0,1,2,3,4].map(y=><line key={y} x1={18} y1={sy(y)} x2={W-10} y2={sy(y)}
            stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>)}
          <line x1={18} y1={sy(0)} x2={W-10} y2={sy(0)} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={10} x2={sx(0)} y2={H-18} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          {[-2,-1,0,1,2].map(x=><text key={x} x={sx(x)} y={H-4} fontSize={12} fontFamily="DM Mono"
            fill={dark?"#8a7a58":"#8a7a60"} textAnchor="middle">{x}</text>)}
          {[0,1,2,3].map(y=><text key={y} x={14} y={sy(y)+4} fontSize={12} fontFamily="DM Mono"
            fill={dark?"#8a7a58":"#8a7a60"} textAnchor="end">{y}</text>)}
          {/* Curve */}
          {pts&&<path d={pts} fill="none" stroke={activeCol} strokeWidth={3.2} strokeLinecap="round"/>}
          {/* Each tangent carries its own slope number, in the curve's
              colour, so the ordering is read off the graph instead of taken
              on trust from a caption claiming the slopes increase or decrease
              left to right. */}
          {tanPts.map(x=>{
            const y=f(x), slope=fp(x), dx=0.7
            const x0=x-dx, x1=x+dx
            const y0=y+slope*(x0-x), y1=y+slope*(x1-x)
            if(sy(y)<8||sy(y)>H-10) return null
            return <g key={x}>
              <line x1={sx(x0)} y1={sy(y0)} x2={sx(x1)} y2={sy(y1)}
                stroke={dark?"rgba(255,255,255,0.55)":"rgba(0,0,0,0.35)"}
                strokeWidth={1.8} strokeLinecap="round"/>
              <circle cx={sx(x)} cy={sy(y)} r={5} fill={activeCol}
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
              {/* The call below asks the reader to read these three numbers
                  left to right, so they are not the smallest live values on
                  the slide. */}
              <text x={sx(x)} y={sy(y)-14} fontSize={17} fontFamily="DM Mono"
                fill={activeCol} fontWeight={700} textAnchor="middle">
                {slope===0?"0":`${slope>0?"+":""}${slope.toFixed(1)}`}
              </text>
            </g>
          })}
          {/* This arrow answers the first call in two characters, so it
              waits for the call. */}
          {called&&<text x={sx(isUp?-1.75:1.55)} y={sy(0.5)}
            fontSize={13} fontFamily="Fraunces,serif" fill={dark?"rgba(255,255,255,0.6)":"rgba(0,0,0,0.45)"}
            fontStyle="italic">
            {isUp?"slopes ↗":"slopes ↘"}
          </text>}
        </svg>
      </motion.div>

      {/* The insight reads the three slopes, calls them increasing and prints
          the sign of f'', which is both calls and their reasoning, so it is
          the reward for making them and not the preamble. */}
      {called&&<motion.div key={view+"i"} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        style={{padding:"0.85rem 1.2rem",
          background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
          borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
        {/* What is left here is the part only this block does: the arithmetic
            from f' to f'', which is what changes when the shape is flipped.
            Reading the three printed slopes back and calling them increasing
            or decreasing is the reader's own first call, marked right or
            wrong a few inches below. */}
        {isUp
          ?<>Bowl. f′ = 2x, so f″ = d/dx[2x] = <strong style={{color:"#2878d8"}}>+2</strong>, the same positive number at every x. A minimum candidate.</>
          :<>Hill. f′ = −2x, so f″ = d/dx[−2x] = <strong style={{color:"#c03050"}}>−2</strong>, the same negative number at every x. A maximum candidate.</>}
      </motion.div>}
    </motion.div>

    {/* The call. Everything it asks about is printed on the plot above it,
        and nothing that answers it is. */}
    <CallIt dark={dark} accent="#2878d8" rows={callRows} committed={called}
      cta="Commit and unlock the flip"
      onCommit={h=>{setHits(h);setCalled(true);tally.mark("callit", h.every(Boolean));playSound(h.every(Boolean)?"discover":"wrong")}}/>
    {called&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{borderRadius:14,padding:"1rem 1.15rem",marginBottom:"0.9rem",
        border:"2px solid #2878d8",background:dark?"rgba(40,120,216,0.12)":"rgba(40,120,216,0.07)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:"#2878d8",marginBottom:"0.45rem"}}>
        {hits.every(Boolean)?"Both calls stand":hits.some(Boolean)?"One of the two stands":"Neither call stands"}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
        Every slope on the left arm is negative, and they are increasing the whole way down.
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72}}>
        −2.4, then −1, then 0 is a climb, even though not one of those numbers is positive. f″ reads
        the direction that list is travelling and never the sign of the numbers in it, so a curve can
        be falling and be <strong style={{color:"#2878d8"}}>concave up</strong> at the same moment:
        this bowl has f″ &gt; 0 on both arms, not only on the half that goes uphill. Which is exactly
        why f′ can never classify a critical point on its own. It is busy saying where the curve is
        heading, and the classification lives in how that heading is changing.
      </div>
    </motion.div>}

    {/* Inflection note */}
    {/* Four beats, one card each: the definition as a lead line, then the
        case and the disclaimer. Run together as one flat paragraph at a
        single size and colour they read as one. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35}}
      style={{padding:"1rem 1.15rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
        border:`1.5px solid ${pal.sand}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
        Inflection point
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.65rem"}}>
        Where <span style={{color:pal.sandT}}>f″ changes sign</span>, the curve switches from bowl
        to hill, or the other way round.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(212px,1fr))",gap:"0.6rem"}}>
        <div style={{borderRadius:11,padding:"0.75rem 0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,
            color:pal.sandT,marginBottom:"0.25rem"}}>f(x) = x³</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
            f″ = 6x, which changes sign at <b style={{color:pal.sandT}}>x = 0</b>.
          </div>
        </div>
        <div style={{borderRadius:11,padding:"0.75rem 0.9rem",
          border:`2px solid ${pal.ink2}66`,background:dark?"rgba(255,255,255,0.035)":"rgba(0,0,0,0.022)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,
            color:pal.ink2,marginBottom:"0.25rem"}}>Neither max nor min</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
            Just a change of mood, not a peak and not a valley.
          </div>
        </div>
      </div>
    </motion.div>

    {/* `listen`: the slide says in so many words that f'' = 0 is the only
        case where the test goes quiet, and "cannot determine" is on
        offer. */}
    <MCQ dark={dark} topic="Classifying with f″" flavour="listen"
      bridge="The toggle showed slopes climbing through a bowl and falling over a hill, with a number on every tangent. The same reading of f″ now has to come out of one substitution."
      accent={pal.sand}
      coachTip="A flat tangent is common to peaks, valleys and inflections alike, so f′(0) = 0 sorts nothing on its own. The sorting is done by the other expression."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
          {["f(x) = x⁴ − 4x²","f′(0) = 0","f″(x) = 12x² − 8"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.32rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          The slope is flat at the origin. So what <b style={{color:pal.sandT}}>is</b> x = 0?
        </div>
      </>}
      options={["Local maximum","Local minimum","Inflection point","Cannot determine"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="f″(0) = 12·0² − 8 = −8"
          caption={<>Negative, so the slope is falling as it passes through zero: positive just before the
            origin, negative just after, which is a peak. Local <strong>maximum</strong>.</>}/>
        <ExNote dark={dark} accent={pal.sand} label="When the test stays silent">
          The "cannot determine" option would be right only if f″(0) had come out <strong>0</strong>, and it did not.
        </ExNote>
      </>}
      takeaway={<>The second derivative test is decisive exactly when f″ is nonzero at the critical point, and silent when it is zero. Knowing which case you are in is half of using it.</>}
      hint="Put x = 0 into f″ and read only the sign of what comes out. Then ask what that sign says about which way the slope is travelling as it passes through zero, and what shape a curve needs for that to happen."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        f″(0)=−8&lt;0 → concave down → local maximum. One substitution, and the sign settles it.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="f″>0 → min (bowl) · f″<0 → max (hill) · f″=0 → investigate"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Deriv_S6({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0) // 0=why, 1=key idea, 2=worked, 3=circle
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=280, H=190
  const cx=138, cy=95, r=74
  const px=cx+Math.round(3/5*74), py=cy-Math.round(4/5*74)

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every y secretly depends on x, and the chain rule does the rest." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Implicit Differentiation</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.8rem",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        When you can't isolate y, differentiate anyway.
      </div>
      {/* The equation this whole slide is about, at hero size, with the
          troublesome y picked out in its own colour. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
        fontWeight:800,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",
        marginBottom:"0.25rem"}}>
        x² + <span style={{color:pal.warmT}}>y</span>² = 25
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
        fontWeight:600,color:pal.ink2,marginBottom:"0.9rem"}}>
        Nowhere in there is y written as a function of x. That turns out not to matter.
      </div>
    </motion.div>

    {/* ── Phase 0: WHY does this even work? ─────────────────────────── */}
    {phase===0&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div style={{background:dark?"#0e1218":"#1a2438",padding:"1rem 1.3rem"}}>
            {/* The load-bearing idea is the equals sign, and it fits in one
                sentence, so it leads. Opening on the obstacle and working it
                in full, a circle is not a function, one x gives two y values,
                here is the top half, here is the bottom half, and only then
                that none of it is needed, teaches the detour before the idea.
                The two halves survive as the thing that gets skipped. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:"rgba(255,255,255,0.9)",fontWeight:700,marginBottom:"0.5rem"}}>
              Here is the bit nobody says out loud:
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:"rgba(255,255,255,0.65)",lineHeight:1.8}}>
              At every point on that circle, x²+y² and 25 are <b style={{color:"#fff"}}>the same
              number</b>. Two things that are equal all the way along cannot be changing at
              different rates. So you can differentiate both sides, and nothing in that sentence
              ever asked for y on its own.
            </div>
          </div>
          <div style={{background:dark?"rgba(10,18,30,0.5)":"rgba(230,238,255,0.95)",
            padding:"0.85rem 1.3rem",borderTop:"1px solid rgba(100,130,255,0.15)",
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
            Which is a relief, because a circle is not a function: one x gives two y values, so
            y=f(x) is not available. The usual escape is to cut it in half and carry two formulas,
            y=√(25−x²) for the top and y=−√(25−x²) for the bottom.
            <br/><br/>
            <strong style={{color:pal.warmT}}>You do not have to.</strong>{" "}
            Differentiate x²+y²=25 exactly as written, secretly pretending y is whichever half you
            are standing on, and one formula covers the whole circle.
          </div>
        </div>
        <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
          onClick={()=>setPhase(1)}
          style={{background:pal.warm,border:"none",borderRadius:11,
            padding:"0.7rem 1.5rem",color:"#fff",fontSize:"1rem",
            fontWeight:700,cursor:"pointer",
            boxShadow:`0 4px 16px ${pal.warm}44`}}>
          The key idea →
        </motion.button>
      </motion.div>
    )}

    {/* ── Phase 1: THE KEY IDEA, chain rule on y ─────────────────────── */}
    {phase===1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div style={{background:dark?"#100e04":"#1e1c08",padding:"1rem 1.3rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:"rgba(255,255,255,0.9)",fontWeight:700,marginBottom:"0.7rem"}}>
              Here is the bit that got me:
            </div>
            {/* The one object this slide exists to teach is at hero size,
                with the factor the chain rule adds picked out on its own. At
                body size it sits smaller than the sentence explaining it,
                under a header calling it "the one thing to understand". */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.85rem,7.4vw,2.4rem)",
              fontWeight:800,color:pal.warmT,marginBottom:"0.55rem",lineHeight:1.25,
              letterSpacing:"-0.015em"}}>
              d/dx[y²] = 2y · <span style={{color:"#fff"}}>dy/dx</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:"rgba(255,255,255,0.75)",lineHeight:1.75}}>
              Why? Because y depends on x. y² is really <b style={{color:"#fff"}}>[y(x)]²</b>, a
              composite function. Chain rule: outer derivative times inner derivative ={" "}
              <b style={{color:"#fff"}}>2y · (dy/dx)</b>.
            </div>
            {/* A line on when to reach for this. The reason implicit
                differentiation matters is not that isolating y is tedious: it
                is that for most equations it is impossible, and for many of
                the rest it splits one curve into two functions. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:"rgba(255,255,255,0.6)",lineHeight:1.7,marginTop:"0.5rem"}}>
              Reach for it whenever y refuses to come out on its own, which is most of the time
              once an equation has more than a couple of terms. Even here, where you could solve
              for y, doing so would split one circle into two separate square-root functions.
              Differentiating implicitly keeps it as one curve, and one formula.
            </div>
          </div>
          <div style={{background:dark?"rgba(20,18,4,0.5)":"rgba(255,248,220,0.95)",
            padding:"0.85rem 1.3rem",borderTop:`1px solid ${pal.warm}25`,
            display:"flex",flexDirection:"column",gap:"0.6rem"}}>
            {[
              {ex:"d/dx[x²]",res:"= 2x",note:"x is the variable: plain power rule"},
              {ex:"d/dx[y²]",res:"= 2y·(dy/dx)",note:"y depends on x: chain rule adds dy/dx"},
              {ex:"d/dx[25]",res:"= 0",note:"a constant, so zero"},
            ].map(({ex,res,note})=>(
              <div key={ex} style={{display:"grid",
                gridTemplateColumns:"120px 120px 1fr",
                alignItems:"baseline",gap:"0.5rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                  color:pal.warmT,fontWeight:700}}>{ex}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                  color:pal.sageT,fontWeight:700}}>{res}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink2,lineHeight:1.4}}>{note}</span>
              </div>
            ))}
          </div>
        </div>
        <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
          onClick={()=>setPhase(2)}
          style={{background:pal.sage,border:"none",borderRadius:11,
            padding:"0.7rem 1.5rem",color:"#fff",fontSize:"1rem",
            fontWeight:700,cursor:"pointer",
            boxShadow:`0 4px 16px ${pal.sage}44`}}>
          See it applied →
        </motion.button>
      </motion.div>
    )}

    {/* ── Phase 2: WORKED EXAMPLE, concise and visual ────────────────── */}
    {phase===2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div style={{background:dark?"#0e1008":"#f0f4e8",padding:"0.85rem 1.3rem",
            borderBottom:`1px solid ${pal.bdr}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.45rem",color:pal.ink,fontWeight:800,
            letterSpacing:"-0.01em"}}>
            Find dy/dx for x²+y²=25
          </div>
          <div style={{padding:"1rem 1.3rem",
            display:"flex",flexDirection:"column",gap:"0.7rem"}}>
            {[
              {step:"Differentiate both sides:",
               math:"2x + 2y·(dy/dx) = 0",
               note:"The dy/dx appears automatically on the y² term, and that is the whole method."},
              {step:"Isolate dy/dx:",
               math:"dy/dx = −x / y",
               note:"Solve algebraically. Done. One formula for the entire circle."},
              {step:"At (3, 4):",
               math:"dy/dx = −3/4",
               note:"Slope −3/4: the tangent at (3,4) tips downward, exactly as the circle's geometry demands."},
            ].map(({step,math,note},i)=>(
              <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                transition={{delay:i*0.1}}
                style={{padding:"0.75rem 0.9rem",borderRadius:10,
                  background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                  border:`1px solid ${pal.bdr}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
                  letterSpacing:"0.06em",textTransform:"uppercase",
                  color:pal.ink2,marginBottom:"0.3rem"}}>{step}</div>
                {/* The algebra is the object of each step, so it is set above
                    the note explaining it. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                  color:pal.warmT,fontWeight:800,marginBottom:"0.35rem",lineHeight:1.35}}>{math}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                  color:pal.ink2,lineHeight:1.5}}>{note}</div>
              </motion.div>
            ))}
          </div>
        </div>
        <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
          onClick={()=>setPhase(3)}
          style={{background:"#7050d0",border:"none",borderRadius:11,
            padding:"0.7rem 1.5rem",color:"#fff",fontSize:"1rem",
            fontWeight:700,cursor:"pointer",
            boxShadow:"0 4px 16px rgba(112,80,208,0.4)"}}>
          See it on the circle →
        </motion.button>
      </motion.div>
    )}

    {/* ── Phase 3: CIRCLE SVG + question ────────────────────────────── */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div style={{background:dark?"#0e1220":"#1a2438",
            padding:"0.7rem 1.1rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",lineHeight:1.5,
            color:"rgba(255,255,255,0.82)",fontWeight:700}}>
            x²+y²=25 · dy/dx=−x/y · tangent at (3,4): slope=−¾
          </div>
          <div style={{background:dark?"#0e1220":"#f0f4fc"}}>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              {[-4,-2,0,2,4].map(v=>[
                <line key={`vx${v}`} x1={cx+v/5*r} y1={15} x2={cx+v/5*r} y2={H-15}
                  stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
                <line key={`hy${v}`} x1={15} y1={cy+v/5*r} x2={W-15} y2={cy+v/5*r}
                  stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
              ])}
              <line x1={cx} y1={15} x2={cx} y2={H-15} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
              <line x1={15} y1={cy} x2={W-15} y2={cy} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
              {[[-5,0],[5,0],[0,-5],[0,5]].map(([x,y])=>(
                <text key={`${x}${y}`}
                  x={cx+x/5*r+(x!==0?5:0)} y={cy-y/5*r+(y!==0?-6:15)}
                  fontSize={12} fontFamily="DM Mono"
                  fill={dark?"#8a7a58":"#8a7a60"} textAnchor="middle">
                  {x!==0?x:y}
                </text>
              ))}
              <circle cx={cx} cy={cy} r={r} fill="none" stroke={pal.warm} strokeWidth={2.8}/>
              <line x1={cx} y1={cy} x2={px} y2={py}
                stroke={dark?"rgba(255,255,255,0.18)":"rgba(0,0,0,0.15)"}
                strokeWidth={1.5} strokeDasharray="4,3"/>
              {/* Screen y points down, so these endpoints, down to the right,
                  are the slope of -3/4 that the label beside the line, the
                  header strip above it and the worked example one phase back
                  all state. Running from (px-48, py+36) to (px+48, py-36)
                  rises to the right on screen, which is +3/4, and the drawing
                  is the thing a reader believes. The 44 keeps the upper end
                  inside the viewBox. */}
              <line x1={px-44} y1={py-33} x2={px+44} y2={py+33}
                stroke="rgba(112,80,208,0.9)" strokeWidth={2.8} strokeLinecap="round"/>
              <circle cx={px} cy={py} r={8}
                fill={pal.sand} stroke={dark?"#0e1220":"#f0f4fc"} strokeWidth={2.5}/>
              <text x={px+12} y={py-12} fontSize={13} fontFamily="DM Mono"
                fill={pal.sand} fontWeight={700}>(3, 4)</text>
              {/* Kept inside the viewBox on purpose: do not move this label
                  back out to the right. It follows the tangent to its lower
                  end. */}
              <text x={px+46} y={py+46} textAnchor="end" fontSize={13} fontFamily="Fraunces,serif"
                fill="rgba(112,80,208,0.9)" fontWeight={700}>slope = −¾</text>
              {/* Once the answer is earned, the point and its flat tangent
                  are drawn on the circle and stay there, rather than the
                  answer arriving only as a sentence. */}
              {ok&&<g>
                <motion.line x1={cx-34} y1={cy-r} x2={cx+34} y2={cy-r}
                  stroke={pal.sage} strokeWidth={2.8} strokeLinecap="round"
                  initial={{opacity:0}} animate={{opacity:1}}/>
                <circle cx={cx} cy={cy-r} r={7} fill={pal.sage}
                  stroke={dark?"#0e1220":"#f0f4fc"} strokeWidth={2.5}/>
                <text x={cx+40} y={cy-r+5} fontSize={13} fontFamily="DM Mono"
                  fill={pal.sage} fontWeight={700}>slope = 0</text>
              </g>}
            </svg>
          </div>
        </div>
      </motion.div>
    )}

    {phase>=3&&<>
      {/* `predict`: the flat tangent at the top of the circle is drawn on the
          SVG above only once this is answered, so the call really does come
          before the reveal. */}
      <MCQ dark={dark} topic="Reading dy/dx off a circle" flavour="predict"
        bridge="The worked example tipped the tangent downward at (3, 4) and the picture agreed. The top of the circle is the one place where your eye can settle the matter before the formula does."
        accent={pal.warm}
        coachTip="The letters in −x/y are not interchangeable: x is the horizontal coordinate and y the vertical one, and here the two could hardly be further apart in value."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.2,marginBottom:"0.35rem"}}>
            x² + y² = 25 &nbsp;→&nbsp; dy/dx = −x/y
          </div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            What is the slope at <b style={{color:pal.warmT}}>(0, 5)</b>, the very top?
          </div>
        </>}
        options={["0: horizontal tangent","−5/0: undefined","5","1"]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={pal.warm} steps={[
            <>Substituting gives dy/dx = −x/y = <strong>−0/5 = 0</strong>.</>,
            <>Zero on top, not zero underneath, so the slope is <strong>flat</strong> rather than undefined.</>,
            <>And it has to be: balance a ruler on top of a ball and it lies level.</>,
          ]}/>
          <ExNote dark={dark} accent={pal.warm} label="Where the other answer lives">
            <strong>−5/0</strong> is what you get by swapping x and y, and that answer belongs to (5, 0),
            the side of the circle, where the tangent really is vertical.
          </ExNote>
        </>}
        takeaway={<>A formula for dy/dx in terms of both x and y is not a failure to finish the algebra. It is more useful than y′ in terms of x alone here, because a circle has two y values above most x, and this one expression covers both.</>}
        hint="A fraction can be zero or it can be undefined, and those are opposite answers. Work out which part of −x/y actually turns out to be zero at this point, and that settles which of the two you have."
        onAnswer={v=>{if(v){setAns(true)}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
          dy/dx=0 at the top, so the tangent is flat. The formula dy/dx=−x/y encodes the entire circle's geometry in one expression.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Implicit: d/dx[y²]=2y·(dy/dx), chain rule on a hidden function"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
    </>}
  </>
}


function Deriv_S7({next,dark}){
  const pal=P(dark)
  const[t,setT]=useState(0)
  const[playing,setPlaying]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  // The rate question only appears once the triangle is solved. Mounting both
  // from the start puts the second one's chips, which print "y = 8", three
  // centimetres below the first question they answer. S4 uses the same gate
  // on its own two-parter.
  const[step1Ok,setStep1Ok]=useState(false)
  // The two questions below are both mounted at once and answered in
  // sequence, so they share one anti-repeat memory for Pi's reaction lines.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])
  useEffect(()=>{
    if(!playing)return
    let elapsed=t
    const id=setInterval(()=>{
      elapsed+=0.15
      if(elapsed>=6){setPlaying(false);elapsed=6}
      setT(elapsed)
    },50)
    return()=>clearInterval(id)
  },[playing])

  // Ladder: foot at x, top at y, x²+y²=100
  // x increases at dx/dt=0.5 m/s starting from x=3
  const x0=3
  const x=Math.min(x0+0.5*t, 9.5)
  const y=Math.sqrt(Math.max(0,100-x*x))
  const dydt=-x*0.5/Math.max(y,0.01)

  const W=280,H=220
  const sc=v=>v/10*(W-40)
  const groundY=H-30

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The ladder's length never changes, so differentiating in time hands you every rate at once." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Related Rates</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        Two things moving at once, and one equation tying them together.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.8rem",fontWeight:800,
        color:pal.warmT,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Differentiate with respect to time.
      </div>
      {/* The question is the hero, the setup and the method are one card
          each, and the instruction is a pill on the control itself, rather
          than one paragraph carrying all four. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
        fontWeight:800,color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.7rem"}}>
        How fast is the <span style={{color:pal.sandT}}>top</span> falling?
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.8rem"}}>
        {[
          {icon:"🪜",col:pal.sage,head:"The setup",
           body:<>A 10 m ladder on a wall. The foot slides out at <strong style={{color:pal.sageT}}>0.5 m/s</strong>.</>},
          {icon:"⏱",col:pal.warm,head:"The move",
           body:<>x²+y²=100 holds at every instant, and both x and y move. Differentiate in <em>time</em> and the rates appear as dx/dt and dy/dt.</>},
        ].map(({icon,col,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.35rem"}}>
              <span style={{fontSize:"1.2rem"}}>{icon}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                letterSpacing:"0.09em",textTransform:"uppercase",color:col}}>{head}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>{body}</div>
          </div>
        ))}
      </div>
      {t===0&&!playing&&<DoPill dark={dark} color={pal.sage} cue="▶">Slide the ladder</DoPill>}
    </motion.div>

    {/* Animated ladder SVG */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
          color:pal.ink2,fontWeight:700}}>x²+y²=100 · dx/dt=0.5 m/s</span>
        <div style={{display:"flex",gap:"0.5rem"}}>
          {!playing&&t<6&&<motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            animate={{boxShadow:[`0 0 0 0 ${pal.sage}00`,`0 0 0 8px ${pal.sage}33`,`0 0 0 0 ${pal.sage}00`]}}
            transition={{boxShadow:{duration:2,repeat:Infinity,ease:"easeInOut"}}}
            onClick={()=>setPlaying(true)}
            style={{background:pal.sage,border:"none",borderRadius:8,padding:"0.4rem 1rem",
              color:"#fff",fontSize:"0.95rem",fontWeight:800,cursor:"pointer"}}>
            {/* The label says what the press is for, matching the pill above
                it. "Animate" names what the code does. */}
            ▶ Slide the ladder
          </motion.button>}
          {(playing||t>0)&&<button onClick={()=>{setPlaying(false);setT(0)}}
            style={{background:"none",border:`1px solid ${pal.bdr}`,borderRadius:8,
              padding:"0.35rem 0.7rem",color:pal.ink2,fontSize:"0.82rem",cursor:"pointer"}}>
            Reset
          </button>}
        </div>
      </div>
      <div style={{background:dark?"#0e1008":"#f4f8f0"}}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Ground */}
        <line x1={20} y1={groundY} x2={W-20} y2={groundY}
          stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={2}/>
        {/* Wall */}
        <line x1={20} y1={20} x2={20} y2={groundY}
          stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={2}/>
        {/* Ladder */}
        <motion.line
 initial={{x1:20+sc(x),y1:groundY,x2:20,y2:groundY-sc(y)}}          x1={20+sc(x)} y1={groundY}
          x2={20} y2={groundY-sc(y)}
          stroke={pal.warm} strokeWidth={5} strokeLinecap="round"
          animate={{x1:20+sc(x),y1:groundY,x2:20,y2:groundY-sc(y)}}
          transition={{duration:0.05}}/>
        {/* x dimension */}
        <motion.line initial={{x2:20+sc(x)}} x1={20} y1={groundY+18} x2={20+sc(x)} y2={groundY+18}
          stroke={pal.sage} strokeWidth={1.5}
          animate={{x2:20+sc(x)}} transition={{duration:0.05}}/>
        {/* These two are the live values the whole animation exists to
            produce, so neither is set at label size. */}
        <motion.text x={20+sc(x)/2} y={groundY+31} fontSize={17} fontFamily="DM Mono"
          fill={pal.sage} fontWeight={700} textAnchor="middle"
          animate={{x:20+sc(x)/2}} transition={{duration:0.05}}>
          x={x.toFixed(2)}m
        </motion.text>
        {/* y dimension */}
        <motion.line initial={{y2:groundY-sc(y)}} x1={6} y1={groundY} x2={6} y2={groundY-sc(y)}
          stroke={pal.sand} strokeWidth={1.5}
          animate={{y2:groundY-sc(y)}} transition={{duration:0.05}}/>
        <motion.text x={14} y={groundY-sc(y)/2} fontSize={17} fontFamily="DM Mono"
          fill={pal.sand} fontWeight={700}
          animate={{y:groundY-sc(y)/2}} transition={{duration:0.05}}>
          y={y.toFixed(2)}
        </motion.text>
        {/* Hypotenuse label */}
        <text x={20+sc(x)/2+14} y={groundY-sc(y)/2-4} fontSize={14}
          fontFamily="Fraunces,serif" fill={pal.warm} fontWeight={700}>10m</text>
      </svg>
      </div>

      {/* Live rates */}
      <div style={{padding:"0.8rem 1.1rem",borderTop:`1px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
        <div style={{padding:"0.6rem 0.8rem",borderRadius:10,textAlign:"center",
          background:dark?`${pal.sage}18`:`${pal.sage}08`,border:`1.5px solid ${pal.sage}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem"}}>dx/dt (given)</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
            color:pal.sageT,fontWeight:800}}>+0.50 m/s</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:pal.ink2,marginTop:"0.15rem"}}>constant, by assumption</div>
        </div>
        {/* The height this card reports the rate of is the sand bar up the
            wall, so the card reads in sand and the pairing works by colour
            alone. Warm on that picture is the ladder itself. */}
        <div style={{padding:"0.6rem 0.8rem",borderRadius:10,textAlign:"center",
          background:dark?`${pal.sand}18`:`${pal.sand}08`,border:`1.5px solid ${pal.sand}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
            color:pal.sandT,fontWeight:700,marginBottom:"0.2rem"}}>dy/dt (found)</div>
          <motion.div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
            color:pal.sandT,fontWeight:800}}
            animate={{opacity:1}} transition={{duration:0.05}}>
            {dydt.toFixed(3)} m/s
          </motion.div>
          {/* The formula stays live next to the picture instead of being
              quoted once in the method box below. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
            color:pal.ink2,marginTop:"0.18rem"}}>
            = −{x.toFixed(2)}·0.5 / {y.toFixed(2)}
          </div>
        </div>
      </div>
    </motion.div>

    {/* The algebra */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem"}}>
      <div style={{background:pal.sand,padding:"0.7rem 1.1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:"#fff",fontWeight:700}}>
          The method
        </div>
      </div>
      <div style={{background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
        padding:"0.9rem 1.1rem",border:`1.5px solid ${pal.sand}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          ["Start:","x² + y² = 100"],
          ["Differentiate (time):","2x(dx/dt) + 2y(dy/dt) = 0"],
          ["Solve for dy/dt:","dy/dt = −x(dx/dt) / y"],
          // The last row reads the formula, which is what the closing ExNote
          // cashes in and the numbers alone never say. Working "At x=6, y=8,
          // dx/dt=0.5: dy/dt = -6*0.5/8 = -0.375 m/s" here prints both
          // questions in the box directly below it, and the live panel above
          // computes exactly that at every frame.
          ["Read it:","the top's speed = the foot's speed × (x / y)"],
        ].map(([l,r])=>(
          <div key={l} style={{display:"flex",gap:"0.8rem",alignItems:"baseline"}}>
            {/* This is the derivation the whole slide turns on, so both
                columns are set above caption size. */}
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
              color:pal.ink2,minWidth:172,flexShrink:0,lineHeight:1.5}}>{l}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.22rem",
              color:pal.sandT,fontWeight:700,lineHeight:1.5}}>{r}</span>
          </div>
        ))}
      </div>
    </motion.div>

    <div style={{background:pal.bg2,border:`1px solid ${pal.bdr}`,borderRadius:12,
      padding:"1.2rem 1.4rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",letterSpacing:"0.2em",
        textTransform:"uppercase",color:pal.sandT,marginBottom:"0.8rem"}}>Your turn: two steps</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.9rem"}}>
        x²+y²=100 · dx/dt=0.5 m/s · at the moment x=6m:
      </div>
      {/* The options here are three genuine misconceptions: subtracting
          instead of using squares, forgetting the square root, and adding the
          squares instead of subtracting. The earlier set, ["y = 8", "y = √64
          = 8 ✓ (the same thing said twice)", "y = 6", "y = √136"], had TWO
          correct options and one of them announced itself as correct in its
          own label. The topic names the subject rather than a position in a
          sequence. */}
      {/* `work`: the frozen triangle, which is the part of related rates that
          is not calculus at all. */}
      <MCQ dark={dark} topic="The geometry at this instant" accent={pal.sage} flavour="work"
        bridge="That animation has been solving the same triangle for you at every frame, which is why y kept a decimal on it. Stop the ladder at x = 6 and do that bit yourself."
        correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
        coachTip="This part has no calculus in it at all. It is Pythagoras on the triangle at one frozen moment, and the rates come afterwards."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.25,marginBottom:"0.35rem"}}>x² + y² = 100, &nbsp; x = 6</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            How high up the wall is the <b style={{color:pal.sageT}}>top</b> right now?
          </div>
        </>}
        options={["y = 8","y = 94","y = 64","y = √136"]}
        correct={0}
        explanation={<>
          36 + y² = 100, so y² = <strong>64</strong> and y = <strong>8</strong>. Each wrong option gets exactly one move wrong.
          <ExFacts dark={dark} accent={pal.sage} items={[
            { term:"94", does:"Never squared", note:"subtracted 6 instead of 6²" },
            { term:"64", does:"Stopped at y²", note:"the square root never happened" },
            { term:"√136", does:"Added the squares", note:"where this equation subtracts them" },
          ]}/>
        </>}
        takeaway={<>Every related-rates problem has a frozen geometric moment underneath it. Solve that with ordinary algebra first, because the rate equation needs those numbers before it can say anything.</>}
        hint="Every wrong option below is one slip away from right. Before you pick, write down for yourself what gets squared, what gets subtracted from what, and whether a square root is still owed at the end."
        onAnswer={v=>{if(v)setStep1Ok(true)}}
      />
      {/* `last`: the closing question on related rates, and the one that
          turns the frozen triangle into an actual rate. */}
      {step1Ok&&<MCQ dark={dark} topic="Turning one rate into another" accent={pal.sage} flavour="last"
        bridge="The triangle at that instant is solved and the rate formula squeezed out of the equation, so every letter in it already has a number attached. Nothing further needs differentiating."
        correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
        coachTip="dy/dt is tied to dx/dt through the ratio of x to y, and that ratio shifts as the ladder slides. A steady speed at the foot does not give the top one."
        q={<>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
            {["x = 6","y = 8","dx/dt = 0.5 m/s"].map(t=>(
              <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
            ))}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.4,marginBottom:"0.35rem"}}>dy/dt = −x·(dx/dt)/y</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            How fast is the top <b style={{color:pal.sageT}}>sliding down</b>?
          </div>
        </>}
        options={["−0.375 m/s","−0.5 m/s","−0.75 m/s","0.375 m/s"]}
        correct={0}
        explanation={<>
          <ExFormula dark={dark} accent={pal.sage} formula="dy/dt = −6 · 0.5 / 8 = −0.375 m/s"
            caption={<>The minus sign is the top falling, and it is not something you attach by hand: it came
              out of differentiating the equation.</>}/>
          {/* The last sentence is the one reading that makes a reader look at
              the fraction again, so the note does not stop short of it. */}
          <ExNote dark={dark} accent={pal.sage} label="Notice the shape of that fraction">
            As x grows and y shrinks, the same steady foot speed produces a bigger and bigger dy/dt,
            which is why a ladder slips slowly and then all at once. Take y all the way down and the
            fraction promises a top coming off the wall faster than anything can move. At that point
            the equation has stopped describing a ladder, and it is still the same equation.
          </ExNote>
        </>}
        takeaway={<>Two rates linked by a fixed equation are almost never in a fixed ratio. The ratio itself depends on where you are, which is the whole reason related rates needs calculus rather than proportions.</>}
        hint="Three numbers are on the chips and three slots are in the formula. Decide which of x, y and dx/dt each number belongs to before you substitute, because two of them are lengths and only one of them is a speed."
        onAnswer={v=>{if(v){setAns(true)}}}
      />}
    </div>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        −0.375 m/s. As x grows, y shrinks faster. Watch the animation: near the end the top drops in a hurry. One equation, and it hands you the other rate.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Related rates: differentiate the equation · solve for the unknown rate"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S8: Applications and L'Hôpital ───────────────────────────────────────────
function Deriv_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const apps=[
    {
      icon:"🚀",col:"#d04808",
      label:"Physics",
      title:"Velocity and acceleration",
      body:<>If position is s(t), then velocity is <strong style={{color:"#d04808"}}>s′(t)</strong> and
        acceleration is <strong style={{color:"#d04808"}}>s″(t)</strong>.
        Every equation of motion in physics is a differential equation.
        Newton's F=ma is really F=m·s″(t).</>,
    },
    {
      icon:"📈",col:pal.sage,
      label:"Economics",
      title:"Marginal cost and revenue",
      body:<>Marginal cost = derivative of total cost with respect to quantity.
        <strong style={{color:pal.sageT}}> C′(q)</strong> tells you the cost of producing one more unit.
        Profit is maximised where marginal revenue equals marginal cost: <strong style={{color:pal.sageT}}>R′(q)=C′(q)</strong>.</>,
    },
    {
      icon:"🧠",col:"#7050d0",
      label:"Machine learning",
      title:"Gradient descent",
      body:<>Training a neural network means minimising a loss function L(w).
        The derivative <strong style={{color:"#7050d0"}}>∂L/∂w</strong> tells you which direction increases L.
        Move opposite that direction. Repeat millions of times.
        Every AI model you've ever used was trained using derivatives.</>,
    },
  ]
  // This list holds application domains only. The rule for 0/0 and infinity
  // over infinity is not one, so it does not sit beside physics, economics
  // and machine learning here. It has its own full card immediately below the
  // list, with the argument for why it works.

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One idea, three completely different worlds, and one rule for limits that read 0/0." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Applications & L’Hôpital</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        The same idea. Everywhere.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.8rem",fontWeight:800,
        color:pal.warmT,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Derivatives are quietly running the modern world.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
        Ask "how fast?" or "how much per extra unit?" and you have already asked
        for a derivative.
      </div>
      {/* Three separate historical beats, one line each, rather than running
          together inside one justified block. */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
        {[
          {icon:"🪐",text:"Newton predicted where the planets would be in 200 years."},
          {icon:"💰",text:"Economists find the price that maximises profit."},
          {icon:"🤖",text:"The model that autocompletes your sentences was trained on millions of derivatives per second."},
        ].map(({icon,text})=>(
          <div key={icon} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
            padding:"0.6rem 0.9rem",borderRadius:11,
            background:dark?"rgba(212,112,58,0.12)":"rgba(200,96,42,0.07)",
            borderLeft:`4px solid ${pal.warm}`}}>
            <span style={{fontSize:"1.25rem",flexShrink:0}}>{icon}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.6}}>{text}</span>
          </div>
        ))}
      </div>
      <DoPill dark={dark} color={pal.warm} cue="▾" center={false}>Open a world</DoPill>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {apps.map(({icon,col,label,title,body},i)=>(
        <motion.div key={label} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:13,overflow:"hidden",
            border:`2px solid ${picked===i?col:pal.bdr}`,
            boxShadow:picked===i?dark?`0 4px 20px ${col}44`:`0 4px 16px ${col}22`:"none",
            transition:"all 0.25s"}}>
          <button onClick={()=>setPicked(picked===i?null:i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              display:"flex",alignItems:"center",gap:"0.9rem",
              background:picked===i?dark?`${col}18`:`${col}09`:"transparent"}}>
            <span style={{fontSize:"1.6rem",flexShrink:0}}>{icon}</span>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
                color:col,fontWeight:800,marginBottom:"0.12rem",textTransform:"uppercase",
                letterSpacing:"0.08em"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
                color:picked===i?col:pal.ink,fontWeight:700}}>{title}</div>
            </div>
          </button>
          {picked===i&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`,
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.9}}>
              {body}
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* The final question of the whole Learn track needs the rule for 0/0,
        so the rule is taught here unconditionally rather than only inside one
        of four collapsed accordion cards above that a reader is free never to
        open. It gets the reason it works rather than just its statement: near
        a point where both functions vanish, each one is almost exactly its
        own tangent line, and the (x-a) those two tangents share cancels,
        leaving f'/g'. That argument is short, it is the real justification,
        and it stops the rule looking like a magic trick. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 6px 26px ${pal.sand}33`:`0 6px 20px ${pal.sand}1f`}}>
      <div style={{background:pal.sand,padding:"0.6rem 1.15rem",display:"flex",
        alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>L'Hôpital's rule</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
          color:"#fff",fontWeight:800}}>for 0/0 and ∞/∞ only</span>
      </div>
      <div style={{padding:"1rem 1.15rem",background:dark?`${pal.sand}12`:`${pal.sand}07`}}>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
          fontWeight:800,color:pal.sandT,lineHeight:1.3,letterSpacing:"-0.02em",
          marginBottom:"0.65rem"}}>
          lim f(x)/g(x) = lim f′(x)/g′(x)
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.6rem"}}>
          When a limit collapses to <span style={{color:pal.sandT}}>0/0</span>, compare how fast the
          two are collapsing.
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          0/0 is not a number, it is a <b style={{color:pal.sandT}}>tie</b>: both parts are
          vanishing and the answer depends entirely on which vanishes faster. Right near that
          point each function is almost exactly its own tangent line, so the ratio is roughly
          f′(a)(x−a) over g′(a)(x−a). The (x−a) is common to both and cancels, and what is left
          is <b style={{color:pal.sandT}}>f′(a)/g′(a)</b>. That is the whole rule: it is a race
          between two slopes.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              color:pal.sageT,marginBottom:"0.25rem"}}>Check first, then apply</div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
              Substitute and confirm you really get 0/0 or ∞/∞. On anything else the rule is
              simply false, and using it there will hand you a confident wrong answer.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              color:pal.warmT,marginBottom:"0.25rem"}}>Not the quotient rule</div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
              Top and bottom are differentiated <b style={{color:pal.warmT}}>separately</b>, each
              on its own. This is the single most common mistake with it.
            </div>
          </div>
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.72,marginTop:"0.65rem"}}>
          If the new fraction is still 0/0, you may run it again, as many times as it takes.
        </div>
      </div>
    </div>

    {/* `prove`: the card above argues the rule from cancelling tangent lines
        rather than asserting it. This is the learner cashing that argument
        rather than reciting the formula. */}
    <MCQ dark={dark} topic="A race between two slopes" flavour="prove"
      bridge="The card above did not just hand you the rule, it argued it: two things vanishing together, and the winner decided by slopes. Here is a race with a chain rule hiding in the favourite."
      accent={pal.sand}
      coachTip="Every move here you have already made on an earlier slide. The one new permission is to differentiate top and bottom apart from each other."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.2,marginBottom:"0.4rem"}}>lim<sub style={{fontSize:"0.95rem"}}>x→0</sub> sin(3x) / x</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Both parts go to zero. Which one goes <b style={{color:pal.sandT}}>faster</b>, and by how much?
        </div>
      </>}
      options={["3","1","0","sin(3)"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Substituting gives <strong>0/0</strong>, so the rule applies.</>,
          <>Differentiate each part separately: the top becomes <strong>3cos(3x)</strong>, where the 3 arrives from the chain rule, and the bottom becomes <strong>1</strong>.</>,
          <>At x = 0 that is 3·1/1 = <strong>3</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Read it as a race">
          Near zero, sin(3x) is shrinking three times as fast as x, so their ratio settles at 3.
          The distractor <strong>1</strong> is the answer to the version without the 3 inside, and forgetting
          that inner factor is the same chain-rule slip from earlier.
        </ExNote>
      </>}
      takeaway={<>The answer to a 0/0 limit is the ratio of the two slopes, so it is never automatically 0, 1 or infinity. Whatever the two functions are doing, this is always a comparison of speeds.</>}
      hint="Confirm the form first: put x = 0 into the top and into the bottom separately and read what each one hands back. Then notice that the top is one function wrapped inside another, so differentiating it is not a one-step job."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
        3. L'Hôpital turns an indeterminate form into a limit you can actually evaluate.
        That was the last tool in differential calculus, and you now have all of them.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="L'Hôpital: 0/0 or ∞/∞ → differentiate top and bottom separately"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2}} whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warm},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.15rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}55`,letterSpacing:"0.01em"}}>
        Go to Practice →
      </motion.button>
    </motion.div>}
  </>
}








function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.warm,content:({next,dark})=><Deriv_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Deriv_S2 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Deriv_S3 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Deriv_S4 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Deriv_S5 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Deriv_S6 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Deriv_S7 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark,onGoToPractice})=><Deriv_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function DerivativesModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Module skips its own Learn/Practice
  // intro for such a visit, so this component must not open its OWN landing
  // page offering the same two choices again: being sent somewhere and then
  // asked where to go is not a deep link.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0);const slides=buildSlides(darkMode)
  // `visited` tracks every slide index reached in this Learn session, and the
  // render below keeps each of those mounted permanently, hidden with
  // `display:none` when it is not the current one, so answered questions,
  // revealed hints and playground positions all sit exactly where they were
  // left. Giving the visible slide a `key={slide}` inside AnimatePresence
  // instead makes React unmount the whole subtree on every navigation and
  // rebuild a fresh one, with fresh useState everywhere, on return. A slide
  // never reached is still not mounted, so nothing narrates or plays a sound
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // The current slide is tracked here rather than in goNext alone. Extending
  // `visited` only in goNext leaves every other route in, Previous or
  // resuming a saved session at an index nobody walked to in THIS session,
  // moving `slide` to an index the render guard below still considers
  // unvisited, and the page comes back empty with only the header on it.
  // Doing it here covers every route in, including ones added later.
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
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
        <span style={{color:pal.warmT}}>dy</span><span style={{color:pal.ink}}>/</span><span style={{color:pal.sageT}}>dx</span>
      </div>
      <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 8 76 Q 55 76 75 40 Q 95 4 142 4" fill="none" stroke={pal.sand} strokeWidth={3}
          strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.1,ease:"easeInOut",delay:0.15}}/>
        <motion.line x1="35" y1="76" x2="115" y2="10" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:0.9,ease:"easeInOut",delay:0.9}}/>
        <circle cx="75" cy="40" r="4.5" fill={pal.warm}/>
      </svg>
    </div>

    <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,color:pal.ink,marginBottom:"0.6rem",lineHeight:1.2}}>The language of change.</h1>
    <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.9,marginBottom:"1.6rem",maxWidth:560}}>Speed is the derivative of position. Acceleration is the derivative of speed. Marginal cost, force, voltage, population growth: all derivatives. Once you see them, you see them everywhere.</p>

    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
      {[
        {icon:"🚗",label:"Speed & acceleration"},
        {icon:"📈",label:"Marginal cost"},
        {icon:"🚀",label:"Rocket trajectories"},
        {icon:"🦠",label:"Population growth"},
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
    <ChapterVoice n={21} dark={darkMode} style={{marginBottom:"1.8rem"}}
      first={<>A derivative is a question about right now: <b style={{color:pal.ink}}>how fast is this changing at this instant?</b> Everything else in the chapter exists because you cannot answer that with two measurements, and at a single instant you only have one.</>}/>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>{[{key:"learn",icon:"📐",label:"Learn",accent:pal.warm,desc:"From the definition through power rule, chain rule, optimisation, implicit differentiation, related rates, and L'Hôpital."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Fifteen questions, three lives, two hints. Correct answers in a row pull harder ones toward you."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div></motion.div>
  
  function goPrevOrExit(){
    stopSpeaking(); piSilence();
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
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.72rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div>
    {/* Every slide reached stays mounted here for the rest of the session,
        display:none when it is not the current one, instead of being swapped
        for a fresh instance on every navigation, so Previous returns the
        slide exactly as it was left. Framer Motion still plays each slide's
        enter animation, but only on a first real mount: flipping `display` on
        an already-mounted node never re-triggers initial to animate, so a
        revisit appears instantly, mid-progress, with no replayed intro and no
        replayed narration. */}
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
              <SlideScope id={"m21s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
