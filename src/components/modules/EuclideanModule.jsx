import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
// `coachSay` is deliberately not imported here: every slide narrates
// itself through its own SlideIntro, and this module fires no top-level
// ambient coach line of its own.
import { piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})

// ── playSound ─────────────────────────────────────────────────────────────────
// A fresh AudioContext per call is never closed, and one Learn pass through
// this module fires this well over forty times: four proof pieces, four
// construction moves, every pick on eight questions. Browsers cap live
// contexts per document, WebKit at four to six, and past the cap the
// constructor throws, the bare catch swallows it, and every sound in the
// module goes silent for the rest of the session with nothing in the
// console. One context, made on first use and reused, has none of that, and
// resuming it covers the autoplay policy that starts it suspended.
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



// ── Anti-repeat picker for coach lines. Pass a ref (useRef(-1)) local to
// the one call-site so the exact same line never lands twice in a row
// there. Mirrors QuadraticModule.jsx's randomVariant verbatim.
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Warm, varied correct-answer lines for Pi's in-box reaction: never the
// same literal sentence twice in a row at any one call-site.
const CORRECT_LINES = [
  "Yes. And Euclid got there with no algebra at all.",
  "That's the one. Same argument he wrote down, still standing.",
  "Right. The diagram was saying that the whole time.",
  "Got it. That one step props up about nine other proofs.",
  "Yes, and it holds for every shape of that kind. Every one.",
  "That's it. This is the bit I had to redraw four times before it stuck.",
  "Right. The picture showed you where to look, the logic made it certain.",
  "Yes. Two thousand years of people checking, and it has not budged.",
  "There it is. Nothing in that needed a ruler.",
  "That's it. He would have drawn that one in the sand and moved on.",
]
// Encouraging, never-scolding wrong-answer lines: a wrong pick is a
// normal step, not a failure.
const EUCL_WRONG_LINES = [
  "Nope. Go back to the diagram before the formula.",
  "Not that one. Something in the setup is the wrong way round.",
  "No. Ask which piece of the picture is doing the work.",
  "Not it. Pick again, nothing is lost.",
  "Not this one. Read the shape again, then choose.",
  "No. This is where reading a diagram fast catches people.",
  "Not quite. A step got skipped in there. Find which.",
  "No. Check what you were handed against what you were asked for.",
]

// Every question in this module opens with the same challenge banner, so
// the flavour is what keeps two in a row from looking identical: it
// declares what KIND of moment the question is. There is no pool of generic
// teases behind it. A pool is the dead spot, because a rolled line is about
// neither the question nor the postulate or theorem just shown. A challenge
// either carries a `bridge` written for that question, handing over from
// what the slide has just taught, or Pi says nothing at all.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// The banner every question in this module opens with: an icon, the words,
// the per-question topic as a filled pill, and a rule under them. All four
// come from the flavour, so the moment announces which kind of moment it
// is, and `flavour` defaults to "work" so a call site that passes none
// still renders.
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
      ?<div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      :<div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the test ABOVE the question, because the
// hand-over is about the postulate or theorem just read rather than about a
// question not yet reached. One voice per challenge: the hand-over earns it,
// and size 58 keeps it from dominating the block.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
    <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
  </div>
}

// The scoped `.mcq-explain strong` rule below turns every <strong> already
// authored into an explanation string into a monospace run tinted in ITS OWN
// inline colour, so computed values and punchlines pop out of the prose with
// no rewriting of content. A literal <style> element is the established
// pattern here; Coach.jsx does the same for its keyframes.
//
// The block is set at reading size, because the reader earned it by
// answering. The point leads, at heading size, right or wrong (see
// `Takeaway`); the working follows under a header that says what it is
// doing; and an emphasised value keeps its monospace and picks up a coloured
// rule underneath, so it stays inside the sentence that gives it meaning
// rather than being chopped out of it by a grey pill.
function ExplainPanel({dark,children}){
  const pal=P(dark)
  return <div className="mcq-explain">
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// `ExplainPanel` above separates the reaction from the reasoning and
// auto-highlights the computed values; this is the other half. The one
// generalisable sentence gets its own tinted strip, so it is never just the
// last clause of a paragraph. Used by `MCQ` below.
function Takeaway({dark,children}){
  const pal=P(dark)
  if(!children) return null
  // The point leads, at heading size, and it shows on a wrong answer too:
  // somebody who has just got it wrong is the reader who most needs the
  // point stated outright before the working explains where it comes from.
  return <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
    style={{padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
      border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
      letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
      The point
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
      fontWeight:700,color:pal.ink,lineHeight:1.5}}>{children}</div>
  </motion.div>
}

// The slide eyebrow lives here once rather than being repeated inline on
// every slide: a small coloured tick before the words is a graphic anchor
// that reads as "new section" before anything has been read, and the type is
// slightly larger and more widely tracked.
function SlideEyebrow({dark,color,children,upper}){
  const pal=P(dark)
  const col=color||pal.warm
  return <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:upper?"0.96rem":"1.07rem",fontWeight:700,
      color:col,letterSpacing:upper?"0.14em":"0.08em",
      textTransform:upper?"uppercase":"none"}}>{children}</div>
  </div>
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic but does NOT speak on mount. It waits silently for the
// reader's first interaction (pointerdown or scroll), speaks once, then gets
// out of the way, and it never gates the content below it. Copied
// near-verbatim from QuadraticModule.jsx's SlideIntro.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so Previous keeps the answers. This intro arms its
  // listener on `window`, which does not care which slide is on screen, so
  // the click that moves to the next slide is also a pointerdown for the
  // slide being left: that slide opens ITS intro while hidden, and its Coach
  // speaks with priority, which by design interrupts whatever else is
  // talking. Two guides then advance their beats against each other, each
  // killing the other's line, and the box on screen appears, dies mid
  // sentence and comes back. With eight or nine slides per module this
  // compounds.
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

  // And if the reader moves on while this intro is still talking, the slide
  // goes display:none but this component stays mounted, so the guide would
  // hold the voice channel and fight the next slide's intro for it. Close it
  // instead.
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
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.warm,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.warm}44`}}>{label||"Got it →"}</motion.button>}
// The closed hint button carries a slow looping pulse-ring and a
// periodically wiggling bulb rather than sitting inert, and the reveal gets
// a gradient header, a spring-in bulb pop and a soft shadow: a small reward
// for asking rather than a plain expand.
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two
// mean "correct" and "incorrect" everywhere in this app, and an option must
// not look like it is already telling you the answer before you have picked
// it.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ─────────────────────────────────────────────
// `explanation` as a single paragraph gives every explanation in the project
// the same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead, and a call site picks the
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

// The steps carry no numbers: numbered boxes make every argument look like
// an assembly manual, and the number tells the reader nothing the order of
// the lines is not already telling them. They hang off one accent rail
// instead, and the final line, where the answer lands, carries the weight.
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
          {/* The hint payload gets as much attention as the button that
              opens it: the text sits at 1.23rem, it arrives one sentence at
              a time, and anything an author marked with strong gets the
              tinted monospace run the explanation panel already uses, so a
              named theorem or formula inside a hint reads as one. All three
              work on hints that are plain strings, so no call site has to
              change. */}
          {/* Pi hands the hint over himself, and each sentence is its own
              beat, which turns a two-sentence hint into two visible moves
              instead of one grey lump. Pi is silent here on purpose: the
              text beside him IS the delivery, and a second voice reading it
              over the challenge coach would be two Pis at once. */}
          <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
            border:`1.5px solid ${col}`,borderTop:"none"}}>
            <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
            {/* The beats are a thread rather than digits: a hairline rail
                with a dot on each beat, the same sequence expressed by
                position instead of by notation. The last dot wears a soft
                ring, so the payoff line is marked as the landing point
                without a word. A 0.72rem numeral inside a 22px filled disc
                is too small to read comfortably and too heavy to ignore, so
                it pulls the eye off the sentence without being legible
                itself, and it carries no information either, because two or
                three sentences read top to bottom already ARE in order.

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
// Optional props on the question card below:
//   `coachTip`  Pi's read of the question: the theorem that applies, the
//               trap, or what to look at first. `CoachRead` renders it
//               under the ask.
//   `takeaway`  the one generalisable line worth carrying forward, on its
//               own tinted "The point" panel above the reasoning.
//   `flavour`   which KIND of challenge this is (see CHALLENGE_FLAVOURS).
//   `bridge`    Pi's hand-over from the lesson above to this question. A
//               different job from `coachTip`: the tip is about the
//               question, the bridge is about the thing the slide has just
//               finished teaching.
// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// no longer ends the same way whether it was walked straight through or
// fought for twenty minutes.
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
      <>Straight through. Worth noticing which slides cost you nothing. Those are the ones to
        sprint.</>,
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
      <>Hint open and it still took {cur.tries === 2 ? "a second go" : cur.tries + " goes"}. Good.
        The hint was not the missing piece, so now you know which step was.</>,
      <>Read the hint, still wrong first time. So the gap was never the wording, it was the step
        underneath, and you just walked straight into it.</>,
    ])
  } else if (n === 1){
    mood = "thinking"
    line = one([
      <>You came back to it. That is the part that counts: an answer you get after being wrong is
        the only one you can be sure is yours.</>,
      <>More than one go, so this is the version of the slide you will still have next week. The
        easy ones fade.</>,
    ])
  } else if (missed === 0 && hints === 0){
    mood = "correct"
    line = one([
      <>All {n} first time and you never opened a hint. This slide had nothing to teach you, which
        is worth knowing before you spend an afternoon on the next one.</>,
      <><b style={{ color: col }}>{n}</b> for {n}, no hints. Nothing new here, so move quicker
        through this part than you were planning to.</>,
      <>All {n} straight in, hints untouched. Take the free pass and spend it on the slide that
        fights back.</>,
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
      <>Not one of those {n} landed first time, and nothing has gone wrong. You now know exactly
        which step you do not have. Most people read for an hour and come away with less.</>,
      <>{n} questions, {cur.tries} attempts, none of them clean. That is the slide where the thing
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
      <><b style={{ color: col }}>{first}</b> went straight in and {missed} did not. The {missed === 1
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
  // header text and the embedded Coach's `message`, so it is guaranteed
  // visible in this already-guaranteed-visible feedback box whether or not
  // the corner overlay and speech pipeline are working.
  const[reaction,setReaction]=useState("")
  // Anti-repeat refs created fresh inside every instance stop only ONE
  // question repeating itself, never two sibling questions on the same slide
  // independently landing on the same line. A slide mounting several
  // questions at once passes down ONE shared ref pair; a single-question
  // slide passes nothing and keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  {/* The challenge is a self-contained arena rather than more page: its own
      bordered, tinted panel with a soft glow in the slide's colour, the
      question in a card of its own, and the options in a responsive grid
      with a hue per letter instead of a scrolling column. A heading, a line
      of prose and a vertical stack of full-width buttons on the lesson's own
      background read as more lesson, not as a moment. */}
  return <div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over first: it is about the lesson just read, so it belongs
        above the banner that announces the test. */}
    <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question sits inside
        this same card, in a block of its own: it is about the ask, so it
        belongs with the ask. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is accepted
          by this component and rendered here; destructuring it without
          rendering it leaves every one of these reads written and unseen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="euc-mcq"/>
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
          onClick={()=>{if(ok)return;setSel(i);if(i===newCorrect){playSound("correct");setReaction(randomVariant(CORRECT_LINES,correctMsgRef));onAnswer(true)}else{playSound("wrong");setReaction(randomVariant(EUCL_WRONG_LINES,wrongMsgRef));onAnswer(false)}}}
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
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div><Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That is the one":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/></div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
    </motion.div>}
  </div>
}



// Custom drag-based control for a single continuous value, in place of a
// native <input type="range">. Drag horizontally along the track; snaps to
// `step`.
function DragGauge({dark,value,onChange,min=0,max=100,step=1,disabled,accent}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const col=accent||(dark?"#d4703a":"#c8602a")
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
    const raw=min+t*(max-min)
    const snapped=Math.round(raw/step)*step
    return Math.round(snapped*1000)/1000
  }
  function down(e){if(disabled)return;e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging&&!disabled)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=Math.min(100,Math.max(0,(value-min)/(max-min)*100))
  return(
    <div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      style={{position:"relative",height:44,borderRadius:14,touchAction:"none",
        background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`,
        cursor:disabled?"default":"pointer",opacity:disabled?0.6:1}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,
        borderRadius:"14px 0 0 14px",background:dark?`${col}3a`:`${col}26`}}/>
      <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
        style={{position:"absolute",top:"50%",width:32,height:32,borderRadius:"50%",
          background:col,border:"2.5px solid #fff",boxShadow:"0 3px 10px rgba(0,0,0,0.32)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// ── S1: The five axioms ───────────────────────────────────────────────────────
function Eucl_S1({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[current,setCurrent]=useState(0)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])
  // Once the reader has reached postulate V, keep its question mounted even
  // if they tab back to an earlier postulate: otherwise the answered MCQ and
  // its recoloured options would unmount and reset the moment they navigate
  // away, then reappear blank when they come back.
  const[seenV,setSeenV]=useState(false)
  useEffect(()=>{if(current===4)setSeenV(true)},[current])

  const svgs=[
    (col)=><svg viewBox="0 0 260 100" width="100%" style={{display:"block"}}>
      <line x1={50} y1={50} x2={210} y2={50} stroke={col} strokeWidth={3} strokeLinecap="round"/>
      <circle cx={50} cy={50} r={8} fill={col}/>
      <circle cx={210} cy={50} r={8} fill={col}/>
      <text x={50} y={80} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>A</text>
      <text x={210} y={80} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>B</text>
      <text x={130} y={26} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">exactly one straight line</text>
    </svg>,
    (col)=><svg viewBox="0 0 260 90" width="100%" style={{display:"block"}}>
      <line x1={10} y1={45} x2={250} y2={45} stroke={col} strokeWidth={2.5} strokeDasharray="8,5" opacity={0.35}/>
      <line x1={70} y1={45} x2={190} y2={45} stroke={col} strokeWidth={4} strokeLinecap="round"/>
      <circle cx={70} cy={45} r={7} fill={col}/>
      <circle cx={190} cy={45} r={7} fill={col}/>
      <polygon points="8,45 20,39 20,51" fill={col} opacity={0.35}/>
      <polygon points="252,45 240,39 240,51" fill={col} opacity={0.35}/>
      <text x={130} y={20} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">extends forever in both directions</text>
    </svg>,
    (col)=><svg viewBox="0 0 260 120" width="100%" style={{display:"block"}}>
      <circle cx={130} cy={65} r={48} fill="none" stroke={col} strokeWidth={3}/>
      <circle cx={130} cy={65} r={6} fill={col}/>
      <line x1={130} y1={65} x2={174} y2={50} stroke={col} strokeWidth={2} strokeDasharray="4,3" opacity={0.7}/>
      <text x={151} y={47} fontSize={17} fontFamily="DM Mono" fill={col} fontWeight="bold">r</text>
      <circle cx={130} cy={65} r={25} fill="none" stroke={col} strokeWidth={1.5} strokeDasharray="3,4" opacity={0.3}/>
      <circle cx={130} cy={65} r={68} fill="none" stroke={col} strokeWidth={1.5} strokeDasharray="3,4" opacity={0.18}/>
      <text x={130} y={16} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">any centre · any radius</text>
    </svg>,
    (col)=><>
      <svg viewBox="0 0 260 100" width="100%" style={{display:"block"}}>
        <line x1={30} y1={78} x2={95} y2={78} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <line x1={30} y1={78} x2={30} y2={22} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <rect x={30} y={66} width={12} height={12} fill="none" stroke={col} strokeWidth={2}/>
        <text x={63} y={96} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>90°</text>
        <text x={130} y={58} fontSize={28} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.8}>=</text>
        <line x1={168} y1={50} x2={238} y2={50} stroke={col} strokeWidth={3} strokeLinecap="round" transform="rotate(22,200,72)"/>
        <line x1={168} y1={50} x2={168} y2={100} stroke={col} strokeWidth={3} strokeLinecap="round" transform="rotate(22,200,72)"/>
        <rect x={168} y={50} width={12} height={12} fill="none" stroke={col} strokeWidth={2} transform="rotate(22,200,72)"/>
        <text x={207} y={96} fontSize={14} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>90°</text>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
        color:col,textAlign:"center",marginTop:"0.4rem",opacity:0.9,letterSpacing:"0.03em"}}>
        any location · any orientation · always exactly 90°
      </div>
    </>,
    (col)=><>
      <svg viewBox="0 0 250 100" width="100%" style={{display:"block"}}>
        <line x1={10} y1={80} x2={220} y2={80} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <circle cx={115} cy={28} r={8} fill={col}/>
        <text x={128} y={26} fontSize={15} fontFamily="DM Mono" fill={col} fontWeight={700}>P</text>
        <line x1={10} y1={28} x2={220} y2={28} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <text x={10} y={18} fontSize={13} fontFamily="DM Mono" fill={col} fontWeight={700}>ℓ′  (parallel)</text>
        <text x={10} y={96} fontSize={13} fontFamily="DM Mono" fill={col} fontWeight={700}>ℓ  (given line)</text>
        {/* These two dashed lines are captioned as other lines through P
            that all eventually cross ℓ, so both pass exactly through P at
            (115,28) and visibly cut ℓ (y=80) at x≈210 and x≈162, well inside
            the 250×100 viewBox. A rival line that misses P contradicts its
            own caption and hides the point of postulate V, which is that
            ℓ' is the ONE line through P that never meets ℓ. */}
        <line x1={75} y1={6} x2={237} y2={95} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" opacity={0.22}/>
        <line x1={95} y1={6} x2={176} y2={95} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" opacity={0.22}/>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
        color:col,textAlign:"center",marginTop:"0.4rem",opacity:0.9,letterSpacing:"0.03em"}}>
        dashed lines are other lines through P: they all eventually cross ℓ
      </div>
    </>,
  ]

  // `why` and `practice` are functions of the card's own colour, which lets
  // the load-bearing clause of each one carry that colour and weight while
  // the support around it drops to pal.ink2. Without that, five cards of
  // completely even prose hand a skimming reader the same grey block five
  // times with nothing to catch on. Postulate V's `why` runs setup,
  // observation, two thousand years of failed attempts and the resolution,
  // which is more than one paragraph can hold, so its opening claim leads at
  // heading size and the history follows underneath as its own beat.
  const axioms=[
    {col:pal.warm, n:"I", roman:"I",
     short:"Connect any two points",
     full:"Any two points can be connected by exactly one straight line segment.",
     why:(col)=><>Pen down, pen across. The <b style={{color:col,fontWeight:800}}>most primitive act in
       geometry</b>, and Euclid does not prove you can do it. He declares it as a starting rule.{" "}
       <span style={{color:pal.ink2}}>Without it there are no lines, and nothing else gets off the ground.</span></>,
     practice:(col)=><>Two dots on a page. <b style={{color:col,fontWeight:800}}>Exactly one</b> straight
       path between them. Not two, not infinitely many. One.{" "}
       <span style={{color:pal.ink2}}>That is the whole reason a construction gives everybody the same answer.</span></>},
    {col:pal.sage, n:"II", roman:"II",
     short:"Extend any line indefinitely",
     full:"Any line segment can be extended in either direction without limit.",
     why:(col)=><>A segment stops. <b style={{color:col,fontWeight:800}}>A line does not</b>. Euclid needs the
       truly infinite version to ask whether two lines eventually meet or run parallel forever.{" "}
       <span style={{color:pal.ink2}}>Without this, he cannot even ask the question.</span></>,
     practice:(col)=><>Do those two lines cross? Follow them. For miles, if that is what it takes. This one says
       you can <b style={{color:col,fontWeight:800}}>always keep going</b>:{" "}
       <span style={{color:pal.ink2}}>space never runs out.</span></>},
    {col:"#7050d0", n:"III", roman:"III",
     short:"Draw any circle",
     full:"A circle can be drawn with any chosen centre and any chosen radius.",
     why:(col)=><>This one is just <b style={{color:col,fontWeight:800}}>the compass</b>. Pin a point, open it as
       wide as you like, spin, and a perfect circle is there. Euclid reaches for it constantly.{" "}
       <span style={{color:pal.ink2}}>This postulate says it always works, for any centre and any size.</span></>,
     practice:(col)=><>Cutting a segment in half, finding a midpoint, dropping a perpendicular:{" "}
       <b style={{color:col,fontWeight:800}}>all of them run on circles</b>.{" "}
       <span style={{color:pal.ink2}}>Postulate III is the permission slip for the compass.</span></>},
    {col:"#c04000", n:"IV", roman:"IV",
     short:"All right angles are equal",
     full:"Every right angle is congruent to every other: 90°, everywhere, always.",
     why:(col)=><>Without this, geometry goes <b style={{color:col,fontWeight:800}}>local and unstable</b>.
       A right angle carved in Athens might come out different from one drawn in Alexandria.{" "}
       <span style={{color:pal.ink2}}>This is what makes angle measurement universal, the same across the
       entire plane.</span></>,
     practice:(col)=><>Corner of a screen, a carpenter's square, the axes of a coordinate grid:{" "}
       <b style={{color:col,fontWeight:800}}>the same angle every time</b>, and Postulate IV is why.{" "}
       <span style={{color:pal.ink2}}>Without it the word 'perpendicular' means nothing at all.</span></>},
    {col:"#c03050", n:"V", roman:"V",
     short:"Exactly one parallel through any point",
     full:"Given a line and a point not on it, there is exactly one line through that point parallel to the given line.",
     // The card text deliberately avoids saying the fifth postulate was
     // proved impossible in 1830. What happened around then is that
     // consistent geometries in which V is false were built; the formal
     // proof that V cannot follow from the other four came later, from
     // models. The attempt died because somebody produced the
     // counterexample, not because somebody found a contradiction.
     why:(col)=><>
       <div style={{fontSize:"1.34rem",fontWeight:700,lineHeight:1.45,color:pal.ink,marginBottom:"0.5rem"}}>
         This one is the odd one out. It reads like a{" "}
         <b style={{color:col,fontWeight:800}}>theorem</b>, not like a starting assumption.
       </div>
       <div style={{fontSize:"1.18rem",lineHeight:1.8,color:pal.ink}}>
         Longer and fussier than the other four, and Euclid himself seems to have hesitated over it.
         For <b style={{color:col,fontWeight:800}}>2000 years</b> people tried to squeeze it out of the
         first four.{" "}
         <span style={{color:pal.ink2}}>Around 1830 Bolyai and Lobachevsky ended the hunt by going the other
         way: they built consistent geometries in which it is false.</span>
       </div>
     </>,
     practice:(col)=><>Swap 'exactly one' for <b style={{color:col,fontWeight:800}}>'none'</b> and out comes
       spherical geometry (Earth's surface, used in GPS). Swap it for{" "}
       <b style={{color:col,fontWeight:800}}>'infinitely many'</b> and out comes hyperbolic geometry.
       Both valid. Both describing real physical space.{" "}
       <span style={{color:pal.ink2}}>General relativity uses them to describe curved spacetime.</span></>},
  ]

  const goTo=(i)=>{
    setCurrent(i)
    setTimeout(()=>window.scrollTo({top:0,behavior:'smooth'}),60)
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Five assumptions. Everything else in this chapter is borrowed against them." },
    ]}/>
    {/* ── PHASE 0: Hook, compass & straightedge blueprint ─── */}
    {phase===0&&<motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5}}>
      <div style={{marginBottom:"1rem"}}>
        <motion.div initial={{opacity:0,y:-12}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>
          <SlideEyebrow dark={dark} color={pal.warm} upper>300 BC · Alexandria · Euclid</SlideEyebrow>
        </motion.div>
        <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.88rem",fontWeight:800,
            color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em"}}>
          You have to rebuild geometry. All of it. Starting{" "}
          <span style={{color:pal.warmT}}>from absolute zero.</span>
        </motion.div>
      </div>

      {/* Blueprint sheet, an aged construction drawing. The hero is a
          straightedge segment and two compass swings converging into a
          triangle, drawn stroke by stroke, rather than a big centred
          callout card. */}
      <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.35}}
        style={{borderRadius:10,padding:"1.1rem 1rem 0.9rem",marginBottom:"1rem",position:"relative",
          background:dark
            ? `repeating-linear-gradient(0deg, #1c1812 0px, #1c1812 23px, ${pal.bdr}25 24px), repeating-linear-gradient(90deg, #1c1812 0px, #1c1812 23px, ${pal.bdr}25 24px)`
            : `repeating-linear-gradient(0deg, #fbf6ea 0px, #fbf6ea 23px, ${pal.bdr}55 24px), repeating-linear-gradient(90deg, #fbf6ea 0px, #fbf6ea 23px, ${pal.bdr}55 24px)`,
          border:`1.5px solid ${pal.sand}`,boxShadow:"0 8px 22px rgba(0,0,0,0.14)"}}>
        {/* corner ticks, like a drafting sheet */}
        <div style={{position:"absolute",top:4,left:4,width:9,height:9,
          borderTop:`2px solid ${pal.warm}`,borderLeft:`2px solid ${pal.warm}`,opacity:0.6}}/>
        <div style={{position:"absolute",top:4,right:4,width:9,height:9,
          borderTop:`2px solid ${pal.warm}`,borderRight:`2px solid ${pal.warm}`,opacity:0.6}}/>
        <div style={{position:"absolute",bottom:4,left:4,width:9,height:9,
          borderBottom:`2px solid ${pal.warm}`,borderLeft:`2px solid ${pal.warm}`,opacity:0.6}}/>
        <div style={{position:"absolute",bottom:4,right:4,width:9,height:9,
          borderBottom:`2px solid ${pal.warm}`,borderRight:`2px solid ${pal.warm}`,opacity:0.6}}/>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.ink2,fontWeight:700,
          textTransform:"uppercase",letterSpacing:"0.12em",textAlign:"center",marginBottom:"0.4rem",opacity:0.8}}>
          Construction No. 1 · a triangle from nothing
        </div>

        <svg viewBox="0 0 240 150" width="100%" style={{display:"block",maxWidth:320,margin:"0 auto"}}>
          {/* the straightedge segment */}
          <motion.line x1={50} y1={122} x2={190} y2={122} stroke={pal.ink} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.7,delay:0.6}}/>
          <circle cx={50} cy={122} r={4} fill={pal.warm}/>
          <circle cx={190} cy={122} r={4} fill={pal.warm}/>
          <text x={44} y={141} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} textAnchor="middle" fontWeight="bold">A</text>
          <text x={196} y={141} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} textAnchor="middle" fontWeight="bold">B</text>

          {/* the two compass swings, converging */}
          <motion.path d="M 44 95 Q 66 40 120 27" fill="none" stroke={pal.sage} strokeWidth={2} strokeDasharray="3,3"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.8,delay:1.35}}/>
          <motion.path d="M 196 95 Q 174 40 120 27" fill="none" stroke={pal.sage} strokeWidth={2} strokeDasharray="3,3"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.8,delay:1.55}}/>

          {/* apex, revealed once both swings meet */}
          <motion.circle cx={120} cy={27} r={4} fill={"#7050d0"}
            initial={{scale:0}} animate={{scale:1}} transition={{delay:2.15,type:"spring",stiffness:400}}/>
          <motion.text x={120} y={15} fontSize={14} fontFamily="DM Mono" fill={"#7050d0"} textAnchor="middle" fontWeight="bold"
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:2.3}}>C</motion.text>

          {/* the final triangle, drawn last */}
          <motion.line x1={50} y1={122} x2={120} y2={27} stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.5,delay:2.4}}/>
          <motion.line x1={190} y1={122} x2={120} y2={27} stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.5,delay:2.55}}/>
        </svg>

        <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:2.9}}
          style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontStyle:"italic",
            color:pal.ink2,marginTop:"0.35rem",padding:"0 0.4rem",lineHeight:1.6}}>
          Straightedge, compass, and a corner appears that nobody placed. Nothing was measured.
        </motion.div>
      </motion.div>

      {/* Annotation strip, a spec sheet clipped to the blueprint rather
          than a grid of bordered cards. */}
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1}}
        style={{marginBottom:"1rem"}}>
        {/* One lead line, then the four criteria as their own rows. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          A triangle that <em>looks</em> right proves nothing. Euclid wanted starting rules
          nobody could argue with, and he made every one of them pass four tests.
        </div>
        <div style={{borderTop:`1px dashed ${pal.bdr}`}}>
          {[
            {n:"01",col:pal.warm,label:"Undeniable",desc:"Say no to it and you sound absurd."},
            {n:"02",col:pal.sage,label:"Necessary",desc:"Take it away and a theorem you need dies with it."},
            {n:"03",col:"#7050d0",label:"Independent",desc:"If the other four can prove it, it was never an axiom."},
            {n:"04",col:"#c03050",label:"Minimal",desc:"The smallest set that works. Nothing spare."},
          ].map((t,i)=>(
            <motion.div key={t.n} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:1.15+i*0.1}}
              style={{display:"flex",alignItems:"baseline",gap:"0.8rem",padding:"0.55rem 0.1rem",
                borderBottom:`1px dashed ${pal.bdr}`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:t.col,
                fontWeight:800,flexShrink:0,width:24}}>{t.n}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:t.col,
                fontWeight:800,flexShrink:0}}>{t.label}</span>
              <span style={{fontSize:"1.08rem",color:pal.ink2,lineHeight:1.5}}>{t.desc}</span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* The core concept, stamped like a seal on the blueprint rather
          than a rectangular callout box. */}
      <motion.div initial={{opacity:0,scale:0.7,rotate:-14}} animate={{opacity:1,scale:1,rotate:-6}}
        transition={{delay:1.7,type:"spring",stiffness:200}}
        style={{width:150,height:150,borderRadius:"50%",margin:"0 auto 1.2rem",
          border:`3px double ${pal.warm}`,display:"flex",flexDirection:"column",
          alignItems:"center",justifyContent:"center",textAlign:"center",padding:"0.6rem",
          background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontSize:"1.3rem",marginBottom:"0.2rem"}}>📐</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:800,color:pal.warmT,lineHeight:1.25}}>
          Euclid's Answer
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:pal.ink2,fontWeight:700,
          textTransform:"uppercase",letterSpacing:"0.06em",marginTop:"0.28rem",lineHeight:1.35}}>
          5 postulates → hundreds of theorems
        </div>
      </motion.div>

      <motion.button
        initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:1.9}}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}44`}} whileTap={{scale:0.97}}
        onClick={()=>{setPhase(1);setTimeout(()=>{window.scrollTo({top:0,behavior:'instant'});document.documentElement.scrollTo({top:0,behavior:'instant'})},40)}}
        style={{width:"100%",padding:"0.85rem",background:pal.warm,border:"none",
          borderRadius:12,color:"#fff",fontFamily:"'Fraunces',serif",
          fontSize:"1.05rem",fontWeight:700,cursor:"pointer"}}>
        Show me the five →
      </motion.button>
    </motion.div>}

    {/* ── PHASE 1: One postulate at a time ── */}
    {phase===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* The tabs below are the instruction, so this paragraph carries no
          stage direction of its own. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
        Nobody handed these down. They are{" "}
        <strong style={{color:pal.warmT}}>design decisions</strong>, and every one has a reason.
      </div>
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>›</motion.span>
          Tap I to V
        </span>
      </div>

      {/* ── Five selector tabs ── */}
      <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.9rem"}}>
        {/* This button declares its border once. Declaring `border:"none"`
            and overwriting it with the real border two properties later
            leaves the first value dead and the build warning on every
            compile; the surviving value is the one that renders. */}
        {axioms.map(({col,roman},i)=>(
          <motion.button key={i}
            whileHover={{y:-2}} whileTap={{scale:0.95}}
            onClick={()=>goTo(i)}
            style={{flex:1,padding:"0.6rem 0.3rem",cursor:"pointer",
              borderRadius:12,textAlign:"center",
              background:current===i?col:dark?`${col}12`:`${col}09`,
              border:`2px solid ${current===i?col:`${col}44`}`,
              color:current===i?"#fff":col,
              transition:"all 0.2s",
              boxShadow:current===i?`0 6px 18px ${col}44`:"none"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800}}>
              {roman}
            </div>
          </motion.button>
        ))}
      </div>

      {/* ── Single postulate card ── */}
      <AnimatePresence mode="wait">
        {axioms.map(({col,n,short,full,why,practice},i)=>current===i&&(
          <motion.div key={i}
            initial={{opacity:0,x:16}} animate={{opacity:1,x:0}}
            exit={{opacity:0,x:-16}} transition={{duration:0.25}}
            style={{borderRadius:14,overflow:"hidden",marginBottom:"1rem",
              border:`2px solid ${col}55`,
              boxShadow:dark?`0 6px 28px ${col}22`:`0 4px 18px ${col}12`}}>

            {/* Header */}
            <div style={{background:dark?`${col}28`:`${col}14`,
              padding:"0.85rem 1.15rem",borderBottom:`1px solid ${col}44`,
              display:"flex",gap:"1rem",alignItems:"center"}}>
              <div style={{width:38,height:38,borderRadius:"50%",
                background:dark?`${col}40`:`${col}28`,
                border:`2px solid ${col}`,flexShrink:0,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:col,fontWeight:700}}>{n}</div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                  color:col,fontWeight:800,textTransform:"uppercase",
                  letterSpacing:"0.1em",marginBottom:"0.12rem",opacity:0.9}}>
                  Postulate {n}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                  color:pal.ink,fontWeight:800,lineHeight:1.2,letterSpacing:"-0.01em"}}>{short}</div>
              </div>
            </div>

            {/* SVG */}
            <div style={{background:dark?"#0e0c08":"#fafaf6",
              padding:"0.8rem 1.2rem",borderBottom:`1px solid ${col}22`}}>
              {svgs[i](col)}
            </div>

            {/* Formal statement */}
            <div style={{padding:"0.9rem 1.15rem 0.75rem",
              borderBottom:`1px solid ${col}22`,
              background:dark?`${col}12`:`${col}07`}}>
              {/* The postulate itself is the object of the card. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
                color:col,fontWeight:700,lineHeight:1.45,letterSpacing:"-0.01em"}}>{full}</div>
            </div>

            {/* Why */}
            <div style={{padding:"0.85rem 1.15rem 0.7rem",
              borderBottom:`1px solid ${col}18`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
                color:col,fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.42rem"}}>Why it's there</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                color:pal.ink,lineHeight:1.85}}>{why(col)}</div>
            </div>

            {/* Practice */}
            {/* Roman rather than italic, with the relief doing the work.
                A wholly italic block is the same undifferentiated treatment
                the rest of the card has, only slanted, and it fights the
                coloured emphasis the text now carries. */}
            <div style={{padding:"0.85rem 1.15rem 1rem",
              background:dark?`${col}08`:`${col}05`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
                color:col,fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.42rem"}}>What it actually means</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                color:pal.ink,lineHeight:1.8}}>{practice(col)}</div>
            </div>

            {/* Prev / Next */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
              padding:"0.7rem 1.1rem",
              background:dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.04)",
              borderTop:`1px solid ${col}33`}}>
              <motion.button whileHover={{x:-2}} whileTap={{scale:0.96}}
                onClick={()=>goTo(Math.max(0,current-1))}
                disabled={current===0}
                style={{padding:"0.4rem 1rem",borderRadius:8,border:"none",
                  cursor:current===0?"default":"pointer",
                  background:current===0?"transparent":dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
                  color:current===0?pal.ink2:pal.ink,fontFamily:"'DM Mono',monospace",
                  fontSize:"0.95rem",fontWeight:700,opacity:current===0?0.3:1}}>
                ← prev
              </motion.button>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
                color:pal.ink2,alignSelf:"center"}}>{current+1} / 5</div>
              {current<4?<motion.button whileHover={{x:2}} whileTap={{scale:0.96}}
                onClick={()=>goTo(current+1)}
                style={{padding:"0.4rem 1rem",borderRadius:8,border:"none",cursor:"pointer",
                  background:col,color:"#fff",fontFamily:"'DM Mono',monospace",
                  fontSize:"0.95rem",fontWeight:700}}>
                next →
              </motion.button>:<div/>}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {seenV&&<>
        {/* Flavour `listen`: the fifth postulate's card is the only one
            that spends its whole "why it's there" paragraph confessing it
            never sat right with the other four, and this question asks
            whether that registered. */}
        <MCQ dark={dark} topic="Which axiom can be swapped" accent={pal.warm}
          flavour="listen"
          bridge="Five statements, assumed and never proved, with the whole of plane geometry leaning on them. Change one and you do not get a mistake. You get a different geometry."
          coachTip="A swap only works if the four left behind can live with the replacement. So ask what each option would wreck."
          q={<>Swap out <b style={{color:pal.warmT,fontWeight:800}}>one</b> postulate and you land in
            non-Euclidean geometry, the curved space general relativity is written in.{" "}
            <b style={{color:pal.sageT,fontWeight:800}}>Which one</b>?</>}
          /* Option balance. Every distractor is an ordinal and a three-word
             change, and the correct one takes the same shape: an ordinal and
             a replacement named just as briefly. An ordinal plus a nine-word
             change is a shape that can be picked without reading. What each
             count produces is the ExFacts table directly underneath. */
          options={[
            "The fifth (0 or infinitely many parallels)",
            "The first (connect points with curved lines)",
            "The third (forbid circles)",
            "The fourth (make right angles unequal)",
          ]}
          correct={0}
          explanation={<>
            <div style={{marginBottom:"0.7rem"}}>The <strong>fifth</strong> is the only one you can pull out
            and leave the other four standing, because it is the only one saying how MANY of something
            there are. Change the count and the whole geometry changes with it.</div>
            <ExFacts dark={dark} accent={pal.warm} items={[
              { term:"None", does:"Spherical geometry", note:"the surface of the Earth, and what GPS runs on" },
              { term:"Exactly one", does:"Euclid's own choice", note:"the flat plane everyone is taught first" },
              { term:"Infinitely many", does:"Hyperbolic geometry", note:"also a real description of real space" },
            ]}/>
          </>}
          takeaway={<>An axiom is a choice, not a fact. Swap one the others do not lean on and nothing breaks. You get a different geometry, every bit as valid.</>}
          hint="Sort the five into two piles: the ones saying what you are allowed to draw, and the ones saying how many of something there can be. Only one of those piles has any room to move."
          onAnswer={v=>{if(v)setAns(true)}}
        />
      </>}
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
          Five postulates, each one picked for a reason. Everything in classical
          geometry, and a good deal of modern physics, comes out of just those.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="5 postulates · minimum foundation · axiom independence · non-Euclidean geometry"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
    </motion.div>}
  </>
}

// ── S2: Pythagoras, drag-to-prove rearrangement puzzle ────────────────────────
// The player physically drags the four triangles from the "tilted square"
// arrangement into the "two squares" arrangement. The identity a²+b² = c²
// is discovered by doing the rearrangement, not by reading about it.
function Eucl_S2({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // Geometry: fixed 3-4-5 right triangle, four congruent copies.
  const SC=42,PAD=18
  const a=3,b=4,S=7
  const W=S*SC+PAD*2, H=S*SC+PAD*2
  const px=v=>PAD+v*SC, py=v=>PAD+v*SC
  const toSvg=([x,y])=>[px(x),py(y)]
  const join=arr=>arr.map(p=>p.join(",")).join(" ")
  const triStroke="#c86028"
  const triFillBase=dark?"rgba(208,96,42,0.40)":"rgba(208,96,42,0.32)"
  const triFillHot=dark?"rgba(208,96,42,0.66)":"rgba(208,96,42,0.56)"

  // Arrangement A (the start: tilted square c² in the middle) and
  // arrangement B (the target: two neat corner squares a² and b²),
  // vertex-paired so each piece's path from A to B is a clean slide that
  // never crosses itself.
  const ARR_A=[
    [[0,0],[a,0],[0,b]],
    [[a,0],[a+b,0],[a+b,a]],
    [[a+b,a],[a+b,a+b],[b,a+b]],
    [[0,b],[b,a+b],[0,a+b]],
  ]
  // Each target is its own piece TRANSLATED, so every drag is a rigid slide
  // and the four of them tile exactly the part of the big square that the
  // two leftover squares do not cover:
  //   piece 0 down by a, piece 1 down by b,
  //   piece 2 left by b, piece 3 right by a.
  // A target that is not a translate of its own piece makes that piece MORPH
  // as it is dragged rather than slide, and it can land on half of a
  // leftover square, which draws a triangle across the shaded a² and breaks
  // the area bookkeeping the whole slide rests on. The two squares end up
  // side by side along the top edge, a² then b², which is also easier to
  // read than diagonally opposite corners.
  const ARR_B=[
    [[0,a],[a,a],[0,a+b]],            // slides straight down by a
    [[a,b],[a+b,b],[a+b,a+b]],        // slides straight down by b
    [[a,a],[a,a+b],[0,a+b]],          // slides left by b
    [[a,b],[a+b,a+b],[a,a+b]],        // slides right by a
  ]
  const centroid=arr=>[arr.reduce((s,p)=>s+p[0],0)/arr.length,arr.reduce((s,p)=>s+p[1],0)/arr.length]
  const cA=ARR_A.map(centroid), cB=ARR_B.map(centroid)
  const moveVec=cA.map((c,i)=>[cB[i][0]-c[0],cB[i][1]-c[1]])
  // The two leftover squares once all four pieces sit in arrangement B:
  // side by side along the top edge, a² on the left and b² on the right.
  const squareA=[[0,0],[a,0],[a,a],[0,a]]               // side a, top-left
  const squareB=[[a,0],[a+b,0],[a+b,b],[a,b]]           // side b, top-right
  // The tilted square the four pieces enclose at the start: this is c², and
  // it is the thing whose area the whole slide is following.
  const squareC=[[a,0],[a+b,a],[b,a+b],[0,b]]

  const svgRef=useRef(null)
  const[t,setT]=useState([0,0,0,0])           // per-piece slide progress 0..1
  const[placed,setPlaced]=useState([false,false,false,false])
  const[dragId,setDragId]=useState(null)
  const dragStart=useRef({x:0,y:0})
  const tRef=useRef(t)
  useEffect(()=>{tRef.current=t},[t])
  const[predicted,setPredicted]=useState(null)

  function svgPoint(e){
    const el=svgRef.current
    if(!el)return{x:0,y:0}
    const pt=el.createSVGPoint()
    pt.x=e.clientX;pt.y=e.clientY
    const p=pt.matrixTransform(el.getScreenCTM().inverse())
    return{x:p.x,y:p.y}
  }
  function handleDown(i,e){
    if(placed[i])return
    setDragId(i)
    dragStart.current=svgPoint(e)
  }
  useEffect(()=>{
    if(dragId===null)return
    const i=dragId
    function onMove(e){
      const p=svgPoint(e)
      const dx=(p.x-dragStart.current.x)/SC, dy=(p.y-dragStart.current.y)/SC
      const[mx,my]=moveVec[i]
      const denom=mx*mx+my*my
      let proj=denom>0?(dx*mx+dy*my)/denom:0
      proj=Math.max(0,Math.min(1,proj))
      setT(prev=>{const nx=[...prev];nx[i]=proj;return nx})
    }
    function onUp(){
      setDragId(null)
      const cur=tRef.current[i]
      if(cur>0.62){
        setT(prev=>{const nx=[...prev];nx[i]=1;return nx})
        setPlaced(prev=>{const nx=[...prev];nx[i]=true;return nx})
        playSound("correct")
      }else{
        setT(prev=>{const nx=[...prev];nx[i]=0;return nx})
      }
    }
    window.addEventListener("pointermove",onMove)
    window.addEventListener("pointerup",onUp)
    return()=>{window.removeEventListener("pointermove",onMove);window.removeEventListener("pointerup",onUp)}
  },[dragId])

  const piecePts=i=>ARR_A[i].map(([x0,y0],k)=>{
    const[x1,y1]=ARR_B[i][k]
    const ti=t[i]
    return toSvg([x0+(x1-x0)*ti,y0+(y1-y0)*ti])
  })

  const allPlaced=placed.every(Boolean)
  const placedCount=placed.filter(Boolean).length
  // How far the board has travelled from arrangement A, used to fade c² out
  // exactly as fast as the pieces uncover it.
  const moved=t.reduce((s,v)=>s+v,0)/4

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Four triangles, shuffled about, and the gaps do all the talking." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Pythagoras</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Don't take the theorem's word for it. Drag the proof into place yourself.
        </div>
        {/* The setup, four triangles with a tilted square in the middle,
            is the part that teaches, so it stays. The stage directions are
            the pill under it and the dashed outlines already on the
            board. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          Four identical right triangles, with a tilted square{" "}
          <strong style={{color:pal.sageT}}>c²</strong> stranded in the middle.
          Move the triangles. Watch where that area ends up.
        </div>
      </div>
    </motion.div>

    {!allPlaced&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>✥</motion.span>
          Drag into the outlines
        </span>
      </div>
    )}

    {/* Predict, before you touch anything */}
    {!allPlaced&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:13,padding:"0.8rem 1rem",marginBottom:"0.9rem",
        background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.06)",
        border:"1.5px solid rgba(112,80,208,0.35)"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
        lineHeight:1.65,marginBottom:"0.55rem"}}>
        Call it before you touch anything. Once both squares along the top are filled, is their combined area
        <strong style={{color:"#7050d0"}}> bigger</strong>, <strong style={{color:"#7050d0"}}>smaller</strong>,
        or <strong style={{color:"#7050d0"}}>exactly equal</strong> to the tilted square you started with?
      </div>
      <div style={{display:"flex",gap:"0.4rem"}}>
        {["bigger","smaller","equal"].map(opt=>(
          <motion.button key={opt} whileHover={{y:-1}} whileTap={{scale:0.96}}
            onClick={()=>setPredicted(opt)}
            style={{flex:1,padding:"0.45rem",border:`1.5px solid ${predicted===opt?"#7050d0":"rgba(112,80,208,0.3)"}`,
              borderRadius:8,cursor:"pointer",textTransform:"capitalize",
              background:predicted===opt?"#7050d0":"transparent",
              color:predicted===opt?"#fff":"#7050d0",
              fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800}}>
            {opt}
          </motion.button>
        ))}
      </div>
    </motion.div>}

    {/* The puzzle */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sage}55`,
        boxShadow:dark?`0 6px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.75rem 1.1rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:"#fff",fontWeight:700}}>
          {allPlaced?"Solved. Look along the top edge.":"Where does the middle square go?"}
        </div>
        <div style={{display:"flex",gap:"0.35rem"}}>
          {[0,1,2,3].map(i=>(
            <div key={i} style={{width:9,height:9,borderRadius:"50%",
              background:placed[i]?"#fff":"rgba(255,255,255,0.25)",
              border:"1.5px solid rgba(255,255,255,0.6)"}}/>
          ))}
        </div>
      </div>

      <div style={{background:dark?"#0c120e":"#f0f8f2",padding:"0.5rem",touchAction:"none"}}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Frame */}
          <rect x={PAD} y={PAD} width={S*SC} height={S*SC}
            fill="none" stroke={pal.ink2} strokeWidth={2} opacity={0.35}/>

          {/* c² is drawn and labelled, in the violet the payoff formula
              already wears, and it fades out in step with the pieces as
              they uncover it, so the area visibly leaves the middle on its
              way to the two squares at the top. Left as an unnamed hole in
              the background it is the one quantity the rearrangement is
              tracking and the only thing on the board with no identity,
              under an opening line promising a tilted square in the
              middle. */}
          {moved<0.99&&<g style={{pointerEvents:"none"}} opacity={1-moved}>
            <polygon points={join(squareC.map(toSvg))}
              fill={dark?"rgba(112,80,208,0.30)":"rgba(112,80,208,0.20)"}
              stroke="#7050d0" strokeWidth={2}/>
            <text x={px((a+b)/2)} y={py((a+b)/2)+10} fontSize={30} fontFamily="Fraunces,serif"
              fill="#7050d0" textAnchor="middle" fontWeight="bold">c²</text>
          </g>}

          {/* Faint target outlines for the two leftover squares */}
          <polygon points={join(squareA.map(toSvg))} fill={allPlaced?(dark?"rgba(45,90,78,0.38)":"rgba(45,90,78,0.28)"):"none"}
            stroke={pal.sage} strokeWidth={2} strokeDasharray={allPlaced?"none":"4,3"} opacity={allPlaced?1:0.5}/>
          <polygon points={join(squareB.map(toSvg))} fill={allPlaced?(dark?"rgba(168,137,62,0.38)":"rgba(168,137,62,0.28)"):"none"}
            stroke={pal.sand} strokeWidth={2} strokeDasharray={allPlaced?"none":"4,3"} opacity={allPlaced?1:0.5}/>
          {allPlaced&&<>
            <text x={(toSvg(squareA[0])[0]+toSvg(squareA[2])[0])/2} y={(toSvg(squareA[0])[1]+toSvg(squareA[2])[1])/2+6}
              fontSize={26} fontFamily="Fraunces,serif" fill={pal.sage} textAnchor="middle" fontWeight="bold">a²</text>
            <text x={(toSvg(squareB[0])[0]+toSvg(squareB[2])[0])/2} y={(toSvg(squareB[0])[1]+toSvg(squareB[2])[1])/2+6}
              fontSize={26} fontFamily="Fraunces,serif" fill={pal.sand} textAnchor="middle" fontWeight="bold">b²</text>
          </>}

          {/* Ghost outline of each piece's target position */}
          {ARR_B.map((verts,i)=>(!placed[i]&&
            <polygon key={"ghost"+i} points={join(verts.map(toSvg))}
              fill="none" stroke={triStroke} strokeWidth={1} strokeDasharray="3,3" opacity={0.3}/>
          ))}

          {/* Each unplaced, untouched piece breathes, so the board says
              "grab me" without a sentence saying it. */}
          {ARR_A.map((_,i)=>(!placed[i]&&t[i]===0&&
            <motion.polygon initial={{opacity:0.75}} key={"halo"+i} points={join(piecePts(i))}
              fill="none" stroke={triStroke} strokeWidth={2.5}
              animate={{opacity:[0.75,0,0.75]}}
              transition={{duration:1.8,repeat:Infinity,ease:"easeOut",delay:i*0.2}}
              style={{pointerEvents:"none"}}/>
          ))}

          {/* The four draggable triangles */}
          {ARR_A.map((_,i)=>(
            <polygon key={i} points={join(piecePts(i))}
              fill={dragId===i||placed[i]?triFillHot:triFillBase}
              stroke={triStroke} strokeWidth={dragId===i?2.5:1.5}
              style={{cursor:placed[i]?"default":"grab"}}
              onPointerDown={e=>handleDown(i,e)}/>
          ))}
        </svg>
      </div>

      <div style={{padding:"0.6rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.85)",
        borderTop:`1px solid ${pal.sage}22`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.ink2,textAlign:"center"}}>
        {allPlaced?"All four placed. The two squares up top tell the rest.":`${placedCount} of 4 placed`}
      </div>
    </motion.div>

    <AnimatePresence>
      {allPlaced&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.07)",
          border:"2px solid rgba(112,80,208,0.35)",textAlign:"center"}}>
          <div style={{marginBottom:"0.5rem"}}>
            {/* The thing just proved, at hero size. */}
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,color:"#7050d0",letterSpacing:"-0.02em"}}>c² = a² + b²</span>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:700,color:"rgba(112,80,208,0.85)",marginTop:"0.3rem"}}>25 = 9 + 16 ✓</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.75}}>
            Same big square, same four triangles, both times. The leftover area had nowhere else to be.
            {predicted&&(predicted==="equal"
              ?" And you called \"equal\" before a single piece moved."
              :` You said "${predicted}". The two squares together come to exactly the one you started with. Every time.`)}
          </div>
        </div>

        <div style={{marginBottom:"0.9rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
            color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
            fontWeight:800,marginBottom:"0.6rem"}}>
            Triples: the right triangles with no decimals anywhere in them
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.4rem"}}>
            {[[3,4,5],[5,12,13],[8,15,17]].map(([a2,b2,c2])=>(
              <div key={a2} style={{padding:"0.65rem 0.7rem",borderRadius:10,
                background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.07)",
                border:`1.5px solid ${pal.sage}44`,textAlign:"center"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                  color:pal.sageT,fontWeight:800,marginBottom:"0.22rem"}}>
                  {a2}²+{b2}²={c2}²
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",color:pal.ink2}}>
                  {a2*a2}+{b2*b2}={c2*c2}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Flavour `work`: the rearrangement is done, the identity is on
            the board, and this is the first time the learner has to produce
            it without four triangles to push about. The tip names the kind
            of decision instead of making it; saying the hypotenuse square
            is the one standing alone IS the answer, and ends the question
            before the options have been read. */}
        <MCQ dark={dark} topic="Setting it up, not solving it" accent={pal.sage}
          flavour="work"
          bridge="You have just pushed four triangles across the board and watched the middle square end up in the two corners. Same arrangement now, but with legs of 9 and 40 and nothing to drag."
          coachTip="Nothing here needs computing. Each option is an equation somebody could plausibly write in a hurry, and only one describes the picture you just rearranged."
          q={<>A right triangle has legs <b style={{color:pal.warmT,fontWeight:800}}>9</b> and{" "}
            <b style={{color:pal.sageT,fontWeight:800}}>40</b>. Which equation would you actually{" "}
            <b style={{color:pal.ink,fontWeight:800}}>set up</b> to find the hypotenuse c?</>}
          options={[
            "9² + 40² = c²",
            "9 + 40 = c",
            "(9 × 40)² = c²",
            "9² − 40² = c²",
          ]}
          correct={0}
          explanation={<>
            <ExFormula dark={dark} accent={pal.sage} formula="9² + 40² = 1681 = 41²"
              caption={<>The two leg squares together fill the hypotenuse square, exactly as you saw when you rearranged the four triangles.</>}/>
            <ExNote dark={dark} accent={pal.sage} label="What actually transfers">
              The arithmetic here is the throwaway part. What carries to every right triangle you will
              ever meet is the <strong>arrangement</strong>: two squares on the short sides, one on the long one.
            </ExNote>
          </>}
          takeaway={<>The hypotenuse is always the longest side, so its square is the one standing alone. That single check catches a wrongly arranged equation before you compute anything.</>}
          hint="Before you look at the options, say the theorem out loud in words: which squares go where, and which one stands alone. Then check each option against the sentence you just said."
          onAnswer={v=>{if(v)setAns(true)}}
        />
        {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
            background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
            border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
            leg² + leg² = hypotenuse². And the rearrangement does not care what a and b are.
            The gap logic is identical every single time.
          </div>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label="a²+b²=c² · rearrangement proof · 370+ proofs · integer triples"/>
          <Next dark={dark} onClick={next}/>
        </motion.div>}
      </motion.div>}
    </AnimatePresence>
  </>
}

// ── S3: Angles, the angle playground ─────────────────────────────────────────
function Eucl_S3({next,dark}){
  const pal=P(dark)
  const[theta,setTheta]=useState(55) // degrees, the angle of line 1
  const[ans,setAns]=useState(null)
  const ok=ans
  // The gauge stays locked until the learner commits to what the
  // neighbouring angle will DO when α grows, which is the one thing neither
  // the headline nor the cards state. Handing the rules over in two cards
  // and then offering a control that redraws them asks nothing: press it and
  // the picture answers. The two rule cards sit below the playground, where
  // they read as what was just watched rather than as an instruction sheet.
  const[called,setCalled]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=210,cx=150,cy=118
  const L=100
  const rad=theta*Math.PI/180

  // Four angles when two lines cross
  const a1=theta          // top-right
  const a2=180-theta      // top-left
  const a3=theta          // bottom-left (vertical angle = a1)
  const a4=180-theta      // bottom-right (vertical angle = a2)

  // Line endpoints
  const x1=cx+L*Math.cos(rad),   y1=cy-L*Math.sin(rad)
  const x2=cx-L*Math.cos(rad),   y2=cy+L*Math.sin(rad)
  const x3=cx+L,                  y3=cy
  const x4=cx-L,                  y4=cy

  const angleArcPath=(startDeg,endDeg,r,invert)=>{
    const s=startDeg*Math.PI/180
    const e=endDeg*Math.PI/180
    const x1=cx+r*Math.cos(s), y1=cy-r*Math.sin(s)
    const x2=cx+r*Math.cos(e), y2=cy-r*Math.sin(e)
    const large=Math.abs(endDeg-startDeg)>180?1:0
    return `M ${x1},${y1} A ${r},${r} 0 ${large},${invert?0:1} ${x2},${y2}`
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Four angles on that board, and really only one number in disguise." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Angles</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Two lines cross. Four angles appear. Only one number matters.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          Four angles, and they are nowhere near four independent numbers. Work out
          what ties them together before the gauge does it for you.
        </div>
      </div>
    </motion.div>

    {/* The commitment. The gauge below stays locked until this is
        answered, so the first thing the learner does on this slide is
        produce a claim rather than receive one. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{borderRadius:14,padding:"0.9rem 1.05rem",marginBottom:"0.9rem",
        background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.07)",
        border:"2px solid rgba(112,80,208,0.4)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:"#7050d0",marginBottom:"0.45rem"}}>
        Call it first
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        The picture below starts at <b style={{color:"#c080f0",fontWeight:800}}>α = 55°</b>, and the angle
        next to it reads <b style={{color:"#80c0f0",fontWeight:800}}>125°</b>. Now push α up towards 120°.
        <span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>
          That neighbouring angle will…
        </span>
      </div>
      <div style={{display:"flex",gap:"0.4rem",marginTop:"0.6rem",flexWrap:"wrap"}}>
        {[["up","climb with it"],["down","drop away"],["hold","hold at 125°"]].map(([key,label])=>(
          <motion.button key={key} whileHover={called?{}:{y:-2}} whileTap={{scale:0.96}}
            onClick={()=>{if(!called){setCalled(key);playSound(key==="down"?"correct":"wrong")}}}
            style={{flex:"1 1 8rem",padding:"0.55rem 0.5rem",borderRadius:10,cursor:called?"default":"pointer",
              border:`2px solid ${called===key?"#7050d0":"rgba(112,80,208,0.35)"}`,
              background:called===key?"#7050d0":"transparent",
              color:called===key?"#fff":"#7050d0",opacity:called&&called!==key?0.45:1,
              fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800}}>
            {label}
          </motion.button>
        ))}
      </div>
      {called&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{marginTop:"0.7rem",paddingTop:"0.7rem",borderTop:"1.5px solid rgba(112,80,208,0.3)",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        {called==="down"
          ?<>You called it. The two of them sit on a straight line, so their total is pinned at{" "}
            <b style={{color:"#7050d0",fontWeight:800}}>180°</b> and one can only grow by taking from the other.</>
          :<>It drops. The two of them sit on a straight line, so their total is pinned at{" "}
            <b style={{color:"#7050d0",fontWeight:800}}>180°</b>, and nothing pinned at 180 can have both halves rise.</>}
        <span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>
          The gauge is unlocked. Drive α to the ends and watch which of the four numbers moves with it.
        </span>
      </motion.div>}
    </motion.div>

    {/* The one number the slide is about, live and at hero size, with the
        instruction reduced to two words on a pill. */}
    <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
        α = <motion.span key={theta} initial={{scale:1.2}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:"#c080f0"}}>{theta}°</motion.span>
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.55rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",
        color:called?"#7050d0":pal.ink2,
        background:called?(dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)"):"transparent",
        border:`1.5px solid ${called?"#7050d0":pal.bdr}`,borderRadius:20,padding:"0.42rem 1rem"}}>
        {called
          ?<><motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>Drag α</>
          :<><span aria-hidden="true">🔒</span>Locked until you call it</>}
      </div>
    </div>

    {/* Interactive card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.5)":"0 8px 36px rgba(0,0,0,0.12)",
        border:"2px solid rgba(112,80,208,0.4)"}}>

      {/* Header: live angle display */}
      <div style={{background:dark?"linear-gradient(135deg,#180e2a,#2c1848)":"linear-gradient(135deg,#280e4a,#401868)",
        padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:"#fff",fontWeight:700}}>
          Two crossing lines
        </div>
        <div style={{display:"flex",gap:"1.2rem"}}>
          {[{l:"α",v:a1,col:"#c080f0"},{l:called?"180°−α":"its neighbour",v:a2,col:"#80c0f0"}].map(({l,v,col})=>(
            <div key={l} style={{textAlign:"center"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,color:"rgba(255,255,255,0.68)"}}>{l}</div>
              <motion.div key={v}
                initial={{scale:1.2,color:col}} animate={{scale:1}}
                transition={{duration:0.2}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:col,fontWeight:800,lineHeight:1}}>
                {Math.round(v)}°
              </motion.div>
            </div>
          ))}
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#100c1a":"#f8f4ff"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Angle arcs */}
          {/* top-right arc, alpha */}
          <path d={angleArcPath(0,theta,38,false)} fill="rgba(192,128,240,0.2)" stroke="#c080f0" strokeWidth={1.5}/>
          <text x={cx+52*Math.cos(rad/2)} y={cy-52*Math.sin(rad/2)+4}
            fontSize={19} fontFamily="DM Mono" fill="#c080f0" textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a1)}°
          </text>
          {/* top-left arc, 180-alpha */}
          <path d={angleArcPath(theta,180,38,false)} fill="rgba(128,192,240,0.2)" stroke="#80c0f0" strokeWidth={1.5}/>
          <text x={cx+52*Math.cos((theta+180)/2*Math.PI/180)} y={cy-52*Math.sin((theta+180)/2*Math.PI/180)+4}
            fontSize={19} fontFamily="DM Mono" fill="#80c0f0" textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a2)}°
          </text>
          {/* bottom-left, vertical = alpha */}
          <path d={angleArcPath(180,180+theta,32,false)} fill="rgba(192,128,240,0.15)" stroke="#c080f0" strokeWidth={1.5} strokeDasharray="3,3"/>
          <text x={cx+46*Math.cos((180+theta/2)*Math.PI/180)} y={cy-46*Math.sin((180+theta/2)*Math.PI/180)+4}
            fontSize={19} fontFamily="DM Mono" fill="#c080f0" textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a3)}°
          </text>
          {/* bottom-right, vertical = 180-alpha */}
          <path d={angleArcPath(180+theta,360,32,false)} fill="rgba(128,192,240,0.15)" stroke="#80c0f0" strokeWidth={1.5} strokeDasharray="3,3"/>
          <text x={cx+46*Math.cos((180+theta+a2/2)*Math.PI/180)} y={cy-46*Math.sin((180+theta+a2/2)*Math.PI/180)+4}
            fontSize={19} fontFamily="DM Mono" fill="#80c0f0" textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a4)}°
          </text>

          {/* The two lines */}
          <line x1={x2} y1={y2} x2={x1} y2={y1}
            stroke="#c080f0" strokeWidth={3} strokeLinecap="round"/>
          <line x1={x4} y1={y4} x2={x3} y2={y3}
            stroke="#80c0f0" strokeWidth={3} strokeLinecap="round"/>

          {/* Centre dot */}
          <circle cx={cx} cy={cy} r={5} fill="#fff" stroke="#7050d0" strokeWidth={2}/>


        </svg>
      {/* The legend names what the colours actually mark: the two PURPLE
          arcs are one vertical pair (both α), the two BLUE arcs are the
          other vertical pair, and any purple-plus-blue neighbour is the
          adjacent pair. The numbers below it are tinted to match those same
          arcs. */}
      {/* This legend states the 180° relation outright, so it waits until
          the learner has committed to it rather than pre-empting them. */}
      {called&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
        style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
        textAlign:"center",padding:"0.35rem 0.5rem 0.55rem",
        color:pal.ink2,lineHeight:1.6}}>
        <span style={{color:"#c080f0"}}>■ {Math.round(a1)}° twice</span>
        {"  ·  "}
        <span style={{color:"#80c0f0"}}>■ {Math.round(a2)}° twice</span>
        {"  ·  "}
        <span>any neighbouring pair: {Math.round(a1)}+{Math.round(a2)} = 180°</span>
      </motion.div>}
      </div>

      {/* Slider */}
      <div style={{padding:"0.75rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:"1px solid rgba(112,80,208,0.1)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
          fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.35rem"}}>
          <span>angle α</span>
          <span style={{fontWeight:800,fontSize:"1.35rem",color:"#c080f0"}}>α = {theta}°</span>
        </div>
        <div style={{marginBottom:"0.5rem"}}>
          <DragGauge dark={dark} value={theta} onChange={setTheta} min={15} max={165} step={1}
            accent="#7050d0" disabled={!called}/>
        </div>
        {called&&<motion.div key={theta===90?"right":"other"}
          initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.2}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
          {theta===90
            ?<><strong style={{color:"#7050d0"}}>Special case:</strong> all four angles are 90°. The lines are perpendicular.</>
            :<>α = {theta}°, so the supplementary angle = {180-theta}°. Check: {theta}+{180-theta} = 180°. ✓</>}
        </motion.div>}
      </div>
    </motion.div>

    {/* The three results arrive AFTER the drag rather than before it, and
        are introduced as the names for what the gauge was doing. Two rule
        cards above the playground would state the first two of these in
        weaker words on the same slide. */}
    <SlideEyebrow dark={dark} color={"#7050d0"} upper>What you were just moving, named</SlideEyebrow>
    {/* Three key angle theorems */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {[
        {col:"#7050d0",sym:"Vertical angles",desc:"Two lines cross, and the angles facing each other are equal. Always. No exceptions anybody has found."},
        {col:pal.warm,sym:"Supplementary angles",desc:"Neighbours at a crossing come to 180°, because laid end to end they are a straight line."},
        {col:pal.sage,sym:"Triangle angle sum",desc:"Every triangle's three interior angles come to exactly 180°, and that falls straight out of the parallel postulate."},
      ].map(({col,sym,desc})=>(
        <div key={sym} style={{display:"grid",gridTemplateColumns:"160px 1fr",
          alignItems:"start",gap:"0.8rem",padding:"0.8rem 1rem",borderRadius:11,
          background:dark?`${col}0d`:`${col}07`,border:`1.5px solid ${col}33`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:col,fontWeight:800,lineHeight:1.3}}>{sym}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink,lineHeight:1.65}}>{desc}</div>
        </div>
      ))}
    </div>

    {/* Flavour `quick`: the gauge has been computing all four angles live
        for the whole slide, so this is a one-liner, not a puzzle. */}
    <MCQ dark={dark}
      topic="One angle fixes four" accent={"#7050d0"}
      flavour="quick"
      bridge="The gauge has been doing your arithmetic the whole way from 15 degrees up to 165. Here is 67, with the gauge taken away."
      coachTip="The angles at a crossing are not independent facts. Two relations tie them together, and either one settles more than the angle it names."
      q={<>Two lines cross and one of the angles is <b style={{color:"#7050d0",fontWeight:800}}>67°</b>.
        What are the <b style={{color:pal.sageT,fontWeight:800}}>other three</b>?</>}
      /* Option balance. All four options are three angles and nothing else.
         A correct option carrying both rules with it, at twice the length of
         the other three, can be picked off the shape of the row without
         reading a number. Which rule produces which of them is the ExFacts
         underneath, where the working belongs. */
      options={[
        "67°, 113°, 113°",
        "67°, 67°, 67°",
        "90°, 113°, 113°",
        "67°, 90°, 113°",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#7050d0"} items={[
          { term:"Opposite", does:"Matches it exactly", note:"vertical angles are equal, so 67° again" },
          { term:"Either neighbour", does:"Completes a straight line", note:"180 − 67 = 113°" },
        ]}/>
        <div style={{marginTop:"0.75rem"}}>Two of one value and two of the other, and they total <strong>360°</strong>,
        as any full turn must.</div>
      </>}
      takeaway={<>A crossing only ever produces two distinct angles, and they always add to 180°. Knowing either one settles the whole intersection.</>}
      hint="Put a finger on the 67°, then on the angle straight across from it, then on either neighbour. One of those two pairs is tied by being equal. The other is tied by lying on a straight line."
      onAnswer={v=>{if(v)setAns(true)}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* This strip says the one thing the slide otherwise never says:
          vertical angles being equal is not a second fact to memorise but a
          consequence of the relation the learner committed to at the gate.
          "Two distinct values, four angles, one number determines
          everything" would repeat the takeaway one block above and the
          headline at the top of the slide, for the third time on one
          screen. */}
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Only one of the two rules above is doing any work. Take either pair of opposite
        angles: each of them shares a straight line with the <b style={{color:"#7050d0",fontWeight:800}}>same
        neighbour</b>, so each of them is 180° minus that one number, and two quantities
        equal to the same thing have nowhere to differ. Vertical angles are not a second
        fact to memorise, they are the straight line counted twice.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="vertical angles equal · adjacent sum 180° · triangle sum 180°"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S4: Triangles, congruence and similarity ──────────────────────────────────
function Eucl_S4({next,dark}){
  const pal=P(dark)
  const[tab,setTab]=useState("congruence")
  const[scale,setScale]=useState(1.6)
  const[congMode,setCongMode]=useState("reflect")
  // Which set of three facts the learner commits to on the congruence tab,
  // before the criteria are named. The gate is below.
  const[pinned,setPinned]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=200

  const k=scale/1.6
  const kR=Math.round(k*100)/100

  // The drawn triangle scales about its own centroid by exactly k, so every
  // label around it is true. An extra factor folded into the drawing alone
  // makes the panel print a k and a k² the shape does not have: at the
  // opening position it reads "k = 1.00" beside a shape visibly smaller than
  // the original it is supposed to equal. The triangle is small enough to
  // stay inside the frame at the gauge's maximum of k = 1.5625 without any
  // such fudge.
  const T0=[[38,150],[128,150],[98,75]]
  const SCX=88, SCY=125                          // T0 centroid, scale centre
  const Ts=T0.map(([x,y])=>[SCX+(x-SCX)*k, SCY+(y-SCY)*k])
  const polyStr=pts=>pts.map(p=>p.join(",")).join(" ")

  // Congruent copy of T0: a genuine isometry (reflect, rotate, translate),
  // so side lengths and angles never change, only position and orientation.
  const dxC=140
  const cx0=(T0[0][0]+T0[1][0]+T0[2][0])/3
  const cy0=(T0[0][1]+T0[1][1]+T0[2][1])/3
  const T2=T0.map(([x,y])=>{
    if(congMode==="reflect") return[2*cx0-x+dxC,y]          // mirror across a vertical line, then shift over
    if(congMode==="rotate") return[2*cx0-x+dxC,2*cy0-y]     // 180° turn about the centroid, then shift over
    return[x+dxC,y]                                          // pure slide
  })
  const congLabel={reflect:"reflected",rotate:"rotated",translate:"translated"}[congMode]

  const area0=Math.abs((T0[1][0]-T0[0][0])*(T0[2][1]-T0[0][1])-(T0[2][0]-T0[0][0])*(T0[1][1]-T0[0][1]))/2
  const areaS=Math.abs((Ts[1][0]-Ts[0][0])*(Ts[2][1]-Ts[0][1])-(Ts[2][0]-Ts[0][0])*(Ts[1][1]-Ts[0][1]))/2

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Congruent and similar trip up nearly everybody. One is a clone. The other is only the same shape." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>Triangles</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          When are two triangles the same? When are they just copies?
        </div>
        {/* Two definitions in one paragraph read as one blur. One card
            each, in the colour each one owns for the rest of the slide. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem"}}>
          {[
            {col:"#c04000",n:"Congruent",sym:"≅",d:"a clone. Same angles, same side lengths, nothing left to differ about"},
            {col:pal.sage,n:"Similar",sym:"~",d:"the same shape wearing a different size. Scale one and it lands on the other"},
          ].map(({col,n,sym,d})=>(
            <div key={n} style={{borderRadius:12,padding:"0.7rem 0.85rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,color:col,lineHeight:1.2}}>
                {n} <span style={{fontFamily:"'DM Mono',monospace"}}>{sym}</span>
              </div>
              <div style={{fontSize:"1.08rem",color:pal.ink,lineHeight:1.5,marginTop:"0.25rem"}}>{d}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* Tab switcher */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {[["congruence","Congruence","#c04000"],["similarity","Similarity",pal.sage]].map(([key,label,col])=>(
        <motion.button key={key} whileHover={tab!==key?{y:-2}:{}} whileTap={{scale:0.97}}
          onClick={()=>setTab(key)}
          style={{flex:1,padding:"0.65rem",border:"none",borderRadius:11,cursor:"pointer",
            background:tab===key?col:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
            color:tab===key?"#fff":pal.ink2,
            fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:tab===key?800:600,
            transition:"all 0.2s"}}>
          {label}
        </motion.button>
      ))}
    </div>

    <AnimatePresence mode="wait">
      {tab==="congruence"&&(
        <motion.div key="cong" initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
          exit={{opacity:0}} transition={{duration:0.25}}>

          <div style={{display:"flex",gap:"0.35rem",marginBottom:"0.6rem"}}>
            {[["reflect","Reflect"],["rotate","Rotate"],["translate","Translate"]].map(([key,label])=>(
              <motion.button key={key} whileHover={congMode!==key?{y:-2}:{}} whileTap={{scale:0.97}}
                onClick={()=>setCongMode(key)}
                style={{flex:1,padding:"0.45rem",border:"none",borderRadius:8,cursor:"pointer",
                  background:congMode===key?"#c04000":dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
                  color:congMode===key?"#fff":pal.ink2,
                  fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  letterSpacing:"0.04em",transition:"all 0.2s"}}>
                {label}
              </motion.button>
            ))}
          </div>

          <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
            border:"2px solid rgba(192,64,0,0.4)",
            boxShadow:dark?"0 6px 32px rgba(192,64,0,0.2)":"0 6px 24px rgba(192,64,0,0.12)"}}>
            <div style={{background:dark?"linear-gradient(135deg,#1c0800,#341408)":"linear-gradient(135deg,#6a1c00,#a03010)",
              padding:"0.75rem 1.2rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.22rem",color:"#fff",fontWeight:700}}>
              Triangle 2 is Triangle 1, {congLabel}
            </div>
            <div style={{background:dark?"#100a04":"#fef6f0"}}>
              <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
                {/* Triangle 1 */}
                <polygon points={polyStr(T0)}
                  fill={dark?"rgba(192,64,0,0.2)":"rgba(192,64,0,0.12)"}
                  stroke="#c04000" strokeWidth={2.5}/>
                {/* Triangle 2: a live congruent copy of Triangle 1 */}
                {/* `points` animated with no static `points` attribute
                    alongside it leaves the polygon's geometry only inside
                    the animation target: on the first paint, and on any
                    render where framer has not yet resolved it, the element
                    carries no points at all and Triangle 2 is missing. The
                    static attribute is the same string, so the reflect,
                    rotate and translate transitions are unaffected. */}
                <motion.polygon points={polyStr(T2)} initial={{points:polyStr(T2)}} animate={{points:polyStr(T2)}} transition={{duration:0.4}}
                  fill={dark?"rgba(192,64,0,0.12)":"rgba(192,64,0,0.07)"}
                  stroke="#c04000" strokeWidth={2.5} strokeDasharray="6,4"/>
                {/* Equal marks */}
                {/* Both pairs of equal-length ticks come off their own
                    edge, from one expression. Hard-coded ticks sit
                    off-centre and float clear of the line they mark while
                    the other pair is correctly centred on theirs, and side
                    by side that reads as a drawing slip rather than as
                    "these two sides are equal". Triangle 1's base runs
                    along y = 150 with its midpoint at x = 83. */}
                {[T0,T2].map((TR,ti)=>(
                  <g key={ti}>
                    {[-5,5].map((off,i)=>(
                      <line key={i} x1={(TR[0][0]+TR[1][0])/2+off} y1={TR[0][1]-6}
                        x2={(TR[0][0]+TR[1][0])/2+off} y2={TR[0][1]+6}
                        stroke="#c04000" strokeWidth={2}/>
                    ))}
                  </g>
                ))}
                <text x={150} y={132} fontSize={22} fontFamily="DM Mono"
                  fill="#c04000" textAnchor="middle" fontWeight="bold"
                  stroke={dark?"#100a04":"#fef6f0"} strokeWidth={3} paintOrder="stroke">≅</text>
                <text x={80} y={186} fontSize={14} fontFamily="DM Mono" fontWeight="bold"
                  fill="#c04000" textAnchor="middle">Triangle 1</text>
                <text x={(T2[0][0]+T2[1][0]+T2[2][0])/3} y={196} fontSize={14} fontFamily="DM Mono" fontWeight="bold"
                  fill="#c04000" textAnchor="middle">Triangle 2</text>
              </svg>
            </div>
            <div style={{padding:"0.75rem 1.2rem",
              background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
              borderTop:"1px solid rgba(192,64,0,0.15)"}}>
              {/* The substance is the list of moves: flip, rotate, slide,
                  but never scale. An instruction to try the buttons above
                  is stage direction, and the tabs are right there. */}
              {/* This paragraph does not define congruence: the card at
                  the top of the slide already does, in the same words. What
                  is left belongs to the playground, and it names the one
                  move missing from the list, which is the only reason the
                  second tab exists. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
                Flip it, turn it, slide it: whichever move you pick, Triangle 2 keeps
                Triangle 1's exact side lengths and angles. One move is missing from
                that list, and it is scaling. That absence is the whole of the
                difference between this tab and the next.
              </div>
              {/* The learner sorts the four sets before the criteria are
                  named. Four finished bullets are a rule to read rather
                  than a case to produce, and they leave the tab switch
                  above looking arbitrary, since nothing on this tab would
                  say why a second one is needed. The set that fails is AAA,
                  and AAA failing IS similarity, so the answer produced here
                  is the bridge into the other tab. */}
              <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.7rem",
                background:dark?"rgba(192,64,0,0.12)":"rgba(192,64,0,0.06)",
                border:"2px solid rgba(192,64,0,0.4)"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                  letterSpacing:"0.13em",textTransform:"uppercase",color:"#c04000",marginBottom:"0.45rem"}}>
                  Call it first
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
                  Somebody reads you three facts about a triangle down the phone and you
                  draw it. Three of these four sets leave you no choice at all about what
                  you draw.
                  <span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>
                    Which set still lets you draw it any size you like?
                  </span>
                </div>
                <div style={{display:"grid",gap:"0.4rem",marginTop:"0.6rem",
                  gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))"}}>
                  {[
                    ["sss","all three sides"],
                    ["sas","two sides and the angle between"],
                    ["aaa","all three angles"],
                    ["asa","two angles and one side"],
                  ].map(([key,label])=>(
                    <motion.button key={key} whileHover={pinned?{}:{y:-2}} whileTap={{scale:0.96}}
                      onClick={()=>{if(!pinned){setPinned(key);playSound(key==="aaa"?"correct":"wrong")}}}
                      style={{padding:"0.55rem 0.7rem",borderRadius:10,cursor:pinned?"default":"pointer",
                        textAlign:"left",lineHeight:1.35,
                        border:`2px solid ${pinned===key?"#c04000":"rgba(192,64,0,0.35)"}`,
                        background:pinned===key?"#c04000":"transparent",
                        color:pinned===key?"#fff":"#c04000",opacity:pinned&&pinned!==key?0.45:1,
                        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800}}>
                      {label}
                    </motion.button>
                  ))}
                </div>
                {pinned&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  style={{marginTop:"0.7rem",paddingTop:"0.7rem",borderTop:"1.5px solid rgba(192,64,0,0.3)",
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
                  {pinned==="aaa"
                    ?<>You called it. <b style={{color:pal.sageT,fontWeight:800}}>Three angles</b> settle the
                      shape and say nothing at all about the size, so they buy you a family of triangles
                      rather than one.</>
                    :<>That set pins the triangle down completely. The one that does not is{" "}
                      <b style={{color:pal.sageT,fontWeight:800}}>all three angles</b>: angles settle the
                      shape and say nothing about the size.</>}
                  <span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>
                    Every set containing at least one length fixes the scale as well, and that is congruence.
                    The set with no length in it is the other tab.
                  </span>
                </motion.div>}
              </div>
              {pinned&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
                style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                {/* The set of facts leads each row, in the row's own
                    colour: five rows of identical grey text differ only in
                    which three facts each one names, and that is precisely
                    the part that would otherwise carry no emphasis. The
                    last row is sage throughout because it is the one that
                    escapes congruence. */}
                {/* Each row carries the mechanism that is its own and
                    nobody else's. Three of five saying "only one triangle
                    is possible" in slightly different words repeats a
                    conclusion rather than teaching it, and the gate above
                    has already delivered the one idea: a length in the set
                    fixes the scale, angles never do. */}
                {[
                  {c:"#c04000",k:"All three sides",t:"three lengths either close into a triangle or they do not. Nothing is left to negotiate."},
                  {c:"#c04000",k:"Two sides and the angle between them",t:"the angle decides where the second side points, and the third side is whatever it takes to close the gap."},
                  {c:"#c04000",k:"Two angles and one side",t:"two angles hand you the third for free, since they come to 180°, and the side settles the scale."},
                  {c:"#c04000",k:"Two angles and a side not between them",t:"the same three facts, read in a different order. Order was never the thing that mattered."},
                  {c:pal.sage,k:"All three angles and no side",t:"shape fixed, scale free. That is not congruence, that is similarity."},
                ].map(({c,k,t},i)=>(
                  <div key={i} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
                    padding:"0.45rem 0.7rem",borderRadius:8,
                    background:dark?`${c}16`:`${c}0d`}}>
                    <div style={{width:6,height:6,borderRadius:"50%",
                      background:c,flexShrink:0,marginTop:"0.45rem"}}/>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                      color:pal.ink,lineHeight:1.65}}>
                      <b style={{color:c,fontWeight:800}}>{k}</b>: {t}
                    </span>
                  </div>
                ))}
              </motion.div>}
            </div>
          </div>
        </motion.div>
      )}

      {tab==="similarity"&&(
        <motion.div key="sim" initial={{opacity:0,x:8}} animate={{opacity:1,x:0}}
          exit={{opacity:0}} transition={{duration:0.25}}>
          <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
            border:`2px solid ${pal.sage}55`,
            boxShadow:dark?`0 6px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}14`}}>
            <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
              padding:"0.75rem 1.2rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.22rem",color:"#fff",fontWeight:700}}>
              Same shape, different size · k = <motion.span key={kR} initial={{opacity:0.4,scale:1.25}} animate={{opacity:1,scale:1}} transition={{duration:0.15}} style={{display:"inline-block"}}>{kR.toFixed(2)}</motion.span>
            </div>
            <div style={{background:dark?"#0c1008":"#f2f8f0"}}>
              <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
                {/* Ghost original */}
                <polygon points={polyStr(T0)}
                  fill="none"
                  stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.1)"}
                  strokeWidth={2} strokeDasharray="5,4"/>
                {/* Scaled triangle */}
                <polygon points={polyStr(Ts)}
                  fill={dark?`${pal.sage}20`:`${pal.sage}12`}
                  stroke={pal.sage} strokeWidth={3}/>
                {/* k label */}
                <text x={220} y={100} fontSize={19} fontFamily="DM Mono"
                  fill={pal.sage} fontWeight="bold"
                  stroke={dark?"#0c1008":"#f2f8f0"} strokeWidth={3} paintOrder="stroke">×{kR.toFixed(2)}</text>
                {/* area comparison */}
                <text x={70} y={186} fontSize={15} fontFamily="DM Mono" fontWeight="bold"
                  fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.4)"} textAnchor="middle">
                  area={Math.round(area0)}
                </text>
                <text x={180} y={40} fontSize={18} fontFamily="DM Mono" fontWeight="bold"
                  fill={pal.sage} textAnchor="middle"
                  stroke={dark?"#0c1008":"#f2f8f0"} strokeWidth={3} paintOrder="stroke">
                  area={Math.round(areaS)} (k²={Math.round(kR*kR*100)/100})
                </text>
              </svg>
            </div>
            <div style={{padding:"0.8rem 1.2rem",
              background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
              borderTop:`1px solid ${pal.sage}22`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:pal.sageT,fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.06em",marginBottom:"0.35rem"}}>Scale factor k = <motion.span key={kR} initial={{opacity:0.4,scale:1.25}} animate={{opacity:1,scale:1}} transition={{duration:0.15}} style={{display:"inline-block"}}>{kR.toFixed(2)}</motion.span></div>
              <div style={{marginBottom:"0.5rem"}}>
                <DragGauge dark={dark} value={scale} onChange={setScale} min={0.8} max={2.5} step={0.05} accent={pal.sage}/>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.4rem"}}>
                {[
                  {label:"sides scale by",val:`×${kR.toFixed(2)}`,col:pal.sage},
                  {label:"area scales by",val:`×${Math.round(kR*kR*100)/100} (k²)`,col:"#c04000"},
                ].map(({label,val,col})=>(
                  <div key={label} style={{padding:"0.5rem 0.7rem",borderRadius:9,
                    background:dark?`${col}10`:`${col}07`,border:`1px solid ${col}33`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                      color:col,fontWeight:800,marginBottom:"0.18rem"}}>{label}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                      color:col,fontWeight:800}}>{val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* Flavour `trap`: "3:1" is the answer to a question about lengths, it
        is sitting right there in the wording, and it is the wrong one. That
        is a genuinely tempting distractor, not a filler option. */}
    <MCQ dark={dark} topic="How area answers to scale" accent={"#c04000"}
      flavour="trap"
      bridge="The similarity panel kept two columns the whole time you dragged it: k for anything measured along an edge, k squared for anything measured inside. You only get one of the two here."
      // The tip names what makes the four options hard to separate; the
      // counting stays in the hint, where the move belongs. A tip and a hint
      // that end on the same sentence make opening the hint worth nothing.
      coachTip="Most of these come from doing something to the number 3. One asks a different question first: what kind of quantity an area actually is."
      q={<>Two similar triangles have their sides in ratio <b style={{color:"#c04000",fontWeight:800}}>3 : 1</b>.
        How do their <b style={{color:pal.sageT,fontWeight:800}}>areas</b> compare?</>}
      /* Option balance. Three distractors wearing their claim in brackets
         and a correct option breaking the pattern with a "because" clause
         make it the odd row out before any of them are read. Same four
         claims, one shape. */
      options={[
        "9:1 (area scales as k², and 3² = 9)",
        "3:1 (area scales the same as the sides)",
        "6:1 (area scales as 2k)",
        "1:1 (area is preserved in similar triangles)",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c04000"} steps={[
          <>An area is two lengths multiplied together, never one.</>,
          <>In a similar figure the scaling stretches <strong>both</strong> of them, so the factor is used twice: k × k = <strong>k²</strong>.</>,
          <>With k = 3 the area goes up <strong>9</strong> times.</>,
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label="Why 3 feels right">
          The number 3 is sitting in the question, so it is the easy thing to reach for. It is the answer
          for a <strong>length</strong>, and this question was never about a length.
        </ExNote>
      </>}
      takeaway={<>Scaling by k multiplies length by k, area by k² and volume by k³, because each is built from that many lengths. It is why doubling a shape quadruples the paint and octuples the material.</>}
      hint="Count how many lengths go into an area before you touch the number 3 at all. Then ask how many of those lengths the scaling gets hold of."
      onAnswer={v=>{if(v)setAns(true)}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No summary strip here. The takeaway one block above already says
          area scales as k² and what that does to the paint, the tiling
          version of the same sentence is the looser of the two (a 2-metre
          wall is a length, not a scaled shape), and the badge below carries
          the summary. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="congruent ≅: same size · similar ~: ratio k · area scales k²"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


// ── S5: Circle theorems ───────────────────────────────────────────────────────
function Eucl_S5({next,dark}){
  const pal=P(dark)
  const[theorem,setTheorem]=useState(0)
  const[pointAngle,setPointAngle]=useState(230) // angle of the inscribed P
  // The learner's call on what the angle at P does as P travels, taken
  // before the gauge will move. The gate is below the toggle.
  const[called,setCalled]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=240,cx=150,cy=120,r=88

  // Arc endpoints, fixed at 40° and 160°
  const A1deg=40, A2deg=160
  const A1=[cx+r*Math.cos(A1deg*Math.PI/180), cy-r*Math.sin(A1deg*Math.PI/180)]
  const A2=[cx+r*Math.cos(A2deg*Math.PI/180), cy-r*Math.sin(A2deg*Math.PI/180)]

  // Central angle
  const centralDeg=A2deg-A1deg // 120°
  // Inscribed angle = half central
  const inscribedDeg=centralDeg/2 // 60°

  // Inscribed point P on the major arc (bottom)
  const Pdeg=pointAngle
  const Pt=[cx+r*Math.cos(Pdeg*Math.PI/180), cy-r*Math.sin(Pdeg*Math.PI/180)]

  // Both theorems on this slide say a certain angle never changes as P
  // moves, so the labels measure the angle at P from the picture's own
  // coordinates rather than printing a constant. A hard-coded 60° or 90° is
  // a number that cannot change, leaving nothing to watch; a genuinely
  // recomputed measurement that refuses to move is the whole slide.
  const angleAtP=(P,X,Y)=>{
    const u=[X[0]-P[0],X[1]-P[1]], v=[Y[0]-P[0],Y[1]-P[1]]
    const nu=Math.hypot(u[0],u[1])||1, nv=Math.hypot(v[0],v[1])||1
    return Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/(nu*nv))))*180/Math.PI
  }
  const liveInscribed=angleAtP(Pt,A1,A2)
  const DiamL=[cx-r,cy], DiamR=[cx+r,cy]
  const liveSemi=angleAtP(Pt,DiamL,DiamR)

  // The live readout beside P is centred, clamped inside the frame, and
  // sits on the side of P that the letter label does not use. Placed at
  // P.x ± 14 with a start or end anchor it runs clean out of the 300-wide
  // frame at both ends of the gauge, slicing the one number this slide
  // exists to show in half at exactly the moments the learner drives the
  // gauge to its limits to test it.
  const pLabelX=(px)=>Math.min(W-32,Math.max(32,px+(px>cx?-34:34)))

  const theorems=[
    {
      label:"Central angle = 2 × inscribed",
      col:"#c04000",
      render:()=><>
        {/* Major arc */}
        <path d={`M ${A1[0]},${A1[1]} A ${r},${r} 0 0,1 ${A2[0]},${A2[1]}`}
          fill="none" stroke={pal.ink2} strokeWidth={1.5} opacity={0.3}/>
        {/* Central angle lines */}
        <line x1={cx} y1={cy} x2={A1[0]} y2={A1[1]} stroke="#c04000" strokeWidth={2.5}/>
        <line x1={cx} y1={cy} x2={A2[0]} y2={A2[1]} stroke="#c04000" strokeWidth={2.5}/>
        {/* Inscribed angle lines */}
        <line x1={Pt[0]} y1={Pt[1]} x2={A1[0]} y2={A1[1]} stroke={pal.sage} strokeWidth={2.5}/>
        <line x1={Pt[0]} y1={Pt[1]} x2={A2[0]} y2={A2[1]} stroke={pal.sage} strokeWidth={2.5}/>
        {/* Points */}
        {[[cx,cy,"O","#c04000"],[A1[0],A1[1],"A",pal.ink2],[A2[0],A2[1],"B",pal.ink2],[Pt[0],Pt[1],"P",pal.sage]].map(([x,y,l,c])=>(
          <g key={l}>
            <circle cx={x} cy={y} r={5} fill={c} stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={2}/>
            <text x={x+(x>cx?11:-13)} y={y+(y>cy?16:-11)} fontSize={16}
              fontFamily="DM Mono" fill={c} fontWeight="bold"
              stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{l}</text>
          </g>
        ))}
        {/* Angle labels */}
        {/* A number naming an angle has to stand inside it. The wedge
            opens between the rays at 40° and 160°, so straight up from O,
            centred, is the middle of it; below and to the right of O is the
            reflex angle nobody is talking about. */}
        <text x={cx} y={cy-26} fontSize={19} fontFamily="DM Mono" textAnchor="middle"
          fill="#c04000" fontWeight="bold"
          stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{centralDeg}°</text>
        <text x={pLabelX(Pt[0])} y={Pt[1]+5} fontSize={19} fontFamily="DM Mono"
          textAnchor="middle"
          fill={pal.sage} fontWeight="bold"
          stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{liveInscribed.toFixed(1)}°</text>
      </>,
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.75rem"}}>
          The <strong style={{color:"#c04000"}}>central angle</strong> at O is always exactly twice the{" "}
          <strong style={{color:pal.sageT}}>inscribed angle</strong> at P, wherever on the major arc P happens
          to be. Twice. Not roughly twice.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,
          marginBottom:"0.85rem"}}>
          {/* What is worth saying here is the reason to trust the number.
              An instruction to move P and watch it stay put is a third copy
              of what the gate above and the pill on the gauge both give. */}
          The green number on P is measured off the drawing with the same formula you
          would use on paper, not typed in as a caption.
        </div>

        {/* The live measurement above is excellent evidence that the
            theorem HOLDS, and evidence is not a reason: P can be dragged all
            afternoon with no idea why the factor is two rather than three.
            The proof is four lines long and rests on one fact the picture
            already shows, that every radius has the same length. Drawing the
            radius OP splits the figure into two isosceles triangles, and the
            doubling is the exterior-angle rule applied to each. */}
        <div style={{borderRadius:13,overflow:"hidden",border:`2px solid ${pal.sand}`}}>
          <div style={{background:`linear-gradient(120deg, ${pal.sand}, ${pal.sand}bb)`,
            padding:"0.55rem 1.05rem",fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
            fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase",color:"#fff"}}>
            Why it is two, and not some other number
          </div>
          <div style={{padding:"0.9rem 1.05rem",background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.34rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
              Draw the radius to P. Every radius is the{" "}
              <b style={{color:pal.sandT,fontWeight:800}}>same length</b>, and everything follows.
            </div>

            <svg viewBox="0 0 260 150" width="100%" style={{display:"block",maxWidth:300,margin:"0 auto 0.7rem"}}>
              <circle cx={130} cy={75} r={58} fill="none" stroke={pal.ink2} strokeWidth={1.5} opacity={0.4}/>
              {/* A top-left, B top-right, P bottom */}
              <line x1={72} y1={45} x2={130} y2={133} stroke={pal.sage} strokeWidth={2.2}/>
              <line x1={188} y1={45} x2={130} y2={133} stroke={pal.sage} strokeWidth={2.2}/>
              {/* the two radii to A and B */}
              <line x1={130} y1={75} x2={72} y2={45} stroke="#c04000" strokeWidth={2.2}/>
              <line x1={130} y1={75} x2={188} y2={45} stroke="#c04000" strokeWidth={2.2}/>
              {/* the added radius OP: the whole trick */}
              <line x1={130} y1={75} x2={130} y2={133} stroke={pal.sand} strokeWidth={2.8} strokeDasharray="6,4"/>
              {[[72,45,"A",pal.ink2],[188,45,"B",pal.ink2],[130,75,"O","#c04000"],[130,133,"P",pal.sage]].map(([x,y,l,c])=>(
                <g key={l}>
                  <circle cx={x} cy={y} r={4.5} fill={c}/>
                  <text x={x+(l==="A"?-14:l==="B"?9:9)} y={y+(l==="P"?16:-8)} fontSize={15}
                    fontFamily="DM Mono" fill={c} fontWeight="bold">{l}</text>
                </g>
              ))}
              <text x={95} y={112} fontSize={13} fontFamily="DM Mono" fill={pal.sand} fontWeight="bold"
                textAnchor="middle">α</text>
              <text x={165} y={112} fontSize={13} fontFamily="DM Mono" fill={pal.sand} fontWeight="bold"
                textAnchor="middle">β</text>
              <text x={130} y={147} fontSize={12} fontFamily="Fraunces,serif" fill={dark?"#8a7a58":"#a09070"}
                textAnchor="middle">two isosceles triangles, sharing the dashed radius</text>
            </svg>

            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.7rem"}}>
              {[
                {n:"1",t:<>OA, OB and OP are all radii, so both triangles are <b style={{color:pal.sandT,fontWeight:800}}>isosceles</b>.</>},
                {n:"2",t:<>An isosceles triangle has equal base angles, so each half of the angle at P is matched at A or at B.</>},
                {n:"3",t:<>The angle at O in each half is the <b style={{color:"#c04000",fontWeight:800}}>exterior angle</b> of that triangle, so it equals those two equal angles added: exactly twice one of them.</>},
                {n:"4",t:<>Add the two halves and the whole central angle is twice the whole angle at P.</>},
              ].map(({n,t})=>(
                <div key={n} style={{display:"flex",gap:"0.65rem",alignItems:"flex-start"}}>
                  <span style={{flexShrink:0,width:24,height:24,borderRadius:"50%",
                    background:pal.sand,color:dark?"#0c0808":"#fff",fontFamily:"'DM Mono',monospace",
                    fontWeight:800,fontSize:"0.9rem",display:"flex",alignItems:"center",
                    justifyContent:"center",marginTop:"0.15rem"}}>{n}</span>
                  <span style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{t}</span>
                </div>
              ))}
            </div>

            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
              The factor of two is not a coincidence to memorise. It is{" "}
              <b style={{color:pal.sandT,fontWeight:800}}>one plus one</b>, from the two equal base angles
              an isosceles triangle is guaranteed to have. And P never appears in the argument by
              position, only by being on the circle, which is precisely why moving it changes nothing.
            </div>
          </div>
        </div>
      </>,
    },
    {
      label:"Angles in a semicircle = 90°",
      col:"#7050d0",
      render:()=>{
        // Diameter horizontal
        const DL=[cx-r,cy], DR=[cx+r,cy]
        const Psemi=[cx+r*Math.cos(Pdeg*Math.PI/180), cy-r*Math.sin(Pdeg*Math.PI/180)]
        return <>
          <line x1={DL[0]} y1={DL[1]} x2={DR[0]} y2={DL[1]}
            stroke="#7050d0" strokeWidth={2.5}/>
          <line x1={Psemi[0]} y1={Psemi[1]} x2={DL[0]} y2={DL[1]}
            stroke={pal.warm} strokeWidth={2.5}/>
          <line x1={Psemi[0]} y1={Psemi[1]} x2={DR[0]} y2={DL[1]}
            stroke={pal.warm} strokeWidth={2.5}/>
          {/* Right angle marker at P */}
          {(()=>{
            const v1=[DL[0]-Psemi[0],DL[1]-Psemi[1]]
            const v2=[DR[0]-Psemi[0],DL[1]-Psemi[1]]
            const l1=Math.sqrt(v1[0]**2+v1[1]**2)
            const l2=Math.sqrt(v2[0]**2+v2[1]**2)
            const u1=[v1[0]/l1*14,v1[1]/l1*14]
            const u2=[v2[0]/l2*14,v2[1]/l2*14]
            const mx=Psemi[0]+u1[0]+u2[0]
            const my=Psemi[1]+u1[1]+u2[1]
            return <g>
              <line x1={Psemi[0]+u1[0]} y1={Psemi[1]+u1[1]} x2={mx} y2={my}
                stroke="#7050d0" strokeWidth={1.5}/>
              <line x1={Psemi[0]+u2[0]} y1={Psemi[1]+u2[1]} x2={mx} y2={my}
                stroke="#7050d0" strokeWidth={1.5}/>
            </g>
          })()}
          {[[DL[0],DL[1],"A","#7050d0"],[DR[0],DL[1],"B","#7050d0"],[Psemi[0],Psemi[1],"P",pal.warm],[cx,cy,"O",pal.ink2]].map(([x,y,l,c])=>(
            <g key={l}>
              <circle cx={x} cy={y} r={5} fill={c} stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={2}/>
              <text x={x+(x>cx?11:-13)} y={y+(y>cy?18:-11)} fontSize={16}
                fontFamily="DM Mono" fill={c} fontWeight="bold"
                stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{l}</text>
            </g>
          ))}
          <text x={pLabelX(Psemi[0])} y={Psemi[1]+5} fontSize={19} fontFamily="DM Mono"
            textAnchor="middle" fill="#7050d0" fontWeight="bold"
            stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{liveSemi.toFixed(1)}°</text>
        </>
      },
      // The load-bearing idea is that there is no second theorem here at
      // all, so it leads and the formal statement arrives as its
      // consequence. Leading with "any angle inscribed in a semicircle is a
      // right angle" and keeping the thing that makes it obvious for a
      // second paragraph is the definitional order, state then justify,
      // which is the order to avoid here.
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.75rem"}}>
          Nothing new is being claimed here. Open the chord all the way out until AB is a{" "}
          <strong style={{color:"#7050d0"}}>diameter</strong>, and the angle at the centre is a
          straight line: 180°. Halve it, the way the inscribed angle theorem says to.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
          90°, at every P on the circle other than A and B. One theorem, pushed to its widest
          chord, and the right angle was sitting inside it the whole time.
        </div>
      </>,
    },
  ]

  const th=theorems[theorem]

  return <>
    {/* Neither the intro nor the lede gives the slide away. Opening with
        "the inscribed angle refuses to budge", or finishing the lede with
        "the relationship holds everywhere", leaves nothing to find out, and
        dragging P becomes watching a sentence redraw itself. Both pose the
        question the gate below takes a commitment on. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A chord and a point. Slide the point around the arc and something in that picture is not going to move." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>Circle Theorems</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          The same chord, viewed from anywhere on the arc.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
          Euclid gave circles a whole book of the Elements. Two of its results fall out
          of one question: what happens to the angle a chord appears under while you
          walk round the circle.
        </div>
      </div>
    </motion.div>

    {/* Toggle */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {theorems.map(({label,col},i)=>(
        <motion.button key={i} whileHover={theorem!==i?{y:-2}:{}} whileTap={{scale:0.97}}
          onClick={()=>setTheorem(i)}
          style={{flex:1,padding:"0.6rem 0.5rem",border:"none",borderRadius:11,cursor:"pointer",
            background:theorem===i?col:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
            color:theorem===i?"#fff":pal.ink2,
            fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:theorem===i?800:600,
            transition:"all 0.2s",lineHeight:1.3}}>
          {label}
        </motion.button>
      ))}
    </div>

    {/* The gauge is locked until the learner says what the angle at P is
        going to do, because this slide IS that prediction coming out wrong:
        every instinct says the angle something is seen under changes when
        you move, and here it refuses. A control that redraws a result the
        page has already stated teaches nothing. Same gate shape as S3. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.08}}
      style={{borderRadius:14,padding:"0.9rem 1.05rem",marginBottom:"0.9rem",
        background:dark?`${th.col}16`:`${th.col}0a`,
        border:`2px solid ${th.col}66`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:th.col,marginBottom:"0.45rem"}}>
        Call it first
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        In the picture below, <b style={{color:pal.sageT,fontWeight:800}}>P</b> sits on the arc and
        looks across at the two ends of the chord. You are about to walk P a long way
        round the circle.
        <span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>
          The angle at P will…
        </span>
      </div>
      <div style={{display:"flex",gap:"0.4rem",marginTop:"0.6rem",flexWrap:"wrap"}}>
        {[["open","open as P nears the chord"],["close","close as P moves away"],["hold","not move at all"]].map(([key,label])=>(
          <motion.button key={key} whileHover={called?{}:{y:-2}} whileTap={{scale:0.96}}
            onClick={()=>{if(!called){setCalled(key);playSound(key==="hold"?"correct":"wrong")}}}
            style={{flex:"1 1 9rem",padding:"0.55rem 0.6rem",borderRadius:10,cursor:called?"default":"pointer",
              border:`2px solid ${called===key?th.col:`${th.col}59`}`,
              background:called===key?th.col:"transparent",
              color:called===key?"#fff":th.col,opacity:called&&called!==key?0.45:1,
              fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,lineHeight:1.35}}>
            {label}
          </motion.button>
        ))}
      </div>
      {called&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{marginTop:"0.7rem",paddingTop:"0.7rem",borderTop:`1.5px solid ${th.col}4d`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        {called==="hold"
          ?<>You called it, and it is the answer hardly anybody gives. Moving P swings both
            sight-lines at once, and it swings them by amounts that cancel.</>
          :<>It does not move, which is why this slide is worth a playground. Moving P swings
            both sight-lines at once, and it swings them by amounts that cancel.</>}
        <span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>
          The gauge is unlocked. Drive P to both ends and watch a live measurement refuse you.
        </span>
      </motion.div>}
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${th.col}55`,
        boxShadow:dark?`0 6px 32px ${th.col}22`:`0 6px 24px ${th.col}14`,
        transition:"border-color 0.3s,box-shadow 0.3s"}}>

      {/* SVG */}
      <div style={{background:dark?"#0c0808":"#fdf8f0"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <circle cx={cx} cy={cy} r={r} fill="none"
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={2}/>
          <AnimatePresence mode="wait">
            <motion.g key={theorem}
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}>
              {th.render()}
            </motion.g>
          </AnimatePresence>
        </svg>
      </div>

      {/* Slider for point P */}
      <div style={{padding:"0.6rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${th.col}22`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
          fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.3rem"}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem",
            color:called?th.col:pal.ink2}}>
            {called
              ?<><motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                  style={{display:"inline-block"}}>↔</motion.span>Move P</>
              :<><span aria-hidden="true">🔒</span>Locked until you call it</>}
          </span>
          <motion.span key={pointAngle} initial={{opacity:0.4,scale:1.2}} animate={{opacity:1,scale:1}}
            transition={{duration:0.15}}
            style={{display:"inline-block",fontWeight:800,fontSize:"1.25rem",color:th.col}}>P at {pointAngle}°</motion.span>
        </div>
        <DragGauge dark={dark} value={pointAngle} onChange={setPointAngle} min={190} max={350} step={2}
          accent={th.col} disabled={!called}/>

        {/* The payoff, pinned under the picture and recomputed on every
            move: P swings all the way round and the measured angle does not
            shift. Colours match the lines the numbers describe. */}
        {/* This strip ends on "always 2", which is the answer to the gate
            above it, so it waits for the commitment exactly as S3's legend
            does. */}
        {called&&<div style={{marginTop:"0.65rem",display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.45rem",flexWrap:"wrap",padding:"0.6rem 0.8rem",borderRadius:12,
          background:dark?`${th.col}16`:`${th.col}0b`,border:`1.5px solid ${th.col}`}}>
          {theorem===0?<>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>at P:</span>
            <motion.span key={liveInscribed.toFixed(1)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",
                fontWeight:800,color:pal.sageT}}>{liveInscribed.toFixed(1)}°</motion.span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>at O:</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,color:"#c04000"}}>{centralDeg}°</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",fontWeight:700,color:th.col}}>
              ratio {(centralDeg/Math.max(0.001,liveInscribed)).toFixed(2)}, always 2
            </span>
          </>:<>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>angle APB =</span>
            <motion.span key={liveSemi.toFixed(1)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",
                fontWeight:800,color:"#7050d0"}}>{liveSemi.toFixed(1)}°</motion.span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",fontWeight:700,color:th.col}}>
              wherever P goes on the semicircle
            </span>
          </>}
        </div>}
      </div>

      {/* Explanation */}
      <div style={{padding:"0.85rem 1.2rem",
        background:dark?`${th.col}0a`:`${th.col}06`,
        borderTop:`1px solid ${th.col}22`}}>
        <motion.div key={theorem} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{duration:0.25}}>
          {th.explain}
        </motion.div>
      </div>
    </motion.div>

    {/* Flavour `prove`: the slide makes two claims, that the factor is two
        and that P's position never enters the argument. One option offers
        "depends on where P is", so answering checks both claims hold. */}
    <MCQ dark={dark} topic="Which vertex carries the double" accent={"#c04000"}
      flavour="prove"
      bridge="The steps above got the factor of two from nothing more than two equal base angles, then let you drag P around and watch it refuse to shift. Here is a fresh chord."
      coachTip="The two vertices are not interchangeable: one sits at the centre, the other on the circle. The doubt is only which way round the factor of two runs."
      q={<>A chord AB makes a <b style={{color:"#c04000",fontWeight:800}}>central angle of 80°</b>. What
        angle does it make at a point <b style={{color:pal.sageT,fontWeight:800}}>P</b> anywhere on the
        major arc?</>}
      /* Option balance. A correct option stating the theorem outright in a
         longer clause, beside two options naming their relation in brackets,
         is both the longest row and the only one that justifies itself. It
         takes the same bracketed shape as its neighbours, and the
         direction-of-travel argument stays in the ExSteps. */
      options={[
        "40° (half the central angle)",
        "80° (same as the central angle)",
        "160° (twice the central angle)",
        "Depends on where P is on the arc",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c04000"} steps={[
          <>The centre is the vertex carrying the doubled angle, so P carries the half.</>,
          <>That fixes the direction of travel: 80 ÷ 2 = <strong>40°</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label="What the argument never used">
          Nowhere did it matter <strong>where</strong> P sits, only that P is on the circle. That is exactly
          why the answer stays <strong>40°</strong> at every point of that arc.
        </ExNote>
      </>}
      takeaway={<>The centre always holds the larger angle. If you catch yourself doubling instead of halving, ask which of the two vertices is the centre and the direction settles itself.</>}
      hint="Settle first which of the two vertices is the centre and which one sits on the circle. Then ask which of them the theorem hands the larger angle to, and 80° has only one direction it can travel."
      onAnswer={v=>{if(v)setAns(true)}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The strip carries the one thing the slide has NOT said: where
          these two theorems leave you. Restating the ExNote's conclusion,
          that the answer stays 40° at every point of the arc, repeats
          something read twenty seconds earlier. */}
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Both theorems on this slide come from the same place: the radii are all the same
        length, so every chord drags two isosceles triangles along with it. That single fact
        is doing all the work in Euclid's third book.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="inscribed angle = ½ central · semicircle angle = 90°"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S6: Constructions, ruler and compass built by your own clicks ─────────────
// Nothing animates on its own. Each move is triggered by the player
// performing it, the same way a compass is actually worked, so the
// perpendicular bisector is something built rather than a video watched.
function Eucl_S6({next,dark}){
  const pal=P(dark)
  const[built,setBuilt]=useState(0) // 0..4, how many construction moves done
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const STEPS=4

  // Geometry
  const W=300,H=160
  const Ax=55,Ay=80, Bx=245,By=80
  const mid=(Ax+Bx)/2
  const arcR=110 // compass radius for the arcs
  const intY_above=80-Math.sqrt(arcR*arcR-(mid-Ax)*(mid-Ax))
  const intY_below=80+Math.sqrt(arcR*arcR-(mid-Ax)*(mid-Ax))

  // ±46° keeps the whole compass sweep inside the box, y from 1 to 159, and
  // still clears the two crossing points, which sit at ±30.3°, comfortably.
  // A ±80° sweep at radius 110 puts the arc endpoints at y = 80 ∓ 108, that
  // is at -28 and 188 in a viewBox only 160 tall, so both arcs come out
  // sliced flat against the top and bottom edges of the frame, which reads
  // as a drawing error rather than as a compass swing.
  const ARC_SWEEP=46
  const arcAPath=(()=>{
    const s=-ARC_SWEEP*Math.PI/180,e=ARC_SWEEP*Math.PI/180
    return `M ${Ax+arcR*Math.cos(s)} ${Ay+arcR*Math.sin(s)} A ${arcR} ${arcR} 0 0 1 ${Ax+arcR*Math.cos(e)} ${Ay+arcR*Math.sin(e)}`
  })()
  const arcBPath=(()=>{
    const s=(180+ARC_SWEEP)*Math.PI/180,e=(180-ARC_SWEEP)*Math.PI/180
    return `M ${Bx+arcR*Math.cos(s)} ${By+arcR*Math.sin(s)} A ${arcR} ${arcR} 0 0 0 ${Bx+arcR*Math.cos(e)} ${By+arcR*Math.sin(e)}`
  })()

  const stepData=[
    {
      title:"Draw segment AB",
      action:"Draw AB →",
      desc:"Two points, A and B, joined by a straight-edge segment. Postulate I in action.",
      col:pal.warm,
    },
    {
      title:"Plant the compass at A, swing an arc",
      action:"Swing arc from A →",
      // The compass opening is the part the proof later turns on, so it
      // stays in the only sentence on this step that teaches. The sweep
      // instruction is stage direction and lives on the button underneath,
      // which already reads "Swing arc from A".
      desc:"Open the compass to more than half of AB, plant the point at A, and sweep an arc above and below the line.",
      col:pal.sage,
    },
    {
      title:"Same width, plant at B, swing again",
      action:"Swing arc from B →",
      desc:"Without changing the compass width at all, plant it at B and sweep a second arc. Watch for where the two arcs cross.",
      col:"#7050d0",
    },
    {
      title:"Connect the two crossings",
      action:"Draw the bisector →",
      desc:"A line through the two intersection points. It's perpendicular to AB and passes through its exact midpoint, by pure geometry and no measuring.",
      col:"#c04000",
    },
  ]
  const sd=stepData[Math.min(built,STEPS-1)]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"No markings, no protractor. Two arcs of the same width, and the answer is exact." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Ruler & Compass</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          No numbers. No measuring. You build it, one move at a time.
        </div>
        {/* The goal stays in the paragraph; the controls instruction is
            the pill below it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
          Build the exact perpendicular bisector of AB with nothing but a
          straight-edge and a compass.
        </div>
      </div>
    </motion.div>

    {built===0&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sandT,
          background:dark?`${pal.sand}22`:`${pal.sand}12`,border:`1.5px solid ${pal.sand}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>›</motion.span>
          One move at a time
        </span>
      </div>
    )}

    {/* Main construction card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${sd.col}55`,
        boxShadow:dark?`0 8px 36px ${sd.col}22`:`0 6px 26px ${sd.col}14`,
        transition:"border-color 0.4s,box-shadow 0.4s"}}>

      {/* Header */}
      <div style={{
        background:dark?"linear-gradient(135deg,#14100a,#281e0c)":"linear-gradient(135deg,#5a4008,#907020)",
        padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
            color:"rgba(255,255,255,0.62)",textTransform:"uppercase",
            letterSpacing:"0.1em",marginBottom:"0.22rem"}}>
            Perpendicular bisector
          </div>
          <motion.div key={built} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:"#fff",fontWeight:800,lineHeight:1.2}}>
            {built>=STEPS?"Construction complete":sd.title}
          </motion.div>
        </div>
        {/* Step dots */}
        <div style={{display:"flex",gap:"0.4rem",alignItems:"center"}}>
          {stepData.map(({col},i)=>(
            <div key={i}
              style={{width:i<built?24:8,height:8,borderRadius:4,
                background:i<built?col:"rgba(255,255,255,0.2)",
                transition:"all 0.3s"}}/>
          ))}
        </div>
      </div>

      {/* SVG, revealing only what has been built so far */}
      <div style={{background:dark?"#110e06":"#fdf8f0",padding:"0.5rem"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>

          {built>=1&&<motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.4}}>
            <line x1={Ax} y1={Ay} x2={Bx} y2={By} stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
            <circle cx={Ax} cy={Ay} r={6} fill={pal.warm}/>
            <circle cx={Bx} cy={By} r={6} fill={pal.warm}/>
            <text x={Ax} y={Ay+22} fontSize={17} fontFamily="DM Mono" fill={pal.warm} textAnchor="middle" fontWeight="bold">A</text>
            <text x={Bx} y={By+22} fontSize={17} fontFamily="DM Mono" fill={pal.warm} textAnchor="middle" fontWeight="bold">B</text>
          </motion.g>}

          {built>=2&&<motion.path key="arcA" d={arcAPath}
            initial={{opacity:0}} animate={{opacity:0.7}} transition={{duration:0.5}}
            fill="none" stroke={pal.sage} strokeWidth={2}/>}

          {built>=3&&<motion.path key="arcB" d={arcBPath}
            initial={{opacity:0}} animate={{opacity:0.7}} transition={{duration:0.5}}
            fill="none" stroke="#7050d0" strokeWidth={2}/>}

          {built>=3&&<motion.g initial={{opacity:0,scale:0.4}} animate={{opacity:1,scale:1}}
            transition={{delay:0.35,type:"spring",stiffness:340,damping:16}}>
            <circle cx={mid} cy={intY_above} r={6} fill={pal.sage}/>
            <circle cx={mid} cy={intY_below} r={6} fill={pal.sage}/>
          </motion.g>}

          {built>=4&&<motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.4}}>
            <line x1={mid} y1={intY_above-20} x2={mid} y2={intY_below+20}
              stroke="#c04000" strokeWidth={3} strokeLinecap="round"/>
            <circle cx={mid} cy={Ay} r={6} fill="#c04000" stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2.5}/>
            <text x={mid} y={Ay-16} fontSize={15} fontFamily="DM Mono" fill="#c04000" textAnchor="middle" fontWeight="bold"
              stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">midpoint</text>
            {/* The right-angle marker is flush with both the bisector and
                AB, and the midpoint dot is pulled in so it does not swallow
                the two inner edges. A corner marker floating clear of the
                corner it marks is worst on the one slide whose whole claim
                is that the corner is square. */}
            <rect x={mid} y={Ay-12} width={12} height={12} fill="none" stroke="#c04000" strokeWidth={2}/>
          </motion.g>}
        </svg>
      </div>

      {/* Step description + action */}
      <div style={{padding:"0.8rem 1.2rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${sd.col}22`}}>
        <motion.div key={built} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{duration:0.25}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
            color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
          {built>=STEPS
            ?"Done. A perpendicular bisector, built with no markings and no protractor."
            :sd.desc}
        </motion.div>

        <div style={{display:"flex",gap:"0.5rem",alignItems:"center",flexWrap:"wrap"}}>
          {built>0&&<motion.button whileHover={{x:-2}} whileTap={{scale:0.96}}
            onClick={()=>setBuilt(b=>Math.max(0,b-1))}
            style={{padding:"0.4rem 0.9rem",borderRadius:8,border:"none",cursor:"pointer",
              background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
              color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700}}>
            ↺ undo
          </motion.button>}

          {built<STEPS
            ?<motion.button whileHover={{y:-1}} whileTap={{scale:0.96}}
                onClick={()=>{setBuilt(b=>b+1);playSound("correct")}}
                style={{padding:"0.5rem 1.2rem",borderRadius:8,border:"none",cursor:"pointer",
                  background:sd.col,color:"#fff",fontFamily:"'DM Mono',monospace",
                  fontSize:"1rem",fontWeight:800}}>
                {sd.action}
              </motion.button>
            :<motion.button whileHover={{y:-1}} whileTap={{scale:0.96}}
                onClick={()=>setBuilt(0)}
                style={{padding:"0.5rem 1.2rem",borderRadius:8,cursor:"pointer",
                  background:"none",border:`1.5px solid ${pal.sand}`,color:pal.sandT,
                  fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800}}>
                ↺ rebuild from scratch
              </motion.button>}

          <div style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
            fontSize:"0.95rem",fontWeight:700,color:pal.ink2}}>{Math.min(built,STEPS)} / {STEPS} moves made</div>
        </div>
      </div>
    </motion.div>

    {/* The argument for why two arc crossings give that exact line, rather
        than the assertion in step four's caption that they do. Four clicks
        leave a learner with no idea why two crossings should produce that
        line and not some other, and an argument that makes the result
        inevitable beats a statement of it. The argument turns on the one
        thing the construction insisted on, that the compass width was never
        touched between the two swings, and it arrives when the build is
        finished so it names what was just done rather than instructing
        ahead of it. */}
    {built>=STEPS&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{borderRadius:13,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}`}}>
      <div style={{background:`linear-gradient(120deg, ${pal.sand}, ${pal.sand}bb)`,
        padding:"0.55rem 1.05rem",fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
        fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase",color:"#fff"}}>
        Why two crossings give that exact line
      </div>
      <div style={{padding:"0.9rem 1.05rem",background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.34rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
          You never changed the compass width, and that one refusal is the entire proof.
        </div>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Both arcs were swung at the <strong>same opening</strong>, so each crossing sits that
            opening away from A and the very same distance away from B.</>,
          <>A point equally far from A and from B cannot lean towards either, so it has to lie on
            the line that <strong>mirrors A onto B</strong>: through the middle of AB, and square to it.</>,
          <>Two points settle a line, and you made two. So the line you drew is not merely close to
            the perpendicular bisector, it <strong>is</strong> it.</>,
        ]}/>
        <div style={{marginTop:"0.75rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          Notice what never appeared: a number. "The same opening" is a property the compass
          holds for you, which is why the result is exact rather than accurate to the width of
          a pencil line.
        </div>
      </div>
    </motion.div>}

    {/* What ruler+compass can do */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        fontWeight:800,marginBottom:"0.6rem"}}>What ruler and compass can construct</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {sym:"Bisect any angle",desc:"Cut it into two equal halves, and never measure a thing."},
          {sym:"Equilateral triangle",desc:"Three equal sides out of one segment, compass only."},
          {sym:"Regular hexagon",desc:"Six equal sides, because the circle's radius is already the side length."},
          {sym:"√2, √3, √5…",desc:"Irrational lengths, built exactly, out of whole numbers. A decimal with no last digit, and you can put a pencil on both ends of it."},
        ].map(({sym,desc})=>(
          <div key={sym} style={{display:"grid",gridTemplateColumns:"160px 1fr",
            alignItems:"start",gap:"0.8rem",padding:"0.7rem 1rem",borderRadius:11,
            background:dark?`${pal.sand}0d`:`${pal.sand}07`,border:`1.5px solid ${pal.sand}33`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.sandT,fontWeight:800}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.6}}>{desc}</div>
          </div>
        ))}
      </div>
    </div>

    {/* Flavour `predict`: the trisection result appears nowhere on the
        slide above, so the learner is genuinely calling where the limit of
        the two tools falls before the explanation says. */}
    <MCQ dark={dark}
      topic="What the tools cannot reach" accent={pal.sand}
      flavour="predict"
      bridge="Four moves gave an exact bisector with nothing measured and no number anywhere in them. That is the standard the rest of the list has to meet."
      coachTip="Every new point these tools produce is where two lines or circles meet, which is why the lengths they can build are made of square roots and nothing deeper."
      q={<>Which of these is <b style={{color:pal.sandT,fontWeight:800}}>impossible</b> with ruler and
        compass alone?</>}
      /* Option balance. A correct option that answers the question inside
         its own brackets, beside three bare distractors carrying no such
         note, ends the card before the other three are read. Four bare
         constructions now; the impossibility proof and its date are in the
         ExFacts below, which is where that fact belongs. */
      options={[
        "Trisecting an arbitrary angle",
        "Bisecting a line segment",
        "Constructing an equilateral triangle",
        "Drawing a perpendicular from a point to a line",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sand} items={[
          { term:"Bisecting", does:"You did it yourself", note:"a construction from this very slide" },
          { term:"Trisecting", does:"Proved impossible in 1837", note:"by Pierre Wantzel, and never since disputed" },
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Why the proof is not geometric">
          Ruler and compass can only ever reach lengths built from <strong>square roots</strong>. A general
          trisection demands a <strong>cube root</strong>. So it was never that trisecting is hard. It is
          that the two tools cannot spell it.
        </ExNote>
      </>}
      takeaway={<>Impossibility here is a fact about the tools, not about the shape. Knowing what a method can never reach is worth as much as knowing what it can.</>}
      hint="One of these four you built with your own hands a minute ago, so cross it straight off. Among what is left, ask how many equal parts each one is really demanding."
      onAnswer={v=>{if(v)setAns(true)}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here: the takeaway three centimetres above already says,
          at heading size, that impossibility is about the tool and not the
          shape. Saying it again smaller adds no second thought, it only
          makes the first one look less certain. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="ruler+compass · bisect · perpendicular · trisection impossible"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S7: Area formulas, a live cut-and-rearrange playground ────────────────────
// Every shape here responds to a slider in real time: the SVG and the
// formula's plugged-in numbers update together, so the "why" is something
// the player watches happen rather than a caption underneath a fixed picture.
function Eucl_S7({next,dark}){
  const pal=P(dark)
  const[shape,setShape]=useState("triangle")
  const[baseU,setBaseU]=useState(8)     // shared base, in abstract units
  const[heightU,setHeightU]=useState(6) // shared height, in abstract units
  const[rC,setRC]=useState(6)           // circle radius, in abstract units
  const WEDGES=[4,8,16,32,48]
  const[wedgeIdx,setWedgeIdx]=useState(1)
  const N=WEDGES[wedgeIdx]
  // Two calls stand between the learner and the wedge gauge, on the
  // reference shape: what the teeth do as the count climbs, then a separate
  // question about the edge those teeth leave behind. Left free, the gauge
  // moves without anything having been asked, and the prose under it walks
  // the learner from "alternating puts half the arc along the top" all the
  // way to πr², handing over the one genuinely surprising step in the
  // derivation, which is that only HALF the rim ends up along the top,
  // because alternation deals every second arc to the bottom. That prose is
  // the verdict on the two calls instead.
  const[teethCall,setTeethCall]=useState(null)
  const[rimCall,setRimCall]=useState(null)
  const[wedgeCall,setWedgeCall]=useState(false)   // commit unlocks the gauge
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=205
  const UNIT=13.5
  const leftX=40,baseY=182
  const rightX=leftX+baseU*UNIT
  const apexY=baseY-heightU*UNIT

  const triArea=0.5*baseU*heightU
  const parArea=baseU*heightU
  const circArea=Math.PI*rC*rC
  const fmt=v=>Number.isInteger(v)?String(v):v.toFixed(1)

  const meta={
    triangle:{col:"#7050d0",label:"Triangle",formula:`½ × ${baseU} × ${heightU} = ${fmt(triArea)}`},
    parallelogram:{col:pal.warm,label:"Parallelogram",formula:`${baseU} × ${heightU} = ${fmt(parArea)}`},
    circle:{col:"#c03050",label:"Circle",formula:`π × ${rC}² ≈ ${fmt(circArea)}`},
  }
  const sh=meta[shape]

  // Circle-tab geometry: the wedge strip always spans a fixed on-screen
  // width, so it never overflows the viewBox whatever N or the radius is.
  // Height still tracks the radius, so "height ≈ r" stays visually true.
  const R_disp=18+rC*3
  const ZIG_W=112
  const arcLen=ZIG_W/N
  const zigX0=170
  const zigWedges=Array.from({length:N},(_,i)=>{
    const x0=zigX0+i*arcLen, x1=x0+arcLen, apexX=(x0+x1)/2
    const bY=190,tY=190-R_disp
    return i%2===0?[[x0,bY],[x1,bY],[apexX,tY]]:[[x0,tY],[x1,tY],[apexX,bY]]
  })

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every area formula you will ever use is a cut-and-rearrange trick in disguise." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Area</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          Nobody made these formulas up. Watch them prove themselves.
        </div>
        {/* What this paragraph is really promising, that the picture and
            the numbers move together, is the one idea worth keeping; the
            instruction is the tab row underneath. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
          The picture and the numbers move together, so nothing here is left for you
          to take on faith.
        </div>
      </div>
    </motion.div>

    {/* Three toggle buttons */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {Object.entries(meta).map(([key,{col,label}])=>(
        <motion.button key={key} whileHover={shape!==key?{y:-2}:{}} whileTap={{scale:0.97}}
          onClick={()=>setShape(key)}
          style={{flex:1,padding:"0.6rem 0.3rem",border:"none",borderRadius:11,cursor:"pointer",
            background:shape===key?col:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
            color:shape===key?"#fff":pal.ink2,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:shape===key?800:600,
            transition:"all 0.2s"}}>
          {label}
        </motion.button>
      ))}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${sh.col}55`,
        boxShadow:dark?`0 6px 32px ${sh.col}22`:`0 6px 24px ${sh.col}14`,
        transition:"border-color 0.3s,box-shadow 0.3s"}}>

      {/* Formula header: always the live, plugged-in numbers */}
      <div style={{background:dark?"rgba(0,0,0,0.35)":"rgba(0,0,0,0.06)",
        padding:"0.8rem 1.2rem",borderBottom:`1px solid ${sh.col}33`,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
          color:sh.col,textTransform:"uppercase",letterSpacing:"0.08em",fontWeight:800}}>
          Area right now
        </div>
        {/* The live formula is the hero of this card. */}
        <motion.div key={sh.formula} initial={{opacity:0.3,scale:1.14}} animate={{opacity:1,scale:1}}
          transition={{type:"spring",stiffness:420,damping:18}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
            color:sh.col,fontWeight:800,letterSpacing:"-0.01em"}}>{sh.formula}</motion.div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e0a12":"#f8f4ff"}}>
        <AnimatePresence mode="wait">
          <motion.div key={shape} initial={{opacity:0}} animate={{opacity:1}}
            exit={{opacity:0}} transition={{duration:0.25}}>

            {shape==="triangle"&&<svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              <polygon points={`${leftX},${baseY} ${rightX},${baseY} ${leftX+(rightX-leftX)*0.55},${apexY}`}
                fill={dark?"rgba(112,80,208,0.22)":"rgba(112,80,208,0.13)"} stroke="#7050d0" strokeWidth={2.5}/>
              <polygon points={`${leftX},${baseY} ${rightX},${baseY} ${rightX+(rightX-leftX)*0.55},${apexY} ${leftX+(rightX-leftX)*0.55},${apexY}`}
                fill="none" stroke="rgba(112,80,208,0.28)" strokeWidth={1.5} strokeDasharray="5,4"/>
              <line x1={leftX+(rightX-leftX)*0.55} y1={apexY} x2={leftX+(rightX-leftX)*0.55} y2={baseY}
                stroke="#7050d0" strokeWidth={1.5} strokeDasharray="5,4" opacity={0.7}/>
              <rect x={leftX+(rightX-leftX)*0.55} y={baseY-10} width={10} height={10} fill="none" stroke="#7050d0" strokeWidth={1.5}/>
              <text x={(leftX+rightX)/2} y={baseY+20} fontSize={18} fontFamily="DM Mono" fill="#7050d0" textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">base = {baseU}</text>
              <text x={leftX+(rightX-leftX)*0.55+13} y={(apexY+baseY)/2} fontSize={18} fontFamily="DM Mono" fill="#7050d0" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">h = {heightU}</text>
            </svg>}

            {shape==="parallelogram"&&<svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              <polygon points={`${leftX},${baseY} ${rightX},${baseY} ${rightX+(rightX-leftX)*0.35},${apexY} ${leftX+(rightX-leftX)*0.35},${apexY}`}
                fill={dark?"rgba(200,96,42,0.22)":"rgba(200,96,42,0.13)"} stroke={pal.warm} strokeWidth={2.5}/>
              {/* The overhang that IS part of the parallelogram is the one
                  on the right, and it slides LEFT into the notch, which is
                  drawn empty and dashed so the move has a visible
                  destination. A solidly shaded wedge drawn at the LEFT sits
                  on the far side of the leaning left edge, so it is not a
                  piece of the shape at all, and the shear does not work
                  that way round. */}
              <polygon points={`${leftX},${baseY} ${leftX+(rightX-leftX)*0.35},${apexY} ${leftX},${apexY}`}
                fill="none" stroke={pal.warm} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.75}/>
              <polygon points={`${rightX},${baseY} ${rightX+(rightX-leftX)*0.35},${apexY} ${rightX},${apexY}`}
                fill={dark?"rgba(200,96,42,0.4)":"rgba(200,96,42,0.32)"} stroke={pal.warm} strokeWidth={1.5}/>
              <line x1={leftX+(rightX-leftX)*0.35} y1={apexY} x2={leftX+(rightX-leftX)*0.35} y2={baseY}
                stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.7}/>
              <rect x={leftX+(rightX-leftX)*0.35} y={baseY-10} width={10} height={10} fill="none" stroke={pal.warm} strokeWidth={1.5}/>
              <text x={(leftX+rightX)/2} y={baseY+20} fontSize={18} fontFamily="DM Mono" fill={pal.warm} textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">base = {baseU}</text>
              <text x={leftX+(rightX-leftX)*0.35+13} y={(apexY+baseY)/2} fontSize={18} fontFamily="DM Mono" fill={pal.warm} fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">h = {heightU}</text>
            </svg>}

            {shape==="circle"&&<svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              <circle cx={90} cy={105} r={R_disp}
                fill={dark?"rgba(192,48,80,0.15)":"rgba(192,48,80,0.1)"} stroke="#c03050" strokeWidth={2.5}/>
              <line x1={90} y1={105} x2={90+R_disp} y2={105} stroke="#c03050" strokeWidth={2} strokeDasharray="5,4" opacity={0.8}/>
              <text x={90+R_disp/2} y={95} fontSize={18} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">r={rC}</text>
              {Array.from({length:N},(_,i)=>{
                const ang=i*2*Math.PI/N
                return <line key={i} x1={90} y1={105} x2={90+R_disp*Math.cos(ang)} y2={105-R_disp*Math.sin(ang)}
                  stroke="#c03050" strokeWidth={1} opacity={0.22}/>
              })}
              {zigWedges.map((tri,i)=>(
                <polygon key={i} points={tri.map(p=>p.join(",")).join(" ")}
                  fill={dark?(i%2===0?"rgba(192,48,80,0.32)":"rgba(192,48,80,0.18)"):(i%2===0?"rgba(192,48,80,0.24)":"rgba(192,48,80,0.12)")}
                  stroke="#c03050" strokeWidth={0.75}/>
              ))}
            </svg>}
          </motion.div>
        </AnimatePresence>
        {/* The caption sits out here, below the drawing, where the line
            wraps at 1.05rem and cannot collide with anything inside the
            drawing. As a 13px <text> at y = H - 4 it is below the size
            anything a learner has to read is allowed to be, and the strings
            run roughly 460 user units wide inside a 300-wide viewBox, so
            they are sliced off at BOTH edges and, centred on the base, land
            on top of the base label. */}
        <div style={{padding:"0 1rem 0.7rem",marginTop:"-0.2rem",
          fontFamily:"'Fraunces',serif",fontSize:"1.05rem",
          lineHeight:1.55,color:pal.ink2,textAlign:"center"}}>
          {shape==="triangle"&&<>Dashed: the parallelogram this triangle sits inside.</>}
          {shape==="parallelogram"&&<>Solid wedge: the piece that moves. Dashed notch: where it lands.</>}
          {shape==="circle"&&<>Left and right are the same disc, in the same {N} pieces.</>}
        </div>
      </div>

      {/* Sliders: the picture and the formula both react live */}
      <div style={{padding:"0.85rem 1.2rem",
        background:dark?`${sh.col}0a`:`${sh.col}06`,
        borderTop:`1px solid ${sh.col}22`}}>
        {(shape==="triangle"||shape==="parallelogram")&&<>
          <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:sh.col,marginBottom:"0.3rem"}}>
            <span>base</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{baseU}</span>
          </div>
          <div style={{marginBottom:"0.7rem"}}>
            <DragGauge dark={dark} value={baseU} onChange={setBaseU} min={4} max={12} step={1} accent={sh.col}/>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:sh.col,marginBottom:"0.3rem"}}>
            <span>height</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{heightU}</span>
          </div>
          <DragGauge dark={dark} value={heightU} onChange={setHeightU} min={3} max={9} step={1} accent={sh.col}/>
          <div style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.75}}>
            {shape==="triangle"
              ?<>The triangle is always exactly half its ghost parallelogram: ½ × {baseU} × {heightU} = <strong style={{color:sh.col}}>{fmt(triArea)}</strong>.</>
              /* The piece that is genuinely part of the parallelogram is
                 the overhang at the RIGHT, and it travels left. Saying the
                 cut-off triangle slides from the left edge to the right runs
                 the shear backwards, and the drawing above has to agree with
                 it. */
              :<>Lift the overhang off the right end and drop it into the notch at the left: nothing is added and nothing is lost, so the parallelogram and the rectangle share an area, {baseU} × {heightU} = <strong style={{color:sh.col}}>{fmt(parArea)}</strong>.</>}
          </div>
        </>}
        {shape==="circle"&&<>
          <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:sh.col,marginBottom:"0.3rem"}}>
            <span>radius</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{rC}</span>
          </div>
          <div style={{marginBottom:"0.7rem"}}>
            <DragGauge dark={dark} value={rC} onChange={setRC} min={3} max={9} step={1} accent={sh.col}/>
          </div>
          {/* The gate: the setting is dealt (eight wedges, already laid
              out), two separate questions are put, and only a commit
              unlocks the gauge. The first asks what the teeth do, which the
              gauge is about to settle in front of the learner; "shrink but
              always keep a visible sawtooth" is the staircase intuition and
              is a wrong answer worth having. The second is the one the
              derivation turns on, and it is deliberately NOT about the
              strip's width: this drawing lays the wedges out side by side
              rather than interlocking them, so the outline spans the whole
              rim while only half the rim lies along the top. Asking how
              much of the 2πr ends up on the top edge is true of both this
              picture and the real construction, and 2πr ("no arc was thrown
              away") is exactly how people misremember it. */}
          <div style={{marginTop:"0.9rem",borderRadius:14,padding:"0.9rem 1.05rem",
            background:dark?`${sh.col}18`:`${sh.col}0c`,
            border:`2px solid ${sh.col}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
              letterSpacing:"0.13em",textTransform:"uppercase",color:sh.col,marginBottom:"0.45rem"}}>
              Call both, then commit
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
              The disc on the left is cut into <b style={{color:sh.col,fontWeight:800}}>{WEDGES[1]}</b> wedges
              and dealt out on the right, alternating up and down. The strip it makes has a row of teeth
              along the top, and the gauge below can take the count to 48.
            </div>
            {[
              {k:"teeth",val:teethCall,set:setTeethCall,
               q:<>As the count climbs, those teeth…</>,
               opts:[["gone","get too fine to see, and the outline tightens to a rectangle"],
                     ["saw","shrink, but the outline keeps a visible sawtooth however far you go"],
                     ["same","stay the same size, and you simply get more of them"]]},
              {k:"rim",val:rimCall,set:setRimCall,
               q:<>And of the whole rim, all <b style={{color:sh.col,fontWeight:800}}>2πr</b> of it,
                 the part left lying along the <b style={{color:sh.col,fontWeight:800}}>top</b> edge is…</>,
               opts:[["half","πr, half of it"],
                     ["whole","2πr, all of it, since no arc was thrown away"],
                     ["less","less and less, because the teeth eat into it"]]},
            ].map(({k,val,set,opts,q})=>(
              <div key={k} style={{marginTop:"0.75rem"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.6,marginBottom:"0.45rem"}}>{q}</div>
                <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  {opts.map(([key,label])=>(
                    <motion.button key={key} whileHover={wedgeCall?{}:{x:3}} whileTap={{scale:0.98}}
                      onClick={()=>{if(!wedgeCall)set(key)}}
                      style={{textAlign:"left",padding:"0.55rem 0.8rem",borderRadius:10,
                        cursor:wedgeCall?"default":"pointer",
                        border:`2px solid ${val===key?sh.col:`${sh.col}55`}`,
                        background:val===key?sh.col:"transparent",
                        color:val===key?"#fff":sh.col,
                        opacity:val&&val!==key?0.45:1,
                        fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,lineHeight:1.45}}>
                      {label}
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
            {!wedgeCall&&<motion.button whileHover={teethCall&&rimCall?{y:-2}:{}} whileTap={{scale:0.97}}
              onClick={()=>{if(teethCall&&rimCall){setWedgeCall(true);playSound(rimCall==="half"?"correct":"wrong")}}}
              disabled={!(teethCall&&rimCall)}
              style={{width:"100%",marginTop:"0.8rem",padding:"0.65rem",borderRadius:11,
                border:"none",cursor:teethCall&&rimCall?"pointer":"default",
                background:teethCall&&rimCall?sh.col:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"),
                color:teethCall&&rimCall?"#fff":pal.ink2,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800}}>
              {teethCall&&rimCall?"Commit to it":"Answer both to unlock the gauge"}
            </motion.button>}
            {wedgeCall&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1.5px solid ${sh.col}55`,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
              {teethCall==="gone"
                ?<>The teeth do go, and you said so. Each wedge is narrower at a higher count while the
                  notch beside it narrows too, so there is nothing left of the sawtooth to see.</>
                :teethCall==="saw"
                ?<>The sawtooth does not survive. Each wedge is narrower at a higher count and the notch
                  beside it narrows with it, so by 48 there is nothing left of it to see.</>
                :<>They do not stay put. The rim is being split into more pieces, not bigger ones, so every
                  wedge is narrower than the last and by 48 the sawtooth is gone.</>}
              <span style={{display:"block",marginTop:"0.5rem"}}>
                {rimCall==="half"
                  ?<>And you had the second one too. No arc is thrown away, which is what makes 2πr tempting,
                    but alternating deals every second arc to the bottom, so the top is left holding exactly{" "}
                    <b style={{color:sh.col,fontWeight:800}}>half</b> of the rim.</>
                  :rimCall==="whole"
                  ?<>The rim does survive whole, which is the tempting part, but it does not survive on one
                    side. Alternating deals every second arc to the bottom, so the top is left holding{" "}
                    <b style={{color:sh.col,fontWeight:800}}>πr</b>, not 2πr.</>
                  :<>The teeth take nothing. Cutting finer splits the same rim into more pieces without
                    spending any of it, and alternating then deals half of it down to the bottom, so the top
                    holds <b style={{color:sh.col,fontWeight:800}}>πr</b> at every count.</>}
              </span>
              <span style={{display:"block",marginTop:"0.4rem",color:pal.ink2}}>
                The gauge is unlocked. Take it to 48 and watch the teeth go.
              </span>
            </motion.div>}
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:sh.col,margin:"0.85rem 0 0.3rem"}}>
            <span>number of wedges</span>
            <span style={{fontWeight:800,fontSize:"1.3rem"}}>
              {wedgeCall?N:<span style={{fontSize:"0.9rem",letterSpacing:"0.06em",color:pal.ink2}}>🔒 locked</span>}
            </span>
          </div>
          <DragGauge dark={dark} value={wedgeIdx} onChange={setWedgeIdx} min={0} max={WEDGES.length-1} step={1}
            accent={sh.col} disabled={!wedgeCall}/>
          {/* This text waits for the commit above, because the sentence it
              would otherwise open with ("alternating puts half the arc
              along the top") is the answer to the second question being
              asked. What is left for it is the one step neither call
              settles, and it is a step rather than a restatement: πr of rim
              along the top is a length, and a length is only an area once
              the depth under it is known. That depth is the one number on
              this tab that never moves, and the multiplication that
              actually produces πr² is stated here. */}
          {wedgeCall&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.75}}>
              At <b style={{color:sh.col,fontWeight:800}}>{N}</b> wedges the top edge is{" "}
              {N>=32?"as good as straight.":"still visibly toothed, so push the count further."} So take
              the <b style={{color:sh.col,fontWeight:800}}>πr</b> of rim lying along it as the long side.
              For the short one, go back to a single wedge: it reaches from the rim to the centre, and no
              amount of cutting shortens that, so the strip stands{" "}
              <b style={{color:sh.col,fontWeight:800}}>r</b> tall at every count.
            </div>
            <div style={{marginTop:"0.55rem",padding:"0.6rem 0.85rem",borderRadius:11,
              borderLeft:`5px solid ${sh.col}`,background:dark?`${sh.col}1a`:`${sh.col}0d`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",fontWeight:800,color:sh.col}}>
              πr × r = πr² = π × {rC}² ≈ {fmt(circArea)}
            </div>
            <div style={{marginTop:"0.5rem",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
              Nothing was cut away or added, so the area never left{" "}
              <b style={{color:sh.col,fontWeight:800}}>{fmt(circArea)}</b> at any wedge count. That is the
              formula, arrived at by rearranging rather than by being told.
            </div>
          </motion.div>}
        </>}
      </div>
    </motion.div>

    {/* Flavour `trap`: both of the standard slips are on the option list
        as finished answers. 84 is the triangle with its half dropped, and
        the "circle wins" line is what you get if you never square the
        radius. */}
    <MCQ dark={dark} topic="Two formulas, one comparison" accent={"#7050d0"}
      flavour="trap"
      bridge="The half came out of the ghost parallelogram and the square out of the wedges. Neither shape below is the one they were built on, so both formulas have to travel."
      // The tip names the shape of the decision and does none of the work.
      // Saying the triangle carries a half and the circle squares its radius
      // before π touches it hands over both of the things the question is
      // testing, before the options have been read.
      coachTip="Every option arrives with its arithmetic already done, so nothing here is a calculation. You are choosing between two written formulas."
      /* Two faults the prompt and the options have to stay clear of.
         Colour: each number wears the colour of the shape it belongs to,
         which is the only distinction the question is asking about. On this
         slide violet is the TRIANGLE tab and red is the circle, so tinting
         the circle's radius violet puts the triangle's colour on the
         circle's number and leaves the triangle's own numbers in colours
         that mean nothing here.
         Option balance: the correct option is one clause, the length of its
         neighbours. Three sentences with both sums worked and the verdict
         stated, against a three-word distractor, picks itself. Both sums are
         in the ExFacts. */
      q={<>A triangle has base <b style={{color:"#7050d0",fontWeight:800}}>12</b> and height{" "}
        <b style={{color:"#7050d0",fontWeight:800}}>7</b>. A circle has radius{" "}
        <b style={{color:"#c03050",fontWeight:800}}>3</b>. Which covers{" "}
        <b style={{color:pal.ink,fontWeight:800}}>more area</b>?</>}
      options={[
        "Triangle: ½×12×7=42, above π×9≈28.3",
        "Circle: π×9≈28.3, and that beats the triangle",
        "They are equal",
        "Triangle: ½×12×7=84 > 28.3",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#7050d0"} items={[
          { term:"½ × 12 × 7 = 42", does:"The triangle wins", note:"the half is there because a triangle is half a parallelogram" },
          { term:"π × 3² ≈ 28.3", does:"The circle loses", note:"the radius is squared before π ever touches it" },
        ]}/>
        <ExNote dark={dark} accent={"#7050d0"} label="Both slips are real">
          Drop the triangle's half and you get <strong>84</strong>, which is sitting on the list waiting for you.
          Leave the circle's radius unsquared and π × 3 gives roughly <strong>9.4</strong> instead of 28.3.
          Those are the two ways these formulas actually get misremembered.
        </ExNote>
      </>}
      takeaway={<>The one half and the squaring are the two places these formulas are misremembered, and each has a reason: the half is the second triangle, the square is the second dimension.</>}
      hint="Write both formulas out before a single number goes in. There are only two places these two ever break: the triangle's half, and whether π meets the radius before or after the squaring."
      onAnswer={v=>{if(v)setAns(true)}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Every area formula is a rearrangement proof in disguise. Know why, and there is nothing left to memorise.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="triangle: ½bh · parallelogram: bh · circle: πr²"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// ── S8: Applications, guess the concept then flip to check ────────────────────
// Each card opens as a question, not an answer: which Euclidean idea is
// doing the work gets picked before the explanation ever appears.
function Eucl_S8({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const CARDS=[
    {col:pal.warm,icon:"🏛️",title:"Architecture and engineering",
     teaser:"Bridges, cranes, and roof trusses are all built from triangles, never squares. Why?",
     // The first choice is as short as its two rivals, so the guess cannot
     // be made on length alone. The reason the shape cannot flex is the body
     // text that follows the pick, in full.
     choices:["SSS congruence","Inscribed angle theorem","The parallel postulate"],
     correct:0,
     principle:"SSS congruence",
     body:<>Fix three side lengths and there is <b style={{fontWeight:800}}>exactly one</b> triangle they can form.
       A hinged square has a second shape available to it, the rhombus, so it flexes. A triangle has
       <b style={{fontWeight:800}}> no second shape</b> to flex into, so it can only deform by breaking a side.
       That is why every truss, geodesic dome and bridge lattice is built from triangles rather than squares.</>},
    {col:pal.sage,icon:"🖥️",title:"Computer graphics and games",
     teaser:"A GPU has to decide how far apart two pixels are, millions of times a second. What's it actually computing?",
     choices:["Pythagorean distance","Central angle theorem","Ruler-and-compass construction"],
     correct:0,
     principle:"Pythagorean distance",
     body:<>Straight-line distance on screen is <b style={{fontWeight:800}}>√(Δx² + Δy²)</b>, which is Pythagoras
       running billions of times per frame. The same slide's worth of geometry does two more jobs up there:
       <b style={{fontWeight:800}}> similar triangles</b> give perspective, which is why distant things look
       smaller, and the angle between two directions drives every lighting calculation.</>},
    {col:"#7050d0",icon:"🗺️",title:"Navigation and GPS",
     teaser:"A surveyor needs the width of a river without ever crossing it. What's the trick?",
     choices:["Triangulation from two known points","Circle inscribed angle","Area formulas"],
     correct:0,
     principle:"Triangulation from a known baseline",
     body:<>Measure the angles from two points on your own bank to a landmark on the far one. A baseline plus
       <b style={{fontWeight:800}}> two angles</b> pins the triangle down completely, so every remaining distance
       follows without crossing anything. The reason it works is that angles are measurable
       <b style={{fontWeight:800}}> across a gap</b> and lengths are not. GPS satellites and ancient star
       navigators are both running this one idea.</>},
    {col:"#c04000",icon:"🎨",title:"Art and Islamic geometric patterns",
     teaser:"The intricate star patterns tiling the Alhambra's walls were drawn with only two tools. Which construction is their hidden grid?",
     choices:["Equilateral triangles and regular hexagons","Freehand curves","Random tiling, no underlying rule"],
     correct:0,
     principle:"Ruler-and-compass symmetry",
     body:<>Every pattern grows from the same three ruler-and-compass moves you used earlier: equilateral
       triangles, regular hexagons, bisected angles. Centuries afterwards, mathematicians proved there are
       exactly <b style={{fontWeight:800}}>17</b> ways a pattern can repeat symmetrically across a plane, and
       the Alhambra's craftsmen had already used <b style={{fontWeight:800}}>all seventeen</b>, by eye and by
       compass alone.</>},
  ]

  const[revealed,setRevealed]=useState([false,false,false,false])
  const[guess,setGuess]=useState([null,null,null,null])
  const[reactions,setReactions]=useState(["","","",""])
  const guessCorrectRef=useRef(-1)
  const guessWrongRef=useRef(-1)

  function pick(i,choiceIdx){
    if(revealed[i])return
    const right=choiceIdx===CARDS[i].correct
    tally.mark("card"+i, right)
    // `randomVariant` advances the anti-repeat ref, so calling it INSIDE
    // the updater makes it a side effect of rendering: React invokes an
    // updater twice under StrictMode, which walks the ref two places at once
    // and quietly defeats the "never twice in a row" guarantee the shared
    // refs exist for. Roll the line first, then hand the finished string in.
    const line=right?randomVariant(CORRECT_LINES,guessCorrectRef):randomVariant(EUCL_WRONG_LINES,guessWrongRef)
    setGuess(prev=>prev.map((v,k)=>k===i?choiceIdx:v))
    setRevealed(prev=>prev.map((v,k)=>k===i?true:v))
    setReactions(prev=>prev.map((v,k)=>k===i?line:v))
    playSound(right?"correct":"wrong")
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"2300 years old, and still quietly running your GPS and every GPU on the planet." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Euclidean Geometry in the World</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
          2300 years old. Still everywhere.
        </div>
        {/* The guess-first mechanic is worth one short line, not a
            paragraph explaining the interface. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
          Four real problems. Call which Euclidean idea is doing the work before the
          card gives it away.
        </div>
      </div>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.8rem",marginBottom:"1rem"}}>
      {CARDS.map(({col,icon,title,teaser,choices,correct,body,principle},i)=>(
        <motion.div key={i}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:13,overflow:"hidden",
            border:`2px solid ${col}44`,
            boxShadow:dark?`0 4px 20px ${col}18`:`0 3px 14px ${col}0e`}}>
          <div style={{padding:"0.7rem 1.1rem",
            background:dark?`${col}14`:`${col}09`,
            borderBottom:`1px solid ${col}33`,
            display:"flex",gap:"0.8rem",alignItems:"center"}}>
            <span style={{fontSize:"1.3rem"}}>{icon}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",
              color:col,fontWeight:800,lineHeight:1.25}}>{title}</div>
          </div>
          <div style={{padding:"0.75rem 1.1rem",
            background:dark?"rgba(0,0,0,0.05)":"transparent"}}>
            <AnimatePresence mode="wait">
              {!revealed[i]?(
                <motion.div key="q" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.2}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:600,
                    color:pal.ink,lineHeight:1.65,marginBottom:"0.65rem"}}>{teaser}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                    {choices.map((c,ci)=>(
                      <motion.button key={ci} whileHover={{x:3}} whileTap={{scale:0.98}}
                        onClick={()=>pick(i,ci)}
                        style={{textAlign:"left",padding:"0.55rem 0.8rem",borderRadius:8,
                          border:`1.5px solid ${col}44`,background:"none",cursor:"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:col,fontWeight:700}}>
                        {c}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              ):(
                <motion.div key="a" initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:0.25}}>
                  <div style={{marginBottom:"0.5rem"}}>
                    <Coach mood={guess[i]===correct?"correct":"wrong"} message={reactions[i]||(guess[i]===correct?"You had it":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
                  </div>
                  {guess[i]!==correct&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink2,marginBottom:"0.45rem"}}>
                    It's actually: {choices[correct]}
                  </div>}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.8}}>{body}</div>
                  {/* The named result doing the work, set apart so it is
                      the thing that survives the anecdote. */}
                  {principle&&(
                    <div style={{marginTop:"0.75rem",padding:"0.6rem 0.85rem",borderRadius:11,
                      borderLeft:`5px solid ${col}`,background:dark?`${col}18`:`${col}0d`}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.76rem",fontWeight:800,
                        letterSpacing:"0.1em",textTransform:"uppercase",color:col,marginBottom:"0.2rem"}}>
                        The result doing the work
                      </div>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:700,
                        color:pal.ink,lineHeight:1.5}}>{principle}</div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      ))}
    </div>

    {/* Flavour `last`: the final question of the Learn path. The river
        card above hands triangulation over in one line before moving on, so
        this is where it gets held against three plausible rivals. */}
    <MCQ dark={dark} topic="Measuring what you cannot reach" accent={pal.sand}
      flavour="last"
      bridge="The river card gave triangulation a single line and then moved straight on to the Alhambra. What it passed over is which measurements the method actually asks for."
      // The tip frames the choice: all four theorems are true, and truth is
      // not the test here. Naming the takeaway, that an angle can be taken
      // to a point nobody can reach and a length cannot, says the answer
      // before the options have been read.
      coachTip="Every option names a result that is perfectly true. The question is which one a person standing on one bank could actually carry out."
      q={<>A surveyor needs the width of a river <b style={{color:pal.sandT,fontWeight:800}}>without
        crossing it</b>. Which technique actually works?</>}
      /* Option balance. A correct option carrying the entire method, at
         twice the length of three distractors that are a named result plus a
         short clause, reads as the only finished answer on the list. It
         takes the same shape as the others, and the method is walked in the
         ExSteps. */
      options={[
        "Triangulation, from two angles taken on one bank",
        "Pythagoras, from the hypotenuse and one leg",
        "Circle theorem, treating the river as a chord",
        "Parallel postulate, since the banks are parallel",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Everything you can physically reach is on <strong>your own bank</strong>, and that gives you the baseline <strong>AB</strong>.</>,
          <>Angles cost nothing at a distance, so A and B can each be sighted to the same landmark across the water.</>,
          <>A side with its two adjoining angles fixes a triangle completely, so the width falls out with nobody getting wet.</>,
        ]}/>
      </>}
      takeaway={<>Angles can be measured across any gap, lengths cannot. Nearly every survey, and GPS itself, is built on turning angles you can take into distances you cannot.</>}
      hint="You are not allowed in the water. So ask each option only one thing: does it need a number taken from the far bank? Whatever does is out before you compute anything."
      onAnswer={v=>{if(v)setAns(true)}}
      // This slide resolves four card guesses above this question, each
      // drawing its reaction line from the same two pools. Handing this MCQ
      // the slide's OWN shared ref pair stops the coach repeating, word for
      // word, the line it just used on the last card flipped.
      correctMsgRef={guessCorrectRef} wrongMsgRef={guessWrongRef}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        {/* The closing strip goes back to the first slide rather than naming
            GPS satellites and ancient navigators, which is word for word what
            the river card two screens up already says. A module should not
            close by repeating one of its own cards. */}
        Every result you used today was built out of the five statements on the first
        slide by argument alone, never by measurement. That is the method, and it is
        why it has needed no amendment in 2300 years.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="triangulation · similar triangles · Pythagorean distance · 2300 years"/>

      <Next dark={dark} onClick={next} label="Go to Practice →"/>
    </motion.div>}
  </>
}

// ── Assembly ──────────────────────────────────────────────────────────────────
function buildSlides(dark){
  return[
    {accent:"#c8602a",content:(dark,next)=><Eucl_S1 dark={dark} next={next}/>},
    {accent:"#4a8070",content:(dark,next)=><Eucl_S2 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><Eucl_S3 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Eucl_S4 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Eucl_S5 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><Eucl_S6 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><Eucl_S7 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><Eucl_S8 dark={dark} next={next}/>},
  ]
}






// ── No module-local practice mode ────────────────────────────────────────────
// There is deliberately no `PracticeMode` component and no render branch for
// view==="practice" in this file. Module.jsx mounts every chapter as
// <ModuleComponent mode="learn">, so such a branch is unreachable from the
// first render: every route into practice, in every chapter, lands in
// PracticeSession instead.
//
// A module-local practice mode is not merely inert, either. It carries its
// own question bank, its own scoring and its own coach lines, all of which
// drift away from the real practice engine where nobody can see the drift,
// and an editing pass over it is spent on rows no learner can ever be shown.



export default function EuclideanModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from
  // outside the chapter (the beliefs panel's "Take it apart", which knows
  // exactly which slide dismantles the belief). Such a visit opens straight
  // into the learn view, because Module has already skipped its own
  // Learn/Practice intro for it, and being sent somewhere and then asked
  // where you want to go is not a deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` remembers every slide index reached this session, and the
  // render keeps each one mounted from then on, just hidden with CSS
  // `display`, so answered questions, drag positions, placed proof pieces
  // and revealed hints simply sit there untouched. Giving the visible slide
  // a `key={slide}` inside AnimatePresence instead makes React unmount its
  // whole subtree on every navigation and rebuild a fresh one, with fresh
  // useState everywhere, on the way back. A slide never reached is still not
  // mounted at all, so nothing narrates ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here covers every route into a slide,
  // including ones added later, instead of patching each navigation
  // callback. Extending `visited` only in goNext leaves any other arrival,
  // Previous or a resumed session at an index nobody walked to in THIS
  // session, pointing at an index the render guard below still counts as
  // unvisited, and the page comes back empty with only the header on it.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  // Each slide narrates itself via its own SlideIntro, which waits for the
  // reader's first interaction before speaking, so this top-level component
  // fires no ambient corner coach line on mount or on every "Next" click.
  useEffect(()=>{piSilence();stopSpeaking()},[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();onGoToPractice?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    setTimeout(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
    },80)
  }
  function goToPractice(){onComplete?.();setView("practice")}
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
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
      marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:500}}>
        <span style={{color:pal.warmT}}>∠A</span><span style={{color:pal.ink}}>+</span>
        <span style={{color:pal.sageT}}>∠B</span><span style={{color:pal.ink}}>+</span>
        <span style={{color:pal.sandT}}>∠C</span><span style={{color:pal.ink}}>=180°</span>
      </div>
      <svg width="120" height="88" viewBox="0 0 120 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 10 76 L 60 10 L 110 76 Z" fill="none" stroke={pal.warm} strokeWidth={3}
          strokeLinecap="round" strokeLinejoin="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
      </svg>
    </div>

    <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>Five assumptions. Two thousand years of geometry.</h1>
    <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>Five statements. That is everything Euclid asked to be granted, and they are so plain nobody reasonable argues with them. Out of those five, using logic and nothing else, came angles, triangles, circles and constructions that GPS and your graphics chip are still running today.</p>

    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
      {[
        {icon:"🏛️",label:"Architecture"},
        {icon:"🗺️",label:"Surveying & maps"},
        {icon:"🎨",label:"Perspective in art"},
        {icon:"📐",label:"Engineering design"},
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
    <ChapterVoice n={14} dark={darkMode} style={{marginBottom:"1.8rem"}}
      first={<>Euclid started from five statements he did not prove and built everything else on top of them. This chapter follows that build, so you can see <b style={{color:pal.ink}}>which facts are earned and which are assumed</b>.</>}/>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
      {[
        {key:"learn",icon:"📐",label:"Learn",accent:pal.warm,
         desc:"The five axioms first, then Pythagoras, angles, triangles, circle theorems, constructions, area, and where all of it turns up."},
        {key:"practice",icon:"✏️",label:"Practice",accent:pal.sage,
         desc:"Sixteen questions, three lives, a score at the end. No timer anywhere in it."},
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
  
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}30`}} whileTap={{scale:0.96}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,
          padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.85rem",fontWeight:700,
          fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
          textTransform:"uppercase",cursor:"pointer",minHeight:40,
          display:"flex",alignItems:"center",gap:"0.4rem",
          boxShadow:`0 2px 8px ${pal.warm}14`}}>
        <span aria-hidden="true">←</span> Previous
      </motion.button>
      <div style={{flex:1}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
        letterSpacing:"0.08em",color:pal.ink2}}>
        {slide+1} / {slides.length}
      </div>
    </div>
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, display:none when it is not the current one, instead
          of being swapped for a fresh instance on every navigation, so
          Previous genuinely returns the slide exactly as it was left. Framer
          Motion still plays each slide's enter animation, but only on its
          first real mount: flipping `display` on an already-mounted node
          never re-triggers initial to animate, so revisiting shows it
          instantly, mid-progress, with no replayed intro or replayed
          narration. */}
      <div style={{position:"relative"}}>{slides.map((sl,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return <div key={i} style={{display:i===slide?"block":"none"}}>
          <motion.div initial={{opacity:0,x:24}} animate={{opacity:1,x:0}}
            transition={{duration:0.3}}>
            <SlideScope id={"m14s"+i}>{sl.content(darkMode,goNext)}</SlideScope>
          </motion.div>
        </div>
      })}</div>
      <div style={{height:"3rem"}}/>
    </div>
  </div>
}
